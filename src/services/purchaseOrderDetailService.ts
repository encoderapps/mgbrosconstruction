import { SALESFORCE_PURCHASE_ORDER_DETAIL_URL } from '../constants/config';
import {
  PurchaseOrderDetailApiResponse,
  PurchaseOrderLineItemApiRecord,
  PurchaseOrderPaymentTermApiRecord,
} from '../types';
import {
  PurchaseOrderDetail,
  PurchaseOrderLineItem,
  PurchaseOrderPaymentTerm,
  SignatureOnFile,
  SignedChangeOrderFile,
} from '../types/purchaseOrder';
import { decodeHtmlEntities, htmlToPlainText } from '../utils/html';
import { withCalculatedAmounts } from '../utils/paymentTerms';
import { isSigned } from '../utils/purchaseOrderStatus';
import { toNumber } from '../utils/toNumber';
import { toPurchaseOrderInvoice } from './purchaseOrderChangeOrderService';
import { salesforceGet } from './salesforceClient';

/**
 * The API sends paymentTerms as an HTML-escaped JSON string; accept a real
 * array too. Malformed data yields no terms rather than failing the screen.
 */
export function parsePaymentTerms(
  raw: string | PurchaseOrderPaymentTermApiRecord[] | null | undefined,
): PurchaseOrderPaymentTerm[] {
  let records: unknown = raw;
  if (typeof raw === 'string') {
    try {
      records = JSON.parse(decodeHtmlEntities(raw));
    } catch {
      return [];
    }
  }
  if (!Array.isArray(records)) {
    return [];
  }

  return (records as unknown[])
    // A null or non-object entry would otherwise throw and fail the whole screen.
    .filter((record): record is PurchaseOrderPaymentTermApiRecord => typeof record === 'object' && record !== null)
    .map((record, index) => ({
      id: record.id ?? `term-${index}`,
      percentage: toNumber(record.percentage),
      // The API sends `false` for a term without a description.
      description: typeof record.description === 'string' ? htmlToPlainText(record.description) : '',
      amount: toNumber(record.amount),
    }));
}

function toLineItem(record: PurchaseOrderLineItemApiRecord, index: number): PurchaseOrderLineItem {
  return {
    id: `item-${index}`,
    category: record.category ?? '',
    productOrService: record.productOrService ?? '',
    description: record.description ? htmlToPlainText(record.description) : '',
    quantity: toNumber(record.quantity) ?? 0,
    unitPrice: toNumber(record.unitPrice) ?? 0,
    amount: toNumber(record.amount) ?? 0,
  };
}

/** In whole cents, so amounts compare exactly. */
const toCents = (amount: number): number => Math.round(amount * 100);

/**
 * The PO's own line items. The detail API's poDetails can also hold the
 * approved change orders' items (after the PO's own, with no field to tell
 * them apart), so its total is the PO amount plus changeOrderAmount. When it
 * is, only the leading items that add up to the PO amount are the PO's; in
 * any other case every item is kept.
 */
export function purchaseOrderOwnLineItems(
  items: PurchaseOrderLineItem[],
  poAmount: number | null | undefined,
  changeOrderAmount: number | null | undefined,
): PurchaseOrderLineItem[] {
  const poCents = toCents(poAmount ?? 0);
  const changeOrderCents = toCents(changeOrderAmount ?? 0);
  const allCents = items.reduce((sum, item) => sum + toCents(item.amount), 0);
  if (poCents <= 0 || changeOrderCents <= 0 || allCents !== poCents + changeOrderCents) {
    return items;
  }
  let runningCents = 0;
  for (let index = 0; index < items.length; index += 1) {
    runningCents += toCents(items[index].amount);
    if (runningCents === poCents) {
      return items.slice(0, index + 1);
    }
    if (runningCents > poCents) {
      break;
    }
  }
  return items;
}

type PurchaseOrderApiRecord = NonNullable<PurchaseOrderDetailApiResponse['purchaseOrder']>;

/** The registration signature the API returns with the PO, or null when it doesn't return a complete one. */
function toSignatureOnFile(po: PurchaseOrderApiRecord): SignatureOnFile | null {
  const name = po.subcontractorFullName?.trim();
  const imageBase64 = po.signatureBase64Data?.replace(/\s/g, '');
  if (!name || !imageBase64) {
    return null;
  }
  return {
    name,
    imageBase64,
    initialsImageBase64: po.signatureInitialsBase64Data?.replace(/\s/g, '') ?? '',
    date: po.signedDate || null,
  };
}

/**
 * The signed PO PDF to show: the newest of signedPurchaseOrderFiles, else the
 * older pdfBase64Data field. Any "data:application/pdf;base64," prefix and line
 * breaks are stripped, so it can be written straight to a file.
 */
function toSignedPdfBase64(po: PurchaseOrderApiRecord): string | null {
  const newestFile = (po.signedPurchaseOrderFiles ?? [])
    .filter((file) => file.pdfBase64Data)
    .sort((a, b) => (b.signedDate ?? '').localeCompare(a.signedDate ?? ''))[0];
  const base64 = newestFile?.pdfBase64Data || po.pdfBase64Data;
  return base64?.replace(/^data:[^,]*,/, '').replace(/\s/g, '') || null;
}

/** A base64 PDF ready to write to a file: any "data:…;base64," prefix and line breaks removed. */
function cleanPdfBase64(base64: string | null | undefined): string | null {
  return base64?.replace(/^data:[^,]*,/, '').replace(/\s/g, '') || null;
}

/** The PO's signed change orders (both kinds) that come with a PDF and a file name. */
function toSignedChangeOrderFiles(po: PurchaseOrderApiRecord): SignedChangeOrderFile[] {
  const records = [...(po.signedMyJobChangeOrderFiles ?? []), ...(po.signedJobChangeOrderFiles ?? [])];
  return records.flatMap((record) => {
    const fileName = record?.fileName?.trim();
    const pdfBase64 = cleanPdfBase64(record?.pdfBase64Data);
    return fileName && pdfBase64 ? [{ fileName, signedDate: record.signedDate?.trim() || null, pdfBase64 }] : [];
  });
}

/** The signing date of the newest signed copy of this PO, or null when there's none. */
function newestSignedFileDate(po: PurchaseOrderApiRecord): string | null {
  const dates = (po.signedPurchaseOrderFiles ?? []).map((file) => file.signedDate).filter((date): date is string => !!date);
  return dates.sort().at(-1) ?? null;
}

/** Fetches one purchase order's details (GET /purchaseorderdetail?poId=…&accountId=…). */
export async function fetchPurchaseOrderDetail(accountId: string, poId: string): Promise<PurchaseOrderDetail> {
  const data = await salesforceGet<PurchaseOrderDetailApiResponse>(SALESFORCE_PURCHASE_ORDER_DETAIL_URL, {
    poId,
    accountId,
  });
  const po = data.purchaseOrder;
  if (!data.success || !po) {
    throw new Error(data.message || 'Unable to load this purchase order.');
  }

  const address = po.projectAddress;
  const cityLine = [address?.city, [address?.state, address?.postalCode].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  // Only the PO's own items, so PO Details adds up to the PO amount.
  const lineItems = purchaseOrderOwnLineItems(
    (po.poDetails ?? []).map(toLineItem),
    po.totalAmount,
    toNumber(po.changeOrderAmount),
  );
  const signatureOnFile = toSignatureOnFile(po);
  // When the vendor has signed, the API's date of signing and its signature on file are the PO's signature.
  // Not po.signedDate: that's the registration signature's date, the same on every PO.
  const hasVendorSigned = !!po.vendorSigned || isSigned(po.status ?? '');
  const vendorSignedDate = hasVendorSigned ? po.vendorSignedDate || newestSignedFileDate(po) : null;
  const signedPdfBase64 = toSignedPdfBase64(po);
  const lineItemsTotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
  // The PO Amount is the API's contractedAmount; without one, its totalAmount. Some POs
  // report a total of 0 despite having priced line items; fall back to their sum.
  const totalAmount = toNumber(po.contractedAmount) || po.totalAmount || lineItemsTotal;

  return {
    id: po.id,
    name: po.name ?? '',
    status: po.status ?? '',
    project: po.project ?? '',
    projectAddress: [address?.street, cityLine].filter(Boolean).join(', '),
    totalAmount,
    lineItems,
    paymentTerms: withCalculatedAmounts(parsePaymentTerms(po.paymentTerms), totalAmount),
    signedDate: vendorSignedDate,
    vendorSignature:
      vendorSignedDate && signatureOnFile
        ? { name: signatureOnFile.name, fontId: null, imageBase64: signatureOnFile.imageBase64, date: vendorSignedDate }
        : null,
    signatureOnFile,
    // A signed file from signedPurchaseOrderFiles means it's signed, even if the status lags behind.
    signedPdfBase64: hasVendorSigned || po.signedPurchaseOrderFiles?.length ? signedPdfBase64 : null,
    signedChangeOrderFiles: toSignedChangeOrderFiles(po),
    opportunityId: po.opportunityId?.trim() || null,
    // NOTE: the detail API doesn't return these. usePurchaseOrderDetail adds the PO
    // date (from the Purchase Orders list), a signature made on this device (for POs
    // the API has no signature for) and the change orders.
    poDate: null,
    changeOrders: null,
    // The PO's invoices (bookkeepingRecords); null when not sent, so the change-orders API's are used instead.
    invoices: po.bookkeepingRecords ? po.bookkeepingRecords.map(toPurchaseOrderInvoice) : null,
  };
}

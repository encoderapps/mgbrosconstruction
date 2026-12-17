import { SALESFORCE_PURCHASE_ORDER_CHANGE_ORDERS_URL } from '../constants/config';
import {
  ChangeOrderApiRecord,
  PurchaseOrderChangeOrdersApiPayload,
  PurchaseOrderChangeOrdersApiResponse,
  PurchaseOrderInvoiceApiRecord,
} from '../types';
import { PurchaseOrderLedgerEntry } from '../types/purchaseOrder';
import { optionalBalanceDue, toNumber } from '../utils/toNumber';
import { loadChangeOrderApprovalStatuses, rememberChangeOrderApprovalStatus } from './changeOrderApprovalStore';
import { changeOrderSource } from './changeOrderSourceStore';
import { salesforceSend } from './salesforceClient';

const DEFAULT_ERROR_MESSAGE = 'Unable to load the change orders for this purchase order.';

export interface PurchaseOrderChangeOrders {
  changeOrders: PurchaseOrderLedgerEntry[];
  invoices: PurchaseOrderLedgerEntry[];
}

function toChangeOrder(record: ChangeOrderApiRecord, index: number): PurchaseOrderLedgerEntry {
  const source = changeOrderSource(record.id, record.source);
  rememberChangeOrderApprovalStatus(record.id, record.approvalStatus);
  return {
    id: record.id || `change-order-${index}`,
    name: record.name?.trim() || '',
    status: record.status ?? '',
    amount: toNumber(record.amount) ?? 0,
    description: record.description?.trim() ?? '',
    ...(source && { source }),
  };
}

/**
 * Maps one of the PO's bookkeeping records (invoices) to a ledger entry. Used
 * for the invoices of both this API and the PO detail API, which name some
 * fields differently (recordNumber, vendorNumber).
 */
export function toPurchaseOrderInvoice(record: PurchaseOrderInvoiceApiRecord, index: number): PurchaseOrderLedgerEntry {
  return {
    id: record.id || `invoice-${index}`,
    name: record.invoiceNumber ?? record.invoiceNo ?? record.recordNumber ?? record.name ?? '',
    vendorInvoiceNumber: (record.vendorInvoiceNumber ?? record.vendorNumber)?.trim() ?? '',
    status: record.status ?? '',
    // invoiceAmount is the invoice's own; totalAmount is now the PO's total (older responses: the invoice's).
    amount: toNumber(record.invoiceAmount ?? record.totalAmount ?? record.amount) ?? 0,
    projectName: record.project?.trim() || record.relatedToJobName?.trim() || '',
    // Only when the API sends it (else the ledger works it out from the status).
    ...optionalBalanceDue(record.balanceDue),
  };
}

/**
 * A purchase order's change orders and invoices (POST /purchaseorderchangeorder).
 * Throws an Error with a message fit to show the user if they can't be loaded.
 */
export async function fetchPurchaseOrderChangeOrders(
  accountId: string,
  poId: string,
): Promise<PurchaseOrderChangeOrders> {
  const payload: PurchaseOrderChangeOrdersApiPayload = { accountId, poId };
  // The saved approval statuses, read in alongside: the change orders' stages depend on them.
  const [data] = await Promise.all([
    salesforceSend<PurchaseOrderChangeOrdersApiResponse>(
      { method: 'post', url: SALESFORCE_PURCHASE_ORDER_CHANGE_ORDERS_URL, data: payload },
      DEFAULT_ERROR_MESSAGE,
    ),
    loadChangeOrderApprovalStatuses(),
  ]);
  if (!data.success) {
    // A PO signed only by the subcontractor ("Signed", not yet "Signed by both
    // sides") can't have change orders or invoices yet: show none, not an error.
    if (/\bnot signed\b/i.test(data.message ?? '')) {
      return { changeOrders: [], invoices: [] };
    }
    throw new Error(data.message || DEFAULT_ERROR_MESSAGE);
  }
  return {
    changeOrders: (data.changeOrders ?? []).map(toChangeOrder),
    invoices: (data.bookkeepingRecords ?? data.invoices ?? []).map(toPurchaseOrderInvoice),
  };
}

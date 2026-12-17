import { useMemo } from 'react';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { fetchChangeOrderDetail } from '../services/changeOrderService';
import { fetchPurchaseOrderChangeOrders } from '../services/purchaseOrderChangeOrderService';
import { fetchPurchaseOrderDetail } from '../services/purchaseOrderDetailService';
import { ChangeOrderPdfContext, removeSignatureCertificatePage } from '../services/purchaseOrderPdfService';
import { ChangeOrderDetail, ChangeOrderSummary } from '../types/changeOrder';
import { PurchaseOrderLineItem, SignatureOnFile } from '../types/purchaseOrder';
import { previousSignedChangeOrders } from '../utils/changeOrder';
import { findSignedChangeOrderPdf } from '../utils/signedDocument';
import { AsyncResource, useAsyncResource } from './useAsyncResource';

export interface ChangeOrderScreenData {
  changeOrder: ChangeOrderDetail;
  /** The purchase order's own line items, shown under CO Details. */
  purchaseOrderLineItems: PurchaseOrderLineItem[];
  /** The purchase order's number, job address, contract amount and other change orders, printed on the change order. */
  purchaseOrder: ChangeOrderPdfContext;
  /** The subcontractor's signature the API has on file (sent with the PO); null when it sends none. */
  signatureOnFile: SignatureOnFile | null;
  /** The signed change order from the API, as a base64 PDF; null when it has none (e.g. not signed yet). */
  signedPdfBase64: string | null;
}

/** Loads a change order with its purchase order's line items and signature on file, for the change order screens. */
export function useChangeOrderDetail(poId: string, summary: ChangeOrderSummary): AsyncResource<ChangeOrderScreenData> {
  const accountId = useSubcontractorSession().company?.accountId;
  // No account yet → null, which useAsyncResource reports as an error.
  const load = useMemo(
    () =>
      accountId
        ? async (): Promise<ChangeOrderScreenData> => {
            const [changeOrder, purchaseOrder, ledger] = await Promise.all([
              fetchChangeOrderDetail(accountId, poId, summary),
              fetchPurchaseOrderDetail(accountId, poId),
              // The PO's other change orders, for the PDF (the PO detail API doesn't send them).
              // Best-effort: without them the PDF just lists no earlier change orders.
              fetchPurchaseOrderChangeOrders(accountId, poId).catch(() => null),
            ]);
            // Older builds saved the signed copy with a signature certificate page at its end.
            const storedPdf = findSignedChangeOrderPdf(purchaseOrder.signedChangeOrderFiles, changeOrder.name);
            return {
              changeOrder,
              purchaseOrderLineItems: purchaseOrder.lineItems,
              purchaseOrder: {
                purchaseOrderName: purchaseOrder.name,
                projectAddress: purchaseOrder.projectAddress,
                originalContractAmount: purchaseOrder.totalAmount,
                // The PO's signed change orders before this one (this one is the change order total).
                previousChangeOrders: previousSignedChangeOrders(ledger?.changeOrders ?? [], changeOrder).map(
                  (entry) => ({ name: entry.name, amount: entry.amount }),
                ),
                ...(purchaseOrder.signatureOnFile?.name && { vendorContactName: purchaseOrder.signatureOnFile.name }),
              },
              signatureOnFile: purchaseOrder.signatureOnFile,
              signedPdfBase64: storedPdf && (await removeSignatureCertificatePage(storedPdf)),
            };
          }
        : null,
    [accountId, poId, summary],
  );
  return useAsyncResource(load);
}

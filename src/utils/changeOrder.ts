import { ChangeOrderDetail, ChangeOrderSignature, ChangeOrderSummary } from '../types/changeOrder';
import { changeOrderApprovalStatus } from '../services/changeOrderApprovalStore';
import { isAwaitingSignature, isPendingApproval, isRejected, isSigned } from './purchaseOrderStatus';

export function roundToCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * quantity × unit price in dollars, rounded half-up to the cent. Both have at
 * most 2 decimals, so it's worked out in whole cents: 2.5 × $33.33 is exactly
 * $83.325 → $83.33 (plain floating point gives 83.32499… → $83.32).
 */
export function lineItemAmount(quantity: number, unitPrice: number): number {
  const quantityHundredths = Math.round(quantity * 100);
  const priceCents = Math.round(unitPrice * 100);
  return Math.round((quantityHundredths * priceCents) / 100) / 100;
}

/** Signed in this app, or already signed according to the API; either way it can't be changed. */
export function isChangeOrderSigned(changeOrder: Pick<ChangeOrderDetail, 'status' | 'signature'>): boolean {
  return changeOrder.signature !== null || isSigned(changeOrder.status);
}

/** A loaded change order's latest list-level fields, to pass to the next change-order screen. */
export function toChangeOrderSummary({
  id,
  name,
  status,
  amount,
  description,
  source,
}: ChangeOrderSummary): ChangeOrderSummary {
  return { id, name, status, amount, description, ...(source && { source }) };
}

/** Which Add Line Item form a change order gets. */
export type ChangeOrderKind = 'jobChangeOrder' | 'myChangeOrder';

/**
 * "My Change Order" (or "My Job Change Order") → myChangeOrder: made in this
 * app. Any other source, e.g. "Change Order" or "Job Change Order", is from
 * the job. A missing source counts as myChangeOrder.
 */
export function changeOrderKind(source: string | undefined): ChangeOrderKind {
  const normalized = (source ?? '').trim();
  if (!normalized || /^my\b/i.test(normalized)) {
    return 'myChangeOrder';
  }
  return 'jobChangeOrder';
}

/**
 * Where a change order is in its workflow:
 * Draft → (approval requested) Pending Approval → Ready For Signature → Signed,
 * or Rejected when the approval request is refused. Anything else is `unknown`
 * and gets no actions.
 */
export type ChangeOrderStage = 'draft' | 'pendingApproval' | 'rejected' | 'readyForSignature' | 'signed' | 'unknown';

/**
 * Waiting on MG Bros' approval. Creating a change order submits it for
 * approval straight away (the create API answers "Approval is pending"), so a
 * Draft is waiting too.
 */
export function isAwaitingApproval(stage: ChangeOrderStage): boolean {
  return stage === 'draft' || stage === 'pendingApproval';
}

/** "Approved", but not "Not Approved", "Unapproved" or "Pending Approval". */
export function isApproved(status: string): boolean {
  return (
    /\bapproved\b/i.test(status) &&
    !/\b(?:not|un)\s*approved\b/i.test(status) &&
    !isPendingApproval(status) &&
    !isRejected(status)
  );
}

/**
 * The workflow stage for a change order, as the backend reports it (the
 * backend is the source of truth; a signature is only known once the signing
 * API has confirmed it). Requesting approval keeps the status "Draft" and sets
 * the approval status to "Pending"; once approved the status becomes
 * "Approved" (ready to sign), then "Signed". The approval status is the one
 * given, else the one remembered for the change order's id.
 */
export function changeOrderStage(changeOrder: {
  id?: string;
  status: string;
  approvalStatus?: string;
  signature?: ChangeOrderSignature | null;
}): ChangeOrderStage {
  const { status } = changeOrder;
  const approvalStatus = changeOrder.approvalStatus?.trim() || changeOrderApprovalStatus(changeOrder.id);
  if (isChangeOrderSigned({ status, signature: changeOrder.signature ?? null })) {
    return 'signed';
  }
  if (isRejected(status)) {
    return 'rejected';
  }
  // Before the pending check, so "Ready for Signature" never reads as waiting.
  if (isAwaitingSignature(status) || isApproved(status)) {
    return 'readyForSignature';
  }
  if (isPendingApproval(status)) {
    return 'pendingApproval';
  }
  if (!/^\s*draft\s*$/i.test(status)) {
    return 'unknown';
  }
  // A Draft: where its approval request (if any) stands.
  if (isRejected(approvalStatus)) {
    return 'rejected';
  }
  if (isApproved(approvalStatus)) {
    return 'readyForSignature';
  }
  return isPendingApproval(approvalStatus) ? 'pendingApproval' : 'draft';
}

/** "Job-CO#0000005" → 5; null when the name has no number at its end. */
function changeOrderSequence(name: string): number | null {
  const match = /(\d+)\s*$/.exec(name);
  return match ? Number(match[1]) : null;
}

/**
 * The PO's signed change orders that come before `current`, oldest first, as
 * its PDF lists them between the PO amount and its own total: for CO#5, the
 * signed ones among CO#1–CO#4. When either number can't be read, a signed one
 * still counts (it can't be placed, so it isn't left out).
 */
export function previousSignedChangeOrders<Entry extends { id: string; name: string; status: string }>(
  changeOrders: readonly Entry[],
  current: { id: string; name: string },
): Entry[] {
  const currentNumber = changeOrderSequence(current.name);
  return changeOrders
    .filter((entry) => {
      if (entry.id === current.id || !isSigned(entry.status)) {
        return false;
      }
      const number = changeOrderSequence(entry.name);
      return currentNumber === null || number === null || number < currentNumber;
    })
    .sort((a, b) => (changeOrderSequence(a.name) ?? 0) - (changeOrderSequence(b.name) ?? 0));
}

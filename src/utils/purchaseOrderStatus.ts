/** Only a PO waiting on the subcontractor's signature can be signed. */
export function isAwaitingSignature(status: string): boolean {
  return /ready for signature/i.test(status);
}

/** An invoice that has been paid in full ("Paid"), not "Unpaid" / "Not Paid" / "Partially Paid". */
export function isPaid(status: string): boolean {
  return /^\s*paid\s*$/i.test(status);
}

/**
 * A change order submitted for approval and not yet decided, e.g. "Pending
 * Approval", "Awaiting Approval" or "Submitted". The exact value is the
 * backend's; this only recognises it.
 */
export function isPendingApproval(status: string): boolean {
  return /\bpending\b|\bawaiting\s+approval\b|\bsubmitted\b/i.test(status);
}

/** "Rejected" / "Approval Rejected". */
export function isRejected(status: string): boolean {
  return /\brejected\b/i.test(status);
}

/** A change order with the status "New": it's left out of the signed PO's change order table. */
export function isNewStatus(status: string | null | undefined): boolean {
  // Letters only, so stray spaces or invisible characters from Salesforce (e.g. "New\u200B") still match.
  return (status ?? '').replace(/[^a-z]/gi, '').toLowerCase() === 'new';
}

/** An invoice that has been paid in part: "Partially Paid". */
export function isPartiallyPaid(status: string): boolean {
  return /\bpartial(?:ly)?\b/i.test(status);
}

/**
 * The colour family for a PO, change order or invoice status: done (Signed,
 * Paid), waiting (Ready for Signature, Pending Approval, Partially Paid),
 * refused, or neither (e.g. Draft, Created).
 */
export function statusTone(status: string): 'success' | 'warning' | 'danger' | null {
  if (isSigned(status) || isPaid(status) || /^\s*approved\s*$/i.test(status)) {
    return 'success';
  }
  if (isRejected(status)) {
    return 'danger';
  }
  return isAwaitingSignature(status) || isPendingApproval(status) || isPartiallyPaid(status) ? 'warning' : null;
}

/** "Signed" / "Signed by both sides", but not "Unsigned" or "Not Signed". */
export function isSigned(status: string): boolean {
  return /\bsigned\b/i.test(status) && !/\bnot\s+signed\b/i.test(status);
}

/** "  Signed  by Both Sides " → "signed by both sides", so statuses compare exactly but loosely. */
function normaliseStatus(status: string): string {
  return status.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * The only tables on the Purchase Orders screen, in display order. Draft, Ready
 * for Signature and Signed match exactly (ignoring case and spacing), so
 * "Signed by both sides" isn't "Signed"; Approval takes any status waiting on
 * or given approval (Pending Approval, Submitted, Approved, …) but not a refusal.
 * POs with any other status (New, Signed by both sides, …) are left out.
 */
const STATUS_GROUPS: readonly { key: string; label: string; matches: (status: string) => boolean }[] = [
  { key: 'draft', label: 'Draft', matches: (status) => status === 'draft' },
  {
    key: 'approval',
    label: 'Approval',
    matches: (status) =>
      (/\bapprov/.test(status) || isPendingApproval(status)) && !/\bnot\s+approved\b/.test(status) && !isRejected(status),
  },
  { key: 'ready for signature', label: 'Ready for Signature', matches: (status) => status === 'ready for signature' },
  { key: 'signed', label: 'Signed', matches: (status) => status === 'signed' },
];

export interface PurchaseOrderStatusGroup<Order> {
  /** Unique per group, e.g. "approval". */
  key: string;
  /** The table's heading, e.g. "Ready for Signature". */
  status: string;
  orders: Order[];
}

/**
 * Splits POs (and change orders) into one group per table: Draft, then
 * Approval, then Ready for Signature, then Signed (see STATUS_GROUPS). POs with
 * any other status (or none) are left out. Each group keeps the POs' original
 * order; groups with no POs are left out.
 */
export function groupPurchaseOrdersByStatus<Order extends { status: string }>(
  orders: readonly Order[],
): PurchaseOrderStatusGroup<Order>[] {
  return STATUS_GROUPS.map((group) => ({
    key: group.key,
    status: group.label,
    orders: orders.filter((order) => group.matches(normaliseStatus(order.status))),
  })).filter((group) => group.orders.length > 0);
}

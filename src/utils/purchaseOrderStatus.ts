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
  if (isSigned(status) || isPaid(status)) {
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
 * The only statuses with a table on the Purchase Orders screen, in display
 * order. POs with any other status (New, Signed by both sides, …) are left out.
 */
const STATUS_GROUP_ORDER = ['ready for signature', 'signed', 'draft'];

export interface PurchaseOrderStatusGroup<Order> {
  /** Unique per group: the normalised status. */
  key: string;
  /** The status as the API spells it (from its first PO). */
  status: string;
  orders: Order[];
}

/**
 * Splits POs (and change orders) into one group per shown status: Ready for
 * Signature, then Signed, then Draft. Statuses match ignoring case and spacing, but
 * exactly, so "Signed by both sides" isn't "Signed". POs with any other status
 * (or none) are left out. Each group keeps the POs' original order; statuses
 * with no POs are left out.
 */
export function groupPurchaseOrdersByStatus<Order extends { status: string }>(
  orders: readonly Order[],
): PurchaseOrderStatusGroup<Order>[] {
  const groups = new Map<string, PurchaseOrderStatusGroup<Order>>();
  for (const order of orders) {
    const key = normaliseStatus(order.status);
    if (!STATUS_GROUP_ORDER.includes(key)) {
      continue;
    }
    const group = groups.get(key);
    if (group) {
      group.orders.push(order);
    } else {
      groups.set(key, { key, status: order.status.trim(), orders: [order] });
    }
  }

  return [...groups.values()].sort((a, b) => STATUS_GROUP_ORDER.indexOf(a.key) - STATUS_GROUP_ORDER.indexOf(b.key));
}

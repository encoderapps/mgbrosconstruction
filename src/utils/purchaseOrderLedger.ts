import { PurchaseOrderDetail, PurchaseOrderLedgerEntry } from '../types/purchaseOrder';
import { formatCurrency } from './formatCurrency';
import { isPaid, isPartiallyPaid, isRejected, isSigned } from './purchaseOrderStatus';

/*
 * How much can still be invoiced on a signed PO:
 *   Total Approved PO Amount = Original PO Amount + Total Approved CO Amount
 *   Total Invoiced Amount    = Sum of all active invoices (Created, Draft, Partially Paid, Paid, …)
 *   Remaining Amount         = Total Approved PO Amount - Total Invoiced Amount
 *   New Invoice Amount      <= Remaining Amount
 *   Total Balance Due        = Total Approved PO Amount - (Paid + Partially Paid amounts paid)
 */

export interface PurchaseOrderTotals {
  /** The PO's own amount (its line items). */
  poAmount: number;
  /** The approved change orders' amounts added together; null if they couldn't be loaded. */
  approvedChangeOrderAmount: number | null;
  /** PO amount plus its approved change orders: the most that can be invoiced; null if they couldn't be loaded. */
  totalAmount: number | null;
  /** Every active invoice added together, paid or not; null if the invoices couldn't be loaded. */
  totalInvoiced: number | null;
  /** Total amount less the total invoiced: what can still be invoiced; null if either couldn't be worked out. */
  remainingAmount: number | null;
  /**
   * Total amount less what's been paid on the Paid and Partially Paid invoices
   * (each one's amount less its balance due); null if the total or a paid
   * part couldn't be worked out.
   */
  totalBalanceDue: number | null;
}

/**
 * The PO's invoice rows with the bookkeeping API's amounts: a row it also
 * lists (same id) takes its version, with the real invoiceAmount; invoices only
 * it lists are added after. `listed` null (couldn't be loaded) → `fetched` alone;
 * `fetched` null (that call failed) → `listed` as is.
 */
export function mergePurchaseOrderInvoices(
  listed: PurchaseOrderLedgerEntry[] | null,
  fetched: PurchaseOrderLedgerEntry[] | null,
): PurchaseOrderLedgerEntry[] | null {
  if (!fetched) {
    return listed;
  }
  if (!listed) {
    return fetched;
  }
  const fetchedById = new Map(fetched.map((invoice) => [invoice.id, invoice]));
  const listedIds = new Set(listed.map((invoice) => invoice.id));
  return [
    ...listed.map((invoice) => {
      const match = fetchedById.get(invoice.id);
      return match
        ? { ...invoice, ...match, name: match.name || invoice.name, balanceDue: match.balanceDue ?? invoice.balanceDue }
        : invoice;
    }),
    ...fetched.filter((invoice) => !listedIds.has(invoice.id)),
  ];
}

const sumAmounts = (amounts: number[]): number =>
  Math.round(amounts.reduce((sum, amount) => sum + amount, 0) * 100) / 100;

/**
 * A change order that adds to what can be invoiced: approved and signed
 * ("Signed", "Signed by both sides", …) or "Approved". Draft, Pending
 * Approval, Ready for Signature and Rejected ones don't count.
 */
export function isApprovedChangeOrder(status: string): boolean {
  if (isRejected(status) || /\b(?:not|un)\s*approved\b|\bpending\b/i.test(status)) {
    return false;
  }
  return isSigned(status) || /\bapproved\b/i.test(status);
}

/** An invoice that no longer counts against the PO: cancelled, voided, rejected or deleted. */
export function isInactiveInvoice(status: string): boolean {
  return /\b(?:cancel+ed|void(?:ed)?|rejected|deleted)\b/i.test(status);
}

/**
 * What's still unpaid on an invoice: the API's figure when it sends one; else
 * nothing on a Paid invoice and the whole amount on an unpaid one. null for a
 * partly paid invoice without the API's figure (the part paid isn't known).
 */
export function invoiceBalanceDue(invoice: PurchaseOrderLedgerEntry): number | null {
  if (invoice.balanceDue !== undefined && invoice.balanceDue !== null) {
    return invoice.balanceDue;
  }
  if (isPaid(invoice.status) || isInactiveInvoice(invoice.status)) {
    return 0;
  }
  return isPartiallyPaid(invoice.status) ? null : invoice.amount;
}

/**
 * The signed PO's running totals, e.g. $1,000 + $450 approved CO = $1,450;
 * less $1,000 invoiced = $450 left to invoice. `excludeInvoiceId` leaves that
 * invoice out of the invoiced total, for editing it: its own amount is
 * available to it again.
 */
export function calculatePurchaseOrderTotals(
  purchaseOrder: PurchaseOrderDetail,
  excludeInvoiceId?: string,
): PurchaseOrderTotals {
  const { changeOrders, invoices } = purchaseOrder;
  const approvedChangeOrderAmount = changeOrders
    ? sumAmounts(changeOrders.filter((entry) => isApprovedChangeOrder(entry.status)).map((entry) => entry.amount))
    : null;
  const totalAmount =
    approvedChangeOrderAmount === null ? null : sumAmounts([purchaseOrder.totalAmount, approvedChangeOrderAmount]);
  const totalInvoiced = invoices
    ? sumAmounts(
        invoices
          .filter((invoice) => invoice.id !== excludeInvoiceId && !isInactiveInvoice(invoice.status))
          .map((invoice) => invoice.amount),
      )
    : null;
  const remainingAmount =
    totalAmount === null || totalInvoiced === null ? null : sumAmounts([totalAmount, -totalInvoiced]);
  const totalPaid = invoices ? totalPaidOnInvoices(invoices) : null;
  const totalBalanceDue = totalAmount === null || totalPaid === null ? null : sumAmounts([totalAmount, -totalPaid]);
  return {
    poAmount: purchaseOrder.totalAmount,
    approvedChangeOrderAmount,
    totalAmount,
    totalInvoiced,
    remainingAmount,
    totalBalanceDue,
  };
}

/**
 * What's been paid across the Paid and Partially Paid invoices: each one's
 * amount less its balance due. null when a partly paid invoice's balance due
 * isn't known.
 */
function totalPaidOnInvoices(invoices: PurchaseOrderLedgerEntry[]): number | null {
  const paidParts: number[] = [];
  for (const invoice of invoices) {
    if (isInactiveInvoice(invoice.status) || !(isPaid(invoice.status) || isPartiallyPaid(invoice.status))) {
      continue;
    }
    const balance = invoiceBalanceDue(invoice);
    if (balance === null) {
      return null;
    }
    paidParts.push(invoice.amount - balance);
  }
  return sumAmounts(paidParts);
}

/**
 * Why an invoice amount can't be saved against what's left on the PO, or null
 * when it can: it must be more than 0 and at most `remainingAmount`.
 */
export function invoiceAmountError(amount: number | null, remainingAmount: number): string | null {
  if (remainingAmount <= 0) {
    return 'There is no amount left to invoice on this purchase order.';
  }
  if (amount === null || amount <= 0) {
    return 'Please enter an amount greater than 0, e.g. 150 or 150.75.';
  }
  // Compared in cents, so floating point can't refuse an exact match.
  if (Math.round(amount * 100) > Math.round(remainingAmount * 100)) {
    return `Invoice amount cannot exceed the remaining PO amount of ${formatCurrency(remainingAmount, true)}.`;
  }
  return null;
}

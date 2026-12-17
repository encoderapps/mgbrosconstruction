import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DocumentIcon } from '../assets/icons';
import { EMPTY_VALUE } from '../constants/display';
import { fontFamily, radius, toneColors, welcomeColors } from '../theme';
import { PurchaseOrderDetail, PurchaseOrderLedgerEntry } from '../types/purchaseOrder';
import { formatCurrency } from '../utils/formatCurrency';
import { calculatePurchaseOrderTotals, invoiceBalanceDue } from '../utils/purchaseOrderLedger';
import { isNewStatus, statusTone } from '../utils/purchaseOrderStatus';
import { DataTable, DataTableColumn } from './DataTable';

type PurchaseOrderLedgerProps = {
  purchaseOrder: PurchaseOrderDetail;
  /** For the document link: "PO - <vendor> - <job address>". */
  vendorName: string;
  /** Creates a change order straight away, without a form. */
  onAddChangeOrder: () => void;
  /** While a change order is being created: its button says so and can't be tapped again. */
  isAddingChangeOrder?: boolean;
  /** Shows the Add Invoice button by Total Amount; left out, the button is hidden. */
  onAddInvoice?: () => void;
  onOpenChangeOrder: (changeOrder: PurchaseOrderLedgerEntry) => void;
  /** Makes the invoice numbers links; left out, they're plain text. */
  onOpenInvoice?: (invoice: PurchaseOrderLedgerEntry) => void;
  onOpenDocument: () => void;
  /** Re-loads the PO when its change orders and invoices couldn't be loaded. */
  onRetry: () => void;
};

type LedgerRow = PurchaseOrderLedgerEntry & { index: number };

function statusColor(entry: LedgerRow): string | undefined {
  const tone = statusTone(entry.status);
  return tone ? toneColors[tone].foreground : undefined;
}

function ledgerColumns(nameLabel: string, onOpen: (entry: PurchaseOrderLedgerEntry) => void): DataTableColumn<LedgerRow>[] {
  return [
    { key: 'index', label: '#', width: 18, getValue: (entry) => String(entry.index) },
    // Wide enough for a full number (e.g. "CO-000012345") with room before Status.
    { key: 'name', label: nameLabel, width: 124, isLink: true, getValue: (entry) => entry.name, onPress: onOpen },
    {
      key: 'status',
      label: 'Status',
      // Grows into any spare room; this is its minimum, so the wider name column still fits a phone.
      width: 96,
      grow: true,
      getValue: (entry) => entry.status || EMPTY_VALUE,
      getColor: statusColor,
    },
    {
      key: 'amount',
      label: 'Amount',
      width: 84,
      align: 'right',
      getValue: (entry) => formatCurrency(entry.amount, true),
    },
  ];
}

/**
 * The invoice table: vendor number, amount, balance due, status and the BK
 * record's invoice number (opens it, when onOpen is given). Wider than a
 * phone, it scrolls sideways.
 */
function invoiceColumns(onOpen?: (invoice: PurchaseOrderLedgerEntry) => void): DataTableColumn<LedgerRow>[] {
  return [
    {
      key: 'vendorInvoiceNumber',
      label: 'Vendor Number',
      width: 96,
      getValue: (invoice) => invoice.vendorInvoiceNumber || EMPTY_VALUE,
    },
    {
      key: 'amount',
      label: 'Amount',
      width: 80,
      align: 'right',
      getValue: (invoice) => formatCurrency(invoice.amount, true),
    },
    {
      key: 'balanceDue',
      label: 'Balance Due',
      width: 84,
      align: 'right',
      getValue: (invoice) => {
        const balance = invoiceBalanceDue(invoice);
        return balance === null ? EMPTY_VALUE : formatCurrency(balance, true);
      },
    },
    {
      key: 'status',
      label: 'Status',
      // Fits "Partially Paid"; the extra space keeps it clear of the right-aligned balance before it.
      width: 92,
      spacingBefore: 12,
      getValue: (invoice) => invoice.status || EMPTY_VALUE,
      getColor: statusColor,
    },
    {
      key: 'name',
      label: 'BK Records',
      // Fits a full number (e.g. "BR-000027379"); grows into any spare room so the header fills the card.
      width: 96,
      grow: true,
      isLink: !!onOpen,
      getValue: (invoice) => invoice.name || EMPTY_VALUE,
      onPress: onOpen,
    },
  ];
}

const withIndex = (entries: PurchaseOrderLedgerEntry[]): LedgerRow[] =>
  entries.map((entry, index) => ({ ...entry, index: index + 1 }));

/**
 * A signed PO's money trail, as on the signed review screen: PO amount and
 * its change orders, the total PO amount (with approved change orders) and its
 * invoices, how much has been invoiced and how much is left to invoice, and a
 * link to the PO document.
 */
export function PurchaseOrderLedger({
  purchaseOrder,
  vendorName,
  onAddChangeOrder,
  isAddingChangeOrder = false,
  onAddInvoice,
  onOpenChangeOrder,
  onOpenInvoice,
  onOpenDocument,
  onRetry,
}: PurchaseOrderLedgerProps): React.JSX.Element {
  const totals = calculatePurchaseOrderTotals(purchaseOrder);
  const documentName = ['PO', vendorName, purchaseOrder.projectAddress].filter(Boolean).join(' - ');

  return (
    <>
      <AmountRow
        label="PO Amount"
        amount={totals.poAmount}
        actionLabel={isAddingChangeOrder ? 'Adding…' : 'Add Change Order'}
        onAction={onAddChangeOrder}
        isActionBusy={isAddingChangeOrder}
      />
      <DataTable
        columns={ledgerColumns('Change Order', onOpenChangeOrder)}
        // Change orders with the status "New" aren't shown (numbered after leaving them out).
        rows={withIndex((purchaseOrder.changeOrders ?? []).filter((entry) => !isNewStatus(entry.status)))}
        getRowKey={(entry) => entry.id}
        emptyText="No change orders for this purchase order."
        status={purchaseOrder.changeOrders ? 'success' : 'error'}
        errorText="Unable to load the change orders."
        onRetry={onRetry}
      />

      <AmountRow
        label="Total PO Amount (incl. approved change orders)"
        amount={totals.totalAmount}
        actionLabel="Add Invoice"
        onAction={onAddInvoice}
      />
      <DataTable
        columns={invoiceColumns(onOpenInvoice)}
        rows={withIndex(purchaseOrder.invoices ?? [])}
        getRowKey={(entry) => entry.id}
        emptyText="No invoices for this purchase order."
        status={purchaseOrder.invoices ? 'success' : 'error'}
        errorText="Unable to load the invoices."
        onRetry={onRetry}
      />

      {/* Total Invoiced and Remaining Amount to Invoice are hidden for now; Add Invoice still checks the remaining amount. */}
      <AmountRow label="Total Balance Due" amount={totals.totalBalanceDue} />

      <Pressable
        onPress={onOpenDocument}
        style={({ pressed }) => [styles.section, styles.documentRow, pressed && styles.pressed]}
        accessibilityRole="link"
        accessibilityLabel={`Open ${documentName}`}
      >
        <DocumentIcon size={14} color={welcomeColors.link} />
        <Text style={styles.documentText} numberOfLines={1}>
          {documentName}
        </Text>
      </Pressable>
    </>
  );
}

function AmountRow({
  label,
  amount,
  actionLabel,
  onAction,
  isActionBusy = false,
}: {
  label: string;
  /** null when it can't be worked out (shown as a dash). */
  amount: number | null;
  actionLabel?: string;
  onAction?: () => void;
  /** The action is running: its button can't be tapped again. */
  isActionBusy?: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.section, styles.amountRow]}>
      <View style={styles.flex}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.amount}>{amount === null ? EMPTY_VALUE : formatCurrency(amount, true)}</Text>
      </View>
      {actionLabel && onAction && (
        <Pressable
          onPress={onAction}
          disabled={isActionBusy}
          style={({ pressed }) => [styles.actionButton, (pressed || isActionBusy) && styles.pressed]}
          accessibilityRole="button"
          accessibilityState={{ disabled: isActionBusy, busy: isActionBusy }}
        >
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Same as the review screen's sections.
  section: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: welcomeColors.cardBorder,
  },
  flex: {
    flex: 1,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // Same as the review screen's Total Amount.
  label: {
    fontFamily: fontFamily.regular,
    fontWeight: '400',
    fontSize: 11,
    color: welcomeColors.textSecondary,
  },
  amount: {
    fontFamily: fontFamily.bold,
    fontWeight: '700',
    fontSize: 15,
    color: welcomeColors.textPrimary,
    marginTop: 2,
  },
  // Same as the review screen's Modify button.
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: welcomeColors.chevron,
  },
  actionText: {
    fontFamily: fontFamily.semiBold,
    fontWeight: '600',
    fontSize: 12,
    color: welcomeColors.cardBackground,
  },
  documentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  documentText: {
    flex: 1,
    fontFamily: fontFamily.medium,
    fontWeight: '500',
    fontSize: 11,
    color: welcomeColors.link,
  },
  pressed: {
    opacity: 0.85,
  },
});

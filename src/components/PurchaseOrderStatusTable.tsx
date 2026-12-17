import React, { useMemo } from 'react';
import { LoadStatus } from '../hooks/useAsyncResource';
import { PurchaseOrder, PurchaseOrderListChangeOrder } from '../types/purchaseOrder';
import { changeOrderStage } from '../utils/changeOrder';
import { formatCurrency } from '../utils/formatCurrency';
import { DataTable, DataTableColumn } from './DataTable';

/** A row of a status table on the Purchase Orders screen: a PO or a change order. */
export type PurchaseOrderStatusRow =
  | { type: 'PO'; key: string; status: string; order: PurchaseOrder }
  | { type: 'CO'; key: string; status: string; changeOrder: PurchaseOrderListChangeOrder };

/**
 * The table a change order goes in. The backend keeps one submitted for approval
 * as "Draft" (its approval status says Pending or Approved), so it goes by its
 * stage, as on the change order's own screens.
 */
function changeOrderTableStatus(changeOrder: PurchaseOrderListChangeOrder): string {
  const isDraft = /^\s*draft\s*$/i.test(changeOrder.status);
  const stage = isDraft ? changeOrderStage(changeOrder) : null;
  if (stage === 'pendingApproval') {
    return 'Pending Approval';
  }
  if (stage === 'readyForSignature') {
    return 'Ready for Signature';
  }
  return changeOrder.status;
}

/** POs then change orders, each in its list's order, as rows to group by status. */
export function toPurchaseOrderStatusRows(
  orders: readonly PurchaseOrder[],
  changeOrders: readonly PurchaseOrderListChangeOrder[],
): PurchaseOrderStatusRow[] {
  return [
    ...orders.map((order): PurchaseOrderStatusRow => ({ type: 'PO', key: `po-${order.id}`, status: order.status, order })),
    ...changeOrders.map(
      (changeOrder): PurchaseOrderStatusRow => ({
        type: 'CO',
        key: `co-${changeOrder.id}`,
        status: changeOrderTableStatus(changeOrder),
        changeOrder,
      }),
    ),
  ];
}

function rowName(row: PurchaseOrderStatusRow): string {
  return row.type === 'PO' ? row.order.name : row.changeOrder.name;
}

function getColumns(
  onOrderPress: (order: PurchaseOrder) => void,
  onChangeOrderPress: (changeOrder: PurchaseOrderListChangeOrder) => void,
): DataTableColumn<PurchaseOrderStatusRow>[] {
  return [
    {
      key: 'name',
      label: 'Name',
      width: 120,
      isLink: true,
      getValue: rowName,
      onPress: (row) => (row.type === 'PO' ? onOrderPress(row.order) : onChangeOrderPress(row.changeOrder)),
    },
    { key: 'type', label: 'Type', width: 56, getValue: (row) => row.type },
    {
      key: 'projectName',
      label: 'Project',
      width: 180,
      getValue: (row) => (row.type === 'PO' ? row.order.projectName : row.changeOrder.projectName),
    },
    {
      key: 'totalAmount',
      label: 'Total Amount',
      width: 100,
      grow: true,
      getValue: (row) => formatCurrency(row.type === 'PO' ? row.order.totalAmount : row.changeOrder.totalAmount),
    },
  ];
}

/** Each table shows up to 10 rows; with more, its rows scroll. */
const MAX_VISIBLE_ROWS = 10;

type PurchaseOrderStatusTableProps = {
  rows: PurchaseOrderStatusRow[];
  status: LoadStatus;
  onRetry: () => void;
  /** Tapping a PO's name opens its details. */
  onOrderPress: (order: PurchaseOrder) => void;
  /** Tapping a change order's name opens it. */
  onChangeOrderPress: (changeOrder: PurchaseOrderListChangeOrder) => void;
};

/** The POs and change orders with one status, in one table, on the Purchase Orders screen. */
export function PurchaseOrderStatusTable({
  rows,
  status,
  onRetry,
  onOrderPress,
  onChangeOrderPress,
}: PurchaseOrderStatusTableProps): React.JSX.Element {
  const columns = useMemo(() => getColumns(onOrderPress, onChangeOrderPress), [onOrderPress, onChangeOrderPress]);
  return (
    <DataTable
      columns={columns}
      rows={rows}
      getRowKey={(row) => row.key}
      emptyText="No purchase orders or change orders yet."
      maxVisibleRows={MAX_VISIBLE_ROWS}
      status={status}
      errorText="Unable to load purchase orders."
      onRetry={onRetry}
    />
  );
}

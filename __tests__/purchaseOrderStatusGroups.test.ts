import { toPurchaseOrderStatusRows } from '../src/components/PurchaseOrderStatusTable';
import { clearChangeOrderApprovalStatuses, rememberChangeOrderApprovalStatus } from '../src/services/changeOrderApprovalStore';
import { PurchaseOrderListChangeOrder } from '../src/types/purchaseOrder';
import { groupPurchaseOrdersByStatus } from '../src/utils/purchaseOrderStatus';

function po(id: string, status: string): { id: string; status: string } {
  return { id, status };
}

function summary(groups: ReturnType<typeof groupPurchaseOrdersByStatus<{ id: string; status: string }>>) {
  return groups.map((group) => [group.status, group.orders.map((order) => order.id)]);
}

describe('groupPurchaseOrdersByStatus', () => {
  it('shows Draft, then Approval, then Ready for Signature, then Signed', () => {
    const groups = groupPurchaseOrdersByStatus([
      po('a', 'Signed by both sides'),
      po('b', 'Signed'),
      po('c', 'Ready for Signature'),
      po('d', 'Draft'),
      po('e', 'New'),
      po('f', 'Pending Approval'),
      po('g', ''),
      po('h', 'Signed'),
      po('i', 'Approved'),
    ]);

    expect(summary(groups)).toEqual([
      ['Draft', ['d']],
      ['Approval', ['f', 'i']],
      ['Ready for Signature', ['c']],
      ['Signed', ['b', 'h']],
    ]);
  });

  it('ignores case and spacing but keeps "Signed by both sides" out of "Signed"', () => {
    const groups = groupPurchaseOrdersByStatus([
      po('a', 'signed'),
      po('b', ' SIGNED '),
      po('c', 'Signed  by Both   Sides'),
      po('d', ' ready  for SIGNATURE'),
    ]);

    expect(summary(groups)).toEqual([
      ['Ready for Signature', ['d']],
      ['Signed', ['a', 'b']],
    ]);
  });

  it('puts any approval status in Approval, but not a refusal', () => {
    const groups = groupPurchaseOrdersByStatus([
      po('a', 'Approval'),
      po('b', 'Submitted'),
      po('c', 'Not Approved'),
      po('d', 'Rejected'),
      po('e', 'Approval Rejected'),
    ]);
    expect(summary(groups)).toEqual([['Approval', ['a', 'b']]]);
  });

  it('leaves out statuses with no POs', () => {
    expect(summary(groupPurchaseOrdersByStatus([po('a', 'Signed')]))).toEqual([['Signed', ['a']]]);
    expect(summary(groupPurchaseOrdersByStatus([po('a', 'draft'), po('b', 'New')]))).toEqual([['Draft', ['a']]]);
    expect(groupPurchaseOrdersByStatus([po('a', 'New'), po('b', 'Cancelled')])).toEqual([]);
    expect(groupPurchaseOrdersByStatus([])).toEqual([]);
  });
});

describe('toPurchaseOrderStatusRows', () => {
  afterEach(() => clearChangeOrderApprovalStatuses());

  function changeOrder(id: string, status: string): PurchaseOrderListChangeOrder {
    return {
      id,
      name: `Job-CO#${id}`,
      status,
      totalAmount: 100,
      purchaseOrderName: 'Job-PO#0001139',
      purchaseOrderId: 'po1',
      projectName: 'Project',
    };
  }

  it('puts a Draft change order submitted for approval in Approval, and an approved one in Ready for Signature', () => {
    rememberChangeOrderApprovalStatus('pending', 'Pending');
    rememberChangeOrderApprovalStatus('approved', 'Approved');
    const rows = toPurchaseOrderStatusRows(
      [],
      [changeOrder('draft', 'Draft'), changeOrder('pending', 'Draft'), changeOrder('approved', 'Draft'), changeOrder('signed', 'Signed')],
    );
    const groups = groupPurchaseOrdersByStatus(rows).map((group) => [group.status, group.orders.map((row) => row.key)]);
    expect(groups).toEqual([
      ['Draft', ['co-draft']],
      ['Approval', ['co-pending']],
      ['Ready for Signature', ['co-approved']],
      ['Signed', ['co-signed']],
    ]);
  });
});

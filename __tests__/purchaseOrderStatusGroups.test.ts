import { groupPurchaseOrdersByStatus } from '../src/utils/purchaseOrderStatus';

function po(id: string, status: string): { id: string; status: string } {
  return { id, status };
}

function summary(groups: ReturnType<typeof groupPurchaseOrdersByStatus<{ id: string; status: string }>>) {
  return groups.map((group) => [group.status, group.orders.map((order) => order.id)]);
}

describe('groupPurchaseOrdersByStatus', () => {
  it('shows only Ready for Signature, then Signed, then Draft', () => {
    const groups = groupPurchaseOrdersByStatus([
      po('a', 'Signed by both sides'),
      po('b', 'Signed'),
      po('c', 'Ready for Signature'),
      po('d', 'Draft'),
      po('e', 'New'),
      po('f', 'Pending Approval'),
      po('g', ''),
      po('h', 'Signed'),
    ]);

    expect(summary(groups)).toEqual([
      ['Ready for Signature', ['c']],
      ['Signed', ['b', 'h']],
      ['Draft', ['d']],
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
      [' ready  for SIGNATURE'.trim(), ['d']],
      ['signed', ['a', 'b']],
    ]);
  });

  it('leaves out statuses with no POs', () => {
    expect(summary(groupPurchaseOrdersByStatus([po('a', 'Signed')]))).toEqual([['Signed', ['a']]]);
    expect(summary(groupPurchaseOrdersByStatus([po('a', 'draft'), po('b', 'New')]))).toEqual([['draft', ['a']]]);
    expect(groupPurchaseOrdersByStatus([po('a', 'New'), po('b', 'Pending Approval')])).toEqual([]);
    expect(groupPurchaseOrdersByStatus([])).toEqual([]);
  });
});

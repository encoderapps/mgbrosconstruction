import { PurchaseOrderDetail } from '../src/types/purchaseOrder';
import { calculatePurchaseOrderTotals, invoiceAmountError, invoiceBalanceDue } from '../src/utils/purchaseOrderLedger';
import { isPaid, statusTone } from '../src/utils/purchaseOrderStatus';

const PO: PurchaseOrderDetail = {
  id: 'a1w1',
  name: 'PO-1007',
  status: 'Signed',
  project: '',
  projectAddress: '445 Maple Dr, Evanston, IL',
  totalAmount: 15750,
  lineItems: [],
  paymentTerms: [],
  poDate: null,
  signedDate: '2026-08-24',
  vendorSignature: null,
  signatureOnFile: null,
  signedPdfBase64: null,
  signedChangeOrderFiles: [],
  opportunityId: null,
  changeOrders: [
    { id: 'co1', name: 'CO-1001', status: 'Signed', amount: 2500 },
    { id: 'co2', name: 'CO-1002', status: 'Ready for Signature', amount: 500 },
  ],
  invoices: [{ id: 'inv1', name: 'BR-1001', status: 'Paid', amount: 4000 }],
};

describe('calculatePurchaseOrderTotals', () => {
  it('adds approved change orders and counts every active invoice, paid or not', () => {
    expect(calculatePurchaseOrderTotals(PO)).toEqual({
      poAmount: 15750,
      approvedChangeOrderAmount: 2500,
      totalAmount: 18250,
      totalInvoiced: 4000,
      remainingAmount: 14250,
      totalBalanceDue: 14250,
    });
  });

  it('takes what was paid on Paid and Partially Paid invoices off the total for the balance due', () => {
    const totals = calculatePurchaseOrderTotals({
      ...PO,
      totalAmount: 275,
      changeOrders: [{ id: 'co', name: 'CO', status: 'Signed', amount: 500 }],
      invoices: [
        { id: '1', name: 'INV-001', status: 'Paid', amount: 200, balanceDue: 0 },
        { id: '2', name: 'INV-002', status: 'Partially Paid', amount: 100, balanceDue: 50 },
        { id: '3', name: 'INV-003', status: 'Created', amount: 150 },
        { id: '4', name: 'INV-004', status: 'Cancelled', amount: 300 },
      ],
    });
    // 775 - (200 paid + 50 paid of the partly paid one) = 525
    expect(totals).toMatchObject({ totalAmount: 775, totalBalanceDue: 525 });
  });

  it("has no total balance due when a partly paid invoice's balance due isn't known", () => {
    expect(
      calculatePurchaseOrderTotals({
        ...PO,
        invoices: [{ id: '1', name: 'INV-001', status: 'Partially Paid', amount: 100 }],
      }),
    ).toMatchObject({ totalBalanceDue: null });
  });

  it('leaves nothing to invoice once Paid, Partially Paid and Created invoices reach the PO amount', () => {
    const totals = calculatePurchaseOrderTotals({
      ...PO,
      totalAmount: 1000,
      changeOrders: [],
      invoices: [
        { id: '1', name: 'INV-001', status: 'Paid', amount: 300 },
        { id: '2', name: 'INV-002', status: 'Created', amount: 200 },
        { id: '3', name: 'INV-003', status: 'Partially Paid', amount: 400 },
        { id: '4', name: 'INV-004', status: 'Created', amount: 100 },
      ],
    });
    expect(totals).toMatchObject({ totalAmount: 1000, totalInvoiced: 1000, remainingAmount: 0 });
  });

  it('only lets approved change orders raise what can be invoiced', () => {
    const base = {
      ...PO,
      totalAmount: 1000,
      invoices: [{ id: '1', name: 'INV-001', status: 'Created', amount: 1000 }],
    };
    expect(
      calculatePurchaseOrderTotals({ ...base, changeOrders: [{ id: 'co', name: 'CO', status: 'Approved', amount: 450 }] }),
    ).toMatchObject({ approvedChangeOrderAmount: 450, totalAmount: 1450, remainingAmount: 450 });
    for (const status of ['Draft', 'Created', 'Pending Approval', 'Ready for Signature', 'Rejected', 'Approval Rejected']) {
      expect(
        calculatePurchaseOrderTotals({ ...base, changeOrders: [{ id: 'co', name: 'CO', status, amount: 450 }] }),
      ).toMatchObject({ approvedChangeOrderAmount: 0, remainingAmount: 0 });
    }
  });

  it('leaves out cancelled or voided invoices, and the one being edited', () => {
    const totals = calculatePurchaseOrderTotals(
      {
        ...PO,
        totalAmount: 1000,
        changeOrders: [],
        invoices: [
          { id: '1', name: 'A', status: 'Created', amount: 300 },
          { id: '2', name: 'B', status: 'Cancelled', amount: 500 },
          { id: '3', name: 'C', status: 'Created', amount: 200 },
        ],
      },
      '3',
    );
    expect(totals).toMatchObject({ totalInvoiced: 300, remainingAmount: 700 });
  });

  it("has no total or remaining amount when the change orders or invoices couldn't be loaded", () => {
    expect(calculatePurchaseOrderTotals({ ...PO, changeOrders: null })).toMatchObject({
      totalAmount: null,
      remainingAmount: null,
    });
    expect(calculatePurchaseOrderTotals({ ...PO, invoices: null })).toMatchObject({
      totalAmount: 18250,
      totalInvoiced: null,
      remainingAmount: null,
    });
  });

  it('keeps cents exact', () => {
    const totals = calculatePurchaseOrderTotals({
      ...PO,
      totalAmount: 0.1,
      changeOrders: [{ id: 'co', name: 'CO', status: 'Signed', amount: 0.2 }],
      invoices: [{ id: 'a', name: 'A', status: 'Unpaid', amount: 0.1 }],
    });
    expect(totals).toMatchObject({ totalAmount: 0.3, totalInvoiced: 0.1, remainingAmount: 0.2 });
  });
});

describe('invoiceAmountError', () => {
  it('allows up to what is left, and nothing over it or not over 0', () => {
    expect(invoiceAmountError(100, 100)).toBeNull();
    expect(invoiceAmountError(0.1 + 0.2, 0.3)).toBeNull();
    expect(invoiceAmountError(150, 100)).toBe('Invoice amount cannot exceed the remaining PO amount of $100.00.');
    expect(invoiceAmountError(500, 450)).toBe('Invoice amount cannot exceed the remaining PO amount of $450.00.');
    expect(invoiceAmountError(null, 100)).toBe('Please enter an amount greater than 0, e.g. 150 or 150.75.');
    expect(invoiceAmountError(10, 0)).toBe('There is no amount left to invoice on this purchase order.');
  });
});

describe('invoiceBalanceDue', () => {
  it("uses the API's figure, else nothing on a Paid invoice and all of an unpaid one", () => {
    expect(invoiceBalanceDue({ id: '1', name: 'A', status: 'Partially Paid', amount: 400, balanceDue: 200 })).toBe(200);
    expect(invoiceBalanceDue({ id: '1', name: 'A', status: 'Paid', amount: 300 })).toBe(0);
    expect(invoiceBalanceDue({ id: '1', name: 'A', status: 'Created', amount: 200 })).toBe(200);
    expect(invoiceBalanceDue({ id: '1', name: 'A', status: 'Partially Paid', amount: 400 })).toBeNull();
  });
});

describe('status helpers', () => {
  it('only treats a fully paid invoice as paid', () => {
    expect(isPaid('Paid')).toBe(true);
    expect(isPaid(' paid ')).toBe(true);
    expect(isPaid('Unpaid')).toBe(false);
    expect(isPaid('Not Paid')).toBe(false);
    expect(isPaid('Partially Paid')).toBe(false);
  });

  it('colours done, waiting and other statuses', () => {
    expect(statusTone('Signed')).toBe('success');
    expect(statusTone('Paid')).toBe('success');
    expect(statusTone('Ready for Signature')).toBe('warning');
    expect(statusTone('Draft')).toBeNull();
    // The three invoice statuses.
    expect(statusTone('Created')).toBeNull();
    expect(statusTone('Partially Paid')).toBe('warning');
    expect(statusTone('Paid')).toBe('success');
  });
});

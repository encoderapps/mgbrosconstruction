import { fetchInvoices } from '../src/services/invoiceService';
import { fetchPurchaseOrderDetail } from '../src/services/purchaseOrderDetailService';
import { fetchAllPurchaseOrders, fetchPurchaseOrders } from '../src/services/purchaseOrderService';
import { salesforceGet } from '../src/services/salesforceClient';
import { toDateOnlyString } from '../src/utils/dateValidation';

jest.mock('../src/services/salesforceClient', () => ({
  salesforceGet: jest.fn(),
}));

const mockedGet = salesforceGet as jest.MockedFunction<typeof salesforceGet>;

afterEach(() => {
  mockedGet.mockReset();
});

describe('fetchPurchaseOrders', () => {
  it('requests the given view for the account and maps the records', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      count: 1,
      purchaseOrders: [
        {
          id: 'a1w1',
          name: 'Job-PO#0001122',
          status: 'Signed by both sides',
          paidAmount: 0,
          vendor: 'ABC Construction Services',
          createdDate: '2026-09-29T20:21:34.000Z',
          totalAmount: 1400,
          projectName: '[TEST] 666 Post Street - Test Account',
        },
      ],
    });

    const result = await fetchPurchaseOrders('001ACCOUNT', 'all');

    expect(mockedGet).toHaveBeenCalledTimes(1);
    expect(mockedGet).toHaveBeenCalledWith(expect.stringMatching(/\/purchaseorders$/), {
      accountId: '001ACCOUNT',
      view: 'all',
    });
    expect(result).toEqual({
      count: 1,
      items: [
        {
          id: 'a1w1',
          name: 'Job-PO#0001122',
          status: 'Signed by both sides',
          paidAmount: 0,
          vendor: 'ABC Construction Services',
          // The timestamp's calendar date on this machine (it differs by time zone).
          createdDate: toDateOnlyString(new Date('2026-09-29T20:21:34.000Z')),
          totalAmount: 1400,
          projectName: '[TEST] 666 Post Street - Test Account',
        },
      ],
    });
  });

  it('returns the latest purchase orders for view=home with the total count from view=all', async () => {
    const order = { id: 'a1w1', name: 'PO-1', status: 'Signed', paidAmount: 0, vendor: 'ABC', createdDate: null };
    mockedGet.mockImplementation(async (_url, params) =>
      params?.view === 'home'
        ? { success: true, count: 1, purchaseOrders: [order] }
        : { success: true, count: 12, purchaseOrders: [] },
    );

    const result = await fetchPurchaseOrders('001ACCOUNT', 'home');

    expect(mockedGet).toHaveBeenCalledWith(expect.any(String), { accountId: '001ACCOUNT', view: 'home' });
    expect(mockedGet).toHaveBeenCalledWith(expect.any(String), { accountId: '001ACCOUNT', view: 'all' });
    expect(result.items.map((item) => item.id)).toEqual(['a1w1']);
    expect(result.count).toBe(12);
  });

  it('falls back to the returned count when the total for view=home cannot be loaded', async () => {
    const order = { id: 'a1w1', name: 'PO-1', status: 'Signed', paidAmount: 0, vendor: 'ABC', createdDate: null };
    mockedGet.mockImplementation(async (_url, params) => {
      if (params?.view === 'all') {
        throw new Error('Network Error');
      }
      return { success: true, count: 1, purchaseOrders: [order] };
    });

    await expect(fetchPurchaseOrders('001ACCOUNT', 'home')).resolves.toMatchObject({ count: 1 });
  });

  it('fills in missing fields', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      count: 1,
      purchaseOrders: [{ id: 'a1w2', name: null, status: null, paidAmount: null, vendor: null, createdDate: null }],
    });

    const { items } = await fetchPurchaseOrders('001ACCOUNT', 'all');

    expect(items[0]).toEqual({
      id: 'a1w2',
      name: '',
      status: '',
      paidAmount: 0,
      vendor: '',
      createdDate: null,
      totalAmount: 0,
      projectName: '',
    });
  });

  it('throws the API message when the request is unsuccessful', async () => {
    mockedGet.mockResolvedValue({ success: false, message: 'accountId is required.', count: 0, purchaseOrders: [] });

    await expect(fetchPurchaseOrders('', 'all')).rejects.toThrow('accountId is required.');
  });
});

describe('fetchAllPurchaseOrders', () => {
  it('returns every change order, linked to its PO by name', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      count: 1,
      purchaseOrders: [
        { id: 'a1w1', name: 'Job-PO#0001135', status: 'Signed', paidAmount: 0, vendor: 'ABC', createdDate: null },
      ],
      changeOrders: [
        {
          id: 'a1u1',
          name: 'Job-CO#0000552',
          status: 'Signed by Vendor',
          totalAmount: 500,
          source: 'Job Change Order',
          purchaseOrderName: 'Job-PO#0001135',
          projectName: '[TEST] 666 Post Street - Test Account',
        },
        {
          id: 'a6X1',
          name: null,
          status: null,
          totalAmount: null,
          purchaseOrderName: 'J-PO#0000004',
          projectName: null,
        },
      ],
    });

    const result = await fetchAllPurchaseOrders('001ACCOUNT');

    expect(mockedGet).toHaveBeenCalledWith(expect.any(String), { accountId: '001ACCOUNT', view: 'all' });
    expect(result.count).toBe(1);
    expect(result.changeOrders).toEqual([
      {
        id: 'a1u1',
        name: 'Job-CO#0000552',
        status: 'Signed by Vendor',
        totalAmount: 500,
        source: 'Job Change Order',
        purchaseOrderName: 'Job-PO#0001135',
        purchaseOrderId: 'a1w1',
        projectName: '[TEST] 666 Post Street - Test Account',
      },
      {
        id: 'a6X1',
        name: '',
        status: '',
        totalAmount: 0,
        purchaseOrderName: 'J-PO#0000004',
        purchaseOrderId: null,
        projectName: '',
      },
    ]);
  });
});

describe('fetchInvoices', () => {
  it('uses totalRecords as the count', async () => {
    mockedGet.mockResolvedValue({ success: true, totalRecords: 55, invoices: [] });

    const result = await fetchInvoices('001ACCOUNT', 'recent');

    expect(mockedGet).toHaveBeenCalledWith(expect.stringMatching(/\/bookkeeping\/fetch$/), {
      accountId: '001ACCOUNT',
      view: 'recent',
    });
    expect(result).toEqual({ items: [], count: 55 });
  });

  it('maps each invoice, reading text amounts and leaving missing values empty (shown as a dash)', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      totalRecords: 2,
      invoices: [
        {
          id: 'a1k1',
          invoiceNumber: 'BR-000027379',
          vendorNumber: 'V-77',
          // The invoice's own amount, not the PO's total.
          invoiceAmount: '200.00',
          totalAmount: '5000.00',
          status: 'Created',
          project: null,
          relatedToJobName: 'ABC Construction opportunity',
        },
        { invoiceId: 'a0n2', invoiceNumber: null, vendorInvoiceNumber: null, totalAmount: null, status: null },
        {
          id: 'a1k3',
          invoiceNumber: 'BR-3',
          vendorInvoiceNumber: 'V-OLD',
          project: 'Main St Remodel',
          relatedToJobName: 'Main St job',
        },
      ],
    });

    const { items } = await fetchInvoices('001ACCOUNT', 'all');

    expect(items).toEqual([
      {
        id: 'a1k1',
        invoiceNumber: 'BR-000027379',
        vendorInvoiceNumber: 'V-77',
        amount: 200,
        status: 'Created',
        projectName: 'ABC Construction opportunity',
      },
      { id: 'a0n2', invoiceNumber: '', vendorInvoiceNumber: '', amount: null, status: '', projectName: '' },
      // The project's own name wins over the job's; the older vendorInvoiceNumber still reads.
      {
        id: 'a1k3',
        invoiceNumber: 'BR-3',
        vendorInvoiceNumber: 'V-OLD',
        amount: null,
        status: '',
        projectName: 'Main St Remodel',
      },
    ]);
  });
});

describe('fetchPurchaseOrderDetail', () => {
  it('joins the project address into one line', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        id: 'a1w1',
        name: 'Job-PO#0001122',
        status: 'Signed by both sides',
        project: '[TEST] 666 Post Street - Test Account',
        projectAddress: {
          street: '666 Post Street',
          city: 'San Francisco',
          state: 'CA',
          postalCode: '94109',
          country: 'US',
        },
        totalAmount: 0,
        paymentTerms: [],
      },
    });

    const detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');

    expect(mockedGet).toHaveBeenCalledWith(expect.stringMatching(/\/purchaseorderdetail$/), {
      poId: 'a1w1',
      accountId: '001ACCOUNT',
    });
    expect(detail.projectAddress).toBe('666 Post Street, San Francisco, CA 94109');
    expect(detail.paymentTerms).toEqual([]);
  });

  it('maps the signature on file, and the vendor signature once signed', async () => {
    const purchaseOrder = {
      id: 'a1wQL000008z68mYAA',
      name: 'Job-PO#0001142',
      status: 'Ready For Signature',
      project: null,
      projectAddress: null,
      totalAmount: 0,
      paymentTerms: null,
      subcontractorFullName: ' Sachin Ramesh Tendulkar ',
      // Line breaks inside the base64 are dropped.
      signatureBase64Data: 'iVBORw0K\nGgoSIG',
      signatureInitialsBase64Data: 'iVBORw0KGgoINI',
      signedDate: '2026-10-14',
      vendorSigned: false,
      vendorSignedDate: null,
    };
    mockedGet.mockResolvedValue({ success: true, purchaseOrder });

    const unsigned = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');

    expect(unsigned.signatureOnFile).toEqual({
      name: 'Sachin Ramesh Tendulkar',
      imageBase64: 'iVBORw0KGgoSIG',
      initialsImageBase64: 'iVBORw0KGgoINI',
      date: '2026-10-14',
    });
    expect(unsigned.signedDate).toBeNull();
    expect(unsigned.vendorSignature).toBeNull();

    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: { ...purchaseOrder, status: 'Signed', vendorSigned: true, vendorSignedDate: '2026-10-15' },
    });
    const signed = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');

    expect(signed.signedDate).toBe('2026-10-15');
    expect(signed.vendorSignature).toEqual({
      name: 'Sachin Ramesh Tendulkar',
      fontId: null,
      imageBase64: 'iVBORw0KGgoSIG',
      date: '2026-10-15',
    });
  });

  it('maps the signed change order files of both kinds, skipping any without a PDF', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        id: 'a6bQL000001ocKrYAI',
        name: 'J-PO#0000006',
        status: 'Signed',
        signedMyJobChangeOrderFiles: [
          {
            signedDate: '2026-11-30',
            fileName: 'Signed_CO_J-CO_0000029_Anderson_Builders_LLC.pdf',
            // Line breaks inside the base64 are dropped.
            pdfBase64Data: 'JVBERi0x\nLjcK',
            bkFileId: 'a61QL000008Nw1tYAC',
          },
          { signedDate: '2026-11-30', fileName: 'Signed_CO_J-CO_0000030.pdf', pdfBase64Data: null },
        ],
        signedJobChangeOrderFiles: [
          { signedDate: null, fileName: 'Signed_CO_Job-CO_0000031.pdf', pdfBase64Data: 'data:application/pdf;base64,JVBERi0y' },
        ],
      },
    });

    const detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a6bQL000001ocKrYAI');

    expect(detail.signedChangeOrderFiles).toEqual([
      { fileName: 'Signed_CO_J-CO_0000029_Anderson_Builders_LLC.pdf', signedDate: '2026-11-30', pdfBase64: 'JVBERi0xLjcK' },
      { fileName: 'Signed_CO_Job-CO_0000031.pdf', signedDate: null, pdfBase64: 'JVBERi0y' },
    ]);
  });

  it("never shows the registration signature's date as the PO's signing date", async () => {
    const purchaseOrder = {
      id: 'a1w2',
      name: 'Job-PO#0001143',
      status: 'Signed',
      subcontractorFullName: 'Sachin Ramesh Tendulkar',
      signatureBase64Data: 'iVBORw0KGgoSIG',
      // The registration signature's date, the same on every PO.
      signedDate: '2026-10-14',
      vendorSigned: true,
      vendorSignedDate: null,
    };

    mockedGet.mockResolvedValue({ success: true, purchaseOrder });
    expect((await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w2')).signedDate).toBeNull();

    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        ...purchaseOrder,
        signedPurchaseOrderFiles: [
          { signedDate: '2026-11-02', pdfBase64Data: 'JVBERi0x' },
          { signedDate: '2026-11-20', pdfBase64Data: 'JVBERi0y' },
        ],
      },
    });
    expect((await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w2')).signedDate).toBe('2026-11-20');
  });

  it('has no signature on file when the API sends none', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: { id: 'a1w1', name: 'PO', status: 'Draft', project: null, projectAddress: null, totalAmount: 0, paymentTerms: null },
    });

    await expect(fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1')).resolves.toMatchObject({
      signatureOnFile: null,
      vendorSignature: null,
      signedDate: null,
      opportunityId: null,
    });
  });

  it("reads the PO's job (opportunityId), for creating invoices on it", async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        id: 'a1w1',
        name: 'PO',
        status: 'Signed',
        project: 'ABC Construction opportunity',
        projectAddress: null,
        totalAmount: 0,
        paymentTerms: null,
        opportunityId: ' 006QL00000iYFEtYAO ',
      },
    });

    await expect(fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1')).resolves.toMatchObject({
      opportunityId: '006QL00000iYFEtYAO',
    });
  });

  it("maps the PO's invoices from bookkeepingRecords", async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        id: 'a1wQL0000091T61YAE',
        name: 'Job-PO#0001147',
        status: 'Signed',
        project: null,
        projectAddress: null,
        totalAmount: 0,
        paymentTerms: null,
        bookkeepingRecords: [
          {
            id: 'a1kQL0000bGuqjuYAB',
            name: 'BR-000027381',
            recordNumber: 'BR-000027381',
            vendorNumber: null,
            status: 'Created',
            totalAmount: 0,
            paidAmount: 0,
          },
          { id: 'a1k2', recordNumber: 'BR-000027382', vendorNumber: ' INV-7 ', status: 'Paid', totalAmount: '250.50' },
          // Newer records: invoiceAmount is the invoice's own; totalAmount is the PO's.
          { id: 'a1k3', recordNumber: 'BR-000027383', status: 'Created', invoiceAmount: 200, totalAmount: 5000 },
        ],
      },
    });

    const detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');

    expect(detail.invoices).toEqual([
      { id: 'a1kQL0000bGuqjuYAB', name: 'BR-000027381', vendorInvoiceNumber: '', status: 'Created', amount: 0, projectName: '' },
      { id: 'a1k2', name: 'BR-000027382', vendorInvoiceNumber: 'INV-7', status: 'Paid', amount: 250.5, projectName: '' },
      { id: 'a1k3', name: 'BR-000027383', vendorInvoiceNumber: '', status: 'Created', amount: 200, projectName: '' },
    ]);
  });

  it('leaves the invoices null when the API does not send them', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: { id: 'a1w1', name: 'PO', status: 'Signed', project: null, projectAddress: null, totalAmount: 0, paymentTerms: null },
    });

    await expect(fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1')).resolves.toMatchObject({ invoices: null });
  });

  it('maps line items and falls back to their sum when the total is 0', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        id: 'a1w1',
        name: 'Job-PO#0001115',
        status: 'Signed by both sides',
        project: null,
        projectAddress: null,
        totalAmount: 0,
        poDetails: [
          {
            unitPrice: 400,
            quantity: 1,
            productOrService: 'Service',
            description: '<p>Duct work 1st floor</p>',
            category: 'HVAC Service',
            amount: 400,
          },
          {
            unitPrice: 400,
            quantity: 1,
            productOrService: 'Service',
            description: null,
            category: 'Plumbing Service',
            amount: 400,
          },
        ],
        paymentTerms: '[{&quot;description&quot;:false,&quot;percentage&quot;:25,&quot;amount&quot;:&quot;100.00&quot;}]',
      },
    });

    const detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');

    expect(detail.totalAmount).toBe(800);
    expect(detail.lineItems.map((lineItem) => lineItem.description)).toEqual(['Duct work 1st floor', '']);
    // The amount is recalculated from the total (25% of $800), not the API's "100.00".
    expect(detail.paymentTerms).toEqual([{ id: 'term-0', percentage: 25, description: '', amount: 200 }]);
  });

  it("shows only the PO's own line items when poDetails also holds the change orders'", async () => {
    const item = (category: string, amount: number) => ({
      unitPrice: amount, quantity: 1, productOrService: 'Service', description: null, category, amount,
    });
    const respond = (changeOrderAmount: number | null, poDetails: ReturnType<typeof item>[]) =>
      mockedGet.mockResolvedValue({
        success: true,
        purchaseOrder: {
          id: 'a1w1', name: 'Job-PO#0001159', status: 'Signed', project: null, projectAddress: null,
          totalAmount: 275, changeOrderAmount, poDetails, paymentTerms: null,
        },
      });
    const all = [item('Framing Service', 110), item('Framing Service', 165), item('Carpet Service', 100), item('Architect', 870)];

    respond(970, all);
    let detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');
    expect(detail.lineItems.map((lineItem) => lineItem.amount)).toEqual([110, 165]);
    expect(detail.totalAmount).toBe(275);

    // Totals that don't add up to PO + change orders: every item is kept.
    respond(500, all);
    detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');
    expect(detail.lineItems).toHaveLength(4);
    respond(null, all.slice(0, 2));
    detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');
    expect(detail.lineItems).toHaveLength(2);
  });

  it('uses contractedAmount as the PO amount when the API sends it', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        id: 'a1w1', name: 'Job-PO#0001159', status: 'Signed', project: null, projectAddress: null,
        totalAmount: 275, contractedAmount: 1145, changeOrderAmount: 970, poDetails: [], paymentTerms: null,
      },
    });
    const detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');
    expect(detail.totalAmount).toBe(1145);
  });

  it('coerces numeric strings in line items and treats unparseable values as 0', async () => {
    mockedGet.mockResolvedValue({
      success: true,
      purchaseOrder: {
        id: 'a1w1',
        name: 'Job-PO#0001115',
        status: 'Ready for Signature',
        project: null,
        projectAddress: null,
        totalAmount: null,
        poDetails: [
          { unitPrice: '250.50', quantity: '2', productOrService: null, description: null, category: null, amount: 'abc' },
        ],
        paymentTerms: null,
      },
    });

    const detail = await fetchPurchaseOrderDetail('001ACCOUNT', 'a1w1');

    expect(detail.lineItems[0]).toMatchObject({ quantity: 2, unitPrice: 250.5, amount: 0 });
    expect(detail.totalAmount).toBe(0);
  });

  it('throws when the purchase order is missing', async () => {
    mockedGet.mockResolvedValue({ success: false, purchaseOrder: null, message: 'poId is required.' });

    await expect(fetchPurchaseOrderDetail('001ACCOUNT', '')).rejects.toThrow('poId is required.');
  });
});

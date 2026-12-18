import axios, { AxiosError, AxiosHeaders } from 'axios';
import { createPurchaseOrderInvoice, parseInvoiceAmount } from '../src/services/purchaseOrderInvoiceService';
import { NewPurchaseOrderInvoice } from '../src/types/purchaseOrderInvoice';

jest.mock('../src/services/salesforceAuthService', () => ({
  getStoredSalesforceAccessToken: jest.fn().mockResolvedValue('token'),
  fetchSalesforceAccessToken: jest.fn().mockResolvedValue('token'),
}));

const mockedAxiosRequest = jest.spyOn(axios, 'request');
/** Resolves the HTTP request with `body` as its JSON. */
const respondWith = (body: unknown): void => {
  mockedAxiosRequest.mockResolvedValue({ data: body });
};

const ACCOUNT_ID = '001QL00002WQD8ZYAX';
const PO_ID = 'a1wQL000008jY5sYAE';
// Fixed "today", so the due-date check is predictable.
const TODAY = new Date(2026, 9, 15, 10, 30);

function newInvoice(overrides: Partial<NewPurchaseOrderInvoice> = {}): NewPurchaseOrderInvoice {
  return {
    poId: PO_ID,
    amount: '150',
    vendorInvoiceNumber: 'INV-0017655',
    dueDate: '2026-12-19',
    ...overrides,
  };
}

/** The API's response for a created invoice. */
function createdResponse(overrides: Record<string, unknown> = {}) {
  return {
    isNewBookkeepingRecord: false,
    bookkeepingRecordNumber: 'BR-000027390',
    bookkeepingRecordId: 'a0nQL00000GkUl3YAF',
    bookkeepingProductAmount: 150.0,
    dueDate: '2026-12-19',
    date: '2026-10-15',
    invoiceAmount: 150,
    jobPurchaseOrderName: 'Job-PO#0001156',
    jobPurchaseOrderId: PO_ID,
    purchaseOrderType: 'Job Purchase Order',
    status: 'Created',
    recordType: 'Bill',
    vendorInvoiceNumber: 'INV-0017655',
    invoiceNumber: 'BR-000027390',
    invoiceId: 'a0nQL00000GkUl3YAF',
    message: 'Invoice and Bookkeeping Product created successfully.',
    success: true,
    ...overrides,
  };
}

beforeAll(() => {
  jest.useFakeTimers({ now: TODAY, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout'] });
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterAll(() => {
  jest.useRealTimers();
});

afterEach(() => {
  mockedAxiosRequest.mockReset();
});

describe('parseInvoiceAmount', () => {
  it('reads a positive amount with up to 2 decimals, ignoring $, commas and spaces', () => {
    expect(parseInvoiceAmount('150')).toBe(150);
    expect(parseInvoiceAmount(' $1,250.50 ')).toBe(1250.5);
    expect(parseInvoiceAmount('0.75')).toBe(0.75);
  });

  it('rejects empty, zero, negative, non-numeric or over-precise amounts', () => {
    for (const value of ['', '0', '0.00', '-5', 'abc', '1.234', '1.2.3']) {
      expect(parseInvoiceAmount(value)).toBeNull();
    }
  });
});

/** More than any test invoice, so only the cap tests run into it. */
const PLENTY = 1_000_000;
const create = (input: NewPurchaseOrderInvoice, remainingAmount = PLENTY) =>
  createPurchaseOrderInvoice(ACCOUNT_ID, input, remainingAmount);

describe('createPurchaseOrderInvoice', () => {
  it('refuses an amount over what is left to invoice on the PO, without calling the API', async () => {
    await expect(create(newInvoice({ amount: '150' }), 100)).rejects.toThrow(
      'Invoice amount cannot exceed the remaining PO amount of $100.00.',
    );
    await expect(create(newInvoice({ amount: '1' }), 0)).rejects.toThrow(
      'There is no amount left to invoice on this purchase order.',
    );
    expect(mockedAxiosRequest).not.toHaveBeenCalled();
  });

  it('accepts an amount equal to what is left to invoice', async () => {
    respondWith(createdResponse());
    await expect(create(newInvoice({ amount: '100' }), 100)).resolves.toMatchObject({ status: 'Created' });
  });

  it('POSTs the invoice to bookkeeping/invoice/create and returns it as created', async () => {
    respondWith(createdResponse());

    await expect(
      create(newInvoice({ amount: '1,250.50', vendorInvoiceNumber: '  INV-0017655 ' })),
    ).resolves.toEqual({
      id: 'a0nQL00000GkUl3YAF',
      invoiceNumber: 'BR-000027390',
      vendorInvoiceNumber: 'INV-0017655',
      status: 'Created',
      dueDate: '2026-12-19',
    });
    expect(mockedAxiosRequest).toHaveBeenCalledTimes(1);
    expect(mockedAxiosRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'post',
        url: expect.stringMatching(/\/services\/apexrest\/bookkeeping\/invoice\/create\/$/),
        // No notes and no status: the API creates it as Created.
        data: {
          jobPurchaseOrderId: PO_ID,
          accountId: ACCOUNT_ID,
          invoiceAmount: 1250.5,
          vendorNumber: 'INV-0017655',
          dueDate: '2026-12-19',
        },
        headers: expect.objectContaining({ Authorization: 'Bearer token' }),
      }),
    );
  });

  it('sends a MyJob purchase order as myJobPurchaseOrderId, with the notes', async () => {
    const MY_JOB_PO_ID = 'a6bQL000001vu6XYAQ';
    respondWith(createdResponse({ jobPurchaseOrderId: MY_JOB_PO_ID, purchaseOrderType: 'MyJob Purchase Order' }));

    await create(newInvoice({ poId: MY_JOB_PO_ID, notes: '  First invoice testing ' }));
    expect(mockedAxiosRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          myJobPurchaseOrderId: MY_JOB_PO_ID,
          accountId: ACCOUNT_ID,
          invoiceAmount: 150,
          vendorNumber: 'INV-0017655',
          dueDate: '2026-12-19',
          notes: 'First invoice testing',
        },
      }),
    );
  });

  it('still reads the older response, with the invoice nested', async () => {
    respondWith({
      success: true,
      invoice: { id: 'a0n1', invoiceNumber: 'BR-1', vendorInvoiceNumber: 'INV-0017655', status: 'Created', dueDate: '2026-12-19' },
    });
    await expect(create(newInvoice())).resolves.toEqual({
      id: 'a0n1',
      invoiceNumber: 'BR-1',
      vendorInvoiceNumber: 'INV-0017655',
      status: 'Created',
      dueDate: '2026-12-19',
    });
  });

  it('falls back to what was sent, as Created, when the API returns no invoice', async () => {
    respondWith({ success: true, message: 'Invoice created successfully' });
    await expect(create(newInvoice())).resolves.toEqual({
      id: '',
      invoiceNumber: '',
      vendorInvoiceNumber: 'INV-0017655',
      status: 'Created',
      dueDate: '2026-12-19',
    });
  });

  it('refuses a bad amount, a missing vendor invoice number or due date, or a past due date, without calling the API', async () => {
    await expect(create(newInvoice({ amount: '0' }))).rejects.toThrow(
      'Please enter an amount greater than 0',
    );
    await expect(create(newInvoice({ vendorInvoiceNumber: '  ' }))).rejects.toThrow(
      'Please enter the vendor invoice number.',
    );
    await expect(create(newInvoice({ dueDate: '' }))).rejects.toThrow(
      'Please select a due date.',
    );
    await expect(create(newInvoice({ dueDate: '2026-10-14' }))).rejects.toThrow(
      'The due date cannot be in the past.',
    );
    expect(mockedAxiosRequest).not.toHaveBeenCalled();
  });

  it('accepts a due date of today', async () => {
    respondWith(createdResponse({ dueDate: '2026-10-15' }));

    await expect(create(newInvoice({ dueDate: '2026-10-15' }))).resolves.toMatchObject({
      dueDate: '2026-10-15',
    });
  });

  it("throws the API's message when the invoice isn't created", async () => {
    respondWith({ success: false, message: 'Purchase order not found.' });
    await expect(create(newInvoice())).rejects.toThrow('Purchase order not found.');

    respondWith({ success: false });
    await expect(create(newInvoice())).rejects.toThrow(
      'Unable to create the invoice. Please try again.',
    );
  });

  it("throws the API's message from an error status, and a connection message when the server can't be reached", async () => {
    const config = { headers: new AxiosHeaders() };
    mockedAxiosRequest.mockRejectedValue(
      new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, undefined, {
        status: 400,
        statusText: '',
        headers: {},
        config,
        data: { success: false, message: 'Vendor invoice number already exists.' },
      }),
    );
    await expect(create(newInvoice())).rejects.toThrow(
      'Vendor invoice number already exists.',
    );

    mockedAxiosRequest.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK', config));
    await expect(create(newInvoice())).rejects.toThrow(
      'Unable to reach the server. Check your connection and try again.',
    );
  });
});

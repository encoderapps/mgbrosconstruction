import {
  SALESFORCE_ACCOUNT_CATEGORIES_URL,
  SALESFORCE_CREATE_CHANGE_ORDER_URL,
  SALESFORCE_JOB_CHANGE_ORDER_LINE_ITEMS_URL,
  SALESFORCE_MY_JOB_CHANGE_ORDER_ITEMS_URL,
  SALESFORCE_PURCHASE_ORDER_CHANGE_ORDERS_URL,
  SALESFORCE_SIGN_CHANGE_ORDER_URL,
  SALESFORCE_SUBMIT_CHANGE_ORDER_APPROVAL_URL,
} from '../constants/config';
import { EMPTY_VALUE } from '../constants/display';
import {
  AccountCategoriesApiResponse,
  AddChangeOrderItemApiResponse,
  AddJobChangeOrderLineItemApiPayload,
  AddMyJobChangeOrderItemApiPayload,
  MyJobPurchaseOrderItemsApiResponse,
  ChangeOrderDetailApiRecord,
  ChangeOrderDetailItemApiRecord,
  CreateBlankChangeOrderApiPayload,
  CreateChangeOrderApiPayload,
  CreateChangeOrderApiResponse,
  PurchaseOrderChangeOrdersApiPayload,
  PurchaseOrderChangeOrdersApiResponse,
  SignChangeOrderApiPayload,
  SignChangeOrderApiResponse,
  SubmitChangeOrderApprovalApiPayload,
  SubmitChangeOrderApprovalApiResponse,
} from '../types';
import {
  AccountCategory,
  ChangeOrderDetail,
  ChangeOrderItem,
  ChangeOrderSignature,
  ChangeOrderSummary,
  CreatedChangeOrder,
  NewChangeOrder,
  NewJobChangeOrderItem,
  MyJobPurchaseOrderItem,
  NewMyJobChangeOrderItem,
} from '../types/changeOrder';
import { isChangeOrderSigned, lineItemAmount } from '../utils/changeOrder';
import { isDateOnlyString, todayDateString } from '../utils/dateValidation';
import { htmlToPlainText } from '../utils/html';
import { toNumber } from '../utils/toNumber';
import { SignedPdf } from '../types/signedDocument';
import { loadChangeOrderApprovalStatuses, rememberChangeOrderApprovalStatus } from './changeOrderApprovalStore';
import { changeOrderSource, rememberChangeOrderSource } from './changeOrderSourceStore';
import { fetchPurchaseOrderJobId } from './purchaseOrderInvoiceService';
import { salesforceGet, salesforceSend } from './salesforceClient';

const LOAD_ERROR_MESSAGE = 'Unable to load this change order.';
const SIGN_ERROR_MESSAGE = 'Unable to sign this change order. Please try again.';
/** Used if a successful signing response leaves out the new status. */
const SIGNED_STATUS = 'Signed';

/*
 * Signing is done by the API (signChangeOrder), which doesn't return who
 * signed or in what style, so the signature shown afterwards is kept here, in
 * memory (until the app restarts).
 */
interface LocalChanges {
  signature: ChangeOrderSignature | null;
}
const localChangesById = new Map<string, LocalChanges>();

function getLocalChanges(changeOrderId: string): LocalChanges {
  let changes = localChangesById.get(changeOrderId);
  if (!changes) {
    changes = { signature: null };
    localChangesById.set(changeOrderId, changes);
  }
  return changes;
}

function toChangeOrderItem(record: ChangeOrderDetailItemApiRecord, index: number): ChangeOrderItem {
  const quantity = toNumber(record.qty) ?? 0;
  const unitPrice = toNumber(record.unitPrice) ?? 0;
  return {
    id: record.id || `change-order-item-${index}`,
    description: htmlToPlainText(record.description ?? '') || record.productOrServices?.trim() || EMPTY_VALUE,
    category: record.categoryName?.trim() ?? '',
    ...(record.serviceCategoryId?.trim() && { categoryId: record.serviceCategoryId.trim() }),
    quantity,
    unitPrice,
    amount: lineItemAmount(quantity, unitPrice),
  };
}

/** The API's change order, falling back to what the PO's change-order list said for anything missing. */
function toChangeOrderDetail(record: ChangeOrderDetailApiRecord, summary: ChangeOrderSummary): ChangeOrderDetail {
  const description = htmlToPlainText(record.description ?? '') || summary.description;
  const source = changeOrderSource(summary.id, record.source) || summary.source;
  rememberChangeOrderApprovalStatus(record.id || summary.id, record.approvalStatus);
  return {
    id: record.id || summary.id,
    name: record.name?.trim() || summary.name,
    status: record.status?.trim() || summary.status,
    amount: toNumber(record.amount) ?? summary.amount,
    description,
    ...(source && { source }),
    notes: description,
    items: (record.items ?? []).map(toChangeOrderItem),
    signature: null,
  };
}

/** Lays the signature made in this app over the API's change order. */
function withLocalChanges(changeOrder: ChangeOrderDetail): ChangeOrderDetail {
  const changes = localChangesById.get(changeOrder.id);
  if (!changes?.signature) {
    return changeOrder;
  }
  // Only shows who signed: the status is the API's.
  return { ...changeOrder, signature: { ...changes.signature } };
}

async function fetchFromApi(accountId: string, poId: string, summary: ChangeOrderSummary): Promise<ChangeOrderDetail> {
  const payload: PurchaseOrderChangeOrdersApiPayload = { accountId, poId, changeOrderId: summary.id };
  // The saved approval statuses, read in alongside: the change order's stage depends on them.
  const [data] = await Promise.all([
    salesforceSend<PurchaseOrderChangeOrdersApiResponse>(
      { method: 'post', url: SALESFORCE_PURCHASE_ORDER_CHANGE_ORDERS_URL, data: payload },
      LOAD_ERROR_MESSAGE,
    ),
    loadChangeOrderApprovalStatuses(),
  ]);
  if (!data.success) {
    throw new Error(data.message || LOAD_ERROR_MESSAGE);
  }
  if (!data.changeOrderDetail) {
    throw new Error('This change order could not be found.');
  }
  return toChangeOrderDetail(data.changeOrderDetail, summary);
}

/**
 * One change order of a purchase order, with its items (POST
 * /purchaseorderchangeorder with a changeOrderId). `summary` is the change
 * order as listed on the PO, used for anything the detail leaves out. Throws an
 * Error with a message fit to show the user.
 */
export async function fetchChangeOrderDetail(
  accountId: string,
  poId: string,
  summary: ChangeOrderSummary,
): Promise<ChangeOrderDetail> {
  return withLocalChanges(await fetchFromApi(accountId, poId, summary));
}

const ADD_ITEM_ERROR_MESSAGE = 'Unable to save the line item. Please try again.';

async function postChangeOrderItem(url: string, data: object): Promise<void> {
  const response = await salesforceSend<AddChangeOrderItemApiResponse>({ method: 'post', url, data }, ADD_ITEM_ERROR_MESSAGE);
  if (!response.success) {
    throw new Error(response.message || ADD_ITEM_ERROR_MESSAGE);
  }
}

/** The change order as the API has it now; throws if it's signed and can't be changed. */
async function fetchOpenChangeOrder(
  accountId: string,
  poId: string,
  summary: ChangeOrderSummary,
): Promise<ChangeOrderDetail> {
  const changeOrder = await fetchChangeOrderDetail(accountId, poId, summary);
  if (isChangeOrderSigned(changeOrder)) {
    throw new Error('This change order has been signed and can no longer be changed.');
  }
  return changeOrder;
}

const ACCOUNT_CATEGORIES_ERROR_MESSAGE = 'Unable to load the categories.';

/**
 * The categories a change order's line item can use (GET
 * /accountcategories?changeOrderId=…, for either kind of change order), each
 * with its service item, without repeats. Throws an Error with a message fit to show.
 */
export async function fetchAccountCategories(changeOrderId: string): Promise<AccountCategory[]> {
  const data = await salesforceGet<AccountCategoriesApiResponse>(SALESFORCE_ACCOUNT_CATEGORIES_URL, { changeOrderId });
  if (!data.success) {
    throw new Error(data.message || ACCOUNT_CATEGORIES_ERROR_MESSAGE);
  }
  const byName = new Map<string, AccountCategory>();
  for (const record of data.categories ?? []) {
    const category = record.categoryName?.trim();
    if (category && !byName.has(category)) {
      byName.set(category, {
        category,
        serviceItem: record.serviceName?.trim() ?? '',
        accountCategoryId: record.accountCategoryId?.trim() || null,
      });
    }
  }
  return [...byName.values()];
}

const PURCHASE_ORDER_ITEMS_ERROR_MESSAGE = 'Unable to load the purchase order items.';

/**
 * The Job Purchase Order items a "My Job Change Order" line item can relate
 * to (GET /myjobchangeorderitems?changeOrderId=…). Throws an Error with a
 * message fit to show.
 */
export async function fetchMyJobPurchaseOrderItems(changeOrderId: string): Promise<MyJobPurchaseOrderItem[]> {
  const data = await salesforceGet<MyJobPurchaseOrderItemsApiResponse>(SALESFORCE_MY_JOB_CHANGE_ORDER_ITEMS_URL, {
    changeOrderId,
  });
  if (!data.success) {
    throw new Error(data.message || PURCHASE_ORDER_ITEMS_ERROR_MESSAGE);
  }
  return (data.items ?? [])
    .filter((record) => record.id)
    .map((record) => ({
      id: record.id,
      label: [record.name, record.itemName].map((part) => part?.trim()).filter(Boolean).join(' – ') || record.id,
    }));
}

/**
 * Adds a line item to an unsigned "My Job Change Order" (POST
 * /myjobchangeorderitems). Throws an Error with a message fit to show.
 */
export async function addMyJobChangeOrderItem(
  accountId: string,
  poId: string,
  summary: ChangeOrderSummary,
  item: NewMyJobChangeOrderItem,
): Promise<void> {
  await fetchOpenChangeOrder(accountId, poId, summary);
  const payload: AddMyJobChangeOrderItemApiPayload = {
    changeOrderId: summary.id,
    ...(item.purchaseOrderItemId && { purchaseOrderItemId: item.purchaseOrderItemId }),
    ...(item.accountCategoryId && { accountCategoryId: item.accountCategoryId }),
    description: item.description.trim(),
    itemCost: item.itemCost,
    itemPrice: item.itemPrice,
  };
  await postChangeOrderItem(SALESFORCE_MY_JOB_CHANGE_ORDER_ITEMS_URL, payload);
}

/**
 * Adds a line item to an unsigned "Job Change Order" (POST
 * /jobchangeorderlineitems). A category already on the change order (matched
 * by name against its items) is sent by Id (EXISTING_CATEGORY); any other is
 * created with it from the service item and category name (NEW_CATEGORY).
 * Throws an Error with a message fit to show.
 */
export async function addJobChangeOrderItem(
  accountId: string,
  poId: string,
  summary: ChangeOrderSummary,
  item: NewJobChangeOrderItem,
): Promise<void> {
  const changeOrder = await fetchOpenChangeOrder(accountId, poId, summary);
  const wanted = item.category.trim().toLowerCase();
  const categoryId = changeOrder.items.find(
    (existing) => existing.categoryId && existing.category.trim().toLowerCase() === wanted,
  )?.categoryId;
  const fields = {
    changeOrderId: summary.id,
    product: item.product,
    description: item.description.trim(),
    markup: item.markup,
    cost: item.cost,
    poCost: item.poCost,
  };
  const payload: AddJobChangeOrderLineItemApiPayload = categoryId
    ? { operation: 'EXISTING_CATEGORY', categoryId, ...fields }
    : { operation: 'NEW_CATEGORY', serviceItem: item.serviceItem, category: item.category, ...fields };
  await postChangeOrderItem(SALESFORCE_JOB_CHANGE_ORDER_LINE_ITEMS_URL, payload);
}

/** The status every new change order starts in. */
export const NEW_CHANGE_ORDER_STATUS = 'Draft';

const CREATE_ERROR_MESSAGE = 'Unable to create the change order. Please try again.';
const CHANGE_ORDER_JOB_NOT_FOUND_MESSAGE =
  'This purchase order is not linked to a job, so a change order cannot be added to it.';

/** Opportunity Ids start with "006". */
const OPPORTUNITY_ID_PATTERN = /^006[A-Za-z0-9]{12}(?:[A-Za-z0-9]{3})?$/;

/**
 * The PO detail's opportunityId when it is a job (Opportunity). A PO whose
 * source is a change order sends another record's Id there, which
 * /createjobchangeorder rejects ("jobId must be an Opportunity ID").
 */
function toOpportunityId(id: string | null | undefined): string | null {
  return id && OPPORTUNITY_ID_PATTERN.test(id) ? id : null;
}

/**
 * The PO's Job__c when it is an Opportunity, else null. The API requires it for
 * an Opportunity-based PO, which (e.g. one whose source is a change order) the
 * PO detail may not send. A failed lookup is left for the API to report.
 */
async function lookUpOpportunityJobId(accountId: string, poId: string): Promise<string | null> {
  try {
    return toOpportunityId(await fetchPurchaseOrderJobId(accountId, poId));
  } catch (error) {
    console.error('Failed to look up the purchase order job:', error);
    return null;
  }
}

/** The PO's job: the one the PO detail sent, else looked up. Throws a message fit to show when there's none. */
async function resolvePurchaseOrderJobId(accountId: string, input: NewChangeOrder): Promise<string> {
  const opportunityId = toOpportunityId(input.opportunityId);
  if (opportunityId) {
    return opportunityId;
  }
  let jobId: string | null;
  try {
    jobId = await fetchPurchaseOrderJobId(accountId, input.poId);
  } catch (error) {
    console.error('Failed to look up the purchase order job:', error);
    throw new Error(CREATE_ERROR_MESSAGE);
  }
  if (!jobId) {
    throw new Error(CHANGE_ORDER_JOB_NOT_FOUND_MESSAGE);
  }
  return jobId;
}

/**
 * Creates a Draft change order on one of the account's signed purchase orders
 * (POST /createjobchangeorder). The backend assigns its number (e.g. "CO#08"),
 * links the PO's general contractor and submits it for approval. Throws an
 * Error with a message fit to show the user if the input isn't valid or the
 * API doesn't create it.
 */
export async function createChangeOrder(accountId: string, input: NewChangeOrder): Promise<CreatedChangeOrder> {
  const description = input.description.trim();
  const specialInstructions = input.specialInstructions.trim();
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Please enter an amount greater than $0.');
  }
  if (!description) {
    throw new Error('Please describe the change order.');
  }
  if (!isDateOnlyString(input.dateOfIssue)) {
    throw new Error('Please select the date of issue.');
  }

  const payload: CreateChangeOrderApiPayload = {
    poId: input.poId,
    accountId,
    jobId: await resolvePurchaseOrderJobId(accountId, input),
    status: NEW_CHANGE_ORDER_STATUS,
    changeOrderAmount: input.amount,
    description,
    dateOfIssue: input.dateOfIssue,
    ...(specialInstructions && { specialInstructions }),
  };
  return postChangeOrder(payload);
}

/**
 * Creates an empty Draft change order on a signed purchase order, straight
 * from its Add Change Order button. Only the PO and account are sent: the API
 * fills in the rest from the PO, including a My Job PO, which has no job to
 * look up. Its line items (and so its amount) are added afterwards, on the
 * change order itself.
 */
export async function createBlankChangeOrder(
  accountId: string,
  input: Pick<NewChangeOrder, 'poId' | 'opportunityId'>,
): Promise<CreatedChangeOrder> {
  const jobId = toOpportunityId(input.opportunityId) ?? (await lookUpOpportunityJobId(accountId, input.poId));
  const payload: CreateBlankChangeOrderApiPayload = {
    poId: input.poId,
    accountId,
    // Left out when there's none (a My Job PO): the API then works the rest out from the PO.
    ...(jobId && { jobId }),
  };
  return postChangeOrder(payload);
}

async function postChangeOrder(
  payload: CreateChangeOrderApiPayload | CreateBlankChangeOrderApiPayload,
): Promise<CreatedChangeOrder> {
  const data = await salesforceSend<CreateChangeOrderApiResponse>(
    { method: 'post', url: SALESFORCE_CREATE_CHANGE_ORDER_URL, data: payload },
    CREATE_ERROR_MESSAGE,
  );
  if (!data.success) {
    throw new Error(data.message || CREATE_ERROR_MESSAGE);
  }
  const id = data.changeOrderId?.trim() ?? '';
  const source = data.source?.trim();
  rememberChangeOrderSource(id, data.source);
  return {
    id,
    changeOrderNumber: data.changeOrderNumber?.trim() || data.name?.trim() || '',
    status: data.status?.trim() || NEW_CHANGE_ORDER_STATUS,
    approvalStatus: data.approvalStatus?.trim() ?? '',
    amount: data.changeOrderAmount ?? ('changeOrderAmount' in payload ? payload.changeOrderAmount : 0),
    ...(source && { source }),
    message: data.message?.trim() || 'Change order created successfully.',
  };
}

const SUBMIT_APPROVAL_ERROR_MESSAGE = 'Unable to submit this change order for approval. Please try again.';

export interface SubmitChangeOrderApprovalResult {
  /** The change order's status, as the API reports it, e.g. "Draft". */
  status: string;
  /** e.g. "Pending". */
  approvalStatus: string;
  /** The API's message, e.g. "MyJob Change Order submitted for approval successfully." */
  message: string;
}

/**
 * Requests MG Bros' approval for a change order (POST
 * /subcontractor/submitchangeorderapproval). Throws an Error with a message
 * fit to show the user.
 */
export async function submitChangeOrderForApproval(
  accountId: string,
  changeOrderId: string,
): Promise<SubmitChangeOrderApprovalResult> {
  const payload: SubmitChangeOrderApprovalApiPayload = { accountId, changeOrderId };
  const data = await salesforceSend<SubmitChangeOrderApprovalApiResponse>(
    { method: 'post', url: SALESFORCE_SUBMIT_CHANGE_ORDER_APPROVAL_URL, data: payload },
    SUBMIT_APPROVAL_ERROR_MESSAGE,
  );
  if (!data.success) {
    throw new Error(data.message || SUBMIT_APPROVAL_ERROR_MESSAGE);
  }
  // The status stays "Draft": the approval status ("Pending") is what shows it's been submitted.
  rememberChangeOrderApprovalStatus(changeOrderId, data.approvalStatus?.trim() || 'Pending');
  return {
    status: data.status?.trim() ?? '',
    approvalStatus: data.approvalStatus?.trim() ?? '',
    message: data.message?.trim() || 'Change order submitted for approval successfully.',
  };
}

export interface SignChangeOrderResult {
  /** The change order's status after signing, as the API reports it, e.g. "Signed". */
  status: string;
  /** Who signed, with the signature on file, and the signing date (the API's). */
  signature: ChangeOrderSignature;
  /** The API's message, e.g. "Change Order is already signed." */
  message: string;
}

/**
 * Signs a change order (POST /subcontractor/signchangeorder), uploading the
 * signed change order, and returns its new status and signing date. `signer`
 * is the signature the API has on file: the full name and its image. A change
 * order that's already signed comes back as signed too. Throws an Error with a
 * message fit to show the user.
 */
export async function signChangeOrder(
  accountId: string,
  changeOrderId: string,
  signer: { name: string; imageBase64: string },
  signedPdf: SignedPdf,
): Promise<SignChangeOrderResult> {
  const name = signer.name.trim().replace(/\s+/g, ' ');
  if (!name || !signer.imageBase64) {
    throw new Error('Your signature is not on file. Please contact MG Bros.');
  }
  const payload: SignChangeOrderApiPayload = {
    accountId,
    changeOrderId,
    confirmSignature: true,
    pdfFileName: signedPdf.fileName,
    pdfBase64Data: signedPdf.base64,
  };
  const data = await salesforceSend<SignChangeOrderApiResponse>(
    { method: 'post', url: SALESFORCE_SIGN_CHANGE_ORDER_URL, data: payload },
    SIGN_ERROR_MESSAGE,
  );
  if (!data.success) {
    throw new Error(data.message || SIGN_ERROR_MESSAGE);
  }
  const signature: ChangeOrderSignature = {
    name,
    imageBase64: signer.imageBase64,
    date: data.vendorSignedDate || data.signedDate || todayDateString(),
  };
  getLocalChanges(changeOrderId).signature = signature;
  return {
    status: data.status?.trim() || SIGNED_STATUS,
    signature: { ...signature },
    message: data.message || 'Change Order signed successfully.',
  };
}

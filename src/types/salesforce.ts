export interface SalesforceTokenResponse {
  access_token: string;
  signature: string;
  scope: string;
  instance_url: string;
  id: string;
  token_type: string;
  issued_at: string;
}

export interface CheckExistingEmailResponse {
  success: boolean;
  message: string;
  accountId: string | null;
}

export interface SubcontractorLoginResponse {
  success: boolean;
  message: string;
  IsLoginSuccessful: boolean;
  IsApproved: boolean;
  accountId: string | null;
  companyName?: string | null;
  email?: string | null;
  phone?: string | null;
  homeAddress?: string | null;
  /** Shown as the company's address on Profile and Contact. */
  companyAddress?: string | null;
  /** The account's paperwork status; "Complete" means it's all in order, anything else (e.g. "Not MG Bros Sub") that it isn't (see isPaperworkComplete). */
  subsPaperworkMG?: string | null;
  /**
   * The signature registered with (the same fields the registration API
   * takes). Not returned yet; when the API returns them they're used instead
   * of the copy kept on the registering device.
   */
  subcontractorFullName?: string | null;
  signatureBase64Data?: string | null;
  signatureInitialsBase64Data?: string | null;
}

export interface SubcontractorRegistrationApiPayload {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  homeAddress: string;
  password: string;
  confirmPassword: string;

  companyName: string;
  companyAddress: string;
  yearsOfExperience: string;
  service: string;
  numberOfEmployees: string;

  federalTaxClassification: string;
  taxIdentificationNumber: string;
  w9SignedDate: string;
  w9FileName: string;
  w9FileType: string;
  w9Base64Data: string;

  glInsuranceCompanyName: string;
  glPolicyNumber: string;
  glEffectiveDate: string;
  glExpirationDate: string;
  glAdditionalInsured: boolean;
  glFileName: string;
  glFileType: string;
  glBase64Data: string;

  wcInsuranceCompanyName: string;
  wcPolicyNumber: string;
  wcEffectiveDate: string;
  wcExpirationDate: string;
  wcFileName: string;
  wcFileType: string;
  wcBase64Data: string;

  /** The signer's full name, as signed on the agreement. */
  subcontractorFullName: string;
  /** The signature (name in the chosen style), as a base64 PNG. */
  signatureBase64Data: string;
  /** The initials in the chosen style, as a base64 PNG. */
  signatureInitialsBase64Data: string;

  /** The signed Master Subcontract Agreement. */
  msaFileName: string;
  /** YYYY-MM-DD. */
  msaSignedDate: string;
  msaFileType: string;
  msaDescription: string;
  msaBase64Data: string;
}

export interface CreateContactApiPayload {
  AccountId: string;
  Salutation: string;
  FirstName: string;
  MiddleName: string;
  LastName: string;
  Email: string;
  Phone: string;
  /** e.g. "Jr."; empty when there's none. */
  Suffix: string;
  /**
   * The whole address on one line, e.g. "7 Evergreen Terrace, Denver, Colorado, 80207":
   * the API saves it as is and returns it as `address`.
   */
  MailingStreet: string;
}

/** The update (PATCH) contact API takes the same body as create. */
export type UpdateContactApiPayload = CreateContactApiPayload;

/** GET /getprofile/{accountId} and PATCH /updateprofile/{accountId}: the subcontractor's company profile. */
export interface ProfileApiResponse {
  success: boolean;
  message?: string | null;
  accountId?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  /** One line, e.g. "850 Lincoln Street, Denver, 80203, United States" (no state). */
  companyAddress?: string | null;
}

export interface ProfileAddressApiPayload {
  street: string;
  city: string;
  /** The full state name, e.g. "Colorado". */
  state: string;
  postalCode: string;
  country: string;
}

export interface UpdateProfileApiPayload {
  email: string;
  phone: string;
  company: string;
  companyAddress: ProfileAddressApiPayload;
}

export interface CreateContactResponse {
  success: boolean;
  message: string;
  contactId: string | null;
  contactName: string | null;
  accountId: string | null;
  accountName: string | null;
  phone: string | null;
  email: string | null;
  /** The saved one-line address (the update API returns it), e.g. "7 Evergreen Terrace, Denver, Colorado, 80207". */
  address?: string | null;
}

export type InvoicesView = 'recent' | 'all';

/** One invoice (a bookkeeping record) as returned by GET /bookkeeping/fetch. Only the fields the app uses. */
export interface InvoiceApiRecord {
  /** The record's Salesforce Id. */
  id?: string | null;
  invoiceId?: string | null;
  /** e.g. "BR-000027379". */
  invoiceNumber?: string | null;
  /** The subcontractor's own invoice number (the Vendor Invoice Number column). */
  vendorNumber?: string | null;
  /** The older name for vendorNumber. */
  vendorInvoiceNumber?: string | null;
  /** The invoice's own amount, e.g. 200.00. Salesforce may send amounts as text, e.g. "200.00". */
  invoiceAmount?: number | string | null;
  /** The purchase order's total, not the invoice's (read only when invoiceAmount is missing). */
  totalAmount?: number | string | null;
  /** e.g. "Created". */
  status?: string | null;
  /** The project's name; often null. */
  project?: string | null;
  projectId?: string | null;
  /** The job (opportunity) the invoice is for, e.g. "ABC Construction opportunity". */
  relatedToJobName?: string | null;
  relatedToJobId?: string | null;
  /** The purchase order (Job_Purchase_Order__c) the invoice is against; null when none. */
  jobPurchaseOrderId?: string | null;
  /** What's still unpaid on the invoice, when the API sends it. */
  balanceDue?: number | string | null;
}

export interface InvoicesApiResponse {
  success: boolean;
  message?: string;
  totalRecords?: number | null;
  invoices?: InvoiceApiRecord[] | null;
}

/** GET /serviceitems: the "Service" picklist values offered at registration. */
export interface ServiceItemsApiResponse {
  success: boolean;
  message?: string;
  serviceItems?: (string | null)[] | null;
}

export type PurchaseOrdersView = 'home' | 'all';

export interface PurchaseOrderApiRecord {
  id: string;
  name: string | null;
  status: string | null;
  paidAmount: number | null;
  vendor: string | null;
  createdDate: string | null;
  totalAmount?: number | null;
  projectName?: string | null;
}

/** One change order in the purchase orders list API's top-level changeOrders (every PO's, together). */
export interface PurchaseOrderListChangeOrderApiRecord {
  id: string;
  name: string | null;
  status: string | null;
  totalAmount: number | null;
  /** See ChangeOrderDetailApiRecord.approvalStatus. */
  approvalStatus?: string | null;
  source?: string | null;
  /** The name (not Id) of the PO it belongs to. */
  purchaseOrderName: string | null;
  projectName: string | null;
}

export interface PurchaseOrdersApiResponse {
  success: boolean;
  message?: string;
  /** Number of purchase orders returned (5 at most for view=home, so not the total). */
  count: number;
  purchaseOrders: PurchaseOrderApiRecord[];
  changeOrders?: PurchaseOrderListChangeOrderApiRecord[] | null;
}

/** One payment term inside the detail API's paymentTerms. */
export interface PurchaseOrderPaymentTermApiRecord {
  id?: string;
  percentage?: number | string | null;
  /** false when the term has no description. */
  description?: string | false | null;
  /** Sent as a string, e.g. "100.00". */
  amount?: number | string | null;
}

export interface PurchaseOrderLineItemApiRecord {
  category: string | null;
  productOrService: string | null;
  /** Rich text, e.g. "<p>Duct work 1st floor</p>". */
  description: string | null;
  quantity: number | null;
  unitPrice: number | null;
  amount: number | null;
}

export interface PurchaseOrderDetailApiResponse {
  success: boolean;
  message?: string;
  purchaseOrder: {
    id: string;
    name: string | null;
    status: string | null;
    project: string | null;
    projectAddress: {
      street: string | null;
      city: string | null;
      state: string | null;
      postalCode: string | null;
      country: string | null;
    } | null;
    totalAmount: number | null;
    /**
     * The PO amount to show and calculate with, e.g. 1145 (in place of totalAmount):
     * the total is this plus the approved change orders, less the invoices.
     */
    contractedAmount?: number | string | null;
    /** The approved change orders' total, e.g. 970; poDetails may include their line items too. */
    changeOrderAmount?: number | string | null;
    /** Every line item: the PO's own first, then (in some responses) the change orders', with nothing to tell them apart. */
    poDetails: PurchaseOrderLineItemApiRecord[] | null;
    /**
     * A JSON array serialised as an HTML-escaped string
     * ("[{&quot;percentage&quot;:25,…}]"); an array is accepted too.
     */
    paymentTerms: string | PurchaseOrderPaymentTermApiRecord[] | null;
    /** The signer's full name, as registered. */
    subcontractorFullName?: string | null;
    /** The registration signature, as a base64 PNG. */
    signatureBase64Data?: string | null;
    /** The registration initials, as a base64 PNG. */
    signatureInitialsBase64Data?: string | null;
    signatureFileId?: string | null;
    signatureInitialsFileId?: string | null;
    /** YYYY-MM-DD: the date to show with the signature. */
    signedDate?: string | null;
    signed?: boolean | null;
    /** Whether the subcontractor has signed, and when (YYYY-MM-DD). */
    vendorSigned?: boolean | null;
    vendorSignedDate?: string | null;
    /** Whether MG Bros has signed, and when (YYYY-MM-DD). */
    contractorSigned?: boolean | null;
    contractorSignedDate?: string | null;
    /** The signed PO as a base64 PDF, with the vendor's signature and signing date on it; only once signed. */
    pdfBase64Data?: string | null;
    /** The signed copies of the PO; the newest is the one shown. */
    signedPurchaseOrderFiles?: SignedPurchaseOrderFileApiRecord[] | null;
    /** The PO's signed change orders: "My Change Order"s (made in this app) and job change orders. */
    signedMyJobChangeOrderFiles?: SignedChangeOrderFileApiRecord[] | null;
    signedJobChangeOrderFiles?: SignedChangeOrderFileApiRecord[] | null;
    /**
     * The job (Opportunity) the PO belongs to, which a new invoice is created on.
     * NOTE: not returned yet; the PO record has it (Job__c / Opportunity__c).
     */
    opportunityId?: string | null;
    /** The PO's invoices; null or absent when the API doesn't send them. */
    bookkeepingRecords?: PurchaseOrderInvoiceApiRecord[] | null;
  } | null;
}

/** One signed copy of a PO, as in the PO detail's signedPurchaseOrderFiles. */
export interface SignedPurchaseOrderFileApiRecord {
  /** YYYY-MM-DD. */
  signedDate?: string | null;
  /** The signed PO as a base64 PDF. */
  pdfBase64Data?: string | null;
}

/** One signed change order, as in the PO detail's signedMyJobChangeOrderFiles / signedJobChangeOrderFiles. */
export interface SignedChangeOrderFileApiRecord {
  /** e.g. "Signed_CO_J-CO_0000029_Anderson_Builders_LLC.pdf": the name the app gives it when signing. */
  fileName?: string | null;
  /** YYYY-MM-DD. */
  signedDate?: string | null;
  /** The signed change order as a base64 PDF. */
  pdfBase64Data?: string | null;
  fileLink?: string | null;
  contentDocumentId?: string | null;
  bkFileId?: string | null;
  bkFileNumber?: string | null;
}

/** One term as sent to PATCH /modifyPaymentTerms; Salesforce works out the amount. */
export interface ModifyPaymentTermApiRecord {
  percentage: number;
  description: string;
}

/** PATCH /modifyPaymentTerms request body. */
export interface ModifyPaymentTermsApiPayload {
  accountId: string;
  poId: string;
  paymentTerms: ModifyPaymentTermApiRecord[];
}

export interface ModifyPaymentTermsApiResponse {
  success: boolean;
  message?: string;
  poId?: string;
  paymentTermsList?: PurchaseOrderPaymentTermApiRecord[] | null;
  /** The same terms as a JSON string; paymentTermsList is used instead. */
  paymentTerms?: string | null;
}

/** PATCH /signPurchaseOrder request body. */
export interface SignPurchaseOrderApiPayload {
  accountId: string;
  poId: string;
  /** The signed purchase order. */
  pdfFileName: string;
  pdfBase64Data: string;
}

export interface SignPurchaseOrderApiResponse {
  success: boolean;
  /** The PO's status after signing, e.g. "Signed". */
  status?: string | null;
  poId?: string | null;
  message?: string | null;
}

/** POST /subcontractor/signchangeorder request body. */
export interface SignChangeOrderApiPayload {
  accountId: string;
  changeOrderId: string;
  /** The subcontractor confirmed signing (with the signature on file). */
  confirmSignature: true;
  /** The signed change order. */
  pdfFileName: string;
  pdfBase64Data: string;
}

export interface SignChangeOrderApiResponse {
  success: boolean;
  /** e.g. "Change Order signed successfully." or "Change Order is already signed." */
  message?: string | null;
  /** The change order's status after signing, e.g. "Signed". */
  status?: string | null;
  changeOrderId?: string | null;
  changeOrderName?: string | null;
  vendorSigned?: boolean | null;
  /** YYYY-MM-DD. */
  vendorSignedDate?: string | null;
  /** YYYY-MM-DD. */
  signedDate?: string | null;
}

/** POST /subcontractor/submitchangeorderapproval request body. */
export interface SubmitChangeOrderApprovalApiPayload {
  accountId: string;
  changeOrderId: string;
}

export interface SubmitChangeOrderApprovalApiResponse {
  success: boolean;
  /** e.g. "MyJob Change Order submitted for approval successfully." */
  message?: string | null;
  /** The change order's status, e.g. "Draft". */
  status?: string | null;
  changeOrderId?: string | null;
  /** e.g. "Pending". */
  approvalStatus?: string | null;
}

/**
 * POST /createjobchangeorder request body. Dates are YYYY-MM-DD.
 * poId and accountId are required by the API ("poId and accountId are
 * required."); the other field names follow its response.
 */
export interface CreateChangeOrderApiPayload {
  poId: string;
  /** The subcontractor's account (the change order's vendor). */
  accountId: string;
  /** The PO's job (Job__c). */
  jobId: string;
  /** Always "Draft" for a new change order. */
  status: string;
  changeOrderAmount: number;
  description: string;
  dateOfIssue: string;
  /** Optional: left out when empty. */
  specialInstructions?: string;
}

/**
 * POST /createjobchangeorder body for a blank change order: just the PO and
 * account; the API works out the rest (job, project, today's date of issue)
 * from the PO, for a Job PO and a My Job PO alike.
 */
export interface CreateBlankChangeOrderApiPayload {
  poId: string;
  accountId: string;
  /** The PO's job, sent when the PO detail already has it; a My Job PO has none. */
  jobId?: string;
}

export interface CreateChangeOrderApiResponse {
  success: boolean;
  /** e.g. "Draft Change Order created successfully. Approval is pending." */
  message?: string | null;
  changeOrderId?: string | null;
  /** e.g. "Job Change Order". */
  source?: string | null;
  /** The change order number the app shows, e.g. "J-CO#0000026". */
  changeOrderNumber?: string | null;
  /** The record's name, which is also the change order number; used if changeOrderNumber is left out. */
  name?: string | null;
  /** The number typed in, e.g. "87827388"; not shown. */
  changeOrderNo?: string | null;
  /** e.g. "Draft". */
  status?: string | null;
  /** e.g. "Pending": creating a change order submits it for approval. */
  approvalStatus?: string | null;
  changeOrderAmount?: number | null;
  description?: string | null;
  specialInstructions?: string | null;
  /** YYYY-MM-DD. */
  dateOfIssue?: string | null;
  purchaseOrderId?: string | null;
  vendorId?: string | null;
  jobId?: string | null;
  generalContractorId?: string | null;
  recordTypeId?: string | null;
}

/** POST /myjobchangeorderitems request body: a line item on a "My Job Change Order". */
export interface AddMyJobChangeOrderItemApiPayload {
  changeOrderId: string;
  /** The related Job Purchase Order item; left out when none was picked. */
  purchaseOrderItemId?: string;
  /** The chosen category's account category Id (from GET /accountcategories); left out when none was picked. */
  accountCategoryId?: string;
  description: string;
  itemCost: number;
  itemPrice: number;
}

/** One Job Purchase Order item in GET /myjobchangeorderitems?changeOrderId=…. */
export interface MyJobPurchaseOrderItemApiRecord {
  id: string;
  /** e.g. "J-POI#00000004". */
  name: string | null;
  /** e.g. "Item #1". */
  itemName: string | null;
  itemId: string | null;
  purchaseOrderId: string | null;
}

/** GET /myjobchangeorderitems?changeOrderId=… response: the purchase order items a line item can relate to. */
export interface MyJobPurchaseOrderItemsApiResponse {
  success: boolean;
  /** e.g. "Purchase Order Items fetched successfully." */
  message?: string | null;
  changeOrderId?: string | null;
  purchaseOrderId?: string | null;
  items: MyJobPurchaseOrderItemApiRecord[] | null;
}

/** One category in the GET /accountcategories response. */
export interface AccountCategoryApiRecord {
  /** The service item, e.g. "Plumbing". */
  serviceName?: string | null;
  serviceId?: string | null;
  /** e.g. "Plumbing Service". */
  categoryName?: string | null;
  /** e.g. "Plumbing". */
  categoryLabel?: string | null;
  categoryId?: string | null;
  accountCategoryId?: string | null;
}

/** GET /accountcategories?changeOrderId=… response: the categories a change order's line item can use. */
export interface AccountCategoriesApiResponse {
  success: boolean;
  /** e.g. "Account categories fetched successfully." */
  message?: string | null;
  changeOrderType?: string | null;
  changeOrderId?: string | null;
  categoryNames?: string[] | null;
  categories?: AccountCategoryApiRecord[] | null;
  accountId?: string | null;
}

interface JobChangeOrderLineItemFields {
  changeOrderId: string;
  /** "Product" or "Service". */
  product: string;
  description: string;
  markup: number;
  cost: number;
  poCost: number;
}

/**
 * POST /jobchangeorderlineitems request body: a line item on a "Job Change
 * Order", under a category already on it (EXISTING_CATEGORY, by its Id) or
 * under a new one (NEW_CATEGORY, by service item and category name).
 */
export type AddJobChangeOrderLineItemApiPayload =
  | (JobChangeOrderLineItemFields & {
      operation: 'EXISTING_CATEGORY';
      /** The category's Id, e.g. "a4oQL000000uoJtYAI". */
      categoryId: string;
    })
  | (JobChangeOrderLineItemFields & {
      operation: 'NEW_CATEGORY';
      /** e.g. "Asphalt". */
      serviceItem: string;
      /** e.g. "Asphalt Service". */
      category: string;
    });

/** The response of both add-line-item endpoints (only what the app reads). */
export interface AddChangeOrderItemApiResponse {
  success: boolean;
  /** e.g. "Change Order Item created successfully." */
  message?: string | null;
}

/** POST /purchaseorderchangeorder request body. */
export interface PurchaseOrderChangeOrdersApiPayload {
  accountId: string;
  poId: string;
  /** Adds that change order's items etc. to the response, as changeOrderDetail. */
  changeOrderId?: string;
}

/** One item of a change order, in changeOrderDetail. */
export interface ChangeOrderDetailItemApiRecord {
  id: string;
  /** Rich text, e.g. "<p>Air conditioning not responding</p>". */
  description: string | null;
  qty: number | string | null;
  unitPrice: number | string | null;
  cost: number | string | null;
  /** e.g. "Service". */
  productOrServices: string | null;
  /** e.g. "HVAC Service". */
  categoryName: string | null;
  serviceCategoryId: string | null;
}

/** The change order asked for with changeOrderId. */
export interface ChangeOrderDetailApiRecord {
  id: string;
  /** The change order number the app shows, e.g. "J-CO#0000026". */
  name: string | null;
  /** The number typed in, e.g. "87827388"; not shown. */
  changeOrderNo?: string | null;
  status: string | null;
  /** e.g. "Pending" once approval is requested (the status stays "Draft"), when the API sends it. */
  approvalStatus?: string | null;
  /** See ChangeOrderApiRecord.source. */
  source?: string | null;
  description: string | null;
  amount: number | string | null;
  cost: number | string | null;
  markup: number | string | null;
  destinationPrice: number | string | null;
  items: ChangeOrderDetailItemApiRecord[] | null;
}

export interface ChangeOrderApiRecord {
  id: string;
  /** The change order number the app shows, e.g. "J-CO#0000026". */
  name: string | null;
  /** The number typed in, e.g. "87827388"; not shown. */
  changeOrderNo?: string | null;
  /** e.g. "Signed by Both Parties", "Draft". */
  status: string | null;
  /** See ChangeOrderDetailApiRecord.approvalStatus. */
  approvalStatus?: string | null;
  description: string | null;
  amount: number | string | null;
  /** "Change Order" (from a job) or "My Change Order" (made in this app); decides the Add Line Item form. */
  source?: string | null;
}

/** A SOQL query's response (GET /services/data/vXX.X/query). */
export interface SoqlQueryResponse<SObject> {
  totalSize: number;
  done: boolean;
  records: SObject[];
}

/**
 * POST /bookkeeping/invoice/create request body. The PO goes in the field for
 * its kind: myJobPurchaseOrderId for a MyJob purchase order, else
 * jobPurchaseOrderId. The API creates the invoice as Created.
 */
export type CreateInvoiceApiPayload = (
  | { myJobPurchaseOrderId: string; jobPurchaseOrderId?: never }
  | { jobPurchaseOrderId: string; myJobPurchaseOrderId?: never }
) & {
  accountId: string;
  /** In dollars. */
  invoiceAmount: number;
  /** The subcontractor's own invoice number, e.g. "INV-TEST-1001". */
  vendorNumber: string;
  /** YYYY-MM-DD. */
  dueDate: string;
  /** Optional; left out when empty. */
  notes?: string;
};

/**
 * POST /bookkeeping/invoice/create response: the new bookkeeping record (the
 * invoice), flat. Salesforce may send amounts as text, e.g. "70.00".
 */
export interface CreateInvoiceApiResponse {
  success: boolean;
  /** e.g. "Invoice and Bookkeeping Product created successfully." */
  message?: string | null;
  isNewBookkeepingRecord?: boolean | null;
  /** The bookkeeping record, e.g. "BR-000027455" / "a1kQL0000f0y6VNYAY" (same as invoiceNumber / invoiceId). */
  bookkeepingRecordNumber?: string | null;
  bookkeepingRecordId?: string | null;
  bookkeepingProductAmount?: number | string | null;
  bookkeepingProductNumber?: string | null;
  bookkeepingProductId?: string | null;
  /** YYYY-MM-DD. */
  dueDate?: string | null;
  /** YYYY-MM-DD: when the invoice was created. */
  date?: string | null;
  poInvoiceBalanceDue?: number | string | null;
  poInvoicePaidAmount?: number | string | null;
  balanceDue?: number | string | null;
  paidAmount?: number | string | null;
  /** What's left to invoice on the PO after this invoice. */
  availableAmount?: number | string | null;
  alreadyInvoicedAmount?: number | string | null;
  poTotalAmount?: number | string | null;
  invoiceAmount?: number | string | null;
  /** e.g. "Job-PO#0001156" or "J-PO#0000009". */
  jobPurchaseOrderName?: string | null;
  jobPurchaseOrderId?: string | null;
  /** "Job Purchase Order" or "MyJob Purchase Order". */
  purchaseOrderType?: string | null;
  /** e.g. "Created", "Partially Paid", "Paid". */
  status?: string | null;
  /** e.g. "Bill". */
  recordType?: string | null;
  vendorInvoiceNumber?: string | null;
  /** Assigned by Salesforce, e.g. "BR-000027455". */
  invoiceNumber?: string | null;
  invoiceId?: string | null;
  /** The older response shape, with the invoice nested; still read as a fallback. */
  invoice?: {
    id?: string | null;
    invoiceNumber?: string | null;
    vendorInvoiceNumber?: string | null;
    status?: string | null;
    dueDate?: string | null;
  } | null;
}


/**
 * One of a PO's invoices: a bookkeeping record, with the same fields as
 * GET /bookkeeping/fetch (invoiceNumber, totalAmount, …). The older invoice
 * field names (invoiceNo, name, amount) are still read as a fallback.
 */
export interface PurchaseOrderInvoiceApiRecord {
  id?: string;
  /** e.g. "BR-000027379". */
  invoiceNumber?: string | null;
  invoiceNo?: string | null;
  /** The PO detail API's name for the invoice number, e.g. "BR-000027381". */
  recordNumber?: string | null;
  name?: string | null;
  vendorInvoiceNumber?: string | null;
  /** The PO detail API's name for the vendor's own invoice number. */
  vendorNumber?: string | null;
  status?: string | null;
  /** The invoice's own amount, e.g. 200.00. Salesforce may send amounts as text, e.g. "200.00". */
  invoiceAmount?: number | string | null;
  /** In newer responses the purchase order's total, so only a fallback when invoiceAmount is missing. */
  totalAmount?: number | string | null;
  amount?: number | string | null;
  balanceDue?: number | string | null;
  /** The project's name, as on GET /bookkeeping/fetch; often null or absent. */
  project?: string | null;
  /** The job it's related to, which names the project when `project` is null. */
  relatedToJobName?: string | null;
}

export interface PurchaseOrderChangeOrdersApiResponse {
  success: boolean;
  message?: string | null;
  poId?: string | null;
  poName?: string | null;
  status?: string | null;
  poAmount?: number | null;
  totalAmount?: number | null;
  paidInvoiceAmount?: number | null;
  balanceDue?: number | null;
  changeOrders?: ChangeOrderApiRecord[] | null;
  /** The PO's invoices. */
  bookkeepingRecords?: PurchaseOrderInvoiceApiRecord[] | null;
  /** Older name for bookkeepingRecords. */
  invoices?: PurchaseOrderInvoiceApiRecord[] | null;
  /** Only when the request names a changeOrderId. */
  changeOrderDetail?: ChangeOrderDetailApiRecord | null;
}

export interface ForgotPasswordResponse {
  success: boolean;
  message: string;
  accountId: string | null;
}

/**
 * One file record (a W9 or certificate of insurance) from GET /subcontractordocuments.
 * Every record carries every field; those that don't apply to its type are null.
 */
export interface SubcontractorDocumentApiRecord {
  id: string;
  /** Salesforce record name, e.g. "Ext-File-0000000350". */
  name: string | null;
  /** "W9", "COI - General Liability" or "COI - Workers Comp". */
  recordTypeName: string | null;
  recordTypeId: string | null;
  /** Whether this is the copy used for compliance. */
  current: boolean | null;
  /** ISO timestamp. */
  createdDate: string | null;
  description: string | null;

  /** Without the extension, e.g. "W9 - ABC Construction Services". */
  fileName: string | null;
  fileExtension: string | null;
  /** e.g. "Internal" (a Salesforce file). */
  fileType: string | null;
  /** Server-relative download path; null when no file is attached to the record. */
  fileUrl: string | null;
  /** An external link to the file, when it isn't stored in Salesforce. */
  fileLink: string | null;
  contentVersionId: string | null;
  /** The file itself, base64-encoded; null when no file is attached. */
  fileContentBase64: string | null;
  fileSizeBytes: number | null;
  fileSizeKB: number | null;
  /** ISO timestamp; null when no file has been uploaded. */
  uploadedOn: string | null;
  uploadedBy: string | null;

  /** W9 only, e.g. "LLC". */
  taxClassification: string | null;
  /** W9 only: the unmasked EIN, e.g. "15-5468978". */
  taxId: string | null;
  /** YYYY-MM-DD; W9 only. */
  signedDate: string | null;

  /** Certificates only. */
  insuranceCompanyName: string | null;
  /** Certificates only. */
  policyNumber: string | null;
  /** General Liability: whether MG Bros is named as additional insured (false on other types). */
  additionalInsured: boolean | null;
  /** YYYY-MM-DD; certificates only. */
  effectiveDate: string | null;
  /** YYYY-MM-DD; certificates only. */
  expirationDate: string | null;
}

/** All the records of one document type: "W9", "COI - General Liability" or "COI - Workers Comp". */
export interface SubcontractorDocumentGroupApiRecord {
  documentType: string | null;
  currentDocument: SubcontractorDocumentApiRecord | null;
  previousVersions: SubcontractorDocumentApiRecord[] | null;
  allDocuments?: SubcontractorDocumentApiRecord[] | null;
}

/** The dates sent with an upload: a signed date for a W9 or MSA, effective and expiration dates for a COI. */
export type SubcontractorDocumentUploadDates =
  /** YYYY-MM-DD. */
  | { signedDate: string }
  /** YYYY-MM-DD each. */
  | { effectiveDate: string; expirationDate: string };

/**
 * The document's details sent with it, under the same names as the
 * registration API: a W9's tax details, General Liability's or Workers' Comp's
 * insurer and policy; none for an MSA.
 */
export interface SubcontractorDocumentUploadDetails {
  federalTaxClassification?: string;
  /** e.g. "12-3456789". */
  taxIdentificationNumber?: string;
  glInsuranceCompanyName?: string;
  glPolicyNumber?: string;
  /** General Liability only: whether MG Bros is named as additional insured. */
  glAdditionalInsured?: boolean;
  wcInsuranceCompanyName?: string;
  wcPolicyNumber?: string;
}

/** POST /subcontractordocumentupload: a new copy of one document, which becomes its current copy. */
export type SubcontractorDocumentUploadApiPayload = {
  accountId: string;
  /** "W9", "COI - General Liability", "COI - Workers Comp" or "Master Subcontract Agreement". */
  recordTypeName: string;
  /** The PDF or JPG, base64-encoded. The server names the file itself. */
  fileBase64: string;
} & SubcontractorDocumentUploadDates &
  SubcontractorDocumentUploadDetails;

export interface SubcontractorDocumentUploadApiResponse {
  success: boolean;
  message?: string;
  recordTypeName?: string | null;
  /** YYYY-MM-DD; null except on a W9. */
  signedDate?: string | null;
  /** The name the server gave the file, e.g. "W9 - Foster Climate Works". */
  fileName?: string | null;
  effectiveDate?: string | null;
  expirationDate?: string | null;
  contentDocumentId?: string | null;
  /** The new document record's id. */
  bkFileId?: string | null;
  accountId?: string | null;
}

export interface SubcontractorDocumentsApiResponse {
  success: boolean;
  message?: string;
  /** The account's paperwork status as it stands now, e.g. "Complete" or "Not MG Bros Sub" (as at login). */
  subsPaperworkMG?: string | null;
  documents: SubcontractorDocumentGroupApiRecord[] | null;
}

/** A Salesforce compound address field, as in a project's jobAddress. */
export interface SalesforceAddressApiRecord {
  street: string | null;
  city: string | null;
  state: string | null;
  stateCode: string | null;
  postalCode: string | null;
  country: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
  geocodeAccuracy: string | null;
}

/** One project from GET /projects/fetch/*. */
export interface SubcontractorProjectApiRecord {
  id: string;
  /** The full job address, e.g. "930 Mountain View Avenue, Phoenix, AZ, 85016". */
  name: string | null;
  jobAddress: SalesforceAddressApiRecord | null;
  /** e.g. "Created". */
  status: string | null;
  /** e.g. "Residential" or "Commercial". */
  type: string | null;
  typeOfProject: string | null;
  description: string | null;
  /** YYYY-MM-DD. */
  startDate: string | null;
  /** YYYY-MM-DD. */
  finishDate: string | null;
  /** YYYY-MM-DD. */
  clientDeadline: string | null;
  workingDays: number | null;
  estimatedBudget: number | null;
  clientAccountId: string | null;
  contractorAccountId: string | null;
  projectManagerId: string | null;
  /** e.g. "MyProject". */
  source: string | null;
  // The project's files, behind the Projects screen's shortcut buttons. Their
  // record shape isn't known yet (every sandbox project returns empty lists).
  blueprint: unknown[] | null;
  designPanel: unknown[] | null;
  scans: unknown[] | null;
  photos: unknown[] | null;
}

export interface SubcontractorProjectsApiResponse {
  success: boolean;
  message?: string;
  accountId?: string;
  /** The account's total number of projects. */
  count: number | null;
  projects: SubcontractorProjectApiRecord[] | null;
}

/** One contact from GET /getcontact/*. */
export interface ContactApiRecord {
  contactId: string;
  /** Full name, e.g. "Peter Grace williams". */
  contactName: string | null;
  salutation: string | null;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  suffix: string | null;
  email: string | null;
  phone: string | null;
  /** One line, e.g. "456 Industrial Area, Jaipur, Rajasthan". */
  address: string | null;
  /** The contact's home address, one line; the address shown for the contact. */
  homeAddress?: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  accountId: string | null;
  accountName: string | null;
}

export interface ContactsApiResponse {
  success: boolean;
  message?: string;
  accountId?: string;
  totalContacts?: number | null;
  contacts: ContactApiRecord[] | null;
}

/** One bid in GET /bids?projectId=…. Only the fields the app reads are typed. */
/** One of a bid's line items (a MyBid_Item__c), in GET /bids. */
export interface BidLineItemApiRecord {
  id: string;
  /** e.g. "BIDI-000010". */
  itemNumber?: string | null;
  bidId?: string | null;
  itemId?: string | null;
  itemDescription?: string | null;
  /** In dollars, e.g. 25000.00. */
  offerPrice?: number | string | null;
  approximateOperatingTime?: number | null;
  /** Picklist value: "Day_s", "Week_s" or "Month_s". */
  approximateOperatingTimeType?: string | null;
  /** The operating time converted to days, e.g. 10 weeks → 70. */
  operatingTimeDays?: number | null;
  /** e.g. "Draft". */
  status?: string | null;
  readyForBidding?: boolean | null;
  isApproved?: boolean | null;
  isActive?: boolean | null;
}

export interface BidApiRecord {
  id: string;
  /** e.g. "BID-00000001". */
  bidNumber: string | null;
  /** e.g. "New". */
  status: string | null;
  projectId: string | null;
  /** e.g. "[TEST] 666 Post Street, San Francisco, CA, 94109"; null when the bid has no project yet. */
  projectName: string | null;
  notes?: string | null;
  /** Rich text. */
  description?: string | null;
  /** One line, e.g. "666 Post Street, San Francisco, California, 94109, United States". */
  projectAddress?: string | null;
  /** In dollars, e.g. 0.00. */
  totalAmount?: number | string | null;
  /** ISO timestamp, e.g. "2026-10-02T12:57:10.000Z". */
  createdDate: string | null;
  totalBidItems?: number | null;
  approvedBidItems?: number | null;
  approvalPercentage?: number | null;
  signed?: boolean | null;
  subcontractorId?: string | null;
  subcontractorName?: string | null;
  serviceItemId?: string | null;
  contactId?: string | null;
  request?: string | null;
  response?: string | null;
  lineItems?: BidLineItemApiRecord[] | null;
}

/** GET /bids?subcontractorId=… response. */
export interface BidsApiResponse {
  success: boolean;
  /** e.g. "Bids fetched successfully." */
  message?: string | null;
  totalRecords?: number | null;
  bids: BidApiRecord[] | null;
}

/** POST /ach/v1/ body: the company's bank details for ACH payments. */
export interface AchApiPayload {
  accountId: string;
  bankName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  routingNumber: string;
  /** "Checking" or "Savings"; left out when none was chosen (it's optional). */
  accountType?: string;
}

/** POST /ach/v1/ response. */
export interface AchApiResponse {
  success: boolean;
  /** e.g. "ACH form created successfully". */
  message?: string | null;
  bankName?: string | null;
  routingNumber?: string | null;
  /** e.g. "****8335". */
  maskedAccountNumber?: string | null;
  /** e.g. "Bank Account". */
  accountType?: string | null;
  bookkeepingAccountId?: string | null;
  bkFileId?: string | null;
}

/** PATCH /bids/update/ body: marks a bid as complete; Salesforce decides its new status (e.g. "Send Request"). */
export interface BidStatusUpdateApiPayload {
  bidId: string;
}

/** PATCH /bids/update/ response. */
export interface BidStatusUpdateApiResponse {
  success: boolean;
  /** e.g. "Bid status updated successfully." */
  message?: string | null;
  bidId?: string | null;
  bidNumber?: string | null;
  previousStatus?: string | null;
  updatedStatus?: string | null;
}

/** POST /bid-items/ body: a new line item on a bid. */
export interface BidLineItemApiPayload {
  bidId: string;
  itemDescription: string;
  /** In dollars. */
  offerPrice: number;
}

/** POST /bid-items/ response: the saved line item. Also PATCH /bid-items/'s ("Bid line item updated successfully."). */
export interface BidLineItemCreateApiResponse {
  success: boolean;
  /** e.g. "Bid line item created successfully." */
  message?: string | null;
  bidItem?: BidLineItemApiRecord | null;
}

/** PATCH /bid-items/ body: changes a line item's description and amount. */
export interface BidLineItemUpdateApiPayload {
  bidItemId: string;
  itemDescription: string;
  /** In dollars. */
  amount: number;
}

/** DELETE /bid-items/ body: removes a line item. */
export interface BidLineItemDeleteApiPayload {
  bidItemId: string;
}

/** DELETE /bid-items/ response. */
export interface BidLineItemDeleteApiResponse {
  success: boolean;
  message?: string | null;
}

/** One of the account's saved ACH bank accounts, in GET /ach/subcontractor/v1/. */
export interface AchFormApiRecord {
  bankName?: string | null;
  accountNumber?: string | null;
  routingNumber?: string | null;
  /** e.g. "Bank Account"; may be null. */
  accountType?: string | null;
}

/** One of the account's generated ACH form PDFs, in GET /ach/subcontractor/v1/. */
export interface AchPdfApiRecord {
  /** e.g. "2026-11-12T10:55:28.000Z". */
  pdfCreatedDate?: string | null;
  /** Relative to the Salesforce instance, e.g. "/sfc/servlet.shepherd/document/download/069…". */
  pdfDownloadUrl?: string | null;
  pdfVersionId?: string | null;
  pdfContentDocumentId?: string | null;
  pdfAvailable?: boolean | null;
  /** e.g. "ACH Form - Anderson Builders LLC.pdf". */
  pdfFileName?: string | null;
}

/** GET /ach/subcontractor/v1/?accountId=… response. */
export interface SubcontractorAchApiResponse {
  success: boolean;
  achPdfs?: AchPdfApiRecord[] | null;
  /** e.g. "ACH details fetched successfully." */
  message?: string | null;
  accountId?: string | null;
  /** The company's name: the name on the account. */
  subcontractorName?: string | null;
  totalRecords?: number | null;
  achForms?: AchFormApiRecord[] | null;
}

import type { SignatureFontId } from '../constants/signatureFonts';

export interface PurchaseOrder {
  id: string;
  name: string;
  status: string;
  paidAmount: number;
  vendor: string;
  /** The PO's date (when it was created), as a local YYYY-MM-DD; null when unknown. */
  createdDate: string | null;
  totalAmount: number;
  projectName: string;
}

/** A change order as listed on the Purchase Orders screen, alongside every PO. */
export interface PurchaseOrderListChangeOrder {
  id: string;
  name: string;
  status: string;
  totalAmount: number;
  source?: string;
  purchaseOrderName: string;
  /** The Id of the PO it belongs to, matched by name; null when that PO isn't in the list. */
  purchaseOrderId: string | null;
  projectName: string;
}

export interface PurchaseOrderLineItem {
  id: string;
  /** Groups the items, e.g. "HVAC Service". */
  category: string;
  productOrService: string;
  /** Plain text (the API sends rich text). */
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface PurchaseOrderPaymentTerm {
  id: string;
  /** e.g. 25 for 25%. */
  percentage: number | null;
  description: string;
  amount: number | null;
}

/** A validated term to save: every field is required. */
export interface PaymentTermUpdate {
  description: string;
  percentage: number;
}

/** The vendor's signature on a signed PO, drawn on the PDF's "Vendor:" line. */
export interface PurchaseOrderSignature {
  /** The signer's full name. */
  name: string;
  /** The style the name is written in, when there's no image. */
  fontId: SignatureFontId | null;
  /** The registration signature as a base64 PNG; drawn instead of the name in `fontId` when present. */
  imageBase64?: string;
  /** Signing date as YYYY-MM-DD. */
  date: string;
}

/** The signature the API has on file for the subcontractor (the one sent at registration). */
export interface SignatureOnFile {
  name: string;
  /** base64 PNG. */
  imageBase64: string;
  /** base64 PNG; empty when the API sends none. */
  initialsImageBase64: string;
  /** YYYY-MM-DD to show with it; null when the API sends none. */
  date: string | null;
}

/** A change order or invoice listed on a signed purchase order. */
export interface PurchaseOrderLedgerEntry {
  id: string;
  /** e.g. "CO-1001" or "BR-1001". */
  name: string;
  status: string;
  amount: number;
  /** Change orders only, e.g. "Labor and Material are included". */
  description?: string;
  /** Change orders only: "Change Order" or "My Change Order", when the API sends it. */
  source?: string;
  /** Invoices only: the subcontractor's own invoice number; empty when there's none. */
  vendorInvoiceNumber?: string;
  /** Invoices only: the project's name, when the API sends one (the ledger falls back to the PO's project). */
  projectName?: string;
  /** Invoices only: what's still unpaid on it, when the API sends it (see invoiceBalanceDue otherwise). */
  balanceDue?: number | null;
}

/** A signed change order the API has, as a PDF. */
export interface SignedChangeOrderFile {
  /** e.g. "Signed_CO_J-CO_0000029_Anderson_Builders_LLC.pdf", which names the change order. */
  fileName: string;
  /** YYYY-MM-DD; null when not sent. */
  signedDate: string | null;
  /** base64, without any data: prefix or line breaks. */
  pdfBase64: string;
}

export interface PurchaseOrderDetail {
  id: string;
  name: string;
  status: string;
  project: string;
  /** One line, e.g. "666 Post Street, San Francisco, CA 94109". */
  projectAddress: string;
  totalAmount: number;
  lineItems: PurchaseOrderLineItem[];
  paymentTerms: PurchaseOrderPaymentTerm[];
  /** The PO's date, as YYYY-MM-DD, printed in the PDF's "Date :" box; null when unknown. */
  poDate: string | null;
  /** When the vendor signed, as YYYY-MM-DD; null when unknown or not signed. */
  signedDate: string | null;
  /** The vendor's signature on the PO: from the API when it has one, else the one made on this device. */
  vendorSignature: PurchaseOrderSignature | null;
  /** The signature to sign this PO with, from the API; null when it sends none. */
  signatureOnFile: SignatureOnFile | null;
  /** The signed PO from the API as a base64 PDF (signature and date filled in); null when it sends none. */
  signedPdfBase64: string | null;
  /** The PO's signed change orders from the API (each a PDF); empty when it sends none. */
  signedChangeOrderFiles: SignedChangeOrderFile[];
  /** null when they couldn't be loaded (the screen offers a retry). */
  changeOrders: PurchaseOrderLedgerEntry[] | null;
  /** null when they couldn't be loaded (the screen offers a retry). */
  invoices: PurchaseOrderLedgerEntry[] | null;
  /** The job (Salesforce Opportunity) the PO belongs to; null when the API doesn't send it. */
  opportunityId: string | null;
}

/** Line items grouped by category, in the order the categories first appear. */
export interface PurchaseOrderLineItemGroup {
  category: string;
  items: PurchaseOrderLineItem[];
}

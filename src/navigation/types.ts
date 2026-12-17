import { NavigatorScreenParams } from '@react-navigation/native';
import type { CertificateTemplate } from '../services/certificateTemplateService';
import type { SignatureFontId } from '../constants/signatureFonts';
import type { PurchaseOrderPaymentTerm } from '../types/purchaseOrder';
import type { ChangeOrderSummary } from '../types/changeOrder';
import type { BidLineItem } from '../types/bid';
import type { AchInfo } from '../types/paymentSettings';
import type { ComplianceDocumentFile, ComplianceDocumentType } from '../types/document';
import type { SubcontractorProfile } from '../types/company';

export interface SubcontractorIdentityData {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  homeStreetAddress: string;
  homeCity: string;
  /** Two-letter US state code, e.g. "IL". */
  homeState: string;
  homeZipCode: string;
}

export interface SubcontractorCompanyData {
  company: string;
  companyStreetAddress: string;
  companyCity: string;
  /** Two-letter US state code, e.g. "IL". */
  companyState: string;
  companyZipCode: string;
  service: string[];
  yearsOfExperience: string;
  numberOfEmployees: string;
}

export interface RegistrationFile {
  uri: string;
  name: string;
  type?: string;
  base64: string;
}

export interface SubcontractorW9Data {
  taxClassification: string;
  taxId: string;
  w9SignedDate: string;
  w9File: RegistrationFile;
}

export interface SubcontractorGeneralLiabilityData {
  insuranceCompanyName: string;
  policyNumber: string;
  effectiveDate: string;
  expirationDate: string;
  additionalInsured: boolean;
  coiFile: RegistrationFile;
}

export interface SubcontractorWorkersCompData {
  insuranceCompanyName: string;
  policyNumber: string;
  effectiveDate: string;
  expirationDate: string;
  coiFile: RegistrationFile;
}

/** Step 6 digital signature, created from the signer's typed full name. */
export interface SubcontractorSignatureData {
  signatureName: string;
  signatureFont: SignatureFontId;
  /** Derived from signatureName, e.g. "Deepak Rathore" → "DR". */
  signatureInitials: string;
  /** Date the agreement was signed, as YYYY-MM-DD (the device's local date). */
  signatureDate: string;
  /** The name drawn in the chosen style, as a base64 PNG (sent to the registration API). */
  signatureImageBase64: string;
  /** The initials drawn in the chosen style, as a base64 PNG (sent to the registration API). */
  initialsImageBase64: string;
}

export type SubcontractorRegistrationParams = {
  identity: SubcontractorIdentityData;
  company: SubcontractorCompanyData;
  w9: SubcontractorW9Data;
  generalLiability: SubcontractorGeneralLiabilityData;
  workersComp: SubcontractorWorkersCompData;
};

/** Registration params once the Master Subcontractor Agreement has been signed (Step 6 onward). */
/** The Master Subcontract Agreement as signed on the agreement step, sent with the registration. */
export interface SubcontractorAgreementData {
  /** e.g. "MSA_Mitchell_Air_Systems.pdf". */
  fileName: string;
  /** The signed agreement PDF, base64. */
  base64: string;
  /** YYYY-MM-DD. */
  signedDate: string;
}

export type SignedSubcontractorRegistrationParams = SubcontractorRegistrationParams & {
  signature: SubcontractorSignatureData;
  agreement: SubcontractorAgreementData;
};

export type AuthStackParamList = {
  Welcome: undefined;
  SubcontractorLogin: undefined;
  Login: undefined;
  Register: undefined;
  RegisterSubcontractor: undefined;
  WhyVerifyIdentity: undefined;
  EmailAlreadyInUse: undefined;
  IdentityVerificationComplete: { identity: SubcontractorIdentityData };
  CompanyDetails: { identity: SubcontractorIdentityData };
  W9: { identity: SubcontractorIdentityData; company: SubcontractorCompanyData };
  GeneralLiability: {
    identity: SubcontractorIdentityData;
    company: SubcontractorCompanyData;
    w9: SubcontractorW9Data;
  };
  WorkersComp: {
    identity: SubcontractorIdentityData;
    company: SubcontractorCompanyData;
    w9: SubcontractorW9Data;
    generalLiability: SubcontractorGeneralLiabilityData;
  };
  MasterSubcontractorAgreement: SubcontractorRegistrationParams;
  AcceptPolicyTerms: SignedSubcontractorRegistrationParams;
  CreatePassword: SignedSubcontractorRegistrationParams;
  RegistrationComplete: undefined;
  ForgotPassword: undefined;
  CheckYourEmail: { email: string };
  VerifyResetCode: { email: string };
  ChangePassword: { email: string; resetCode: string };
  PasswordResetSuccess: undefined;
  /** A registration PDF full screen: a bundled GL/WC template, or a PDF already on disk (the agreement). */
  TemplatePreview: { title: string } & ({ template: CertificateTemplate } | { path: string });
  Home: undefined;
  AddContact: undefined;
  /** isProfile: opened from Profile → Update Profile, to edit the logged-in user's own contact. */
  EditContact: { contactId: string; isProfile?: boolean };
  ContactDetails: { contactId: string };
  PurchaseOrders: undefined;
  Notifications: undefined;
  Profile: undefined;
  /** From Profile, with the profile it loaded (GET /getprofile) as the form's initial values. */
  UpdateProfile: { profile: SubcontractorProfile };
  PurchaseOrderDetails: {
    poId: string;
    /** From the Purchase Orders list, which has the PO's date (the detail API doesn't). */
    poDate?: string;
    /** Set by Modify Payment Terms after a successful save, so the review shows them without reloading. */
    updatedPaymentTerms?: PurchaseOrderPaymentTerm[];
    /** Set by the signing screen once the API confirms the signing, e.g. "Signed". */
    updatedStatus?: string;
    /** With updatedStatus: the signing date, YYYY-MM-DD. */
    signedDate?: string;
  };
  PurchaseOrderSigning: { poId: string; poDate?: string };
  /** poName is only for the screen's subtitle; opportunityId is the PO's job (null when unknown). */
  /** poName (e.g. "Job-PO-#000151") is shown on the form. */
  AddPurchaseOrderInvoice: { poId: string; poName: string };
  /** poName is only for the screen's subtitle; opportunityId is the PO's job (null when unknown). */
  AddChangeOrder: { poId: string; poName: string; opportunityId: string | null };
  /** The change order as listed on its PO, so the screen can show it without fetching the PO's change orders again. */
  ChangeOrderDetails: { poId: string; changeOrder: ChangeOrderSummary };
  /** A change order's approval status, while it waits for (or after) MG Bros' decision. */
  ChangeOrderApproval: { poId: string; changeOrder: ChangeOrderSummary };
  /** Signing a change order that's Ready For Signature. */
  ChangeOrderSigning: { poId: string; changeOrder: ChangeOrderSummary };
  AddChangeOrderItem: { poId: string; changeOrder: ChangeOrderSummary };
  /** The PO's current terms and total, so the screen can edit them without fetching the PO again. */
  ModifyPaymentTerms: { poId: string; totalAmount: number; paymentTerms: PurchaseOrderPaymentTerm[] };
  Invoices: undefined;
  Bids: undefined;
  BidDetails: { bidId: string };
  /** bidNumber is only for the screen's title, so it needn't load the bid. */
  /** With lineItem: edits that line item instead of adding one. */
  AddBidLineItem: { bidId: string; bidNumber: string; lineItem?: BidLineItem };
  CompleteBid: { bidId: string; bidNumber: string };
  Projects: undefined;
  Documents: undefined;
  DocumentDetails: { documentType: ComplianceDocumentType };
  /** Upload a new copy of the document, which becomes its current copy. */
  AddComplianceDocument: {
    documentType: ComplianceDocumentType;
    /** The details on file now, to start the form from (each may be null). */
    current?: Pick<
      ComplianceDocumentFile,
      'taxClassification' | 'taxId' | 'insuranceCompanyName' | 'policyNumber' | 'additionalInsured'
    >;
  };
  /** Documents → + on the MSA: read and sign the agreement, uploaded as the new MSA. */
  SignMasterSubcontractAgreement: undefined;
  /** A document already written to the cache (path), so the viewer never handles the base64 itself. */
  DocumentViewer: { fileName: string; path: string };
  PaymentSettings: undefined;
  /** existing: the bank details on file, to start from when replacing them. */
  AchInformation: { existing?: AchInfo } | undefined;
  /** The details just saved, so these screens needn't load them again. */
  AchFormGenerated: { ach: AchInfo };
  AchFormPreview: { ach: AchInfo };
  ApprovalNeeded: undefined;
};

export type ProjectsStackParamList = {
  ProjectsList: undefined;
  ProjectDetails: { projectId: string };
};

export type MainTabParamList = {
  Dashboard: undefined;
  Projects: NavigatorScreenParams<ProjectsStackParamList>;
  Tasks: undefined;
  Profile: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  Main: NavigatorScreenParams<MainTabParamList>;
};

export const STORAGE_KEYS = {
  AUTH_TOKEN: 'mg_construction_auth_token',
  USER_PROFILE: 'mg_construction_user_profile',
  SALESFORCE_ACCESS_TOKEN: 'mg_construction_salesforce_access_token',
  /** Followed by the PO id: the vendor signature made on this device. */
  PURCHASE_ORDER_SIGNATURE_PREFIX: 'mg_construction_po_signature_',
  /** Followed by the login email (lower case): the signature made when registering on this device. */
  REGISTRATION_SIGNATURE_PREFIX: 'mg_construction_registration_signature_',
  /** The approval status of each change order submitted for approval (see changeOrderApprovalStore). */
  CHANGE_ORDER_APPROVAL_STATUSES: 'mg_construction_change_order_approval_statuses',
  /** When each account's ACH form was signed in the app, by a hash of its bank details (see achFormSignatureStore). */
  ACH_FORM_SIGNED_DATES: 'mg_construction_ach_form_signed_dates',
} as const;

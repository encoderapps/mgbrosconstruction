/** The logged-in subcontractor's company, from the login response. */
export interface SubcontractorCompanyProfile {
  accountId: string;
  name: string;
  address: string;
  email: string;
  phone: string;
  /** subsPaperworkMG from the login response, e.g. "Complete"; empty when not returned. */
  paperworkStatus: string;
}

/** The company profile from GET /getprofile (Profile and Update Profile). */
export interface SubcontractorProfile {
  accountId: string;
  company: string;
  email: string;
  phone: string;
  /** One line, e.g. "850 Lincoln Street, Denver, 80203, United States". */
  companyAddress: string;
}

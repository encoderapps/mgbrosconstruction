import axios from 'axios';
import { SALESFORCE_SUBCONTRACTOR_REGISTRATION_URL } from '../constants/config';
import { SignedSubcontractorRegistrationParams } from '../navigation/types';
import { SubcontractorRegistrationApiPayload } from '../types';
import { formatCompanyAddress, formatHomeAddress } from '../utils/address';
import { fetchSalesforceAccessToken, getStoredSalesforceAccessToken } from './salesforceAuthService';
import { toSalesforceErrorMessage } from './salesforceClient';

// File type Salesforce expects for every uploaded registration document.
const UPLOADED_FILE_TYPE = 'Internal';
const MSA_DESCRIPTION = 'Signed Master Subcontract Agreement';

function buildApiPayload(
  params: SignedSubcontractorRegistrationParams,
  password: string,
  confirmPassword: string,
): SubcontractorRegistrationApiPayload {
  return {
    firstName: params.identity.firstName,
    lastName: params.identity.lastName,
    phone: params.identity.phone,
    email: params.identity.email,
    // The API takes the home address as one formatted string.
    homeAddress: formatHomeAddress(params.identity),
    password,
    confirmPassword,

    companyName: params.company.company,
    // The API takes the company address as one formatted string.
    companyAddress: formatCompanyAddress(params.company),
    yearsOfExperience: params.company.yearsOfExperience,
    // Salesforce multi-select picklists take their values as one semicolon-separated string.
    service: params.company.service.join(';'),
    numberOfEmployees: params.company.numberOfEmployees,

    federalTaxClassification: params.w9.taxClassification,
    taxIdentificationNumber: params.w9.taxId,
    w9SignedDate: params.w9.w9SignedDate,
    w9FileName: params.w9.w9File.name,
    w9FileType: UPLOADED_FILE_TYPE,
    w9Base64Data: params.w9.w9File.base64,

    glInsuranceCompanyName: params.generalLiability.insuranceCompanyName,
    glPolicyNumber: params.generalLiability.policyNumber,
    glEffectiveDate: params.generalLiability.effectiveDate,
    glExpirationDate: params.generalLiability.expirationDate,
    glAdditionalInsured: params.generalLiability.additionalInsured,
    glFileName: params.generalLiability.coiFile.name,
    glFileType: UPLOADED_FILE_TYPE,
    glBase64Data: params.generalLiability.coiFile.base64,

    wcInsuranceCompanyName: params.workersComp.insuranceCompanyName,
    wcPolicyNumber: params.workersComp.policyNumber,
    wcEffectiveDate: params.workersComp.effectiveDate,
    wcExpirationDate: params.workersComp.expirationDate,
    wcFileName: params.workersComp.coiFile.name,
    wcFileType: UPLOADED_FILE_TYPE,
    wcBase64Data: params.workersComp.coiFile.base64,

    subcontractorFullName: params.signature.signatureName,
    signatureBase64Data: params.signature.signatureImageBase64,
    signatureInitialsBase64Data: params.signature.initialsImageBase64,

    msaFileName: params.agreement.fileName,
    msaSignedDate: params.agreement.signedDate,
    msaFileType: UPLOADED_FILE_TYPE,
    msaDescription: MSA_DESCRIPTION,
    msaBase64Data: params.agreement.base64,
  };
}

const GENERIC_ERROR_MESSAGE = 'Something went wrong while submitting your registration. Please try again.';

/** The payload's size in MB, as sent (JSON): almost all of it is the uploaded documents. */
function payloadSizeMb(payload: SubcontractorRegistrationApiPayload): number {
  return Math.round((JSON.stringify(payload).length / (1024 * 1024)) * 10) / 10;
}

/**
 * A message fit to show for a failed registration request: the API's own
 * message when it sends one, else what went wrong (no connection, documents
 * too large, or the server's status code), so a failure can be told apart.
 */
function toRegistrationErrorMessage(error: unknown, sizeMb: number): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error && error.message ? error.message : GENERIC_ERROR_MESSAGE;
  }
  const status = error.response?.status;
  if (status === 413) {
    return `Your documents are too large to send together (${sizeMb} MB). Please upload smaller PDF files and try again.`;
  }
  const body = error.response?.data as { message?: unknown } | undefined;
  const apiMessage =
    toSalesforceErrorMessage(body) ?? (typeof body?.message === 'string' && body.message.trim() ? body.message.trim() : null);
  if (apiMessage) {
    return apiMessage;
  }
  if (!error.response) {
    // No answer at all: no connection, or the upload was cut off (large documents on a slow network).
    return `Unable to reach the server while sending your registration (${sizeMb} MB of documents). Check your connection and try again.`;
  }
  return `${GENERIC_ERROR_MESSAGE} (Error ${status})`;
}

/**
 * Submits the registration (POST /subcontractorregistration). Throws an Error
 * whose message says what went wrong, fit to show the user.
 */
export async function submitSubcontractorRegistration(
  params: SignedSubcontractorRegistrationParams,
  password: string,
  confirmPassword: string,
): Promise<void> {
  const payload = buildApiPayload(params, password, confirmPassword);
  const sizeMb = payloadSizeMb(payload);

  const postWithToken = (accessToken: string) =>
    axios.post<{ success?: boolean; message?: string }>(SALESFORCE_SUBCONTRACTOR_REGISTRATION_URL, payload, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      // Large uploads: no limit on what axios builds or receives.
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

  // A 2xx answer can still say it failed ({ success: false, message }).
  const checkResponse = (data: { success?: boolean; message?: string } | undefined): void => {
    if (data && data.success === false) {
      throw new Error(data.message?.trim() || GENERIC_ERROR_MESSAGE);
    }
  };

  try {
    const storedToken = await getStoredSalesforceAccessToken();
    try {
      const accessToken = storedToken ?? (await fetchSalesforceAccessToken());
      checkResponse((await postWithToken(accessToken)).data);
    } catch (error) {
      if (!axios.isAxiosError(error) || error.response?.status !== 401) {
        throw error;
      }
      const refreshedToken = await fetchSalesforceAccessToken();
      checkResponse((await postWithToken(refreshedToken)).data);
    }
  } catch (error) {
    if (axios.isAxiosError(error)) {
      // Never the payload: it holds the password.
      console.error('Subcontractor registration failed.', {
        status: error.response?.status,
        code: error.code,
        sizeMb,
        body: error.response?.data,
      });
    } else {
      console.error('Subcontractor registration failed:', error);
    }
    throw new Error(toRegistrationErrorMessage(error, sizeMb));
  }
}

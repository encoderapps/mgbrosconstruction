import axios from 'axios';
import { SALESFORCE_SUBCONTRACTOR_REGISTRATION_URL } from '../constants/config';
import { SignedSubcontractorRegistrationParams } from '../navigation/types';
import { SubcontractorRegistrationApiPayload } from '../types';
import { formatCompanyAddress, formatHomeAddress } from '../utils/address';
import { fetchSalesforceAccessToken, getStoredSalesforceAccessToken } from './salesforceAuthService';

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

export async function submitSubcontractorRegistration(
  params: SignedSubcontractorRegistrationParams,
  password: string,
  confirmPassword: string,
): Promise<void> {
  const payload = buildApiPayload(params, password, confirmPassword);

  const postWithToken = (accessToken: string) =>
    axios.post(SALESFORCE_SUBCONTRACTOR_REGISTRATION_URL, payload, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

  const storedToken = await getStoredSalesforceAccessToken();
  try {
    const accessToken = storedToken ?? (await fetchSalesforceAccessToken());
    await postWithToken(accessToken);
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const refreshedToken = await fetchSalesforceAccessToken();
      await postWithToken(refreshedToken);
      return;
    }
    if (axios.isAxiosError(error)) {
      console.error('Subcontractor registration failed. Status:', error.response?.status);
      console.error('Subcontractor registration failed. Response body:', error.response?.data);
    }
    throw error;
  }
}

import { SignedSubcontractorRegistrationParams } from '../navigation/types';
import { RegistrationData } from '../types/registration';

export function buildRegistrationData(params: SignedSubcontractorRegistrationParams): RegistrationData {
  return {
    firstName: params.identity.firstName,
    lastName: params.identity.lastName,
    phone: params.identity.phone,
    email: params.identity.email,
    homeStreetAddress: params.identity.homeStreetAddress,
    homeCity: params.identity.homeCity,
    homeState: params.identity.homeState,
    homeZipCode: params.identity.homeZipCode,

    companyName: params.company.company,
    companyStreetAddress: params.company.companyStreetAddress,
    companyCity: params.company.companyCity,
    companyState: params.company.companyState,
    companyZipCode: params.company.companyZipCode,
    service: params.company.service,
    yearsOfExperience: params.company.yearsOfExperience,
    numberOfEmployees: params.company.numberOfEmployees,

    federalTaxClassification: params.w9.taxClassification,
    taxIdentificationNumber: params.w9.taxId,
    w9SignedDate: params.w9.w9SignedDate,
    w9FileName: params.w9.w9File.name,

    glInsuranceCompanyName: params.generalLiability.insuranceCompanyName,
    glPolicyNumber: params.generalLiability.policyNumber,
    glEffectiveDate: params.generalLiability.effectiveDate,
    glExpirationDate: params.generalLiability.expirationDate,
    glAdditionalInsured: params.generalLiability.additionalInsured,
    glFileName: params.generalLiability.coiFile.name,

    wcInsuranceCompanyName: params.workersComp.insuranceCompanyName,
    wcPolicyNumber: params.workersComp.policyNumber,
    wcEffectiveDate: params.workersComp.effectiveDate,
    wcExpirationDate: params.workersComp.expirationDate,
    wcFileName: params.workersComp.coiFile.name,

    signatureName: params.signature.signatureName,
    signatureFont: params.signature.signatureFont,
    signatureInitials: params.signature.signatureInitials,
    signatureDate: params.signature.signatureDate,
  };
}

export function findMissingRegistrationFields(data: RegistrationData): (keyof RegistrationData)[] {
  return (Object.keys(data) as (keyof RegistrationData)[]).filter((key) => {
    const value = data[key];
    if (typeof value === 'boolean') {
      // A boolean (e.g. an unchecked checkbox) is always a valid answer.
      return false;
    }
    if (Array.isArray(value)) {
      return value.length === 0;
    }
    return !value.trim();
  });
}

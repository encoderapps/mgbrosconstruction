import { useMemo, useRef } from 'react';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { achFormFileName, generateAchFormPdf } from '../services/achFormPdfService';
import { fetchComplianceDocuments } from '../services/complianceDocumentService';
import { fetchPurchaseOrderDetail } from '../services/purchaseOrderDetailService';
import { fetchPurchaseOrders } from '../services/purchaseOrderService';
import { writeDocumentToCache } from '../services/documentFileService';
import { AchInfo } from '../types/paymentSettings';
import { UserSignature } from '../types/signature';
import { getInitials } from '../utils/signature';
import { AsyncResource, useAsyncResource } from './useAsyncResource';

export interface AchFormFile {
  /** Where the PDF was written in the cache, for the viewer, saving, printing and sharing. */
  path: string;
  fileName: string;
}

/**
 * The Tax ID (EIN) given at registration: it's kept on the account's W9.
 * null when there's none or it can't be loaded, so the form is still made (with the field blank).
 */
async function fetchRegisteredTaxId(accountId: string): Promise<string | null> {
  try {
    const { documents } = await fetchComplianceDocuments(accountId);
    const w9 = documents.find((document) => document.type === 'w9');
    return w9?.current?.taxId?.trim() || null;
  } catch (error) {
    console.error('Unable to load the Tax ID for the ACH form:', error);
    return null;
  }
}

/**
 * The registration (MSA) signature and full name from the server, for when the
 * login response didn't include them: the purchase order detail API returns
 * them (subcontractorFullName / signatureBase64Data) with any of the account's
 * POs. null when the account has no PO or it can't be loaded.
 */
async function fetchRegisteredSignature(accountId: string): Promise<UserSignature | null> {
  try {
    const { items } = await fetchPurchaseOrders(accountId, 'home');
    const poId = items[0]?.id;
    if (!poId) {
      return null;
    }
    const onFile = (await fetchPurchaseOrderDetail(accountId, poId)).signatureOnFile;
    return onFile
      ? {
          name: onFile.name,
          initials: getInitials(onFile.name),
          imageBase64: onFile.imageBase64,
          initialsImageBase64: onFile.initialsImageBase64,
          fontId: null,
        }
      : null;
  } catch (error) {
    console.error('Unable to load the registration signature for the ACH form:', error);
    return null;
  }
}

/**
 * Builds the company's ACH form PDF for `ach` (business name and Tax ID from
 * registration, signed with the MSA signature and full name) and writes it to the cache (again whenever `ach` changes).
 */
export function useAchFormFile(ach: AchInfo): AsyncResource<AchFormFile> {
  const { company, signature, setSignature } = useSubcontractorSession();
  // Read when building, not a dependency: saving a fetched signature to the session mustn't build the form again.
  const signatureRef = useRef(signature);
  signatureRef.current = signature;
  const load = useMemo(
    () =>
      company
        ? async (): Promise<AchFormFile> => {
            const fileName = achFormFileName(company.name);
            const taxId = await fetchRegisteredTaxId(company.accountId);
            // The login response may not include the signature: then fetch it, and keep it for the session.
            let signedWith = signatureRef.current?.imageBase64 ? signatureRef.current : null;
            if (!signedWith) {
              signedWith = await fetchRegisteredSignature(company.accountId);
              if (signedWith) {
                setSignature(signedWith);
              } else {
                console.warn('No registration signature for the ACH form: none from login or the purchase order API.');
              }
            }
            const contentBase64 = await generateAchFormPdf({ company, ach, taxId, signature: signedWith });
            return { fileName, path: await writeDocumentToCache({ fileName, contentBase64 }) };
          }
        : null,
    [company, ach, setSignature],
  );
  return useAsyncResource(load);
}

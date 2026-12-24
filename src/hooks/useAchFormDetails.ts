import { useMemo, useRef } from 'react';
import { useSubcontractorSession } from '../context/SubcontractorSessionContext';
import { loadAchFormSignedDate } from '../services/achFormSignatureStore';
import { fetchComplianceDocuments } from '../services/complianceDocumentService';
import { fetchPurchaseOrderDetail } from '../services/purchaseOrderDetailService';
import { fetchPurchaseOrders } from '../services/purchaseOrderService';
import { AchInfo } from '../types/paymentSettings';
import { UserSignature } from '../types/signature';
import { getInitials } from '../utils/signature';
import { AsyncResource, useAsyncResource } from './useAsyncResource';

/** What the ACH form is drawn from, besides the bank details. */
export interface AchFormDetails {
  /** The Tax ID (EIN) given at registration; null when not known (the field is left blank). */
  taxId: string | null;
  /** The registration (MSA) signature to sign with; null when there's none on file. */
  signature: UserSignature | null;
  /** When the form (for these bank details) was signed in the app, YYYY-MM-DD; null until it's signed. */
  signedDate: string | null;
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
 * What the company's ACH form for `ach` needs: the Tax ID from registration,
 * the registration (MSA) signature to sign it with, and whether (and when) it
 * has been signed. Loaded again whenever `ach` changes.
 */
export function useAchFormDetails(ach: AchInfo): AsyncResource<AchFormDetails> {
  const { company, signature, setSignature } = useSubcontractorSession();
  // Read when loading, not a dependency: saving a fetched signature to the session mustn't load it all again.
  const signatureRef = useRef(signature);
  signatureRef.current = signature;
  const load = useMemo(
    () =>
      company
        ? async (): Promise<AchFormDetails> => {
            const [taxId, signedDate] = await Promise.all([
              fetchRegisteredTaxId(company.accountId),
              loadAchFormSignedDate(company.accountId, ach),
            ]);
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
            return { taxId, signature: signedWith, signedDate };
          }
        : null,
    [company, ach, setSignature],
  );
  return useAsyncResource(load);
}

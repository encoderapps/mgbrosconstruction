import { SALESFORCE_GET_PROFILE_URL, SALESFORCE_UPDATE_PROFILE_URL } from '../constants/config';
import { ProfileApiResponse, UpdateProfileApiPayload } from '../types';
import { SubcontractorProfile } from '../types/company';
import { salesforceGet, salesforceSend } from './salesforceClient';

const LOAD_ERROR_MESSAGE = 'Unable to load your profile. Please try again.';
const UPDATE_ERROR_MESSAGE = 'Unable to update your profile. Please try again.';

function toProfile(accountId: string, data: ProfileApiResponse): SubcontractorProfile {
  return {
    accountId: data.accountId?.trim() || accountId,
    company: data.company?.trim() ?? '',
    email: data.email?.trim() ?? '',
    phone: data.phone?.trim() ?? '',
    companyAddress: data.companyAddress?.trim() ?? '',
  };
}

function profileUrl(baseUrl: string, accountId: string): string {
  return `${baseUrl}/${encodeURIComponent(accountId)}`;
}

/** Loads the profile (GET /getprofile/{accountId}). */
export async function fetchProfile(accountId: string): Promise<SubcontractorProfile> {
  const data = await salesforceGet<ProfileApiResponse>(profileUrl(SALESFORCE_GET_PROFILE_URL, accountId), {});
  if (!data?.success) {
    throw new Error(data?.message?.trim() || LOAD_ERROR_MESSAGE);
  }
  return toProfile(accountId, data);
}

/**
 * Saves the profile (PATCH /updateprofile/{accountId}) and returns it as the
 * API saved it. Throws an Error with a message fit to show the user.
 */
export async function updateProfile(
  accountId: string,
  payload: UpdateProfileApiPayload,
): Promise<{ profile: SubcontractorProfile; message: string }> {
  const data = await salesforceSend<ProfileApiResponse>(
    { method: 'patch', url: profileUrl(SALESFORCE_UPDATE_PROFILE_URL, accountId), data: payload },
    UPDATE_ERROR_MESSAGE,
  );
  if (!data.success) {
    throw new Error(data.message?.trim() || UPDATE_ERROR_MESSAGE);
  }
  return { profile: toProfile(accountId, data), message: data.message?.trim() || 'Profile updated successfully.' };
}

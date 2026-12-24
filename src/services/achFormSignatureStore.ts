import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { AchInfo } from '../types/paymentSettings';

/*
 * When the ACH form was signed in the app (YYYY-MM-DD). Salesforce has no API
 * for a signed ACH form, so it's kept on the device, for the account and its
 * bank details: new bank details make a new form, to be signed again. The
 * details are kept only as a hash, never as numbers.
 */

/* eslint-disable no-bitwise -- a hash is bit arithmetic. */
/** cyrb53: a quick 53-bit string hash (not for security: only so the numbers aren't stored as they are). */
function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/* eslint-enable no-bitwise */

function formKey(accountId: string, ach: AchInfo): string {
  return hash(
    [accountId, ach.bankName, ach.accountType, ach.accountNumber, ach.routingNumber]
      .map((part) => part.trim().toLowerCase())
      .join('|'),
  );
}

async function readAll(): Promise<Record<string, string>> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEYS.ACH_FORM_SIGNED_DATES);
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    // Nothing saved, or unreadable: nothing signed.
    return {};
  }
}

/** The date this account's ACH form (for these bank details) was signed in the app; null if it hasn't been. Never rejects. */
export async function loadAchFormSignedDate(accountId: string, ach: AchInfo): Promise<string | null> {
  const date = (await readAll())[formKey(accountId, ach)];
  return typeof date === 'string' && date ? date : null;
}

/** Remembers that this account's ACH form (for these bank details) was signed on `date` (YYYY-MM-DD). */
export async function rememberAchFormSigned(accountId: string, ach: AchInfo, date: string): Promise<void> {
  const all = await readAll();
  all[formKey(accountId, ach)] = date;
  await AsyncStorage.setItem(STORAGE_KEYS.ACH_FORM_SIGNED_DATES, JSON.stringify(all));
}

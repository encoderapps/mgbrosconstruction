import { AchAccountType, DueDateTerm } from '../types/paymentSettings';

/** The account types to choose from on the ACH form, in display order. */
export const ACH_ACCOUNT_TYPES: AchAccountType[] = ['Checking', 'Savings'];

export function isAchAccountType(value: string): value is AchAccountType {
  return (ACH_ACCOUNT_TYPES as string[]).includes(value);
}

/**
 * The choice to start the form from for saved details: details saved before
 * the choices were renamed say "Checking Account" or "Savings Account".
 * Anything else (e.g. "Bank Account") isn't a choice: ''.
 */
export function toAchAccountType(value: string | null | undefined): AchAccountType | '' {
  const type = value?.trim().replace(/\s+Account$/i, '') ?? '';
  return ACH_ACCOUNT_TYPES.find((choice) => choice.toLowerCase() === type.toLowerCase()) ?? '';
}

/** Days after the invoice date that payment is due, for each term. */
export const DUE_DATE_TERM_DAYS: Record<DueDateTerm, number> = {
  'Net 15': 15,
  'Net 30': 30,
  'Net 45': 45,
  'Net 60': 60,
};

export const DUE_DATE_TERMS = Object.keys(DUE_DATE_TERM_DAYS) as DueDateTerm[];

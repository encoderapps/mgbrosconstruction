import { SubcontractorCompanyData, SubcontractorIdentityData } from '../navigation/types';
import { US_STATES } from '../constants/usStates';

/** US ZIP code: exactly 5 digits. */
export const ZIP_CODE_REGEX = /^\d{5}$/;

export function isValidZipCode(zipCode: string): boolean {
  return ZIP_CODE_REGEX.test(zipCode.trim());
}

/** Joins address parts with ", ", trimming each and skipping missing or blank ones. */
export function joinAddressParts(parts: readonly (string | null | undefined)[]): string {
  return parts
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
}

/**
 * Joins the separate company address fields into the single `companyAddress`
 * string the registration API expects, e.g. "185 N Addison Rd, Wood Dale, IL, 60007".
 */
export function formatCompanyAddress(company: SubcontractorCompanyData): string {
  return joinAddressParts([
    company.companyStreetAddress,
    company.companyCity,
    company.companyState,
    company.companyZipCode,
  ]);
}

/**
 * Joins the separate home address fields into the single `homeAddress`
 * string the registration API expects, e.g. "7428 Juniper Ridge Rd, Phoenix, AZ, 85001".
 */
export function formatHomeAddress(identity: SubcontractorIdentityData): string {
  return joinAddressParts([identity.homeStreetAddress, identity.homeCity, identity.homeState, identity.homeZipCode]);
}

export interface AddressParts {
  street: string;
  city: string;
  state: string;
  zipCode: string;
}

/** A US state's two-letter code from its code or full name (any case), or null when it isn't one. */
function toUsStateCode(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  const state = US_STATES.find(
    (item) => item.code.toLowerCase() === normalized || item.name.toLowerCase() === normalized,
  );
  return state?.code ?? null;
}

/** A US state's full name (e.g. "Colorado") from its code or name, or the value as written when it isn't one. */
export function toUsStateName(value: string): string {
  const code = toUsStateCode(value);
  return (code && US_STATES.find((item) => item.code === code)?.name) || value.trim();
}

/**
 * Splits a one-line address back into its parts, the reverse of
 * `joinAddressParts([street, city, state, zipCode])`, e.g.
 * "185 N Addison Rd, Wood Dale, IL, 60007" or "185 N Addison Rd, Wood Dale, IL 60007".
 * A US state given by name becomes its code; anything else is kept as written.
 */
export function splitAddress(address: string | null | undefined): AddressParts {
  const parts = (address ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  let zipCode = '';
  const last = parts[parts.length - 1];
  if (last && ZIP_CODE_REGEX.test(last)) {
    zipCode = last;
    parts.pop();
  } else if (last) {
    // "IL 60007" — the state and zip code in one part.
    const match = /^(.+?)\s+(\d{5})$/.exec(last);
    if (match) {
      zipCode = match[2];
      parts[parts.length - 1] = match[1];
    }
  }

  let state = '';
  if (parts.length >= 2) {
    const candidate = parts[parts.length - 1];
    const stateCode = toUsStateCode(candidate);
    // With only two parts the second is the city unless it's clearly a state.
    if (parts.length >= 3 || stateCode !== null) {
      state = stateCode ?? candidate;
      parts.pop();
    }
  }

  const city = parts.length >= 2 ? (parts.pop() ?? '') : '';
  return { street: parts.join(', '), city, state, zipCode };
}

const US_COUNTRY_NAMES = ['united states', 'united states of america', 'usa', 'us', 'u.s.', 'u.s.a.'];

/**
 * Splits the profile API's one-line company address, which ends with the
 * country and may leave out the state, e.g.
 * "850 Lincoln Street, Denver, 80203, United States".
 */
export function splitCompanyAddress(address: string | null | undefined): AddressParts & { country: string } {
  const parts = (address ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  let country = '';
  const last = parts[parts.length - 1];
  const beforeLast = parts[parts.length - 2];
  // The country: a known name for the US, or any word part right after a zip code.
  if (
    last &&
    parts.length >= 2 &&
    (US_COUNTRY_NAMES.includes(last.toLowerCase()) ||
      (!/\d/.test(last) && toUsStateCode(last) === null && !!beforeLast && /\d{5}$/.test(beforeLast)))
  ) {
    country = last;
    parts.pop();
  }
  return { ...splitAddress(parts.join(', ')), country };
}

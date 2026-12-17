/*
 * Size limits for the PDFs uploaded while registering (W9, General Liability
 * COI, Workers' Comp COI). They're all sent to Salesforce in one request,
 * base64-encoded (a third bigger), and the Apex endpoint has to hold that
 * request in its heap (6 MB, or 10 MB on newer releases) several times over
 * while it saves the files, so they're kept small enough to always fit.
 */

const ONE_MB = 1024 * 1024;

/** The largest single uploaded PDF. */
export const MAX_REGISTRATION_FILE_BYTES = ONE_MB;
/** The largest the uploaded PDFs may be together. */
export const MAX_REGISTRATION_TOTAL_BYTES = 3 * ONE_MB;

/** Shown under each registration upload button. */
export const REGISTRATION_FILE_HINT = 'PDF only, up to 1 MB each (3 MB for all documents together).';

/** The size in bytes of the file a base64 string encodes. */
export function base64ByteSize(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/** e.g. 2516582 → "2.4 MB"; under 0.1 MB → "0.1 MB". */
export function formatMegabytes(bytes: number): string {
  return `${Math.max(0.1, Math.round((bytes / ONE_MB) * 10) / 10)} MB`;
}

/**
 * Why a picked PDF can't be used, or null when it fits: over the per-file
 * limit, or over the total with the PDFs already uploaded (`otherFilesBytes`).
 */
export function registrationFileSizeError(fileBytes: number, otherFilesBytes = 0): string | null {
  if (fileBytes > MAX_REGISTRATION_FILE_BYTES) {
    return (
      `This file is ${formatMegabytes(fileBytes)}. Please upload a PDF under ` +
      `${formatMegabytes(MAX_REGISTRATION_FILE_BYTES)}.`
    );
  }
  if (fileBytes + otherFilesBytes > MAX_REGISTRATION_TOTAL_BYTES) {
    return (
      `This file is ${formatMegabytes(fileBytes)}, and your documents would come to ` +
      `${formatMegabytes(fileBytes + otherFilesBytes)} together. All your documents must be under ` +
      `${formatMegabytes(MAX_REGISTRATION_TOTAL_BYTES)} in total, so please upload a smaller PDF.`
    );
  }
  return null;
}

/** The total size of already uploaded registration files (base64). */
export function registrationFilesBytes(files: readonly ({ base64: string } | null | undefined)[]): number {
  return files.reduce((sum, file) => sum + (file ? base64ByteSize(file.base64) : 0), 0);
}

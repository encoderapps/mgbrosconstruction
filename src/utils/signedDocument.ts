/** "Job-PO#0001142" → "Job-PO_0001142": letters, digits and dashes, other runs as one underscore. */
function toFileNamePart(text: string): string {
  return text
    .trim()
    .replace(/[^A-Za-z0-9-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** "Job-PO#0001142" → "Signed_PO_Job-PO_0001142.pdf". */
export function signedPurchaseOrderFileName(purchaseOrderName: string): string {
  return `Signed_PO_${toFileNamePart(purchaseOrderName) || 'Purchase_Order'}.pdf`;
}

/** "Job-CO#0000556", "Bennett Mechanical Solutions" → "Signed_CO_Job-CO_0000556_Bennett_Mechanical_Solutions.pdf". */
export function signedChangeOrderFileName(changeOrderName: string, companyName: string): string {
  const parts = [toFileNamePart(changeOrderName), toFileNamePart(companyName)].filter(Boolean);
  return `Signed_CO_${parts.join('_') || 'Change_Order'}.pdf`;
}

/**
 * The newest of a PO's signed change order files that is this change order's,
 * as a base64 PDF; null when there's none. The API doesn't say which change
 * order a file is for, so it's matched by the name it was signed under (see
 * signedChangeOrderFileName): "J-CO#0000029" → "Signed_CO_J-CO_0000029_….pdf",
 * but not "Signed_CO_J-CO_00000291_….pdf".
 */
export function findSignedChangeOrderPdf(
  files: readonly { fileName: string; signedDate: string | null; pdfBase64: string }[],
  changeOrderName: string,
): string | null {
  const namePart = toFileNamePart(changeOrderName);
  if (!namePart) {
    return null;
  }
  const prefix = `signed_co_${namePart}`.toLowerCase();
  const matches = files.filter((file) => {
    const name = file.fileName.toLowerCase();
    return name.startsWith(`${prefix}_`) || name.startsWith(`${prefix}.`);
  });
  // Newest first (YYYY-MM-DD sorts as text); a file without a date sorts last.
  matches.sort((a, b) => (b.signedDate ?? '').localeCompare(a.signedDate ?? ''));
  return matches[0]?.pdfBase64 ?? null;
}

import { findSignedChangeOrderPdf, signedChangeOrderFileName } from '../src/utils/signedDocument';

const file = (fileName: string, signedDate: string | null, pdfBase64: string) => ({ fileName, signedDate, pdfBase64 });

describe('findSignedChangeOrderPdf', () => {
  it("finds the change order's file by the name it was signed under", () => {
    const files = [
      file('Signed_CO_J-CO_0000028_Anderson_Builders_LLC.pdf', '2026-11-29', 'OTHER'),
      // As in the sandbox response for PO a6bQL000001ocKrYAI.
      file('Signed_CO_J-CO_0000029_Anderson_Builders_LLC.pdf', '2026-11-30', 'MINE'),
    ];

    expect(findSignedChangeOrderPdf(files, 'J-CO#0000029')).toBe('MINE');
    // The name the app signs it under is the one matched.
    expect(signedChangeOrderFileName('J-CO#0000029', 'Anderson Builders LLC')).toBe(files[1].fileName);
  });

  it("doesn't match a change order whose number only starts the same", () => {
    const files = [file('Signed_CO_J-CO_00000291_Anderson_Builders_LLC.pdf', '2026-11-30', 'OTHER')];
    expect(findSignedChangeOrderPdf(files, 'J-CO#0000029')).toBeNull();
  });

  it('takes the newest when it was signed more than once, and null when there is none', () => {
    const files = [
      file('Signed_CO_J-CO_0000029_Co.pdf', '2026-11-01', 'OLD'),
      file('signed_co_j-co_0000029_co.pdf', '2026-11-30', 'NEW'),
      file('Signed_CO_J-CO_0000029.pdf', null, 'UNDATED'),
    ];

    expect(findSignedChangeOrderPdf(files, 'J-CO#0000029')).toBe('NEW');
    expect(findSignedChangeOrderPdf([], 'J-CO#0000029')).toBeNull();
    expect(findSignedChangeOrderPdf(files, ' ')).toBeNull();
  });
});

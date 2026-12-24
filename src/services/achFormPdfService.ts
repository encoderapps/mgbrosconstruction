import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { GENERAL_CONTRACTOR } from '../constants/purchaseOrderDocument';
import { SubcontractorCompanyProfile } from '../types/company';
import { AchInfo } from '../types/paymentSettings';
import { formatLongDate } from '../utils/formatDate';
import { UserSignature } from '../types/signature';
import { wrapText } from './purchaseOrderPdfService';

// US Letter, in points.
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 72;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TEXT_SIZE = 10;
const TITLE_SIZE = 16;
/** Space between one field and the next. */
const FIELD_GAP = 14;
const TEXT_COLOR = rgb(0, 0, 0);
const VALUE_COLOR = rgb(0.05, 0.1, 0.35);
const RULE_COLOR = rgb(0.25, 0.25, 0.25);
/** Room above the signature line for the signature. */
const SIGNATURE_HEIGHT = 46;
const CHECKBOX_SIZE = 8;

/** The company named in the authorization, in bold, as on MG Bros' ACH form. */
const PAYER_NAME = 'MG Bros Construction Inc.';

/** A run of text in one font, for paragraphs that mix regular and bold. */
interface TextRun {
  text: string;
  bold?: boolean;
}

/** Draws top-down: `top` is the distance from the top of the page. */
class AchPageWriter {
  top = MARGIN;

  constructor(
    private readonly page: PDFPage,
    private readonly regular: PDFFont,
    private readonly bold: PDFFont,
  ) {}

  /** The baseline's y for text of `size` on the current line. */
  private baseline(size = TEXT_SIZE): number {
    return PAGE_HEIGHT - this.top - size;
  }

  text(text: string, x: number, options: { font?: PDFFont; size?: number; color?: typeof TEXT_COLOR } = {}): number {
    const size = options.size ?? TEXT_SIZE;
    const font = options.font ?? this.regular;
    this.page.drawText(text, { x, y: this.baseline(size), size, font, color: options.color ?? TEXT_COLOR });
    return font.widthOfTextAtSize(text, size);
  }

  title(text: string): void {
    const width = this.bold.widthOfTextAtSize(text, TITLE_SIZE);
    this.text(text, (PAGE_WIDTH - width) / 2, { font: this.bold, size: TITLE_SIZE });
    this.top += TITLE_SIZE + 22;
  }

  /** A full-width line between the form's sections. */
  rule(): void {
    this.top += 2;
    const y = PAGE_HEIGHT - this.top;
    this.page.drawLine({
      start: { x: MARGIN, y },
      end: { x: MARGIN + CONTENT_WIDTH, y },
      thickness: 0.6,
      color: RULE_COLOR,
    });
    this.top += 18;
  }

  heading(text: string): void {
    this.text(text, MARGIN);
    this.top += TEXT_SIZE + FIELD_GAP;
  }

  /**
   * "Label: value", the value written on a line running to `lineWidth`
   * (as on the paper form); a long value wraps onto further lines.
   */
  field(label: string, value: string, lineWidth = 230): void {
    const labelWidth = this.text(`${label}:`, MARGIN);
    const x = MARGIN + labelWidth + 4;
    const lines = value ? wrapText(this.regular, value, TEXT_SIZE, CONTENT_WIDTH - (x - MARGIN)) : [''];
    lines.forEach((line, index) => {
      if (index > 0) {
        this.top += TEXT_SIZE + 6;
      }
      if (line) {
        this.text(line, x + 2, { color: VALUE_COLOR });
      }
      const y = this.baseline() - 2;
      const width = Math.max(lineWidth, this.regular.widthOfTextAtSize(line, TEXT_SIZE) + 8);
      this.page.drawLine({ start: { x, y }, end: { x: x + width, y }, thickness: 0.5, color: RULE_COLOR });
    });
    this.top += TEXT_SIZE + FIELD_GAP;
  }

  /** "Account Type: [ ] Checking [ ] Savings", ticking the one chosen. */
  checkboxes(label: string, options: string[], chosen: string): void {
    this.text(`${label}:`, MARGIN);
    let x = MARGIN + 85;
    for (const option of options) {
      const boxY = this.baseline() - 0.5;
      this.page.drawRectangle({
        x,
        y: boxY,
        width: CHECKBOX_SIZE,
        height: CHECKBOX_SIZE,
        borderColor: TEXT_COLOR,
        borderWidth: 0.6,
      });
      if (option.toLowerCase() === chosen.trim().toLowerCase()) {
        // An X in the box.
        const inset = 1.5;
        const corners = { x0: x + inset, y0: boxY + inset, x1: x + CHECKBOX_SIZE - inset, y1: boxY + CHECKBOX_SIZE - inset };
        this.page.drawLine({ start: { x: corners.x0, y: corners.y0 }, end: { x: corners.x1, y: corners.y1 }, thickness: 1, color: VALUE_COLOR });
        this.page.drawLine({ start: { x: corners.x0, y: corners.y1 }, end: { x: corners.x1, y: corners.y0 }, thickness: 1, color: VALUE_COLOR });
      }
      x += CHECKBOX_SIZE + 4;
      x += this.text(option, x) + 28;
    }
    this.top += TEXT_SIZE + FIELD_GAP;
  }

  /** A paragraph of regular and bold runs, wrapped to the page width. */
  paragraph(runs: TextRun[]): void {
    const words = runs.flatMap(({ text, bold }) =>
      text
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => ({ word, font: bold ? this.bold : this.regular })),
    );
    const space = this.regular.widthOfTextAtSize(' ', TEXT_SIZE);
    let x = MARGIN;
    words.forEach(({ word, font }) => {
      const width = font.widthOfTextAtSize(word, TEXT_SIZE);
      if (x > MARGIN && x + width > MARGIN + CONTENT_WIDTH) {
        this.top += TEXT_SIZE + 3;
        x = MARGIN;
      }
      this.text(word, x, { font });
      x += width + space;
    });
    this.top += TEXT_SIZE + FIELD_GAP;
  }

  /** "Authorized Signature:" with the signature image sitting on its line (left blank without one). */
  signature(label: string, image: PDFImage | undefined, lineWidth = 230): void {
    this.top += SIGNATURE_HEIGHT - TEXT_SIZE;
    const labelWidth = this.text(`${label}:`, MARGIN);
    const x = MARGIN + labelWidth + 4;
    const y = this.baseline() - 2;
    if (image) {
      // Fit the signature in the space above the line, keeping its shape.
      const scale = Math.min(SIGNATURE_HEIGHT / image.height, lineWidth / image.width);
      this.page.drawImage(image, { x: x + 4, y: y + 1, width: image.width * scale, height: image.height * scale });
    }
    this.page.drawLine({ start: { x, y }, end: { x: x + lineWidth, y }, thickness: 0.5, color: RULE_COLOR });
    this.top += TEXT_SIZE + FIELD_GAP;
  }
}

/**
 * The registration signature as a PDF image: a PNG or a JPG, with or without a
 * "data:image/…;base64," prefix. undefined (the line is left blank) when there's
 * none or it can't be read, so a bad image never stops the form being made.
 */
async function embedSignature(doc: PDFDocument, imageBase64: string | null | undefined): Promise<PDFImage | undefined> {
  const data = imageBase64?.replace(/^\s*data:[^,]*,/i, '').replace(/\s/g, '');
  if (!data) {
    return undefined;
  }
  try {
    return data.startsWith('/9j/') ? await doc.embedJpg(data) : await doc.embedPng(data);
  } catch (error) {
    console.error('Unable to draw the signature on the ACH form:', error);
    return undefined;
  }
}

/** Who signed the ACH form, and when. */
export interface AchFormSigner {
  /** The registration (MSA) signature: its full name and image. */
  signature: Pick<UserSignature, 'name' | 'imageBase64'>;
  /** The date it was signed, YYYY-MM-DD. */
  date: string;
}

export interface AchFormContent {
  company: SubcontractorCompanyProfile;
  ach: AchInfo;
  /** The Tax ID (EIN) given at registration (the W9's), e.g. "12-3456789"; left blank when not known. */
  taxId?: string | null;
  /**
   * Set once the form is signed. Until then the Authorized Signature, Printed
   * Name and Date are left blank, for the subcontractor to read before signing.
   */
  signedBy?: AchFormSigner | null;
}

/**
 * MG Bros' Subcontractor ACH Form as a one-page PDF (base64), filled in:
 * the business name and Tax ID from registration and the bank details just
 * saved. Once signed, the authorization carries the MSA signature, the full
 * name from the MSA as the printed name, and the date it was signed; before
 * that those lines are blank.
 */
export async function generateAchFormPdf({ company, ach, taxId, signedBy }: AchFormContent): Promise<string> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Subcontractor ACH Form - ${company.name}`);
  doc.setAuthor(GENERAL_CONTRACTOR.name);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const writer = new AchPageWriter(
    page,
    await doc.embedFont(StandardFonts.Helvetica),
    await doc.embedFont(StandardFonts.HelveticaBold),
  );

  writer.title('Subcontractor ACH Form');
  writer.paragraph([
    {
      text:
        `Please complete this form so ${PAYER_NAME} can process payments to your designated bank account. ` +
        'All information will be kept confidential and used solely for payment purposes.',
    },
  ]);
  writer.top -= FIELD_GAP - 4;
  writer.rule();

  writer.heading('Subcontractor Information');
  writer.field('Business Name', company.name);
  writer.field('Tax ID (EIN)', taxId?.trim() ?? '', 200);
  writer.top -= FIELD_GAP - 4;
  writer.rule();

  writer.heading('Banking Information');
  writer.field('Name on Bank Account', ach.accountHolderName || company.name, 200);
  writer.field('Bank Name', ach.bankName, 250);
  writer.checkboxes('Account Type', ['Checking', 'Savings'], ach.accountType);
  writer.field('Routing Number', ach.routingNumber, 220);
  writer.field('Account Number', ach.accountNumber, 220);
  writer.top -= FIELD_GAP - 4;
  writer.rule();

  writer.heading('Authorization');
  writer.paragraph([
    { text: 'I certify that the banking information provided above is accurate and authorize' },
    { text: PAYER_NAME, bold: true },
    {
      text:
        'to deposit payments owed to me or my business into the account listed on this form. I understand that ' +
        'I am responsible for notifying',
    },
    { text: PAYER_NAME, bold: true },
    { text: 'in writing of any future changes to my banking information.' },
  ]);
  writer.paragraph([{ text: 'I acknowledge that providing incorrect banking information may delay payment.' }]);

  const signatureImage = signedBy ? await embedSignature(doc, signedBy.signature.imageBase64) : undefined;
  writer.signature('Authorized Signature', signatureImage);
  writer.field('Printed Name', signedBy?.signature.name.trim() ?? '', 250);
  writer.field('Date', signedBy ? formatLongDate(signedBy.date) : '', 130);

  return doc.saveAsBase64();
}

/** "ACH Form - High Tech Air Inc.pdf". */
export function achFormFileName(companyName: string): string {
  return `ACH Form - ${companyName || 'Company'}.pdf`;
}

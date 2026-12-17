import {
  PDFArray,
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFObject,
  PDFPage,
  PDFRawStream,
  RGB,
  StandardFonts,
  decodePDFRawStream,
  rgb,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import RNFS from 'react-native-fs';
import { MG_BROS_LOGO_PNG_BASE64 } from '../assets/pdf/mgBrosLogoPng';
import { MG_BROS_SIGNATURE_PNG_BASE64 } from '../assets/pdf/mgBrosSignaturePng';
import { EMPTY_VALUE } from '../constants/display';
import {
  CO_ACKNOWLEDGMENT,
  GENERAL_CONTRACTOR,
  PO_SCOPE_HEADING,
  PO_SPECIAL_INSTRUCTIONS,
  PO_STANDARD_TERMS,
} from '../constants/purchaseOrderDocument';
import { ChangeOrderDetail } from '../types/changeOrder';
import { PurchaseOrderDetail, PurchaseOrderSignature } from '../types/purchaseOrder';
import { formatCurrency } from '../utils/formatCurrency';
import { todayDateString } from '../utils/dateValidation';
import { formatUsDate } from '../utils/formatDate';
import { formatPercentage } from '../utils/paymentTerms';
import { groupLineItemsByCategory } from '../utils/purchaseOrderLineItems';
import { readSignatureFontBase64 } from '../utils/signatureFontFile';

/*
 * Builds the selected purchase order as a real PDF, laid out like MG Bros'
 * printed PO, for the signing screen's PDF viewer. Positions are measured from
 * the top of the page (`top`) and flipped to pdf-lib's bottom-up y when drawn.
 */

/** The subcontractor the PO is issued to. */
export interface PurchaseOrderVendor {
  name: string;
  address: string;
  /** The subcontractor's email, shown on a change order's signature certificate. */
  email?: string;
}


// US Letter, in points.
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const FONT_SIZE = 9;
const SMALL_FONT_SIZE = 8;
const LINE_HEIGHT_RATIO = 1.3;
const CELL_PADDING = 4;

const LOGO_WIDTH = 220;
const COLUMN_GAP = 12;
const TABLE_ITEM_WIDTH = 110;
const TABLE_AMOUNT_WIDTH = 90;
const TABLE_DESCRIPTION_WIDTH = CONTENT_WIDTH - TABLE_ITEM_WIDTH - TABLE_AMOUNT_WIDTH;
const TERM_PERCENT_WIDTH = 44;
const CONTRACT_AMOUNT_WIDTH = 140;

const SIGNATURE_LINE_WIDTH = 280;
const SIGNATURE_MAX_FONT_SIZE = 24;
const DATE_LINE_WIDTH = 100;
/** Enough room to keep "accepted by" and both signature blocks on one page. */
const ACCEPTANCE_HEIGHT = 150;

const OUTPUT_FILE_PREFIX = 'MG-Bros-Purchase-Order';

function hexColor(hex: string): RGB {
  const channel = (start: number): number => parseInt(hex.slice(start, start + 2), 16) / 255;
  return rgb(channel(1), channel(3), channel(5));
}

// Print palette, matching MG Bros' purchase order template.
const COLORS = {
  ink: hexColor('#1F1F1F'),
  brand: hexColor('#84726C'),
  muted: hexColor('#757575'),
  rule: hexColor('#9E9E9E'),
  tableHeader: hexColor('#7FA5A7'),
  sectionHeader: hexColor('#D9E7E8'),
  noticeBackground: hexColor('#FCE9E4'),
  noticeText: hexColor('#C62828'),
  amountBackground: hexColor('#EEEEEE'),
  link: hexColor('#1A57C6'),
  white: rgb(1, 1, 1),
  signatureInk: rgb(0.05, 0.1, 0.35), // like a pen signature
};

const lineHeight = (size: number): number => size * LINE_HEIGHT_RATIO;

type TextOptions = {
  font?: PDFFont;
  size?: number;
  color?: RGB;
  align?: 'left' | 'center' | 'right';
  /** The box `align` is relative to (from `x`). */
  width?: number;
};

const characterSets = new WeakMap<PDFFont, Set<number>>();

/**
 * Replaces characters the font can't encode (the standard PDF fonts only cover
 * WinAnsi) so free text from Salesforce can't make pdf-lib throw.
 */
function toEncodable(font: PDFFont, text: string): string {
  let characterSet = characterSets.get(font);
  if (!characterSet) {
    characterSet = new Set(font.getCharacterSet());
    characterSets.set(font, characterSet);
  }
  const supported = characterSet;
  return (
    Array.from(text.replace(/[\t\r]/g, ' '))
      // Line breaks are kept for wrapText to split on.
      .map((character) => (character === '\n' || supported.has(character.codePointAt(0) ?? 0) ? character : '?'))
      .join('')
  );
}

/** Splits text into lines no wider than `maxWidth`, honouring line breaks and breaking over-long words. */
export function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const fits = (value: string): boolean => font.widthOfTextAtSize(value, size) <= maxWidth;
  const lines: string[] = [];

  toEncodable(font, text)
    .split('\n')
    .forEach((paragraph) => {
      let line = '';
      paragraph
        .split(' ')
        .filter(Boolean)
        .forEach((word) => {
          const candidate = line ? `${line} ${word}` : word;
          if (fits(candidate)) {
            line = candidate;
            return;
          }
          if (line) {
            lines.push(line);
          }
          // A word wider than the whole line is broken by character.
          line = '';
          for (const character of Array.from(word)) {
            if (line && !fits(line + character)) {
              lines.push(line);
              line = '';
            }
            line += character;
          }
        });
      lines.push(line);
    });

  return lines;
}

/** Largest size, up to `maxSize`, at which `text` fits in `maxWidth`. */
function fitFontSize(font: PDFFont, text: string, maxSize: number, maxWidth: number): number {
  const width = font.widthOfTextAtSize(text, maxSize);
  return width <= maxWidth ? maxSize : Math.max(8, (maxSize * maxWidth) / width);
}

interface PurchaseOrderFonts {
  regular: PDFFont;
  bold: PDFFont;
  boldItalic: PDFFont;
}

/** Draws top-down on the current page and starts a new page when content doesn't fit. */
class PageWriter {
  private page: PDFPage;
  /** Distance from the top of the page to the next free space. */
  top = MARGIN;

  constructor(private readonly doc: PDFDocument, readonly fonts: PurchaseOrderFonts) {
    this.page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  }

  get currentPage(): PDFPage {
    return this.page;
  }

  /** Starts a new page if `height` doesn't fit on this one; returns whether it did. */
  ensureSpace(height: number): boolean {
    if (this.top + height <= PAGE_HEIGHT - MARGIN) {
      return false;
    }
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.top = MARGIN;
    return true;
  }

  /** One line of text whose top is at `top`. */
  text(value: string, x: number, top: number, options: TextOptions = {}): void {
    const { font = this.fonts.regular, size = FONT_SIZE, color = COLORS.ink, align = 'left', width = 0 } = options;
    const text = toEncodable(font, value);
    const textWidth = font.widthOfTextAtSize(text, size);
    const left = align === 'right' ? x + width - textWidth : align === 'center' ? x + (width - textWidth) / 2 : x;
    // The baseline sits about 0.8 em below the top of the line.
    this.page.drawText(text, { x: left, y: PAGE_HEIGHT - top - size * 0.8, size, font, color });
  }

  /** Several lines, one under the other, starting at `top`; returns their height. */
  lines(lines: string[], x: number, top: number, options: TextOptions = {}): number {
    const size = options.size ?? FONT_SIZE;
    lines.forEach((line, index) => this.text(line, x, top + index * lineHeight(size), options));
    return lines.length * lineHeight(size);
  }

  rect(x: number, top: number, width: number, height: number, fill?: RGB, border?: RGB): void {
    this.page.drawRectangle({
      x,
      y: PAGE_HEIGHT - top - height,
      width,
      height,
      color: fill,
      borderColor: border,
      borderWidth: border ? 0.5 : 0,
    });
  }

  rule(x: number, width: number, top: number, color = COLORS.rule, thickness = 0.5): void {
    const y = PAGE_HEIGHT - top;
    this.page.drawLine({ start: { x, y }, end: { x: x + width, y }, thickness, color });
  }
}

/** The logo, the document's title and its "Label : [value]" boxes (e.g. date and PO number). */
async function drawHeader(
  writer: PageWriter,
  doc: PDFDocument,
  title: string,
  boxes: readonly (readonly [label: string, value: string])[],
): Promise<void> {
  const logo = await doc.embedPng(MG_BROS_LOGO_PNG_BASE64);
  const logoHeight = (logo.height / logo.width) * LOGO_WIDTH;
  writer.currentPage.drawImage(logo, {
    x: (PAGE_WIDTH - LOGO_WIDTH) / 2,
    y: PAGE_HEIGHT - writer.top - logoHeight,
    width: LOGO_WIDTH,
    height: logoHeight,
  });
  writer.top += logoHeight + 4;
  writer.text(title, MARGIN, writer.top, {
    size: 16,
    color: COLORS.brand,
    align: 'center',
    width: CONTENT_WIDTH,
  });
  writer.top += 24;

  // e.g. "Date : [08/21/2026]" over "Job-PO # : [Job-PO#0001115]", right-aligned.
  boxes.forEach(([label, value], index) => {
    if (index > 0) {
      writer.top += 16;
    }
    drawLabelledBox(writer, label, value);
  });
  writer.top += 26;
}

/** A right-aligned "Label : [value]" box, as in the printed PO's top-right corner. */
function drawLabelledBox(writer: PageWriter, label: string, value: string): void {
  const boxWidth = 110;
  const boxLeft = PAGE_WIDTH - MARGIN - boxWidth;
  writer.text(label, MARGIN, writer.top + 2, {
    font: writer.fonts.bold,
    align: 'right',
    width: boxLeft - MARGIN - 6,
  });
  writer.rect(boxLeft, writer.top, boxWidth, 14, undefined, COLORS.rule);
  writer.text(value, boxLeft, writer.top + 2, { align: 'center', width: boxWidth });
}

interface PartyTitles {
  vendor: string;
  generalContractor: string;
}

const PO_PARTY_TITLES: PartyTitles = { vendor: 'Vendor:', generalContractor: 'General Contractor:' };

function drawParties(
  writer: PageWriter,
  jobAddress: string,
  vendor: PurchaseOrderVendor,
  titles: PartyTitles = PO_PARTY_TITLES,
  vendorContactName?: string,
): void {
  const columnWidth = (CONTENT_WIDTH - COLUMN_GAP * 2) / 3;
  const { regular, bold } = writer.fonts;
  const wrap = (lines: string[]): string[] =>
    lines.flatMap((line) => wrapText(regular, line, FONT_SIZE, columnWidth));

  const columns: { title: string; lines: string[]; link?: string }[] = [
    { title: 'Job Address:', lines: wrap([jobAddress || EMPTY_VALUE]) },
    {
      title: titles.vendor,
      lines: wrap([vendor.name || EMPTY_VALUE, vendorContactName ?? '', vendor.address].filter(Boolean)),
    },
    {
      title: titles.generalContractor,
      lines: wrap([GENERAL_CONTRACTOR.name, ...GENERAL_CONTRACTOR.addressLines, GENERAL_CONTRACTOR.phone]),
      link: GENERAL_CONTRACTOR.website,
    },
  ];

  let tallest = 0;
  columns.forEach((column, index) => {
    const x = MARGIN + index * (columnWidth + COLUMN_GAP);
    let top = writer.top;
    writer.text(column.title, x, top, { font: bold });
    top += lineHeight(FONT_SIZE);
    top += writer.lines(column.lines, x, top);
    if (column.link) {
      writer.text(column.link, x, top, { color: COLORS.link });
      top += lineHeight(FONT_SIZE);
    }
    tallest = Math.max(tallest, top - writer.top);
  });
  writer.top += tallest + 14;
}

function drawLineItemsHeader(writer: PageWriter): void {
  const height = 15;
  writer.rect(MARGIN, writer.top, CONTENT_WIDTH, height, COLORS.tableHeader);
  const headerText = { font: writer.fonts.bold, size: SMALL_FONT_SIZE, color: COLORS.white, align: 'center' as const };
  writer.text('ITEM', MARGIN, writer.top + 4, { ...headerText, width: TABLE_ITEM_WIDTH });
  writer.text('DESCRIPTION', MARGIN + TABLE_ITEM_WIDTH, writer.top + 4, {
    ...headerText,
    width: TABLE_DESCRIPTION_WIDTH,
  });
  writer.text('AMOUNT', MARGIN + TABLE_ITEM_WIDTH + TABLE_DESCRIPTION_WIDTH, writer.top + 4, {
    ...headerText,
    width: TABLE_AMOUNT_WIDTH,
  });
  writer.top += height;
}

function drawLineItems(writer: PageWriter, purchaseOrder: PurchaseOrderDetail): void {
  const { regular, bold } = writer.fonts;
  const descriptionX = MARGIN + TABLE_ITEM_WIDTH;
  const amountX = descriptionX + TABLE_DESCRIPTION_WIDTH;

  writer.ensureSpace(60);
  writer.rect(MARGIN, writer.top, CONTENT_WIDTH, 6, COLORS.tableHeader);
  writer.top += 9;
  writer.text(PO_SCOPE_HEADING, MARGIN, writer.top, { size: SMALL_FONT_SIZE, align: 'center', width: CONTENT_WIDTH });
  writer.top += 13;
  drawLineItemsHeader(writer);

  const drawRow = (item: string[], description: string[], amount: string, descriptionColor = COLORS.ink): void => {
    const height = Math.max(item.length, description.length, 1) * lineHeight(FONT_SIZE) + CELL_PADDING;
    if (writer.ensureSpace(height)) {
      // Repeat the column headings at the top of a new page.
      drawLineItemsHeader(writer);
    }
    const top = writer.top + CELL_PADDING / 2;
    writer.lines(item, MARGIN + CELL_PADDING, top);
    writer.lines(description, descriptionX + CELL_PADDING, top, { color: descriptionColor });
    writer.text(amount, amountX, top, { align: 'right', width: TABLE_AMOUNT_WIDTH - CELL_PADDING });
    writer.top += height;
    writer.rule(MARGIN, CONTENT_WIDTH, writer.top);
  };

  if (purchaseOrder.lineItems.length === 0) {
    drawRow([EMPTY_VALUE], ['No line items listed'], '', COLORS.muted);
  } else {
    const descriptionWidth = TABLE_DESCRIPTION_WIDTH - CELL_PADDING * 2;
    groupLineItemsByCategory(purchaseOrder.lineItems).forEach((group) => {
      group.items.forEach((item, index) => {
        // Like the printed PO, the category (ITEM) is shown once, beside its first line.
        const category =
          index === 0 ? wrapText(regular, group.category || 'Other', FONT_SIZE, TABLE_ITEM_WIDTH - CELL_PADDING * 2) : [];
        drawRow(
          category,
          wrapText(regular, item.description || EMPTY_VALUE, FONT_SIZE, descriptionWidth),
          formatCurrency(item.amount, true),
        );
      });
    });
  }

  writer.ensureSpace(18);
  writer.text('TOTAL', descriptionX, writer.top + 4, {
    font: bold,
    align: 'right',
    width: TABLE_DESCRIPTION_WIDTH - CELL_PADDING,
  });
  writer.text(formatCurrency(purchaseOrder.totalAmount, true), amountX, writer.top + 4, {
    font: bold,
    align: 'right',
    width: TABLE_AMOUNT_WIDTH - CELL_PADDING,
  });
  writer.top += 22;
}

function drawPaymentTerms(writer: PageWriter, purchaseOrder: PurchaseOrderDetail): void {
  const { regular, bold } = writer.fonts;
  const percentX = MARGIN + 12;
  const descriptionX = percentX + TERM_PERCENT_WIDTH;
  const amountX = MARGIN + CONTENT_WIDTH - TABLE_AMOUNT_WIDTH;
  const descriptionWidth = amountX - descriptionX - CELL_PADDING;

  writer.ensureSpace(40);
  writer.rect(MARGIN, writer.top, CONTENT_WIDTH, 14, COLORS.sectionHeader);
  writer.text('PAYMENT TERMS', MARGIN + CELL_PADDING, writer.top + 3, { font: bold, size: SMALL_FONT_SIZE });
  writer.top += 18;

  if (purchaseOrder.paymentTerms.length === 0) {
    writer.text('No payment terms listed', percentX, writer.top, { color: COLORS.muted });
    writer.top += lineHeight(FONT_SIZE);
  }
  purchaseOrder.paymentTerms.forEach((term) => {
    const description = wrapText(regular, term.description || EMPTY_VALUE, FONT_SIZE, descriptionWidth);
    const height = description.length * lineHeight(FONT_SIZE);
    writer.ensureSpace(height);
    writer.text(term.percentage === null ? EMPTY_VALUE : formatPercentage(term.percentage), percentX, writer.top);
    writer.lines(description, descriptionX, writer.top);
    writer.text(term.amount === null ? EMPTY_VALUE : formatCurrency(term.amount, true), amountX, writer.top, {
      align: 'right',
      width: TABLE_AMOUNT_WIDTH - CELL_PADDING,
    });
    writer.top += height + 2;
  });
  writer.top += 12;
}

function drawSpecialInstructions(writer: PageWriter, purchaseOrder: PurchaseOrderDetail): void {
  const { bold } = writer.fonts;
  const noticeWidth = CONTENT_WIDTH - CONTRACT_AMOUNT_WIDTH - COLUMN_GAP;
  const noticeLines = wrapText(bold, PO_SPECIAL_INSTRUCTIONS, SMALL_FONT_SIZE, noticeWidth - 12);
  const noticeHeight = noticeLines.length * lineHeight(SMALL_FONT_SIZE) + 10;

  writer.ensureSpace(noticeHeight + 24);
  writer.text('Other Comments or Special Instructions', MARGIN, writer.top, { font: bold, size: SMALL_FONT_SIZE });
  writer.top += 12;
  writer.rule(MARGIN, CONTENT_WIDTH, writer.top);
  writer.top += 6;

  writer.rect(MARGIN, writer.top, noticeWidth, noticeHeight, COLORS.noticeBackground, COLORS.noticeText);
  writer.lines(noticeLines, MARGIN, writer.top + 5, {
    font: bold,
    size: SMALL_FONT_SIZE,
    color: COLORS.noticeText,
    align: 'center',
    width: noticeWidth,
  });

  const amountX = MARGIN + noticeWidth + COLUMN_GAP;
  const amountTop = writer.top + noticeHeight / 2 - 14;
  writer.text('CONTRACT AMOUNT', amountX, amountTop, {
    font: bold,
    size: SMALL_FONT_SIZE,
    align: 'right',
    width: CONTRACT_AMOUNT_WIDTH,
  });
  writer.rect(amountX, amountTop + 13, CONTRACT_AMOUNT_WIDTH, 15, COLORS.amountBackground, COLORS.rule);
  writer.text(formatCurrency(purchaseOrder.totalAmount, true), amountX, amountTop + 16, {
    font: bold,
    align: 'right',
    width: CONTRACT_AMOUNT_WIDTH - CELL_PADDING,
  });
  writer.top += noticeHeight + 14;
}

function drawStandardTerms(writer: PageWriter): void {
  PO_STANDARD_TERMS.forEach((term) => {
    wrapText(writer.fonts.regular, term, SMALL_FONT_SIZE, CONTENT_WIDTH).forEach((line) => {
      writer.ensureSpace(lineHeight(SMALL_FONT_SIZE));
      writer.text(line, MARGIN, writer.top, { size: SMALL_FONT_SIZE });
      writer.top += lineHeight(SMALL_FONT_SIZE);
    });
  });
  writer.top += 14;
}

/**
 * A signature to draw: an image (the vendor's registration signature, or MG
 * Bros'), or the vendor's name written in a signature font. The date, when
 * given, fills the block's "Date" line.
 */
type DrawnSignature =
  | { kind: 'image'; image: PDFImage; date?: string }
  | { kind: 'text'; text: string; font: PDFFont; date: string };

/** Room above the signature line for the handwritten signature. */
const SIGNATURE_AREA_HEIGHT = 34;

function drawSignatureBlock(
  writer: PageWriter,
  label: string,
  signerName?: string,
  signature?: DrawnSignature,
): void {
  const lineX = MARGIN + 12;
  const dateLabelX = lineX + SIGNATURE_LINE_WIDTH + 30;
  const dateLineX = dateLabelX + 28;

  writer.top += SIGNATURE_AREA_HEIGHT; // room for the handwritten signature above the line
  if (signature?.kind === 'image') {
    // Scaled to sit in the signature area without overflowing the line.
    const { width, height } = signature.image.scaleToFit(SIGNATURE_LINE_WIDTH - 16, SIGNATURE_AREA_HEIGHT + 6);
    writer.currentPage.drawImage(signature.image, {
      x: lineX + 8,
      y: PAGE_HEIGHT - writer.top + 2,
      width,
      height,
    });
  } else if (signature) {
    const size = fitFontSize(signature.font, signature.text, SIGNATURE_MAX_FONT_SIZE, SIGNATURE_LINE_WIDTH - 16);
    writer.currentPage.drawText(signature.text, {
      x: lineX + 8,
      y: PAGE_HEIGHT - writer.top + 4,
      size,
      font: signature.font,
      color: COLORS.signatureInk,
    });
  }
  if (signature?.date) {
    writer.text(signature.date, dateLineX, writer.top - 13, { align: 'center', width: DATE_LINE_WIDTH });
  }
  writer.rule(lineX, SIGNATURE_LINE_WIDTH, writer.top, COLORS.ink);
  writer.text('Date', dateLabelX, writer.top - 9);
  writer.rule(dateLineX, DATE_LINE_WIDTH, writer.top, COLORS.ink);
  writer.top += 4;
  writer.text(label, lineX, writer.top);
  writer.top += lineHeight(FONT_SIZE);
  if (signerName) {
    writer.top += 4;
    writer.text(signerName, lineX, writer.top);
    writer.top += lineHeight(FONT_SIZE);
  }
}

function drawPageNumbers(doc: PDFDocument, font: PDFFont): void {
  const pages = doc.getPages();
  pages.forEach((page, index) => {
    const label = `Page ${index + 1} of ${pages.length}`;
    page.drawText(label, {
      x: (PAGE_WIDTH - font.widthOfTextAtSize(label, 7)) / 2,
      y: MARGIN / 2,
      size: 7,
      font,
      color: COLORS.muted,
    });
  });
}

/** Embeds the vendor's signature: its registration image, or its name in the signature font. */
async function embedSignature(doc: PDFDocument, signature?: PurchaseOrderSignature): Promise<DrawnSignature | undefined> {
  if (signature?.imageBase64) {
    const image = await doc.embedPng(signature.imageBase64);
    return { kind: 'image', image, date: formatUsDate(signature.date) };
  }
  if (signature?.name && signature.fontId) {
    doc.registerFontkit(fontkit);
    const font = await doc.embedFont(await readSignatureFontBase64(signature.fontId), { subset: true });
    return { kind: 'text', text: toEncodable(font, signature.name), font, date: formatUsDate(signature.date) };
  }
  return undefined;
}

/**
 * MG Bros' signature for the General Contractor line, already signed on every
 * document. Its date line shows the vendor's signing date (the same on both
 * lines), and stays blank until the vendor signs.
 */
async function embedGeneralContractorSignature(
  doc: PDFDocument,
  vendorSignature?: DrawnSignature,
): Promise<DrawnSignature> {
  return { kind: 'image', image: await doc.embedPng(MG_BROS_SIGNATURE_PNG_BASE64), date: vendorSignature?.date };
}

async function embedFonts(doc: PDFDocument): Promise<PurchaseOrderFonts> {
  return {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
  };
}

/** "This … is accepted by:", the vendor's and MG Bros' signature lines, and the closing thanks. */
function drawAcceptance(
  writer: PageWriter,
  documentName: string,
  generalContractorSignature: DrawnSignature,
  vendorSignature?: DrawnSignature,
  vendorLabel = 'Vendor:',
): void {
  writer.ensureSpace(ACCEPTANCE_HEIGHT);
  writer.text(`This ${documentName} is accepted by:`, MARGIN, writer.top);
  writer.top += lineHeight(FONT_SIZE);
  drawSignatureBlock(writer, vendorLabel, undefined, vendorSignature);
  drawSignatureBlock(writer, 'General Contractor:', GENERAL_CONTRACTOR.name, generalContractorSignature);
  writer.top += 18;
  writer.text('Thank You For Your Business!', MARGIN, writer.top, {
    font: writer.fonts.boldItalic,
    align: 'center',
    width: CONTENT_WIDTH,
  });
}

/**
 * The purchase order as a base64 PDF, laid out like MG Bros' printed PO.
 * With `signature`, the vendor's signature and signing date are filled in
 * (the signed copy the sign API takes).
 */
export async function buildPurchaseOrderPdfBase64(
  purchaseOrder: PurchaseOrderDetail,
  vendor: PurchaseOrderVendor,
  signature?: PurchaseOrderSignature,
): Promise<string> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Purchase Order ${purchaseOrder.name}`);
  doc.setAuthor(GENERAL_CONTRACTOR.name);
  const fonts = await embedFonts(doc);
  const vendorSignature = await embedSignature(doc, signature);

  const writer = new PageWriter(doc, fonts);
  // Signed: the day it was signed (as on the signature lines); else the PO's date.
  // An unknown date leaves its box empty, like an unfilled form.
  const headerDate = signature?.date || purchaseOrder.poDate;
  await drawHeader(writer, doc, 'PURCHASE ORDER', [
    ['Date :', headerDate ? formatUsDate(headerDate) : ''],
    ['Job-PO # :', purchaseOrder.name || EMPTY_VALUE],
  ]);
  drawParties(writer, purchaseOrder.projectAddress, vendor);
  drawLineItems(writer, purchaseOrder);
  drawPaymentTerms(writer, purchaseOrder);
  drawSpecialInstructions(writer, purchaseOrder);
  drawStandardTerms(writer);
  drawAcceptance(writer, 'Purchase Order', await embedGeneralContractorSignature(doc, vendorSignature), vendorSignature);
  drawPageNumbers(doc, fonts.regular);
  return doc.saveAsBase64();
}

/** The purchase order a change order belongs to, as its PDF shows it. */
export interface ChangeOrderPdfContext {
  /** e.g. "Job-PO#0001115". */
  purchaseOrderName: string;
  projectAddress: string;
  /** The PO's own amount (ORG CONTRACT AMT); null or absent when unknown. */
  originalContractAmount?: number | null;
  /** The PO's signed change orders before this one, oldest first, listed under the original contract amount. */
  previousChangeOrders?: readonly { name: string; amount: number }[];
  /** The subcontractor's contact (the person who signs), printed under the company name. */
  vendorContactName?: string;
}

/*
 * Change order layout, after MG Bros' printed change order: a type column
 * (EXTRA / CREDIT) · description · price · line total, in a ruled grid.
 */
const CO_TYPE_WIDTH = 64;
const CO_PRICE_WIDTH = 96;
const CO_TOTAL_WIDTH = 84;
const CO_DESCRIPTION_WIDTH = CONTENT_WIDTH - CO_TYPE_WIDTH - CO_PRICE_WIDTH - CO_TOTAL_WIDTH;
const CO_DESCRIPTION_X = MARGIN + CO_TYPE_WIDTH;
const CO_PRICE_X = CO_DESCRIPTION_X + CO_DESCRIPTION_WIDTH;
const CO_TOTAL_X = CO_PRICE_X + CO_PRICE_WIDTH;
const CO_ROW_HEIGHT = 13;
/** Room for the "$" before each summary amount. */
const CO_CURRENCY_WIDTH = 12;

const CO_TABLE_HEADER_COLOR = hexColor('#A69B97');
const CO_TITLE_COLOR = hexColor('#9E9E9E');

/**
 * "Job-CO#0000037" → "37", the number printed after "CHANGE ORDER #"; any
 * other name is printed as it is.
 */
export function changeOrderNumber(name: string): string {
  const match = /#\s*0*(\d+)\s*$/.exec(name);
  return match ? match[1] : name.trim();
}

/** An amount as printed in the change order's columns: "1,300.00", a credit as "(1,300.00)", nothing as "-". */
function formatChangeOrderAmount(amount: number): string {
  if (Math.round(amount * 100) === 0) {
    return '-';
  }
  const value = formatCurrency(Math.abs(amount), true).replace('$', '');
  return amount < 0 ? `(${value})` : value;
}

const sumCents = (amounts: number[]): number =>
  amounts.reduce((sum, amount) => sum + Math.round(amount * 100), 0) / 100;

/** The logo, "CHANGE ORDER # n" and the "Date :" box, as on the printed change order. */
async function drawChangeOrderHeader(
  writer: PageWriter,
  doc: PDFDocument,
  changeOrder: ChangeOrderDetail,
  date: string,
): Promise<void> {
  const logo = await doc.embedPng(MG_BROS_LOGO_PNG_BASE64);
  const logoHeight = (logo.height / logo.width) * LOGO_WIDTH;
  writer.currentPage.drawImage(logo, {
    x: (PAGE_WIDTH - LOGO_WIDTH) / 2,
    y: PAGE_HEIGHT - writer.top - logoHeight,
    width: LOGO_WIDTH,
    height: logoHeight,
  });
  writer.top += logoHeight + 2;
  writer.text(`CHANGE ORDER #  ${changeOrderNumber(changeOrder.name) || EMPTY_VALUE}`, MARGIN, writer.top, {
    size: 20,
    color: CO_TITLE_COLOR,
    align: 'center',
    width: CONTENT_WIDTH,
  });
  writer.top += 28;
  drawLabelledBox(writer, 'Date :', date);
  writer.top += 22;
}

/** The ruled grid's column lines, from `top` down `height`. */
function drawChangeOrderGridLines(writer: PageWriter, top: number, height: number): void {
  [MARGIN, CO_DESCRIPTION_X, CO_PRICE_X, CO_TOTAL_X, MARGIN + CONTENT_WIDTH].forEach((x) => {
    writer.currentPage.drawLine({
      start: { x, y: PAGE_HEIGHT - top },
      end: { x, y: PAGE_HEIGHT - top - height },
      thickness: 0.5,
      color: COLORS.rule,
    });
  });
}

function drawChangeOrderItemsHeader(writer: PageWriter): void {
  const height = 14;
  writer.rect(MARGIN, writer.top, CONTENT_WIDTH, height, CO_TABLE_HEADER_COLOR);
  const header = { font: writer.fonts.bold, size: SMALL_FONT_SIZE, color: COLORS.white };
  writer.text('DESCRIPTION', CO_DESCRIPTION_X + CELL_PADDING, writer.top + 3.5, header);
  writer.text('PRICE', CO_PRICE_X, writer.top + 3.5, { ...header, align: 'center', width: CO_PRICE_WIDTH });
  writer.text('LINE TOTAL', CO_TOTAL_X, writer.top + 3.5, {
    ...header,
    align: 'right',
    width: CO_TOTAL_WIDTH - CELL_PADDING,
  });
  writer.top += height;
}

function drawChangeOrderItems(writer: PageWriter, changeOrder: ChangeOrderDetail): void {
  const { regular } = writer.fonts;
  const descriptionWidth = CO_DESCRIPTION_WIDTH - CELL_PADDING * 2;

  writer.ensureSpace(70);
  // The brown band and the directive, as on the printed change order.
  writer.rect(MARGIN, writer.top, CONTENT_WIDTH, 14, COLORS.brand);
  writer.top += 17;
  writer.text('Subcontractor is directed to make the following changes:', MARGIN, writer.top, {
    size: SMALL_FONT_SIZE,
    align: 'center',
    width: CONTENT_WIDTH,
  });
  writer.top += 11;
  writer.rule(MARGIN, CONTENT_WIDTH, writer.top, COLORS.rule);
  drawChangeOrderItemsHeader(writer);

  const drawRow = (type: string, description: string[], price: string, total: string, color = COLORS.ink): void => {
    const height = Math.max(description.length * lineHeight(FONT_SIZE) + CELL_PADDING, CO_ROW_HEIGHT);
    if (writer.ensureSpace(height)) {
      // Repeat the column headings at the top of a new page.
      drawChangeOrderItemsHeader(writer);
    }
    const top = writer.top + CELL_PADDING / 2;
    writer.text(type, MARGIN, top, { align: 'center', width: CO_TYPE_WIDTH });
    writer.lines(description, CO_DESCRIPTION_X + CELL_PADDING, top, { color });
    writer.text(price, CO_PRICE_X, top, { align: 'right', width: CO_PRICE_WIDTH - CELL_PADDING });
    writer.text(total, CO_TOTAL_X, top, { align: 'right', width: CO_TOTAL_WIDTH - CELL_PADDING });
    drawChangeOrderGridLines(writer, writer.top, height);
    writer.top += height;
    writer.rule(MARGIN, CONTENT_WIDTH, writer.top);
  };

  if (changeOrder.items.length === 0) {
    drawRow('', ['No items listed'], '', '-', COLORS.muted);
  }
  // Like the printed change order, each category heads its items, e.g. "1-st floor bathroom:".
  let category: string | null = null;
  changeOrder.items.forEach((item) => {
    const itemCategory = item.category.trim();
    if (itemCategory && itemCategory !== category) {
      drawRow('', wrapText(regular, `${itemCategory}:`, FONT_SIZE, descriptionWidth), '', '-');
    }
    category = itemCategory;
    const quantity = Math.round(item.quantity * 100) === 100 ? '' : ` (Qty ${item.quantity})`;
    drawRow(
      item.amount < 0 ? 'CREDIT' : 'EXTRA',
      wrapText(regular, `${item.description || EMPTY_VALUE}${quantity}`, FONT_SIZE, descriptionWidth),
      formatChangeOrderAmount(item.unitPrice),
      formatChangeOrderAmount(item.amount),
    );
  });
  // The printed change order ends its grid with an empty row.
  drawRow('', [''], '', '-');
  writer.top += 4;
}

/** One "LABEL  $ amount" line of the summary under the grid. */
function drawChangeOrderSummaryLine(
  writer: PageWriter,
  label: string,
  amount: number,
  options: { bold?: boolean; underline?: 'single' | 'double'; shaded?: boolean } = {},
): void {
  const font = options.bold ? writer.fonts.bold : writer.fonts.regular;
  const amountWidth = CO_TOTAL_WIDTH + CO_CURRENCY_WIDTH;
  const amountX = CO_TOTAL_X - CO_CURRENCY_WIDTH;
  writer.rect(amountX, writer.top, amountWidth, CO_ROW_HEIGHT, options.shaded ? COLORS.amountBackground : hexColor('#F4F4F4'));
  writer.text(label, CO_PRICE_X - 40, writer.top + 2.5, { font, size: SMALL_FONT_SIZE });
  writer.text('$', amountX + 2, writer.top + 2.5, { font });
  writer.text(formatChangeOrderAmount(amount), CO_TOTAL_X, writer.top + 2.5, {
    font,
    align: 'right',
    width: CO_TOTAL_WIDTH - CELL_PADDING,
  });
  if (options.underline) {
    writer.rule(amountX, amountWidth, writer.top + CO_ROW_HEIGHT - 1, COLORS.ink, 0.6);
    if (options.underline === 'double') {
      writer.rule(amountX, amountWidth, writer.top + CO_ROW_HEIGHT + 1, COLORS.ink, 0.6);
    }
  }
  writer.top += CO_ROW_HEIGHT + 1;
}

/**
 * Under the grid: the original contract amount and earlier change orders,
 * then (beside the special instructions) this change order's credits, extras,
 * total and the contract amount with all changes.
 */
function drawChangeOrderSummary(writer: PageWriter, changeOrder: ChangeOrderDetail, context: ChangeOrderPdfContext): void {
  const previous = context.previousChangeOrders ?? [];
  const extra = sumCents(changeOrder.items.filter((item) => item.amount > 0).map((item) => item.amount));
  const credit = sumCents(changeOrder.items.filter((item) => item.amount < 0).map((item) => -item.amount));
  // The change order's own amount; its items' total when it has none yet.
  const total = Math.round(changeOrder.amount * 100) !== 0 ? changeOrder.amount : sumCents([extra, -credit]);

  writer.ensureSpace((previous.length + 1) * (CO_ROW_HEIGHT + 1) + 4);
  if (context.originalContractAmount !== null && context.originalContractAmount !== undefined) {
    drawChangeOrderSummaryLine(writer, 'ORG CONTRACT AMT', context.originalContractAmount);
  }
  previous.forEach((entry) => {
    const number = changeOrderNumber(entry.name);
    drawChangeOrderSummaryLine(writer, `CHANGE ORDER #${number}`, entry.amount);
  });
  writer.top += 8;

  // "Other Comments or Special Instructions" on the left, the totals on the right.
  const noticeWidth = CO_PRICE_X - 40 - MARGIN - COLUMN_GAP;
  const noticeLines = wrapText(writer.fonts.bold, PO_SPECIAL_INSTRUCTIONS, SMALL_FONT_SIZE, noticeWidth - 12);
  const noticeHeight = Math.max(noticeLines.length * lineHeight(SMALL_FONT_SIZE) + 12, (CO_ROW_HEIGHT + 1) * 3);
  writer.ensureSpace(noticeHeight + 30);

  const sectionTop = writer.top;
  writer.rect(MARGIN, sectionTop, noticeWidth, 13, COLORS.amountBackground);
  writer.text('Other Comments or Special Instructions', MARGIN + CELL_PADDING, sectionTop + 2.5, {
    font: writer.fonts.bold,
    size: SMALL_FONT_SIZE,
  });
  const noticeTop = sectionTop + 15;
  writer.rect(MARGIN, noticeTop, noticeWidth, noticeHeight, COLORS.noticeBackground, COLORS.ink);
  writer.lines(noticeLines, MARGIN, noticeTop + 6, {
    font: writer.fonts.bold,
    size: SMALL_FONT_SIZE,
    color: COLORS.noticeText,
    align: 'center',
    width: noticeWidth,
  });

  writer.top = sectionTop;
  drawChangeOrderSummaryLine(writer, 'CREDIT', -credit);
  drawChangeOrderSummaryLine(writer, 'EXTRA', extra);
  drawChangeOrderSummaryLine(writer, 'CHANGE ORDER TOTAL', total, { bold: true, underline: 'single' });
  if (context.originalContractAmount !== null && context.originalContractAmount !== undefined) {
    const withChanges = sumCents([context.originalContractAmount, ...previous.map((entry) => entry.amount), total]);
    drawChangeOrderSummaryLine(writer, 'AMOUNT WITH CHANGES', withChanges, {
      bold: true,
      underline: 'double',
      shaded: true,
    });
  }
  writer.top = Math.max(writer.top, noticeTop + noticeHeight) + 12;
}

/** The acknowledgment paragraph above the signatures. */
function drawChangeOrderAcknowledgment(writer: PageWriter): void {
  const lines = wrapText(writer.fonts.regular, CO_ACKNOWLEDGMENT, SMALL_FONT_SIZE, CONTENT_WIDTH);
  writer.ensureSpace(lines.length * lineHeight(SMALL_FONT_SIZE) + 20);
  // A dotted divider, as on the printed change order.
  for (let x = MARGIN + 140; x < MARGIN + CONTENT_WIDTH - 140; x += 3) {
    writer.rule(x, 1, writer.top, COLORS.rule, 0.6);
  }
  writer.top += 8;
  writer.top += writer.lines(lines, MARGIN, writer.top, { size: SMALL_FONT_SIZE });
  writer.top += 8;
}

/**
 * A change order as a base64 PDF, laid out like MG Bros' printed change
 * order: its items as EXTRA / CREDIT lines, the PO's contract amount with
 * its change orders, and the subcontractor's signature and signing date when
 * `signature` is given (the signed copy the sign API takes).
 */
export async function buildChangeOrderPdfBase64(
  changeOrder: ChangeOrderDetail,
  context: ChangeOrderPdfContext,
  vendor: PurchaseOrderVendor,
  signature?: PurchaseOrderSignature,
): Promise<string> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Change Order ${changeOrder.name}`);
  doc.setAuthor(GENERAL_CONTRACTOR.name);
  const fonts = await embedFonts(doc);
  const vendorSignature = await embedSignature(doc, signature);

  const writer = new PageWriter(doc, fonts);
  // Signed: the day it was signed (as on the signature lines); else today.
  await drawChangeOrderHeader(writer, doc, changeOrder, formatUsDate(signature?.date || todayDateString()));
  drawParties(
    writer,
    context.projectAddress,
    vendor,
    { vendor: 'Subcontractor:', generalContractor: 'Contractor:' },
    context.vendorContactName,
  );
  drawChangeOrderItems(writer, changeOrder);
  drawChangeOrderSummary(writer, changeOrder, context);
  drawChangeOrderAcknowledgment(writer);
  const generalContractorSignature = await embedGeneralContractorSignature(doc, vendorSignature);
  drawAcceptance(writer, 'Change Order', generalContractorSignature, vendorSignature, 'Owner/Subcontractor:');
  drawPageNumbers(doc, fonts.regular);
  return doc.saveAsBase64();
}

/**
 * Writes the purchase order as a PDF in the cache directory and returns its
 * path. With `signature`, the vendor's signature and signing date are filled
 * in. Each call writes a new file (the viewer can't have its open file
 * replaced), so delete old ones with deletePurchaseOrderPdf.
 */
export async function generatePurchaseOrderPdf(
  purchaseOrder: PurchaseOrderDetail,
  vendor: PurchaseOrderVendor,
  signature?: PurchaseOrderSignature,
): Promise<string> {
  return writePurchaseOrderPdf(purchaseOrder.name, await buildPurchaseOrderPdfBase64(purchaseOrder, vendor, signature));
}

/** Writes a ready-made PO PDF (base64), e.g. the signed one from the API, to a cache file for the viewer. */
export async function writePurchaseOrderPdf(purchaseOrderName: string, base64: string): Promise<string> {
  // The PO name can contain "#", which would end a file:// URI, so keep the file name to safe characters.
  const safeName = purchaseOrderName.replace(/[^A-Za-z0-9-]+/g, '-') || 'PO';
  const outputPath = `${RNFS.CachesDirectoryPath}/${OUTPUT_FILE_PREFIX}-${safeName}-${Date.now()}.pdf`;
  await RNFS.writeFile(outputPath, base64, 'base64');
  return outputPath;
}

export function deletePurchaseOrderPdf(path: string): void {
  RNFS.unlink(path).catch(() => undefined);
}

/** "Signature Certificate" as Helvetica text hex, as older builds drew it. */
const CERTIFICATE_HEADING_HEX = Array.from('Signature Certificate', (char) =>
  char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'),
).join('');

function pageContentText(doc: PDFDocument, page: PDFPage): string {
  const contents = page.node.Contents();
  const streams: (PDFObject | undefined)[] =
    contents instanceof PDFArray ? contents.asArray().map((entry) => doc.context.lookup(entry)) : [contents];
  return streams
    .map((stream) => {
      if (!(stream instanceof PDFRawStream)) {
        return '';
      }
      try {
        return Array.from(decodePDFRawStream(stream).decode(), (byte) => String.fromCharCode(byte)).join('');
      } catch {
        return '';
      }
    })
    .join('\n');
}

/**
 * A stored signed change order PDF without the "Signature Certificate" page
 * that older builds added at its end; any other PDF comes back unchanged.
 */
export async function removeSignatureCertificatePage(base64: string): Promise<string> {
  try {
    const doc = await PDFDocument.load(base64);
    const lastIndex = doc.getPageCount() - 1;
    if (lastIndex < 1) {
      return base64;
    }
    const text = pageContentText(doc, doc.getPage(lastIndex)).toUpperCase().replace(/\s+/g, '');
    if (!text.includes(CERTIFICATE_HEADING_HEX) && !text.includes('SIGNATURE CERTIFICATE'.replace(/\s/g, ''))) {
      return base64;
    }
    doc.removePage(lastIndex);
    return await doc.saveAsBase64();
  } catch {
    return base64;
  }
}

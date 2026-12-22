import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import sharp from "sharp";

import type { EmploymentAttachmentInput } from "./types";

const FONT_PATH = path.join(process.cwd(), "public", "fonts", "BaiJamjuree-Regular.ttf");
const BLACK = rgb(0.08, 0.08, 0.08);

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

function parseDocumentDate(value: unknown): { day: number; month: number; year: number } | null {
  const content = String(value ?? "").trim();
  const numeric = content.match(/^(\d{1,2})[\\/-](\d{1,2})[\\/-](\d{4})/);
  if (numeric) return { day: Number(numeric[1]), month: Number(numeric[2]), year: Number(numeric[3]) };
  const thai = content.match(/^(\d{1,2})\s+([^\s]+)\s+(\d{4})$/);
  if (thai) {
    const month = THAI_MONTHS.indexOf(thai[2]) + 1;
    if (month) return { day: Number(thai[1]), month, year: Number(thai[3]) };
  }
  const iso = content.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return { day: Number(iso[3]), month: Number(iso[2]), year: Number(iso[1]) };
  return null;
}

export function formatDocumentDate(value: unknown, format: "numeric" | "thai-long"): string {
  const parsed = parseDocumentDate(value) ?? (() => {
    const now = new Date();
    return { day: now.getDate(), month: now.getMonth() + 1, year: now.getFullYear() };
  })();
  const year = parsed.year >= 2400 ? parsed.year - 543 : parsed.year;
  if (format === "numeric") {
    return `${String(parsed.day).padStart(2, "0")}/${String(parsed.month).padStart(2, "0")}/${year}`;
  }
  return `${parsed.day} ${THAI_MONTHS[parsed.month - 1]} ${year}`;
}

export function splitDocumentDate(value: unknown): [string, string, string] {
  return formatDocumentDate(value, "numeric").split("/") as [string, string, string];
}

export function templatePath(filename: string): string {
  return path.join(process.cwd(), "app", "doc_template", filename);
}

export async function loadTemplate(filename: string): Promise<PDFDocument> {
  return PDFDocument.load(await readFile(templatePath(filename)));
}

export async function embedAttachmentFont(pdf: PDFDocument): Promise<PDFFont> {
  pdf.registerFontkit(fontkit);
  return pdf.embedFont(await readFile(FONT_PATH), { subset: true });
}

export async function drawCompanyLogo(
  pdf: PDFDocument,
  page: PDFPage,
  logoPath: string | null | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<void> {
  const safePath = String(logoPath ?? "").trim().replace(/^\/+/, "");
  if (!safePath.startsWith("logo/") || safePath.includes("\\") || safePath.includes("..")) return;

  try {
    const bytes = await readFile(path.join(process.cwd(), "public", safePath));
    const image = /\.png$/i.test(safePath)
      ? await pdf.embedPng(bytes)
      : await pdf.embedPng(await removeWhiteBackground(bytes));
    const scale = Math.min(width / image.width, height / image.height);
    const drawnWidth = image.width * scale;
    const drawnHeight = image.height * scale;
    page.drawImage(image, {
      x: x + (width - drawnWidth) / 2,
      y: y + (height - drawnHeight) / 2,
      width: drawnWidth,
      height: drawnHeight,
    });
  } catch {
    // A missing or unsupported company logo must not block contract export.
  }
}

async function removeWhiteBackground(bytes: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(bytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let index = 0; index < data.length; index += info.channels) {
    const isWhite = data[index] >= 245 && data[index + 1] >= 245 && data[index + 2] >= 245;
    if (isWhite) data[index + 3] = 0;
  }

  return sharp(data, { raw: info }).png().toBuffer();
}

export function value(input: unknown): string {
  return String(input ?? "").trim();
}

export function fullName(input: EmploymentAttachmentInput): string {
  return value(input.employeeNameTh);
}

export function drawAttachmentText(
  page: PDFPage,
  font: PDFFont,
  input: unknown,
  x: number,
  y: number,
  size = 8,
  maxWidth?: number,
  horizontalAlign: "left" | "center" = "left",
): void {
  const content = value(input);
  if (!content) return;
  const textWidth = horizontalAlign === "center" && maxWidth
    ? font.widthOfTextAtSize(content, size)
    : 0;
  const contentX = horizontalAlign === "center" && maxWidth
    ? x + Math.max(0, (maxWidth - textWidth) / 2)
    : x;
  page.drawText(content, { x: contentX, y, size, font, color: BLACK, maxWidth });
}

export async function copySinglePage(
  source: PDFDocument,
  pageIndex: number,
): Promise<PDFDocument> {
  const output = await PDFDocument.create();
  const [page] = await output.copyPages(source, [pageIndex]);
  output.addPage(page);
  return output;
}

export async function copyAllPages(source: PDFDocument): Promise<PDFDocument> {
  const output = await PDFDocument.create();
  const pages = await output.copyPages(source, source.getPageIndices());
  pages.forEach((page) => output.addPage(page));
  return output;
}


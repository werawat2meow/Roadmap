import { rgb, type PDFFont, type PDFPage } from "pdf-lib";

const BLACK = rgb(0.08, 0.08, 0.08);

export function textValue(value: unknown): string {
  return String(value ?? "").trim();
}

export function numberValue(value: unknown): number {
  const parsed = Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function moneyText(value: unknown): string {
  const parsed = numberValue(value);
  return parsed ? new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parsed) : "";
}

export function drawTextFit(
  page: PDFPage,
  font: PDFFont,
  value: unknown,
  x: number,
  y: number,
  width: number,
  size = 8,
  align: "left" | "center" | "right" = "left",
): void {
  const content = textValue(value).replace(/\s+/g, " ");
  if (!content || width <= 0) return;
  const fitted = Math.min(size, (width - 0.5) / font.widthOfTextAtSize(content, 1));
  const textWidth = font.widthOfTextAtSize(content, fitted);
  const drawX = align === "center" ? x + Math.max(0, (width - textWidth) / 2) : align === "right" ? x + width - textWidth : x;
  page.drawText(content, { x: drawX, y, size: fitted, font, color: BLACK, maxWidth: width });
}

export function drawTopText(
  page: PDFPage,
  font: PDFFont,
  value: unknown,
  x: number,
  top: number,
  width: number,
  size = 8,
  align: "left" | "center" | "right" = "left",
): void {
  drawTextFit(page, font, value, x, page.getHeight() - top - size, width, size, align);
}

export function drawTopLines(
  page: PDFPage,
  font: PDFFont,
  value: unknown,
  x: number,
  top: number,
  width: number,
  size = 8,
  lineHeight = 11,
  maxLines = 3,
): void {
  const content = textValue(value);
  if (!content) return;
  const lines = content.split(/\r?\n/).slice(0, maxLines);
  lines.forEach((line, index) => drawTopText(page, font, line, x, top + index * lineHeight, width, size));
}

export function drawTopCheckbox(page: PDFPage, font: PDFFont, checked: boolean, x: number, top: number, size = 10): void {
  if (!checked) return;
  const y = page.getHeight() - top;
  const corner = { x: x + size * 0.38, y: y - size * 0.85 };
  page.drawLine({ start: { x, y: y - size * 0.4 }, end: corner, thickness: 1.2, color: BLACK });
  page.drawLine({ start: corner, end: { x: x + size, y }, thickness: 1.2, color: BLACK });
}

export function formatGregorianDate(value: unknown): string {
  const raw = textValue(value);
  if (!raw) return "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Bangkok" }).format(date);
}


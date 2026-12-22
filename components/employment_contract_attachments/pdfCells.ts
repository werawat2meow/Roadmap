import { rgb, type PDFFont, type PDFPage } from "pdf-lib";

const BLACK = rgb(0.08, 0.08, 0.08);
export const VALUE_PADDING = 6;

const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPdfMoney(input: unknown): string {
  const raw = String(input ?? "").trim().replace(/,/g, "");
  return raw && Number.isFinite(Number(raw)) ? money.format(Number(raw)) : "";
}

function fitFontSize(font: PDFFont, value: string, maxWidth: number, preferredSize: number, minimumSize = 5.5): number {
  let size = preferredSize;
  while (size > minimumSize && font.widthOfTextAtSize(value, size) > maxWidth) size -= 0.25;
  return size;
}

function wrapLines(font: PDFFont, value: string, maxWidth: number, size: number): string[] {
  const result: string[] = [];
  for (const explicitLine of value.split(/\r?\n/)) {
    let current = "";
    for (const character of explicitLine) {
      const next = `${current}${character}`;
      if (current && font.widthOfTextAtSize(next, size) > maxWidth) {
        result.push(current);
        current = character;
      } else current = next;
    }
    if (current) result.push(current);
  }
  return result;
}

type HorizontalAlign = "left" | "center" | "right";

export type CellRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type DrawCellTextOptions = {
  page: PDFPage;
  font: PDFFont;
  value: unknown;
  cell: CellRect;
  fontSize: number;
  horizontalAlign?: HorizontalAlign;
  paddingLeft?: number;
  paddingRight?: number;
  lineHeight?: number;
  maxLines?: number;
};

export function drawCellText({
  page,
  font,
  value,
  cell,
  fontSize,
  horizontalAlign = "center",
  paddingLeft = 0,
  paddingRight = 0,
  lineHeight,
  maxLines = 3,
}: DrawCellTextOptions): void {
  const content = String(value ?? "").trim();
  if (!content) return;

  const availableWidth = Math.max(1, cell.width - paddingLeft - paddingRight);
  const size = Math.min(...content.split(/\r?\n/).map(line =>
    fitFontSize(font, line, availableWidth, fontSize)
  ));
  const lines = wrapLines(font, content, availableWidth, size).slice(0, maxLines);
  const textHeight = font.heightAtSize(size, { descender: true });
  const ascent = font.heightAtSize(size, { descender: false });
  const descent = textHeight - ascent;
  const actualLineHeight = lineHeight ?? textHeight;
  const blockHeight = textHeight + (lines.length - 1) * actualLineHeight;
  const lastBaseline = cell.y + (cell.height - blockHeight) / 2 + descent;
  const firstBaseline = lastBaseline + (lines.length - 1) * actualLineHeight;

  lines.forEach((line, index) => {
    const lineWidth = font.widthOfTextAtSize(line, size);
    const contentX = cell.x + paddingLeft;
    const contentRight = cell.x + cell.width - paddingRight;
    const x = horizontalAlign === "left"
      ? contentX
      : horizontalAlign === "right"
        ? contentRight - lineWidth
        : contentX + Math.max(0, (availableWidth - lineWidth) / 2);

    page.drawText(line, {
      x,
      y: firstBaseline - index * actualLineHeight,
      size,
      font,
      color: BLACK,
      maxWidth: availableWidth,
    });
  });
}

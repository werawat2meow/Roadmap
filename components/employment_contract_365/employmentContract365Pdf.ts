import { rgb } from "pdf-lib";
import { drawCompanyLogo, embedAttachmentFont, loadTemplate } from "../employment_contract_attachments/pdfHelpers";
import { displayDate, endDate, money, total, type Fields } from "./employmentContract365Fields";

export async function renderContract(f: Fields, logo?: string) {
  const pdf = await loadTemplate("Employment Contract.pdf");
  const font = await embedAttachmentFont(pdf);
  const first = pdf.getPage(0);
  const last = pdf.getPage(4);
  const color = rgb(0.1, 0.23, 0.42);
  await drawCompanyLogo(pdf, first, logo, 43, 798, 60, 36);

  // Cell coordinates measured from the upper left of the A4 template, in points.
  function cell(value: string, left: number, right: number, top: number, bottom: number, size = 8.5, page = first) {
    const text = value.replace(/\s+/g, " ").trim();
    if (!text) return;
    const width = right - left - 10;
    const measure = (s: string) => font.widthOfTextAtSize(s, 1);
    let lines = [text];
    if (measure(text) * size > width && bottom - top >= 25) {
      const words = [...new Intl.Segmenter("th", { granularity: "word" }).segment(text)];
      const split = words.reduce((best, word) =>
        Math.abs(word.index - text.length / 2) < Math.abs(best - text.length / 2) ? word.index : best, 0);
      if (split) lines = [text.slice(0, split).trim(), text.slice(split).trim()];
    }
    const actual = Math.min(size, width / Math.max(...lines.map(measure)));
    lines.forEach((line, i) => {
      const center = (top + bottom) / 2 + (i - (lines.length - 1) / 2) * actual * 1.35;
      page.drawText(line, { x: left + 5 + (width - measure(line) * actual) / 2,
        y: page.getHeight() - center - actual * 0.32, size: actual, font, color });
    });
  }

  cell(f.contractNo, 145, 298, 90, 117);
  cell(displayDate(f.contractDate, true), 400, 553, 90, 117);
  cell([f.companyTh, f.companyEn].filter(Boolean).join(" / "), 145, 553, 144, 171);
  cell(f.companyAddress, 145, 553, 171, 208);
  cell(f.taxId, 145, 305, 208, 235);
  cell(f.companyPhone, 400, 553, 208, 235);
  cell(f.signer, 145, 305, 235, 263);
  cell(f.signerPosition, 400, 553, 235, 263);
  cell(f.nameTh, 156, 305, 289, 316);
  cell(f.nickname, 400, 553, 289, 316);
  cell(f.nameEn, 156, 305, 316, 344);
  cell(f.nationality, 400, 553, 316, 344);
  cell(f.identity, 156, 305, 344, 371);
  cell(f.phone, 400, 553, 344, 371);
  cell(f.address, 156, 553, 371, 399);
  cell(f.position, 156, 298, 425, 452);
  cell(f.level, 400, 553, 425, 452);
  cell(f.department, 156, 298, 452, 480);
  cell(f.division, 400, 553, 452, 480);
  cell(displayDate(f.start), 156, 298, 480, 507);
  cell(displayDate(endDate(f.start)), 400, 553, 480, 507);
  cell(displayDate(f.probation), 156, 553, 507, 555);
  cell(money(f.salary), 129, 190, 581, 618);
  cell(money(f.allowance), 345, 407, 581, 618);
  cell(money(f.living), 492, 553, 581, 618);
  cell(money(f.fuel), 129, 190, 618, 646);
  cell(money(f.protection), 345, 407, 618, 646);
  cell(money(f.other), 492, 553, 618, 646);
  cell(total(f), 129, 553, 646, 673, 9);
  cell(f.signer, 111, 229, 368, 382, 8, last);
  cell(f.nameTh || f.nameEn, 366, 484, 368, 382, 8, last);
  return pdf.save();
}

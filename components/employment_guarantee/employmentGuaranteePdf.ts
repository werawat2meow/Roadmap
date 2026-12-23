import { decodePDFRawStream, PDFRawStream, rgb } from "pdf-lib";
import { numberToThaiBahtText } from "../../app/recruitment/lib/contracts/formatContractData";
import { embedAttachmentFont, loadTemplate } from "../employment_contract_attachments/pdfHelpers";
import { replaceTemplateRuns } from "../employment_contract_attachments/templateText";
import type { GuaranteeFields } from "./employmentGuaranteeFields";

const date = (iso: string) => iso.split("-").reverse().join("/");

export async function renderGuarantee(f: GuaranteeFields) {
  const pdf = await loadTemplate("Guarantee Contract.pdf");
  const page = pdf.getPage(0);
  const stream = page.node.Contents();
  if (!(stream instanceof PDFRawStream)) throw new Error("Unexpected guarantee template");
  // The template contains blue sample values in the fields and clauses.
  const content = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
  const examples = Array.from(content.matchAll(/\bBT\b[\s\S]*?\bET\b/g), m => m[0])
    .filter(run => run.includes("0.549 0.616 0.769 rg"));
  if (!examples.length) throw new Error("No guarantee placeholders found");
  const replacements: [string, string][] = examples.map(run => [run, ""]);
  const fixedText = content.replace(/\bBT\b[\s\S]*?\bET\b/g, run => examples.includes(run) ? "" : run);
  const anchors = Array.from(fixedText.matchAll(/1 0 0 1 ([\d.]+) ([\d.]+) Tm/g));

  const font = await embedAttachmentFont(pdf);
  const color = rgb(0.1, 0.24, 0.49);
  const placements: { text: string; x: number; y: number; size: number }[] = [];
  function draw(value: string, x: number, y: number, width: number, max = 9) {
    const text = value.replace(/\s+/g, " ").trim();
    if (!text) return 0;
    const size = Math.min(max, width / font.widthOfTextAtSize(text, 1));
    placements.push({ text, x, y, size });
    return font.widthOfTextAtSize(text, size);
  }
  function pair(y: number, left: string, right: string) {
    draw(left, 153, y, 139);
    draw(right, 408, y, 139);
  }

  const name = f.employee || f.employeeEn;
  const english = f.employeeEn || name;
  const company = f.company || f.companyEn;
  const companyEn = (f.companyEn || company).replace(/\.$/, "");
  const start = date(f.start);
  pair(738.5, f.place, date(f.date));
  draw(company, 153, 716, 394);
  pair(669.5, f.guarantor, f.identity);
  pair(647, f.guarantorAge, f.occupation);
  pair(624.5, f.guarantorAddress, f.phone);
  pair(577.5, name, f.age);
  pair(555, f.position, start);
  draw(f.address, 153, 532.5, 394);
  if (f.limit) {
    pair(484, Number(f.limit).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      numberToThaiBahtText(f.limit));
  }

  // Keep the original surrounding Thai and English clauses intact.
  draw(company, 299, 456.91, 66, 8);
  draw(companyEn, 287, 447.19, 49, 7);
  // Each slot starts at a template value and ends at the next fixed text run.
  // Move the original clause text along with the actual width of each value.
  type Slot = [x: number, end: number, value: string | null, gap?: number];
  function line(y: number, size: number, ...slots: Slot[]) {
    let shift = 0;
    for (const [i, [x, end, value, gap = 3]] of slots.entries()) {
      const atLineEnd = end === 552 || (i === slots.length - 1 && gap === 0);
      const available = atLineEnd ? 550 - x - shift : end - x - gap;
      const width = draw(value ?? "", x + shift, y, available, size);
      if (width || value === null) shift += width + gap - (end - x);
      const next = slots[i + 1]?.[0] ?? Infinity;
      for (const match of anchors) {
        const left = Number(match[1]);
        if (Number(match[2]) !== y || left < end || left >= next || !shift) continue;
        replacements.push([match[0], `1 0 0 1 ${(left + shift).toFixed(3)} ${y} Tm`]);
      }
    }
  }
  line(411.79, 8, [134, 248.93, name], [362, 435.43, f.position], [474, 509.14, start]);
  line(400.75, 8, [63.744, 167.78, name]);
  draw(name, 435, 389.71, 117, 8);
  line(367.85, 7, [183, 290.33, english], [348, 415.03, f.position],
    [434, 467.62, start, 0], [480, 552, english]);
  // The English name now fits on the previous line. Close its continuation slot.
  line(357.77, 7, [63.744, 95.544, null, 0]);
  line(347.57, 7, [388, 493.18, english]);
  line(323.69, 8, [248, 375.31, name]);
  line(290.81, 7, [172, 276.89, english]);
  line(198.05, 8, [218, 322.85, name], [370, 552, company]);
  line(187.22, 7, [243, 347.71, english], [414, 464.5, companyEn, 0]);
  replaceTemplateRuns(page, replacements);
  for (const { text, ...position } of placements) page.drawText(text, { ...position, font, color });
  pdf.setTitle("สัญญาค้ำประกันบุคคลเข้าทำงาน");
  return pdf.save();
}

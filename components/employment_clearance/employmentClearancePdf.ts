import { readFile } from "node:fs/promises";
import path from "node:path";
import { decodePDFRawStream, PDFRawStream, rgb, type PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";
import { drawCompanyLogo, embedAttachmentFont, loadTemplate } from "../employment_contract_attachments/pdfHelpers";
import { replaceTemplateRuns } from "../employment_contract_attachments/templateText";
import { englishDate, issueDetails, tenure, type ClearanceFields } from "./employmentClearanceFields";

const PAGE_WIDTH = 595.32;
const BLACK = rgb(0.16, 0.18, 0.21);
const BLUE = rgb(0.2, 0.34, 0.44);

function fitText(page: PDFPage, font: PDFFont, value: unknown, x: number, y: number, width: number, size = 8, color = BLACK) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return;
  const actualSize = Math.min(size, width / font.widthOfTextAtSize(text, 1));
  page.drawText(text, { x, y, font, size: actualSize, color });
}

function centerText(page: PDFPage, font: PDFFont, value: unknown, centerX: number, y: number, width: number, size = 8, color = BLACK) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return;
  const actualSize = Math.min(size, width / font.widthOfTextAtSize(text, 1));
  const textWidth = font.widthOfTextAtSize(text, actualSize);
  page.drawText(text, { x: centerX - textWidth / 2, y, font, size: actualSize, color });
}

async function drawVectorClearance(pdf: PDFDocument, page: PDFPage, font: PDFFont, bold: PDFFont, f: ClearanceFields) {
  // Both templates share the same header. Shift the two date label runs left
  // and remove the sample logo and incomplete introduction from the copy.
  const stream = page.node.Contents();
  if (!(stream instanceof PDFRawStream)) throw new Error("Unexpected CCF content stream");
  const source = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
  // Word may split a line into a different number of runs on each export.
  const runs = [...source.matchAll(/\bBT\b[\s\S]*?\bET\b/g)].map(([block]) => ({
    block,
    y: Number(block.match(/ ([\d.]+) Tm/)?.[1]),
    text: [...block.matchAll(/\(([^()]*)\)/g)].map(match => match[1]).join("").trim(),
  }));
  const intro = runs.filter(({ y }) => y > 641 && y < 657);
  if (!intro.some(({ y }) => y > 648) || !intro.some(({ y }) => y < 648)) {
    throw new Error("Unexpected CCF introduction");
  }
  // Some CCFcut exports retain the full assessment. Leave the separation
  // paragraph intact when removing the bilingual attributes from that layout.
  const lineY = runs.find(({ text, y }) => /^\.{10,}$/.test(text) && y > 260 && y < 360)?.y;
  if (!lineY) throw new Error("Missing CCF signature line");
  const remove = [...intro];
  const assessment = runs.filter(({ y }) => y > 435 && y < 485);
  if (!f.good && assessment.some(({ text }) => text.includes("Professional Attributes"))) {
    if (!runs.some(({ y, text }) => y < 435 && text.includes("Reason for Separation"))) {
      throw new Error("Unexpected CCF assessment");
    }
    remove.push(...assessment);
  }
  const logo = source.match(/42\.5 750\.\d+ cm\s+(\/Image\d+ Do)/)?.[1];
  replaceTemplateRuns(page, [
    ...(logo ? [[logo, ""] as [string, string]] : []),
    ["476.98 734.74 Tm", "430.98 734.74 Tm"],
    ["510.46 734.74 Tm", "464.46 734.74 Tm"],
    ...remove.map(({ block }): [string, string] => [block, ""]),
  ]);
  await drawCompanyLogo(pdf, page, f.logo, 42.5, 750.6, 50.365, 56.28);
  const headerBlue = rgb(0.31, 0.42, 0.65);
  const secondName = f.companyTh?.trim() === f.company.trim() ? "" : f.companyTh;
  fitText(page, bold, f.company.toUpperCase(), 109, secondName ? 787 : 781, 443, 12, headerBlue);
  fitText(page, bold, secondName, 109, 775, 443, 8.5);
  fitText(page, font, f.address, 109, 765, 443, 7.5, BLUE);
  fitText(page, font, f.contact, 109, 755, 443, 7, headerBlue);

  const issue = issueDetails();
  fitText(page, font, issue.reference, 118, 734.74, 150, 7.5, BLUE);
  fitText(page, font, issue.date.split("-").reverse().join("/"), 513, 734.74, 40, 7.5, BLUE);

  fitText(page, font, `บริษัทฯ ขอรับรองว่า บุคคลตามรายละเอียดด้านล่างนี้ เคยเป็นพนักงานของ ${f.companyTh || f.company} จริง โดยมีรายละเอียดการจ้างงาน ดังนี้`, 70.824, 652.42, 481, 8);
  fitText(page, font, `This is to confirm that the individual named below was a bona fide employee of ${f.company.trim().replace(/\.$/, "")}. The details of their employment with the Company are set out as follows.`, 70.824, 643.18, 481, 6.48);

  // Baselines inside the five value cells, in PDF points from the bottom.
  const rows = [f.fullName, f.position, f.department,
    `From ${englishDate(f.start)} to ${englishDate(f.end)}`, tenure(f.start, f.end)];
  const baselines = [602.5, 580.4, 559.9, 539.4, 519];
  rows.forEach((value, i) => fitText(page, font, value, 178.82, baselines[i], 368, 8, BLUE));

  const centerX = 455;
  if (f.signature) {
    const signature = await pdf.embedPng(f.signature);
    const fit = signature.scaleToFit(100, 28);
    page.drawImage(signature, { x: centerX - fit.width / 2, y: lineY + 3, ...fit });
  }
  centerText(page, bold, f.signer, centerX, lineY - 12.6, 180, 8);
  centerText(page, font, f.title, centerX, lineY - 24, 180, 7.5);
}

export async function renderClearance(f: ClearanceFields) {
  const pdf = await loadTemplate(f.good ? "CCF.pdf" : "CCFcut.pdf");
  const page = pdf.getPages()[0];
  const font = await embedAttachmentFont(pdf);
  const bold = await pdf.embedFont(
    await readFile(path.join(process.cwd(), "public/fonts/BaiJamjuree-Bold.ttf")),
    { subset: true },
  );

  if (page.getWidth() !== PAGE_WIDTH) throw new Error("Unexpected CCF page size");
  await drawVectorClearance(pdf, page, font, bold, f);
  return pdf.save();
}

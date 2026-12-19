import type { PDFDocument } from "pdf-lib";
import { formatPdfMoney } from "./pdfCells";

import { copySinglePage, drawAttachmentText, embedAttachmentFont, formatDocumentDate, loadTemplate, value } from "./pdfHelpers";
import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "./types";

function drawFieldValue(
  page: Parameters<typeof drawAttachmentText>[0],
  font: Parameters<typeof drawAttachmentText>[1],
  input: unknown,
  x: number,
  y: number,
  width: number,
  size: number,
): void {
  const content = value(input).replace(/\s+/g, " ");
  if (!content) return;
  const fittedSize = Math.min(size, (width - 1) / font.widthOfTextAtSize(content, 1));
  drawAttachmentText(page, font, content, x, y, fittedSize, width, "center");
}

export async function renderWelfareNotice(
  input: EmploymentAttachmentInput,
): Promise<RenderedEmploymentAttachment> {
  const source = await loadTemplate("Emp_benefit_2-6_Template.pdf");
  const level = value(input.level).toUpperCase();
  const pageIndex = /^P(?:2|3|4|5|6)$/.test(level) ? 0 : 1;
  const pdf: PDFDocument = await copySinglePage(source, pageIndex);
  const page = pdf.getPages()[0];
  const font = await embedAttachmentFont(pdf);

  drawFieldValue(page, font, formatDocumentDate(input.contractDate, "numeric"), 493, 807, 85, 8);
  // P2–P6 has the same underlines 12 pt higher than P7–P10.
  const offsetY = pageIndex === 0 ? 12 : 0;
  const identityY = 705 + offsetY;
  const jobY = 681 + offsetY;
  drawFieldValue(page, font, input.employeeCode, 98.5, identityY, 62.5, 7.5);
  drawFieldValue(page, font, input.employeeNameTh, 210.5, identityY, 264, 6.8);
  const company = value(input.companyNameTh);
  const split = company.lastIndexOf(" ", Math.floor(company.length * 0.7));
  if (split > 0 && font.widthOfTextAtSize(company, 6) > 70) {
    drawFieldValue(page, font, company.slice(0, split), 499, identityY + 7.5, 71, 6);
    drawFieldValue(page, font, company.slice(split + 1), 499, identityY, 71, 6);
  } else {
    drawFieldValue(page, font, company, 499, identityY, 71, 6);
  }
  drawFieldValue(page, font, input.position, 82, jobY, 135, 6.8);
  drawFieldValue(page, font, input.level, 241.5, jobY, 38, 7);
  drawFieldValue(page, font, input.department, 305.5, jobY, 116.5, 6.5);
  drawFieldValue(page, font, input.divisionUnit, 466.5, jobY, 104.5, 6.5);
  const salaryY = 623 + offsetY;
  drawFieldValue(page, font, formatPdfMoney(input.salary), 98.5, salaryY, 56, 7);
  drawFieldValue(page, font, formatPdfMoney(input.positionAllowance), 199.8, salaryY, 56, 7);

  return {
    key: "welfare_notice",
    filename: `Welfare-Notice-${value(input.employeeCode) || "employee"}.pdf`,
    buffer: await pdf.save(),
  };
}


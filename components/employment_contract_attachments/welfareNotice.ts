import type { PDFFont, PDFPage } from "pdf-lib";
import { drawCellText, formatPdfMoney } from "./pdfCells";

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

// HR-004 Employee Benefits Notification P7-P10.docx uses a table layout.
function drawUpperLevelNotice(page: PDFPage, font: PDFFont, input: EmploymentAttachmentInput) {
  const rows = [
    [input.employeeNameTh, input.employeeCode],
    [input.position, input.level],
    [input.department, input.divisionUnit],
    [input.companyNameTh, formatDocumentDate(input.contractDate, "numeric")],
  ];
  rows.forEach((row, i) => row.forEach((content, j) => {
    drawCellText({
      page, font, value: content, fontSize: 7.5,
      cell: { x: j ? 386 : 131, y: 706.5 - i * 20.2, width: 166, height: 20 },
      paddingLeft: 3, paddingRight: 3, maxLines: 2, lineHeight: 9,
    });
  }));
  const amounts = [
    input.salary, input.positionAllowance, input.livingAllowance,
    input.specialAllowance, input.fuelAllowance, input.totalSalary,
  ];
  amounts.forEach((amount, i) => {
    drawCellText({
      page, font, value: formatPdfMoney(amount), fontSize: 7.5,
      cell: { x: 138 + (i % 3) * 170, y: i < 3 ? 603 : 582.8, width: 74, height: 20 },
      horizontalAlign: "right", paddingRight: 5, maxLines: 1,
    });
  });
}

export async function renderWelfareNotice(
  input: EmploymentAttachmentInput,
): Promise<RenderedEmploymentAttachment> {
  const level = value(input.level).toUpperCase();
  const upper = /^P?(?:[7-9]|10)$/.test(level);
  if (!upper && !/^P?[2-6]$/.test(level)) {
    throw new Error("กรุณาระบุระดับพนักงาน P2–P10 ก่อนออกหนังสือแจ้งสวัสดิการ");
  }
  const source = await loadTemplate(upper
    ? "Emp_benefit_7-10_Template.pdf"
    : "Emp_benefit_2-6_Template.pdf");
  const pdf = await copySinglePage(source, 0);
  const page = pdf.getPages()[0];
  const font = await embedAttachmentFont(pdf);
  if (upper) drawUpperLevelNotice(page, font, input);
  else drawLowerLevelNotice(page, font, input);

  return {
    key: "welfare_notice",
    filename: `Welfare-Notice-${value(input.employeeCode) || "employee"}.pdf`,
    buffer: await pdf.save(),
  };
}

function drawLowerLevelNotice(page: PDFPage, font: PDFFont, input: EmploymentAttachmentInput) {
  drawFieldValue(page, font, formatDocumentDate(input.contractDate, "numeric"), 493, 818, 85, 8);
  const identityY = 717;
  const jobY = 693;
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
  const salaryY = 635;
  drawFieldValue(page, font, formatPdfMoney(input.salary), 98.5, salaryY, 56, 7);
  drawFieldValue(page, font, formatPdfMoney(input.positionAllowance), 199.8, salaryY, 56, 7);
  drawFieldValue(page, font, formatPdfMoney(input.livingAllowance), 301, salaryY, 56, 7);
  drawFieldValue(page, font, formatPdfMoney(input.specialAllowance), 425, salaryY, 56, 7);
  drawFieldValue(page, font, formatPdfMoney(input.fuelAllowance), 515, salaryY, 56, 7);
}


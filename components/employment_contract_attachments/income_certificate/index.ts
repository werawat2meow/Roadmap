import { formatPdfMoney } from "../pdfCells";
import type { PDFFont, PDFPage } from "pdf-lib";
import { drawCompanyHeader } from "../companyHeader";
import { copySinglePage, embedAttachmentFont, loadTemplate } from "../pdfHelpers";
import { drawTopText, formatGregorianDate, moneyText, numberValue } from "../pdfFormHelpers";
import { benefitFields, type IncomeCertificateEmployeeData, type IncomeCertificateFormData } from "./types";

const TEMPLATE = "Income_Certificate_Template.pdf";

function drawCell(page: PDFPage, font: PDFFont, value: unknown, x: number, top: number, width: number, size = 7.2, align: "left" | "center" | "right" = "left") {
  drawTopText(page, font, value, x, top, width, size, align);
}

function drawMoneyCell(page: PDFPage, font: PDFFont, value: unknown, x: number, top: number, width: number) {
  drawCell(page, font, moneyText(value), x, top, width, 7, "right");
}

function serviceDuration(start: string, end: string) {
  const [d, m, y] = formatGregorianDate(start).split("/").map(Number);
  const [day, month, year] = formatGregorianDate(end).split("/").map(Number);
  const months = (year - y) * 12 + month - m - Number(day < d);
  return months >= 0 ? `${Math.floor(months / 12)} ปี ${months % 12} เดือน` : "";
}

export async function renderIncomeCertificate(
  employee: IncomeCertificateEmployeeData,
  form: IncomeCertificateFormData,
  referenceNo: string,
): Promise<Uint8Array> {
  const source = await loadTemplate(TEMPLATE);
  const pdf = await copySinglePage(source, 0);
  const page = pdf.getPages()[0];
  const font = await embedAttachmentFont(pdf);
  await drawCompanyHeader(pdf, page, font, employee.company, "income");
  const variableRows = form.variableIncome.slice(0, 6);
  const variableTotal = variableRows.reduce((sum, row) => sum + numberValue(row.amount), 0);
  const variableAverage = variableRows.length ? variableTotal / variableRows.length : 0;

  drawCell(page, font, referenceNo, 96, 90, 180, 7);
  drawCell(page, font, formatGregorianDate(form.issueDate), 526, 91, 27, 5.5, "right");

  drawCell(page, font, employee.company?.company_name_th, 227, 162, 103, 6, "center");
  drawCell(page, font, serviceDuration(employee.startDate, form.issueDate), 419, 260, 130);
  drawCell(page, font, employee.employeeNameTh, 164, 200, 380, 7.2);
  drawCell(page, font, employee.idOrPassport, 164, 215, 130, 7.2);
  drawCell(page, font, employee.employeeCode, 419, 215, 130, 7.2);
  drawCell(page, font, employee.position, 164, 230, 130, 7.2);
  drawCell(page, font, employee.level, 419, 230, 130, 7.2);
  drawCell(page, font, employee.department, 164, 245, 130, 7.2);
  drawCell(page, font, employee.employmentStatus, 419, 245, 130, 7.2);
  drawCell(page, font, formatGregorianDate(employee.startDate), 164, 260, 130, 7.2);

  drawMoneyCell(page, font, employee.salary, 204, 329, 82);
  drawMoneyCell(page, font, employee.positionAllowance + employee.livingAllowance, 204, 344, 82);
  drawCell(page, font, formatPdfMoney(employee.specialAllowance), 204, 359, 82, 7, "right");
  drawMoneyCell(page, font, employee.fuelAllowance, 204, 374, 82);
  drawMoneyCell(page, font, form.otherIncome, 204, 389, 82);
  drawMoneyCell(page, font, employee.salary + employee.positionAllowance + employee.livingAllowance + employee.specialAllowance + employee.fuelAllowance + numberValue(form.otherIncome), 204, 405, 82);

  variableRows.forEach((row, index) => {
    const top = 329 + index * 14.55;
    drawCell(page, font, row.month, 307, top, 75, 6.5, "center");
    drawCell(page, font, row.type, 385, top, 90, 6.2, "center");
    drawMoneyCell(page, font, row.amount, 481, top, 68);
  });
  drawMoneyCell(page, font, variableTotal, 481, 416, 68);
  drawMoneyCell(page, font, variableAverage, 481, 431, 68);

  const benefits = form.additionalBenefits || [];
  for (let index = 0; index < 8; index++) {
    const field = benefitFields[index];
    const benefitValue = field
      ? formatPdfMoney(employee[field])
      : benefits[index]?.value;
    // UI order goes down the left column, then down the right.
    const left = index < 4;
    const top = 504 + (index % 4) * 14.5;
    const x = left ? 190 : 446;
    drawCell(page, font, benefitValue, x, top, (left ? 295 : 550) - x, 6.2, "center");
  }

  drawCell(page, font, form.hrSignerName, 425, 675, 72, 7, "center");
  drawCell(page, font, formatGregorianDate(form.hrSignerDate), 413, 690, 86, 7, "center");

  drawCell(page, font, employee.company?.phone, 153, 750, 26, 4);
  drawCell(page, font, employee.company?.email, 191, 750, 30, 4);
  return pdf.save();
}


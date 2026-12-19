import { type PDFFont, type PDFPage } from "pdf-lib";
import { copyAllPages, embedAttachmentFont, loadTemplate } from "../pdfHelpers";
import { drawTopCheckbox, drawTopLines, drawTopText, formatGregorianDate, moneyText, numberValue } from "../pdfFormHelpers";
import type { ResignationEmployeeData, ResignationFormData } from "./types";

const TEMPLATE = "Resignation_Form.pdf";

function cell(page: PDFPage, font: PDFFont, value: unknown, x: number, top: number, width: number, size = 7.2, align: "left" | "center" | "right" = "left") {
  drawTopText(page, font, value, x, top, width, size, align);
}

function moneyCell(page: PDFPage, font: PDFFont, value: unknown, x: number, top: number, width: number) {
  cell(page, font, moneyText(value), x, top, width, 7, "right");
}

function drawHeader(page: PDFPage, font: PDFFont, employee: ResignationEmployeeData, managerName: string) {
  cell(page, font, employee.employeeCode, 98, 105, 69, 8, "center");
  cell(page, font, employee.employeeNameTh, 216, 105, 231, 8, "center");
  cell(page, font, employee.nickname, 476, 105, 71, 8, "center");
  cell(page, font, employee.position, 82, 136, 153, 8, "center");
  cell(page, font, employee.level, 259, 136, 42, 8, "center");
  cell(page, font, employee.branchCode, 324, 136, 48, 8, "center");
  cell(page, font, employee.department, 398, 136, 149, 8, "center");
  cell(page, font, employee.divisionUnit, 97, 167, 154, 8, "center");
  cell(page, font, managerName, 296, 167, 111, 8, "center");
  cell(page, font, formatGregorianDate(employee.startDate), 449, 167, 98, 8, "center");
}

const reasons = [
  "newJob", "betterSalary", "careerAdvancement", "careerChange",
  "jobRoleDissatisfaction", "workEnvironment", "relationshipIssues",
  "personalFamily", "furtherEducation", "health", "relocation", "ownBusiness", "other",
] as const;

export async function renderResignationForm(
  employee: ResignationEmployeeData,
  form: ResignationFormData,
  managerName: string,
): Promise<Uint8Array> {
  const source = await loadTemplate(TEMPLATE);
  const pdf = await copyAllPages(source);
  const pages = pdf.getPages();
  const font = await embedAttachmentFont(pdf);
  const page1 = pages[0];
  const page2 = pages[1];
  const page3 = pages[2];
  const selectedReasons = new Set(form.resignationReasons || []);
  const finalPay = form.finalPay;

  drawTopText(page1, font, formatGregorianDate(form.formDate), 477, 24, 70, 8, "center");
  drawHeader(page1, font, employee, managerName);
  function dateParts(date: string, top: number, xs: number[]) {
    formatGregorianDate(date).split("/").forEach((part, i) =>
      cell(page1, font, part, xs[i], top, i === 2 ? 26 : 21, 8, "center")
    );
  }
  dateParts(form.resignationEffectiveDate, 217, [370, 434, 483]);
  dateParts(form.lastWorkingDate, 235, [137, 199, 244]);
  dateParts(form.resignationEffectiveDate, 300, [393, 439, 482]);
  dateParts(form.lastWorkingDate, 318, [156, 217, 277]);
  (form.priorLeave || []).slice(0, 3).forEach((row, i) => {
    for (const [top, x, days] of [[270, 58 + i * 145, 144 + i * 145], [354, 57 + i * 153, 159 + i * 153]]) {
      cell(page1, font, row.type, x, top, 56, 7);
      cell(page1, font, row.days, days, top, 30, 7, "center");
    }
  });
  drawTopCheckbox(page1, font, form.resignationCompliance === "compliant", 64, 407, 6.5);
  drawTopCheckbox(page1, font, form.resignationCompliance === "not_compliant", 64, 422, 6.5);
  reasons.forEach((key, i) => drawTopCheckbox(page1, font, selectedReasons.has(key), 64, 461 + i * 15.25, 6.5));
  if (selectedReasons.has("other")) cell(page1, font, form.otherReason, 239, 642, 262, 7);
  drawTopLines(page1, font, form.additionalComments, 51, 679, 448, 8, 17.8, 3);

  const compensationFields = [
    [employee.salary, 92],
    [employee.positionAllowance, 193],
    [employee.livingAllowance, 295],
    [employee.specialAllowance, 418.5],
    [employee.fuelAllowance, 508.5],
  ] as const;
  for (const [amount, x] of compensationFields) {
    cell(page2, font, moneyText(amount), x, 107, 56, 7, "center");
  }
  cell(page2, font, finalPay.workingDays, 106, 131, 34, 7, "center");

  const payRows = [
    ["remainingPublicHolidayDays", "remainingPublicHolidayAmount"],
    ["remainingAnnualLeaveDays", "remainingAnnualLeaveAmount"],
    ["remainingOvertimeDays", "remainingOvertimeAmount"],
    ["otherRemainingDays", "otherRemainingAmount"],
  ] as const;
  payRows.forEach(([daysKey, amountKey], index) => {
    const top = 202 + index * 17.6;
    cell(page2, font, finalPay[daysKey], 260, top, 42, 7, "center");
    moneyCell(page2, font, finalPay[amountKey], 421, top, 77);
  });
  cell(page2, font, finalPay.otherIncomeDescription, 62, 289, 280, 7);
  moneyCell(page2, font, finalPay.otherIncomeAmount, 421, 272, 77);
  const totalIncome = employee.salary + employee.positionAllowance + employee.livingAllowance + employee.specialAllowance + employee.fuelAllowance + numberValue(finalPay.remainingPublicHolidayAmount) + numberValue(finalPay.remainingAnnualLeaveAmount) + numberValue(finalPay.remainingOvertimeAmount) + numberValue(finalPay.otherRemainingAmount) + numberValue(finalPay.otherIncomeAmount);
  moneyCell(page2, font, totalIncome, 432, 316, 68);
  cell(page2, font, finalPay.uniformQuantity, 118, 358, 47, 7, "center");
  moneyCell(page2, font, finalPay.uniformDeduction, 434, 358, 65);
  moneyCell(page2, font, finalPay.dormitoryFee, 434, 375.6, 65);
  moneyCell(page2, font, finalPay.socialSecurityContribution, 434, 393.2, 65);
  moneyCell(page2, font, finalPay.outstandingLoan, 434, 410.8, 65);
  cell(page2, font, finalPay.otherPendingDescription, 62, 446, 206, 7);
  moneyCell(page2, font, finalPay.otherPendingAmount, 434, 428.4, 65);
  const totalDeductions = numberValue(finalPay.uniformDeduction) + numberValue(finalPay.dormitoryFee) + numberValue(finalPay.socialSecurityContribution) + numberValue(finalPay.outstandingLoan) + numberValue(finalPay.otherPendingAmount);
  moneyCell(page2, font, totalDeductions, 435, 481, 63);
  moneyCell(page2, font, totalIncome - totalDeductions, 425, 516, 78);

  const checklistKeys = [
    "resignationApproved", "socialSecurityNotified", "managementInsuranceNotified", "removedFromPayroll", "personnelFileSeparated", "contractChecked", "providentFundNotified", "debtChecked", "assetChecked", "leaveBalanceChecked", "workCertificateIssued",
  ];
  checklistKeys.forEach((key, index) => {
    const row = form.checklist?.[key];
    const top = 160 + index * 40.55;
    drawTopCheckbox(page3, font, Boolean(row?.checked), 56.5, top, 6.5);
    cell(page3, font, formatGregorianDate(row?.date), 425, top - 2, 84, 7);
    cell(page3, font, row?.remark, 415, top + 13, 94, 7);
  });

  return pdf.save();
}


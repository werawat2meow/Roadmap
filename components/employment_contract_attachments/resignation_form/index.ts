import { type PDFFont, type PDFPage } from "pdf-lib";
import { copyAllPages, embedAttachmentFont, loadTemplate } from "../pdfHelpers";
import {
  drawTopCheckbox,
  drawTopLines,
  drawTopText,
  formatGregorianDate,
  moneyText,
  numberValue,
} from "../pdfFormHelpers";
import type { ResignationEmployeeData, ResignationFormData } from "./types";

const TEMPLATE = "Resignation_Form_Template.pdf";

function cell(
  page: PDFPage,
  font: PDFFont,
  value: unknown,
  x: number,
  top: number,
  width: number,
  size = 7.2,
  align: "left" | "center" | "right" = "left",
) {
  drawTopText(page, font, value, x, top, width, size, align);
}

function moneyCell(page: PDFPage, font: PDFFont, value: unknown, x: number, top: number, width: number) {
  cell(page, font, moneyText(value), x, top, width, 7, "right");
}

const reasons = [
  "newJob",
  "betterSalary",
  "careerAdvancement",
  "careerChange",
  "jobRoleDissatisfaction",
  "workEnvironment",
  "relationshipIssues",
  "personalFamily",
  "furtherEducation",
  "health",
  "relocation",
  "ownBusiness",
  "other",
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

  // Coordinates in points from the top-left of the A4 template.
  const employeeRows = [
    [employee.employeeNameTh, employee.nickname],
    [employee.employeeCode, formatGregorianDate(employee.startDate)],
    [employee.position, employee.level],
    [employee.companyName, employee.department],
    [employee.divisionUnit, managerName],
  ];
  employeeRows.forEach(([left, right], i) => {
    cell(page1, font, left, 127, 107 + i * 20, 166, 9);
    cell(page1, font, right, 382, 107 + i * 20, 166, 9);
  });
  const lastDay = formatGregorianDate(form.lastWorkingDate);
  cell(page1, font, formatGregorianDate(form.resignationEffectiveDate), 127, 252, 166, 9);
  cell(page1, font, lastDay, 382, 252, 166, 9);
  (form.priorLeave || []).slice(0, 3).forEach((row, i) => {
    cell(page1, font, row.type, 77, 307 + i * 13.3, 297, 8);
    cell(page1, font, row.days, 382, 307 + i * 13.3, 166, 8, "center");
  });
  reasons.forEach((key, i) =>
    drawTopCheckbox(page1, font, selectedReasons.has(key), i % 2 ? 306 : 51, 373.5 + Math.floor(i / 2) * 16.4, 6),
  );
  if (selectedReasons.has("other")) cell(page1, font, form.otherReason, 180, 470, 368, 8);
  drawTopLines(page1, font, form.additionalComments, 47, 509, 501, 8, 11, 3);
  drawTopCheckbox(page1, font, form.resignationCompliance === "compliant", 51, 572, 6);
  drawTopCheckbox(page1, font, form.resignationCompliance === "not_compliant", 306, 572, 6);

  for (const page of [page2, page3]) {
    cell(page, font, employee.employeeNameTh, 122, 90, 171, 9);
    cell(page, font, employee.employeeCode, 377, 90, 171, 9);
    cell(page, font, employee.position, 122, 110, 171, 9);
    cell(page, font, lastDay, 377, 110, 171, 9);
  }
  const { salary, positionAllowance, livingAllowance, specialAllowance, fuelAllowance } = employee;
  moneyCell(page2, font, salary, 141, 155, 68);
  moneyCell(page2, font, positionAllowance, 312, 155, 68);
  moneyCell(page2, font, livingAllowance, 482, 155, 67);
  moneyCell(page2, font, specialAllowance, 141, 175, 68);
  moneyCell(page2, font, fuelAllowance, 312, 175, 68);
  cell(page2, font, finalPay.workingDays, 482, 175, 67, 7, "center");

  const amount = (value: unknown, top: number) => moneyCell(page2, font, value, 417, top, 131);
  const basePay = salary + positionAllowance + livingAllowance + specialAllowance + fuelAllowance;
  amount(basePay, 236);
  const payRows = [
    ["remainingPublicHolidayDays", "remainingPublicHolidayAmount"],
    ["remainingAnnualLeaveDays", "remainingAnnualLeaveAmount"],
    ["remainingOvertimeDays", "remainingOvertimeAmount"],
    ["otherRemainingDays", "otherRemainingAmount"],
  ] as const;
  payRows.forEach(([daysKey, amountKey], index) => {
    const top = 249.5 + index * 13.3;
    cell(page2, font, finalPay[daysKey], 307, top, 102, 7, "center");
    amount(finalPay[amountKey], top);
  });
  cell(page2, font, finalPay.otherIncomeDescription, 95, 312, 203, 7);
  amount(finalPay.otherIncomeAmount, 307);
  const totalIncome =
    basePay +
    numberValue(finalPay.remainingPublicHolidayAmount) +
    numberValue(finalPay.remainingAnnualLeaveAmount) +
    numberValue(finalPay.remainingOvertimeAmount) +
    numberValue(finalPay.otherRemainingAmount) +
    numberValue(finalPay.otherIncomeAmount);
  amount(totalIncome, 326);
  cell(page2, font, finalPay.uniformQuantity, 307, 383, 102, 7, "center");
  amount(finalPay.uniformDeduction, 383);
  amount(finalPay.dormitoryFee, 396.5);
  amount(finalPay.socialSecurityContribution, 410);
  amount(finalPay.outstandingLoan, 423);
  cell(page2, font, finalPay.otherPendingDescription, 95, 447, 203, 7);
  amount(finalPay.otherPendingAmount, 442);
  const totalDeductions =
    numberValue(finalPay.uniformDeduction) +
    numberValue(finalPay.dormitoryFee) +
    numberValue(finalPay.socialSecurityContribution) +
    numberValue(finalPay.outstandingLoan) +
    numberValue(finalPay.otherPendingAmount);
  amount(totalDeductions, 460);
  amount(totalIncome - totalDeductions, 480);

  const checklistKeys = [
    "resignationApproved",
    "socialSecurityNotified",
    "managementInsuranceNotified",
    "removedFromPayroll",
    "personnelFileSeparated",
    "contractChecked",
    "providentFundNotified",
    "debtChecked",
    "assetChecked",
    "leaveBalanceChecked",
    "workCertificateIssued",
  ];
  checklistKeys.forEach((key, index) => {
    const row = form.checklist?.[key];
    const top = 177 + index * 21.1;
    drawTopCheckbox(page3, font, Boolean(row?.checked), 317.6, top, 6);
    cell(page3, font, formatGregorianDate(row?.date), 346, top - 2, 89, 8, "center");
    cell(page3, font, row?.remark, 442, top - 2, 106, 8);
  });

  return pdf.save();
}

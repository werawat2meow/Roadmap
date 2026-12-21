import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { drawCellText, formatPdfMoney, VALUE_PADDING, type CellRect } from "@/components/employment_contract_attachments/pdfCells";
import { replaceTemplateRuns } from "@/components/employment_contract_attachments/templateText";

import type { EmployerSignatureType } from "@/app/recruitment/components/pdf/employment-contract/types";
import type { EmploymentAttachmentKey } from "@/components/employment_contract_attachments/types";
import { drawCompanyLogo, formatDocumentDate, splitDocumentDate } from "@/components/employment_contract_attachments/pdfHelpers";
import type { ContractSigner, EmploymentContractData } from "./types";
import {
  numberToEnglishBahtText,
  numberToThaiBahtText,
  type ContractNumericValue,
} from "./formatContractData";

type CompensationExtras = Partial<Record<"livingAllowance" | "fuelAllowance" | "businessRate" | "otherAllowance", number>>;

type TemplateData = EmploymentContractData & {
  company: EmploymentContractData["company"] & { taxId?: string | null; phone?: string | null };
  employee: EmploymentContractData["employee"] & { nationality?: string | null; idOrPassport?: string | null; phone?: string | null };
};

const BLACK = rgb(0.08, 0.08, 0.08);
const TEMPLATE_PATH = path.join(process.cwd(), "app", "doc_template", "Emp_Contract_119_Template.pdf");
const FONT_PATH = path.join(process.cwd(), "public", "fonts", "BaiJamjuree-Regular.ttf");

function text(value: unknown): string { return String(value ?? "").trim(); }

function formatTotalCompensation(value: EmploymentContractData["employee"]["totalSalary"]): string {
  const amount = formatPdfMoney(value);
  if (!amount) return "";
  const english = numberToEnglishBahtText(value).replace(/ only$/i, "");
  return `${amount} บาท / ${numberToThaiBahtText(value)} / ${english.charAt(0).toUpperCase()}${english.slice(1)}`;
}

function drawPlainText(
  page: PDFPage,
  font: PDFFont,
  value: unknown,
  x: number,
  y: number,
  maxWidth: number,
  fontSize: number,
): void {
  const content = text(value);
  if (!content) return;
  page.drawText(content, { x, y, size: Math.min(fontSize, maxWidth / font.widthOfTextAtSize(content, 1)), font, color: BLACK });
}

function drawSegmentedDate(page: PDFPage, font: PDFFont, date: [string, string, string]): void {
  // Page 4 slot centers in PDF points, measured from the left edge.
  const centers = [164.5, 181, 200.4];
  const size = 6.5;
  date.forEach((part, index) => {
    const left = centers[index] - font.widthOfTextAtSize(part, size) / 2;
    for (const offset of [0, 255]) {
      page.drawText(part, { x: left + offset, y: 318, size, font, color: BLACK });
    }
  });
}

const PAGE_ONE_CELLS = {
  contractNo: { x: 145, y: 725, width: 152, height: 27 },
  contractDate: { x: 400, y: 725, width: 153, height: 27 },
  companyName: { x: 145, y: 672, width: 408, height: 27 },
  companyAddress: { x: 145, y: 645, width: 408, height: 27 },
  taxId: { x: 145, y: 618, width: 160, height: 27 },
  companyPhone: { x: 400, y: 618, width: 153, height: 27 },
  signerName: { x: 145, y: 591, width: 160, height: 27 },
  signerPosition: { x: 400, y: 591, width: 153, height: 27 },
  employeeNameTh: { x: 156, y: 538, width: 149, height: 27 },
  nickname: { x: 400, y: 538, width: 153, height: 27 },
  employeeNameEn: { x: 156, y: 511, width: 149, height: 27 },
  nationality: { x: 400, y: 511, width: 153, height: 27 },
  idOrPassport: { x: 156, y: 484, width: 149, height: 27 },
  employeePhone: { x: 400, y: 484, width: 153, height: 27 },
  employeeAddress: { x: 156, y: 457, width: 397, height: 27 },
  position: { x: 156, y: 404, width: 142, height: 27 },
  level: { x: 400, y: 404, width: 153, height: 27 },
  department: { x: 156, y: 377, width: 142, height: 27 },
  divisionUnit: { x: 400, y: 377, width: 153, height: 27 },
  startDate: { x: 156, y: 350, width: 142, height: 27 },
  endDate: { x: 400, y: 350, width: 153, height: 27 },
  salary: { x: 134, y: 270, width: 71, height: 27 },
  positionAllowance: { x: 321, y: 270, width: 71, height: 27 },
  livingAllowance: { x: 483, y: 270, width: 70, height: 27 },
  fuelAllowance: { x: 134, y: 243, width: 71, height: 27 },
  businessRate: { x: 321, y: 243, width: 71, height: 27 },
  otherAllowance: { x: 483, y: 243, width: 70, height: 27 },
  total: { x: 134, y: 216, width: 419, height: 27 },
} satisfies Record<string, CellRect>;

function drawSignatureName(page: PDFPage, font: PDFFont, value: unknown, centerX: number): void {
  const content = text(value).replace(/\s+/g, " ");
  if (!content) return;
  // Page 4 has 76 pt dotted lines inside the printed parentheses.
  const size = Math.min(7.5, 74 / font.widthOfTextAtSize(content, 1));
  const x = centerX - font.widthOfTextAtSize(content, size) / 2;
  page.drawText(content, { x, y: 356, size, font, color: BLACK });
}

function drawContractNoHeader(page: PDFPage, font: PDFFont, contractNo: unknown): void {
  drawPlainText(page, font, contractNo, 513, 800, 40, 5.5);
}

function fullName(prefix: string | null | undefined, first: string | null | undefined, last: string | null | undefined): string {
  return [prefix, first, last].map(text).filter(Boolean).join(" ");
}

async function drawTemplateFields(
  pdf: PDFDocument,
  font: PDFFont,
  data: TemplateData,
  signer: ContractSigner,
  attachmentKeys: readonly EmploymentAttachmentKey[],
  extras: CompensationExtras,
): Promise<void> {
  const [first, second, , last] = pdf.getPages();
  const contractDate = formatDocumentDate(data.contract.contractDateTH, "numeric");
  // Use the same encoded ค.ศ. and C.E. as the start/end labels.
  replaceTemplateRuns(first, [
    ["<0003000B>10<00A1>-4<001100AB>", "<0003000B>10<0087>-4<001100AB>"],
    ["(te)7( \\()-4(B)3(.E)", "(te)7( \\()-4(C)3(.E)"],
  ]);

  for (const page of pdf.getPages().slice(0, 4)) {
    drawContractNoHeader(page, font, data.contract.contractNo);
  }

  drawCellText({ page: first, font, value: data.contract.contractNo, cell: PAGE_ONE_CELLS.contractNo, fontSize: 8 });
  drawCellText({ page: first, font, value: contractDate, cell: PAGE_ONE_CELLS.contractDate, fontSize: 7.5 });
  drawCellText({ page: first, font, value: [data.company.nameTH, data.company.nameEN].filter(Boolean).join("\n"), cell: PAGE_ONE_CELLS.companyName, fontSize: 8, horizontalAlign: "left", paddingLeft: VALUE_PADDING, lineHeight: 12 });
  drawCellText({ page: first, font, value: [data.company.addressTH, data.company.addressEN].filter(Boolean).join("\n"), lineHeight: 11, cell: PAGE_ONE_CELLS.companyAddress, fontSize: 7.2, horizontalAlign: "left", paddingLeft: VALUE_PADDING });
  drawCellText({ page: first, font, value: data.company.taxId, cell: PAGE_ONE_CELLS.taxId, fontSize: 7.5 });
  drawCellText({ page: first, font, value: data.company.phone, cell: PAGE_ONE_CELLS.companyPhone, fontSize: 7.5 });
  drawCellText({ page: first, font, value: signer.nameTH, cell: PAGE_ONE_CELLS.signerName, fontSize: 7.5 });
  drawCellText({ page: first, font, value: signer.positionTH, cell: PAGE_ONE_CELLS.signerPosition, fontSize: 7.5 });

  drawCellText({ page: first, font, value: fullName(data.employee.prefixTH, data.employee.firstNameTH, data.employee.lastNameTH), cell: PAGE_ONE_CELLS.employeeNameTh, fontSize: 7.5 });
  drawCellText({ page: first, font, value: data.employee.nicknameTH, cell: PAGE_ONE_CELLS.nickname, fontSize: 7.5 });
  const englishName = fullName(null, data.employee.firstNameEN, data.employee.lastNameEN);
  if (englishName && !/[ก-๛]/.test(englishName)) {
    drawCellText({ page: first, font, value: fullName(data.employee.prefixEN, data.employee.firstNameEN, data.employee.lastNameEN), cell: PAGE_ONE_CELLS.employeeNameEn, fontSize: 7.2 });
  }
  drawCellText({ page: first, font, value: data.employee.nationality, cell: PAGE_ONE_CELLS.nationality, fontSize: 7.2 });
  drawCellText({ page: first, font, value: data.employee.idOrPassport, cell: PAGE_ONE_CELLS.idOrPassport, fontSize: 7.2 });
  drawCellText({ page: first, font, value: data.employee.phone, cell: PAGE_ONE_CELLS.employeePhone, fontSize: 7.2 });
  drawCellText({ page: first, font, value: data.employee.addressTH, cell: PAGE_ONE_CELLS.employeeAddress, fontSize: 7.1, horizontalAlign: "left", paddingLeft: VALUE_PADDING });

  drawCellText({ page: first, font, value: data.employee.positionTH, cell: PAGE_ONE_CELLS.position, fontSize: 7.5 });
  drawCellText({ page: first, font, value: data.employee.level, cell: PAGE_ONE_CELLS.level, fontSize: 7.5 });
  drawCellText({ page: first, font, value: data.employee.departmentTH, cell: PAGE_ONE_CELLS.department, fontSize: 7.5 });
  drawCellText({ page: first, font, value: data.employee.divisionTH, cell: PAGE_ONE_CELLS.divisionUnit, fontSize: 7.5 });
  drawCellText({ page: first, font, value: formatDocumentDate(data.contract.startDateTH, "numeric"), cell: PAGE_ONE_CELLS.startDate, fontSize: 7.2 });
  drawCellText({ page: first, font, value: formatDocumentDate(data.contract.endDateTH, "numeric"), cell: PAGE_ONE_CELLS.endDate, fontSize: 7.2 });

  drawCellText({ page: first, font, value: formatPdfMoney(data.employee.salary), cell: PAGE_ONE_CELLS.salary, fontSize: 7.5, horizontalAlign: "left", paddingLeft: VALUE_PADDING });
  drawCellText({ page: first, font, value: formatPdfMoney(data.employee.positionAllowance), cell: PAGE_ONE_CELLS.positionAllowance, fontSize: 7.5, horizontalAlign: "left", paddingLeft: VALUE_PADDING });
  for (const key of ["livingAllowance", "fuelAllowance", "businessRate", "otherAllowance"] as const) {
    if (extras[key] == null) continue;
    drawCellText({ page: first, font, value: formatPdfMoney(extras[key]), cell: PAGE_ONE_CELLS[key], fontSize: 7.5, horizontalAlign: "left", paddingLeft: VALUE_PADDING });
  }
  drawCellText({ page: first, font, value: formatTotalCompensation(data.employee.totalSalary), cell: PAGE_ONE_CELLS.total, fontSize: 6.5, horizontalAlign: "left", paddingLeft: VALUE_PADDING, maxLines: 1 });

  await drawCompanyLogo(pdf, first, data.company.logo, 48, 754, 75, 36);

  // Checkbox centres in the four printed rows, measured from the PDF bottom.
  const rows: EmploymentAttachmentKey[][] = [
    ["welfare_notice", "internal_management_authority"],
    ["business_agreement_letter", "work_permit_deposit_letter"],
    ["special_compensation_letter", "income_tax_allowance"],
    ["driving_accident", "restaurant_staff_trip"],
  ];
  rows.forEach((row, index) => row.forEach((key, column) => {
    if (!attachmentKeys.includes(key)) return;
    const x = column ? 309.3 : 54.2;
    const y = 758 - index * 25.5;
    const corner = { x: x - 0.5, y: y - 1.8 };
    second.drawLine({ start: { x: x - 2.2, y }, end: corner, thickness: 0.9, color: BLACK });
    second.drawLine({ start: corner, end: { x: x + 2.2, y: y + 2 }, thickness: 0.9, color: BLACK });
  }));

  drawSignatureName(last, font, signer.nameTH, 170);
  drawSignatureName(last, font, fullName(data.employee.prefixTH, data.employee.firstNameTH, data.employee.lastNameTH), 425);
  drawSegmentedDate(last, font, splitDocumentDate(data.contract.contractDateTH));
}

export async function renderEmployment119TemplatePdf(
  data: EmploymentContractData,
  signer: ContractSigner,
  _signatureType: EmployerSignatureType,
  attachmentKeys: readonly EmploymentAttachmentKey[] = [],
  extras: CompensationExtras = {},
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(await readFile(TEMPLATE_PATH));
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await readFile(FONT_PATH), { subset: true });
  await drawTemplateFields(pdf, font, data as TemplateData, signer, attachmentKeys, extras);
  return pdf.save();
}

import { copySinglePage, splitDocumentDate, embedAttachmentFont, formatDocumentDate, loadTemplate, value } from "../pdfHelpers";
import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "../types";

import { drawTopText } from "../pdfFormHelpers";

const TEMPLATE = "Driver_Conduct_Template.pdf";

export async function renderDrivingAccident(input: EmploymentAttachmentInput): Promise<RenderedEmploymentAttachment> {
  const source = await loadTemplate(TEMPLATE);
  const pdf = await copySinglePage(source, 0);
  const page = pdf.getPages()[0];
  const font = await embedAttachmentFont(pdf);
  const field = (raw: unknown, x: number, top: number, width: number, size = 8, align: "left" | "center" = "left") => {
    const content = value(raw).replace(/\s+/g, " ");
    drawTopText(page, font, content, x, top, width, size, align);
  };

  field(input.employeeNameTh, 145, 110, 145);
  field(input.employeeCode, 430, 110, 110);
  field(input.position, 145, 130, 145);
  field(input.department, 430, 130, 110);
  field(input.companyNameTh, 145, 150, 147);
  field(formatDocumentDate(input.issueDate || input.contractDate, "numeric"), 430, 150, 110);

  // The template keeps the printed signature labels and lines. Only the names are added.
  field(input.employeeNameTh, 138, 668, 65, 7.5, "center");
  field(input.briefedByName, 393, 668, 65, 7.5, "center");
  const date = splitDocumentDate(input.issueDate || input.contractDate);
  for (const offset of [0, 255.1]) {
    field(date[0], 162 + offset, 714, 11, 6, "center");
    field(date[1], 179 + offset, 714, 11, 6, "center");
    field(date[2], 196 + offset, 714, 15, 6, "center");
  }

  return { key: "driving_accident", filename: `Driver-Conduct-${value(input.employeeCode) || "employee"}.pdf`, buffer: await pdf.save() };
}

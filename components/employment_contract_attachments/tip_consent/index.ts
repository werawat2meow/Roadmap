import { copySinglePage, splitDocumentDate, embedAttachmentFont, formatDocumentDate, loadTemplate, value } from "../pdfHelpers";
import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "../types";

import { drawTopText } from "../pdfFormHelpers";

const TEMPLATE = "Tip_Consent_Template.pdf";

export async function renderTipConsent(input: EmploymentAttachmentInput): Promise<RenderedEmploymentAttachment> {
  const source = await loadTemplate(TEMPLATE);
  const pdf = await copySinglePage(source, 0);
  const page = pdf.getPages()[0];
  const font = await embedAttachmentFont(pdf);
  const field = (raw: unknown, x: number, top: number, width: number, size = 8, align: "left" | "center" = "left") => {
    const content = value(raw).replace(/\s+/g, " ");
    drawTopText(page, font, content, x, top, width, size, align);
  };

  field(input.companyNameTh, 145, 108, 147, 8, "left");
  field(formatDocumentDate(input.issueDate || input.contractDate, "numeric"), 430, 108, 100, 8, "left");
  field(input.employeeNameTh, 145, 130, 147);
  field(input.employeeCode, 430, 130, 110);
  field(input.position, 145, 150, 110);
  field([input.level, input.department].filter(Boolean).join(" / "), 430, 150, 110);

  field(input.employeeNameTh, 50, 480, 150, 7.5, "center");
  field(input.witnessOneName, 220, 480, 150, 7.5, "center");
  field(input.witnessTwoName, 405, 480, 120, 7.5, "center");
  const date = splitDocumentDate(input.issueDate || input.contractDate);
  for (const offset of [0, 170.1, 340.2]) {
    field(date[0], 122 + offset, 519, 9, 5.6, "center");
    field(date[1], 135.5 + offset, 519, 9, 5.6, "center");
    field(date[2], 149 + offset, 519, 12, 5.6, "center");
  }

  return { key: "restaurant_staff_trip", filename: `Tip-Consent-${value(input.employeeCode) || "employee"}.pdf`, buffer: await pdf.save() };
}

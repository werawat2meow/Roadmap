import { copyAllPages, drawAttachmentText, embedAttachmentFont, formatDocumentDate, loadTemplate, value } from "../pdfHelpers";
import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "../types";

export async function renderOrientationAcknowledgement(
  input: EmploymentAttachmentInput,
): Promise<RenderedEmploymentAttachment> {
  const pdf = await copyAllPages(await loadTemplate("Check_List_Orientation_Template.pdf"));
  const font = await embedAttachmentFont(pdf);
  const [page, acknowledgement] = pdf.getPages();

  function field(raw: unknown, x: number, y: number) {
    const content = value(raw).replace(/\s+/g, " ");
    if (!content) return;
    const size = Math.min(8, 143 / font.widthOfTextAtSize(content, 1));
    drawAttachmentText(page, font, content, x, y, size, 144, "center");
  }

  const left = 149.5;
  const right = 397.5;
  field(input.employeeNameTh, left, 715);
  field(input.employeeCode, right, 715);
  field(input.position, left, 693);
  field(input.level, right, 693);
  field([input.department, input.divisionUnit].filter(Boolean).join(" / "), left, 671);
  field(input.companyNameTh, right, 671);
  if (value(input.startDate)) field(formatDocumentDate(input.startDate, "numeric"), left, 649);
  if (input.orientationDate) field(formatDocumentDate(input.orientationDate, "numeric"), right, 649);
  const venue = value(input.orientationLocation);
  if (venue) {
    const size = Math.min(8, 390 / font.widthOfTextAtSize(venue, 1));
    drawAttachmentText(page, font, venue, left, 626, size, 392, "center");
  }

  // Print names only. The signature and acknowledgement lines stay empty.
  for (const [center, name] of [[167, input.employeeNameTh], [413.5, input.orientationPresenter]] as const) {
    const content = value(name).replace(/\s+/g, " ");
    if (!content) continue;
    const size = Math.min(7.5, 112 / font.widthOfTextAtSize(content, 1));
    drawAttachmentText(acknowledgement, font, content, center - 57, 100.5, size, 114, "center");
  }

  return {
    key: "orientation_acknowledgement",
    filename: `Orientation-${value(input.employeeCode) || "employee"}.pdf`,
    buffer: await pdf.save(),
  };
}

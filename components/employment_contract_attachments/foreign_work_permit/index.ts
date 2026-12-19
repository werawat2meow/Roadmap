import { rgb } from "pdf-lib";
import { copyAllPages, drawAttachmentText, drawCompanyLogo, embedAttachmentFont, formatDocumentDate, loadTemplate, value } from "../pdfHelpers";
import { drawCellText } from "../pdfCells";
import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "../types";

export async function renderForeignWorkPermit(input: EmploymentAttachmentInput): Promise<RenderedEmploymentAttachment> {
  const pdf = await copyAllPages(await loadTemplate("WP.pdf"));
  const font = await embedAttachmentFont(pdf);
  const [page] = pdf.getPages();

  // WP.pdf uses the same company header area as the other employment attachments.
  // Hide the logo/company text embedded in the template before drawing the employee's company.
  page.drawRectangle({
    x: 38,
    y: 750,
    width: 525,
    height: 58,
    color: rgb(1, 1, 1),
  });
  page.drawLine({
    start: { x: 44, y: 756 },
    end: { x: 553, y: 756 },
    thickness: 0.8,
    color: rgb(0.58, 0.39, 0.08),
  });
  await drawCompanyLogo(pdf, page, input.companyLogo, 44, 757, 52, 48);
  const companyHeader = [input.companyNameEn, input.companyNameTh, input.companyAddressTh]
    .map(value)
    .filter(Boolean);
  companyHeader.forEach((line, index) => {
    drawAttachmentText(page, font, line, 103, 790 - index * 12, 7, 445);
  });

  // Coordinates are PDF points in the original WP.pdf table, independent of viewer zoom.
  function field(value: unknown, x: number, y: number, width: number, height = 26) {
    drawCellText({ page, font, value, cell: { x, y, width, height }, fontSize: 7.5,
      horizontalAlign: "left", paddingLeft: 4, paddingRight: 4, maxLines: 2, lineHeight: 10 });
  }
  field(input.contractNo, 153, 640, 145);
  field(input.contractDate ? formatDocumentDate(input.contractDate, "numeric") : "", 408, 640, 145);
  field([input.companyNameTh, input.companyNameEn].filter(Boolean).join(" / "), 153, 588, 400);
  field(input.companyAddressTh, 153, 561, 400);
  field(input.signerName, 153, 535, 145);
  field(input.signerPosition, 408, 535, 145);
  field([input.employeeNameTh, input.employeeNameEn].filter(Boolean).join(" / "), 153, 483, 145);
  field(input.nickname, 408, 483, 145);
  field(input.nationality, 153, 457, 145);
  field(input.idOrPassport, 408, 457, 145);
  field(input.employeeAddressTh, 153, 431, 400);
  // Deposit amounts, installment schedule and handwritten signatures remain blank.
  return { key: "foreign_work_permit", filename: "Foreign-Work-Permit.pdf", buffer: await pdf.save() };
}

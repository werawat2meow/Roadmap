import { rgb } from "pdf-lib";
import { copyAllPages, drawCompanyLogo, embedAttachmentFont, formatDocumentDate, loadTemplate } from "../pdfHelpers";
import { drawCellText } from "../pdfCells";
import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "../types";

export async function renderForeignWorkPermit(input: EmploymentAttachmentInput): Promise<RenderedEmploymentAttachment> {
  const pdf = await copyAllPages(await loadTemplate("WP.pdf"));
  const font = await embedAttachmentFont(pdf);
  const [page] = pdf.getPages();

  // Replace only the company logo printed in the template. The HR logo and the
  // rest of the current template header remain unchanged.
  page.drawRectangle({
    x: 42.48,
    y: 739.66,
    width: 62.54,
    height: 44.78,
    color: rgb(1, 1, 1),
  });
  await drawCompanyLogo(pdf, page, input.companyLogo, 42.48, 739.66, 62.54, 44.78);

  // Coordinates are PDF points in the original WP.pdf table, independent of viewer zoom.
  function field(value: unknown, x: number, y: number, width: number, height = 26) {
    drawCellText({ page, font, value, cell: { x, y, width, height }, fontSize: 7.5,
      horizontalAlign: "left", paddingLeft: 4, paddingRight: 4, maxLines: 2, lineHeight: 10 });
  }
  field(input.contractNo, 153.02, 624.82, 144.5, 21.24);
  field(input.contractDate ? formatDocumentDate(input.contractDate, "numeric") : "", 408.07, 624.82, 144.5, 21.24);
  field([input.companyNameTh, input.companyNameEn].filter(Boolean).join(" / "), 153.02, 573.1, 399.55, 21.24);
  field(input.companyAddressTh, 153.02, 546.31, 399.55, 21.26);
  field(input.signerName, 153.02, 519.55, 144.5, 21.24);
  field(input.signerPosition, 408.07, 519.55, 144.5, 21.24);
  field([input.employeeNameTh, input.employeeNameEn].filter(Boolean).join(" / "), 153.02, 467.83, 144.5, 21.24);
  field(input.nickname, 408.07, 467.83, 144.5, 21.24);
  field(input.nationality, 153.02, 442.51, 144.5, 19.92);
  field(input.idOrPassport, 408.07, 442.51, 144.5, 19.92);
  field(input.employeeAddressTh, 153.02, 415.75, 399.55, 21.24);
  // Deposit amounts, installment schedule and handwritten signatures remain blank.
  return { key: "foreign_work_permit", filename: "Foreign-Work-Permit.pdf", buffer: await pdf.save() };
}

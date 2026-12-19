import type { PDFDocument } from "pdf-lib";
import { drawCellText, formatPdfMoney, VALUE_PADDING } from "./pdfCells";
import { replaceTemplateRuns } from "./templateText";

import { copyAllPages, drawAttachmentText, drawCompanyLogo, embedAttachmentFont, formatDocumentDate, loadTemplate, splitDocumentDate, value } from "./pdfHelpers";
import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "./types";

export async function renderBusinessAgreementLetter(
  input: EmploymentAttachmentInput,
): Promise<RenderedEmploymentAttachment> {
  const source = await loadTemplate("Business_Protection_Addendum_Template.pdf");
  const pdf: PDFDocument = await copyAllPages(source);
  const font = await embedAttachmentFont(pdf);
  const [first, second] = pdf.getPages();

  // Only the two non-compete durations in this template are zero placeholders.
  const durationPoints = [[332.95, 241.97], [429.19, 209.81]] as const;
  replaceTemplateRuns(first, durationPoints.map(([x, y]) => {
    const prefix = `${x} ${y} Tm\r\n0.549 0.616 0.769 rg\r\n0.549 0.616 0.769 RG\r\n`;
    return [prefix + "[(0)] TJ", prefix + "[] TJ"];
  }));
  for (const [x, y] of durationPoints) {
    drawAttachmentText(first, font, "5", x, y, 5.8);
  }

  await drawCompanyLogo(pdf, first, input.companyLogo, 44, 757, 52, 48);
  const addressEn = value(input.companyAddressEn);
  const header = [input.companyNameEn, input.companyNameTh, input.companyAddressTh,
    /[ก-๛]/.test(addressEn) ? "" : addressEn].map(value).filter(Boolean);
  header.forEach((line, index) => {
    drawCellText({
      page: first, font, value: line, horizontalAlign: "left",
      cell: { x: 103, y: 775 + ((header.length - 1) / 2 - index) * 12, width: 445, height: 12 },
      fontSize: 7, maxLines: 1,
    });
  });

  function cell(content: unknown, x: number, bottom: number, width: number, height: number, left = false) {
    drawCellText({
      page: first, font, value: content, cell: { x, y: bottom, width, height },
      fontSize: 7.5, horizontalAlign: left ? "left" : "center",
      paddingLeft: VALUE_PADDING, paddingRight: VALUE_PADDING, lineHeight: 10.5, maxLines: 2,
    });
  }
  cell(input.contractNo, 153, 640, 145, 26);
  cell(formatDocumentDate(input.contractDate, "numeric"), 408, 640, 145, 26);
  cell([input.companyNameTh, input.companyNameEn].filter(Boolean).join("\n"), 153, 589, 400, 26, true);
  cell(input.companyAddressTh, 153, 563, 400, 26, true);
  cell(input.signerName, 153, 537, 145, 26);
  cell(input.signerPosition, 408, 537, 145, 26);
  cell(input.employeeNameTh, 153, 486.5, 145, 26);
  cell(input.nickname, 408, 486.5, 145, 26);
  cell(input.employeeAddressTh, 153, 460.5, 400, 26, true);
  if (input.businessRate !== undefined) {
    cell(formatPdfMoney(input.businessRate), 153, 410, 145, 26);
    cell(input.businessRateWords, 153, 384, 400, 26, true);
  }

  if (second) {
    // The two printed signature blocks are 255 pt apart.
    const [day, month, year] = splitDocumentDate(input.contractDate);
    for (const [offset, name] of [[0, input.signerName], [255, input.employeeNameTh]] as const) {
      const content = value(name).replace(/\s+/g, " ");
      if (content) {
        const size = Math.min(7.5, 74 / font.widthOfTextAtSize(content, 1));
        drawAttachmentText(second, font, content, 133 + offset, 486.5, size, 74, "center");
      }
      drawAttachmentText(second, font, day, 159.7 + offset, 446.5, 6.5, 11, "center");
      drawAttachmentText(second, font, month, 176.3 + offset, 446.5, 6.5, 11, "center");
      drawAttachmentText(second, font, year, 192.5 + offset, 446.5, 6.5, 16, "center");
    }
  }

  return {
    key: "business_agreement_letter",
    filename: `Business-Agreement-${value(input.employeeCode) || "employee"}.pdf`,
    buffer: await pdf.save(),
  };
}


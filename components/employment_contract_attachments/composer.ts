import { PDFDocument } from "pdf-lib";

import type { RenderedEmploymentAttachment } from "./types";

export async function mergeEmploymentContractPdfs(
  contractBuffer: Uint8Array,
  attachments: readonly RenderedEmploymentAttachment[],
): Promise<Uint8Array> {
  const output = await PDFDocument.load(contractBuffer);

  for (const attachment of attachments) {
    const source = await PDFDocument.load(attachment.buffer);
    const pages = await output.copyPages(source, source.getPageIndices());
    pages.forEach((page) => output.addPage(page));
  }

  return output.save();
}


import { decodePDFRawStream, PDFArray, PDFName, PDFRawStream, type PDFPage } from "pdf-lib";

// Edit only the marked text runs in the loaded copy. A changed template must
// be reviewed before exporting a potentially inconsistent contract.
export function replaceTemplateRuns(page: PDFPage, replacements: [string, string][]) {
  const contents = page.node.Contents();
  const context = page.doc.context;
  const streams = contents instanceof PDFArray ? contents.asArray() : [contents];
  const found = replacements.map(() => 0);
  const updated = streams.map(ref => {
    const stream = context.lookup(ref);
    if (!(stream instanceof PDFRawStream)) throw new Error("Unsupported PDF template stream");
    const original = Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");
    let content = original;
    replacements.forEach(([from, to], index) => {
      content = content.replaceAll(from, () => {
        found[index]++;
        return to;
      });
    });
    return content === original ? ref : context.register(context.flateStream(Buffer.from(content, "latin1")));
  });
  if (found.some(count => count !== 1)) throw new Error("กรุณาตรวจสอบข้อความใน PDF template ที่เปลี่ยนไป");
  page.node.set(PDFName.of("Contents"), context.obj(updated));
}

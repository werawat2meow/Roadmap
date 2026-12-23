import { rgb } from "pdf-lib";
import { loadTemplate, embedAttachmentFont } from "../employment_contract_attachments/pdfHelpers";
import { sections, type CheckValues } from "./documentCheckFields";

export async function renderDocumentCheck(values: CheckValues) {
  const pdf = await loadTemplate("REQUISITION.pdf");
  const page = pdf.getPage(0);
  const font = await embedAttachmentFont(pdf);
  const color = rgb(0.07, 0.25, 0.62);
  const point = (x: number, y: number) => ({ x: x * 0.75, y: page.getHeight() - y * 0.75 });
  function tick(x: number, y: number) {
    const middle = point(x + 4, y - 2);
    page.drawLine({ start: point(x + 1, y - 5), end: middle, color, thickness: 1.2 });
    page.drawLine({ start: middle, end: point(x + 10, y - 10), color, thickness: 1.2 });
  }
  function write(value: string, x: number, y: number, width: number) {
    const text = value.replace(/\s+/g, " ").trim();
    if (!text) return;
    const size = Math.min(y < 300 ? 9 : 8, (width - 3) * 0.75 / font.widthOfTextAtSize(text, 1));
    page.drawText(text, { ...point(x + 2, y - 2), size, font, color });
  }
  for (const { fields } of sections) {
    for (const field of fields) {
      const { key, type, x, y, width } = field;
      const value = values[key];
      if (!value) continue;
      if (type === "check") tick(x, y);
      if (type === "select") {
        const selected = field.options?.find(([label]) => label === value);
        if (selected) tick(selected[1], selected[2]);
      }
      if (type === "text") write(value, x, y, width);
      if (type === "date") {
        const [year, month, day] = value.split("-");
        if (key === "photo") write([day, month, year].join("/"), x, y, 114);
        else {
          const step = key === "start" ? 26 : 23;
          write(day, x, y, 18);
          write(month, x + step, y, 18);
          write(year, x + step * 2, y, 29);
        }
      }
    }
  }
  pdf.setTitle("ตรวจสอบเอกสารพนักงานต่างชาติ");
  return pdf.save();
}

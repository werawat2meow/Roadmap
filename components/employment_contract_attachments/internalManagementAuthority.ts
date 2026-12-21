import sharp from "sharp";
import { splitDocumentDate, copyAllPages, embedAttachmentFont, loadTemplate } from "./pdfHelpers";
import { drawTopCheckbox, drawTopText, formatGregorianDate } from "./pdfFormHelpers";
import { canDelegate, departments, groups, validForm, type AuthorityForm } from "./internal_management_authority/model";
import type { RenderedEmploymentAttachment } from "./types";

export type AuthorityEmployee = {
  name: string;
  position: string;
  level: string;
  department: string;
  photoPath?: string | null;
};

async function profilePhoto(path?: string | null) {
  if (!path || !/^Employees\/[\w.-]+$/i.test(path) || !process.env.DO_SPACES_ENDPOINT) return;
  const url = [process.env.DO_SPACES_ENDPOINT, process.env.DO_SPACES_BUCKET, path].join("/");
  try {
    const result = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(5000) });
    if (result.ok) return await sharp(Buffer.from(await result.arrayBuffer()))
      .rotate().resize(270, 350, { position: "top" }).jpeg().toBuffer();
  } catch {
    // Leave the template photo placeholder when the image is unavailable.
  }
}

export async function renderInternalManagementAuthority(
  form: AuthorityForm,
  employee: AuthorityEmployee,
  approver: AuthorityEmployee,
): Promise<RenderedEmploymentAttachment> {
  if (!canDelegate(employee.level) || !validForm(form)) throw new Error("ข้อมูลการมอบอำนาจไม่ถูกต้อง");
  const pdf = await copyAllPages(await loadTemplate("Internal_Delegation_Of_Authority_Template.pdf"));
  const pages = pdf.getPages();
  const font = await embedAttachmentFont(pdf);
  const scale = pages[0].getHeight() / 1000;
  function cell(page: number, value: string, x: number, y: number, width: number, size = 8, align: "left" | "center" | "right" = "left") {
    drawTopText(pages[page - 1], font, value, x * scale, y * scale - size * 0.65, width * scale, size, align);
  }
  function tick(page: number, x: number, y: number) {
    drawTopCheckbox(pages[page - 1], font, true, (x - 3) * scale, (y - 3) * scale, 6 * scale);
  }
  for (const page of [1, 2]) cell(page, employee.name + "  |  " + employee.level, 430, 46, 226, 6.5, "right");
  cell(1, formatGregorianDate(form.issueDate), 259, 153, 185);
  cell(1, employee.level, 557, 153, 93);
  cell(1, employee.name, 259, 177, 392);
  cell(1, employee.position, 259, 201, 392);
  cell(1, employee.department, 259, 235, 392);
  const photo = await profilePhoto(employee.photoPath);
  if (photo) pages[0].drawImage(await pdf.embedJpg(photo), {
    x: 59 * scale, y: (1000 - 256) * scale, width: 84 * scale, height: 112 * scale,
  });
  for (const { rows } of groups) {
    for (const [code, , page, y] of rows) {
      const scope = form.grants[code]?.trim();
      if (!scope) continue;
      tick(page, 388, y);
      if (font.widthOfTextAtSize(scope, 6) <= 226 * scale) {
        cell(page, scope, 425, y, 226, 7);
      } else {
        const parts = Array.from(new Intl.Segmenter("th").segment(scope), item => item.segment);
        const middle = Math.ceil(parts.length / 2);
        cell(page, parts.slice(0, middle).join(""), 425, y - 4.3, 226, 5.8);
        cell(page, parts.slice(middle).join(""), 425, y + 4.3, 226, 5.8);
      }
    }
  }
  for (const [index, person] of [employee, approver].entries()) {
    const center = 202 + index * 302;
    cell(2, "( " + person.name + " )", center - 130, 685, 260, 7, "center");
    if (person.position) cell(2, "ตำแหน่ง " + person.position, center - 130, 696, 260, 7, "center");
    const dateCenters = [168.9, 182.6, 197.4];
    splitDocumentDate(form.issueDate).forEach((part, i) => {
      const width = i === 2 ? 12 : 9;
      drawTopText(pages[1], font, part, dateCenters[i] + index * 255.1 - width / 2, 597, width, 5.6, "center");
    });
  }
  const centers = [182, 279.5, 377, 474.5, 572];
  departments.forEach((department, i) => {
    if (form.notified.includes(department)) tick(2, centers[i], 740.7);
  });
  if (form.notified.includes(departments[4])) cell(2, employee.department, 578, 748, 76, 5);
  return { key: "internal_management_authority", filename: "Internal-Delegation-of-Authority.pdf", buffer: await pdf.save() };
}


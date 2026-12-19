import sharp from "sharp";
import { rgb } from "pdf-lib";
import { copyAllPages, embedAttachmentFont, loadTemplate } from "./pdfHelpers";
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
    drawTopCheckbox(pages[page - 1], font, true, (x - 3.6) * scale, (y - 3.6) * scale, 7.2 * scale);
  }
  for (const page of [1, 2]) cell(page, employee.name + "  |  " + employee.level, 430, 46, 226, 6.5, "right");
  cell(1, formatGregorianDate(form.issueDate), 259, 158, 185);
  cell(1, employee.level, 557, 158, 93);
  cell(1, employee.name, 259, 183, 392);
  cell(1, employee.position, 259, 207, 392);
  cell(1, employee.department, 259, 242, 392);
  const photo = await profilePhoto(employee.photoPath);
  if (photo) pages[0].drawImage(await pdf.embedJpg(photo), {
    x: 57 * scale, y: (1000 - 263) * scale, width: 88 * scale, height: 114 * scale,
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
    pages[1].drawRectangle({ x: (center - 135) * scale, y: 277 * scale, width: 270 * scale, height: 25 * scale, color: rgb(1, 1, 1) });
    cell(2, "( " + person.name + " )", center - 130, 706, 260, 7, "center");
    cell(2, "ตำแหน่ง " + person.position, center - 130, 718, 260, 7, "center");
  }
  const centers = [182, 273, 358, 459, 526];
  departments.forEach((department, i) => {
    if (form.notified.includes(department)) tick(2, centers[i], 758.5);
  });
  cell(2, employee.department || departments[4], 535, 759, 117, 6.5);
  return { key: "internal_management_authority", filename: "Internal-Delegation-of-Authority.pdf", buffer: await pdf.save() };
}


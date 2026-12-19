import { readFile } from "node:fs/promises";
import path from "node:path";
import { rgb, type PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";
import { drawCompanyLogo } from "./pdfHelpers";

export type CompanyHeader = {
  company_code: string;
  company_name_en: string | null;
  company_name_th: string;
  address: string | null;
  subdistrict: string | null;
  district: string | null;
  province: string | null;
  postcode: string | null;
  tax_id: string | null;
  phone: string | null;
  email: string | null;
  logo_path: string | null;
};

export async function drawCompanyHeader(
  pdf: PDFDocument, page: PDFPage, font: PDFFont,
  company: CompanyHeader | null | undefined,
  template: "income" | "business",
) {
  if (!company) return;
  const bold = await pdf.embedFont(await readFile(path.join(process.cwd(), "public/fonts/BaiJamjuree-Bold.ttf")), { subset: true });
  const blue = rgb(0.53, 0.61, 0.78);
  // The addendum’s lower rule is 6 pt higher than the certificate’s.
  const height = page.getHeight() + (template === "business" ? 4 : 0);
  function line(text: string | null, top: number, size: number, face = font, x = 109, width = 442) {
    const content = text?.replace(/\s+/g, " ").trim();
    if (!content) return;
    page.drawText(content, {
      x, y: height - top, font: face, color: blue,
      size: Math.min(size, width / face.widthOfTextAtSize(content, 1)),
    });
  }

  if (company.logo_path) {
    await drawCompanyLogo(pdf, page, company.logo_path, 42, height - 94, 60, 59);
  } else {
    line(company.company_code, 69, 16, bold, 50, 48);
  }
  const bangkok = company.province?.startsWith("กรุงเทพ");
  const area = (name: string | null, prefix: string) =>
    name && !/^(ตำบล|อำเภอ|จังหวัด|แขวง|เขต|[ตอจ]\.)/.test(name) ? prefix + name : name;
  line(company.company_name_en, 48, 9, bold);
  line(company.company_name_th, 61, 7.5, bold);
  line([
    company.address, area(company.subdistrict, bangkok ? "แขวง" : "ตำบล"),
    area(company.district, bangkok ? "เขต" : "อำเภอ"),
    area(company.province, bangkok ? "" : "จังหวัด"), company.postcode,
  ].filter(Boolean).join(" "), 74, 6.3);

  // Only the income certificate has preprinted contact labels.
  if (template === "business") {
    const color = rgb(0.34, 0.39, 0.47);
    for (const [label, x] of [["เลขทะเบียนนิติบุคคล", 109], ["โทร.", 192], ["อีเมล", 238]] as const) {
      page.drawText(label, { x, y: height - 87, font, size: 5, color });
    }
  }
  line(company.tax_id, 87, 5.5, font, 152, 38);
  line(company.phone, 87, 5.5, font, 203, 33);
  line(company.email, 87, 5.5, font, 251, 299);
}

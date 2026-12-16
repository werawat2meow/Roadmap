import { NextResponse } from "next/server";
import sharp from "sharp";
import { uploadFileToSpaces } from "@/app/jobs/lib/spaces";
import { requirePermission } from "@/lib/auth/requirePortalAccess";

export const runtime = "nodejs";

const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png"];
const MAX_FILE_SIZE = 5 * 1024 * 1024;

function safePart(value) {
  return String(value || "company")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "") || "company";
}

export async function POST(req) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const companyId = String(formData.get("companyId") || "").trim();
    const companyCode = String(formData.get("companyCode") || "company").trim();
    const guard = await requirePermission(
      companyId ? "ems.companies.edit" : "ems.companies.create",
    );
    if (!guard.ok) return guard.response;

    if (!file || typeof file === "string") {
      return NextResponse.json({ success: false, error: "ไม่พบไฟล์โลโก้" }, { status: 400 });
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ success: false, error: "รองรับเฉพาะไฟล์ JPG และ PNG" }, { status: 400 });
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ success: false, error: "ไฟล์โลโก้ต้องมีขนาดไม่เกิน 5 MB" }, { status: 400 });
    }

    const source = Buffer.from(await file.arrayBuffer());
    const optimized = await sharp(source)
      .rotate()
      .resize(800, 800, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
    const fileName = `logo-${safePart(companyCode)}-${Date.now()}.webp`;
    const uploaded = await uploadFileToSpaces(
      new File([optimized], fileName, { type: "image/webp" }),
      "Companies",
      fileName,
    );
    const path = uploaded?.key || uploaded?.path || `Companies/${fileName}`;
    const url = uploaded?.url || uploaded?.publicUrl || "";
    if (!url) throw new Error("อัปโหลดสำเร็จแต่ไม่พบ URL ของไฟล์");

    return NextResponse.json({ success: true, url, path });
  } catch (error) {
    console.error("UPLOAD_COMPANY_LOGO_ERROR:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "อัปโหลดโลโก้ไม่สำเร็จ" },
      { status: 500 },
    );
  }
}

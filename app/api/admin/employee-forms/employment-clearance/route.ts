import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { renderClearance } from "@/components/employment_clearance/employmentClearancePdf";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

async function related(table: string, id: string, columns: string): Promise<Record<string, string>> {
  if (!id) return {};
  const { data, error } = await supabaseAdmin.from(table).select(columns).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data ?? {}) as Record<string, string>;
}

async function handle(request: Request) {
  try {
    const guard = await requireScopedAccess("ems.employees", "view", { scopeType: "employee", lineageScope: true });
    if (!guard.ok) return guard.response;
    const id = new URL(request.url).searchParams.get("employeeId");
    if (!id || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return fail("รหัสพนักงานไม่ถูกต้อง");
    const { data: e, error } = await supabaseAdmin.from("employees").select("*")
      .eq("id", id).eq("is_deleted", false).maybeSingle();
    if (error) throw error;
    if (!e) return fail("ไม่พบพนักงาน", 404);
    if (!("canAccessEmployee" in guard) || !guard.canAccessEmployee(e)) {
      return fail("ไม่มีสิทธิ์เข้าถึงข้อมูลพนักงาน", 403);
    }

    const headers = { "Cache-Control": "private, no-store" };
    const start = (e.start_work_date || e.hire_date || "").slice(0, 10);
    const end = (e.resignation_date || e.termination_date || "").slice(0, 10);
    if (request.method === "GET") return Response.json({ start, end }, { headers });

    if (Number(request.headers.get("content-length")) > 2300000) return fail("ไฟล์ใหญ่เกินกำหนด", 413);
    const form = await request.formData();
    const field = (key: string) => String(form.get(key) || "").trim();
    const good = field("departure");
    if (!["good", "other"].includes(good)) return fail("กรุณาเลือกลักษณะการออกจากงาน");
    const first = start || field("start");
    const last = end || field("end");
    for (const date of [first, last]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date) return fail("กรุณาตรวจสอบวันที่ทำงาน");
    }
    if (last < first) return fail("วันสิ้นสุดต้องไม่ก่อนวันเริ่มงาน");
    const signer = field("signer");
    const title = field("title");
    if (!signer || !title || Math.max(signer.length, title.length) > 100) return fail("ตรวจสอบชื่อและตำแหน่งผู้ลงนาม");
    let signature: Buffer | undefined;
    const file = form.get("signature");
    if (file instanceof File && file.size) {
      if (file.size > 2097152) return fail("ลายเซ็นต้องไม่เกิน 2 MB");
      try {
        const image = sharp(await file.arrayBuffer(), { limitInputPixels: 16000000 });
        if (!["png", "jpeg"].includes((await image.metadata()).format || "")) return fail("ใช้รูป PNG หรือ JPG");
        signature = await image.rotate().resize(700, 300, { fit: "inside" }).png().toBuffer();
      } catch {
        return fail("อ่านรูปลายเซ็นไม่ได้ กรุณาใช้ PNG หรือ JPG ขนาดเล็กลง");
      }
    }

    const [c, p, dept, div] = await Promise.all([
      related("companies", e.company_id, "company_name_en,company_name_th,address,phone,email,website,logo_path,logo_url"),
      related("positions", e.position_id, "position_name"),
      related("departments", e.department_id, "department_name"),
      related("divisions", e.division_id, "division_name"),
    ]);
    const company = c.company_name_en || c.company_name_th;
    if (!company) return fail("ไม่พบชื่อบริษัทของพนักงาน");
    const pdf = await renderClearance({
      companyTh: c.company_name_th,
      company, address: c.address || "",
      contact: [
        c.phone?.trim() && "T: " + c.phone.trim(),
        c.email?.trim() && "E: " + c.email.trim(),
        c.website?.trim() && "W: " + c.website.trim(),
      ].filter(Boolean).join("  |  "),
      logo: c.logo_path || c.logo_url || "",
      fullName: [e.first_name_en, e.middle_name_en, e.last_name_en].filter(Boolean).join(" ") ||
        [e.first_name_th, e.middle_name_th, e.last_name_th].filter(Boolean).join(" "),
      position: p.position_name || "",
      department: [div.division_name, dept.department_name].filter(Boolean).join(" / "),
      start: first, end: last, good: good === "good", signer, title, signature,
    });
    return new Response(new Uint8Array(pdf), { headers: {
      ...headers, "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="CCF.pdf"',
    } });
  } catch (error) {
    console.error("CCF export failed", error);
    return fail("ไม่สามารถโหลดข้อมูลหรือสร้างเอกสารผ่านงานได้", 500);
  }
}

export { handle as GET, handle as POST };

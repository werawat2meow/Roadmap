import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { ageAt, blankFields, validFields } from "@/components/employment_guarantee/employmentGuaranteeFields";
import { renderGuarantee } from "@/components/employment_guarantee/employmentGuaranteePdf";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

async function handle(request: Request) {
  try {
    const guard = await requireScopedAccess("ems.employees", "view", { scopeType: "employee", lineageScope: true });
    if (!guard.ok) return guard.response;
    const id = new URL(request.url).searchParams.get("employeeId");
    if (!id || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return fail("รหัสพนักงานไม่ถูกต้อง", 400);
    const { data: e, error } = await supabaseAdmin.from("employees").select(`
      id,company_id,branch_group_id,branch_id,department_id,division_id,unit_id,position_id,position_level_id,employee_status_id,
      first_name_th,middle_name_th,last_name_th,first_name_en,middle_name_en,last_name_en,birth_date,start_work_date,hire_date,
      current_address_no,current_moo,current_soi,current_street,current_subdistrict,current_district,current_province,current_postcode,
      companies(company_name_th,company_name_en),positions(position_name),titles(title_name_th,title_name_en)
    `).eq("id", id).eq("is_deleted", false).maybeSingle();
    if (error) throw error;
    if (!e || !("canAccessEmployee" in guard) || !guard.canAccessEmployee(e)) return fail("ไม่พบพนักงานหรือไม่มีสิทธิ์เข้าถึง", 404);

    if (request.method === "GET") {
      const date = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
      const birth = (e.birth_date || "").slice(0, 10);
      const th = [e.first_name_th, e.middle_name_th, e.last_name_th].filter(Boolean).join(" ");
      const en = [e.first_name_en, e.middle_name_en, e.last_name_en].filter(Boolean).join(" ");
      const company = Array.isArray(e.companies) ? e.companies[0] : e.companies;
      const title = Array.isArray(e.titles) ? e.titles[0] : e.titles;
      const position = Array.isArray(e.positions) ? e.positions[0] : e.positions;
      return Response.json({ birth, fields: {
        ...blankFields, date, age: ageAt(birth, date),
        employee: title?.title_name_th?.trim() === "นาย" ? th : th && [title?.title_name_th, th].filter(Boolean).join(" "),
        employeeEn: en && [title?.title_name_en, en].filter(Boolean).join(" "),
        company: company?.company_name_th || "", companyEn: company?.company_name_en || "",
        start: (e.start_work_date || e.hire_date || "").slice(0, 10),
        position: position?.position_name || "",
        address: [e.current_address_no, e.current_moo && "หมู่ " + e.current_moo, e.current_soi && "ซอย " + e.current_soi,
          e.current_street && "ถนน " + e.current_street, e.current_subdistrict, e.current_district, e.current_province,
          e.current_postcode].filter(Boolean).join(" "),
      } }, { headers });
    }
    if (Number(request.headers.get("content-length")) > 65536) return fail("ข้อมูลยาวเกินกำหนด", 413);
    const fields = await request.json().catch(() => null);
    if (!validFields(fields)) return fail("ตรวจสอบวันที่ อายุ วงเงิน และความยาวข้อมูล", 400);
    const pdf = await renderGuarantee(fields);
    return new Response(new Uint8Array(pdf), { headers: {
      ...headers, "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="Guarantee Contract.pdf"',
    } });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    console.error("Guarantee contract failed", error);
    return fail(
      process.env.NODE_ENV === "development"
        ? `ไม่สามารถโหลดข้อมูลหรือสร้างสัญญาค้ำประกันได้: ${detail}`
        : "ไม่สามารถโหลดข้อมูลหรือสร้างสัญญาค้ำประกันได้",
      500,
    );
  }
}

export { handle as GET, handle as POST };

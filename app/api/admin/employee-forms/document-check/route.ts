import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { validValues, type CheckValues } from "@/components/document_check/documentCheckFields";
import { renderDocumentCheck } from "@/components/document_check/documentCheckPdf";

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
      first_name_th,middle_name_th,last_name_th,first_name_en,middle_name_en,last_name_en,mobile_phone,phone,
      passport_no,passport_expire_date,nationality,start_work_date,hire_date,
      companies(company_name_th,company_name_en,phone),positions(position_name),nationalities(nationality_name_th,nationality_name_en)
    `).eq("id", id).eq("is_deleted", false).maybeSingle();
    if (error) throw error;
    if (!e || !("canAccessEmployee" in guard) || !guard.canAccessEmployee(e)) return fail("ไม่พบพนักงานหรือไม่มีสิทธิ์เข้าถึง", 404);
    if (request.method === "GET") {
      const company = Array.isArray(e.companies) ? e.companies[0] : e.companies;
      const position = Array.isArray(e.positions) ? e.positions[0] : e.positions;
      const nationality = Array.isArray(e.nationalities) ? e.nationalities[0] : e.nationalities;
      const employer = company?.company_name_th || company?.company_name_en || "";
      const values: CheckValues = {
        name: [e.first_name_en, e.middle_name_en, e.last_name_en].filter(Boolean).join(" ") ||
          [e.first_name_th, e.middle_name_th, e.last_name_th].filter(Boolean).join(" "),
        company: employer, employer, employerPhone: company?.phone || "",
        nationality: nationality?.nationality_name_th || nationality?.nationality_name_en || e.nationality || "",
        position: position?.position_name || "", phone: e.mobile_phone || e.phone || "",
        start: (e.start_work_date || e.hire_date || "").slice(0, 10),
        passport: e.passport_no || "", expires: (e.passport_expire_date || "").slice(0, 10),
      };
      return Response.json(values, { headers });
    }
    if (Number(request.headers.get("content-length")) > 65536) return fail("ข้อมูลยาวเกินกำหนด", 413);
    const values = await request.json().catch(() => null);
    if (!validValues(values)) return fail("กรุณาตรวจสอบข้อมูลและวันที่ในแบบฟอร์ม", 400);
    const bytes = await renderDocumentCheck(values);
    return new Response(new Uint8Array(bytes), { headers: {
      ...headers, "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="REQUISITION.pdf"',
    } });
  } catch (error) {
    console.error("Document check failed", error instanceof Error ? error.name : "Database error");
    return fail("ไม่สามารถโหลดข้อมูลหรือสร้างแบบตรวจสอบเอกสารได้", 500);
  }
}

export { handle as GET, handle as POST };

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { renderEmploymentAttachment } from "@/components/employment_contract_attachments/renderAttachment";
import { renderForeignWorkPermit } from "@/components/employment_contract_attachments/foreign_work_permit";
import type { EmploymentAttachmentInput, EmploymentAttachmentKey } from "@/components/employment_contract_attachments/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const allowed = new Set(["welfare_notice", "orientation_acknowledgement", "business_agreement_letter", "foreign_work_permit"]);

export async function GET(request: Request) {
  try {
    const guard = await requireScopedAccess("ems.employees", "view", { scopeType: "employee", lineageScope: true });
    if (!guard.ok) return guard.response;
    const params = new URL(request.url).searchParams;
    const id = params.get("employeeId");
    const key = params.get("form") || "";
    if (!id || !/^[0-9a-f-]{36}$/i.test(id) || !allowed.has(key)) {
      return NextResponse.json({ error: "กรุณาระบุพนักงานและแบบฟอร์มให้ถูกต้อง" }, { status: 400 });
    }
    const { data: employee, error } = await supabaseAdmin.from("employees").select("*").eq("id", id).eq("is_deleted", false).maybeSingle();
    if (error) throw error;
    if (!employee) return NextResponse.json({ error: "ไม่พบพนักงาน" }, { status: 404 });
    if (!(guard as typeof guard & { canAccessEmployee: (employee: unknown) => boolean }).canAccessEmployee(employee)) {
      return NextResponse.json({ error: "ไม่มีสิทธิ์เข้าถึงข้อมูลพนักงาน" }, { status: 403 });
    }
    async function name(table: string, relatedId: string | null, column: string): Promise<string> {
      if (!relatedId) return "";
      const { data, error } = await supabaseAdmin.from(table).select(column).eq("id", relatedId).maybeSingle();
      if (error) throw error;
      return String(data?.[column] || "");
    }
    const [position, level, department, division, unit, companyNameTh, companyNameEn] = await Promise.all([
      name("positions", employee.position_id, "position_name"),
      name("position_levels", employee.position_level_id, "level_code"),
      name("departments", employee.department_id, "department_name"),
      name("divisions", employee.division_id, "division_name"),
      name("units", employee.unit_id, "unit_name"),
      name("companies", employee.company_id, "company_name_th"),
      name("companies", employee.company_id, "company_name_en"),
    ]);
    if (key === "welfare_notice" && !/^P(?:[2-9]|10)$/.test(level.toUpperCase())) {
      return NextResponse.json({ error: "แบบฟอร์มสวัสดิการรองรับระดับ P2–P10 กรุณาตรวจสอบระดับพนักงาน" }, { status: 400 });
    }
    const companyBrand = key === "foreign_work_permit" && employee.company_id
      ? (await supabaseAdmin
        .from("companies")
        .select("address, logo_path, logo_url, phone, email, website")
        .eq("id", employee.company_id)
        .maybeSingle()).data
      : null;
    const permitFields = key === "foreign_work_permit" ? {
      nationality: await name("nationalities", employee.nationality_id, "nationality_name_th") || employee.nationality,
      idOrPassport: employee.passport_no || "",
      companyAddressTh: companyBrand?.address || "",
      companyLogo: companyBrand?.logo_path || companyBrand?.logo_url || "",
    } : {};
    const input: EmploymentAttachmentInput = {
      ...permitFields,
      employeeId: employee.id,
      employeeCode: employee.employee_code,
      employeeNameTh: [employee.first_name_th, employee.middle_name_th, employee.last_name_th].filter(Boolean).join(" "),
      employeeNameEn: [employee.first_name_en, employee.last_name_en].filter(Boolean).join(" "),
      nickname: employee.nickname_th || employee.nick_name,
      employeeAddressTh: [employee.current_address_no, employee.current_moo, employee.current_soi, employee.current_street, employee.current_subdistrict, employee.current_district, employee.current_province, employee.current_postcode].filter(Boolean).join(" "),
      position, level, department, divisionUnit: [division, unit].filter(Boolean).join(" / "),
      companyNameTh, companyNameEn,
      startDate: employee.start_work_date || employee.hire_date,
      contractNo: employee.contract_number,
      contractDate: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }),
    };
    const pdf = key === "foreign_work_permit"
      ? await renderForeignWorkPermit(input, companyBrand)
      : await renderEmploymentAttachment(key as EmploymentAttachmentKey, input);
    return new Response(new Uint8Array(pdf.buffer), { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="attachment.pdf"`,
      "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    console.error("Employee attachment export failed", error);
    return NextResponse.json({ error: "สร้างแบบฟอร์มไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { renderIncomeCertificate } from "@/components/employment_contract_attachments/income_certificate";
import { authorizeEmployeeForms, getEmployeeWithCompensation, compensationInput } from "../shared";
import type { IncomeCertificateFormData } from "@/components/employment_contract_attachments/income_certificate/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const compensationFields = new Set([
  "salary", "positionAllowance", "livingAllowance", "specialAllowance",
  "fuelAllowance", "phoneAllowance", "ocAllowance",
]);

function mapEmployee(employee: any, compensation: any, company: any, manualCompensation: Record<string, unknown> = {}) {
  return {
    company,
    employeeCode: employee.employee_code || "",
    employeeNameTh: [employee.first_name_th, employee.middle_name_th, employee.last_name_th].filter(Boolean).join(" "),
    idOrPassport: employee.citizen_id || employee.passport_no || "",
    position: employee.positions?.position_name || "",
    level: employee.position_levels?.level_code || "",
    department: employee.departments?.department_name || "",
    employmentStatus: employee.employee_statuses?.status_name || employee.status || "",
    startDate: employee.start_work_date || employee.hire_date || "",
    salary: 0,
    positionAllowance: 0,
    livingAllowance: 0,
    specialAllowance: 0,
    fuelAllowance: 0,
    ...compensationInput(compensation),
    phoneAllowance: Number(compensation?.employee_compensation_components?.find((item: any) => item.salary_components?.component_code === "ALLOW_PHONE")?.amount || 0),
    ocAllowance: Number(compensation?.employee_compensation_components?.find((item: any) => item.salary_components?.component_code === "OC")?.amount || 0),
    ...manualCompensation,
  };
}

export async function GET(request: Request) {
  const guard = await authorizeEmployeeForms();
  if (!guard) return NextResponse.json({ error: "ไม่มีสิทธิ์ใช้งานเอกสาร" }, { status: 403 });
  const employeeId = new URL(request.url).searchParams.get("employeeId") || "";
  if (!employeeId) return NextResponse.json({ error: "กรุณาเลือกพนักงาน" }, { status: 400 });
  const record = await getEmployeeWithCompensation(employeeId, guard);
  if (!record) return NextResponse.json({ error: "ไม่พบพนักงานหรือไม่มีสิทธิ์เข้าถึง" }, { status: 404 });
  return NextResponse.json({
    employee: mapEmployee(record.employee, record.compensation, record.company),
    warning: record.compensation ? undefined : "ไม่พบข้อมูลค่าตอบแทน กรุณากรอกข้อมูลค่าตอบแทนด้วยตนเองก่อนสร้างเอกสาร",
  });
}

export async function POST(request: Request) {
  try {
    const guard = await authorizeEmployeeForms();
    if (!guard) return NextResponse.json({ error: "ไม่มีสิทธิ์ใช้งานเอกสาร" }, { status: 403 });
    const form = await request.json() as IncomeCertificateFormData;
    if (!form.employeeId || !Array.isArray(form.variableIncome) || form.variableIncome.length !== 6 || form.variableIncome.some(row => !row.month || !row.type)) {
      return NextResponse.json({ error: "กรุณาเลือกเดือนและกรอกประเภทค่าตอบแทนให้ครบ 6 เดือน" }, { status: 400 });
    }
    if (form.manualCompensation !== undefined && (!form.manualCompensation ||
      typeof form.manualCompensation !== "object" || Array.isArray(form.manualCompensation) ||
      Object.entries(form.manualCompensation).some(([field, value]) =>
        !compensationFields.has(field) || typeof value !== "number" || !Number.isFinite(value) ||
        value < 0 || Number(value.toFixed(2)) !== value))) {
      return NextResponse.json({ error: "กรุณากรอกค่าตอบแทนตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง" }, { status: 400 });
    }
    const record = await getEmployeeWithCompensation(form.employeeId, guard);
    if (!record) return NextResponse.json({ error: "ไม่พบพนักงานหรือไม่มีสิทธิ์เข้าถึง" }, { status: 404 });
    const year = new Date(form.issueDate || Date.now()).getFullYear();
    const { data: sequence, error } = await supabaseAdmin.rpc("next_income_certificate_running_number", { p_running_year: year });
    if (error) return NextResponse.json({ error: "ยังไม่พบ SQL running number สำหรับหนังสือรับรองรายได้" }, { status: 500 });
    const referenceNo = `HR-IC-${String(Number(sequence)).padStart(4, "0")}/${year}`;
    const bytes = await renderIncomeCertificate(mapEmployee(record.employee, record.compensation, record.company, form.manualCompensation), form, referenceNo);
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${referenceNo}.pdf"`, "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "สร้าง PDF ไม่สำเร็จ" }, { status: 500 });
  }
}

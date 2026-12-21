import { NextResponse } from "next/server";
import { getCurrentRoadmapAccess } from "@/lib/roadmap/permissions";
import { getCurrentEmployeeCompensation, getEmployeeDocumentData, mapDocumentCompensation, compensationAmount } from "@/components/employment_contract_attachments/employeeData";
import { renderIncomeCertificate } from "@/components/employment_contract_attachments/income_certificate";
import type { IncomeCertificateFormData } from "@/components/employment_contract_attachments/income_certificate/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function dateYear(value: string) {
  const date = new Date(value || Date.now());
  return Number.isNaN(date.getTime()) ? new Date().getFullYear() : date.getFullYear();
}

async function authorized() {
  const access = await getCurrentRoadmapAccess();
  if (!access.ok) return { access, response: access.response } as const;
  if (!access.isSuperAdmin && !access.menus.includes("Employment Contract")) {
    return { access, response: NextResponse.json({ success: false, error: "ไม่มีสิทธิ์ใช้งานเอกสารแนบ" }, { status: 403 }) } as const;
  }
  return { access, response: null } as const;
}

function mapEmployee(employee: NonNullable<Awaited<ReturnType<typeof getEmployeeDocumentData>>>, compensation: NonNullable<Awaited<ReturnType<typeof getCurrentEmployeeCompensation>>>) {
  return {
    company: employee.company,
    employeeCode: employee.employee_code || "",
    employeeNameTh: `${employee.first_name_th || ""} ${employee.last_name_th || ""}`.trim(),
    idOrPassport: employee.citizen_id || employee.passport_no || "",
    position: employee.position?.position_name || "",
    level: employee.level?.level_code || "",
    department: employee.department?.department_name || "",
    employmentStatus: employee.status || "",
    startDate: employee.start_work_date || employee.hire_date || "",
    ...mapDocumentCompensation(compensation),
    phoneAllowance: compensationAmount(compensation, "ALLOW_PHONE"),
    ocAllowance: compensationAmount(compensation, "OC"),
  };
}

export async function GET(request: Request) {
  const auth = await authorized();
  if (auth.response) return auth.response;
  const employeeId = new URL(request.url).searchParams.get("employeeId") || "";
  if (!employeeId) return NextResponse.json({ success: false, error: "กรุณาเลือกพนักงาน" }, { status: 400 });
  const employee = await getEmployeeDocumentData(employeeId);
  if (!employee) return NextResponse.json({ success: false, error: "ไม่พบพนักงาน" }, { status: 404 });
  const compensation = await getCurrentEmployeeCompensation(employeeId);
  if (!compensation) return NextResponse.json({ success: false, code: "COMPENSATION_MISSING", error: "ไม่พบข้อมูลค่าตอบแทน กรุณาอัปเดตข้อมูลก่อนสร้างเอกสาร" }, { status: 409 });
  return NextResponse.json({ success: true, employee: mapEmployee(employee, compensation) });
}

export async function POST(request: Request) {
  try {
    const auth = await authorized();
    if (auth.response) return auth.response;
    const form = (await request.json()) as IncomeCertificateFormData;
    if (!form.employeeId) return NextResponse.json({ success: false, error: "กรุณาเลือกพนักงาน" }, { status: 400 });
    if (!Array.isArray(form.variableIncome) || form.variableIncome.length !== 6 || form.variableIncome.some((row) => !row.month || !row.type)) {
      return NextResponse.json({ success: false, error: "กรุณาเลือกเดือนและกรอกประเภทค่าตอบแทนให้ครบ 6 เดือน" }, { status: 400 });
    }
    const employee = await getEmployeeDocumentData(form.employeeId);
    if (!employee) return NextResponse.json({ success: false, error: "ไม่พบพนักงาน" }, { status: 404 });
    const compensation = await getCurrentEmployeeCompensation(form.employeeId);
    if (!compensation) return NextResponse.json({ success: false, code: "COMPENSATION_MISSING", error: "ไม่พบข้อมูลค่าตอบแทน กรุณาอัปเดตข้อมูลก่อนสร้างเอกสาร" }, { status: 409 });
    const year = dateYear(form.issueDate);
    const { data: sequence, error: sequenceError } = await (await import("@/lib/supabaseServer")).supabaseAdmin.rpc("next_income_certificate_running_number", { p_running_year: year });
    if (sequenceError) return NextResponse.json({ success: false, error: "ยังไม่พบ SQL running number กรุณารันไฟล์ sql/create_income_certificate_running_number.sql ก่อน" }, { status: 500 });
    const referenceNo = `HR-IC-${String(Number(sequence)).padStart(4, "0")}/${year}`;
    const bytes = await renderIncomeCertificate(mapEmployee(employee, compensation), form, referenceNo);
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${referenceNo}.pdf"`, "X-Reference-No": referenceNo } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "สร้าง Income Certificate ไม่สำเร็จ" }, { status: 500 });
  }
}


import { NextResponse } from "next/server";
import { getCurrentRoadmapAccess } from "@/lib/roadmap/permissions";
import { getCurrentEmployeeCompensation, getEmployeeDocumentData, mapDocumentCompensation, searchDirectManagers } from "@/components/employment_contract_attachments/employeeData";
import { renderResignationForm } from "@/components/employment_contract_attachments/resignation_form";
import type { ResignationFormData } from "@/components/employment_contract_attachments/resignation_form/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authorized() {
  const access = await getCurrentRoadmapAccess();
  if (!access.ok) return { access, response: access.response } as const;
  if (!access.isSuperAdmin && !access.menus.includes("Employment Contract")) return { access, response: NextResponse.json({ success: false, error: "ไม่มีสิทธิ์ใช้งานเอกสารแนบ" }, { status: 403 }) } as const;
  return { access, response: null } as const;
}

function mapEmployee(employee: NonNullable<Awaited<ReturnType<typeof getEmployeeDocumentData>>>, compensation: NonNullable<Awaited<ReturnType<typeof getCurrentEmployeeCompensation>>>) {
  return {
    employeeCode: employee.employee_code || "",
    employeeNameTh: `${employee.first_name_th || ""} ${employee.last_name_th || ""}`.trim(),
    nickname: employee.nickname_th || employee.nick_name || "",
    position: employee.position?.position_name || "",
    level: employee.level?.level_code || "",
    companyName: employee.company?.company_name_th || employee.company?.company_name_en || "",
    department: employee.department?.department_name || "",
    divisionUnit: [employee.division?.division_name, employee.unit?.unit_name].filter(Boolean).join(" / "),
    startDate: employee.start_work_date || employee.hire_date || "",
    ...mapDocumentCompensation(compensation),
  };
}

export async function GET(request: Request) {
  const auth = await authorized();
  if (auth.response) return auth.response;
  const params = new URL(request.url).searchParams;
  if (params.get("mode") === "managers") return NextResponse.json({ success: true, data: await searchDirectManagers(params.get("q") || "") });
  const employeeId = params.get("employeeId") || "";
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
    const form = (await request.json()) as ResignationFormData;
    if (!form.employeeId || !form.directManagerId) return NextResponse.json({ success: false, error: "กรุณาเลือกพนักงานและ Direct Manager" }, { status: 400 });
    const employee = await getEmployeeDocumentData(form.employeeId);
    if (!employee) return NextResponse.json({ success: false, error: "ไม่พบพนักงาน" }, { status: 404 });
    const compensation = await getCurrentEmployeeCompensation(form.employeeId);
    if (!compensation) return NextResponse.json({ success: false, code: "COMPENSATION_MISSING", error: "ไม่พบข้อมูลค่าตอบแทน กรุณาอัปเดตข้อมูลก่อนสร้างเอกสาร" }, { status: 409 });
    const manager = await getEmployeeDocumentData(form.directManagerId);
    if (!manager) return NextResponse.json({ success: false, error: "ไม่พบ Direct Manager ที่เลือก" }, { status: 400 });
    const managerName = `${manager.first_name_th || ""} ${manager.last_name_th || ""}`.trim();
    const bytes = await renderResignationForm(mapEmployee(employee, compensation), form, managerName);
    return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=Resignation-Form.pdf" } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : "สร้าง Resignation Form ไม่สำเร็จ" }, { status: 500 });
  }
}


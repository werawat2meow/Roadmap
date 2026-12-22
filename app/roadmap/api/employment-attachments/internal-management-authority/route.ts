import { NextResponse } from "next/server";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { getCurrentRoadmapAccess } from "@/lib/roadmap/permissions";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { canDelegate, validForm, type AuthorityForm } from "@/components/employment_contract_attachments/internal_management_authority/model";
import { renderInternalManagementAuthority } from "@/components/employment_contract_attachments/internal_management_authority";

export const runtime = "nodejs";

function failure(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

async function authorize() {
  const access = await getCurrentRoadmapAccess();
  if (!access.ok) return access.response;
  if (!access.isSuperAdmin && !access.menus.includes("Employment Contract")) {
    return failure("ไม่มีสิทธิ์ใช้งานเอกสารแนบ", 403);
  }
  const guard = await requireScopedAccess("ems.employees", "view");
  if (!guard.ok || !("applyEmployeeScope" in guard)) return guard.response ?? failure("ไม่มีสิทธิ์ดูข้อมูลพนักงาน", 403);
  return guard;
}

const columns = "id,employee_code,first_name_th,middle_name_th,last_name_th";
type Person = { first_name_th: string; middle_name_th: string; last_name_th: string };
function name(person: Person) {
  return [person.first_name_th, person.middle_name_th, person.last_name_th].filter(Boolean).join(" ");
}

export async function GET(request: Request) {
  const guard = await authorize();
  if (guard instanceof Response) return guard;
  const q = new URL(request.url).searchParams.get("q") || "";
  let query = guard.applyEmployeeScope(supabaseAdmin.from("employees").select(columns).eq("is_deleted", false));
  for (const term of q.slice(0, 100).replace(/[^\p{L}\p{M}\p{N} -]/gu, " ").trim().split(/\s+/).filter(Boolean)) {
    query = query.or(["employee_code", "first_name_th", "middle_name_th", "last_name_th"]
      .map(field => field + ".ilike.%" + term + "%").join(","));
  }
  const { data, error } = await query.order("first_name_th").limit(40);
  if (error) return failure("ค้นหาผู้อนุมัติไม่สำเร็จ", 500);
  return NextResponse.json(data.map((row: Person & { id: string; employee_code: string }) =>
    ({ id: row.id, label: [row.employee_code, name(row)].filter(Boolean).join(" · ") })),
    { headers: { "Cache-Control": "private, no-store" } });
}

type Employee = Person & {
  id: string;
  employee_photo_path: string | null;
  positions: { position_name: string } | null;
  departments: { department_name: string } | null;
  position_levels: { level_code: string } | null;
};
function profile(row: Employee) {
  return {
    name: name(row),
    position: row.positions?.position_name || "",
    department: row.departments?.department_name || "",
    level: row.position_levels?.level_code?.trim().toUpperCase() || "",
    photoPath: row.employee_photo_path,
  };
}

export async function POST(request: Request) {
  const guard = await authorize();
  if (guard instanceof Response) return guard;
  const form: AuthorityForm = await request.json().catch(() => null);
  if (!validForm(form)) return failure("ตรวจสอบวันที่ ผู้อนุมัติ และเงื่อนไขของสิทธิ์ที่เลือก");
  const query = supabaseAdmin.from("employees")
    .select(columns + ",employee_photo_path,positions(position_name),departments(department_name),position_levels!employees_position_level_id_fkey(level_code)")
    .eq("is_deleted", false).in("id", [form.employeeId, form.approverId]);
  const { data, error } = await guard.applyEmployeeScope(query);
  if (error) return failure("ตรวจสอบข้อมูลพนักงานไม่สำเร็จ", 500);
  const employee = data.find((row: Employee) => row.id === form.employeeId);
  const approver = data.find((row: Employee) => row.id === form.approverId);
  if (!employee || !approver) return failure("ไม่พบพนักงานหรือผู้อนุมัติในขอบเขตที่เข้าถึงได้", 404);
  if (!canDelegate(employee.position_levels?.level_code)) return failure("ออกเอกสารได้เฉพาะพนักงาน P7–P10", 422);
  if (!name(employee) || !name(approver)) return failure("กรุณาตรวจสอบชื่อภาษาไทยของพนักงานและผู้อนุมัติ");
  try {
    const result = await renderInternalManagementAuthority(form, profile(employee), profile(approver));
    return new NextResponse(Buffer.from(result.buffer), { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=" + result.filename,
      "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    console.error("Internal authority export failed", error);
    return failure("สร้าง PDF ไม่สำเร็จ กรุณาลองอีกครั้ง", 500);
  }
}

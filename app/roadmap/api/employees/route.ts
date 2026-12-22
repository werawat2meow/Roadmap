import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select(
      `
      id,
      employee_code,
      email,
      first_name_th,
      last_name_th,
      nick_name,
      first_name_en,
      last_name_en,
      probation_status,
      probation_end_date,
      confirmation_date,
      nick_name,
      status,
      hire_date,
      employee_statuses:employee_statuses!employees_employee_status_id_fkey(status_code),
      branch_id,
      department_id,
      division_id,
      unit_id,
      position_level_id,
      employee_photo_url,
      branches!employees_branch_id_fkey(branch_name),
      departments(department_name),
      divisions(division_name),
      units(unit_name),
      position_levels(level_code, level_name),
      positions(
        position_name
      )
    `,
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }

  const exitedStatusCodes = new Set(["RESIGNED", "RETIRED", "TERMINATED"]);
  const activeRoster = (data || []).filter((item: any) => {
    const statusCode = String(item.employee_statuses?.status_code || "").toUpperCase();
    return !exitedStatusCodes.has(statusCode);
  });

  const mapped = activeRoster.map((item: any) => {
    const positionLevel = item.position_levels?.level_code || "";

    return {
      id: item.id,
      employeeCode: item.employee_code,
      email: item.email ?? "",
      name: `${item.first_name_th || ""} ${item.last_name_th || ""}`.trim(),
      nickName: item.nick_name || "",
      nickname: item.nick_name || "",
      firstNameEn: item.first_name_en || "",
      lastNameEn: item.last_name_en || "",
      avatar:
        item.employee_photo_url ||
        (item.nick_name ? item.nick_name.slice(0, 2).toUpperCase() : ""),
      branch: item.branches?.branch_name || "",
      branchId: item.branch_id,
      department: item.departments?.department_name || "",
      departmentId: item.department_id,
      division: item.divisions?.division_name || "",
      divisionId: item.division_id,
      unit: item.units?.unit_name || "",
      unitId: item.unit_id,
      role: item.positions?.position_name || "",
      level: positionLevel,
      status: item.status || "Active",
      hireDate: item.hire_date || null,
      probationStatus: item.probation_status,
      probationEndDate: item.probation_end_date,
      confirmationDate: item.confirmation_date,
    };
  });

  return NextResponse.json({ success: true, data: mapped });
}

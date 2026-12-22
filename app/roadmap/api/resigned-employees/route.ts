import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

const EXITED_STATUS_CODES = new Set(["RESIGNED", "RETIRED", "TERMINATED"]);

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select(
      `
      id, employee_code, first_name_th, last_name_th, first_name_en, last_name_en,
      nick_name, nickname_en, phone, mobile_phone, employee_photo_url,
      hire_date, resignation_date, termination_date,
      status, employee_statuses:employee_statuses!employees_employee_status_id_fkey(status_code),
      employee_status_change_history(reason, effective_date, changed_at),
      branch_id, department_id, division_id, unit_id, position_level_id,
      branches!employees_branch_id_fkey(branch_code, branch_name, branch_image_url, presentation_text_color, presentation_muted_text_color), departments(department_name),
      divisions(division_name), units(unit_name),
      position_levels(level_code, level_name), positions(position_name)
    `,
    )
    .order("resignation_date", { ascending: false, nullsFirst: false })
    .order("employee_code", { ascending: true });

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  const resigned = (data || [])
    .filter((item: any) => {
      const statusCode = String(item.employee_statuses?.status_code || "").toUpperCase();
      return EXITED_STATUS_CODES.has(statusCode) || Boolean(item.resignation_date || item.termination_date);
    })
    .map((item: any) => ({
      id: item.id,
      employeeCode: item.employee_code,
      name: `${item.first_name_th || ""} ${item.last_name_th || ""}`.trim(),
      englishName: `${item.first_name_en || ""} ${item.last_name_en || ""}`.trim(),
      nickname: item.nick_name || "",
      englishNickname: item.nickname_en || "",
      phone: item.mobile_phone || item.phone || "",
      photoUrl: item.employee_photo_url || null,
      branch: item.branches?.branch_name || "",
      branchCode: item.branches?.branch_code || "",
      branchLogoUrl: item.branches?.branch_image_url || null,
      branchTextColor: item.branches?.presentation_text_color || null,
      branchMutedTextColor: item.branches?.presentation_muted_text_color || null,
      branchId: item.branch_id,
      department: item.departments?.department_name || "",
      departmentId: item.department_id,
      division: item.divisions?.division_name || "",
      divisionId: item.division_id,
      unit: item.units?.unit_name || "",
      unitId: item.unit_id,
      position: item.positions?.position_name || "",
      level: item.position_levels?.level_code || "",
      hireDate: item.hire_date || null,
      resignationDate: item.resignation_date || item.termination_date || null,
      reason: [...(item.employee_status_change_history || [])]
        .sort((a: any, b: any) => new Date(b.changed_at || b.effective_date || 0).getTime() - new Date(a.changed_at || a.effective_date || 0).getTime())[0]?.reason || "-",
      statusCode: String(item.employee_statuses?.status_code || item.status || "").toUpperCase(),
    }));

  return NextResponse.json({ success: true, data: resigned });
}

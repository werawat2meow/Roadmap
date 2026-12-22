import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const { data, error } = await supabaseAdmin
    .from("employees")
    .select(
      `
    id,
    employee_code,
    email,
    first_name_th,
    last_name_th,
    first_name_en,
    last_name_en,
    nick_name,
    status,
    employee_status_id,
    probation_status,
    confirmation_date,
    hire_date,
    employee_photo_url,
    branch_id,
    department_id,
    division_id,
    unit_id,
    position_level_id,
    branches!employees_branch_id_fkey(branch_name),
    departments(department_name),
    divisions(division_name),
    units(unit_name),
    position_levels(level_code, level_name),
    positions(
      position_name
    ),
    employee_statuses:employee_statuses!employees_employee_status_id_fkey(
      status_code,
      status_name
    )
  `,
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }
  if (!data) {
    return NextResponse.json(
      { success: false, error: "Not found" },
      { status: 404 },
    );
  }

  const emp = data as any;
  const { data: legacyCodeRows, error: legacyCodeError } = await supabaseAdmin
    .from("employee_legacy_codes")
    .select("legacy_code")
    .eq("employee_id", id)
    .order("created_at", { ascending: true });

  if (legacyCodeError) {
    return NextResponse.json(
      { success: false, error: legacyCodeError.message },
      { status: 500 },
    );
  }

  const legacyCodes = (legacyCodeRows || [])
    .map((row: any) => String(row.legacy_code || "").trim())
    .filter(Boolean);
  const employeeCodes = [
    ...new Set([String(emp.employee_code || "").trim(), ...legacyCodes]),
  ].filter(Boolean);

  const { data: compensationData, error: compensationError } =
    await supabaseAdmin
      .from("employee_compensations")
      .select("base_salary")
      .eq("employee_id", id)
      .eq("status", "active")
      .order("effective_from", { ascending: false })
      .limit(1);

  if (compensationError) {
    return NextResponse.json(
      { success: false, error: compensationError.message },
      { status: 500 },
    );
  }

  const currentSalary =
    compensationData?.[0]?.base_salary !== undefined
      ? Number(compensationData[0].base_salary)
      : 0;
  const positionLevel = emp.position_levels;

  return NextResponse.json({
    success: true,
    data: {
      id: emp.id,
      employeeCode: emp.employee_code,
      employeeCodes,
      legacyCodes,
      email: emp.email ?? "",
      name: `${emp.first_name_th || ""} ${emp.last_name_th || ""}`.trim(),
      firstNameEn: emp.first_name_en || "",
      lastNameEn: emp.last_name_en || "",
      nickName: emp.nick_name || "",
      avatar:
        emp.employee_photo_url ||
        (emp.nick_name
          ? emp.nick_name.slice(0, 2).toUpperCase()
          : emp.first_name_th?.slice(0, 2)),
      branch: emp.branches?.branch_name || "",
      branchId: emp.branch_id || "",
      department: emp.departments?.department_name || "",
      departmentId: emp.department_id || "",
      division: emp.divisions?.division_name || "",
      divisionId: emp.division_id || "",
      unit: emp.units?.unit_name || "",
      unitId: emp.unit_id || "",
      role: emp.positions?.position_name || "",
      currentSalary,
      level: positionLevel?.level_code || "",
      status: emp.status || "Active",
      employeeStatusCode: emp.employee_statuses?.status_code ?? null,
      employeeStatusName: emp.employee_statuses?.status_name ?? null,
      hireDate: emp.hire_date || null,
      probationStatus: emp.probation_status ?? null,
      confirmationDate: emp.confirmation_date ?? null,
    },
  });
}

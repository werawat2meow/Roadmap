import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";

const unique = (rows, key) => [...new Set((rows || []).map((row) => row?.[key]).filter(Boolean))];

export async function GET() {
  try {
    const guard = await requireScopedAccess("ems.employee_reports", "view", {
      scopeType: "employee",
      lineageScope: true,
    });

    if (!guard.ok) return guard.response;

    let employeeQuery = supabaseAdmin
      .from("employees")
      .select("branch_id,department_id,division_id,unit_id,position_level_id")
      .eq("is_deleted", false);
    employeeQuery = guard.applyEmployeeScope(employeeQuery);

    const { data: employees, error: employeeError } = await employeeQuery;
    if (employeeError) throw employeeError;

    const ids = {
      branch: unique(employees, "branch_id"),
      department: unique(employees, "department_id"),
      division: unique(employees, "division_id"),
      unit: unique(employees, "unit_id"),
      level: unique(employees, "position_level_id"),
    };

    const [branches, departments, divisions, units, levels] = await Promise.all([
      supabaseAdmin.from("branches").select("id,branch_name").eq("status", "active").in("id", ids.branch.length ? ids.branch : ["00000000-0000-0000-0000-000000000000"]).order("branch_name"),
      supabaseAdmin.from("departments").select("id,department_name").eq("status", "active").in("id", ids.department.length ? ids.department : ["00000000-0000-0000-0000-000000000000"]).order("department_name"),
      supabaseAdmin.from("divisions").select("id,division_name").eq("status", "active").in("id", ids.division.length ? ids.division : ["00000000-0000-0000-0000-000000000000"]).order("division_name"),
      supabaseAdmin.from("units").select("id,unit_name").eq("status", "active").in("id", ids.unit.length ? ids.unit : ["00000000-0000-0000-0000-000000000000"]).order("unit_name"),
      supabaseAdmin.from("position_levels").select("id,level_code,level_name").eq("status", "active").in("id", ids.level.length ? ids.level : ["00000000-0000-0000-0000-000000000000"]).order("sort_order"),
    ]);

    const result = [branches, departments, divisions, units, levels].find((item) => item.error);
    if (result?.error) throw result.error;

    return NextResponse.json({
      success: true,
      data: {
        branches: branches.data || [],
        departments: departments.data || [],
        divisions: divisions.data || [],
        units: units.data || [],
        position_levels: levels.data || [],
      },
    });
  } catch (error) {
    console.error("GET /api/admin/employee-daily-reports/options error:", error);
    return NextResponse.json({ success: false, error: "ไม่สามารถโหลดตัวเลือกของรายงานได้" }, { status: 500 });
  }
}

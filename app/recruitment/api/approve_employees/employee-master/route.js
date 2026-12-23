import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { approvalAccess } from "./approval";

// Read past the Supabase row limit with a stable ordering.
async function loadActiveOptions(table, fields, orderBy) {
  const rows = [];
  const pageSize = 500;
  while (true) {
    const { data, error, count } = await supabaseAdmin
      .from(table)
      .select(fields, { count: "exact" })
      .eq("status", "active")
      .order(orderBy)
      .order("id")
      .range(rows.length, rows.length + pageSize - 1);

    if (error) throw error;
    rows.push(...data);
    if (!data.length || rows.length >= count) return rows;
  }
}

export async function GET(request) {
  try {
    const guard = await approvalAccess();
    if (!guard.ok) return guard.response;
    const { searchParams } = new URL(request.url);

    const type = searchParams.get("type");
    const branchId = searchParams.get("branch_id");
    const departmentId = searchParams.get("department_id");
    const divisionId = searchParams.get("division_id");
    const unitId = searchParams.get("unit_id");
    const positionId = searchParams.get("position_id");

    let data = [];
    let error = null;

    // =========================================================
    // Branch
    // =========================================================
    if (type === "branches") {
      const result = await supabaseAdmin
        .from("branches")
        .select("id, branch_name")
        .order("branch_name", { ascending: true });

      data = result.data || [];
      error = result.error;
    }

    // =========================================================
    // Department
    // branch_departments
    // branch_id -> department_id
    // =========================================================
    else if (type === "departments") {
      if (!branchId) {
        return NextResponse.json(
          { message: "branch_id is required" },
          { status: 400 }
        );
      }

      const result = await supabaseAdmin
        .from("branch_departments")
        .select(`
          department_id,
          departments (
            id,
            department_name
          )
        `)
        .eq("branch_id", branchId);

      if (result.error) {
        error = result.error;
      } else {
        data = (result.data || [])
          .map((item) => item.departments)
          .filter(Boolean)
          .filter(
            (item, index, self) =>
              index === self.findIndex((x) => x.id === item.id)
          )
          .sort((a, b) =>
            a.department_name.localeCompare(
              b.department_name,
              "th"
            )
          );
      }
    }

    // =========================================================
    // Division
    // department_id -> divisions.department_id
    // =========================================================
    else if (type === "divisions") {
      if (!departmentId) {
        return NextResponse.json(
          { message: "department_id is required" },
          { status: 400 }
        );
      }

      const result = await supabaseAdmin
        .from("divisions")
        .select("id, division_name")
        .eq("department_id", departmentId)
        .order("division_name", { ascending: true });

      data = result.data || [];
      error = result.error;
    }

    // =========================================================
    // Unit
    // division_id -> units.division_id
    // =========================================================
    else if (type === "units") {
      if (!divisionId) {
        return NextResponse.json(
          { message: "division_id is required" },
          { status: 400 }
        );
      }

      const result = await supabaseAdmin
        .from("units")
        .select("id, unit_name")
        .eq("division_id", divisionId)
        .order("unit_name", { ascending: true });

      data = result.data || [];
      error = result.error;
    }

    // =========================================================
    // Unit and Position determine when the dropdowns open, not which options are available.
    else if (type === "positions") {
      if (!unitId) {
        return NextResponse.json({ message: "unit_id is required" }, { status: 400 });
      }

      data = await loadActiveOptions(
        "positions",
        "id, position_name, position_family_id, job_id",
        "position_name"
      );
      data.sort((a, b) => a.position_name.localeCompare(b.position_name, "th"));
    }
    else if (type === "position_levels") {
      if (!positionId) {
        return NextResponse.json({ message: "position_id is required" }, { status: 400 });
      }

      data = await loadActiveOptions("position_levels", "id, level_code, sort_order", "sort_order");
    }

    // =========================================================
    // Employment Types
    // =========================================================
    else if (type === "employment_types") {
      const result = await supabaseAdmin
        .from("employment_types")
        .select("id, type_name")
        .eq("status", "active")
        .order("type_name", { ascending: true });

      data = result.data || [];
      error = result.error;
    }

    // =========================================================
    // Payroll Types
    // =========================================================
    else if (type === "payroll_types") {
      const result = await supabaseAdmin
        .from("payroll_types")
        .select("id, payroll_type_name")
        .order("sort_order", { ascending: true });

      data = result.data || [];
      error = result.error;
    }

    // =========================================================
    // Roles
    // =========================================================
    else if (type === "roles") {
      const result = await supabaseAdmin
        .from("roles")
        .select("id, role_name")
        .eq("is_system", false)
        .order("role_name", { ascending: true });

      data = result.data || [];
      error = result.error;
    }

    else {
      return NextResponse.json(
        { message: "Invalid type" },
        { status: 400 }
      );
    }

    if (error) {
      console.error("employee-master error:", error);

      return NextResponse.json(
        {
          message: error.message || "Load master data failed",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      data,
    });
  } catch (error) {
    console.error("employee-master exception:", error);

    return NextResponse.json(
      {
        message: error.message || "Internal server error",
      },
      { status: 500 }
    );
  }
}

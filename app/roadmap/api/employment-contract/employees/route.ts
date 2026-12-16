import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { getCurrentRoadmapAccess } from "@/lib/roadmap/permissions";

export const dynamic = "force-dynamic";

function denied() {
  return NextResponse.json({ success: false, error: "ไม่มีสิทธิ์ใช้งานเมนูออกสัญญาจ้าง" }, { status: 403 });
}

export async function GET() {
  try {
    const access = await getCurrentRoadmapAccess();
    if (!access.ok) return access.response;
    if (!access.isSuperAdmin && !access.menus.includes("Employment Contract")) return denied();

    const { data: evaluations, error: evaluationError } = await supabaseAdmin
      .from("rm_evaluations")
      .select("employee_id,newSalary,currentSalary,new_designation,new_level,created_at,approved_at")
      .in("status", ["Completed", "SalaryUpdated"])
      .order("created_at", { ascending: false });
    if (evaluationError) throw evaluationError;

    const latestByEmployee = new Map<string, any>();
    for (const evaluation of evaluations || []) {
      if (evaluation.employee_id && !latestByEmployee.has(evaluation.employee_id)) {
        latestByEmployee.set(evaluation.employee_id, evaluation);
      }
    }
    const ids = [...latestByEmployee.keys()];
    if (!ids.length) return NextResponse.json({ success: true, data: [] });

    const { data: employees, error: employeeError } = await supabaseAdmin
      .from("employees")
      .select("id,employee_code,first_name_th,last_name_th,first_name_en,last_name_en,nickname_th,company_id,department_id,position_id,position_level_id,start_work_date,hire_date")
      .in("id", ids)
      .eq("is_deleted", false)
      .order("employee_code");
    if (employeeError) throw employeeError;

    const positionIds = [...new Set((employees || []).map((employee) => employee.position_id).filter(Boolean))];
    const levelIds = [...new Set((employees || []).map((employee) => employee.position_level_id).filter(Boolean))];
    const [{ data: positions, error: positionError }, { data: levels, error: levelError }] = await Promise.all([
      positionIds.length ? supabaseAdmin.from("positions").select("id,position_name").in("id", positionIds) : Promise.resolve({ data: [], error: null }),
      levelIds.length ? supabaseAdmin.from("position_levels").select("id,level_code").in("id", levelIds) : Promise.resolve({ data: [], error: null }),
    ]);
    if (positionError) throw positionError;
    if (levelError) throw levelError;

    const positionById = new Map((positions || []).map((position) => [position.id, position.position_name]));
    const levelById = new Map((levels || []).map((level) => [level.id, level.level_code]));
    const { data: assignments, error: assignmentError } = await supabaseAdmin
      .from("employee_position_assignments")
      .select("employee_id,org_position_slots:org_position_slots!employee_position_assignments_slot_fkey(position_id,positions:positions!org_position_slots_position_fkey(position_name))")
      .in("employee_id", ids)
      .eq("is_primary", true)
      .eq("status", "active");
    if (assignmentError) throw assignmentError;
    const assignedPositionByEmployee = new Map(
      (assignments || []).map((assignment) => [
        assignment.employee_id,
        assignment.org_position_slots?.[0]?.positions?.[0]?.position_name || "",
      ]),
    );

    return NextResponse.json({
      success: true,
      data: (employees || []).map((employee) => ({
        ...employee,
        position_name: positionById.get(employee.position_id) || assignedPositionByEmployee.get(employee.id) || "",
        level_code: levelById.get(employee.position_level_id) || "",
        evaluation: latestByEmployee.get(employee.id),
      })),
    });
  } catch (error) {
    console.error("Load employment contract employees failed", error);
    return NextResponse.json({ success: false, error: "โหลดรายชื่อพนักงานสำหรับออกสัญญาจ้างไม่สำเร็จ" }, { status: 500 });
  }
}

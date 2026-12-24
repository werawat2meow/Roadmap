import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

const normalize = (value) => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
export const employeeNameKey = (row) =>
  JSON.stringify([normalize(row.first_name_th), normalize(row.last_name_th)]);

// Match variable spacing in stored names, then compare both normalized fields exactly.
const pattern = (value) => "%" + normalize(value)
  .replace(/[\\%_]/g, "\\$&").replace(/[ *]+/g, "%") + "%";

export async function checkEmployeeName(body, guard, current = null) {
  const key = employeeNameKey(body);
  if (current && key === employeeNameKey(current)) return null;

  let query = supabaseAdmin.from("employees")
    .select("id,employee_code,first_name_th,last_name_th,start_work_date,company_id,branch_group_id,branch_id,department_id,division_id,unit_id,branches!employees_branch_id_fkey(branch_name)")
    .eq("is_deleted", false)
    .ilike("first_name_th", pattern(body.first_name_th))
    .ilike("last_name_th", pattern(body.last_name_th));
  if (current) query = query.neq("id", current.id);
  const { data, error } = await query.order("id");
  if (error) throw error;
  const matches = (data ?? []).filter(row => employeeNameKey(row) === key);
  if (!matches.length) return null;

  const confirmation = createHash("sha256")
    .update(JSON.stringify([current?.id, key, matches.map(row => row.id)]))
    .digest("hex");
  if (body.confirmDuplicateName === confirmation) return null;

  const visible = matches.filter(row => guard.canAccessEmployee(row));
  const details = visible.map(row => [
    "รหัส " + row.employee_code, row.branches?.branch_name,
    row.start_work_date && "เริ่มงาน " + row.start_work_date.split("-").reverse().join("/"),
  ].filter(Boolean).join(" · "));
  return NextResponse.json({
    success: false,
    code: "DUPLICATE_EMPLOYEE_NAME",
    error: "พบพนักงานชื่อและนามสกุลนี้อยู่แล้ว",
    details,
    confirmation,
  }, { status: 409 });
}

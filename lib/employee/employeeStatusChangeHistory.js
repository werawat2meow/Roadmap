import { supabaseAdmin } from "@/lib/supabaseServer";

const text = (value) => String(value ?? "").trim();

export async function getLatestEmployeeResignationReason(employeeId) {
  const { data, error } = await supabaseAdmin
    .from("employee_status_change_history")
    .select("reason,effective_date,changed_at")
    .eq("employee_id", employeeId)
    .not("reason", "is", null)
    .order("changed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function recordEmployeeResignation({
  employeeId,
  oldStatusId,
  newStatusId,
  effectiveDate,
  reason,
  actorUserAccountId = null,
}) {
  const cleanReason = text(reason);
  if (!employeeId || !newStatusId || !effectiveDate || !cleanReason) return;

  const latest = await getLatestEmployeeResignationReason(employeeId);
  if (latest?.reason === cleanReason && latest?.effective_date === effectiveDate) return;

  let previousStatusId = oldStatusId || null;
  if (!previousStatusId) {
    const { data, error } = await supabaseAdmin
      .from("employee_statuses")
      .select("id")
      .eq("status_code", "ACTIVE")
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    previousStatusId = data?.id || null;
  }
  if (!previousStatusId) throw new Error("ไม่พบสถานะเดิมสำหรับบันทึกประวัติการลาออก");

  const { error } = await supabaseAdmin
    .from("employee_status_change_history")
    .insert({
      employee_id: employeeId,
      old_status_id: previousStatusId,
      new_status_id: newStatusId,
      effective_date: effectiveDate,
      reason: cleanReason,
      actor_user_account_id: actorUserAccountId || null,
      change_source: "HR",
    });
  if (error) throw error;
}

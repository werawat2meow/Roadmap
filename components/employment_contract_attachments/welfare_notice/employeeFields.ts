import { supabaseAdmin } from "@/lib/supabaseServer";
import { getCurrentEmployeeCompensation, mapDocumentCompensation } from "../employeeData";

type WelfareEmployeeLevel = {
  position_level_id: string | null;
  position_levels: { level_code: string } | null;
};

export async function getWelfareEmployeeFields(employeeId: string | null) {
  if (!employeeId) return { ok: false, message: "กรุณาเชื่อมข้อมูลพนักงานก่อนออกหนังสือแจ้งสวัสดิการ" } as const;

  const { data, error } = await supabaseAdmin
    .from("employees")
    .select("position_level_id,position_levels(level_code)")
    .eq("id", employeeId)
    .eq("is_deleted", false)
    .maybeSingle()
    .overrideTypes<WelfareEmployeeLevel, { merge: false }>();
  if (error) throw error;
  const levels: { level_code: string | null } | { level_code: string | null }[] | null = data?.position_levels ?? null;
  const level = (Array.isArray(levels) ? levels[0] : levels)?.level_code?.trim().toUpperCase();
  if (!data?.position_level_id || !level || !/^P?(?:[2-9]|10)$/.test(level)) {
    return { ok: false, message: "กรุณาตรวจสอบระดับ P2–P10 ในทะเบียนพนักงานก่อนออกหนังสือแจ้งสวัสดิการ" } as const;
  }

  const compensation = await getCurrentEmployeeCompensation(employeeId);
  if (!compensation) {
    return { ok: false, message: "ไม่พบข้อมูลค่าตอบแทน กรุณาอัปเดตข้อมูลก่อนสร้างเอกสาร" } as const;
  }
  const pay = mapDocumentCompensation(compensation);
  const totalSalary = Object.values(pay).reduce((sum, amount) => sum + Math.round(amount * 100), 0) / 100;
  return { ok: true, fields: { level, ...pay, totalSalary } } as const;
}

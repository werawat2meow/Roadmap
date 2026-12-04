import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import {
  getCurrentRoadmapAccess,
  requireRoadmapPermission,
} from "@/lib/roadmap/permissions";

type ImportRow = Record<string, unknown>;

const text = (value: unknown) => String(value ?? "").trim();
const numberOrNull = (value: unknown) => {
  const parsed = Number(value);
  return text(value) === "" || !Number.isFinite(parsed) ? null : parsed;
};

export async function POST(request: Request) {
  try {
    const access = await getCurrentRoadmapAccess();
    if (!access.ok || !(await requireRoadmapPermission(access.employeeId, "Evaluation History"))) {
      return NextResponse.json({ success: false, error: "ไม่มีสิทธิ์นำเข้าประวัติการประเมิน" }, { status: 403 });
    }

    if (!access.employeeId) {
      return NextResponse.json({ success: false, error: "ไม่พบรหัสผู้ใช้งานสำหรับบันทึกข้อมูลนำเข้า" }, { status: 400 });
    }

    const body = await request.json();
    const rows = Array.isArray(body?.rows) ? (body.rows as ImportRow[]) : [];
    if (rows.length === 0) {
      return NextResponse.json({ success: false, error: "ไม่พบข้อมูลสำหรับนำเข้า" }, { status: 400 });
    }

    const groups = new Map<string, ImportRow[]>();
    rows.forEach((row) => {
      const key = text(row.evaluation_key) || [
        text(row.employee_code),
        text(row.evaluation_date),
        text(row.evaluation_type),
        text(row.evaluation_period),
      ].join("|");
      if (!key.replace(/\|/g, "")) return;
      groups.set(key, [...(groups.get(key) || []), row]);
    });

    const sourceCodes = [...new Set([...groups.values()].flat().map((row) => text(row.employee_code)).filter(Boolean))];
    const [{ data: currentEmployees, error: currentError }, { data: legacyCodes, error: legacyError }, { data: types, error: typesError }, { data: topics, error: topicsError }] = await Promise.all([
      supabaseAdmin.from("employees").select("id,employee_code").in("employee_code", sourceCodes),
      supabaseAdmin.from("employee_legacy_codes").select("employee_id,legacy_code").in("legacy_code", sourceCodes),
      supabaseAdmin.from("rm_evaluation_types").select("id,name,code"),
      supabaseAdmin.from("rm_category_items").select("id,topic,weight").eq("is_active", true),
    ]);

    if (currentError || legacyError || typesError || topicsError) {
      throw currentError || legacyError || typesError || topicsError;
    }

    const employeeByCode = new Map<string, string>();
    (currentEmployees || []).forEach((employee: any) => employeeByCode.set(text(employee.employee_code), employee.id));
    (legacyCodes || []).forEach((code: any) => {
      if (!employeeByCode.has(text(code.legacy_code))) employeeByCode.set(text(code.legacy_code), code.employee_id);
    });

    const typeByName = new Map<string, string>((types || []).map((type: any) => [text(type.name).toLowerCase(), type.id]));
    const topicByName = new Map<string, any>((topics || []).map((topic: any) => [text(topic.topic).toLowerCase(), topic]));
    const employeeIds = [...new Set([...employeeByCode.values()])];
    const { data: existingRows, error: existingError } = employeeIds.length
      ? await supabaseAdmin.from("rm_evaluations").select("employee_id,evaluation_type_id,evaluation_period").in("employee_id", employeeIds)
      : { data: [], error: null };
    if (existingError) throw existingError;

    const existingKeys = new Set((existingRows || []).map((row: any) => `${row.employee_id}|${row.evaluation_type_id}|${row.evaluation_period || ""}`));
    const issues: Array<{ evaluationKey: string; reason: string }> = [];
    let inserted = 0;

    for (const [evaluationKey, group] of groups) {
      const first = group[0];
      const sourceCode = text(first.employee_code);
      const employeeId = employeeByCode.get(sourceCode);
      if (!employeeId) {
        issues.push({ evaluationKey, reason: `ไม่พบรหัสพนักงาน ${sourceCode}` });
        continue;
      }

      const typeName = text(first.evaluation_type) || "Progression";
      const evaluationTypeId = typeByName.get(typeName.toLowerCase());
      if (!evaluationTypeId) {
        issues.push({ evaluationKey, reason: `ไม่พบประเภทการประเมิน ${typeName}` });
        continue;
      }

      const evaluationPeriod = text(first.evaluation_period) || text(first.evaluation_date);
      const duplicateKey = `${employeeId}|${evaluationTypeId}|${evaluationPeriod}`;
      if (existingKeys.has(duplicateKey)) {
        issues.push({ evaluationKey, reason: "พบประวัติการประเมินรายการนี้อยู่แล้ว" });
        continue;
      }

      const status = ["Draft", "Submitted", "Completed"].includes(text(first.status))
        ? text(first.status)
        : "Completed";
      const evaluationDate = text(first.evaluation_date);
      const { data: evaluation, error: insertError } = await supabaseAdmin
        .from("rm_evaluations")
        .insert({
          employee_id: employeeId,
          evaluator_id: access.employeeId,
          evaluation_type_id: evaluationTypeId,
          status,
          created_at: evaluationDate ? `${evaluationDate}T00:00:00.000Z` : undefined,
          completedAt: status === "Completed" ? new Date().toISOString() : null,
          totalScore: numberOrNull(first.total_score),
          maxScore: numberOrNull(first.max_score_total),
          currentSalary: numberOrNull(first.current_salary),
          newSalary: numberOrNull(first.new_salary),
          new_designation: text(first.new_designation) || null,
          new_level: text(first.new_level) || null,
          managerComment: text(first.manager_comment) || null,
          evaluation_period: evaluationPeriod || null,
          extra_data: {
            legacy_import: true,
            source_employee_code: sourceCode,
            legacy_topics: group.map((row) => ({
              topic: text(row.topic),
              max_score: numberOrNull(row.max_score),
              score: numberOrNull(row.score),
              remark: text(row.remark),
            })).filter((row) => row.topic),
          },
        })
        .select("id")
        .single();

      if (insertError || !evaluation) {
        issues.push({ evaluationKey, reason: insertError?.message || "บันทึกข้อมูลไม่สำเร็จ" });
        continue;
      }

      const scoreRows = group.flatMap((row) => {
        const topic = topicByName.get(text(row.topic).toLowerCase());
        const score = numberOrNull(row.score);
        return topic && score !== null ? [{
          evaluation_id: evaluation.id,
          category_item_id: topic.id,
          score,
          remark: text(row.remark) || null,
          is_included: true,
        }] : [];
      });
      if (scoreRows.length) await supabaseAdmin.from("rm_evaluation_scores").insert(scoreRows);
      existingKeys.add(duplicateKey);
      inserted += 1;
    }

    return NextResponse.json({ success: true, inserted, issueCount: issues.length, issues });
  } catch (error: any) {
    console.error("Evaluation history import failed", error);
    return NextResponse.json({ success: false, error: error?.message || "นำเข้าประวัติการประเมินไม่สำเร็จ" }, { status: 500 });
  }
}

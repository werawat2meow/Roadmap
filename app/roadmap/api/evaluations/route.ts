import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { createNotification } from "@/lib/notifications/createNotification";
import { getEvaluationCycleInfo } from "@/lib/roadmap/cycleHelper";
import { getRoadmapCycleSettings } from "@/lib/roadmap/cycleSettingsServer";
import { writeRoadmapAuditLog } from "@/lib/roadmap/auditLog";
import {
  getCurrentRoadmapAccess,
  requireRoadmapPermission,
} from "@/lib/roadmap/permissions";
import { validateEvaluationScores } from "./validation";

const isUuid = (value: string) =>
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(
    value,
  );

export async function GET(req: Request) {
  const url = new URL(req.url);
  const employeeId = url.searchParams.get("employeeId");
  const year = url.searchParams.get("year");
  const status = url.searchParams.get("status");

  if (!employeeId && !status) {
    return NextResponse.json(
      { success: false, error: "Missing employeeId or status query parameter" },
      { status: 400 },
    );
  }

  let query = supabaseAdmin
    .from("rm_evaluations")
    .select(
      `id,employee_id,status,created_at,totalScore,companyScore,departmentScore,expectationScore,examScore,maxScore,managerComment,evaluation_type_id,extra_data,currentSalary,newSalary,evaluation_period,evaluation_period_continued,special_compensation,new_designation,new_level,rm_evaluation_types(name),rm_evaluation_scores(category_item_id,score,remark,is_included),rm_evaluation_reviewers(manager_id,status)`,
    );

  if (employeeId) {
    query = query.eq("employee_id", employeeId);
  }

  if (status) {
    const statuses = status.split(",").map((s) => s.trim());
    query = query.in("status", statuses); // 👈 กรอง status เช่น Nominated
  }

  if (year) {
    query = query
      .gte("created_at", `${year}-01-01T00:00:00.000Z`)
      .lt("created_at", `${Number(year) + 1}-01-01T00:00:00.000Z`);
  }

  const { data, error } = await query.order("created_at", { ascending: false });

  if (error) {
    console.error("Failed to load evaluation history", error, employeeId);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }

  const employeeIds = [
    ...new Set(
      (data ?? []).map((item: any) => item.employee_id).filter(Boolean),
    ),
  ];

  let employeeRows: any[] = [];
  if (employeeIds.length > 0) {
    const { data: rows, error: employeeError } = await supabaseAdmin
      .from("employees")
      .select("id, first_name_th, last_name_th, employee_code")
      .in("id", employeeIds);

    if (employeeError) {
      console.error("Failed to load employee names", employeeError);
    } else {
      employeeRows = rows || [];
    }
  }

  const employeeMap = new Map(
    employeeRows.map((employee: any) => [employee.id, employee]),
  );

  const records = (data ?? []).map((item: any) => ({
    ...item,
    employee: employeeMap.get(item.employee_id) ?? null,
    evaluationType: item.rm_evaluation_types?.name ?? null,
  }));

  return NextResponse.json({ success: true, data: records });
}

async function resolveEvaluationTypeId(value?: string) {
  if (!value) return null;
  if (isUuid(value)) return value;

  const normalizedCode = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const { data: existingTypes, error: typeError } = await supabaseAdmin
    .from("rm_evaluation_types")
    .select("id")
    .or(`name.eq.${value},code.eq.${normalizedCode}`)
    .limit(1);

  if (typeError) {
    throw typeError;
  }

  if (existingTypes?.[0]?.id) {
    return existingTypes[0].id;
  }

  const { data: insertedType, error: insertTypeError } = await supabaseAdmin
    .from("rm_evaluation_types")
    .insert([{ name: value, code: normalizedCode }])
    .select()
    .single();

  if (insertTypeError) {
    throw insertTypeError;
  }

  return insertedType?.id;
}

const computeGrade = (percentage: number) => {
  if (percentage >= 85) return "A";
  if (percentage >= 75) return "B";
  if (percentage >= 65) return "C";
  if (percentage >= 50) return "D";
  return "F";
};

export async function POST(req: Request) {
  const body = await req.json();
  const evaluatorId = body.evaluatorId;
  const employeeId = body.employeeId;
  const status = body.status;
  const requestedTypeId = body.evaluationTypeId;
  const requestedTypeName = body.evaluationType;
  try {
    const allowed = await requireRoadmapPermission(evaluatorId, "Evaluate HR");

    if (!allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "คุณไม่มีสิทธิ์ใช้งานเมนูนี้",
        },
        { status: 403 },
      );
    }
  } catch (error) {
    console.error("Check Evaluate HR access failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "ไม่สามารถตรวจสอบสิทธิ์การประเมินได้",
      },
      { status: 500 },
    );
  }

  if (
    !employeeId ||
    !evaluatorId ||
    !status ||
    (!requestedTypeId && !requestedTypeName)
  ) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Missing required fields (employeeId, evaluatorId, evaluationTypeId or evaluationType, status)",
      },
      { status: 400 },
    );
  }

  if (!["Nominated", "Draft", "Submitted"].includes(status)) {
    return NextResponse.json(
      { success: false, error: "สถานะการประเมินไม่ถูกต้อง" },
      { status: 400 },
    );
  }
  // MGR includes empty UI rows; ignore only unselected rows with zero score.
  if (Array.isArray(body.scores)) {
    body.scores = body.scores.filter(
      (row: any) => !row || row.categoryItemId || Number(row.score) !== 0,
    );
  }
  const scoreError = validateEvaluationScores(body);
  if (scoreError) {
    return NextResponse.json(
      { success: false, error: scoreError },
      { status: 400 },
    );
  }

  const evaluationId = body.evaluationId?.trim();
  let existingEval: any = null;
  if (evaluationId) {
    const { data, error } = await supabaseAdmin
      .from("rm_evaluations")
      .select("id,employee_id,status,extra_data")
      .eq("id", evaluationId)
      .maybeSingle();
    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 },
      );
    }
    if (!data || data.employee_id !== employeeId) {
      return NextResponse.json(
        { success: false, error: "ไม่พบรายการประเมิน" },
        { status: 404 },
      );
    }
    if (["Completed", "Rejected", "SalaryUpdated"].includes(data.status)) {
      return NextResponse.json(
        { success: false, error: "รายการประเมินสิ้นสุดแล้ว ไม่สามารถแก้ไขได้" },
        { status: 409 },
      );
    }
    existingEval = data;
  }

  if (status === "Submitted") {
    const currentAccess = await getCurrentRoadmapAccess();
    const isSuperAdmin =
      currentAccess.ok && currentAccess.isSuperAdmin === true;

    let reviewerIds: string[] = Array.isArray(body.managerIds)
      ? body.managerIds
      : [];
    if (evaluationId) {
      const { data, error } = await supabaseAdmin
        .from("rm_evaluation_reviewers")
        .select("manager_id")
        .eq("evaluation_id", evaluationId);
      if (error) {
        return NextResponse.json(
          { success: false, error: error.message },
          { status: 500 },
        );
      }
      reviewerIds = (data || []).map((reviewer) => reviewer.manager_id);
    }
    if (!isSuperAdmin && reviewerIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "กรุณากำหนดผู้ประเมินก่อนส่งประเมิน" },
        { status: 400 },
      );
    }
    if (!isSuperAdmin && !reviewerIds.includes(evaluatorId)) {
      return NextResponse.json(
        { success: false, error: "คุณไม่ได้รับมอบหมายให้ประเมินรายการนี้" },
        { status: 403 },
      );
    }
  }

  const cycleSettings = await getRoadmapCycleSettings();
  let evaluationTypeId = requestedTypeId || null;
  if (!evaluationTypeId) {
    try {
      evaluationTypeId = await resolveEvaluationTypeId(requestedTypeName);
    } catch (error: any) {
      return NextResponse.json(
        {
          success: false,
          error: error?.message || "Failed to resolve evaluation type",
        },
        { status: 500 },
      );
    }
  }

  if (!evaluationTypeId) {
    return NextResponse.json(
      {
        success: false,
        error: "Unable to determine evaluation type ID",
      },
      { status: 400 },
    );
  }

  let evaluationTypeName = String(requestedTypeName || "").trim();
  if (!evaluationTypeName) {
    const { data: typeRow, error: typeNameError } = await supabaseAdmin
      .from("rm_evaluation_types")
      .select("name")
      .eq("id", evaluationTypeId)
      .maybeSingle();

    if (typeNameError) {
      return NextResponse.json(
        { success: false, error: typeNameError.message },
        { status: 500 },
      );
    }

    evaluationTypeName = String(typeRow?.name || "").trim();
  }

  if (evaluationTypeName.toLowerCase() !== "probation") {
    const { data: employee, error: employeeError } = await supabaseAdmin
      .from("employees")
      .select(
        "employee_statuses:employee_statuses!employees_employee_status_id_fkey(status_code)",
      )
      .eq("id", employeeId)
      .maybeSingle();

    if (employeeError) {
      return NextResponse.json(
        { success: false, error: employeeError.message },
        { status: 500 },
      );
    }

    const isPermanentEmployee =
      employee?.employee_statuses?.[0]?.status_code?.toUpperCase() === "ACTIVE";

    if (!isPermanentEmployee) {
      return NextResponse.json(
        {
          success: false,
          error: "พนักงานยังไม่เป็นพนักงานประจำ จึงประเมินได้เฉพาะ Probation",
        },
        { status: 403 },
      );
    }
  }

  const isLateSubmissionEligible = [
    "performance",
    "promote",
    "progression",
  ].includes(evaluationTypeName.toLowerCase());

  if (status === "Submitted" && isLateSubmissionEligible) {
    const cycleInfo = getEvaluationCycleInfo(undefined, cycleSettings);

    if (cycleInfo.isManagerLocked) {
      const { data: exception, error: exceptionError } = await supabaseAdmin
        .from("rm_cycle_submission_exceptions")
        .select("id")
        .eq("manager_id", evaluatorId)
        .eq("status", "active")
        .gte("expires_at", new Date().toISOString())
        .limit(1)
        .maybeSingle();

      if (exceptionError) {
        return NextResponse.json(
          { success: false, error: exceptionError.message },
          { status: 500 },
        );
      }

      if (!exception) {
        return NextResponse.json(
          {
            success: false,
            error:
              "ระบบปิดรับผลการประเมินประจำรอบแล้ว และยังไม่มีสิทธิ์ส่งคะแนนกรณีพิเศษ",
          },
          { status: 403 },
        );
      }
    }
  }

  const isManagerSubmitting = body.status === "Submitted";
  // ถ้ากด Submit ให้เป็น In_Review ไว้ก่อน จนกว่าจะตรวจพบว่าทุกคนกดครบแล้ว
  const isNomination = body.status === "Nominated";

  if (isNomination && !body.extra_data?.evaluation_month) {
    return NextResponse.json(
      { success: false, error: "กรุณาระบุเดือนที่ต้องการประเมิน" },
      { status: 400 },
    );
  }

  if (isNomination) {
    const cycleInfo = getEvaluationCycleInfo(undefined, cycleSettings);

    if (!cycleInfo.isNominationPeriod) {
      return NextResponse.json(
        {
          error: `ระบบเปิดรับเสนอรายชื่อเฉพาะวันที่ ${cycleSettings.nominationStartDay}-${cycleSettings.nominationEndDay}`,
        },
        { status: 403 },
      );
    }
  }
  const targetStatus = isManagerSubmitting ? "In_Review" : body.status;

  const existingReviewerSubmissions: Record<string, any> =
    existingEval?.extra_data?.reviewer_submissions || {};

  // ถ้าผู้ประเมินคนนี้กด Submit ให้บันทึกคะแนนจริงของคนนี้ไว้ (รวม Company + Department + Expectations ครบ)
  if (isManagerSubmitting) {
    existingReviewerSubmissions[evaluatorId] = {
      totalScore: Number(body.totalScore ?? 0),
      companyScore: Number(body.companyScore ?? 0),
      departmentScore: Number(body.departmentScore ?? 0),
      expectationScore: Number(body.expectationScore ?? 0),
      maxScore: Number(body.maxScore ?? 160),
      comment: body.managerComment || "",
      submittedAt: new Date().toISOString(),
    };
  }

  const mergedExtraData = {
    ...(body.extra_data || {}),
    reviewer_submissions: existingReviewerSubmissions,
  };

  const evalPayload = {
    employee_id: body.employeeId,
    evaluator_id: body.evaluatorId,
    evaluation_type_id: evaluationTypeId,
    status: targetStatus,
    companyScore: body.companyScore ?? null,
    departmentScore: body.departmentScore ?? null,
    expectationScore: body.expectationScore ?? null,
    totalScore: body.totalScore ?? null,
    currentSalary: body.currentSalary ?? null,
    newSalary: body.newSalary ?? null,
    managerComment: body.managerComment ?? null,
    examScore: body.examScore ?? null,
    maxScore: body.maxScore ?? null,
    extra_data: mergedExtraData, // 👈 ใช้ mergedExtraData ที่จำคะแนนของผู้ประเมินแต่ละคน
    evaluation_period: body.evaluationPeriod ?? null,
    evaluation_period_continued: body.evaluationPeriodContinued ?? null,
    special_compensation: body.specialCompensation ?? null,
    new_designation: body.newDesignation ?? null,
    new_level: body.newLevel ?? null,
  };

  let evalData: any = null;
  let evalError: any = null;

  if (evaluationId) {
    const updateResult = await supabaseAdmin
      .from("rm_evaluations")
      .update(evalPayload)
      .eq("id", evaluationId)
      .eq("status", existingEval.status)
      .select()
      .single();

    evalData = updateResult.data;
    evalError = updateResult.error;
  } else {
    const insertResult = await supabaseAdmin
      .from("rm_evaluations")
      .insert([evalPayload])
      .select()
      .single();

    evalData = insertResult.data;
    evalError = insertResult.error;
  }

  if (evalError || !evalData) {
    console.error("rm_evaluations save failed", evalError, body);
    return NextResponse.json(
      {
        success: false,
        error: evalError?.message ?? "Failed to save evaluation",
      },
      { status: 500 },
    );
  }

  await writeRoadmapAuditLog({
    userId: body.evaluatorId ?? null,
    employeeId: body.employeeId ?? null,
    page:
      body.status === "Nominated"
        ? "Evaluate MGR"
        : body.status === "Submitted"
          ? "Evaluate MGR"
          : "Evaluate HR",
    action:
      body.status === "Nominated"
        ? "evaluation_nominate"
        : body.status === "Submitted"
          ? "evaluation_submit"
          : body.status === "Draft"
            ? "evaluation_save_draft"
            : "evaluation_save",
    targetType: "rm_evaluation",
    targetId: evalData.id,
    description:
      body.status === "Nominated"
        ? "เสนอชื่อพนักงานเข้าแผนประเมิน"
        : body.status === "Submitted"
          ? "ส่งคะแนนประเมิน"
          : "บันทึกข้อมูลการประเมิน",
    metadata: {
      status: body.status,
      evaluationType: body.evaluationType,
      evaluationTypeId,
      totalScore: body.totalScore,
      maxScore: body.maxScore,
    },
  });

  if (isNomination) {
    try {
      // 1. ดึง HR/Admin จาก rm_user_access
      const { data: hrUsers } = await supabaseAdmin
        .from("rm_user_access")
        .select("employee_id")
        .in("role", ["Admin"]);

      const hrEmployeeIds = (hrUsers || [])
        .map((u) => u.employee_id)
        .filter(Boolean);

      // 2. ดึง user_accounts_id ของ HR
      const { data: hrAccounts } = await supabaseAdmin
        .from("user_accounts")
        .select("id")
        .in("employee_id", hrEmployeeIds);

      // 3. ยิง Notification ไปหา HR ทุกคน
      for (const hr of hrAccounts || []) {
        await createNotification({
          user_account_id: hr.id,
          notification_type: "roadmap_nomination_submitted",
          title: "📥 ได้รับรายชื่อพนักงานเข้าแผนรอบประเมิน",
          message: `หัวหน้างานได้ส่งรายชื่อพนักงาน (${requestedTypeName || "ประเมิน"}) เข้ามาแล้ว กรุณาตรวจสอบและออกใบประเมินภายในวันที่ ${cycleSettings.hrPrepareDeadlineDay}`,
          module_code: "roadmap",
          action_url: `/roadmap/evaluate/${body.employeeId}`,
          priority: "warning",
        });
      }
    } catch (notiErr) {
      console.error("Failed to notify HR about nomination:", notiErr);
    }
  }

  // 1. เพิ่ม/ซิงก์ผู้ประเมินทั้งตอนสร้างใบใหม่และตอนแก้ไขใบเดิม
  if (Array.isArray(body.managerIds) && (!evaluationId || status === "Draft")) {
    const requestedReviewerIds: string[] = Array.from(
      new Set(
        body.managerIds
          .map((managerId: unknown): string => String(managerId ?? "").trim())
          .filter(
            (managerId: string): managerId is string => managerId.length > 0,
          ),
      ),
    );

    const { data: existingReviewers, error: existingReviewersError } =
      await supabaseAdmin
        .from("rm_evaluation_reviewers")
        .select("id,manager_id")
        .eq("evaluation_id", evalData.id);

    if (existingReviewersError) {
      return NextResponse.json(
        { success: false, error: existingReviewersError.message },
        { status: 500 },
      );
    }

    const existingReviewerIds = new Set(
      (existingReviewers || []).map((reviewer) => String(reviewer.manager_id)),
    );
    const requestedReviewerIdSet = new Set(requestedReviewerIds);

    const reviewersToRemove = (existingReviewers || []).filter(
      (reviewer) => !requestedReviewerIdSet.has(String(reviewer.manager_id)),
    );

    for (const reviewer of reviewersToRemove) {
      const { error: removeReviewerError } = await supabaseAdmin
        .from("rm_evaluation_reviewers")
        .delete()
        .eq("id", reviewer.id);

      if (removeReviewerError) {
        return NextResponse.json(
          { success: false, error: removeReviewerError.message },
          { status: 500 },
        );
      }
    }

    const reviewerPayload = requestedReviewerIds
      .filter((managerId) => !existingReviewerIds.has(managerId))
      .map((managerId) => ({
        evaluation_id: evalData.id,
        manager_id: managerId,
        status: "Pending",
      }));

    if (reviewerPayload.length > 0) {
      const { error: reviewerError } = await supabaseAdmin
        .from("rm_evaluation_reviewers")
        .insert(reviewerPayload);

      if (reviewerError) {
        console.error(
          "rm_evaluation_reviewers insert failed",
          reviewerError,
          reviewerPayload,
        );
        return NextResponse.json(
          { success: false, error: reviewerError.message },
          { status: 500 },
        );
      }
    }
  }

  // 2. บันทึกคะแนนแยกรายบุคคลของผู้ประเมินคนนี้ลง rm_evaluation_reviewer_scores
  if (
    evaluatorId &&
    (isManagerSubmitting ||
      (Array.isArray(body.scores) && body.scores.length > 0))
  ) {
    const { data: currentReviewer } = await supabaseAdmin
      .from("rm_evaluation_reviewers")
      .select("id")
      .eq("evaluation_id", evalData.id)
      .eq("manager_id", evaluatorId)
      .maybeSingle();

    if (currentReviewer?.id) {
      await supabaseAdmin
        .from("rm_evaluation_reviewers")
        .update({
          status: isManagerSubmitting ? "Submitted" : "Draft",
          completedAt: isManagerSubmitting ? new Date().toISOString() : null,
          comment: body.managerComment || null,
        })
        .eq("id", currentReviewer.id);

      await supabaseAdmin
        .from("rm_evaluation_reviewer_scores")
        .delete()
        .eq("reviewer_id", currentReviewer.id);

      const reviewerScoreRows = (body.scores || []).map((s: any) => {
        const maxAllowed = Number(s.max ?? s.weight ?? 0);
        const rawScore = Number(s.score ?? 0);
        const clamped =
          maxAllowed > 0 ? Math.min(rawScore, maxAllowed) : rawScore;
        return {
          reviewer_id: currentReviewer.id,
          category_item_id: s.categoryItemId,
          score: Number(clamped.toFixed(2)), // หรือ keep decimals if schema allows
          remark: s.remark ?? null,
        };
      });

      const { error: reviewerScoreError } =
        reviewerScoreRows.length > 0
          ? await supabaseAdmin
              .from("rm_evaluation_reviewer_scores")
              .insert(reviewerScoreRows)
          : { error: null };

      if (reviewerScoreError) {
        console.error(
          "rm_evaluation_reviewer_scores insert failed",
          reviewerScoreError,
        );
      }
    }
  }

  // 3. ตรวจสอบว่ามี Reviewers ทั้งหมดกี่คน และกด Submit ครบหรือยัง
  const { data: allReviewers } = await supabaseAdmin
    .from("rm_evaluation_reviewers")
    .select("id, manager_id, status")
    .eq("evaluation_id", evalData.id);

  const totalReviewers = allReviewers?.length || 0;
  const submittedCount =
    allReviewers?.filter((r) => r.status === "Submitted").length || 0;
  const isAllCompleted =
    totalReviewers === 0 ||
    (totalReviewers > 0 && submittedCount === totalReviewers);

  if (isManagerSubmitting) {
    try {
      const { data: evaluatorAccount } = await supabaseAdmin
        .from("user_accounts")
        .select("id")
        .eq("employee_id", evaluatorId)
        .maybeSingle();

      if (evaluatorAccount?.id) {
        await supabaseAdmin
          .from("notifications")
          .update({
            is_read: true,
            read_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("user_account_id", evaluatorAccount.id)
          .eq("module_code", "roadmap")
          .eq("is_read", false)
          .or(
            "title.ilike.%ฟอร์มประเมิน%,message.ilike.%ลงคะแนน%,message.ilike.%ประเมิน%",
          );
      }
    } catch (notiErr) {
      console.error("Failed to mark evaluation notification as read:", notiErr);
    }
  }

  // 4. กรณีครบทุกคนแล้ว และผู้ประเมินกด Submit: นำคะแนนมารวมแล้วหาค่าเฉลี่ย
  // 4. กรณีครบทุกคนแล้ว และผู้ประเมินกด Submit: นำคะแนนมารวมแล้วหาค่าเฉลี่ย
  if (isAllCompleted && isManagerSubmitting) {
    const reviewerIds = (allReviewers || []).map((r) => r.id);
    const { data: allScores } = await supabaseAdmin
      .from("rm_evaluation_reviewer_scores")
      .select("reviewer_id, category_item_id, score, remark")
      .in("reviewer_id", reviewerIds);

    // คำนวณเฉลี่ยรายข้อสำหรับตาราง rm_evaluation_scores
    const itemMap = new Map<
      string,
      { totalScore: number; count: number; remark: string }
    >();
    (allScores || []).forEach((row: any) => {
      const prev = itemMap.get(row.category_item_id) || {
        totalScore: 0,
        count: 0,
        remark: "",
      };
      itemMap.set(row.category_item_id, {
        totalScore: prev.totalScore + Number(row.score || 0),
        count: prev.count + 1,
        remark: prev.remark
          ? `${prev.remark}; ${row.remark || ""}`
          : row.remark || "",
      });
    });

    const divisor = totalReviewers > 0 ? totalReviewers : 1;
    const finalScoresPayload: any[] = [];
    itemMap.forEach((val, itemId) => {
      const avgScore = val.totalScore / divisor;
      finalScoresPayload.push({
        evaluation_id: evalData.id,
        category_item_id: itemId,
        score: Number(avgScore.toFixed(2)),
        remark: val.remark || null,
        is_included: true,
      });
    });

    await supabaseAdmin
      .from("rm_evaluation_scores")
      .delete()
      .eq("evaluation_id", evalData.id);

    if (finalScoresPayload.length > 0) {
      await supabaseAdmin
        .from("rm_evaluation_scores")
        .insert(finalScoresPayload);
    }

    // ⭐️ คำนวณผลรวมตามโจทย์ลูกค้า: นำคะแนนรวมที่ได้ของผู้ประเมินทุกคนมาบวกกัน แล้วหารตามจำนวนผู้ประเมิน
    let finalTotalScore = Number(body.totalScore ?? 0);
    let finalCompanyScore = Number(body.companyScore ?? 0);
    let finalDepartmentScore = Number(body.departmentScore ?? 0);
    let finalExpectationScore = Number(body.expectationScore ?? 0);
    const summaryMaxScore = Number(body.maxScore) || 160;

    if (totalReviewers > 1) {
      const submissions = (allReviewers || [])
        .map((rev) => existingReviewerSubmissions[rev.manager_id])
        .filter(Boolean);

      if (submissions.length === totalReviewers) {
        const count = submissions.length;

        const sumTotal = submissions.reduce(
          (acc, s) => acc + Number(s.totalScore || 0),
          0,
        );
        const sumCompany = submissions.reduce(
          (acc, s) => acc + Number(s.companyScore || 0),
          0,
        );
        const sumDept = submissions.reduce(
          (acc, s) => acc + Number(s.departmentScore || 0),
          0,
        );
        const sumExp = submissions.reduce(
          (acc, s) => acc + Number(s.expectationScore || 0),
          0,
        );

        finalTotalScore = Math.round((sumTotal / count) * 100) / 100;
        finalCompanyScore = Math.round((sumCompany / count) * 100) / 100;
        finalDepartmentScore = Math.round((sumDept / count) * 100) / 100;
        finalExpectationScore = Math.round((sumExp / count) * 100) / 100;
      } else {
        console.error("Missing reviewer submissions for final score", {
          totalReviewers,
          reviewerIds: (allReviewers || []).map((r) => r.manager_id),
          submissions,
        });

        return NextResponse.json(
          {
            success: false,
            error: "ยังมีข้อมูลคะแนนผู้ประเมินไม่ครบ ไม่สามารถสรุปคะแนนรวมได้",
          },
          { status: 400 },
        );
      }
    }

    // คิดเป็นเปอร์เซ็นต์: (คะแนนที่ได้หารสอง / คะแนนเต็ม) * 100
    const percentage =
      summaryMaxScore > 0
        ? Math.round((finalTotalScore / summaryMaxScore) * 100 * 100) / 100
        : 0;

    const finalGrade = computeGrade(percentage);

    console.log("FINAL REVIEWER SUBMISSIONS", {
      totalReviewers,
      submittedCount,
      reviewerIds: (allReviewers || []).map((r) => r.manager_id),
      submissions: (allReviewers || []).map(
        (r) => existingReviewerSubmissions[r.manager_id],
      ),
      finalTotalScore,
      summaryMaxScore,
    });

    const { data: finalizedEval } = await supabaseAdmin
      .from("rm_evaluations")
      .update({
        status: "Submitted",
        companyScore: finalCompanyScore,
        departmentScore: finalDepartmentScore,
        expectationScore: finalExpectationScore,
        totalScore: finalTotalScore,
        maxScore: summaryMaxScore,
        grade: finalGrade,
        completedAt: new Date().toISOString(),
      })
      .eq("id", evalData.id)
      .select()
      .single();

    return NextResponse.json(
      {
        success: true,
        data: finalizedEval,
        isFullyCompleted: true,
        message:
          "ประเมินครบทุกคนแล้ว รวมคะแนนเฉลี่ยและส่งไปยัง Management เรียบร้อยแล้ว",
      },
      { status: 200 },
    );
  }

  // 5. ถ้ายังประเมินไม่ครบ (เช่น 1/2 คน) หรือเป็นการ Save Draft
  let responseMessage = "บันทึกแบบร่างเรียบร้อยแล้ว";
  if (isManagerSubmitting) {
    responseMessage = `บันทึกคะแนนของคุณเรียบร้อยแล้ว (รอผู้ประเมินท่านอื่น ${submittedCount}/${totalReviewers})`;
  } else if (body.status === "Nominated") {
    responseMessage = "ส่งรายชื่อพนักงานเข้าแผนรอบประเมินเรียบร้อยแล้ว";
  } else if (body.status === "Draft" && evaluationId) {
    responseMessage = "อนุมัติออกใบประเมินเรียบร้อยแล้ว";
  }

  return NextResponse.json(
    {
      success: true,
      data: evalData,
      isFullyCompleted: false,
      submittedCount,
      totalReviewers,
      message: responseMessage,
    },
    { status: 201 },
  );
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const evaluationId = url.searchParams.get("id");

  if (!evaluationId) {
    return NextResponse.json(
      { success: false, error: "Missing id" },
      { status: 400 },
    );
  }

  await supabaseAdmin
    .from("rm_evaluation_reviewers")
    .delete()
    .eq("evaluation_id", evaluationId);
  await supabaseAdmin
    .from("rm_evaluation_scores")
    .delete()
    .eq("evaluation_id", evaluationId);

  const { error } = await supabaseAdmin
    .from("rm_evaluations")
    .delete()
    .eq("id", evaluationId);

  if (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }
  return NextResponse.json({ success: true });
}

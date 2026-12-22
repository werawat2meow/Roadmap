import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { getAuthenticatedUser } from "@/lib/auth/getAuthenticatedUser";
import { writeRoadmapAuditLog } from "@/lib/roadmap/auditLog";

export async function POST(req: Request) {
  try {
    const auth = await getAuthenticatedUser();

    if (!auth?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const body = await req.json();
    const {
      evaluationId,
      action,
      rejectionNote,
      approvalNote,
      salaryEffectiveMonth,
    } = body;

    if (
      !evaluationId ||
      !action ||
      !["approve", "reject", "return"].includes(action)
    ) {
      return NextResponse.json(
        { success: false, error: "ข้อมูลไม่ครบหรือ action ไม่ถูกต้อง" },
        { status: 400 },
      );
    }
    if (action === "approve" && !approvalNote?.trim()) {
      return NextResponse.json(
        { success: false, error: "กรุณาระบุหมายเหตุการอนุมัติ" },
        { status: 400 },
      );
    }
    if (action !== "approve" && !rejectionNote?.trim()) {
      return NextResponse.json(
        { success: false, error: "กรุณาระบุเหตุผลก่อนดำเนินการ" },
        { status: 400 },
      );
    }

    const { data: currentEvaluation, error: currentError } = await supabaseAdmin
      .from("rm_evaluations")
      .select("id,status,employee_id,new_level,new_designation,newSalary")
      .eq("id", evaluationId)
      .maybeSingle();
    if (currentError) throw currentError;
    if (!currentEvaluation) {
      return NextResponse.json(
        { success: false, error: "ไม่พบรายการประเมิน" },
        { status: 404 },
      );
    }
    if (currentEvaluation.status !== "Submitted") {
      return NextResponse.json(
        { success: false, error: "ดำเนินการได้เฉพาะรายการที่ส่งประเมินครบแล้ว" },
        { status: 409 },
      );
    }

    let approvedPositionLevel: { id: string } | null = null;
    let approvedPosition: { id: string } | null = null;
    if (action === "approve") {
      const requestedLevel = String(currentEvaluation.new_level ?? "").trim();
      const requestedDesignation = String(
        currentEvaluation.new_designation ?? "",
      ).trim();
      // A dash/empty value means the employee keeps the current level.
      // Only resolve and apply a new position level when one was explicitly proposed.
      if (requestedLevel && requestedLevel !== "-") {
        const positionLevelResult = await supabaseAdmin
          .from("position_levels")
          .select("id")
          .eq("level_code", requestedLevel.toUpperCase())
          .maybeSingle();

        if (positionLevelResult.error) throw positionLevelResult.error;
        approvedPositionLevel = positionLevelResult.data;

        if (!approvedPositionLevel) {
          const fallback = await supabaseAdmin
            .from("position_levels")
            .select("id")
            .eq("level_name", requestedLevel)
            .maybeSingle();

          if (fallback.error) throw fallback.error;
          approvedPositionLevel = fallback.data;
        }

        if (!approvedPositionLevel) {
          return NextResponse.json(
            {
              success: false,
              error: `ไม่พบระดับตำแหน่ง ${requestedLevel} ในระบบ จึงยังอนุมัติไม่ได้`,
            },
            { status: 400 },
          );
        }
      }

      if (requestedDesignation && requestedDesignation !== "-") {
        const positionResult = await supabaseAdmin
          .from("positions")
          .select("id")
          .eq("status", "active")
          .ilike("position_name", requestedDesignation)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();

        if (positionResult.error) throw positionResult.error;
        approvedPosition = positionResult.data;

        if (!approvedPosition) {
          const generatedPositionCode = `AUTO-${Date.now().toString(36).toUpperCase()}`;
          const createdPositionResult = await supabaseAdmin
            .from("positions")
            .insert({
              position_code: generatedPositionCode,
              position_name: requestedDesignation,
              status: "active",
            })
            .select("id")
            .single();

          if (createdPositionResult.error) {
            throw createdPositionResult.error;
          }

          approvedPosition = createdPositionResult.data;
        }

        if (approvedPositionLevel) {
          const { data: existingMapping, error: mappingLookupError } =
            await supabaseAdmin
              .from("position_level_mappings")
              .select("id")
              .eq("position_id", approvedPosition.id)
              .eq("position_level_id", approvedPositionLevel.id)
              .maybeSingle();

          if (mappingLookupError) throw mappingLookupError;

          if (!existingMapping) {
            const { error: mappingInsertError } = await supabaseAdmin
              .from("position_level_mappings")
              .insert({
                position_id: approvedPosition.id,
                position_level_id: approvedPositionLevel.id,
                is_default: true,
              });

            if (mappingInsertError) throw mappingInsertError;
          }
        }
      }
    }

    const now = new Date().toISOString();
    const updatePayload: any = {
      status:
        action === "approve"
          ? "Completed"
          : action === "reject"
            ? "Rejected"
            : "Returned",
      completedAt: action === "approve" ? now : null,
    };

    if (action === "approve") {
      updatePayload.approved_by = auth.user.id;
      updatePayload.approved_at = now;
      updatePayload.approval_note = approvalNote?.trim() || null;
      updatePayload.salary_effective_month =
        salaryEffectiveMonth?.trim() || null;

      updatePayload.rejected_by = null;
      updatePayload.rejected_at = null;
      updatePayload.rejection_note = null;
    } else {
      updatePayload.rejected_by = auth.user.id;
      updatePayload.rejected_at = now;
      updatePayload.rejection_note = rejectionNote || null;
      updatePayload.approved_by = null;
      updatePayload.approved_at = null;
      updatePayload.approval_note = null;
      updatePayload.salary_effective_month = null;
    }

    const { data: updatedEvaluation, error } = await supabaseAdmin
      .from("rm_evaluations")
      .update(updatePayload)
      .eq("id", evaluationId)
      .eq("status", "Submitted")
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!updatedEvaluation) {
      return NextResponse.json(
        { success: false, error: "สถานะรายการเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่" },
        { status: 409 },
      );
    }

    await writeRoadmapAuditLog({
      userId: auth.user.id,
      page: "Management",
      action:
        action === "approve"
          ? "management_approve"
          : action === "reject"
            ? "management_reject"
            : "management_return",
      targetType: "rm_evaluation",
      targetId: evaluationId,
      description:
        action === "approve"
          ? "อนุมัติผลการประเมิน"
          : action === "reject"
            ? "ไม่อนุมัติผลการประเมิน"
            : "ตีกลับผลการประเมิน",
      metadata: {
        action,
        rejectionNote,
        approvalNote,
        salaryEffectiveMonth,
      },
    });

    if (action === "approve") {
      const { data: evaluation, error: evalFetchError } = await supabaseAdmin
        .from("rm_evaluations")
        .select(
          `
      id,
      employee_id,
      extra_data,
      evaluation_period_continued,
      rm_evaluation_types(name)
    `,
        )
        .eq("id", evaluationId)
        .maybeSingle();

      if (evalFetchError) throw evalFetchError;
      if (approvedPositionLevel || approvedPosition) {
        const employeeUpdatePayload: Record<string, unknown> = {
          updated_at: now,
        };

        if (approvedPositionLevel) {
          employeeUpdatePayload.position_level_id = approvedPositionLevel.id;
        }
        if (approvedPosition) {
          employeeUpdatePayload.position_id = approvedPosition.id;
        }

        const { error: employeeLevelError } = await supabaseAdmin
          .from("employees")
          .update(employeeUpdatePayload)
          .eq("id", evaluation.employee_id);

        if (employeeLevelError) throw employeeLevelError;
      }

      const approvedSalary = Number(currentEvaluation.newSalary);
      if (Number.isFinite(approvedSalary) && approvedSalary > 0) {
        const { data: currentCompensation, error: compensationLookupError } =
          await supabaseAdmin
            .from("employee_compensations")
            .select("id")
            .eq("employee_id", evaluation.employee_id)
            .eq("status", "active")
            .order("effective_from", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (compensationLookupError) throw compensationLookupError;

        const compensationPayload: Record<string, unknown> = {
          base_salary: approvedSalary,
          updated_by: auth.user.id,
          updated_at: now,
          source_type: "manual",
          reason: "อัปเดตเงินเดือนจากผลการประเมินที่อนุมัติแล้ว",
        };

        if (approvedPosition) {
          compensationPayload.position_id = approvedPosition.id;
        }
        if (approvedPositionLevel) {
          compensationPayload.position_level_id = approvedPositionLevel.id;
        }

        const compensationMutation = currentCompensation
          ? supabaseAdmin
              .from("employee_compensations")
              .update(compensationPayload)
              .eq("id", currentCompensation.id)
          : supabaseAdmin.from("employee_compensations").insert({
              employee_id: evaluation.employee_id,
              ...compensationPayload,
              currency_code: "THB",
              effective_from: now.slice(0, 10),
              status: "active",
            });

        const { error: compensationMutationError } = await compensationMutation;
        if (compensationMutationError) throw compensationMutationError;
      }

      const evaluationTypeName =
        (evaluation?.rm_evaluation_types as any)?.name ?? "";

      const isProbationExtended =
        evaluationTypeName === "Probation" &&
        Boolean(
          evaluation?.evaluation_period_continued?.trim() ||
          evaluation?.extra_data?.isProbationExtended,
        );

      if (isProbationExtended) {
        const continuedEndDate =
          evaluation?.evaluation_period_continued?.split(" - ")?.[1] || null;

        await supabaseAdmin
          .from("employees")
          .update({
            probation_status: "extended",
            probation_end_date: continuedEndDate,
            updated_at: now,
          })
          .eq("id", evaluation.employee_id);
      }
    }

    // 🔥 เพิ่มส่วนนี้: ถ้าเป็นการตีกลับแก้ไข ให้รีเซ็ตสถานะของผู้ประเมินทุกคนกลับเป็น Draft
    if (action === "return") {
      await supabaseAdmin
        .from("rm_evaluation_reviewers")
        .update({
          status: "Draft",
          completedAt: null,
        })
        .eq("evaluation_id", evaluationId);
    }

    return NextResponse.json({
      success: true,
      message:
        action === "approve"
          ? "อนุมัติเรียบร้อยแล้ว"
          : action === "reject"
            ? "ไม่อนุมัติเรียบร้อยแล้ว"
            : "ตีกลับให้แก้ไขเรียบร้อยแล้ว",
    });
  } catch (error: any) {
    console.error("Executive status update failed:", error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }
}

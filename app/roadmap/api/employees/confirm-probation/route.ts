import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { getAuthenticatedUser } from "@/lib/auth/getAuthenticatedUser";
import { writeRoadmapAuditLog } from "@/lib/roadmap/auditLog";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { employeeId, evaluationId } = body;

    if (!employeeId || !evaluationId) {
      return NextResponse.json(
        { success: false, error: "Missing employeeId or evaluationId" },
        { status: 400 },
      );
    }
    const auth = await getAuthenticatedUser();

    if (!auth?.user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const { data: evaluation, error: evalError } = await supabaseAdmin
      .from("rm_evaluations")
      .select(
        `
        id,
        employee_id,
        status,
        evaluation_period_continued,
        extra_data,
        rm_evaluation_types(name)
      `,
      )
      .eq("id", evaluationId)
      .eq("employee_id", employeeId)
      .maybeSingle();

    if (evalError) throw evalError;

    if (!evaluation) {
      return NextResponse.json(
        { success: false, error: "ไม่พบข้อมูลประเมิน" },
        { status: 404 },
      );
    }

    const evaluationTypeName =
      (evaluation.rm_evaluation_types as any)?.name ?? "";

    if (
      evaluation.status !== "Completed" ||
      evaluationTypeName !== "Probation"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "รายการนี้ยังไม่ใช่ Probation ที่อนุมัติแล้ว",
        },
        { status: 400 },
      );
    }

    const isExtended = Boolean(
      evaluation.evaluation_period_continued?.trim() ||
      evaluation.extra_data?.isProbationExtended,
    );

    if (isExtended) {
      return NextResponse.json(
        {
          success: false,
          error: "รายการนี้เป็นเคสต่อโปร ยังไม่สามารถอัปเดตเป็นพนักงานประจำได้",
        },
        { status: 400 },
      );
    }

    const { data: fulltimeType, error: fulltimeTypeError } = await supabaseAdmin
      .from("employment_types")
      .select("id")
      .eq("type_code", "FULLTIME")
      .maybeSingle();

    if (fulltimeTypeError) throw fulltimeTypeError;

    if (!fulltimeType?.id) {
      return NextResponse.json(
        {
          success: false,
          error: "ไม่พบประเภทพนักงาน FULLTIME ในตาราง employment_types",
        },
        { status: 400 },
      );
    }

    const { data: activeStatus, error: activeStatusError } =
      await supabaseAdmin
        .from("employee_statuses")
        .select("id")
        .eq("status_code", "ACTIVE")
        .maybeSingle();

    if (activeStatusError) throw activeStatusError;

    if (!activeStatus?.id) {
      return NextResponse.json(
        {
          success: false,
          error: "ไม่พบสถานะพนักงาน ACTIVE ในตาราง employee_statuses",
        },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();

    const { error: updateError } = await supabaseAdmin
      .from("employees")
      .update({
        probation_status: "passed",
        employment_type_id: fulltimeType.id,
        employee_status_id: activeStatus.id,
        confirmation_date: now,
        updated_at: now,
      })
      .eq("id", employeeId);

    if (updateError) throw updateError;
    await writeRoadmapAuditLog({
      userId: auth.user.id,
      page: "Reports",
      action: "confirm_probation_passed",
      targetType: "employee",
      targetId: employeeId,
      description: "อัปเดตพนักงานทดลองงานเป็นพนักงานประจำ",
      metadata: {
        evaluationId,
      },
    });

    return NextResponse.json({
      success: true,
      message: "อัปเดตเป็นพนักงานประจำเรียบร้อยแล้ว",
    });
  } catch (error: any) {
    console.error("Confirm probation failed:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Confirm probation failed" },
      { status: 500 },
    );
  }
}

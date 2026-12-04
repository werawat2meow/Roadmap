import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

const NON_PROBATION_TYPES = ["Performance", "Promote", "Progression"];

export async function GET(req: Request) {
  const url = new URL(req.url);
  const managerId = url.searchParams.get("managerId");
  const now = new Date().toISOString();

  let query = supabaseAdmin
    .from("rm_cycle_submission_exceptions")
    .select("id,manager_id,expires_at,reason,status,created_at,employees(id,employee_code,first_name_th,last_name_th)")
    .order("created_at", { ascending: false });

  if (managerId) query = query.eq("manager_id", managerId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 },
    );
  }

  const rows = (data || []).map((item: any) => ({
    ...item,
    isActive: item.status === "active" && item.expires_at >= now,
    allowedEvaluationTypes: NON_PROBATION_TYPES,
  }));

  return NextResponse.json({
    success: true,
    data: managerId ? rows.filter((item) => item.isActive) : rows,
    hasAccess: managerId ? rows.some((item) => item.isActive) : undefined,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const managerId = String(body.managerId || "").trim();
    const expiresAt = String(body.expiresAt || "").trim();
    const reason = String(body.reason || "").trim();

    if (!managerId || !expiresAt || !reason) {
      return NextResponse.json(
        { success: false, error: "กรุณาระบุหัวหน้า วันหมดเขต และเหตุผล" },
        { status: 400 },
      );
    }

    const expiresDate = new Date(`${expiresAt}T23:59:59+07:00`);
    if (Number.isNaN(expiresDate.getTime())) {
      return NextResponse.json(
        { success: false, error: "รูปแบบวันหมดเขตไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const { data: employee, error: employeeError } = await supabaseAdmin
      .from("employees")
      .select("id")
      .eq("id", managerId)
      .maybeSingle();

    if (employeeError) throw employeeError;
    if (!employee) {
      return NextResponse.json(
        { success: false, error: "ไม่พบหัวหน้าที่เลือก" },
        { status: 404 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("rm_cycle_submission_exceptions")
      .insert({
        manager_id: managerId,
        expires_at: expiresDate.toISOString(),
        reason,
        status: "active",
      })
      .select("id,manager_id,expires_at,reason,status,created_at,employees(id,employee_code,first_name_th,last_name_th)")
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "สร้างสิทธิ์กรณีพิเศษไม่สำเร็จ" },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const id = String(body.id || "").trim();

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ไม่พบรหัสสิทธิ์กรณีพิเศษ" },
        { status: 400 },
      );
    }

    const { data, error } = await supabaseAdmin
      .from("rm_cycle_submission_exceptions")
      .update({ status: "revoked", revoked_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "active")
      .select("id,manager_id,expires_at,reason,status,created_at")
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "ยกเลิกสิทธิ์กรณีพิเศษไม่สำเร็จ" },
      { status: 500 },
    );
  }
}

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

export async function GET(request: Request) {
  try {
    const employeeId = new URL(request.url).searchParams.get("employee_id");
    if (!employeeId) return json({ success: false, error: "employee_id is required" }, 400);

    const { data, error } = await supabaseAdmin
      .from("employee_present_overrides")
      .select("id,employee_id,override_type,title,code,description,position_level_id,is_allowed,amount,amount_unit,quota_frequency,is_unlimited,scope_text,condition_text,note,apply_scope,effective_from,effective_to,is_active,created_at,updated_at")
      .eq("employee_id", employeeId)
      .eq("is_active", true)
      .order("created_at", { ascending: true });

    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true, data: data || [] });
  } catch (error: any) {
    return json({ success: false, error: error?.message || "Failed to load present overrides" }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const employeeId = String(body?.employeeId || "").trim();
    const overrideType = String(body?.overrideType || "").trim();
    const title = String(body?.title || "").trim();
    if (!employeeId || !title || !["authority", "benefit"].includes(overrideType)) {
      return json({ success: false, error: "กรุณาระบุพนักงาน ประเภท และชื่อสิทธิ์" }, 400);
    }

    const payload = {
      employee_id: employeeId,
      override_type: overrideType,
      title,
      code: body.code ? String(body.code).trim() : null,
      description: body.description ? String(body.description).trim() : null,
      position_level_id: body.positionLevelId || null,
      is_allowed: body.isAllowed === undefined ? true : Boolean(body.isAllowed),
      amount: body.amount === "" || body.amount == null ? null : Number(body.amount),
      amount_unit: body.amountUnit ? String(body.amountUnit).trim() : null,
      quota_frequency: body.quotaFrequency ? String(body.quotaFrequency).trim() : null,
      is_unlimited: Boolean(body.isUnlimited),
      scope_text: body.scopeText ? String(body.scopeText).trim() : null,
      condition_text: body.conditionText ? String(body.conditionText).trim() : null,
      note: body.note ? String(body.note).trim() : null,
      apply_scope: body.applyScope === "document" ? "document" : "permanent",
      effective_from: body.effectiveFrom || null,
      effective_to: body.effectiveTo || null,
      is_active: true,
    };

    const { data, error } = await supabaseAdmin.from("employee_present_overrides").insert(payload).select().single();
    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true, data });
  } catch (error: any) {
    return json({ success: false, error: error?.message || "Failed to create present override" }, 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const id = String(body?.id || "").trim();
    if (!id) return json({ success: false, error: "id is required" }, 400);

    const { error } = await supabaseAdmin.from("employee_present_overrides").update({ is_active: false }).eq("id", id);
    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true });
  } catch (error: any) {
    return json({ success: false, error: error?.message || "Failed to remove present override" }, 500);
  }
}

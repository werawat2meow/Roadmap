import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";

const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
const currentYear = () => new Date().getFullYear();

export async function GET() {
  try {
    const year = currentYear();
    const [{ data: levels, error: levelsError }, { data: categories, error: categoriesError }, { data: benefits, error: benefitsError }, { data: rules, error: rulesError }] = await Promise.all([
      supabaseAdmin.from("position_levels").select("id,level_code,level_name,status,sort_order").order("sort_order", { ascending: true }),
      supabaseAdmin.from("benefit_categories").select("id,category_code,category_name,description,sort_order,is_active").order("sort_order", { ascending: true }),
      supabaseAdmin.from("benefits").select("id,category_id,benefit_code,benefit_name,description,benefit_type,active_period,is_active,sort_order").order("sort_order", { ascending: true }),
      supabaseAdmin.from("benefit_policy_rules").select("id,benefit_id,policy_name,policy_code,rule_year,position_level,employment_type_id,employee_status_id,min_service_months,max_service_months,min_age,max_age,probation_required,quota_amount,quota_unit,quota_frequency,is_unlimited,priority,is_active").eq("rule_year", year).order("priority", { ascending: true }),
    ]);

    const error = levelsError || categoriesError || benefitsError || rulesError;
    if (error) return json({ success: false, error: error.message }, 500);

    const availableLevels = (levels || []).filter((level: any) => level.level_code !== "P1");
    const data = (categories || []).map((category: any) => ({
      ...category,
      benefits: (benefits || [])
        .filter((benefit: any) => benefit.category_id === category.id)
        .map((benefit: any) => ({
          ...benefit,
          rules: (rules || []).filter((rule: any) => rule.benefit_id === benefit.id),
        })),
    }));

    return json({ success: true, data, levels: availableLevels, ruleYear: year });
  } catch (error: any) {
    return json({ success: false, error: error?.message || "Failed to load benefit settings" }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const resource = String(body?.resource || "");
    let table = "";
    let payload: Record<string, unknown> = {};
    const year = Number(body.ruleYear || currentYear());

    if (resource === "category") {
      table = "benefit_categories";
      payload = {
        category_code: String(body.categoryCode || "").trim(),
        category_name: String(body.categoryName || "").trim(),
        description: body.description ? String(body.description).trim() : null,
        sort_order: Number(body.sortOrder || 0),
      };
      if (!payload.category_code || !payload.category_name) return json({ success: false, error: "กรุณาระบุรหัสและชื่อหมวดสิทธิประโยชน์" }, 400);
    } else if (resource === "benefit") {
      table = "benefits";
      const requestedCode = String(body.benefitCode || "").trim();
      const benefitCode = requestedCode || `benefit_${String(body.categoryId || "").slice(0, 8)}_${Date.now()}`;
      const { data: existing, error: lookupError } = await supabaseAdmin.from("benefits").select("id").eq("benefit_code", benefitCode).maybeSingle();
      if (lookupError) return json({ success: false, error: lookupError.message }, 500);
      payload = {
        category_id: String(body.categoryId || ""),
        benefit_code: existing ? `${benefitCode}_${Date.now()}` : benefitCode,
        benefit_name: String(body.benefitName || "").trim(),
        description: body.description ? String(body.description).trim() : null,
        benefit_type: body.benefitType ? String(body.benefitType).trim() : "general",
        active_period: body.activePeriod ? String(body.activePeriod).trim() : null,
        sort_order: Number(body.sortOrder || 0),
      };
      if (!payload.category_id || !payload.benefit_code || !payload.benefit_name) return json({ success: false, error: "กรุณาระบุหมวด รหัส และชื่อสิทธิประโยชน์" }, 400);
    } else if (resource === "rule") {
      table = "benefit_policy_rules";
      payload = {
        benefit_id: String(body.benefitId || ""),
        policy_name: String(body.policyName || "สิทธิประโยชน์ตาม Level").trim(),
        policy_code: String(body.policyCode || `benefit_policy_${String(body.benefitId || "").slice(0, 8)}_${String(body.positionLevel || "level")}_${year}`).trim(),
        rule_year: year,
        position_level: String(body.positionLevel || "").trim(),
        min_service_months: body.minServiceMonths === "" || body.minServiceMonths == null ? 0 : Number(body.minServiceMonths),
        max_service_months: body.maxServiceMonths === "" || body.maxServiceMonths == null ? null : Number(body.maxServiceMonths),
        min_age: body.minAge === "" || body.minAge == null ? null : Number(body.minAge),
        max_age: body.maxAge === "" || body.maxAge == null ? null : Number(body.maxAge),
        probation_required: Boolean(body.probationRequired),
        quota_amount: body.quotaAmount === "" || body.quotaAmount == null ? null : Number(body.quotaAmount),
        quota_unit: body.quotaUnit ? String(body.quotaUnit).trim() || null : null,
        quota_frequency: body.quotaFrequency ? String(body.quotaFrequency).trim() : "yearly",
        is_unlimited: Boolean(body.isUnlimited),
        priority: Number(body.priority || 100),
        is_active: body.isActive === undefined ? true : Boolean(body.isActive),
      };
      if (!payload.benefit_id || !payload.position_level) return json({ success: false, error: "กรุณาระบุสิทธิประโยชน์และ Level" }, 400);
    } else return json({ success: false, error: "Invalid resource" }, 400);

    const { data, error } = await supabaseAdmin.from(table).insert(payload).select().single();
    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true, data });
  } catch (error: any) {
    return json({ success: false, error: error?.message || "Failed to create benefit setting" }, 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const resource = String(body?.resource || "");
    const id = String(body?.id || "");
    if (!id) return json({ success: false, error: "id is required" }, 400);
    const tableByResource: Record<string, string> = { level: "position_levels", category: "benefit_categories", benefit: "benefits", rule: "benefit_policy_rules" };
    const table = tableByResource[resource];
    if (!table) return json({ success: false, error: "Invalid resource" }, 400);
    const allowedFields: Record<string, string[]> = {
      level: ["status"],
      category: ["category_code", "category_name", "description", "sort_order", "is_active"],
      benefit: ["category_id", "benefit_code", "benefit_name", "description", "benefit_type", "active_period", "sort_order", "is_active"],
      rule: ["position_level", "min_service_months", "max_service_months", "min_age", "max_age", "probation_required", "quota_amount", "quota_unit", "quota_frequency", "is_unlimited", "priority", "is_active"],
    };
    const payload = Object.fromEntries(allowedFields[resource].filter((field) => Object.prototype.hasOwnProperty.call(body, field)).map((field) => [field, body[field]]));
    if (Object.keys(payload).length === 0) return json({ success: false, error: "No fields to update" }, 400);
    const { data, error } = await supabaseAdmin.from(table).update(payload).eq("id", id).select().single();
    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true, data });
  } catch (error: any) {
    return json({ success: false, error: error?.message || "Failed to update benefit setting" }, 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const tableByResource: Record<string, string> = { category: "benefit_categories", benefit: "benefits", rule: "benefit_policy_rules" };
    const table = tableByResource[String(body?.resource || "")];
    const id = String(body?.id || "");
    if (!table || !id) return json({ success: false, error: "resource and id are required" }, 400);
    const { error } = await supabaseAdmin.from(table).delete().eq("id", id);
    if (error) return json({ success: false, error: error.message }, 500);
    return json({ success: true });
  } catch (error: any) {
    return json({ success: false, error: error?.message || "Failed to delete benefit setting" }, 500);
  }
}

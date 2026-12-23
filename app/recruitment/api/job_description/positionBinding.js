import { supabaseAdmin } from "@/lib/supabaseServer";
import { normalizePositionName } from "./positionBindingUtils";

function positionPayload(positionName) {
  return {
    position_code: `${positionName}001`,
    position_name: positionName,
    status: "active",
    is_manager: false,
    is_executive: false,
    allow_multiple_assignment: false,
    sort_order: 0,
  };
}

export async function resolvePosition({ positionsId, positionName }) {
  if (positionsId !== null && positionsId !== undefined && positionsId !== "") {
    const { data, error } = await supabaseAdmin
      .from("positions")
      .select("id")
      .eq("id", positionsId)
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data?.id) throw new Error("ไม่พบตำแหน่งที่เลือก");
    return data.id;
  }

  const normalizedName = normalizePositionName(positionName);
  if (!normalizedName) throw new Error("กรุณาระบุชื่อตำแหน่ง");

  const { data: existing, error: existingError } = await supabaseAdmin
    .from("positions")
    .select("id")
    .eq("position_name", normalizedName)
    .limit(1)
    .maybeSingle();

  if (existingError) throw new Error(existingError.message);
  if (existing?.id) return existing.id;

  const { data: created, error: createError } = await supabaseAdmin
    .from("positions")
    .insert(positionPayload(normalizedName))
    .select("id")
    .single();

  if (createError) {
    if (createError.code === "23505") {
      const { data: concurrent } = await supabaseAdmin
        .from("positions")
        .select("id")
        .eq("position_name", normalizedName)
        .limit(1)
        .maybeSingle();
      if (concurrent?.id) return concurrent.id;
    }
    throw new Error(createError.message || "ไม่สามารถสร้างตำแหน่งใหม่ได้");
  }

  return created.id;
}

export async function ensureUnitPosition({ unitId, positionId }) {
  if (!unitId || !positionId) return;

  const { data: existing, error: lookupError } = await supabaseAdmin
    .from("unit_positions")
    .select("unit_id, position_id")
    .eq("unit_id", unitId)
    .eq("position_id", positionId)
    .limit(1)
    .maybeSingle();

  if (lookupError) throw new Error(lookupError.message);
  if (existing) return;

  const { error: insertError } = await supabaseAdmin
    .from("unit_positions")
    .insert({ unit_id: unitId, position_id: positionId });

  if (insertError && insertError.code !== "23505") {
    throw new Error(insertError.message);
  }
}

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { getCurrentRoadmapAccess } from "@/lib/roadmap/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const access = await getCurrentRoadmapAccess();
  if (!access.ok) return access.response;
  if (!access.isSuperAdmin && !access.menus.includes("Employment Contract")) {
    return NextResponse.json({ success: false, error: "ไม่มีสิทธิ์ใช้งานเอกสารแนบ" }, { status: 403 });
  }
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select("id,employee_code,first_name_th,last_name_th")
    .eq("is_deleted", false)
    .order("first_name_th", { ascending: true });
  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, data: data || [] });
}


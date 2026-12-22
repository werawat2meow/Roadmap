import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { contractData } from "@/components/employment_contract_365/employmentContract365Data";
import { validate } from "@/components/employment_contract_365/employmentContract365Fields";
import { renderContract } from "@/components/employment_contract_365/employmentContract365Pdf";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 400) => Response.json({ error }, { headers, status });

async function handle(request: Request) {
  try {
    // Same permission as the employee salary editor.
    const guard = await requireScopedAccess("ems.employees", "edit", { scopeType: "employee", lineageScope: true });
    if (!guard.ok) return guard.response;
    const id = new URL(request.url).searchParams.get("employeeId");
    if (!id || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return fail("รหัสพนักงานไม่ถูกต้อง");
    const { data, error } = await supabaseAdmin.from("employees").select("*")
      .eq("id", id).eq("is_deleted", false).maybeSingle();
    if (error) throw error;
    if (!data) return fail("ไม่พบพนักงาน", 404);
    if (!("canAccessEmployee" in guard) || !guard.canAccessEmployee(data)) return fail("ไม่มีสิทธิ์เข้าถึงพนักงาน", 403);

    const { fields, logo } = await contractData(data);
    if (request.method === "GET") return Response.json({ fields }, { headers });
    if (Number(request.headers.get("content-length")) > 65536) return fail("ข้อมูลมีขนาดใหญ่เกินไป", 413);
    const edits = await request.json().catch(() => null);
    if (!edits || typeof edits !== "object" || Array.isArray(edits)) return fail("ข้อมูลไม่ถูกต้อง");
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
      if (Object.hasOwn(edits, key)) fields[key] = edits[key];
    }
    const invalid = validate(fields);
    if (invalid) return fail(invalid);
    const pdf = await renderContract(fields, logo);
    return new Response(new Uint8Array(pdf), { headers: {
      ...headers, "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="contract-365.pdf"',
    } });
  } catch (error) {
    console.error("Contract 365 export failed", error);
    return fail("ไม่สามารถโหลดข้อมูลหรือสร้างสัญญาจ้าง 365 วันได้", 500);
  }
}

export { handle as GET, handle as POST };

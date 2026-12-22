import { contract119Extras } from "@/components/employment_contract_attachments/contract119Extras";
import { prepareAttachments } from "../../prepareAttachments";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { employeeName } from "../../../shared";
import { getActiveContractSigners } from "@/app/recruitment/lib/contracts/contractData";
import { attachmentPeople } from "@/app/recruitment/lib/contracts/attachmentPeople";
import { parseAttachmentOptions } from "@/app/recruitment/lib/contracts/attachmentOptions";
import { pdfDownload, renderContractBundle } from "@/app/recruitment/lib/contracts/exportContract";
import { isEmployerSignatureType } from "@/app/recruitment/components/pdf/employment-contract/types";
import { getEmploymentAttachmentDefinition } from "@/components/employment_contract_attachments/registry";
import { isValidContractIdentifier, contractDataErrorResponse } from "@/app/recruitment/lib/contracts/contractApi";
import { employeeContract, employeeContractNumber } from "../../employeeContract";

export const runtime = "nodejs";

function fail(message: string, status = 422) {
  return Response.json({ message }, { status });
}

async function handle(request: Request, context: { params: Promise<{ employeeId: string; action: string }> }) {
  try {
    const { employeeId, action } = await context.params;
    if (!isValidContractIdentifier(employeeId)) return fail("รหัสพนักงานไม่ถูกต้อง", 400);
    const guard = await requireScopedAccess("ems.employees", "edit", { scopeType: "employee", lineageScope: true });
    if (!guard.ok || !("canAccessEmployee" in guard) || !("applyEmployeeScope" in guard)) return fail("ไม่มีสิทธิ์แก้ไขพนักงาน", 403);
    const { data: employee, error } = await supabaseAdmin.from("employees").select("*")
      .eq("id", employeeId).eq("is_deleted", false).maybeSingle();
    if (error) throw error;
    if (!employee || !guard.canAccessEmployee(employee)) return fail("ไม่พบพนักงานในขอบเขตที่เข้าถึงได้", 404);
    if (request.method === "GET") {
      if (action === "number") return Response.json({ number: await employeeContractNumber(employee, "read") },
        { headers: { "Cache-Control": "no-store" } });
      if (action === "signers") return Response.json({
        data: await getActiveContractSigners(), employeeId, employeeName: employeeName(employee) || employee.employee_code,
        employeeLevel: employee.position_level_id
          ? (await supabaseAdmin.from("position_levels").select("level_code").eq("id", employee.position_level_id).maybeSingle()).data?.level_code || ""
          : "",
      });
      if (action === "attachment-people") {
        const search = (new URL(request.url).searchParams.get("q") || "").slice(0, 120);
        const people = await attachmentPeople(guard, { search });
        return Response.json(people.map(({ id, label }) => ({ value: id, label })));
      }
      return fail("ไม่พบรายการ", 404);
    }
    const body = await request.json().catch(() => null);
    if (action === "number") return Response.json({ number: await employeeContractNumber(employee, "save", body) });
    if (action !== "export") return fail("ไม่พบรายการ", 404);
    if (!isEmployerSignatureType(body?.employerSignatureType)) return fail("กรุณาเลือกประเภทผู้ลงนาม");
    const keys = body.attachmentKeys;
    if (!Array.isArray(keys) || new Set(keys).size !== keys.length ||
        keys.some(key => typeof key !== "string" || (!getEmploymentAttachmentDefinition(key)?.available && !contract119Extras.some(extra => extra === key)))) {
      return fail("รายการเอกสารแนบไม่ถูกต้อง");
    }
    const parsed = parseAttachmentOptions(keys, body.attachmentOptions);
    if (!parsed.options) return fail(parsed.error);
    const signer = (await getActiveContractSigners()).find(row => row.id === body.signerId);
    if (!signer) return fail("กรุณาเลือกผู้ลงนามที่ใช้งานอยู่");
    if (!employee.company_id || !(employee.start_work_date || employee.hire_date)) {
      return fail("กรุณาบันทึกสังกัดและวันที่เริ่มงานก่อนส่งออก");
    }
    const { data, extras } = await employeeContract(employee, signer, parsed.options.businessRate);
    if (keys.includes("welfare_notice") && !/^P?(?:[2-9]|10)$/i.test(data.employee.level?.trim() || "")) {
      return fail("กรุณาระบุระดับพนักงาน P2–P10 ก่อนออกหนังสือแจ้งสวัสดิการ");
    }
    const prepared = await prepareAttachments(request, employeeId, keys, body.extraForms);
    const result = await renderContractBundle(guard, data, signer, body.employerSignatureType, keys,
      parsed.options, () => employeeContractNumber(employee, "issue", body.contractNumber), undefined, extras, prepared);
    if (result.error) return result.error;
    return pdfDownload(result.buffer, result.filename);
  } catch (error) {
    return contractDataErrorResponse(error, "PDF_GENERATION_FAILED", "ไม่สามารถดำเนินการสัญญาจ้าง 119 วันได้");
  }
}

export { handle as GET, handle as POST };

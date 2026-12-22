import { POST as authorityPdf } from "../render/route";
import { POST as assetPdf } from "../asset-return/route";
import { GET as permitPdf } from "../attachments/route";
import { POST as incomeCertificatePdf } from "../income-certificate/route";
import { contract119Extras } from "@/components/employment_contract_attachments/contract119Extras";
import type { EmploymentAttachmentKey, RenderedEmploymentAttachment } from "@/components/employment_contract_attachments/types";
import { ContractDataError } from "@/app/recruitment/lib/contracts/errors";

// Reuse the standalone handlers, including their employee scope and form validation.
// No outgoing HTTP request and no database writes occur in these document handlers.
export async function prepareAttachments(request: Request, employeeId: string,
  keys: EmploymentAttachmentKey[], forms: Record<string, unknown> = {}) {
  const results: RenderedEmploymentAttachment[] = [];
  for (const key of keys.filter(key => contract119Extras.includes(key))) {
    let response: Response;
    if (key === "work_permit_deposit_letter") {
      const url = new URL("/api/admin/employee-forms/attachments", request.url);
      url.searchParams.set("employeeId", employeeId);
      url.searchParams.set("form", "foreign_work_permit");
      response = await permitPdf(new Request(url, { headers: request.headers }));
    } else if (key === "income_certificate") {
      const form = forms?.[key];
      if (!form || typeof form !== "object" || Array.isArray(form)) {
        throw new ContractDataError("INCOMPLETE_DATA", "กรุณากรอกแบบฟอร์มหนังสือรับรองรายได้ให้ครบ");
      }
      const headers = new Headers(request.headers);
      headers.set("Content-Type", "application/json");
      headers.delete("Content-Length");
      response = await incomeCertificatePdf(new Request(request.url, {
        method: "POST", headers, body: JSON.stringify({ ...form, employeeId }),
      }));
    } else {
      const form = forms?.[key];
      if (!form || typeof form !== "object" || Array.isArray(form)) {
        throw new ContractDataError("INCOMPLETE_DATA", "กรุณากรอกแบบฟอร์มเอกสารแนบที่เลือกให้ครบ");
      }
      const body = key === "asset_uniform_receipt" ? { employeeId, form } :
        { ...form, employeeId, kind: key };
      const headers = new Headers(request.headers);
      headers.set("Content-Type", "application/json");
      headers.delete("Content-Length");
      const input = new Request(request.url, { method: "POST", headers, body: JSON.stringify(body) });
      response = await (key === "asset_uniform_receipt" ? assetPdf : authorityPdf)(input);
    }
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new ContractDataError("INCOMPLETE_DATA", typeof result.error === "string" ? result.error : "สร้างเอกสารแนบไม่สำเร็จ");
    }
    results.push({ key, filename: key + ".pdf", buffer: new Uint8Array(await response.arrayBuffer()) });
  }
  return results;
}

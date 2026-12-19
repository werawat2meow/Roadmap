import { parseAttachmentOptions } from "@/app/recruitment/lib/contracts/attachmentOptions";
import { withActivity } from "@/app/recruitment/lib/activity/server";
import { isEmployerSignatureType } from "@/app/recruitment/components/pdf/employment-contract/types";
import { isValidContractIdentifier, contractErrorResponse } from "@/app/recruitment/lib/contracts/contractApi";
import { exportContractPdf, pdfDownload } from "@/app/recruitment/lib/contracts/exportContract";
import { createContractArchive, type ContractExportResult } from "@/app/recruitment/lib/contracts/contractArchive";
import { getEmploymentAttachmentDefinition } from "@/components/employment_contract_attachments";
import type { EmploymentAttachmentKey } from "@/components/employment_contract_attachments";
import type { EmployerSignatureType } from "@/app/recruitment/components/pdf/employment-contract/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  let body;
  try { body = await request.json(); } catch { return contractErrorResponse("INVALID_REQUEST_BODY", "รูปแบบข้อมูลไม่ถูกต้อง", 400); }
  const ids = body?.applicationIds;
  const assignments = body?.assignments;
  const attachmentKeys = body?.attachmentKeys;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 20 || !ids.every(isValidContractIdentifier) ||
    new Set(ids.map((id: string) => id.toLowerCase())).size !== ids.length ||
    !Array.isArray(assignments) || assignments.length !== ids.length ||
    !Array.isArray(attachmentKeys) ||
    !attachmentKeys.every((key: unknown) => typeof key === "string" && getEmploymentAttachmentDefinition(key)?.available)) {
    return contractErrorResponse("INVALID_REQUEST_BODY", "เลือกรายการพนักงาน ผู้ลงนาม และเอกสารแนบให้ครบถ้วน", 400);
  }
  const details = parseAttachmentOptions(attachmentKeys, body.attachmentOptions);
  if (details.error) return contractErrorResponse("INVALID_REQUEST_BODY", details.error, 400);
  const assignmentById = new Map<string, { signerId: string; employerSignatureType: EmployerSignatureType }>();
  for (const assignment of assignments) {
    if (!assignment || !isValidContractIdentifier(assignment.applicationId) ||
      !isValidContractIdentifier(assignment.signerId) || !isEmployerSignatureType(assignment.employerSignatureType)) {
      return contractErrorResponse("INVALID_REQUEST_BODY", "ข้อมูลผู้ลงนามรายคนไม่ถูกต้อง", 400);
    }
    assignmentById.set(String(assignment.applicationId).toLowerCase(), {
      signerId: assignment.signerId,
      employerSignatureType: assignment.employerSignatureType,
    });
  }
  if (assignmentById.size !== ids.length || ids.some((id: string) => !assignmentById.has(id.toLowerCase()))) {
    return contractErrorResponse("INVALID_REQUEST_BODY", "ต้องระบุผู้ลงนามให้พนักงานทุกคน", 400);
  }
  const files: { filename: string; buffer: Uint8Array }[] = [];
  const results: ContractExportResult[] = [];
  let bytes = 0;
  for (const id of ids) {
    const assignment = assignmentById.get(id.toLowerCase())!;
    const item = await exportContractPdf(id, assignment.signerId, assignment.employerSignatureType, request.url, attachmentKeys as EmploymentAttachmentKey[], details.options);
    if (item.error) {
      const failure = await item.error.json();
      results.push({ application_id: id, success: false, code: failure.error, message: failure.message });
      continue;
    }
    if (bytes + item.buffer.length > 100 * 1024 * 1024) {
      results.push({ application_id: id, success: false, code: "SIZE_LIMIT", message: "ไฟล์รวมเกิน 100 MB กรุณาแบ่งส่งออกชุดเล็กลง" });
      continue;
    }
    bytes += item.buffer.length;
    files.push({ filename: item.filename, buffer: item.buffer });
    results.push({ application_id: id, success: true, filename: item.filename });
  }
  if (!files.length) return Response.json({ message: "ส่งออกไม่สำเร็จทุกรายการ", results }, { status: 422, headers: { "Cache-Control": "no-store" } });
  if (ids.length === 1) return pdfDownload(files[0].buffer, files[0].filename);
  const zip = await createContractArchive(files, results);
  return new Response(new Uint8Array(zip), { headers: {
    "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="employment-contracts.zip"',
    "Cache-Control": "no-store", "X-Contract-Succeeded": String(files.length), "X-Contract-Failed": String(ids.length - files.length),
  } });
}

export const POST = withActivity(handlePOST, { page_path: "/recruitment/approve_employees", action: "EXPORT", resource_type: "employment_contract" });

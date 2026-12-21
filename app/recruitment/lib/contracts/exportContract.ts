import type { EmployerSignatureType } from "@/app/recruitment/components/pdf/employment-contract/types";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { orientationAccess } from "../orientation/access";
import { orientationData } from "../orientation/readData.mjs";
import { buildEmploymentContractData, getContractSigners } from "./contractData";
import { ensureContractNumberForApplication } from "./contractNumber";
import { persistContractExportChoice } from "./contractExportChoice.mjs";
import { authorizeContractAccess, contractDataErrorResponse, contractErrorResponse } from "./contractApi";
import { filenamePart } from "./contractFilename";
import type { AttachmentOptions } from "./attachmentOptions";
import { attachmentPeople } from "./attachmentPeople";
import { samePersonName } from "@/components/employment_contract_attachments/personChoice";
import { numberToEnglishBahtText, numberToThaiBahtText } from "./formatContractData";
import { renderEmployment119TemplatePdf } from "./employment119TemplatePdf";
import { getWelfareEmployeeFields } from "@/components/employment_contract_attachments/welfare_notice/employeeFields";
import {
  getEmploymentAttachmentDefinition,
  mergeEmploymentContractPdfs,
  renderEmploymentAttachment,
  type EmploymentAttachmentInput,
  type EmploymentAttachmentKey,
} from "@/components/employment_contract_attachments";

async function orientationFields(applicationId: string, options: AttachmentOptions): Promise<Partial<EmploymentAttachmentInput>> {
  const guard = await orientationAccess("export");
  if (!guard.ok || !("applyEmployeeScope" in guard) || typeof guard.applyEmployeeScope !== "function") return {};
  const { rows } = await orientationData(supabaseAdmin, guard, { applicationId });
  const row = rows[0];
  if (!row?.session_id || ["absent", "rescheduled"].includes(row.attendance_status)) return {};
  if (row.orientation_date !== options.orientationDate || row.location_name?.trim() !== options.orientationLocation) return {};
  const fields: Partial<EmploymentAttachmentInput> = {};
  const { data, error } = await supabaseAdmin.from("recruit_orientation_facilitators")
    .select("employee_id").eq("session_id", row.session_id).limit(2);
  if (error) throw error;
  // A single printed HR line cannot identify which of several presenters signs.
  if (data?.length === 1 && data[0].employee_id) {
    const query = supabaseAdmin.from("employees").select("first_name_th,last_name_th,first_name_en,last_name_en")
      .eq("id", data[0].employee_id).eq("is_deleted", false);
    const result = await guard.applyEmployeeScope(query).maybeSingle();
    if (result.error) throw result.error;
    const hr = result.data;
    if (hr) fields.orientationPresenter = [hr.first_name_th, hr.last_name_th].filter(Boolean).join(" ")
      || [hr.first_name_en, hr.last_name_en].filter(Boolean).join(" ");
  }
  return fields;
}

export async function exportContractPdf(
  id: string,
  signerId: string,
  signatureType: EmployerSignatureType,
  requestUrl: string,
  attachmentKeys: readonly EmploymentAttachmentKey[] = [],
  options: AttachmentOptions = {},
) {
  try {
    const authorization = await authorizeContractAccess(id);
    if (!authorization.ok) return { error: authorization.response };
    const signers = await getContractSigners(id);
    const signer = signers.find(item => item.id === signerId);
    if (!signer) return { error: contractErrorResponse("INVALID_SIGNER", "ผู้ลงนามไม่มีสิทธิ์ลงนามในสัญญานี้", 403) };
    const data = await buildEmploymentContractData(id, signer, requestUrl);
    const personIds = [options.briefedById, options.witnessOneId, options.witnessTwoId]
      .filter((value): value is string => !!value);
    const names = new Map<string, string>();
    if (personIds.length) {
      const people = await attachmentPeople(authorization.guard, { ids: [...new Set(personIds)] });
      for (const person of people) names.set(person.id, person.name);
      if (personIds.some(personId => !names.has(personId) || personId === data.employee.id)) {
        return { error: contractErrorResponse("INVALID_REQUEST_BODY", "กรุณาเลือกผู้ชี้แจงและพยานที่เข้าถึงได้และไม่ใช่เจ้าของสัญญา", 422) };
      }
    }
    const briefedByName = options.briefedById ? names.get(options.briefedById) : options.briefedByName;
    const witnessOneName = options.witnessOneId ? names.get(options.witnessOneId) : options.witnessOneName;
    const witnessTwoName = options.witnessTwoId ? names.get(options.witnessTwoId) : options.witnessTwoName;
    const owner = [data.employee.firstNameTH, data.employee.lastNameTH].filter(Boolean).join(" ");
    if (samePersonName(witnessOneName, witnessTwoName) ||
        [options.briefedByName, options.witnessOneName, options.witnessTwoName].some(name =>
          samePersonName(name, owner) || samePersonName(name, [data.employee.prefixTH, owner].filter(Boolean).join(" ")))) {
      return { error: contractErrorResponse("INVALID_REQUEST_BODY", "พยานต้องไม่ซ้ำกัน และผู้ชี้แจงหรือพยานต้องไม่ใช่เจ้าของสัญญา", 422) };
    }
    const welfare = attachmentKeys.includes("welfare_notice")
      ? await getWelfareEmployeeFields(data.employee.id)
      : null;
    if (welfare && !welfare.ok) {
      return { error: contractErrorResponse("CONTRACT_DATA_INCOMPLETE", welfare.message, 409) };
    }
    // Validate all contract data before allocating a number. Every subsequent call,
    // including 17 -> 15 approval, reuses the stored number through the same RPC.
    const latestAuthorization = await authorizeContractAccess(id);
    if (!latestAuthorization.ok) return { error: latestAuthorization.response };
    data.contract.contractNo = await ensureContractNumberForApplication(id);
    const contractBuffer = await renderEmployment119TemplatePdf(data, signer, signatureType, attachmentKeys);
    const attachments = [];
    const attachmentInput: EmploymentAttachmentInput = {
      employeeId: data.employee.id,
      briefedByName,
      witnessOneName,
      witnessTwoName,
      orientationDate: options.orientationDate,
      orientationLocation: options.orientationLocation,
      businessRate: options.businessRate,
      businessRateWords: options.businessRate === undefined ? undefined : [
        numberToThaiBahtText(options.businessRate),
        numberToEnglishBahtText(options.businessRate),
      ].join("\n"),
      employeeCode: data.employee.employeeCode,
      employeeNameTh: `${data.employee.prefixTH || ""} ${data.employee.firstNameTH} ${data.employee.lastNameTH}`.trim(),
      employeeNameEn: `${data.employee.prefixEN || ""} ${data.employee.firstNameEN || ""} ${data.employee.lastNameEN || ""}`.trim(),
      nickname: data.employee.nicknameTH,
      nationality: data.employee.nationality,
      idOrPassport: data.employee.idOrPassport,
      employeePhone: data.employee.phone,
      employeeAddressTh: data.employee.addressTH,
      companyNameTh: data.company.nameTH,
      companyNameEn: data.company.nameEN,
      companyLogo: data.company.logo,
      companyHeader: data.company.header,
      companyAddressTh: data.company.addressTH,
      companyAddressEn: data.company.addressEN,
      companyTaxId: data.company.taxId,
      companyPhone: data.company.phone,
      position: data.employee.positionTH,
      level: data.employee.level,
      department: data.employee.departmentTH,
      divisionUnit: data.employee.divisionTH,
      startDate: data.contract.startDateTH,
      endDate: data.contract.endDateTH,
      contractNo: data.contract.contractNo,
      contractDate: data.contract.contractDateTH,
      salary: data.employee.salary,
      positionAllowance: data.employee.positionAllowance,
      totalSalary: data.employee.totalSalary,
      signerName: signer.nameTH,
      signerPosition: signer.positionTH,
    };
    for (const key of attachmentKeys) {
      const definition = getEmploymentAttachmentDefinition(key);
      if (!definition?.available) throw new Error(`เอกสารแนบ ${key} ยังไม่มี template`);
      let input = attachmentInput;
      if (key === "welfare_notice" && welfare?.ok) {
        input = { ...attachmentInput, ...welfare.fields };
      } else if (key === "orientation_acknowledgement") {
        input = { ...attachmentInput, ...await orientationFields(id, options) };
      }
      attachments.push(await renderEmploymentAttachment(key, input));
    }
    const buffer = attachments.length
      ? await mergeEmploymentContractPdfs(contractBuffer, attachments)
      : contractBuffer;
    await persistContractExportChoice(supabaseAdmin, id, signer.id, signatureType);
    const name = filenamePart(`${data.employee.firstNameTH} ${data.employee.lastNameTH}`) || "employee";
    const number = filenamePart(data.contract.contractNo) || "contract";
    // Full application ID disambiguates identical names/numbers across companies.
    const filename = `Contract_${number}.pdf`;
    return { buffer, filename };
  } catch (error) {
    return { error: contractDataErrorResponse(error, "PDF_GENERATION_FAILED", "ไม่สามารถสร้างไฟล์สัญญาจ้างได้") };
  }
}

export function pdfDownload(buffer: Uint8Array, filename: string) {
  return new Response(new Uint8Array(buffer), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="employment-contract.pdf"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    "Cache-Control": "no-store",
  } });
}

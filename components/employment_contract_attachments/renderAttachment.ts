import { renderOrientationAcknowledgement } from "./orientation_acknowledgement";
import { renderBusinessAgreementLetter } from "./business_agreement_letter";
import { getEmploymentAttachmentDefinition } from "./registry";
import { renderIncomeTaxAllowance } from "./income_tax_allowance";
import { renderSpecialCompensationLetter } from "./special_compensation_letter";
import type {
  EmploymentAttachmentInput,
  EmploymentAttachmentKey,
  RenderedEmploymentAttachment,
} from "./types";
import { renderWelfareNotice } from "./welfare_notice";
import { renderWorkPermitDepositLetter } from "./work_permit_deposit_letter";
import { renderDrivingAccident } from "./driving_accident";
import { renderTipConsent } from "./tip_consent";

export async function renderEmploymentAttachment(
  key: EmploymentAttachmentKey,
  input: EmploymentAttachmentInput,
): Promise<RenderedEmploymentAttachment> {
  const definition = getEmploymentAttachmentDefinition(key);
  if (!definition?.available) {
    throw new Error(`ยังไม่มี template สำหรับเอกสารแนบ: ${key}`);
  }

  switch (key) {
    case "orientation_acknowledgement":
      return renderOrientationAcknowledgement(input);
    case "welfare_notice":
      return renderWelfareNotice(input);
    case "business_agreement_letter":
      return renderBusinessAgreementLetter(input);
    case "internal_management_authority":
      throw new Error("กรุณาเลือกสิทธิ์และผู้อนุมัติผ่านหน้าแบบฟอร์มพนักงาน");
    case "work_permit_deposit_letter":
      return renderWorkPermitDepositLetter(input);
    case "special_compensation_letter":
      return renderSpecialCompensationLetter(input);
    case "income_tax_allowance":
      return renderIncomeTaxAllowance(input);
    case "income_certificate":
      throw new Error("Income Certificate ต้องสร้างผ่าน API ที่รับ employeeId และข้อมูล variable income");
    case "resignation_form":
      throw new Error("Resignation Form ต้องสร้างผ่าน API ที่รับ employeeId และข้อมูล HR");
    case "driving_accident":
      return renderDrivingAccident(input);
    case "restaurant_staff_trip":
      return renderTipConsent(input);
    default:
      throw new Error(`ยังไม่รองรับการสร้างเอกสารแนบ: ${key}`);
  }
}


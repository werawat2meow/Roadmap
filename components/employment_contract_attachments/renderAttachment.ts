import { renderOrientationAcknowledgement } from "./orientation_acknowledgement";
import { renderBusinessAgreementLetter } from "./business_agreement_letter";
import { getEmploymentAttachmentDefinition } from "./registry";
import { renderIncomeTaxAllowance } from "./income_tax_allowance";
import { renderInternalManagementAuthority } from "./internal_management_authority";
import { renderSpecialCompensationLetter } from "./special_compensation_letter";
import type {
  EmploymentAttachmentInput,
  EmploymentAttachmentKey,
  RenderedEmploymentAttachment,
} from "./types";
import { renderWelfareNotice } from "./welfare_notice";
import { renderWorkPermitDepositLetter } from "./work_permit_deposit_letter";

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
      return renderInternalManagementAuthority(input);
    case "work_permit_deposit_letter":
      return renderWorkPermitDepositLetter(input);
    case "special_compensation_letter":
      return renderSpecialCompensationLetter(input);
    case "income_tax_allowance":
      return renderIncomeTaxAllowance(input);
    default:
      throw new Error(`ยังไม่รองรับการสร้างเอกสารแนบ: ${key}`);
  }
}


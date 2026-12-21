import type { EmploymentAttachmentDefinition } from "./types";

export const EMPLOYMENT_ATTACHMENT_REGISTRY: readonly EmploymentAttachmentDefinition[] = [
  {
    key: "welfare_notice",
    labelTh: "หนังสือแจ้งสวัสดิการ",
    labelEn: "Welfare Notice",
    templateFile: "Emp_benefit_2-6_Template.pdf",
    available: true,
    renderer: "welfare_notice",
    limitation: "เลือกไฟล์ P2-P6 หรือ P7-P10 ตามระดับพนักงาน",
  },
  {
    key: "internal_management_authority",
    labelTh: "แบบฟอร์มแจ้งอำนาจในการบริหารงานภายใน",
    labelEn: "Notice of Internal Management Authority",
    templateFile: "Internal_Delegation_Of_Authority_Template.pdf",
    available: false,
    renderer: "internal_management_authority",
    limitation: "ออกผ่านหน้าแบบฟอร์มพนักงาน P7–P10",
  },
  {
    key: "business_agreement_letter",
    labelTh: "หนังสือข้อตกลงทางธุรกิจ",
    labelEn: "Business Agreement Letter",
    templateFile: "Business_Protection_Addendum_Template.pdf",
    templateLabel: "Business Protection Addendum",
    available: true,
    renderer: "business_agreement_letter",
    limitation: "ต้องยืนยันทางกฎหมายว่าใช้ template ข้อตกลงคุ้มครองธุรกิจแทนรายการนี้ได้",
  },
  {
    key: "work_permit_deposit_letter",
    labelTh: "หนังสือเงินประกันใบอนุญาตทำงาน",
    labelEn: "Work Permit Deposit Letter",
    templateFile: null,
    available: false,
    renderer: "work_permit_deposit_letter",
    limitation: "ยังไม่มี PDF template",
  },
  {
    key: "special_compensation_letter",
    labelTh: "หนังสือค่าตอบแทนพิเศษเมื่อทำงานครบ 1 ปี",
    labelEn: "Special Compensation Letter upon Completion of 1 Year of Service",
    templateFile: null,
    available: false,
    renderer: "special_compensation_letter",
    limitation: "ยังไม่มี PDF template",
  },
  {
    key: "income_tax_allowance",
    labelTh: "แบบฟอร์มรายละเอียดเงินได้และรายการลดหย่อน เพื่อคำนวณภาษีหัก ณ ที่จ่าย",
    labelEn: "Income and Tax Allowance Form for Withholding Tax Calculation",
    templateFile: null,
    available: false,
    renderer: "income_tax_allowance",
    limitation: "ยังไม่มี PDF template",
  },
  {
    key: "orientation_acknowledgement",
    additional: true,
    labelTh: "แบบฟอร์มรับทราบการปฐมนิเทศ",
    labelEn: "Orientation Acknowledgement",
    templateFile: "Check_List_Orientation_Template.pdf",
    available: true,
    renderer: "orientation_acknowledgement",
  },
  {
    key: "asset_uniform_receipt",
    additional: true,
    labelTh: "แบบฟอร์มรับทรัพย์สิน และยูนิฟอร์ม",
    labelEn: "Asset and Uniform Receipt",
    templateFile: null,
    available: false,
    renderer: "asset_uniform_receipt",
  },
  {
    key: "foreign_work_permit",
    additional: true,
    labelTh: "หนังสือแนบท้ายใบอนุญาตทำงานต่างชาติ",
    labelEn: "Foreign Worker Permit Addendum",
    templateFile: null,
    available: false,
    renderer: "foreign_work_permit",
  },
  {
    key: "driving_accident",
    additional: true,
    labelTh: "หนังสือแนบท้ายอุบัติเหตุในการขับรถ",
    labelEn: "Driving Accident Addendum",
    templateFile: "Driver_Conduct_Template.pdf",
    available: true,
    renderer: "driving_accident",
  },
  {
    key: "restaurant_staff_trip",
    additional: true,
    labelTh: "หนังสือแบบฟอร์ม ทริปพนักงาน ร้านอาหาร",
    labelEn: "Tip Management Consent",
    templateFile: "Tip_Consent_Template.pdf",
    available: true,
    renderer: "restaurant_staff_trip",
  },
  {
    key: "income_certificate",
    labelTh: "หนังสือรับรองรายได้",
    labelEn: "Income Certificate",
    templateFile: "Income_Certificate_Template.pdf",
    available: true,
    renderer: "income_certificate",
  },
  {
    key: "resignation_form",
    labelTh: "แบบฟอร์มใบลาออก",
    labelEn: "Resignation Form",
    templateFile: "Resignation_Form.pdf",
    available: true,
    renderer: "resignation_form",
  },
];

export function getEmploymentAttachmentDefinition(key: string) {
  return EMPLOYMENT_ATTACHMENT_REGISTRY.find((item) => item.key === key) ?? null;
}

export function getAvailableEmploymentAttachments() {
  return EMPLOYMENT_ATTACHMENT_REGISTRY.filter((item) => item.available);
}


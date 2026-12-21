export const EMPLOYMENT_ATTACHMENT_KEYS = [
  "welfare_notice",
  "internal_management_authority",
  "business_agreement_letter",
  "work_permit_deposit_letter",
  "special_compensation_letter",
  "income_tax_allowance",
  "orientation_acknowledgement",
  "asset_uniform_receipt",
  "foreign_work_permit",
  "driving_accident",
  "restaurant_staff_trip",
  "income_certificate",
  "resignation_form",
] as const;

export type EmploymentAttachmentKey =
  (typeof EMPLOYMENT_ATTACHMENT_KEYS)[number];

export type EmploymentAttachmentInput = {
  employeeId?: string | null;
  employeeCode?: string | null;
  orientationDate?: string | null;
  orientationLocation?: string | null;
  orientationPresenter?: string | null;
  businessRate?: number;
  businessRateWords?: string;
  employeeNameTh?: string | null;
  employeeNameEn?: string | null;
  nickname?: string | null;
  nationality?: string | null;
  idOrPassport?: string | null;
  employeePhone?: string | null;
  nicknameEn?: string | null;
  employeeAddressEn?: string | null;
  employeeAddressTh?: string | null;
  companyNameTh?: string | null;
  companyNameEn?: string | null;
  companyLogo?: string | null;
  companyHeader?: import("./companyHeader").CompanyHeader;
  companyAddressTh?: string | null;
  companyAddressEn?: string | null;
  companyTaxId?: string | null;
  companyPhone?: string | null;
  position?: string | null;
  level?: string | null;
  department?: string | null;
  divisionUnit?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  contractNo?: string | null;
  contractDate?: string | null;
  salary?: number | string | null;
  positionAllowance?: number | string | null;
  livingAllowance?: number | string | null;
  specialAllowance?: number | string | null;
  fuelAllowance?: number | string | null;
  totalSalary?: number | string | null;
  signerName?: string | null;
  signerPosition?: string | null;
  issueDate?: string | null;
  briefedByName?: string | null;
  briefedByPosition?: string | null;
  witnessOneName?: string | null;
  witnessTwoName?: string | null;
};

export type EmploymentAttachmentDefinition = {
  additional?: boolean;
  key: EmploymentAttachmentKey;
  labelTh: string;
  labelEn: string;
  templateFile: string | null;
  templateLabel?: string;
  available: boolean;
  renderer: EmploymentAttachmentKey;
  limitation?: string;
};

export type RenderedEmploymentAttachment = {
  key: EmploymentAttachmentKey;
  filename: string;
  buffer: Uint8Array;
};


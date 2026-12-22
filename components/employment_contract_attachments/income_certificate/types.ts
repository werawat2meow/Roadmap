export type IncomeVariableRow = {
  month: string;
  type: string;
  amount: string | number;
};

export type IncomeCertificateBenefit = {
  label: string;
  value: string;
};

export type IncomeCertificateFormData = {
  employeeId: string;
  issueDate: string;
  employmentStatus?: string;
  otherIncome?: string | number;
  additionalBenefits?: IncomeCertificateBenefit[];
  hrSignerName?: string;
  hrSignerDate?: string;
  variableIncome: IncomeVariableRow[];
  manualCompensation?: Partial<Pick<IncomeCertificateEmployeeData,
    "salary" | "positionAllowance" | "livingAllowance" | "specialAllowance" | "phoneAllowance" | "ocAllowance" | "fuelAllowance">>;
};

export type IncomeCertificateEmployeeData = {
  company?: import("../companyHeader").CompanyHeader | null;
  employeeCode: string;
  employeeNameTh: string;
  idOrPassport: string;
  position: string;
  level: string;
  department: string;
  employmentStatus: string;
  startDate: string;
  salary: number;
  positionAllowance: number;
  livingAllowance: number;
  specialAllowance: number;
  phoneAllowance: number;
  ocAllowance: number;
  fuelAllowance: number;
};

// PDF benefits are ordered down the left column, then down the right.
export const benefitFields: Partial<Record<number, "phoneAllowance" | "ocAllowance">> = {
  0: "phoneAllowance",
  5: "ocAllowance",
};


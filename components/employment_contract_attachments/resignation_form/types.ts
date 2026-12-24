export const resignationAllowances = [
  ["positionAllowance", "ค่าตำแหน่ง"],
  ["livingAllowance", "ค่าครองชีพ"],
  ["specialAllowance", "Fixed Allowance"],
  ["fuelAllowance", "ค่าน้ำมัน"],
] as const;

export type ResignationReasonKey =
  | "newJob"
  | "betterSalary"
  | "careerAdvancement"
  | "careerChange"
  | "jobRoleDissatisfaction"
  | "workEnvironment"
  | "relationshipIssues"
  | "personalFamily"
  | "furtherEducation"
  | "health"
  | "relocation"
  | "ownBusiness"
  | "other";

export type ResignationLeaveRow = { type: string; days: string | number };

export type ResignationChecklistRow = {
  checked: boolean;
  date: string;
  remark: string;
};

export type ResignationFormData = {
  employeeId: string;
  formDate: string;
  resignationEffectiveDate: string;
  lastWorkingDate: string;
  directManagerId: string;
  directManagerName?: string;
  resignationCompliance: "compliant" | "not_compliant" | "";
  resignationReasons: ResignationReasonKey[];
  otherReason: string;
  additionalComments: string;
  priorLeave: ResignationLeaveRow[];
  finalPay: {
    workingDays: string | number;
    remainingPublicHolidayDays: string | number;
    remainingPublicHolidayAmount: string | number;
    remainingAnnualLeaveDays: string | number;
    remainingAnnualLeaveAmount: string | number;
    remainingOvertimeDays: string | number;
    remainingOvertimeAmount: string | number;
    otherRemainingDays: string | number;
    otherRemainingAmount: string | number;
    otherIncomeDescription: string;
    otherIncomeAmount: string | number;
    uniformQuantity: string | number;
    uniformDeduction: string | number;
    dormitoryFee: string | number;
    socialSecurityContribution: string | number;
    outstandingLoan: string | number;
    otherPendingDescription: string;
    otherPendingAmount: string | number;
  };
  checklist: Record<string, ResignationChecklistRow>;
};

export type ResignationEmployeeData = {
  employeeCode: string;
  employeeNameTh: string;
  nickname: string;
  position: string;
  level: string;
  companyName: string;
  department: string;
  divisionUnit: string;
  startDate: string;
  salary: number;
  positionAllowance: number;
  livingAllowance: number;
  specialAllowance: number;
  fuelAllowance: number;
};


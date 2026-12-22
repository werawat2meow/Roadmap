import { supabaseAdmin } from "@/lib/supabaseServer";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { getCurrentEmployeeCompensation, compensationAmount } from "@/components/employment_contract_attachments/employeeData";
import type { EmploymentAttachmentInput } from "@/components/employment_contract_attachments/types";

export async function authorizeEmployeeForms() {
  const guard = await requireScopedAccess("ems.employees", "view", { scopeType: "employee", lineageScope: true });
  if (!guard.ok || !("applyEmployeeScope" in guard) || !("canAccessEmployee" in guard)) return null;
  return guard;
}

export type AdminGuard = NonNullable<Awaited<ReturnType<typeof authorizeEmployeeForms>>>;

export async function getScopedEmployee(employeeId: string, guard: AdminGuard) {
  const query = supabaseAdmin.from("employees").select("id,employee_code,contract_number,first_name_th,middle_name_th,last_name_th,first_name_en,last_name_en,nickname_th,nick_name,citizen_id,passport_no,current_address_no,current_moo,current_soi,current_street,current_subdistrict,current_district,current_province,current_postcode,start_work_date,hire_date,status,employee_photo_path,employee_photo_url,employee_statuses(status_code,status_name),positions(position_name),position_levels(level_code),departments(department_name),divisions(division_name),units(unit_name),companies(company_code,company_name_en,company_name_th,address,subdistrict,district,province,postcode,tax_id,phone,email,logo_path,logo_url)").eq("id", employeeId).eq("is_deleted", false);
  const { data, error } = await guard.applyEmployeeScope(query).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (!guard.canAccessEmployee(data)) return null;
  return data as any;
}

export function employeeName(employee: any) {
  return [employee.first_name_th, employee.middle_name_th, employee.last_name_th].filter(Boolean).join(" ") || [employee.first_name_en, employee.last_name_en].filter(Boolean).join(" ");
}

export function employeeDivision(employee: any) {
  return [employee.divisions?.division_name, employee.units?.unit_name].filter(Boolean).join(" / ");
}

export function buildAttachmentInput(employee: any, company: any, extras: Partial<EmploymentAttachmentInput> = {}): EmploymentAttachmentInput {
  return {
    employeeId: employee.id,
    employeeCode: employee.employee_code,
    employeeNameTh: employeeName(employee),
    employeeNameEn: [employee.first_name_en, employee.last_name_en].filter(Boolean).join(" "),
    nickname: employee.nickname_th || employee.nick_name,
    nationality: employee.nationality,
    idOrPassport: employee.citizen_id || employee.passport_no,
    employeeAddressTh: [employee.current_address_no, employee.current_moo, employee.current_soi, employee.current_street, employee.current_subdistrict, employee.current_district, employee.current_province, employee.current_postcode].filter(Boolean).join(" "),
    position: employee.positions?.position_name || "",
    level: employee.position_levels?.level_code || "",
    department: employee.departments?.department_name || "",
    divisionUnit: employeeDivision(employee),
    companyNameTh: company?.company_name_th || "",
    companyNameEn: company?.company_name_en || "",
    companyLogo: company?.logo_path || company?.logo_url || null,
    companyAddressTh: [company?.address, company?.subdistrict, company?.district, company?.province, company?.postcode].filter(Boolean).join(" "),
    companyAddressEn: company?.address || "",
    companyTaxId: company?.tax_id || "",
    companyPhone: company?.phone || "",
    startDate: employee.start_work_date || employee.hire_date || "",
    contractNo: employee.contract_number?.trim() || undefined,
    contractDate: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }),
    ...extras,
  };
}

export async function getEmployeeWithCompensation(employeeId: string, guard: AdminGuard) {
  const employee = await getScopedEmployee(employeeId, guard);
  if (!employee) return null;
  const compensation = await getCurrentEmployeeCompensation(employeeId);
  return { employee, compensation, company: employee.companies };
}

export function businessRateFromCompensation(compensation: any): number | undefined {
  if (!compensation) return undefined;
  const row = compensation.employee_compensation_components?.find((item: any) => item.salary_components?.component_code === "SPECIAL_AGREEMENT");
  const value = Number(row?.amount);
  return Number.isFinite(value) ? value : undefined;
}

export function compensationInput(compensation: any) {
  return {
    salary: Number(compensation?.base_salary || 0),
    positionAllowance: compensationAmount(compensation, "POSITION_ALLOWANCE"),
    livingAllowance: compensationAmount(compensation, "LIVING_ALLOWANCE"),
    specialAllowance: compensationAmount(compensation, "SPECIAL_AGREEMENT"),
    fuelAllowance: compensationAmount(compensation, "FUEL_ALLOWANCE"),
  };
}

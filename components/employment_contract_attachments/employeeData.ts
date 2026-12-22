import type { CompanyHeader } from "./companyHeader";
import { supabaseAdmin } from "@/lib/supabaseServer";

export type EmployeeDocumentData = {
  id: string;
  employee_code: string | null;
  first_name_th: string | null;
  last_name_th: string | null;
  nickname_th: string | null;
  nick_name: string | null;
  citizen_id: string | null;
  passport_no: string | null;
  start_work_date: string | null;
  hire_date: string | null;
  status: string | null;
  supervisor_employee_id: string | null;
  company?: CompanyHeader | null;
  branch?: { branch_code?: string | null } | null;
  department?: { department_name?: string | null } | null;
  division?: { division_name?: string | null } | null;
  unit?: { unit_name?: string | null } | null;
  position?: { position_name?: string | null } | null;
  level?: { level_code?: string | null } | null;
};

export type CompensationData = {
  base_salary: number | string | null;
  effective_from?: string | null;
  employee_compensation_components?: Array<{
    amount: number | string | null;
    salary_components?: { component_code?: string | null } | null;
  }>;
};

export async function getEmployeeDocumentData(employeeId: string) {
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select(
      `id,employee_code,first_name_th,last_name_th,nickname_th,nick_name,citizen_id,passport_no,start_work_date,hire_date,status,supervisor_employee_id,
       company:companies(company_code,company_name_en,company_name_th,address,subdistrict,district,province,postcode,tax_id,phone,email,logo_path),
       branch:branches(branch_code),department:departments(department_name),division:divisions(division_name),unit:units(unit_name),position:positions(position_name),level:position_levels(level_code)`,
    )
    .eq("id", employeeId)
    .maybeSingle()
    .overrideTypes<EmployeeDocumentData, { merge: false }>();
  if (error) throw error;
  return data ?? null;
}

export async function getCurrentEmployeeCompensation(employeeId: string) {
  const { data, error } = await supabaseAdmin
    .from("employee_compensations")
    .select(
      `base_salary, effective_from,
       employee_compensation_components(
         amount,
         salary_components(component_code)
       )`,
    )
    .eq("employee_id", employeeId)
    .eq("status", "active")
    .is("effective_to", null)
    .order("effective_from", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as CompensationData | null) ?? null;
}

export function compensationAmount(
  compensation: CompensationData | null,
  code: string,
): number {
  const row = compensation?.employee_compensation_components?.find(
    (item) => item.salary_components?.component_code === code,
  );
  return Number(row?.amount ?? 0);
}

export function mapDocumentCompensation(compensation: CompensationData) {
  return {
    salary: Number(compensation.base_salary ?? 0),
    fuelAllowance: compensationAmount(compensation, "FUEL_ALLOWANCE"),
    livingAllowance: compensationAmount(compensation, "LIVING_ALLOWANCE"),
    positionAllowance: compensationAmount(compensation, "POSITION_ALLOWANCE"),
    specialAllowance: compensationAmount(compensation, "SPECIAL_AGREEMENT"),
  };
}

export async function searchDirectManagers(query: string) {
  const safeQuery = query.trim();
  let request = supabaseAdmin
    .from("employees")
    .select("id,employee_code,first_name_th,last_name_th")
    .eq("is_deleted", false)
    .order("first_name_th", { ascending: true })
    .limit(40);
  if (safeQuery) {
    request = request.or(
      `employee_code.ilike.%${safeQuery}%,first_name_th.ilike.%${safeQuery}%,last_name_th.ilike.%${safeQuery}%`,
    );
  }
  const { data, error } = await request;
  if (error) throw error;
  return (data || []).map((row) => ({
    id: row.id,
    employeeCode: row.employee_code || "",
    name: `${row.first_name_th || ""} ${row.last_name_th || ""}`.trim(),
  }));
}


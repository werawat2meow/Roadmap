import { supabaseAdmin } from "@/lib/supabaseServer";
import type { Fields } from "./employmentContract365Fields";

async function related(table: string, id: string, columns: string) {
  if (!id) return {};
  const { data, error } = await supabaseAdmin.from(table).select(columns).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data ?? {}) as Record<string, string>;
}

const join = (values: string[], separator = " ") => values.filter(Boolean).join(separator);

export async function contractData(e: Record<string, string>, mode?: "119") {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  // The 119-day form edits the open compensation record, including future starters.
  const payQuery = supabaseAdmin.from("employee_compensations")
    .select("base_salary,employee_compensation_components(status,amount,salary_components(component_code))")
    .eq("employee_id", e.id).eq("status", "active");
  if (mode === "119") payQuery.is("effective_to", null);
  else payQuery.lte("effective_from", today).or("effective_to.is.null,effective_to.gte." + today);
  const [company, position, level, department, division, unit, nationality, pay] = await Promise.all([
    related("companies", e.company_id, "company_name_th,company_name_en,address,tax_id,phone,logo_path,logo_url" +
      (mode ? ",company_code,subdistrict,district,province,postcode,email" : "")),
    related("positions", e.position_id, "position_name"),
    related("position_levels", e.position_level_id, "level_code,level_name"),
    related("departments", e.department_id, "department_name"),
    related("divisions", e.division_id, "division_name"),
    related("units", e.unit_id, "unit_name"),
    related("nationalities", e.nationality_id, "nationality_name_th,nationality_name_en"),
    payQuery
      .order("effective_from", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (pay.error) throw pay.error;
  const components = new Map<string, string>();
  for (const item of pay.data?.employee_compensation_components ?? []) {
    const component = Array.isArray(item.salary_components) ? item.salary_components[0] : item.salary_components;
    if (item.status === "active" && component) components.set(component.component_code, String(item.amount ?? ""));
  }

  const fields: Fields = {
    contractNo: e.contract_number || "", contractDate: today,
    start: (e.start_work_date || e.hire_date || "").slice(0, 10), probation: "", signer: "", signerPosition: "",
    companyTh: company.company_name_th || "", companyEn: company.company_name_en || "",
    companyAddress: company.address || "", taxId: company.tax_id || "", companyPhone: company.phone || "",
    nameTh: join([e.first_name_th, e.middle_name_th, e.last_name_th]),
    nameEn: join([e.first_name_en, e.middle_name_en, e.last_name_en]),
    nickname: join([e.nickname_th, e.nickname_en], " / "),
    nationality: nationality.nationality_name_th || nationality.nationality_name_en || "",
    identity: e.citizen_id || e.passport_no || "", phone: e.mobile_phone || e.home_phone || e.phone || "",
    address: join([e.current_address_no, e.current_moo && "หมู่ " + e.current_moo,
      e.current_soi && "ซอย " + e.current_soi, e.current_street && "ถนน " + e.current_street,
      e.current_subdistrict, e.current_district, e.current_province, e.current_postcode]),
    position: position.position_name || "", level: level.level_code || level.level_name || "",
    department: department.department_name || "", division: join([division.division_name, unit.unit_name], " / "),
    salary: String(pay.data?.base_salary ?? ""), allowance: components.get("POSITION_ALLOWANCE") || "",
    living: components.get("LIVING_ALLOWANCE") || "", fuel: components.get("FUEL_ALLOWANCE") || "",
    protection: components.get("SPECIAL_AGREEMENT") || "", other: components.get("OTHER_ALLOWANCE") || "",
  };
  return { fields, company, logo: company.logo_path || company.logo_url };
}

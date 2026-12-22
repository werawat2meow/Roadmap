import { supabaseAdmin } from "@/lib/supabaseServer";
import { contractData } from "@/components/employment_contract_365/employmentContract365Data";
import type { CompanyHeader } from "@/components/employment_contract_attachments/companyHeader";
import type { ContractSigner, EmploymentContractData } from "@/app/recruitment/lib/contracts/types";
import { ContractDataError } from "@/app/recruitment/lib/contracts/errors";

type Employee = Record<string, string>;
const join = (...items: string[]) => items.filter(Boolean).join(" ");
const amount = (value: string) => value === "" ? undefined : Number(value);

export async function employeeContract(e: Employee, signer: ContractSigner, rate?: number) {
  const { fields: f, company, logo } = await contractData(e, "119");
  const title = e.title_id ? await supabaseAdmin.from("titles").select("title_name_th,title_name_en")
    .eq("id", e.title_id).maybeSingle() : null;
  if (title?.error) throw title.error;
  const end = new Date(f.start + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 118);
  const endDate = end.toISOString().slice(0, 10);
  const extras = {
    livingAllowance: amount(f.living), fuelAllowance: amount(f.fuel),
    businessRate: rate ?? amount(f.protection), otherAllowance: amount(f.other),
  };
  const amounts = [amount(f.salary), amount(f.allowance), ...Object.values(extras)]
    .filter((n): n is number => n !== undefined);
  const data: EmploymentContractData = {
    employer: signer,
    contract: {
      id: e.id, contractNo: f.contractNo, contractDateTH: f.contractDate, contractDateEN: f.contractDate,
      startDateTH: f.start, startDateEN: f.start, endDateTH: endDate, endDateEN: endDate,
      durationDays: 119, probationDays: 119,
    },
    company: {
      id: e.company_id, branchId: e.branch_id, logo, header: company as CompanyHeader,
      nameTH: f.companyTh, nameEN: f.companyEn, phone: f.companyPhone, taxId: f.taxId,
      addressTH: join(f.companyAddress, company.subdistrict, company.district, company.province, company.postcode),
      addressEN: null,
    },
    employee: {
      id: e.id, employeeCode: e.employee_code,
      prefixTH: title?.data?.title_name_th, prefixEN: title?.data?.title_name_en,
      firstNameTH: join(e.first_name_th, e.middle_name_th), lastNameTH: e.last_name_th || "",
      firstNameEN: join(e.first_name_en, e.middle_name_en), lastNameEN: e.last_name_en,
      nicknameTH: e.nickname_th || e.nick_name, nicknameEN: e.nickname_en,
      addressTH: f.address, addressEN: null, nationality: f.nationality, idOrPassport: f.identity, phone: f.phone,
      positionTH: f.position, positionEN: null, departmentTH: f.department, departmentEN: null,
      divisionTH: f.division, divisionEN: null, level: f.level,
      salary: amount(f.salary) ?? null, positionAllowance: amount(f.allowance) ?? null,
      totalSalary: amounts.length ? amounts.reduce((sum, n) => sum + Math.round(n * 100), 0) / 100 : null,
    },
  };
  return { data, extras };
}

type ContractNumberInput = { expected: string; number: string; newDocument: boolean };

export async function employeeContractNumber(
  e: Employee, action: "read" | "save" | "issue", input?: ContractNumberInput,
): Promise<string> {
  const invalid = (message: string) => new ContractDataError("INCOMPLETE_DATA", message);
  if (action !== "read" && (!input || typeof input.number !== "string" ||
      typeof input.expected !== "string" || typeof input.newDocument !== "boolean" ||
      /[\r\n\0]/.test(input.number))) {
    throw invalid("กรุณาตรวจสอบเลขสัญญาอีกครั้ง");
  }
  const { data, error } = await supabaseAdmin.rpc("employee_119_number", {
    p_employee_id: e.id, p_company_id: e.company_id || null, p_action: action,
    p_expected: input?.expected || null, p_number: input?.number.trim() || null,
    p_new: input?.newDocument ?? false,
  });
  if (error) {
    if (error.code === "23505" || error.message.includes("DUPLICATE_119")) {
      throw invalid("เลขสัญญานี้ถูกใช้แล้วในบริษัท กรุณาระบุเลขอื่น");
    }
    if (error.message.includes("STALE_119")) throw invalid("เลขสัญญาหรือสังกัดเปลี่ยนแปลง กรุณาโหลดหน้าใหม่ก่อนทำรายการ");
    if (error.message.includes("NO_COMPANY_119")) throw invalid("กรุณาตรวจสอบสังกัดและรหัสบริษัท");
    if (error.message.includes("LIMIT_119")) throw invalid("เลขสัญญาของเดือนนี้เกิน 999 กรุณาติดต่อผู้ดูแล");
    if (error.code === "PGRST202" || error.code === "42883") throw invalid("กรุณาติดตั้ง employee-number.sql ใน Data Center ก่อนใช้งาน");
    throw invalid("ตรวจสอบหรือบันทึกเลขสัญญาไม่ได้ กรุณาตรวจสอบฐานข้อมูล");
  }
  const number = data?.trim() ?? "";
  if (!number && action === "issue") throw invalid("ไม่สามารถออกเลขสัญญาได้");
  return number;
}

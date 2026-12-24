import { notFound } from "next/navigation";
import { authorizeEmployeeForms, employeeName, getScopedEmployee } from "@/app/api/admin/employee-forms/shared";
import { canDelegate } from "@/components/employment_contract_attachments/internal_management_authority/model";
import DocumentEditor from "./DocumentEditor";

const titles = {
  resignation: "แบบฟอร์มแจ้งลาออก",
  income_certificate: "แบบฟอร์มรับรองเงินเดือน",
  business_agreement_letter: "หนังสือข้อตกลงทางธุรกิจ",
  internal_management_authority: "แบบฟอร์มแจ้งอำนาจการบริหารงาน",
};

export default async function DocumentPage({ searchParams }) {
  const { kind, employeeId } = await searchParams;
  if (typeof kind !== "string" || !Object.hasOwn(titles, kind) ||
      typeof employeeId !== "string" || !employeeId.trim()) notFound();

  let employeeLabel;
  if (kind === "internal_management_authority") {
    const guard = await authorizeEmployeeForms();
    if (!guard) notFound();
    const employee = await getScopedEmployee(employeeId, guard);
    if (!employee) notFound();
    if (!canDelegate(employee.position_levels?.level_code)) {
      return <p role="alert" className="p-4 text-red-700">ออกเอกสารได้เฉพาะพนักงาน P7–P10</p>;
    }
    employeeLabel = [employeeName(employee), employee.employee_code].filter(Boolean).join(" · ");
  }

  return <DocumentEditor key={kind + employeeId} kind={kind} title={titles[kind]}
    employeeId={employeeId} employeeLabel={employeeLabel} />;
}

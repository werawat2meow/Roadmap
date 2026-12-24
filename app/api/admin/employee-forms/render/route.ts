import { NextResponse } from "next/server";
import { getActiveContractSigners } from "@/app/recruitment/lib/contracts/contractData";
import { renderResignationForm } from "@/components/employment_contract_attachments/resignation_form";
import { resignationAllowances } from "@/components/employment_contract_attachments/resignation_form/types";
import { compensationInput, employeeDivision } from "../shared";
import { personChoice, samePersonName } from "@/components/employment_contract_attachments/personChoice";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { renderInternalManagementAuthority } from "@/components/employment_contract_attachments/internal_management_authority";
import { renderOrientationAcknowledgement } from "@/components/employment_contract_attachments/orientation_acknowledgement";
import { renderBusinessAgreementLetter } from "@/components/employment_contract_attachments/business_agreement_letter";
import { renderDrivingAccident } from "@/components/employment_contract_attachments/driving_accident";
import { renderTipConsent } from "@/components/employment_contract_attachments/tip_consent";
import { canDelegate, validForm, type AuthorityForm } from "@/components/employment_contract_attachments/internal_management_authority/model";
import { numberToEnglishBahtText, numberToThaiBahtText } from "@/app/recruitment/lib/contracts/formatContractData";
import { authorizeEmployeeForms, type AdminGuard, buildAttachmentInput, employeeName, getEmployeeWithCompensation, getScopedEmployee, businessRateFromCompensation } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function searchEmployees(guard: AdminGuard, queryText: string) {
  let query = supabaseAdmin.from("employees").select("id,employee_code,first_name_th,middle_name_th,last_name_th").eq("is_deleted", false).order("first_name_th").limit(40);
  if (queryText.trim()) {
    const q = queryText.trim().replace(/[,%]/g, " ");
    query = query.or(`employee_code.ilike.%${q}%,first_name_th.ilike.%${q}%,middle_name_th.ilike.%${q}%,last_name_th.ilike.%${q}%`);
  }
  const scoped = guard.applyEmployeeScope(query);
  const { data, error } = await scoped;
  if (error) throw error;
  return (data || []).map((item: any) => ({ id: item.id, label: [item.employee_code, [item.first_name_th, item.middle_name_th, item.last_name_th].filter(Boolean).join(" ")].filter(Boolean).join(" · ") }));
}

async function getPerson(id: string, guard: AdminGuard) {
  const person = await getScopedEmployee(id, guard);
  if (!person) return null;
  return { id, name: employeeName(person), position: person.positions?.position_name || "", department: person.departments?.department_name || "", level: person.position_levels?.level_code || "", photoPath: person.employee_photo_path || null };
}

async function businessSigners() {
  return (await getActiveContractSigners()).map(row => ({
    id: row.id,
    name: row.nameTH?.trim() || row.nameEN?.trim() || "",
    position: row.positionTH?.trim() || row.positionEN?.trim() || "",
  })).filter(row => row.name);
}

export async function GET(request: Request) {
  const guard = await authorizeEmployeeForms();
  if (!guard) return NextResponse.json({ error: "ไม่มีสิทธิ์ใช้งานเอกสาร" }, { status: 403 });
  try {
    const params = new URL(request.url).searchParams;
    if (params.get("kind") === "resignation" && params.get("employeeId")) {
      const record = await getEmployeeWithCompensation(params.get("employeeId")!, guard);
      if (!record) return NextResponse.json({ error: "ไม่พบพนักงาน" }, { status: 404 });
      return NextResponse.json({ employee: {
        employeeNameTh: employeeName(record.employee),
        companyName: record.company?.company_name_th || record.company?.company_name_en || "",
        ...(record.compensation ? compensationInput(record.compensation) : { salary: null }),
      } }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (params.get("kind") === "business_agreement_letter" && params.get("employeeId")) {
      const record = await getEmployeeWithCompensation(params.get("employeeId")!, guard);
      if (!record) return NextResponse.json({ error: "ไม่พบพนักงาน" }, { status: 404 });
      return NextResponse.json({
        employeeNameTh: employeeName(record.employee),
        contractNo: record.employee.contract_number || "",
        businessRate: businessRateFromCompensation(record.compensation),
        signers: await businessSigners(),
        employeeAddressTh: buildAttachmentInput(record.employee, record.company).employeeAddressTh,
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json(await searchEmployees(guard, params.get("q") || ""), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "ค้นหารายชื่อพนักงานไม่สำเร็จ" }, { status: 500 });
  }
}

function numericRate(raw: unknown) {
  const value = typeof raw === "string" ? raw.replace(/,/g, "").trim() : raw;
  if (value === "" || value === null || value === undefined) return undefined;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 && Math.round(amount * 100) === amount * 100 ? amount : null;
}

export async function POST(request: Request) {
  try {
    const guard = await authorizeEmployeeForms();
    if (!guard) return NextResponse.json({ error: "ไม่มีสิทธิ์ใช้งานเอกสาร" }, { status: 403 });
    const body = await request.json();
    const kind = String(body.kind || "");
    const employeeId = String(body.employeeId || "");
    if (!employeeId) return NextResponse.json({ error: "กรุณาเลือกพนักงาน" }, { status: 400 });
    const record = await getEmployeeWithCompensation(employeeId, guard);
    if (!record) return NextResponse.json({ error: "ไม่พบพนักงานหรือไม่มีสิทธิ์เข้าถึง" }, { status: 404 });

    async function resolvePerson(id: unknown, name: unknown) {
      const choice = personChoice(id, name);
      if (!choice || choice.id === employeeId) return null;
      if (choice.id) return getPerson(choice.id, guard);
      if (!choice.name || samePersonName(choice.name, employeeName(record.employee))) return null;
      return { name: choice.name, position: "", department: "", level: "" };
    }

    if (kind === "resignation") {
      const pay = compensationInput(record.compensation);
      if (!record.compensation || body.manualSalary !== undefined) {
        const salary = body.manualSalary;
        if (typeof salary !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(salary) ||
            !Number.isFinite(Number(salary)) || Number(salary) <= 0) {
          return NextResponse.json({ error: "กรุณากรอกเงินเดือนมากกว่า 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง" }, { status: 400 });
        }
        pay.salary = Number(salary);
      }
      for (const [field, label] of resignationAllowances) {
        const value = body.manualAllowances?.[field];
        if (value === undefined) continue;
        if (typeof value !== "string" || (value !== "" && !/^\d+(?:\.\d{1,2})?$/.test(value)) || !Number.isFinite(Number(value))) {
          return NextResponse.json({ error: `กรุณากรอก${label} ตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง` }, { status: 400 });
        }
        pay[field] = Number(value);
      }
      const manager = await resolvePerson(body.directManagerId, body.directManagerName);
      if (!manager?.name || !body.finalPay) return NextResponse.json({ error: "กรุณาตรวจสอบหัวหน้างานและข้อมูลเงินงวดสุดท้าย" }, { status: 400 });
      const { employee, company } = record;
      const bytes = await renderResignationForm({
        employeeNameTh: employeeName(employee),
        employeeCode: employee.employee_code || "",
        nickname: employee.nickname_th || employee.nick_name || "",
        position: employee.positions?.position_name || "",
        level: employee.position_levels?.level_code || "",
        companyName: company?.company_name_th || company?.company_name_en || "",
        department: employee.departments?.department_name || "",
        divisionUnit: employeeDivision(employee),
        startDate: employee.start_work_date || employee.hire_date || "",
        ...pay,
      }, body, manager.name);
      return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=Resignation-Form.pdf", "Cache-Control": "private, no-store" } });
    }

    if (kind === "internal_management_authority") {
      const form = body as AuthorityForm;
      if (!validForm(form)) return NextResponse.json({ error: "กรุณากรอกวันที่ ผู้อนุมัติ สิทธิ์ และขอบเขตให้ครบถ้วน" }, { status: 400 });
      if (!canDelegate(record.employee.position_levels?.level_code)) return NextResponse.json({ error: "ออกเอกสารได้เฉพาะพนักงาน P7–P10" }, { status: 422 });
      const approver = await resolvePerson(form.approverId, form.approverName);
      if (!approver?.name) return NextResponse.json({ error: "ไม่พบผู้อนุมัติ" }, { status: 404 });
      const employee = await getPerson(employeeId, guard);
      if (!employee?.name) return NextResponse.json({ error: "ไม่พบข้อมูลพนักงาน" }, { status: 404 });
      const result = await renderInternalManagementAuthority(form, employee, approver);
      return new NextResponse(Buffer.from(result.buffer), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${result.filename}"`, "Cache-Control": "private, no-store" } });
    }

    const date = String(body.issueDate || "");
    const inputBase = buildAttachmentInput(record.employee, record.company, { issueDate: date, contractDate: date });
    let result;
    if (kind === "orientation_acknowledgement") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.orientationDate || "")) || !String(body.orientationLocation || "").trim()) return NextResponse.json({ error: "กรุณาระบุวันที่และสถานที่ปฐมนิเทศ" }, { status: 400 });
      result = await renderOrientationAcknowledgement({ ...inputBase, orientationDate: body.orientationDate, orientationLocation: body.orientationLocation });
    } else if (kind === "business_agreement_letter") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)
        return NextResponse.json({ error: "กรุณาระบุวันที่ทำข้อตกลงให้ถูกต้อง" }, { status: 400 });
      const rate = numericRate(body.businessRate);
      if (rate === null || rate === undefined) return NextResponse.json({ error: "กรุณาระบุอัตราค่าตอบแทนเป็นตัวเลขตั้งแต่ 0 ขึ้นไป" }, { status: 400 });
      const contractNo = typeof body.contractNo === "string" ? body.contractNo.trim() : inputBase.contractNo;
      if (!contractNo || contractNo.length > 100 || /[\r\n]/.test(contractNo))
        return NextResponse.json({ error: "กรุณาระบุเลขสัญญาจ้าง" }, { status: 400 });
      const signer = (await businessSigners()).find(row => row.id === body.signerId);
      if (!signer) return NextResponse.json({ error: "กรุณาเลือกผู้ลงนามที่ใช้งานอยู่" }, { status: 422 });
      const employeeAddressTh = (typeof body.employeeAddressTh === "string" && body.employeeAddressTh.trim())
        || inputBase.employeeAddressTh;
      result = await renderBusinessAgreementLetter({
        ...inputBase, contractNo, signerName: signer.name, signerPosition: signer.position,
        employeeAddressTh, businessRate: rate,
        businessRateWords: `${numberToThaiBahtText(rate)} / ${numberToEnglishBahtText(rate)}`,
      });
    } else if (kind === "driving_accident") {
      const person = await resolvePerson(body.briefedById, body.briefedByName);
      if (!person?.name) return NextResponse.json({ error: "กรุณาเลือกหัวหน้าแผนกหรือผู้ชี้แจง" }, { status: 400 });
      result = await renderDrivingAccident({ ...inputBase, briefedByName: person.name, briefedByPosition: person.position });
    } else if (kind === "tip_consent") {
      const [one, two] = await Promise.all([
        resolvePerson(body.witnessOneId, body.witnessOneName),
        resolvePerson(body.witnessTwoId, body.witnessTwoName),
      ]);
      if (!one?.name || !two?.name || samePersonName(one.name, two.name)) {
        return NextResponse.json({ error: "กรุณาระบุพยาน 2 คนที่ไม่ซ้ำกันและไม่ใช่เจ้าของเอกสาร" }, { status: 400 });
      }
      result = await renderTipConsent({ ...inputBase, witnessOneName: one.name, witnessTwoName: two.name });
    } else {
      return NextResponse.json({ error: "ไม่รองรับเอกสารประเภทนี้" }, { status: 400 });
    }
    return new NextResponse(Buffer.from(result.buffer), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${result.filename}"`, "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Admin employee form export failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "สร้าง PDF ไม่สำเร็จ" }, { status: 500 });
  }
}

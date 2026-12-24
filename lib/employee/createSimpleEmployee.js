import { NextResponse } from "next/server";
import { checkEmployeeName } from "./duplicateEmployeeName";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import { supabaseAdmin } from "@/lib/supabaseServer";
import bcrypt from "bcryptjs";
import {
  generateFallbackEmployeeCode,
  reserveEmployeeCode,
} from "@/lib/employee/employeeCodeGenerator";
import { recordEmployeeResignation } from "@/lib/employee/employeeStatusChangeHistory";

const text = (value) => String(value ?? "").trim();
const optional = (value) => text(value) || null;
const fail = (error, status = 400) => NextResponse.json({ success: false, error }, { status });
const validationError = (message) => Object.assign(new Error(message), { status: 400 });
const SIMPLE_EMPLOYEE_STATUS_CODES = new Set(["PROBATION", "ACTIVE", "RESIGNED"]);

async function one(table, id, columns) {
  if (!id) return null;
  const { data, error } = await supabaseAdmin.from(table).select(columns).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function canSelectWorkBranch(id) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return false;
  const scope = await requireScopedAccess("ems.employees", "view", { scopeType: "branch" });
  if (!scope.ok || !scope.canAccessId(id)) return false;
  return Boolean(await one("branches", id, "id"));
}

export function normalizeCompensationComponents(input) {
  if (!Array.isArray(input)) return null;
  const seen = new Set();
  return input
    .map((item) => ({
      salary_component_id: text(item?.salary_component_id),
      amount: text(item?.amount),
    }))
    .filter((item) => item.salary_component_id || item.amount)
    .map((item) => {
      if (!item.salary_component_id || !/^\d{1,12}(\.\d{1,2})?$/.test(item.amount)) {
        throw validationError("ค่าตอบแทนเพิ่มเติมต้องเลือกประเภทและระบุจำนวนเงินให้ถูกต้อง");
      }
      if (seen.has(item.salary_component_id)) {
        throw validationError("ไม่สามารถเลือกประเภทค่าตอบแทนซ้ำกันได้");
      }
      seen.add(item.salary_component_id);
      return item;
    });
}

export function normalizeCitizenId(input) {
  const digits = text(input).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length !== 13) throw validationError("เลขบัตรประชาชนต้องมี 13 หลัก");
  return `${digits.slice(0, 1)}-${digits.slice(1, 5)}-${digits.slice(5, 10)}-${digits.slice(10, 12)}-${digits.slice(12)}`;
}

export async function saveCompensationComponents(compensationId, components) {
  if (!Array.isArray(components)) return;
  const { error: deleteError } = await supabaseAdmin
    .from("employee_compensation_components")
    .delete()
    .eq("employee_compensation_id", compensationId);
  if (deleteError) throw deleteError;
  if (!components.length) return;
  const { error } = await supabaseAdmin.from("employee_compensation_components").insert(
    components.map((item, sort_order) => ({
      employee_compensation_id: compensationId,
      salary_component_id: item.salary_component_id,
      calculation_type: "fixed",
      amount: item.amount,
      status: "active",
      sort_order,
    })),
  );
  if (error) throw error;
}

async function saveEmployeeBankAccount(employeeId, body) {
  const bankId = text(body.bank_id);
  const accountNo = text(body.bank_account_no).replace(/\D/g, "");
  if (!bankId && !accountNo) return;
  if (!bankId) throw validationError("à¸à¸£à¸¸à¸“à¸²à¹€à¸¥à¸·à¸­à¸à¸˜à¸™à¸²à¸„à¸²à¸£");
  if (accountNo.length !== 10) throw validationError("à¹€à¸¥à¸‚à¸šà¸±à¸à¸Šà¸µà¸˜à¸™à¸²à¸„à¸²à¸£à¸•à¹‰à¸­à¸‡à¸¡à¸µ 10 à¸«à¸¥à¸±à¸");

  const bank = await one("banks", bankId, "id,status");
  if (!bank || bank.status !== "active") throw validationError("à¸˜à¸™à¸²à¸„à¸²à¸£à¸—à¸µà¹ˆà¹€à¸¥à¸·à¸­à¸à¹„à¸¡à¹ˆà¸žà¸£à¹‰à¸­à¸¡à¹ƒà¸Šà¹‰à¸‡à¸²à¸™");

  const accountName = [body.first_name_th, body.last_name_th].map(text).filter(Boolean).join(" ") ||
    [body.first_name_en, body.last_name_en].map(text).filter(Boolean).join(" ");
  if (!accountName) throw validationError("à¹„à¸¡à¹ˆà¸žà¸šà¸Šà¸·à¹ˆà¸­à¸žà¸™à¸±à¸à¸‡à¸²à¸™à¸ªà¸³à¸«à¸£à¸±à¸šà¸šà¸±à¸à¸Šà¸µ");

  const { data: existing, error: existingError } = await supabaseAdmin
    .from("employee_bank_accounts")
    .select("id")
    .eq("employee_id", employeeId)
    .eq("is_primary", true)
    .eq("status", "active")
    .maybeSingle();
  if (existingError) throw existingError;

  const payload = {
    employee_id: employeeId,
    bank_id: bankId,
    account_no: accountNo,
    account_name: accountName,
    is_primary: true,
    status: "active",
  };
  const result = existing
    ? await supabaseAdmin.from("employee_bank_accounts").update(payload).eq("id", existing.id)
    : await supabaseAdmin.from("employee_bank_accounts").insert(payload);
  if (result.error) throw result.error;
}

async function updateExistingEmployee({ employeeId, body, branch, department, position, level, employeeStatusId, companyId, salaryText, compensationComponents }) {
  const update = {};
  const setText = (column, value) => {
    const valueText = text(value);
    if (valueText) update[column] = valueText;
  };
  const setId = (column, value) => {
    if (value) update[column] = value;
  };

  setText("first_name_th", body.first_name_th);
  setText("last_name_th", body.last_name_th);
  setText("first_name_en", body.first_name_en);
  setText("last_name_en", body.last_name_en);
  if (text(body.nickname_th)) update.nick_name = text(body.nickname_th);
  setId("title_id", body.title_id);
  setId("gender_id", body.gender_id);
  setText("birth_date", body.birth_date);
  update.citizen_id = normalizeCitizenId(body.citizen_id);
  setText("passport_no", body.passport_no);
  update.line_id = optional(body.line_id);
  update.supervisor_employee_id = optional(body.supervisor_employee_id);
  for (const field of [
    "nationality_id", "mobile_phone", "home_phone", "work_phone",
    "current_address_no", "current_moo", "current_soi", "current_street",
    "current_subdistrict", "current_district", "current_province", "current_postcode",
    "current_province_code", "current_district_code", "current_subdistrict_code",
  ]) {
    if (field === "nationality_id") setId(field, body[field]);
    else if (Object.prototype.hasOwnProperty.call(body, field)) update[field] = optional(body[field]);
  }
  if (text(body.start_work_date)) {
    update.start_work_date = text(body.start_work_date);
    update.hire_date = text(body.start_work_date);
  }
  if (branch) {
    update.company_id = branch.company_id || companyId || null;
    update.branch_group_id = branch.group_id || null;
    update.branch_id = branch.id;
  }
  if (department) update.department_id = department.id;
  setId("division_id", body.division_id);
  setId("unit_id", body.unit_id);
  if (position) {
    update.position_id = position.id;
    update.position_family_id = position.position_family_id || null;
    update.job_id = position.job_id || null;
  }
  if (level) update.position_level_id = level.id;
  setId("employee_status_id", employeeStatusId);
  if (text(body.employee_photo_url)) update.employee_photo_url = text(body.employee_photo_url);

  const { error: employeeError } = await supabaseAdmin
    .from("employees")
    .update(update)
    .eq("id", employeeId);
  if (employeeError) throw employeeError;
  await saveEmployeeBankAccount(employeeId, body);

  if (salaryText || Array.isArray(compensationComponents)) {
    const { data: currentSalary, error: currentSalaryError } = await supabaseAdmin
      .from("employee_compensations")
      .select("id,base_salary")
      .eq("employee_id", employeeId)
      .eq("status", "active")
      .order("effective_from", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (currentSalaryError) throw currentSalaryError;

    if (!currentSalary || (salaryText && Number(currentSalary.base_salary) !== Number(salaryText))) {
      const today = new Date().toISOString().slice(0, 10);
      if (currentSalary) {
        const { error: closeError } = await supabaseAdmin
          .from("employee_compensations")
          .update({ status: "inactive", effective_to: today })
          .eq("id", currentSalary.id);
        if (closeError) throw closeError;
      }
      const { error: salaryError } = await supabaseAdmin
        .from("employee_compensations")
        .insert({
          employee_id: employeeId,
          position_id: position?.id || null,
          position_level_id: level?.id || null,
          base_salary: salaryText || currentSalary?.base_salary || 0,
          currency_code: "THB",
          effective_from: text(body.start_work_date) || today,
          source_type: "manual",
          status: "active",
          reason: "Updated by employee import",
        });
      if (salaryError) throw salaryError;
      const { data: createdCompensation, error: compensationError } = await supabaseAdmin
        .from("employee_compensations")
        .select("id")
        .eq("employee_id", employeeId)
        .eq("status", "active")
        .is("effective_to", null)
        .order("effective_from", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (compensationError) throw compensationError;
      if (createdCompensation) await saveCompensationComponents(createdCompensation.id, compensationComponents);
    } else if (currentSalary) {
      await saveCompensationComponents(currentSalary.id, compensationComponents);
    }
  }

  return NextResponse.json({
    success: true,
    data: { id: employeeId, employee_code: text(body.employee_code), action: "UPDATE" },
  });
}

export async function createSimpleEmployee(body, guard, { allowIncompleteOrganization = false, allowExistingUpdate = false, dryRun = false, allowFallbackEmployeeCode = false } = {}) {
  if (!guard.ok) return guard.response;

  let createdAuthUserId = null;
  let createdEmployeeId = null;
  let createdNewPositionId = null;
  try {
    const createUserAccount = body.create_user_account === true;
    const salaryText = text(body.base_salary);
    const citizenId = normalizeCitizenId(body.citizen_id);
    const compensationComponents = normalizeCompensationComponents(body.compensation_components);
    if (salaryText && !/^\d{1,12}(\.\d{1,2})?$/.test(salaryText)) {
      return fail("เงินเดือนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป และมีทศนิยมไม่เกิน 2 ตำแหน่ง");
    }
    let employeeCode = text(body.employee_code);
    const legacyCodes = (Array.isArray(body.legacy_codes) ? body.legacy_codes : [])
      .map(text).filter(Boolean);
    if ((!employeeCode && !createUserAccount) || !text(body.first_name_th) || !text(body.last_name_th) ||
        !text(body.start_work_date) || (!allowIncompleteOrganization && (!text(body.branch_id) || !text(body.department_id) ||
        !text(body.position_id) || !text(body.position_level_id)))) {
      return fail(allowIncompleteOrganization
        ? "กรอกรหัสพนักงาน ชื่อและนามสกุลไทย และวันที่เริ่มงาน"
        : "กรอกรหัสพนักงาน ชื่อและนามสกุลไทย วันที่เริ่มงาน สังกัด แผนก ตำแหน่ง และ Level P");
    }
    if (legacyCodes.length !== new Set(legacyCodes).size || legacyCodes.includes(employeeCode)) {
      return fail("รหัสพนักงานเก่าต้องไม่ซ้ำกันหรือซ้ำกับรหัสปัจจุบัน");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(body.start_work_date)) ||
        (body.birth_date && !/^\d{4}-\d{2}-\d{2}$/.test(text(body.birth_date)))) {
      return fail("รูปแบบวันที่ไม่ถูกต้อง");
    }

    const branch = await one("branches", body.branch_id, "id,company_id,group_id,status");
    const department = await one("departments", body.department_id, "id,status");
    const creatingPosition = body.position_id === "__new__";
    const newPositionName = text(body.new_position_name);
    if (creatingPosition && (!newPositionName || newPositionName.length > 200)) {
      return fail("กรุณากรอกชื่อตำแหน่งใหม่ไม่เกิน 200 ตัวอักษร");
    }
    if (creatingPosition && !body.position_level_id) return fail("กรุณาระบุ Level P สำหรับตำแหน่งใหม่");
    const position = creatingPosition ? null : await one("positions", body.position_id, "id,position_family_id,job_id,status,is_executive");
    const level = await one("position_levels", body.position_level_id, "id,level_code,status");
    if ((body.branch_id && !branch) ||
        (body.department_id && !department) ||
        (!creatingPosition && body.position_id && !position) ||
        (body.position_level_id && (!level || !/^P\d+$/i.test(level.level_code ?? "")))) {
      return fail("สังกัด แผนก ตำแหน่ง หรือ Level P ไม่ถูกต้อง");
    }
    const companyId = branch?.company_id || (allowIncompleteOrganization ? optional(body.import_company_id) : null);
    if (companyId && !branch) {
      const company = await one("companies", companyId, "id,status");
      if (!company || company.status !== "active") return fail("บริษัทไม่ถูกต้องหรือปิดใช้งาน");
    }
    if (!guard.canAccessEmployee({ company_id: companyId, branch_id: branch?.id,
      branch_group_id: branch?.group_id, department_id: department?.id,
      division_id: body.division_id || null, unit_id: body.unit_id || null })) {
      return fail("ไม่มีสิทธิ์เพิ่มพนักงานในขอบเขตนี้ กรุณาระบุสังกัดที่มีสิทธิ์", 403);
    }
    const workBranchId = optional(body.work_branch_id) || branch?.id;
    if (workBranchId && workBranchId !== branch?.id && !(await canSelectWorkBranch(workBranchId))) {
      return fail("ไม่พบสถานที่ทำงานจริงหรือไม่มีสิทธิ์เลือก", 403);
    }
    const supervisorId = optional(body.supervisor_employee_id);
    if (supervisorId) {
      const supervisor = await one("employees", supervisorId, "id,company_id,branch_group_id,branch_id,department_id,division_id,unit_id");
      if (!supervisor || !guard.canAccessEmployee(supervisor)) return fail("ไม่พบหัวหน้างานหรือไม่มีสิทธิ์เข้าถึงข้อมูล");
    }
    if ((legacyCodes.length || createUserAccount) && !companyId) {
      return fail("กรุณาเลือกบริษัทสำหรับรายการที่มีรหัสเก่าหรือสร้างบัญชีเข้าใช้งาน");
    }
    if (false && department) {
      if (!branch) return fail("เมื่อระบุแผนก ต้องระบุสังกัดด้วย");
      const { data: link, error: linkError } = await supabaseAdmin.from("branch_departments")
        .select("id").eq("branch_id", branch.id).eq("department_id", department.id).maybeSingle();
      if (linkError) throw linkError;
      if (!link) return fail("แผนกไม่อยู่ในสังกัดที่เลือก");
    }
    if (body.division_id) {
      const selectedDivision = await one("divisions", body.division_id, "id");
      if (!selectedDivision) return fail("Invalid division");
    }
    if (false && body.division_id) {
      const division = await one("divisions", body.division_id, "id,department_id,status");
      if (!division || (!department || division.department_id !== department.id) || division.status !== "active") return fail("ฝ่ายไม่อยู่ในแผนกที่เลือก");
    }
    if (body.unit_id) {
      const selectedUnit = await one("units", body.unit_id, "id");
      if (!selectedUnit) return fail("Invalid unit");
    }
    if (false && body.unit_id) {
      const unit = await one("units", body.unit_id, "id,division_id,status");
      if (!body.division_id || !unit || unit.division_id !== body.division_id || unit.status !== "active") return fail("หน่วยไม่อยู่ในฝ่ายที่เลือก");
    }

    const { data: existing, error: existingError } = await supabaseAdmin.from("employees")
      .select("id").eq("employee_code", employeeCode).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return fail("รหัสพนักงานนี้ถูกใช้แล้ว", 409);
    const duplicate = await checkEmployeeName(body, guard);
    if (duplicate) return duplicate;
    const { data: currentCodeAsLegacy, error: currentLegacyError } = await supabaseAdmin
      .from("employee_legacy_codes").select("id").eq("legacy_code", employeeCode).limit(1);
    if (currentLegacyError) throw currentLegacyError;
    if (currentCodeAsLegacy?.length) return fail("รหัสพนักงานนี้ถูกใช้เป็นรหัสเก่าของพนักงานคนอื่นแล้ว", 409);
    if (legacyCodes.length) {
      const { data: currentMatches, error: currentMatchesError } = await supabaseAdmin
        .from("employees").select("employee_code").in("employee_code", legacyCodes).limit(1);
      if (currentMatchesError) throw currentMatchesError;
      if (currentMatches?.length) return fail(`รหัสเก่า ${currentMatches[0].employee_code} เป็นรหัสปัจจุบันของพนักงานคนอื่น`, 409);
      const { data: taken, error: takenError } = await supabaseAdmin.from("employee_legacy_codes")
        .select("legacy_code").in("legacy_code", legacyCodes).limit(1);
      if (takenError) throw takenError;
      if (taken?.length) return fail(`รหัสเก่า ${taken[0].legacy_code} ถูกใช้แล้ว`, 409);
    }

    let employeeStatusId = null;
    let employeeStatusCode = "";
    if (body.employee_status_id) {
      const employeeStatus = await one(
        "employee_statuses",
        body.employee_status_id,
        "id,status_code",
      );
      const statusCode = String(employeeStatus?.status_code || "").toUpperCase();
      employeeStatusCode = statusCode;
      if (!employeeStatus || !SIMPLE_EMPLOYEE_STATUS_CODES.has(statusCode)) {
        return fail("สถานะพนักงานไม่ถูกต้อง");
      }
      employeeStatusId = employeeStatus.id;
      if (statusCode === "RESIGNED" && (!/^\d{4}-\d{2}-\d{2}$/.test(text(body.resignation_date)) || !text(body.resignation_reason))) {
        return fail("กรุณาระบุวันที่ทำงานวันสุดท้ายและเหตุผลการลาออก");
      }
    }

    if (existing && allowExistingUpdate) {
      if (createUserAccount) return fail("พนักงานเดิมไม่สามารถสร้างบัญชีผู้ใช้ซ้ำผ่านการ Import ได้");
      if (dryRun) {
        return NextResponse.json({ success: true, data: { id: existing.id, employee_code: employeeCode, action: "UPDATE" } });
      }
      return updateExistingEmployee({ employeeId: existing.id, body, branch, department, position, level, employeeStatusId, companyId, salaryText, compensationComponents });
    }

    if (dryRun) {
      if (createUserAccount) {
        const { data: setting, error: settingError } = await supabaseAdmin.from("employee_code_settings")
          .select("id").eq("company_id", companyId).eq("status", "active").limit(1);
        if (settingError) throw settingError;
        if (!setting?.length && !allowFallbackEmployeeCode) {
          return fail("บริษัทนี้ยังไม่มีรูปแบบรหัสพนักงานที่เปิดใช้งาน");
        }
        const { data: role, error: roleError } = await supabaseAdmin.from("roles")
          .select("id").eq("role_code", "EMS_ADMIN").eq("is_active", true).maybeSingle();
        if (roleError) throw roleError;
        if (!role) return fail("ยังไม่มี Role EMS_ADMIN ที่เปิดใช้งาน");
      }
      return NextResponse.json({ success: true, data: { action: "CREATE" } });
    }

    let savedPosition = position;
    let createdNewPosition = false;
    if (creatingPosition) {
      const { data: sameName, error: nameError } = await supabaseAdmin.from("positions")
        .select("id,position_family_id,job_id,status").ilike("position_name", newPositionName).limit(1);
      if (nameError) throw nameError;
      if (sameName?.length) {
        if (sameName[0].status !== "active") return fail("ชื่อตำแหน่งนี้ถูกปิดใช้งาน กรุณาติดต่อผู้ดูแลระบบ");
        savedPosition = sameName[0];
      } else {
        const { data: createdPosition, error: positionError } = await supabaseAdmin.from("positions")
          .insert({ position_code: `POS-${crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
            position_name: newPositionName, status: "active" })
          .select("id,position_family_id,job_id,status").single();
        if (positionError) throw positionError;
        savedPosition = createdPosition;
        createdNewPosition = true;
        createdNewPositionId = createdPosition.id;
      }
      const { error: newMappingError } = await supabaseAdmin.from("position_level_mappings")
        .upsert({ position_id: savedPosition.id, position_level_id: level.id,
          is_default: createdNewPosition }, { onConflict: "position_id,position_level_id", ignoreDuplicates: true });
      if (newMappingError) {
        if (createdNewPosition) await supabaseAdmin.from("positions").delete().eq("id", savedPosition.id);
        throw newMappingError;
      }
    }

    let defaultRole = null;
    if (createUserAccount) {
      const { data: setting, error: settingError } = await supabaseAdmin
        .from("employee_code_settings")
        .select("id")
        .eq("company_id", companyId)
        .eq("status", "active")
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (settingError) throw settingError;
      const codeResult = setting
        ? await reserveEmployeeCode({
            companyId: companyId,
            settingId: setting.id,
            employeeType: savedPosition?.is_executive ? "executive" : "thai",
            // The employee's start date may be historical. Use today's date for
            // code-setting validation and running-year generation.
            runningDate: new Date().toISOString().slice(0, 10),
            skipEffectiveDateCheck: true,
          })
        : allowFallbackEmployeeCode
          ? await generateFallbackEmployeeCode({ excludedCodes: legacyCodes })
          : { success: false, message: "บริษัทนี้ยังไม่มีรูปแบบรหัสพนักงานที่เปิดใช้งาน" };
      if (!codeResult.success) throw validationError(codeResult.message || "สร้างรหัสพนักงานไม่สำเร็จ");
      employeeCode = codeResult.data.employee_code;
      if (legacyCodes.includes(employeeCode)) {
        return fail("รหัสเก่าต้องไม่ซ้ำกับรหัสที่ระบบสร้าง");
      }

      const { data: role, error: roleError } = await supabaseAdmin
        .from("roles")
        .select("id,role_code,is_active")
        .eq("role_code", "EMS_ADMIN")
        .eq("is_active", true)
        .maybeSingle();
      if (roleError) throw roleError;
      if (!role) throw validationError("ยังไม่มี Role EMS_ADMIN ที่เปิดใช้งาน");
      defaultRole = role;
    }

    const { data: existingGenerated, error: generatedError } = await supabaseAdmin
      .from("employees").select("id").eq("employee_code", employeeCode).maybeSingle();
    if (generatedError) throw generatedError;
    if (existingGenerated) return fail("รหัสพนักงานที่ระบบสร้างมีอยู่แล้ว กรุณาลองใหม่", 409);

    const row = {
      employee_code: employeeCode,
      first_name_th: text(body.first_name_th), last_name_th: text(body.last_name_th),
      first_name_en: optional(body.first_name_en), last_name_en: optional(body.last_name_en),
      nickname_th: optional(body.nickname_th), nick_name: optional(body.nickname_th),
      title_id: optional(body.title_id), gender_id: optional(body.gender_id),
      birth_date: optional(body.birth_date), citizen_id: citizenId,
      passport_no: optional(body.passport_no), start_work_date: text(body.start_work_date),
      hire_date: text(body.start_work_date), company_id: companyId,
      branch_group_id: branch?.group_id || null, branch_id: branch?.id || null, department_id: department?.id || null,
      ...(Object.hasOwn(body, "work_branch_id") ? { work_branch_id: workBranchId } : {}),
      division_id: optional(body.division_id), unit_id: optional(body.unit_id),
      position_id: savedPosition?.id || null, position_family_id: savedPosition?.position_family_id || null,
      job_id: savedPosition?.job_id || null, position_level_id: level?.id || null,
      employee_photo_url: optional(body.employee_photo_url),
      employee_photo_path: optional(body.employee_photo_path),
      employee_status_id: employeeStatusId,
      resignation_date: text(body.resignation_date) || null,
      nationality_id: optional(body.nationality_id),
      mobile_phone: optional(body.mobile_phone), home_phone: optional(body.home_phone),
      work_phone: optional(body.work_phone),
      line_id: optional(body.line_id), supervisor_employee_id: supervisorId || null,
      current_address_no: optional(body.current_address_no), current_moo: optional(body.current_moo),
      current_soi: optional(body.current_soi), current_street: optional(body.current_street),
      current_subdistrict: optional(body.current_subdistrict), current_district: optional(body.current_district),
      current_province: optional(body.current_province), current_postcode: optional(body.current_postcode),
      current_province_code: optional(body.current_province_code),
      current_district_code: optional(body.current_district_code),
      current_subdistrict_code: optional(body.current_subdistrict_code),
      status: "active",
    };
    const { data: created, error: createError } = await supabaseAdmin.from("employees")
      .insert(row).select("id,employee_code").single();
    if (createError) {
      if (createdNewPosition) await supabaseAdmin.from("positions").delete().eq("id", savedPosition.id);
      if (createError.code === "23505") return fail("รหัสพนักงานนี้ถูกใช้แล้ว", 409);
      throw createError;
    }
    createdEmployeeId = created.id;
    await saveEmployeeBankAccount(created.id, body);
    if (employeeStatusCode === "RESIGNED") {
      await recordEmployeeResignation({
        employeeId: created.id,
        oldStatusId: null,
        newStatusId: employeeStatusId,
        effectiveDate: text(body.resignation_date),
        reason: body.resignation_reason,
        actorUserAccountId: guard?.access?.id || null,
      });
    }
    if (salaryText || compensationComponents?.length) {
      const { data: compensation, error: salaryError } = await supabaseAdmin.from("employee_compensations").insert({
        employee_id: created.id,
        position_id: savedPosition?.id || null,
        position_level_id: level?.id || null,
        base_salary: salaryText,
        currency_code: "THB",
        effective_from: text(body.start_work_date),
        source_type: "initial",
        status: "active",
        reason: "Initial employee compensation",
      }).select("id").single();
      if (salaryError) {
        const { error: rollbackError } = await supabaseAdmin.from("employees").delete().eq("id", created.id);
        if (rollbackError) return fail("เพิ่มพนักงานแล้วแต่บันทึกเงินเดือนไม่สำเร็จ กรุณาติดต่อผู้ดูแลระบบ", 500);
        if (createdNewPosition) await supabaseAdmin.from("positions").delete().eq("id", savedPosition.id);
        throw salaryError;
      }
      if (compensationComponents?.length) {
        await saveCompensationComponents(compensation.id, compensationComponents);
      }
    }
    if (legacyCodes.length) {
      const { error: legacyError } = await supabaseAdmin.from("employee_legacy_codes").insert(
        legacyCodes.map((legacy_code) => ({ employee_id: created.id,
          company_id: companyId, source_system: "LEGACY_EXCEL", legacy_code }))
      );
      if (legacyError) {
        if (salaryText) {
          const { error: salaryRollbackError } = await supabaseAdmin.from("employee_compensations")
            .delete().eq("employee_id", created.id);
          if (salaryRollbackError) return fail("เพิ่มพนักงานแล้วแต่บันทึกรหัสเก่าไม่สำเร็จ กรุณาติดต่อผู้ดูแลระบบ", 500);
        }
        const { error: rollbackError } = await supabaseAdmin.from("employees").delete().eq("id", created.id);
        if (rollbackError) return fail("เพิ่มพนักงานแล้วแต่บันทึกรหัสเก่าไม่สำเร็จ กรุณาติดต่อผู้ดูแลระบบ", 500);
        if (createdNewPosition) await supabaseAdmin.from("positions").delete().eq("id", savedPosition.id);
        throw legacyError;
      }
    }
    let initialLogin = null;
    if (createUserAccount) {
      const temporaryPassword = employeeCode;
      const passwordHash = await bcrypt.hash(temporaryPassword, 12);
      const authEmail = `${employeeCode.toLowerCase()}_${Date.now()}@local.user`;
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: authEmail,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { employee_code: employeeCode, must_change_password: true },
      });
      if (authError) throw authError;
      createdAuthUserId = authData?.user?.id || null;
      if (!createdAuthUserId) throw new Error("ไม่พบ Auth User ID หลังสร้างบัญชี");

      const { data: account, error: accountError } = await supabaseAdmin
        .from("user_accounts")
        .insert({
          auth_user_id: createdAuthUserId,
          employee_id: created.id,
          username: employeeCode,
          password_hash: passwordHash,
          role_id: defaultRole.id,
          is_active: true,
        })
        .select("id")
        .single();
      if (accountError) throw accountError;

      const { error: roadmapError } = await supabaseAdmin.from("rm_user_access").insert({
        employee_id: created.id,
        user_account_id: account.id,
        role: defaultRole.role_code,
      });
      if (roadmapError) throw roadmapError;

      initialLogin = {
        username: employeeCode,
        temporary_password: temporaryPassword,
        must_change_password: true,
      };
    }
    return NextResponse.json({ success: true, data: { ...created, initial_login: initialLogin } }, { status: 201 });
  } catch (error) {
    console.error("Create employee failed", error);
    if (createdEmployeeId) {
      await supabaseAdmin.from("rm_user_access").delete().eq("employee_id", createdEmployeeId);
      await supabaseAdmin.from("user_accounts").delete().eq("employee_id", createdEmployeeId);
      await supabaseAdmin.from("employee_bank_accounts").delete().eq("employee_id", createdEmployeeId);
      await supabaseAdmin.from("employee_legacy_codes").delete().eq("employee_id", createdEmployeeId);
      await supabaseAdmin.from("employee_compensations").delete().eq("employee_id", createdEmployeeId);
      await supabaseAdmin.from("employees").delete().eq("id", createdEmployeeId);
    }
    if (createdAuthUserId) await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId);
    if (createdNewPositionId) await supabaseAdmin.from("positions").delete().eq("id", createdNewPositionId);
    return fail(
      error?.status === 400 ? error.message : "บันทึกพนักงานไม่สำเร็จ กรุณาตรวจข้อมูลและลองอีกครั้ง",
      error?.status === 400 ? 400 : 500,
    );
  }
}

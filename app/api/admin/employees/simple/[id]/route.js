import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";
import bcrypt from "bcryptjs";
import {
  generateFallbackEmployeeCode,
  reserveEmployeeCode,
} from "@/lib/employee/employeeCodeGenerator";
import { getLatestEmployeeResignationReason, recordEmployeeResignation } from "@/lib/employee/employeeStatusChangeHistory";
import { checkEmployeeName } from "@/lib/employee/duplicateEmployeeName";
import { canSelectWorkBranch, normalizeCitizenId, normalizeCompensationComponents, saveCompensationComponents } from "@/lib/employee/createSimpleEmployee";

const value = (input) => String(input ?? "").trim();
const nullable = (input) => value(input) || null;
const fail = (message, status = 400) => NextResponse.json({ success: false, error: message }, { status });

async function getOne(table, id, columns) {
  const { data, error } = await supabaseAdmin.from(table).select(columns).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

async function getSalary(employeeId) {
  const { data, error } = await supabaseAdmin.from("employee_compensations")
    .select("id,base_salary,employee_compensation_components(salary_component_id,amount)").eq("employee_id", employeeId).eq("status", "active")
    .is("effective_to", null).order("effective_from", { ascending: false })
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function GET(_request, { params }) {
  const guard = await requireScopedAccess("ems.employees", "edit");
  if (!guard.ok) return guard.response;
  try {
    const { id } = await params;
    const employee = await getOne("employees", id,
      "id,employee_code,employee_status_id,first_name_th,middle_name_th,last_name_th,first_name_en,middle_name_en,last_name_en,nickname_th,nick_name,title_id,gender_id,nationality_id,birth_date,citizen_id,passport_no,mobile_phone,line_id,home_phone,work_phone,current_address_no,current_moo,current_soi,current_street,current_subdistrict,current_district,current_province,current_postcode,current_province_code,current_district_code,current_subdistrict_code,start_work_date,hire_date,resignation_date,branch_id,department_id,division_id,unit_id,position_id,position_level_id,supervisor_employee_id,employee_photo_url,employee_photo_path,company_id,branch_group_id");
    if (!employee) return fail("ไม่พบพนักงาน", 404);
    if (!guard.canAccessEmployee(employee)) return fail("ไม่มีสิทธิ์ดูพนักงานคนนี้", 403);
    const { data: codes, error } = await supabaseAdmin.from("employee_legacy_codes")
      .select("legacy_code").eq("employee_id", id).order("legacy_code");
    if (error) throw error;
    const { data: accounts, error: accountError } = await supabaseAdmin.from("user_accounts")
      .select("id").eq("employee_id", id).limit(1);
    if (accountError) throw accountError;
    const salary = await getSalary(id);
    const resignationHistory = await getLatestEmployeeResignationReason(id);
    return NextResponse.json({ success: true, data: {
      employee: { ...employee, nickname_th: employee.nickname_th || employee.nick_name, base_salary: salary?.base_salary ?? null, resignation_reason: resignationHistory?.reason || "" },
      compensation_components: salary?.employee_compensation_components || [],
      legacy_codes: (codes || []).map((item) => item.legacy_code),
      has_user_account: Boolean(accounts?.length),
    } });
  } catch (error) {
    console.error("Load employee for edit failed", error);
    return fail("โหลดข้อมูลพนักงานไม่สำเร็จ", 500);
  }
}

export async function PATCH(request, { params }) {
  const guard = await requireScopedAccess("ems.employees", "edit");
  if (!guard.ok) return guard.response;
  let createdAuthUserId = null;
  let createdAccountId = null;
  let createdAccess = false;
  try {
    const { id } = await params;
    const current = await getOne("employees", id,
      "id,employee_code,first_name_th,last_name_th,employee_status_id,company_id,branch_group_id,branch_id,department_id,division_id,unit_id,start_work_date,hire_date");
    if (!current) return fail("ไม่พบพนักงาน", 404);
    if (!guard.canAccessEmployee(current)) return fail("ไม่มีสิทธิ์แก้ไขพนักงานคนนี้", 403);
    const body = await request.json();
    const supervisorId = nullable(body.supervisor_employee_id);
    if (supervisorId === id) return fail("ไม่สามารถเลือกพนักงานเป็นหัวหน้างานของตัวเองได้");
    if (supervisorId && !(await getOne("employees", supervisorId, "id"))) {
      return fail("ไม่พบข้อมูลหัวหน้างานที่เลือก");
    }
    const citizenId = normalizeCitizenId(body.citizen_id);
    const resignedStatus = await getOne("employee_statuses", body.employee_status_id, "id,status_code");
    const isResigned = String(resignedStatus?.status_code || "").toUpperCase() === "RESIGNED";
    if (isResigned && (!/^\d{4}-\d{2}-\d{2}$/.test(value(body.resignation_date)) || !value(body.resignation_reason))) {
      return fail("กรุณาระบุวันที่ทำงานวันสุดท้ายและเหตุผลการลาออก");
    }
    const hasSalary = Object.prototype.hasOwnProperty.call(body, "base_salary");
    const salaryText = value(body.base_salary);
    const compensationComponents = normalizeCompensationComponents(body.compensation_components);
    if (hasSalary && salaryText && !/^\d{1,12}(\.\d{1,2})?$/.test(salaryText)) {
      return fail("เงินเดือนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป และมีทศนิยมไม่เกิน 2 ตำแหน่ง");
    }
    const contract119 = body.contract_119 === true;
    const createUserAccount = !contract119 && body.create_user_account === true;
    if (createUserAccount) {
      const { data: existingAccounts, error: existingAccountError } = await supabaseAdmin.from("user_accounts")
        .select("id").eq("employee_id", id).limit(1);
      if (existingAccountError) throw existingAccountError;
      if (existingAccounts?.length) return fail("พนักงานคนนี้มีบัญชีเข้าใช้งานอยู่แล้ว", 409);
    }
    const salary = hasSalary || Array.isArray(compensationComponents) ? await getSalary(id) : null;
    if (salary && !salaryText) {
      return fail("กรุณากรอกเงินเดือน หากไม่มีเงินเดือนให้ระบุ 0");
    }
    let employeeCode = value(contract119 ? current.employee_code : body.employee_code);
    const legacyCodes = (!contract119 && Array.isArray(body.legacy_codes) ? body.legacy_codes : []).map(value).filter(Boolean);
    if (createUserAccount && current.employee_code && !legacyCodes.includes(current.employee_code)) {
      legacyCodes.push(current.employee_code);
    }
    if ((!employeeCode && !createUserAccount) || !value(body.first_name_th) || !value(body.last_name_th) ||
        !value(body.start_work_date) || !value(body.branch_id) || !value(body.department_id) ||
        !value(body.position_id) || !value(body.position_level_id)) {
      return fail("กรอกรหัสพนักงาน ชื่อ นามสกุล วันเริ่มงาน สังกัด แผนก ตำแหน่ง และ Level P");
    }
    if (legacyCodes.length !== new Set(legacyCodes).size || (employeeCode && legacyCodes.includes(employeeCode)))
      return fail("รหัสเก่าต้องไม่ซ้ำกันหรือซ้ำรหัสปัจจุบัน");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value(body.start_work_date)) ||
        (body.birth_date && !/^\d{4}-\d{2}-\d{2}$/.test(value(body.birth_date))))
      return fail("รูปแบบวันที่ไม่ถูกต้อง");

    const branch = await getOne("branches", body.branch_id, "id,company_id,group_id,status");
    const department = await getOne("departments", body.department_id, "id,status");
    const level = await getOne("position_levels", body.position_level_id, "id,level_code,status");
    const creatingPosition = body.position_id === "__new__";
    const newPositionName = value(body.new_position_name);
    let position = creatingPosition ? null : await getOne("positions", body.position_id, "id,position_family_id,job_id,status,is_executive");
    if (!branch || !department || !level || (!creatingPosition && !position) ||
        !/^P\d+$/i.test(level.level_code ?? ""))
      return fail("สังกัด แผนก ตำแหน่ง หรือ Level P ไม่ถูกต้อง");
    if (creatingPosition && (!newPositionName || newPositionName.length > 200))
      return fail("กรอกชื่อตำแหน่งใหม่ไม่เกิน 200 ตัวอักษร");
    const target = { company_id: branch.company_id, branch_id: branch.id,
      department_id: department.id, division_id: nullable(body.division_id), unit_id: nullable(body.unit_id) };
    if (!guard.canAccessEmployee(target)) return fail("ไม่มีสิทธิ์ย้ายพนักงานไปหน่วยงานนี้", 403);
    const updateWorkBranch = Object.hasOwn(body, "work_branch_id");
    const workBranchId = nullable(body.work_branch_id) || branch.id;
    if (updateWorkBranch && workBranchId !== branch.id && workBranchId !== current.work_branch_id &&
        !(await canSelectWorkBranch(workBranchId))) {
      return fail("ไม่พบสถานที่ทำงานจริงหรือไม่มีสิทธิ์เลือก", 403);
    }
    if (false) {
    const { data: link, error: linkError } = await supabaseAdmin.from("branch_departments")
      .select("id").eq("branch_id", branch.id).eq("department_id", department.id).maybeSingle();
    if (linkError) throw linkError;
    if (!link) return fail("แผนกไม่อยู่ในสังกัดที่เลือก");
    }
    if (body.division_id) {
      const selectedDivision = await getOne("divisions", body.division_id, "id");
      if (!selectedDivision) return fail("Invalid division");
    }
    if (false && body.division_id) {
      const division = await getOne("divisions", body.division_id, "id,department_id,status");
      if (!division || division.department_id !== department.id || division.status !== "active") return fail("ฝ่ายไม่อยู่ในแผนกที่เลือก");
    }
    if (body.unit_id) {
      const selectedUnit = await getOne("units", body.unit_id, "id");
      if (!selectedUnit) return fail("Invalid unit");
    }
    if (false && body.unit_id) {
      const unit = await getOne("units", body.unit_id, "id,division_id,status");
      if (!body.division_id || !unit || unit.division_id !== body.division_id || unit.status !== "active") return fail("หน่วยไม่อยู่ในฝ่ายที่เลือก");
    }
    const { data: sameCode, error: sameCodeError } = await supabaseAdmin.from("employees")
      .select("id").eq("employee_code", employeeCode).neq("id", id).limit(1);
    if (sameCodeError) throw sameCodeError;
    if (sameCode?.length) return fail("รหัสพนักงานถูกใช้แล้ว", 409);
    const { data: codeInLegacy, error: codeInLegacyError } = await supabaseAdmin.from("employee_legacy_codes")
      .select("employee_id").eq("legacy_code", employeeCode).limit(1);
    if (codeInLegacyError) throw codeInLegacyError;
    if (codeInLegacy?.length) return fail("รหัสพนักงานถูกใช้เป็นรหัสเก่าแล้ว", 409);
    if (legacyCodes.length) {
      const { data: currentMatches, error: currentError } = await supabaseAdmin.from("employees")
        .select("employee_code").in("employee_code", legacyCodes).neq("id", id).limit(1);
      if (currentError) throw currentError;
      if (currentMatches?.length) return fail(`รหัสเก่า ${currentMatches[0].employee_code} เป็นรหัสปัจจุบันของพนักงาน`, 409);
      const { data: taken, error: takenError } = await supabaseAdmin.from("employee_legacy_codes")
        .select("employee_id,legacy_code").in("legacy_code", legacyCodes).neq("employee_id", id).limit(1);
      if (takenError) throw takenError;
      if (taken?.length) return fail(`รหัสเก่า ${taken[0].legacy_code} ถูกใช้แล้ว`, 409);
    }
    const duplicate = await checkEmployeeName(body, guard, current);
    if (duplicate) return duplicate;
    const { data: oldCodes, error: oldError } = await supabaseAdmin.from("employee_legacy_codes")
      .select("legacy_code").eq("employee_id", id);
    if (oldError) throw oldError;
    const previousCodes = new Set((oldCodes || []).map((row) => row.legacy_code));
    const additions = legacyCodes.filter((code) => !previousCodes.has(code));
    const removals = contract119 ? [] : [...previousCodes].filter((code) => !legacyCodes.includes(code));

    let createdPositionId = null;
    if (creatingPosition) {
      const { data: matches, error } = await supabaseAdmin.from("positions")
        .select("id,position_family_id,job_id,status,is_executive").ilike("position_name", newPositionName).limit(1);
      if (error) throw error;
      if (matches?.length) {
        if (matches[0].status !== "active") return fail("ตำแหน่งนี้ถูกปิดใช้งาน");
        position = matches[0];
      } else {
        const { data: created, error: createError } = await supabaseAdmin.from("positions")
          .insert({ position_code: `POS-${crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
            position_name: newPositionName, status: "active" })
          .select("id,position_family_id,job_id,status,is_executive").single();
        if (createError) throw createError;
        position = created;
        createdPositionId = created.id;
      }
      const { error: mapError } = await supabaseAdmin.from("position_level_mappings")
        .upsert({ position_id: position.id, position_level_id: level.id,
          is_default: Boolean(createdPositionId) }, { onConflict: "position_id,position_level_id", ignoreDuplicates: true });
      if (mapError) throw mapError;
    }
    let initialLogin = null;
    if (createUserAccount) {
      const { data: setting, error: settingError } = await supabaseAdmin.from("employee_code_settings")
        .select("id").eq("company_id", branch.company_id).eq("status", "active")
        .order("is_default", { ascending: false }).order("created_at", { ascending: true })
        .limit(1).maybeSingle();
      if (settingError) throw settingError;
      const codeResult = setting
        ? await reserveEmployeeCode({
            companyId: branch.company_id,
            settingId: setting.id,
            employeeType: position?.is_executive ? "executive" : "thai",
            runningDate: new Date().toISOString().slice(0, 10),
            skipEffectiveDateCheck: true,
          })
        : await generateFallbackEmployeeCode({ excludedCodes: legacyCodes });
      if (!codeResult.success) return fail(codeResult.message || "สร้างรหัสพนักงานไม่สำเร็จ", 400);
      employeeCode = value(codeResult.data?.employee_code);
      if (!employeeCode || legacyCodes.includes(employeeCode)) {
        return fail("รหัสที่ระบบสร้างซ้ำกับรหัสเก่า กรุณาตรวจสอบการตั้งค่ารหัสพนักงาน", 409);
      }
      const { data: role, error: roleError } = await supabaseAdmin.from("roles")
        .select("id,role_code,is_active").eq("role_code", "EMS_ADMIN").eq("is_active", true).maybeSingle();
      if (roleError) throw roleError;
      if (!role) return fail("ยังไม่มี Role EMS_ADMIN ที่เปิดใช้งาน", 400);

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

      const { data: account, error: accountError } = await supabaseAdmin.from("user_accounts")
        .insert({ auth_user_id: createdAuthUserId, employee_id: id, username: employeeCode,
          password_hash: passwordHash, role_id: role.id, is_active: true })
        .select("id").single();
      if (accountError) throw accountError;
      createdAccountId = account.id;
      const { error: accessError } = await supabaseAdmin.from("rm_user_access").insert({
        employee_id: id, user_account_id: account.id, role: role.role_code,
      });
      if (accessError) throw accessError;
      createdAccess = true;
      initialLogin = { username: employeeCode, temporary_password: temporaryPassword, must_change_password: true };
    }
    const row = {
      ...(!contract119 ? { employee_code: employeeCode } : {}),
      first_name_th: value(body.first_name_th), last_name_th: value(body.last_name_th),
      first_name_en: nullable(body.first_name_en), last_name_en: nullable(body.last_name_en),
      ...(Object.hasOwn(body, "middle_name_th") ? { middle_name_th: nullable(body.middle_name_th) } : {}),
      ...(Object.hasOwn(body, "middle_name_en") ? { middle_name_en: nullable(body.middle_name_en) } : {}),
      nickname_th: nullable(body.nickname_th), nick_name: nullable(body.nickname_th),
      title_id: nullable(body.title_id), gender_id: nullable(body.gender_id), birth_date: nullable(body.birth_date),
      nationality_id: nullable(body.nationality_id), citizen_id: citizenId, passport_no: nullable(body.passport_no),
      mobile_phone: nullable(body.mobile_phone), home_phone: nullable(body.home_phone),
      line_id: nullable(body.line_id),
      ...(Object.hasOwn(body, "work_phone") ? { work_phone: nullable(body.work_phone) } : {}),
      current_address_no: nullable(body.current_address_no), current_moo: nullable(body.current_moo),
      current_soi: nullable(body.current_soi), current_street: nullable(body.current_street),
      current_subdistrict: nullable(body.current_subdistrict), current_district: nullable(body.current_district),
      current_province: nullable(body.current_province), current_postcode: nullable(body.current_postcode),
      current_province_code: nullable(body.current_province_code),
      current_district_code: nullable(body.current_district_code),
      current_subdistrict_code: nullable(body.current_subdistrict_code),
      ...(value(body.start_work_date) === (current.start_work_date || current.hire_date) ? {} : {
        start_work_date: value(body.start_work_date), hire_date: value(body.start_work_date),
      }),
      company_id: branch.company_id, branch_group_id: branch.group_id, branch_id: branch.id,
      ...(updateWorkBranch ? { work_branch_id: workBranchId } : {}),
      department_id: department.id, division_id: nullable(body.division_id), unit_id: nullable(body.unit_id),
      supervisor_employee_id: supervisorId,
      position_id: position.id, position_family_id: position.position_family_id,
      job_id: position.job_id, position_level_id: level.id,
      employee_photo_url: nullable(body.employee_photo_url), employee_photo_path: nullable(body.employee_photo_path),
      employee_status_id: nullable(body.employee_status_id), resignation_date: isResigned ? nullable(body.resignation_date) : null,
    };
    const { data: saved, error: saveError } = await supabaseAdmin.from("employees")
      .update(row).eq("id", id).select("id,employee_code").single();
    if (saveError) {
      if (createdPositionId) await supabaseAdmin.from("positions").delete().eq("id", createdPositionId);
      if (saveError.code === "23505") {
        const duplicateCodeError = new Error("รหัสพนักงานถูกใช้แล้ว");
        duplicateCodeError.status = 409;
        throw duplicateCodeError;
      }
      throw saveError;
    }
    if (additions.length) {
      const { error } = await supabaseAdmin.from("employee_legacy_codes").insert(additions.map((legacy_code) => ({
        employee_id: id, company_id: branch.company_id, source_system: "LEGACY_EXCEL", legacy_code,
      })));
      if (error) throw error;
    }
    if (removals.length) {
      const { error } = await supabaseAdmin.from("employee_legacy_codes")
        .delete().eq("employee_id", id).in("legacy_code", removals);
      if (error) throw error;
    }
    if (current.company_id !== branch.company_id && legacyCodes.length) {
      const { error } = await supabaseAdmin.from("employee_legacy_codes")
        .update({ company_id: branch.company_id }).eq("employee_id", id);
      if (error) throw error;
    }
    if ((hasSalary && salaryText) || compensationComponents?.length) {
      if (salary) {
        if (Number(salary.base_salary) !== Number(salaryText)) {
          const { error: salaryError } = await supabaseAdmin.from("employee_compensations")
            .update({ base_salary: salaryText, updated_at: new Date().toISOString() })
            .eq("id", salary.id).eq("employee_id", id);
          if (salaryError) throw salaryError;
        }
      } else {
        const { data: compensation, error: salaryError } = await supabaseAdmin.from("employee_compensations").insert({
          employee_id: id,
          position_id: position.id,
          position_level_id: level.id,
          base_salary: salaryText,
          currency_code: "THB",
          effective_from: value(body.start_work_date),
          source_type: "initial",
          status: "active",
          reason: "Initial employee compensation",
        }).select("id").single();
        if (salaryError) throw salaryError;
        if (compensationComponents?.length) await saveCompensationComponents(compensation.id, compensationComponents);
      }
    }
    if (Array.isArray(compensationComponents) && salary) {
      await saveCompensationComponents(salary.id, compensationComponents);
    }
    if (isResigned) {
      await recordEmployeeResignation({
        employeeId: id,
        oldStatusId: current.employee_status_id,
        newStatusId: resignedStatus.id,
        effectiveDate: value(body.resignation_date),
        reason: body.resignation_reason,
        actorUserAccountId: guard?.access?.id || null,
      });
    }
    return NextResponse.json({ success: true, data: { ...saved, initial_login: initialLogin } });
  } catch (error) {
    console.error("Update employee failed", error);
    if (createdAccess && createdAccountId) {
      await supabaseAdmin.from("rm_user_access").delete().eq("user_account_id", createdAccountId);
    }
    if (createdAccountId) await supabaseAdmin.from("user_accounts").delete().eq("id", createdAccountId);
    if (createdAuthUserId) await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId);
    if (error?.status === 409) return fail(error.message, 409);
    return fail("บันทึกการแก้ไขไม่สำเร็จ กรุณาตรวจสอบข้อมูลและลองอีกครั้ง", 500);
  }
}

"use client";

import {useCallback,useEffect,useMemo,useState,} from "react";
import {Button,DatePicker,Form,message,Modal,} from "antd";
import {DownloadOutlined,TeamOutlined,} from "@ant-design/icons";
import { usePathname, useRouter } from "next/navigation";
import dayjs from "dayjs";
import MasterLayout from "@/app/admin/(employee-master)/components/master/MasterLayout";
import MasterPageHeader from "@/app/admin/(employee-master)/components/master/MasterPageHeader";
import EmployeeOverview from "./components/EmployeeOverview";
import EmployeeListCard from "./components/EmployeeListCard";
import EmployeeImportActions from "./components/EmployeeImportActions";
import EmployeeWizardModal from "./components/EmployeeWizardModal";
import {EMPLOYEE_STEP_FIELDS, EMPLOYEE_WIZARD_STEPS} from "./components/EmployeeWizardForm";
import useScopedPermissions from "@/hooks/useScopedPermissions";

const DEFAULT_PAGE_SIZE = 10;
const LAST_WIZARD_STEP = EMPLOYEE_WIZARD_STEPS.length - 1;

const EMPLOYEE_GROUP_OPTIONS = [
  {
    value: "PROBATION",
    label: "พนักงานทดลองงาน",
  },
  {
    value: "ACTIVE",
    label: "พนักงานประจำ",
  },
  {
    value: "RESIGNED",
    label: "พนักงานที่ลาออกแล้ว",
  },
];

const DEFAULT_FORM_VALUES = {
  /* -------------------------------------------------------
     Personal
  ------------------------------------------------------- */

  title_id: undefined,

  first_name_th: "",
  middle_name_th: "",
  last_name_th: "",

  first_name_en: "",
  middle_name_en: "",
  last_name_en: "",

  nickname_th: "",
  nickname_en: "",

  gender_id: undefined,
  marital_status_id: undefined,
  religion_id: undefined,
  nationality_id: undefined,
  country_id: undefined,


  birth_province_code: undefined,
  birth_district_code: undefined,
  birth_subdistrict_code: undefined,
  birth_postcode: "",

  birth_date: null,
  birth_place: "",
  blood_group: undefined,

  citizen_id: "",
  passport_no: "",
  passport_expire_date: null,

  employee_photo_path: null,
  employee_photo_url: null,

  position_family_id: undefined,
  position_level_id: undefined,
  position_id: undefined,
  job_id: undefined,

  /* -------------------------------------------------------
     Contact
  ------------------------------------------------------- */

  mobile_phone: "",
  home_phone: "",
  work_phone: "",

  personal_email: "",
  work_email: "",

  line_id: "",

  /* Statutory / Tax */
  tax_withholding_enabled: false,
  tax_identity_type: undefined,
  tax_identification_no: "",
  tax_filing_form_code: undefined,
  tax_resident_status: undefined,
  tax_withholding_company_id: undefined,
  statutory_effective_from: dayjs(),

  social_security_registered: false,
  social_security_no: "",
  insured_type: undefined,
  social_security_company_id: undefined,

  /* Legacy compatibility */
  tax_id: "",

  /* -------------------------------------------------------
     Organization
  ------------------------------------------------------- */

  use_tax_company_for_organization: false,

  company_id: undefined,
  branch_group_id: undefined,
  branch_id: undefined,

  department_id: undefined,
  division_id: undefined,
  unit_id: undefined,

  position_id: undefined,
  job_id: undefined,

  business_unit_id: undefined,
  cost_center_id: undefined,
  profit_center_id: undefined,

  /* -------------------------------------------------------
     Employment
  ------------------------------------------------------- */

  employment_type_id: undefined,
  employee_status_id: undefined,

  start_work_date: dayjs(),

  probation_days: 119,
  probation_end_date: dayjs().add(
    119,
    "day"
  ),
  probation_status: "probation",

  confirmation_date: null,
  termination_date: null,
  resignation_date: null,
  resignation_reason: "",
  retirement_date: null,

  status: "active",

  /* -------------------------------------------------------
     Payroll
  ------------------------------------------------------- */

  payroll_company_id: undefined,
  payroll_type_id: undefined,
  payroll_group_id: undefined,
  position_level_band_id: undefined,
  base_salary: undefined,

  payment_method_id: undefined,
  bank_id: undefined,
  bank_account_no: "",
  bank_account_name: "",
  bank_branch_name: "",

  /* -------------------------------------------------------
     Employee code
  ------------------------------------------------------- */

  employee_code_setting_id:
    undefined,

  employee_type: undefined,

  running_date: dayjs(),

  /* -------------------------------------------------------
     Account
  ------------------------------------------------------- */

  create_user_account: true,
  update_user_account: false,

  role_id: undefined,
  auth_email: "",

  account_is_active: true,

  /* -------------------------------------------------------
     Other
  ------------------------------------------------------- */

  remark: "",
};

const MASTER_ENDPOINTS = {
  companies:
    "/api/admin/companies?all=true&status=active&scope_context=ems.employees",
  statutoryCompanies:
    "/api/admin/employees/statutory-companies",
  branchGroups:
    "/api/admin/branch-groups?all=true&status=active&scope_context=ems.employees",
  branches:
    "/api/admin/branches?all=true&status=active&scope_context=ems.employees",
  departments:
    "/api/admin/departments?all=true&status=active&scope_context=ems.employees",
  branchDepartments:
    "/api/admin/branch-departments?all=true&status=active&scope_context=ems.employees",
  divisions:
    "/api/admin/divisions?all=true&status=active&scope_context=ems.employees",
  units:
    "/api/admin/units?all=true&status=active&scope_context=ems.employees",
  positions:
    "/api/admin/positions?all=true&status=active&scope_context=ems.employees",
  positionFamilies:
  "/api/admin/position-families?all=true&status=active&scope_context=ems.employees",
  positionLevels:
    "/api/admin/position-levels?all=true&status=active&scope_context=ems.employees",
  positionFamilyLevels:
    "/api/admin/position-family-levels?all=true&scope_context=ems.employees",
  unitPositions:
    "/api/admin/unit-positions?all=true&status=active&scope_context=ems.employees",
  jobs:
    "/api/admin/jobs?all=true&status=active",
  businessUnits:
    "/api/admin/business-units?all=true&status=active",
  costCenters:
    "/api/admin/cost-centers?all=true&status=active",
  profitCenters:
    "/api/admin/profit-centers?all=true&status=active",
  titles:
    "/api/admin/titles?all=true&status=active",
  genders:
    "/api/admin/genders?all=true&status=active",
  maritalStatuses:
    "/api/admin/marital-statuses?all=true&status=active",
  religions:
    "/api/admin/religions?all=true&status=active",
  nationalities:
    "/api/admin/nationalities?all=true&status=active",
  countries:
    "/api/admin/countries?all=true&status=active",
  employmentTypes:
    "/api/admin/employment-types?all=true&status=active",
  employeeStatuses:
    "/api/admin/employee-statuses?all=true&status=active",
  payrollCompanies:
    "/api/admin/payroll-companies?all=true&status=active",
  payrollTypes:
    "/api/admin/payroll-types?all=true&status=active",
  payrollGroups:
    "/api/admin/payroll-groups?all=true&status=active",
  positionLevelBands:
    "/api/admin/position-level-bands?all=true&status=active",
  banks:
    "/api/admin/banks?all=true&status=active",
  paymentMethods:
    "/api/admin/payment-methods?all=true&status=active&supports_payroll=true",
  employeeCodeSettings:
    "/api/admin/employee-code-settings?all=true&status=active&scope_context=ems.employees",
  companyStatutorySettings:
    "/api/admin/company-statutory-settings?all=true&status=active&scope_context=ems.employees",
  taxResidencyStatuses:
    "/api/admin/tax-residency-status?all=true&status=active&scope_context=ems.employees",
  ssoCategories:
    "/api/admin/sso-categories?all=true&status=active&scope_context=ems.employees",
  roles:
    "/api/admin/roles?all=true&is_active=true",
};

const LIST_MASTER_KEYS = new Set([
  "branches",
  "branchDepartments",
  "departments",
  "divisions",
  "units",
  "positionLevels",
  "employeeStatuses",
]);

function getApiMessage(
  result,
  fallback
) {
  return (
    result?.message ||
    result?.error ||
    fallback
  );
}

function cleanText(value) {
  if (
    value === undefined ||
    value === null
  ) {
    return "";
  }

  return String(value).trim();
}

function cleanNullableText(value) {
  const cleaned = cleanText(value);
  return cleaned || null;
}

function cleanNullableUuid(value) {
  return cleanNullableText(value);
}

function parseInteger(
  value,
  fallback = null
) {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  const parsed = Number(value);

  return Number.isInteger(parsed)
    ? parsed
    : fallback;
}

function parseDecimal(
  value,
  fallback = null
) {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : fallback;
}

function formatDateForApi(value) {
  if (!value) {
    return null;
  }

  if (dayjs.isDayjs(value)) {
    return value.isValid()
      ? value.format("YYYY-MM-DD")
      : null;
  }

  const parsed = dayjs(value);

  return parsed.isValid()
    ? parsed.format("YYYY-MM-DD")
    : null;
}

function toDayjs(value) {
  if (!value) {
    return null;
  }

  if (dayjs.isDayjs(value)) {
    return value.isValid()
      ? value
      : null;
  }

  const parsed = dayjs(value);

  return parsed.isValid()
    ? parsed
    : null;
}

function normalizeRows(result) {
  if (Array.isArray(result?.data)) {
    return result.data;
  }

  if (Array.isArray(result?.items)) {
    return result.items;
  }

  if (Array.isArray(result)) {
    return result;
  }

  return [];
}

function normalizeEmployeeListResponse(
  result
) {
  const rows = normalizeRows(result);

  const pagination =
    result?.pagination || {};

  return {
    rows,

    total:
      Number(pagination.total) ||
      Number(result?.total) ||
      rows.length,

    page:
      Number(pagination.page) || 1,

    pageSize:
      Number(pagination.pageSize) ||
      DEFAULT_PAGE_SIZE,

    totalPages:
      Number(
        pagination.totalPages
      ) || 1,

    summary:
      result?.meta?.summary ||
      result?.summary ||
      null,
  };
}

function getUserAccount(record) {
  if (
    Array.isArray(
      record?.user_accounts
    )
  ) {
    return (
      record.user_accounts[0] ||
      null
    );
  }

  return (
    record?.user_accounts ||
    null
  );
}

function getRoleFromRecord(record) {
  const account =
    getUserAccount(record);

  if (!account) {
    return null;
  }

  return (
    account.roles ||
    account.role ||
    null
  );
}

function createEmployeeFormValues(record) {
  const account =
    getUserAccount(record);

  const role =
    getRoleFromRecord(record);

  const values = {
    /* -----------------------------------------------------
       Personal
    ----------------------------------------------------- */

    title_id:
      record.title_id ||
      undefined,

    first_name_th:
      record.first_name_th || "",

    middle_name_th:
      record.middle_name_th || "",

    last_name_th:
      record.last_name_th || "",

    first_name_en:
      record.first_name_en || "",

    middle_name_en:
      record.middle_name_en || "",

    last_name_en:
      record.last_name_en || "",

    nickname_th:
      record.nickname_th ||
      record.nick_name ||
      "",

    nickname_en:
      record.nickname_en || "",

    gender_id:
      record.gender_id ||
      undefined,

    marital_status_id:
      record.marital_status_id ||
      undefined,

    religion_id:
      record.religion_id ||
      undefined,

    nationality_id:
      record.nationality_id ||
      undefined,

    country_id:
      record.country_id ||
      undefined,

    birth_date:
      toDayjs(record.birth_date),

    birth_province_code:
      record.birth_province_code
        ? String(
            record.birth_province_code
          )
        : undefined,

    birth_district_code:
      record.birth_district_code
        ? String(
            record.birth_district_code
          )
        : undefined,

    birth_subdistrict_code:
      record.birth_subdistrict_code
        ? String(
            record.birth_subdistrict_code
          )
        : undefined,

    birth_postcode:
      record.birth_postcode || "",

    birth_place:
      record.birth_place || "",

    blood_group:
      record.blood_group ||
      undefined,

    citizen_id:
      record.citizen_id || "",

    passport_no:
      record.passport_no || "",

    passport_expire_date:
      toDayjs(
        record.passport_expire_date
      ),

    employee_photo_path:
      record.employee_photo_path ||
      null,

    employee_photo_url:
      record.employee_photo_url ||
      null,


    /* -----------------------------------------------------
       Contact
    ----------------------------------------------------- */

    mobile_phone:
      record.mobile_phone ||
      record.phone ||
      "",

    home_phone:
      record.home_phone || "",

    work_phone:
      record.work_phone || "",

    personal_email:
      record.personal_email || "",

    work_email:
      record.work_email ||
      record.email ||
      "",

    line_id:
      record.line_id || "",

    /*
     * Statutory fields are editable only during Create in this Wizard.
     * Existing employee statutory history is managed at
     * /admin/employee-statutory-profiles.
     */
    /*
     * Edit / View ใช้ Personal Identity เป็น Source of Truth
     * เพื่อให้หน้า "ข้อมูลติดต่อ / ภาษี" แสดงค่าอัตโนมัติ
     * แม้พนักงานรายนั้นยังไม่มี Statutory Profile
     */
    tax_withholding_enabled:
      false,

    tax_identity_type:
      record.citizen_id
        ? "citizen_id"
        : record.passport_no
          ? "passport"
          : record.tax_id
            ? "tax_id"
            : undefined,

    tax_identification_no:
      record.citizen_id ||
      record.passport_no ||
      record.tax_id ||
      "",

    tax_filing_form_code:
      undefined,

    tax_resident_status:
      undefined,

    tax_withholding_company_id:
      undefined,

    statutory_effective_from:
      toDayjs(
        record.start_work_date ||
          record.hire_date
      ) || dayjs(),

    social_security_registered:
      Boolean(
        record.social_security_no
      ),

    social_security_no:
      record.social_security_no ||
      "",

    insured_type:
      undefined,

    social_security_company_id:
      undefined,

    /* Legacy compatibility */
    tax_id:
      record.tax_id || "",

    /* -----------------------------------------------------
       Organization
    ----------------------------------------------------- */

    use_tax_company_for_organization: false,

    company_id:
      record.company_id ||
      undefined,

    branch_group_id:
      record.branch_group_id ||
      undefined,

    branch_id:
      record.branch_id ||
      undefined,

    department_id:
      record.department_id ||
      undefined,

    division_id:
      record.division_id ||
      undefined,

    unit_id:
      record.unit_id ||
      undefined,

    position_id:
      record.position_id ||
      undefined,

    position_family_id:
      record.position_family_id ||
      record.positions
        ?.position_family_id ||
      undefined,

    position_level_id:
      record.position_level_id ||
      undefined,

    job_id:
      record.job_id ||
      undefined,

    business_unit_id:
      record.business_unit_id ||
      undefined,

    cost_center_id:
      record.cost_center_id ||
      undefined,

    profit_center_id:
      record.profit_center_id ||
      undefined,

    /* -----------------------------------------------------
       Employment
    ----------------------------------------------------- */

    employment_type_id:
      record.employment_type_id ||
      undefined,

    employee_status_id:
      record.employee_status_id ||
      undefined,

    start_work_date:
      toDayjs(
        record.start_work_date ||
          record.hire_date
      ),

    probation_days:
      parseInteger(
        record.probation_days,
        null
      ),

    probation_end_date:
      toDayjs(
        record.probation_end_date
      ),

    probation_status:
      record.probation_status ||
      "probation",

    confirmation_date:
      toDayjs(
        record.confirmation_date
      ),

    termination_date:
      toDayjs(
        record.termination_date
      ),

    resignation_date:
      toDayjs(
        record.resignation_date
      ),

    resignation_reason:
      record.resignation_reason || "",

    retirement_date:
      toDayjs(
        record.retirement_date
      ),

    status:
      record.status ||
      "active",

    /* -----------------------------------------------------
       Payroll
    ----------------------------------------------------- */

    payroll_company_id:
      record.payroll_company_id ||
      undefined,

    payroll_type_id:
      record.payroll_type_id ||
      undefined,

    payroll_group_id:
      record.payroll_group_id ||
      undefined,

    position_level_band_id:
      record.position_level_band_id ||
      undefined,

    base_salary:
      record.base_salary ??
      record.employee_compensations?.[0]
        ?.base_salary ??
      undefined,

    /*
     * บัญชีธนาคารแก้ไขผ่านหน้า employee-bank-accounts
     * ไม่ดึงมาแก้ใน Employee Wizard หลังสร้างแล้ว
     */
    payment_method_id:
      undefined,

    bank_id:
      undefined,

    bank_account_no:
      "",

    bank_account_name:
      "",

    bank_branch_name:
      "",

    /* -----------------------------------------------------
       Employee code

       ตอน Edit ไม่ Generate ใหม่
    ----------------------------------------------------- */

    employee_code_setting_id:
      undefined,

    employee_type:
      undefined,

    running_date:
      null,

    /* -----------------------------------------------------
       User Account
    ----------------------------------------------------- */

    create_user_account:
      false,

    update_user_account:
      false,

    role_id:
      account?.role_id ||
      role?.id ||
      undefined,

    auth_email:
      record.work_email ||
      record.personal_email ||
      "",

    account_is_active:
      account?.is_active ??
      true,

    /* -----------------------------------------------------
       Other
    ----------------------------------------------------- */

    remark:
      record.remark || "",
  };

  return values;
}

const TAX_WITHHOLDING_STEP_FIELDS =
  new Set([
    "tax_filing_form_code",
    "tax_resident_status",
    "tax_withholding_company_id",
    "statutory_effective_from",
  ]);

const SOCIAL_SECURITY_STEP_FIELDS =
  new Set([
    "social_security_no",
    "insured_type",
    "social_security_company_id",
  ]);

function getEmployeeStepFieldsForValidation(
  step,
  form
) {
  const fields =
    EMPLOYEE_STEP_FIELDS[
      step
    ] || [];

  if (Number(step) !== 1) {
    return fields;
  }

  const taxWithholdingEnabled =
    Boolean(
      form.getFieldValue(
        "tax_withholding_enabled"
      )
    );

  const socialSecurityRegistered =
    Boolean(
      form.getFieldValue(
        "social_security_registered"
      )
    );

  return fields.filter(
    (fieldName) => {
      if (
        !taxWithholdingEnabled &&
        TAX_WITHHOLDING_STEP_FIELDS.has(
          fieldName
        )
      ) {
        return false;
      }

      if (
        !socialSecurityRegistered &&
        SOCIAL_SECURITY_STEP_FIELDS.has(
          fieldName
        )
      ) {
        return false;
      }

      return true;
    }
  );
}

function resolveEmployeeIdentity(
  values = {}
) {
  const citizenId =
    cleanNullableText(
      values.citizen_id
    );

  const passportNo =
    cleanNullableText(
      values.passport_no
    );

  /*
   * Personal Identity เป็น Source of Truth
   *
   * 1) ถ้ามี Citizen ID ใช้ Citizen ID
   * 2) ถ้าไม่มี Citizen ID แต่มี Passport ใช้ Passport
   * 3) ถ้าไม่มีทั้งสองอย่าง ค่อยใช้ Tax ID ที่ HR ระบุเอง
   *
   * ห้าม fallback เป็น citizen_id เฉย ๆ
   * เพราะพนักงานต่างชาติอาจมีเฉพาะ Passport
   */
  if (citizenId) {
    return {
      type: "citizen_id",
      value: citizenId,
    };
  }

  if (passportNo) {
    return {
      type: "passport",
      value: passportNo,
    };
  }

  const selectedType =
    cleanText(
      values.tax_identity_type
    );

  const taxId =
    cleanNullableText(
      values.tax_identification_no
    );

  if (
    selectedType === "tax_id" &&
    taxId
  ) {
    return {
      type: "tax_id",
      value: taxId,
    };
  }

  return {
    type: null,
    value: null,
  };
}

function resolveTaxIdentificationNo(
  values = {}
) {
  return resolveEmployeeIdentity(
    values
  ).value;
}

function hasInitialStatutoryFormData(
  values = {}
) {
  /*
   * สร้าง employee_statutory_profiles เฉพาะเมื่อ HR
   * เปิดการนำส่งภาษี หรือขึ้นทะเบียนประกันสังคมจริง
   *
   * Citizen ID / Passport เป็น Personal Identity
   * ไม่ควรทำให้เกิด Statutory Profile โดยอัตโนมัติ
   */
  return Boolean(
    values.tax_withholding_enabled ||
    values.social_security_registered
  );
}

function buildEmployeeStatutoryPayload(
  values
) {
  const taxWithholdingEnabled =
    Boolean(
      values.tax_withholding_enabled
    );

  const socialRegistered =
    Boolean(
      values.social_security_registered
    );

  const identity =
    resolveEmployeeIdentity(
      values
    );

  return {
    /*
     * Identity ยังแนบไปกับ Statutory Profile ได้
     * ในกรณี SSO-only เพื่ออ้างอิงตัวบุคคล
     * แต่จะไม่ถือว่าเปิด Tax Withholding
     * หากไม่มีข้อมูลกลุ่มภาษีด้านล่าง
     */
    tax_identity_type:
      identity.type,

    tax_identification_no:
      identity.value,

    tax_filing_form_code:
      taxWithholdingEnabled
        ? cleanNullableText(
            values.tax_filing_form_code
          )
        : null,

    tax_resident_status:
      taxWithholdingEnabled
        ? cleanNullableText(
            values.tax_resident_status
          )
        : null,

    tax_withholding_company_id:
      taxWithholdingEnabled
        ? cleanNullableUuid(
            values.tax_withholding_company_id
          )
        : null,

    social_security_registered:
      socialRegistered,

    social_security_no:
      socialRegistered
        ? cleanNullableText(
            values.social_security_no
          )
        : null,

    insured_type:
      socialRegistered
        ? cleanNullableText(
            values.insured_type
          )
        : null,

    social_security_company_id:
      socialRegistered
        ? cleanNullableUuid(
            values.social_security_company_id
          )
        : null,

    effective_from:
      formatDateForApi(
        values.statutory_effective_from ||
          values.start_work_date
      ),

    effective_to: null,
    status: "active",
    remark: null,
  };
}

function buildEmployeePayload(values,{
    mode,
    selectedRecord,
  }
) {
  const isCreate =
    mode === "create";

  return {
    /* -----------------------------------------------------
       Personal
    ----------------------------------------------------- */

    title_id:
      cleanNullableUuid(
        values.title_id
      ),

    first_name_th:
      cleanText(
        values.first_name_th
      ),

    middle_name_th:
      cleanNullableText(
        values.middle_name_th
      ),

    last_name_th:
      cleanText(
        values.last_name_th
      ),

    first_name_en:
      cleanNullableText(
        values.first_name_en
      ),

    middle_name_en:
      cleanNullableText(
        values.middle_name_en
      ),

    last_name_en:
      cleanNullableText(
        values.last_name_en
      ),

    nickname_th:
      cleanNullableText(
        values.nickname_th
      ),

    nickname_en:
      cleanNullableText(
        values.nickname_en
      ),

    gender_id:
      cleanNullableUuid(
        values.gender_id
      ),

    marital_status_id:
      cleanNullableUuid(
        values.marital_status_id
      ),

    religion_id:
      cleanNullableUuid(
        values.religion_id
      ),

    nationality_id:
      cleanNullableUuid(
        values.nationality_id
      ),

    country_id:
      cleanNullableUuid(
        values.country_id
      ),

    birth_date:
      formatDateForApi(
        values.birth_date
      ),

    birth_place:
      cleanNullableText(
        values.birth_place
      ),

    blood_group:
      cleanNullableText(
        values.blood_group
      ),

    citizen_id:
      cleanNullableText(
        values.citizen_id
      ),

    passport_no:
      cleanNullableText(
        values.passport_no
      ),

    passport_expire_date:
      formatDateForApi(
        values.passport_expire_date
      ),

    employee_photo_path:
      cleanNullableText(
        values.employee_photo_path
      ),

    employee_photo_url:
      cleanNullableText(
        values.employee_photo_url
      ),

    birth_province_code:
      cleanNullableText(
        values.birth_province_code
      ),

    birth_district_code:
      cleanNullableText(
        values.birth_district_code
      ),

    birth_subdistrict_code:
      cleanNullableText(
        values.birth_subdistrict_code
      ),

    birth_postcode:
      cleanNullableText(
        values.birth_postcode
      ),


    /* -----------------------------------------------------
       Contact
    ----------------------------------------------------- */

    mobile_phone:
      cleanNullableText(
        values.mobile_phone
      ),

    home_phone:
      cleanNullableText(
        values.home_phone
      ),

    work_phone:
      cleanNullableText(
        values.work_phone
      ),

    personal_email:
      cleanNullableText(
        values.personal_email
      ),

    work_email:
      cleanNullableText(
        values.work_email
      ),

    line_id:
      cleanNullableText(
        values.line_id
      ),

    /*
     * Legacy compatibility:
     * employees.tax_id mirrors the selected Tax Identity.
     * The statutory source of truth is employee_statutory_profiles.
     */
    tax_id:
      isCreate
        ? resolveTaxIdentificationNo(
            values
          )
        : cleanNullableText(
            selectedRecord?.tax_id
          ),

    social_security_no:
      isCreate
        ? Boolean(
            values.social_security_registered
          )
          ? cleanNullableText(
              values.social_security_no
            )
          : null
        : cleanNullableText(
            selectedRecord
              ?.social_security_no
          ),

    /*
     * ส่ง Statutory เข้า /api/admin/employees พร้อม Employee
     * เพื่อให้ Backend บันทึก Employee + Tax/SSO เป็นชุดเดียวกัน
     * เฉพาะ Create เท่านั้น
     * Edit ใช้ /admin/employee-statutory-profiles เพื่อรักษา Effective History
     */
    ...(isCreate &&
    hasInitialStatutoryFormData(
      values
    )
      ? buildEmployeeStatutoryPayload(
          values
        )
      : {}),

    /* -----------------------------------------------------
       Organization
    ----------------------------------------------------- */

    company_id:
      cleanNullableUuid(
        values.company_id
      ),

    branch_group_id:
      cleanNullableUuid(
        values.branch_group_id
      ),

    branch_id:
      cleanNullableUuid(
        values.branch_id
      ),

    department_id:
      cleanNullableUuid(
        values.department_id
      ),

    division_id:
      cleanNullableUuid(
        values.division_id
      ),

    unit_id:
      cleanNullableUuid(
        values.unit_id
      ),

    position_id:
      cleanNullableUuid(
        values.position_id
      ),
    
    position_family_id:
      cleanNullableUuid(
        values.position_family_id
      ),

    position_level_id:
      cleanNullableUuid(
        values.position_level_id
      ),

    job_id:
      cleanNullableUuid(
        values.job_id
      ),

    business_unit_id:
      cleanNullableUuid(
        values.business_unit_id
      ),

    cost_center_id:
      cleanNullableUuid(
        values.cost_center_id
      ),

    profit_center_id:
      cleanNullableUuid(
        values.profit_center_id
      ),

    /* -----------------------------------------------------
       Employment
    ----------------------------------------------------- */

    employment_type_id:
      cleanNullableUuid(
        values.employment_type_id
      ),

    employee_status_id:
      cleanNullableUuid(
        values.employee_status_id
      ),

    start_work_date:
      formatDateForApi(
        values.start_work_date
      ),

    probation_days:
      parseInteger(
        values.probation_days,
        null
      ),

    probation_end_date:
      formatDateForApi(
        values.probation_end_date
      ),

    probation_status:
      cleanNullableText(
        values.probation_status
      ) || "probation",

    confirmation_date:
      formatDateForApi(
        values.confirmation_date
      ),

    termination_date:
      formatDateForApi(
        values.termination_date
      ),

    resignation_date:
      formatDateForApi(
        values.resignation_date
      ),

    resignation_reason:
      cleanNullableText(values.resignation_reason),

    retirement_date:
      formatDateForApi(
        values.retirement_date
      ),

    status:
      cleanText(values.status) ||
      "active",

    /* -----------------------------------------------------
       Payroll
    ----------------------------------------------------- */

    payroll_company_id:
      cleanNullableUuid(
        values.payroll_company_id
      ),

    payroll_type_id:
      cleanNullableUuid(
        values.payroll_type_id
      ),

    payroll_group_id:
      cleanNullableUuid(
        values.payroll_group_id
      ),

    position_level_band_id:
      cleanNullableUuid(
        values.position_level_band_id
      ),

    base_salary:
      isCreate
        ? parseDecimal(
            values.base_salary
          )
        : undefined,

    /* -----------------------------------------------------
       Initial Bank Account

       ไม่บันทึกลง employees
       API จะนำไป insert employee_bank_accounts
    ----------------------------------------------------- */

    payment_method_id:
      isCreate
        ? cleanNullableUuid(
            values.payment_method_id
          )
        : undefined,

    bank_id:
      isCreate
        ? cleanNullableUuid(
            values.bank_id
          )
        : undefined,

    bank_account_no:
      isCreate
        ? String(
            values.bank_account_no ||
              ""
          )
            .replace(/\D/g, "")
            .trim() || null
        : undefined,

    bank_account_name:
      isCreate
        ? cleanNullableText(
            [
              values.first_name_th,
              values.middle_name_th,
              values.last_name_th,
            ]
              .filter(Boolean)
              .join(" ") ||
              [
                values.first_name_en,
                values.middle_name_en,
                values.last_name_en,
              ]
                .filter(Boolean)
                .join(" ")
          )
        : undefined,

    bank_branch_name:
      isCreate
        ? cleanNullableText(
            values.bank_branch_name
          )
        : undefined,

    /* -----------------------------------------------------
       Employee code
    ----------------------------------------------------- */

    employee_code_setting_id:
      isCreate
        ? cleanNullableUuid(
            values.employee_code_setting_id
          )
        : undefined,

    employee_type:
      isCreate
        ? cleanNullableText(
            values.employee_type
          )
        : undefined,

    running_date:
      isCreate
        ? formatDateForApi(
            values.running_date ||
              values.start_work_date
          )
        : undefined,

    /* -----------------------------------------------------
       User Account
    ----------------------------------------------------- */

    create_user_account:
      isCreate
        ? Boolean(
            values.create_user_account
          )
        : undefined,

    update_user_account:
      !isCreate
        ? Boolean(
            values.update_user_account
          )
        : undefined,

    role_id:
      cleanNullableUuid(
        values.role_id
      ),

    auth_email:
      cleanNullableText(
        values.auth_email
      ),

    account_is_active:
      Boolean(
        values.account_is_active
      ),

    /* -----------------------------------------------------
       Other
    ----------------------------------------------------- */

    remark:
      cleanNullableText(
        values.remark
      ),

    /*
      employee_code ไม่ถูกส่งตอนแก้ไข
      API จะรักษารหัสเดิมไว้
    */

    employee_code:
      isCreate
        ? undefined
        : selectedRecord
            ?.employee_code,
  };
}

export default function EmployeesPage() {
  const pathname = usePathname();
  const isListPage = pathname === "/admin/employees/list";

  /* =========================================================
     Permission + Employee Scope
  ========================================================= */
  const {user, loadingUser:authLoading,

    /* Permission */
    canView,
    canCreate,
    canEdit,
    canDelete,

    /* Scope */
    hasAllScope,

    accessibleCompanyIds,
    accessibleBranchGroupIds,
    accessibleBranchIds,
    accessibleDepartmentIds,
    accessibleDivisionIds,
    accessibleUnitIds,
  } =
    useScopedPermissions(
      "ems.employees",
      {
        scopeType:
          "employee",
      }
    );
  
  /* ========================================================
    End Scope
  ========================================================== */  
  const [form] = Form.useForm();

  const [employees,setEmployees,] = useState([]);

  /*
   * หน้า Employee ใช้ข้อมูล/Permission ชุดเดิม
   * แต่สามารถสลับการแสดงผลได้ 2 มุมมอง
   * - list      = ตารางรายชื่อเดิม
   * - structure = พนักงานตามโครงสร้างองค์กร
   */
  const [
    employeeView,
    setEmployeeView,
  ] = useState("list");

  const [
    structureEmployees,
    setStructureEmployees,
  ] = useState([]);

  const [
    structureLoading,
    setStructureLoading,
  ] = useState(false);

  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    resigned: 0,
    probation: 0,
    regular: 0,
  });

  const [page, setPage] =useState(1);
  const pageSize = DEFAULT_PAGE_SIZE;
  const [total, setTotal] =useState(0);

  /* =======================================================
     MASTER DATA
  ======================================================= */

  const [ masterData,setMasterData,] = useState({
    companies: [],
    // Tax / SSO Company ไม่ Scope
    statutoryCompanies: [],
    branchGroups: [],
    branches: [],
    departments: [],
    branchDepartments: [],
    divisions: [],
    units: [],
    positions: [],
    unitPositions: [],
    jobs: [],
    businessUnits: [],
    costCenters: [],
    profitCenters: [],

    titles: [],
    genders: [],
    maritalStatuses: [],
    religions: [],
    nationalities: [],
    countries: [],

    employmentTypes: [],
    employeeStatuses: [],

    payrollCompanies: [],
    payrollTypes: [],
    payrollGroups: [],
    positionLevelBands: [],
    banks: [],
    paymentMethods: [],

    employeeCodeSettings: [],
    companyStatutorySettings: [],
    taxResidencyStatuses: [],
    ssoCategories: [],
    roles: [],
    positionFamilies: [],
    positionLevels: [],
    positionFamilyLevels: [],
  });

  /* =======================================================
     CURRENT USER SCOPED MASTER DATA

     Frontend ใช้เพื่อ UX เท่านั้น
     Backend /api/admin/employees ยังเป็นตัว enforce จริง
  ======================================================= */

  /*
   * Master APIs ถูกกรองด้วย Current User + ems.employees.view
   * ที่ Backend แล้ว จึงไม่ filter Scope ซ้ำฝั่ง Frontend
   * เพื่อไม่ให้ Company/Group/Branch ที่เป็น parent ซ้ำซ้อน
   * มาบีบข้อมูลจนกลายเป็น 0 อีกครั้ง
   */
  const scopedMasterData = masterData;

  /* =======================================================
     FILTERS
  ======================================================= */

  const [search, setSearch] = useState("");
  const [debouncedSearch,setDebouncedSearch,] = useState("");

  const [companyId,setCompanyId,] = useState("");
  const [branchGroupId,setBranchGroupId,] = useState("");
  const [branchId,setBranchId,] = useState("");
  const [departmentId,setDepartmentId,] = useState("");
  const [divisionId,setDivisionId] = useState("");
  const [unitId,setUnitId] = useState("");
  const [positionLevelId,setPositionLevelId] = useState("");
  const [employeeStatusId,setEmployeeStatusId,] = useState("");
  const [startWorkDateFrom,setStartWorkDateFrom] = useState("");
  const [startWorkDateTo,setStartWorkDateTo] = useState("");
  const [employmentTypeId,setEmploymentTypeId,] = useState("");
  const [status, setStatus] =useState("");
  const [hasUserAccount,setHasUserAccount,] = useState("");
  const [loading, setLoading] = useState(false);
  const [masterLoading,setMasterLoading,] = useState(false);
  const [saving, setSaving] =useState(false);
  const [deletingId,setDeletingId,] = useState(null);
  const [uploadLoading,setUploadLoading,] = useState(false);
  const [exporting,setExporting,] = useState(false);
  const [modalOpen,setModalOpen,] = useState(false);
  const [modalMode,setModalMode,] = useState("create");
  const [selectedRecord,setSelectedRecord,] = useState(null);
  const [currentStep,setCurrentStep] = useState(0);
  const modalDisabled = modalMode === "view";

  const modalTitle = useMemo(() => {
    if (modalMode === "view") {
      return "รายละเอียดพนักงาน";
    }
    if (modalMode === "edit") {
      return "แก้ไขข้อมูลพนักงาน";
    }
    return "เพิ่มพนักงาน";
  }, [modalMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(
        search.trim()
      );

      setPage(1);
    }, 400);

    return () => {
      clearTimeout(timer);
    };
  }, [search]);

  const fetchMasterEndpoint = useCallback(
      async (
        key,
        endpoint
      ) => {
        try {
          const response = await fetch(
            endpoint,
            {
              method: "GET",
              cache: "no-store",
            }
          );

          const result =
            await response.json();

          if (!response.ok) {
            console.error(
              `fetchMasterEndpoint ${key} error:`,
              {
                status: response.status,
                endpoint,
                result,
              }
            );

            return {
              key,
              rows: [],
              error: getApiMessage(
                result,
                `ไม่สามารถโหลดข้อมูล ${key} ได้`
              ),
            };
          }

          return {
            key,
            rows:
              normalizeRows(result),
            error: null,
          };
        } catch (error) {
          console.error(
            `fetchMasterEndpoint ${key} exception:`,
            error
          );

          return {
            key,
            rows: [],
            error:
              error?.message ||
              `ไม่สามารถโหลดข้อมูล ${key} ได้`,
          };
        }
      },
      []
    );

  const fetchMasterData =
    useCallback(async () => {
      if (!canView || !isListPage) {
        return;
      }

      setMasterLoading(true);

      try {
        const entries = Object.entries(MASTER_ENDPOINTS).filter(
          ([key]) => !isListPage || LIST_MASTER_KEYS.has(key),
        );

        const results =
          await Promise.all(
            entries.map(
              ([key, endpoint]) =>
                fetchMasterEndpoint(
                  key,
                  endpoint
                )
            )
          );

        const nextData = {};

        const errors = [];

        for (const result of results) {
          nextData[result.key] =
            result.rows;

          if (result.error) {
            errors.push(
              result.error
            );
          }
        }

        setMasterData(
          (current) => ({
            ...current,
            ...nextData,
          })
        );

        if (errors.length > 0) {
          console.warn(
            "Some employee master data could not be loaded:",
            errors
          );

          message.warning(
            "ข้อมูล Master บางส่วนโหลดไม่สำเร็จ กรุณาตรวจสอบ API ที่เกี่ยวข้อง"
          );
        }
      } catch (error) {
        console.error(
          "fetchMasterData exception:",
          error
        );

        message.error(
          error?.message ||
            "ไม่สามารถโหลดข้อมูล Master ได้"
        );
      } finally {
        setMasterLoading(false);
      }
    }, [
      canView,
      fetchMasterEndpoint,
      isListPage,
    ]);

  const fetchEmployees =
    useCallback(async () => {
      if (!canView) {
        return;
      }

      setLoading(true);

      try {
        const params =
          new URLSearchParams();

        params.set(
          "page",
          String(page)
        );

        params.set(
          "pageSize",
          String(pageSize)
        );

        params.set("include_summary", isListPage ? "false" : "true");
        if (isListPage) params.set("list_view", "true");
        else params.set("summary_only", "true");

        params.set(
          "exclude_employee_codes",
          "9999999"
        );

        if (debouncedSearch) {
          params.set(
            "search",
            debouncedSearch
          );
        }

        if (companyId) {
          params.set(
            "company_id",
            companyId
          );
        }

        if (branchGroupId) {
          params.set(
            "branch_group_id",
            branchGroupId
          );
        }

        if (branchId) {
          params.set(
            "branch_id",
            branchId
          );
        }

        if (departmentId) {
          params.set(
            "department_id",
            departmentId
          );
        }

        if (divisionId) params.set("division_id", divisionId);
        if (unitId) params.set("unit_id", unitId);
        if (positionLevelId) params.set("position_level_id", positionLevelId);

        if (employeeStatusId) {
          params.set(
            "employee_status_id",
            employeeStatusId
          );
        }

        if (employmentTypeId) {
          params.set(
            "employment_type_id",
            employmentTypeId
          );
        }

        if (status) {
          params.set(
            "status",
            status
          );
        }

        if (hasUserAccount) {
          params.set(
            "has_user_account",
            hasUserAccount
          );
        }

        if (startWorkDateFrom) params.set("start_work_date_from", startWorkDateFrom);
        if (startWorkDateTo) params.set("start_work_date_to", startWorkDateTo);

        const response = await fetch(
          `/api/admin/employees?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );

        const result =
          await response.json();

        if (!response.ok) {
          message.error(
            getApiMessage(
              result,
              "ไม่สามารถโหลดข้อมูลพนักงานได้"
            )
          );

          setEmployees([]);
          setTotal(0);

          return;
        }

        const normalized =
          normalizeEmployeeListResponse(
            result
          );

        setEmployees(
          normalized.rows
        );

        setTotal(
          normalized.total
        );

        if (normalized.summary) {
          setSummary({
            total:
              Number(
                normalized.summary
                  .total
              ) || 0,

            active:
              Number(
                normalized.summary
                  .active
              ) || 0,

            inactive:
              Number(
                normalized.summary
                  .inactive
              ) || 0,

            resigned:
              Number(
                normalized.summary
                  .resigned
              ) || 0,

            probation:
              Number(
                normalized.summary
                  .probation
              ) || 0,
            regular:
              Number(
                normalized.summary
                  .regular
              ) || 0,
          });
        } else {
          setSummary({
            total:
              normalized.total,

            active:
              normalized.rows.filter(
                (item) =>
                  item.status ===
                  "active"
              ).length,

            inactive:
              normalized.rows.filter(
                (item) =>
                  item.status ===
                  "inactive"
              ).length,

            resigned:
              normalized.rows.filter(
                (item) =>
                  item.status ===
                  "resigned"
              ).length,

            probation:
              normalized.rows.filter(
                (item) =>
                  item.probation_status ===
                  "probation"
              ).length,
            regular:
              normalized.rows.filter(
                (item) =>
                  String(item.employee_statuses?.status_code || item.status_code || "").toUpperCase() === "ACTIVE"
              ).length,
          });
        }

        const totalPages = Math.max(
          Math.ceil(
            normalized.total /
              pageSize
          ),
          1
        );

        if (page > totalPages) {
          setPage(totalPages);
        }
      } catch (error) {
        console.error(
          "fetchEmployees exception:",
          error
        );

        setEmployees([]);
        setTotal(0);

        message.error(
          error?.message ||
            "ไม่สามารถโหลดข้อมูลพนักงานได้"
        );
      } finally {
        setLoading(false);
      }
    }, [
      canView,
      page,
      pageSize,
      debouncedSearch,
      companyId,
      branchGroupId,
      branchId,
      departmentId,
      divisionId,
      unitId,
      positionLevelId,
      employeeStatusId,
      startWorkDateFrom,
      startWorkDateTo,
      employmentTypeId,
      status,
      hasUserAccount,
      isListPage,
    ]);

  /*
   * โหลดข้อมูลทั้งหมดเฉพาะตอนเปิดมุมมองโครงสร้าง
   *
   * ใช้ Endpoint เดิม + Permission/Scope เดิมของ employees
   * และส่ง Filter ชุดเดียวกับตารางรายชื่อ
   * จึงไม่เปลี่ยน Business Logic ของ Employee API
   */
  const fetchStructureEmployees =
    useCallback(async () => {
      if (
        !canView ||
        employeeView !==
          "structure"
      ) {
        return;
      }

      setStructureLoading(true);

      try {
        const params =
          new URLSearchParams();

        params.set(
          "all",
          "true"
        );

        if (debouncedSearch) {
          params.set(
            "search",
            debouncedSearch
          );
        }

        if (companyId) {
          params.set(
            "company_id",
            companyId
          );
        }

        if (branchGroupId) {
          params.set(
            "branch_group_id",
            branchGroupId
          );
        }

        if (branchId) {
          params.set(
            "branch_id",
            branchId
          );
        }

        if (departmentId) {
          params.set(
            "department_id",
            departmentId
          );
        }

        if (employeeStatusId) {
          params.set(
            "employee_status_id",
            employeeStatusId
          );
        }

        if (employmentTypeId) {
          params.set(
            "employment_type_id",
            employmentTypeId
          );
        }

        if (status) {
          params.set(
            "status",
            status
          );
        }

        if (hasUserAccount) {
          params.set(
            "has_user_account",
            hasUserAccount
          );
        }

        if (startWorkDateFrom) params.set("start_work_date_from", startWorkDateFrom);
        if (startWorkDateTo) params.set("start_work_date_to", startWorkDateTo);

        const response =
          await fetch(
            `/api/admin/employees?${params.toString()}`,
            {
              method:
                "GET",

              cache:
                "no-store",
            }
          );

        let result = null;

        try {
          result =
            await response.json();
        } catch {
          result = null;
        }

        if (!response.ok) {
          message.error(
            getApiMessage(
              result,
              "ไม่สามารถโหลดมุมมองโครงสร้างองค์กรได้"
            )
          );

          setStructureEmployees(
            []
          );

          return;
        }

        setStructureEmployees(
          normalizeRows(
            result
          )
        );
      } catch (error) {
        console.error(
          "fetchStructureEmployees exception:",
          error
        );

        setStructureEmployees(
          []
        );

        message.error(
          error?.message ||
            "ไม่สามารถโหลดมุมมองโครงสร้างองค์กรได้"
        );
      } finally {
        setStructureLoading(
          false
        );
      }
    }, [
      canView,
      employeeView,
      debouncedSearch,
      companyId,
      branchGroupId,
      branchId,
      departmentId,
      employeeStatusId,
      startWorkDateFrom,
      startWorkDateTo,
      employmentTypeId,
      status,
      hasUserAccount,
    ]);

  useEffect(() => {
    if (
      authLoading ||
      !user ||
      !canView
    ) {
      return;
    }

    if (!isListPage) return;

    const timer = setTimeout(() => {
      void fetchMasterData();
    }, 0);

    return () => clearTimeout(timer);
  }, [
    authLoading,
    user,
    canView,
    isListPage,
    fetchMasterData,
  ]);

  useEffect(() => {
    if (
      authLoading ||
      !user ||
      !canView
    ) {
      return;
    }

    const timer = setTimeout(() => {
      void fetchEmployees();
    }, 0);

    return () => clearTimeout(timer);
  }, [
    authLoading,
    user,
    canView,
    fetchEmployees,
  ]);

  useEffect(() => {
    if (
      authLoading ||
      !user ||
      !canView ||
      employeeView !==
        "structure"
    ) {
      return;
    }

    const timer = setTimeout(() => {
      void fetchStructureEmployees();
    }, 0);

    return () => clearTimeout(timer);
  }, [
    authLoading,
    user,
    canView,
    employeeView,
    fetchStructureEmployees,
  ]);

  const createRouter = useRouter();
  const handleCreate =
    useCallback(() => {
      if (!canCreate) {
        message.warning(
          "คุณไม่มีสิทธิ์เพิ่มพนักงาน"
        );

        return;
      }

      createRouter.push("/admin/employees/list/new");
    }, [
      canCreate,
      createRouter,
    ]);

  useEffect(() => {
    window.addEventListener("employee:create", handleCreate);
    return () => window.removeEventListener("employee:create", handleCreate);
  }, [handleCreate]);

  const handleView = useCallback( (record) => {
    if (!canView) {
      message.warning("คุณไม่มีสิทธิ์ดูข้อมูลพนักงานรายนี้");
      return;
    }
      setSelectedRecord(record);
      setModalMode("view");
      setCurrentStep(0);
      form.resetFields();
      form.setFieldsValue(createEmployeeFormValues(record)
      );
      setModalOpen(true);
    },
    [canView,form,]
  );

  const handleEdit = useCallback((record) => {
    if (!canEdit) {
      message.warning(
        "คุณไม่มีสิทธิ์แก้ไขข้อมูลพนักงานรายนี้"
      );
      return;
    }
    createRouter.push(`/admin/employees/list/${encodeURIComponent(record.id)}/edit`);
    },
    [canEdit, createRouter]
  );

  const handleEditFromView = useCallback(() => {
    if (!selectedRecord || !canEdit) {
      message.warning("คุณไม่มีสิทธิ์แก้ไขข้อมูลพนักงานรายนี้");
      return;
    }
    setModalMode("edit");
  }, [selectedRecord,canEdit,]);

  const handleCloseModal =
    useCallback(() => {
      if (saving) {
        return;
      }

      setModalOpen(false);
      setSelectedRecord(null);
      setModalMode("create");
      setCurrentStep(0);

      form.resetFields();
    }, [
      saving,
      form,
    ]);

  const handlePreviousStep =
    useCallback(() => {
      setCurrentStep(
        (current) =>
          Math.max(
            current - 1,
            0
          )
      );
    }, []);

  const handleNextStep = useCallback(async () => {
      try {
        const fields =
          getEmployeeStepFieldsForValidation(
            currentStep,
            form
          );

        await form.validateFields(
          fields
        );

        /*
          Step องค์กร:
          ตรวจความสัมพันธ์เบื้องต้น
        */

        if (currentStep === 2) {
          const values =
            form.getFieldsValue([
              "company_id",
              "branch_id",
              "department_id",
              "position_id",
            ]);

          if (!values.company_id) {
            message.warning(
              "กรุณาเลือกบริษัท"
            );

            return;
          }

          if (!values.branch_id) {
            message.warning(
              "กรุณาเลือกสังกัด"
            );

            return;
          }

          if (!values.department_id) {
            message.warning(
              "กรุณาเลือกแผนก"
            );

            return;
          }

          if (!values.position_id) {
            message.warning(
              "กรุณาเลือกตำแหน่ง"
            );

            return;
          }
        }

        if (currentStep === 6) {
          const values =
            form.getFieldsValue([
              "create_user_account",
              "update_user_account",
              "role_id",
            ]);

          const accountEnabled = modalMode === "create"? Boolean(values.create_user_account): Boolean(values.update_user_account);

          if (accountEnabled &&!values.role_id) {
            message.warning("กรุณาเลือก Role");
            return;
          }

        }

        setCurrentStep(
          (current) =>
            Math.min(
              current + 1,
              LAST_WIZARD_STEP
            )
        );
      } catch (error) {
        if (error?.errorFields) {
          return;
        }

        console.error(
          "handleNextStep error:",
        error
      );
    }
  }, [currentStep,form,modalMode,]);

  const handleStepChange = useCallback(
    async (nextStep) => {
      if (
        nextStep < 0 ||
        nextStep >
          LAST_WIZARD_STEP
      ) {
        return;
      }

      if (
        modalMode === "view"
      ) {
        setCurrentStep(nextStep);
        return;
      }

      if (
        nextStep <
        currentStep
      ) {
        setCurrentStep(nextStep);
        return;
      }

      try {
        for (
          let step =
            currentStep;
          step < nextStep;
          step += 1
        ) {
          const fields =
            getEmployeeStepFieldsForValidation(
              step,
              form
            );

          if (
            fields.length
          ) {
            await form.validateFields(
              fields
            );
          }
        }

        setCurrentStep(nextStep);
      } catch (error) {
        if (error?.errorFields) {
          message.warning(
            "กรุณากรอกข้อมูลในขั้นตอนปัจจุบันให้ครบก่อน"
          );

          return;
        }

        console.error(
          "handleStepChange error:",
          error
        );
      }
    },
    [
      modalMode,
      currentStep,
      form,
    ]
  );

  const handlePhotoChange = useCallback(
    async (file) => {
      if (!file) {
        return;
      }

      const allowedTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
      ];

      if (
        !allowedTypes.includes(
          file.type
        )
      ) {
        message.warning(
          "รองรับเฉพาะไฟล์ JPG, PNG, WEBP"
        );

        return;
      }

      const maxSize =
        5 * 1024 * 1024;

      if (
        file.size >
        maxSize
      ) {
        message.warning(
          "ไฟล์รูปพนักงานต้องไม่เกิน 5 MB"
        );

        return;
      }

      setUploadLoading(true);

      try {
        /* ================================================
           Upload ไป DigitalOcean Spaces
        ================================================ */

        const formData =
          new FormData();

        formData.append(
          "file",
          file
        );

        /*
         * Edit มี employee id แล้ว
         * Create ยังไม่มี ให้ API ใช้ temp
         */
        if (
          selectedRecord?.id
        ) {
          formData.append(
            "employeeId",
            selectedRecord.id
          );
        }

        const response =
          await fetch(
            "/api/admin/employees/upload-photo",
            {
              method: "POST",
              body: formData,
            }
          );

        const result =
          await response
            .json()
            .catch(
              () => null
            );

        if (
          !response.ok ||
          !result?.success
        ) {
          throw new Error(
            result?.error ||
              "ไม่สามารถอัปโหลดรูปพนักงานได้"
          );
        }

        if (!result?.url) {
          throw new Error(
            "อัปโหลดรูปสำเร็จ แต่ไม่พบ URL ของรูป"
          );
        }

        /* ================================================
           เก็บ URL จริงจาก DigitalOcean ลง Form

           ห้ามใช้ URL.createObjectURL(file)
           เพราะ blob URL ใช้ได้แค่ชั่วคราว
        ================================================ */

        form.setFieldsValue({
          employee_photo_path:
            result.path ||
            null,

          employee_photo_url:
            result.url ||
            null,
        });

        message.success(
          "อัปโหลดรูปพนักงานเรียบร้อยแล้ว"
        );
      } catch (error) {
        console.error(
          "UPLOAD_EMPLOYEE_PHOTO_ERROR:",
          error
        );

        await swalError(
          "อัปโหลดรูปไม่สำเร็จ",
          error?.message ||
            "ไม่สามารถอัปโหลดรูปพนักงานได้"
        );
      } finally {
        setUploadLoading(
          false
        );
      }
    },
    [
      form,
      selectedRecord,
    ]
  );

  const handleSubmit = useCallback(async () => {

    if (modalMode === "view") {
      handleCloseModal();
      return;
    }

    if (modalMode === "create" && !canCreate) {
      message.warning(
        "คุณไม่มีสิทธิ์เพิ่มพนักงาน"
      );
      return;
    }

    if (modalMode === "edit" && (!selectedRecord || !canEdit)) {
      message.warning(
        "คุณไม่มีสิทธิ์แก้ไขข้อมูลพนักงานรายนี้"
      );
      return;
    }

    const isEdit = modalMode === "edit";

    if (isEdit && !selectedRecord?.id) {
      message.error("ไม่พบรหัสพนักงานที่ต้องการแก้ไข");
      return;
    }

    try {
      /*
       * Salary Band เป็น Conditional Required
       *
       * ห้ามใช้ form.validateFields() ตรง ๆ ที่นี่ เพราะมันจะ
       * re-validate position_level_band_id ด้วย Rule ของ Form.Item
       * แม้ Position Level นั้นจะไม่มี Salary Band ให้เลือกก็ตาม
       *
       * เราจึง validate ทุก field ของ Wizard ยกเว้น Salary Band
       * แล้วใช้ business rule ด้านล่างเป็นตัวตัดสินว่า
       * Level นี้มี Salary Band จริงหรือไม่
       */
      const submitFields = Array.from(
        new Set(
          Object.keys(
            EMPLOYEE_STEP_FIELDS
          )
            .flatMap(
              (step) =>
                getEmployeeStepFieldsForValidation(
                  Number(step),
                  form
                )
            )
            .filter(
              (fieldName) =>
                fieldName !==
                "position_level_band_id"
            )
        )
      );

      await form.validateFields(
        submitFields
      );

      const values = form.getFieldsValue(true);
      const payload =
        buildEmployeePayload(
          values,
          {
            mode:
              modalMode,

            selectedRecord,
          }
        );

      if (!payload.company_id) {
        message.warning(
          "กรุณาเลือกบริษัท"
        );

        setCurrentStep(2);

        return;
      }

      if (
        !payload.branch_id
      ) {
        message.warning(
          "กรุณาเลือกสังกัด"
        );

        setCurrentStep(2);

        return;
      }

      if (
        !payload.department_id
      ) {
        message.warning(
          "กรุณาเลือกแผนก"
        );

        setCurrentStep(2);

        return;
      }

      if (
        !payload.position_id
      ) {
        message.warning(
          "กรุณาเลือกตำแหน่ง"
        );

        setCurrentStep(2);

        return;
      }


      if (
        !payload
          .employment_type_id
      ) {
        message.warning(
          "กรุณาเลือกประเภทการจ้าง"
        );

        setCurrentStep(3);

        return;
      }

      if (
        !payload
          .employee_status_id
      ) {
        message.warning(
          "กรุณาเลือกสถานะพนักงาน"
        );

        setCurrentStep(3);

        return;
      }

      if (
        !payload.start_work_date
      ) {
        message.warning(
          "กรุณาเลือกวันที่เริ่มงาน"
        );

        setCurrentStep(3);

        return;
      }

      if (
        payload.status ===
          "resigned" &&
        !payload.resignation_date
      ) {
        message.warning(
          "พนักงานลาออกต้องระบุวันที่ลาออก"
        );

        setCurrentStep(3);

        return;
      }

      if (!isEdit) {
        const selectedPositionLevelId =
          payload.position_level_id
            ? String(
                payload.position_level_id
              )
            : "";

        const hasSalaryBandForPositionLevel =
          Boolean(
            selectedPositionLevelId
          ) &&
          (
            scopedMasterData
              .positionLevelBands || []
          ).some(
            (item) =>
              String(
                item?.position_level_id ||
                  ""
              ) ===
              selectedPositionLevelId
          );

        const selectedPosition =
          (
            scopedMasterData.positions || []
          ).find(
            (item) =>
              String(
                item?.id || ""
              ) ===
              String(
                payload.position_id || ""
              )
          ) || null;

        const isExecutivePosition =
          selectedPosition?.is_executive ===
          true;

        const isConfirmedNonExecutive =
          selectedPosition?.is_executive ===
          false;

        /*
          Salary Band เป็น Conditional Required

          - ตำแหน่งทั่วไป: ถ้า Level มี Band ต้องเลือก
          - Executive: Band เป็น Optional แม้ Level จะมี Band
          - Level ที่ไม่มี Band: ใช้ Base Salary รายบุคคลได้
        */
        if (
          hasSalaryBandForPositionLevel &&
          isConfirmedNonExecutive &&
          !payload.position_level_band_id
        ) {
          message.warning(
            "กรุณาเลือก Salary Band"
          );

          setCurrentStep(5);

          return;
        }

        if (
          payload.base_salary === null ||
          payload.base_salary === undefined ||
          Number(payload.base_salary) < 0
        ) {
          message.warning(
            "กรุณาระบุเงินเดือนฐาน"
          );

          setCurrentStep(5);

          return;
        }

        const hasInitialBankAccount =
          Boolean(
            payload.bank_id ||
              payload.bank_account_no ||
              payload.bank_account_name ||
              payload.bank_branch_name
          );

        if (
          hasInitialBankAccount &&
          !payload.bank_id
        ) {
          message.warning(
            "กรุณาเลือกธนาคาร"
          );

          setCurrentStep(5);
          return;
        }

        if (
          hasInitialBankAccount &&
          !/^\d{10}$/.test(
            payload.bank_account_no ||
              ""
          )
        ) {
          message.warning(
            "เลขบัญชีธนาคารต้องมี 10 หลัก"
          );

          setCurrentStep(5);
          return;
        }

        if (
          hasInitialBankAccount &&
          !payload.bank_account_name
        ) {
          message.warning(
            "กรุณากรอกชื่อบัญชีธนาคาร"
          );

          setCurrentStep(5);
          return;
        }

        if (
          !payload
            .employee_code_setting_id
        ) {
          message.warning(
            "กรุณาเลือกรูปแบบรหัสพนักงาน"
          );

          setCurrentStep(6);

          return;
        }

        if (
          !payload.employee_type
        ) {
          message.warning(
            "กรุณาเลือกประเภทสำหรับสร้างรหัสพนักงาน"
          );

          setCurrentStep(6);

          return;
        }

        if (
          !payload.running_date
        ) {
          message.warning(
            "กรุณาเลือกวันที่ Running"
          );

          setCurrentStep(6);

          return;
        }
      }

      const accountEnabled =
        isEdit
          ? Boolean(
              payload
                .update_user_account
            )
          : Boolean(
              payload
                .create_user_account
            );

      if (
        accountEnabled &&
        !payload.role_id
      ) {
        message.warning(
          "กรุณาเลือก Role"
        );

        setCurrentStep(6);

        return;
      }

      setSaving(true);

      const url =
        isEdit
          ? `/api/admin/employees/${selectedRecord.id}`
          : "/api/admin/employees";

      const response =
        await fetch(
          url,
          {
            method:
              isEdit
                ? "PATCH"
                : "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify(
                payload
              ),
          }
        );

      let result = null;

      try {
        result =
          await response.json();
      } catch {
        result = null;
      }

      if (!response.ok) {
        message.error(
          getApiMessage(
            result,

            isEdit
              ? "ไม่สามารถแก้ไขข้อมูลพนักงานได้"
              : "ไม่สามารถเพิ่มพนักงานได้"
          )
        );

        return;
      }

      const initialLogin =
        result?.data
          ?.initial_login ||
        null;

      setModalOpen(false);

      setSelectedRecord(
        null
      );

      setModalMode(
        "create"
      );

      setCurrentStep(0);

      form.resetFields();

      if (
        !isEdit &&
        initialLogin
      ) {
        Modal.success({
          title:
            "สร้างพนักงานและบัญชีผู้ใช้งานสำเร็จ",

          centered: true,

          width: 520,

          content: (
            <div className="space-y-3">
              <p>
                {result?.message ||
                  "เพิ่มพนักงานเรียบร้อยแล้ว"}
              </p>

              <div className="rounded-lg bg-slate-50 p-4">
                <div>
                  Username:{" "}
                  <strong>
                    {
                      initialLogin
                        .username
                    }
                  </strong>
                </div>

                <div className="mt-2">
                  รหัสผ่านชั่วคราว:{" "}
                  <strong>
                    {
                      initialLogin
                        .temporary_password
                    }
                  </strong>
                </div>
              </div>

              <p className="text-sm text-orange-600">
                กรุณาแจ้งพนักงานให้เปลี่ยนรหัสผ่านหลังเข้าสู่ระบบครั้งแรก
              </p>
            </div>
          ),
        });
      } else {
        message.success(
          result?.message ||
            (
              isEdit
                ? "แก้ไขข้อมูลพนักงานเรียบร้อยแล้ว"
                : "เพิ่มพนักงานเรียบร้อยแล้ว"
            )
        );
      }

      if (
        employeeView ===
        "structure"
      ) {
        await fetchStructureEmployees();
      }

      if (
        !isEdit &&
        page !== 1
      ) {
        setPage(1);

        return;
      }

      await fetchEmployees();
    } catch (error) {
      if (
        error?.errorFields
      ) {
        const firstField =
          error
            .errorFields?.[0]
            ?.name?.[0];

        const stepEntry =
          Object.entries(
            EMPLOYEE_STEP_FIELDS
          ).find(
            ([, fields]) =>
              fields.includes(
                firstField
              )
          );

        if (stepEntry) {
          setCurrentStep(
            Number(
              stepEntry[0]
            )
          );
        }

        return;
      }

      console.error(
        "handleSubmit unexpected error:",
        error
      );

      message.error(
        error?.message ||
          "เกิดข้อผิดพลาดในการบันทึกข้อมูลพนักงาน"
      );
    } finally {
      setSaving(false);
    }
  }, [
    modalMode,
    canCreate,
    canEdit,
    handleCloseModal,
    form,
    selectedRecord,
    page,
    employeeView,
    fetchEmployees,
    fetchStructureEmployees,
    scopedMasterData.positionLevelBands,
    scopedMasterData.positions,
  ]);

  const executeDelete =
    useCallback(
      async (record) => {
        setDeletingId(record.id);

        try {
          const response = await fetch(
            `/api/admin/employees/${record.id}`,
            {
              method: "DELETE",
            }
          );

          let result = null;

          try {
            result =
              await response.json();
          } catch {
            result = null;
          }

          if (!response.ok) {
            message.error(
              getApiMessage(
                result,
                "ไม่สามารถลบข้อมูลพนักงานได้"
              )
            );

            return;
          }

          message.success(
            result?.message ||
              "ลบข้อมูลพนักงานเรียบร้อยแล้ว"
          );

          if (
            employeeView ===
            "structure"
          ) {
            await fetchStructureEmployees();
          }

          if (
            employees.length === 1 &&
            page > 1
          ) {
            setPage(
              (current) =>
                Math.max(
                  current - 1,
                  1
                )
            );

            return;
          }

          await fetchEmployees();
        } catch (error) {
          console.error(
            "executeDelete error:",
            error
          );

          message.error(
            error?.message ||
              "เกิดข้อผิดพลาดในการลบข้อมูลพนักงาน"
          );
        } finally {
          setDeletingId(null);
        }
      },
      [
        employees.length,
        page,
        employeeView,
        fetchEmployees,
        fetchStructureEmployees,
      ]
    );

  const handleDelete = useCallback(async (record) => {
      if (!canDelete) {
        message.warning(
          "คุณไม่มีสิทธิ์ลบข้อมูลพนักงาน"
        );
        return;
      }

      const account = getUserAccount(record);

      if (account?.roles?.is_system === true) {
        message.warning(
          "ไม่สามารถลบพนักงานที่เชื่อมกับบัญชีระบบได้"
        );
        return;
      }

      await executeDelete(record);
    },[canDelete,executeDelete,]
  );

  const handleSearchChange = useCallback((value) => {
      setSearch(value);
  }, []);

  const handleCompanyChange = useCallback((value) => {
    setCompanyId(value || "");

    setBranchId("");
    setDepartmentId("");
    setDivisionId("");
    setUnitId("");

    setPage(1);
  }, []);

  const handleBranchGroupChange = useCallback((value) => {
    setBranchGroupId(
      value || ""
    );

    setPage(1);
  }, []);

  const handleBranchChange  = useCallback((value) => {
    setBranchId(value || "");
    setDepartmentId("");
    setDivisionId("");
    setUnitId("");

    setPage(1);
  }, []);

  const handleDepartmentChange = useCallback((value) => {
    setDepartmentId(
      value || ""
    );
    setDivisionId("");
    setUnitId("");

    setPage(1);
  }, []);

  const handleEmployeeStatusChange = useCallback((value) => {
    setEmployeeStatusId(
      value || ""
    );

    setPage(1);
  }, []);

  const handleEmploymentTypeChange = useCallback((value) => {
    setEmploymentTypeId(
      value || ""
    );

    setPage(1);
  }, []);

  const handleStatusChange = useCallback((value) => {
    setStatus(value || "");
    setPage(1);
  }, []);

  const handleHasUserAccountChange = useCallback((value) => {
    setHasUserAccount(
      value || ""
    );

    setPage(1);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");

    setCompanyId("");
    setBranchGroupId("");
    setBranchId("");
    setDepartmentId("");
    setDivisionId("");
    setUnitId("");

    setEmployeeStatusId("");
    setEmploymentTypeId("");

    setStatus("");
    setHasUserAccount("");

    setPage(1);
  }, []);

  const handleRefresh = useCallback(async () => {
    const requests = [fetchEmployees()];

    if (isListPage) requests.unshift(fetchMasterData());

    if (
      employeeView ===
      "structure"
    ) {
      requests.push(
        fetchStructureEmployees()
      );
    }

    await Promise.all(
      requests
    );
  }, [
    employeeView,
    isListPage,
    fetchMasterData,
    fetchEmployees,
    fetchStructureEmployees,
  ]);

  const handleExportExcel = useCallback(async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams({ all: "true", list_view: "false" });
      const filterParams = { search: search.trim(), branch_id: branchId, department_id: departmentId, division_id: divisionId, unit_id: unitId, position_level_id: positionLevelId, employee_status_id: employeeStatusId, start_work_date_from: startWorkDateFrom, start_work_date_to: startWorkDateTo };
      Object.entries(filterParams).forEach(([key, value]) => { if (value) params.set(key, value); });

      const response = await fetch(`/api/admin/employees?${params.toString()}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || result.error || "ไม่สามารถส่งออก Excel ได้");

      const rows = Array.isArray(result.data) ? result.data : [];
      if (!rows.length) {
        message.info("ไม่พบข้อมูลพนักงานตามตัวกรองปัจจุบัน");
        return;
      }

      const safeCell = (input) => {
        if (input === null || input === undefined) return "";
        const text = String(input);
        return /^[=+@-]/.test(text) ? `'${text}` : text;
      };
      const fullName = (row, first, middle, last) => [row[first], row[middle], row[last]].filter(Boolean).join(" ");
      const formatDate = (value) => {
        if (!value) return "";
        const [year, month, day] = String(value).slice(0, 10).split("-");
        return year && month && day ? `${day}/${month}/${year}` : String(value);
      };
      const readableRows = rows.map((row) => ({
        "รหัสพนักงาน": row.employee_code,
        "ชื่อ-นามสกุล (ไทย)": fullName(row, "first_name_th", "middle_name_th", "last_name_th"),
        "ชื่อ-นามสกุล (อังกฤษ)": fullName(row, "first_name_en", "middle_name_en", "last_name_en"),
        "ชื่อเล่น": row.nick_name || row.nickname_th || row.nickname_en,
        "ชื่อบริษัท": row.companies?.company_name_th || row.companies?.company_code,
        "ชื่อสังกัด": row.branches?.branch_name || row.branches?.branch_code,
        "แผนก": row.departments?.department_name || row.departments?.department_code,
        "ฝ่าย": row.divisions?.division_name || row.divisions?.division_code,
        "หน่วย": row.units?.unit_name || row.units?.unit_code,
        "ตำแหน่ง": row.positions?.position_name || row.positions?.position_code,
        "Level P": row.position_levels?.level_code,
        "สถานะพนักงาน": (() => {
          const statusCode = String(row.employee_statuses?.status_code || "").toUpperCase();
          const statusName = String(row.employee_statuses?.status_name || "").trim();
          const normalizedStatus = `${statusCode} ${statusName}`.toUpperCase();
          if (normalizedStatus.includes("RESIGNED") || statusName.includes("ลาออก")) return "ลาออก";
          if (normalizedStatus.includes("PROBATION") || statusName.includes("ทดลองงาน")) return "ทดลองงาน";
          if (normalizedStatus.includes("ACTIVE") || statusName.includes("ปัจจุบัน")) return "พนักงานปัจจุบัน";
          if (statusCode === "RESIGNED" || row.status === "resigned") return "ลาออก";
          return "พนักงานปัจจุบัน";
        })(),
        "เพศ": row.gender,
        "สัญชาติ": row.nationality,
        "วันเกิด": row.birth_date,
        "เลขบัตรประชาชน": row.citizen_id,
        "เลขที่หนังสือเดินทาง": row.passport_no,
        "วันหมดอายุหนังสือเดินทาง": row.passport_expire_date,
        "เบอร์โทรศัพท์": row.phone,
        "เบอร์มือถือ": row.mobile_phone,
        "วันที่เริ่มงาน": formatDate(row.start_work_date || row.hire_date),
        "หมายเหตุ": row.remark,
      })).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, safeCell(value)])));

      const ExcelJSModule = await import("exceljs");
      const ExcelJS = ExcelJSModule.default || ExcelJSModule;
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Employees");
      const headers = Object.keys(readableRows[0]);

      worksheet.columns = headers.map((header) => ({
        header,
        key: header,
        width: Math.min(36, Math.max(16, header.length + 2)),
      }));
      readableRows.forEach((row) => worksheet.addRow(row));

      worksheet.views = [{ state: "frozen", ySplit: 1 }];
      worksheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: headers.length },
      };

      worksheet.getRow(1).height = 24;
      worksheet.getRow(1).eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FF000000" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFFC000" },
        };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      });

      worksheet.eachRow((row) => {
        row.eachCell((cell) => {
          cell.border = {
            top: { style: "thin", color: { argb: "FF808080" } },
            left: { style: "thin", color: { argb: "FF808080" } },
            bottom: { style: "thin", color: { argb: "FF808080" } },
            right: { style: "thin", color: { argb: "FF808080" } },
          };
          if (row.number > 1) cell.alignment = { vertical: "middle", wrapText: true };
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `employees-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      URL.revokeObjectURL(downloadUrl);
      message.success(`ส่งออกข้อมูลพนักงาน ${rows.length} รายการแล้ว`);
    } catch (error) {
      message.error(error?.message || "ไม่สามารถส่งออก Excel ได้");
    } finally {
      setExporting(false);
    }
  }, [branchId, departmentId, divisionId, employeeStatusId, positionLevelId, search, startWorkDateFrom, startWorkDateTo, unitId]);

  const canEditSelectedRecord = useMemo(() => {
    return Boolean(selectedRecord && canEdit);
  }, [selectedRecord,canEdit,]);

  const selectedBranchDepartments = branchId
    ? new Set(
        scopedMasterData.branchDepartments
          .filter((item) => item.branch_id === branchId)
          .map((item) => item.department_id)
      )
    : null;
  const departmentOptions = scopedMasterData.departments.filter(
    (item) => !selectedBranchDepartments || selectedBranchDepartments.has(item.id)
  );
  const divisionOptions = scopedMasterData.divisions.filter(
    (item) => !departmentId || item.department_id === departmentId
  );
  const unitOptions = scopedMasterData.units.filter(
    (item) => !divisionId || item.division_id === divisionId
  );

  if (authLoading) return null;
  if (!user || !canView) {
    return null;
  }

  return (
    <MasterLayout
      header={
        <>
          <MasterPageHeader
            icon={
              <TeamOutlined className="text-blue-600" />
            }
            title={isListPage ? "รายชื่อพนักงาน" : "ภาพรวมพนักงาน"}
            subtitle={isListPage ? "ค้นหาและจัดการข้อมูลพนักงาน" : "จำนวนพนักงานตามสถานะปัจจุบัน"}
            loading={loading}
            canRefresh={!isListPage}
            extra={isListPage ? <div className="flex flex-wrap items-center gap-2">
              <Button type="primary" icon={<DownloadOutlined />} loading={exporting} onClick={() => void handleExportExcel()} className="!h-10 !rounded-xl !border-0 !px-4 !font-semibold !text-white !shadow-md !shadow-emerald-900/20 !bg-gradient-to-r !from-emerald-800 !to-green-700 hover:!from-emerald-900 hover:!to-green-800 hover:!text-white [&_.anticon]:!text-white [&.ant-btn-disabled]:!text-white">
                ส่งออก Excel
              </Button>
              {canCreate && <EmployeeImportActions onImported={handleRefresh} />}
            </div> : null}
            canCreate={isListPage && canCreate}
            createText="เพิ่มพนักงาน"
            createClassName="!from-green-500 !to-emerald-700 hover:!from-green-600 hover:!to-emerald-800"
            onCreate={handleCreate}
            onRefresh={handleRefresh}
          />
        </>
      }

      search={isListPage ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <input
            type="search"
            aria-label="ค้นหารายชื่อพนักงาน"
            placeholder="พิมพ์ชื่อหรือรหัสพนักงานเพื่อค้นหา"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            className="mb-4 w-full rounded-xl border border-slate-200 px-4 py-3 text-slate-900 placeholder:text-slate-600 outline-none focus:border-emerald-500"
          />
          <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-8">
            <select aria-label="สังกัด" value={branchId} onChange={(event) => handleBranchChange(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
              <option value="">ทุกสังกัด</option>
              {scopedMasterData.branches.map((item) => <option key={item.id} value={item.id}>{item.branch_name}</option>)}
            </select>
            <select aria-label="แผนก" value={departmentId} onChange={(event) => handleDepartmentChange(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
              <option value="">ทุกแผนก</option>
              {departmentOptions.map((item) => <option key={item.id} value={item.id}>{item.department_name}</option>)}
            </select>
            <select aria-label="ฝ่าย" value={divisionId} onChange={(event) => { setDivisionId(event.target.value); setUnitId(""); setPage(1); }} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
              <option value="">ทุกฝ่าย</option>
              {divisionOptions.map((item) => <option key={item.id} value={item.id}>{item.division_name}</option>)}
            </select>
            <select aria-label="หน่วย" value={unitId} onChange={(event) => { setUnitId(event.target.value); setPage(1); }} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
              <option value="">ทุกหน่วย</option>
              {unitOptions.map((item) => <option key={item.id} value={item.id}>{item.unit_name}</option>)}
            </select>
            <select aria-label="Level P" value={positionLevelId} onChange={(event) => { setPositionLevelId(event.target.value); setPage(1); }} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900">
              <option value="">ทุก Level P</option>
              {scopedMasterData.positionLevels.map((item) => <option key={item.id} value={item.id}>{item.level_code}{item.level_name ? ` - ${item.level_name}` : ""}</option>)}
            </select>
            <select
              aria-label="ประเภทพนักงาน"
              value={
                scopedMasterData.employeeStatuses.find(
                  (item) => String(item.id) === String(employeeStatusId)
                )?.status_code?.toUpperCase() || ""
              }
              onChange={(event) => {
                const selectedCode = event.target.value;
                const selectedStatus =
                  scopedMasterData.employeeStatuses.find(
                    (item) =>
                      String(item.status_code).toUpperCase() === selectedCode
                  );

                handleEmployeeStatusChange(selectedStatus?.id || "");
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900"
            >
              <option value="">พนักงานทุกประเภท</option>
              {EMPLOYEE_GROUP_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <label className="block min-w-0 text-sm font-semibold text-slate-700">
              ตั้งแต่วันที่เริ่มงาน
              <DatePicker
                value={startWorkDateFrom ? dayjs(startWorkDateFrom) : null}
                format="DD/MM/YYYY"
                placeholder="วัน/เดือน/ปี"
                onChange={(value) => {
                  setStartWorkDateFrom(value ? value.format("YYYY-MM-DD") : "");
                  setPage(1);
                }}
                className="!mt-1.5 !h-12 !w-full !rounded-xl !border-slate-200 !bg-white !px-3 shadow-none hover:!border-emerald-500 focus-within:!border-emerald-500"
              />
            </label>
            <label className="block min-w-0 text-sm font-semibold text-slate-700">
              ถึงวันที่เริ่มงาน
              <DatePicker
                value={startWorkDateTo ? dayjs(startWorkDateTo) : null}
                format="DD/MM/YYYY"
                placeholder="วัน/เดือน/ปี"
                onChange={(value) => {
                  setStartWorkDateTo(value ? value.format("YYYY-MM-DD") : "");
                  setPage(1);
                }}
                className="!mt-1.5 !h-12 !w-full !rounded-xl !border-slate-200 !bg-white !px-3 shadow-none hover:!border-emerald-500 focus-within:!border-emerald-500"
              />
            </label>
          </div>
        </div>
      ) : null}

      table={isListPage ? (
        <EmployeeListCard
          employees={employees}
          loading={loading}
          deletingId={deletingId}
          page={page}
          total={total}
          canEdit={canEdit}
          canDelete={canDelete}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onPageChange={setPage}
        />
      ) : <EmployeeOverview summary={summary} loading={loading} />}

      modal={
        <EmployeeWizardModal
          open={modalOpen}
          title={modalTitle}
          mode={modalMode}
          form={form}
          currentStep={
            currentStep
          }
          saving={saving}
          disabled={
            modalDisabled
          }
          canEdit={
            canEditSelectedRecord
          }
          selectedRecord={
            selectedRecord
          }
          masterData={
            scopedMasterData
          }
          masterLoading={
            masterLoading
          }
          uploadLoading={
            uploadLoading
          }
          onCancel={
            handleCloseModal
          }
          onSubmit={
            handleSubmit
          }
          onEdit={
            handleEditFromView
          }
          onPrevious={
            handlePreviousStep
          }
          onNext={
            handleNextStep
          }
          onStepChange={
            handleStepChange
          }
          onPhotoChange={
            handlePhotoChange
          }
        />
      }
    />
  );
}

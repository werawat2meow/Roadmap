import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseServer";
import {
  normalizeEmployeePayload,
  normalizeAccountPayload,
  normalizeEmployeeCodeRequest,
  cleanText,
} from "@/lib/employee/employeePayload";
import {
  validateEmployeeCreatePayload,
} from "@/lib/employee/employeeValidation";
import {
  createEmployeeTransaction,
  EMPLOYEE_DETAIL_SELECT,
  mapEmployeeDatabaseError,
} from "@/lib/employee/employeeTransaction";
import {requireScopedAccess,} from "@/lib/auth/requireScopedAccess";
import { recordEmployeeResignation } from "@/lib/employee/employeeStatusChangeHistory";
import {
  hasEmployeeStatutoryPayload,
  normalizeEmployeeStatutoryPayload,
  validateEmployeeStatutoryPayload,
  validateEmployeeStatutoryCompanies,
  createEmployeeStatutoryProfile,
  deleteEmployeeStatutoryProfilesByEmployeeId,
} from "@/lib/employee/employeeStatutory";


const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const ALL_LIMIT = 5000;

const EMPLOYEE_LIST_SELECT = `
  id,
  employee_code,
  first_name_th,
  middle_name_th,
  last_name_th,
  first_name_en,
  middle_name_en,
  last_name_en,
  nickname_th,
  employee_photo_url,
  start_work_date,
  status,
  branches:branches!employees_branch_id_fkey (branch_name),
  departments:departments!employees_department_id_fkey (department_name),
  position_levels:position_levels!employees_position_level_id_fkey (level_code),
  employee_statuses:employee_statuses!employees_employee_status_id_fkey (status_name, status_code),
  user_accounts:user_accounts!user_accounts_employee_id_fkey (
    id,
    roles:roles!user_accounts_role_id_fkey (is_system)
  )
`;

const ALLOWED_STATUSES = [
  "active",
  "inactive",
  "resigned",
];

const ALLOWED_SORT_FIELDS = [
  "employee_code",

  "first_name_th",
  "last_name_th",

  "first_name_en",
  "last_name_en",

  "start_work_date",
  "probation_end_date",

  "created_at",
  "updated_at",

  "status",
];

const ALLOWED_SORT_DIRECTIONS = [
  "asc",
  "desc",
];

function successResponse(
  data,
  {
    status = 200,
    message = null,
    pagination = null,
    meta = null,
  } = {}
) {
  const response = {
    success: true,
    data,
  };

  if (message) {
    response.message =
      message;
  }

  if (pagination) {
    response.pagination =
      pagination;
  }

  if (meta) {
    response.meta =
      meta;
  }

  return NextResponse.json(
    response,
    {
      status,
    }
  );
}

function errorResponse(
  message,
  {
    status = 500,
    error = null,
    details = null,
  } = {}
) {
  const response = {
    success: false,
    message,
  };

  if (error) {
    response.error =
      error;
  }

  if (details) {
    response.details =
      details;
  }

  return NextResponse.json(
    response,
    {
      status,
    }
  );
}

function cleanNullableText(
  value
) {
  const cleaned =
    cleanText(value);

  return cleaned || null;
}

function normalizeBankAccountNo(
  value
) {
  return String(
    value || ""
  )
    .replace(/\D/g, "")
    .trim();
}

function normalizeInitialBankAccount(
  body = {}
) {
  return {
    payment_method_id:
      cleanNullableText(
        body.payment_method_id
      ),

    bank_id:
      cleanNullableText(
        body.bank_id
      ),

    account_no:
      normalizeBankAccountNo(
        body.bank_account_no
      ),

    account_name:
      cleanNullableText(
        body.bank_account_name
      ),

    branch_name:
      cleanNullableText(
        body.bank_branch_name
      ),
  };
}

function hasInitialBankAccount(
  bankAccount
) {
  return Boolean(
    bankAccount?.bank_id ||
      bankAccount?.account_no ||
      bankAccount?.account_name ||
      bankAccount?.branch_name
  );
}

function validateInitialBankAccount(
  bankAccount
) {
  if (
    !hasInitialBankAccount(
      bankAccount
    )
  ) {
    return null;
  }

  if (!bankAccount.bank_id) {
    return "กรุณาเลือกธนาคาร";
  }

  if (
    !/^\d{10}$/.test(
      bankAccount.account_no ||
        ""
    )
  ) {
    return "เลขบัญชีธนาคารต้องเป็นตัวเลข 10 หลัก";
  }

  if (!bankAccount.account_name) {
    return "กรุณากรอกชื่อบัญชีธนาคาร";
  }

  return null;
}

async function rollbackCreatedEmployeeAfterRelatedDataError(
  result
) {
  const employeeId =
    result?.data?.employee?.id ||
    null;

  const authUserId =
    result?.data?.user_account
      ?.auth_user_id ||
    null;

  if (employeeId) {
    /*
     * ลบข้อมูลลูกที่อาจถูกสร้างจาก Wizard
     * ก่อนลบ employees เพื่อกัน FK ที่ไม่ได้ CASCADE
     */
    await deleteEmployeeStatutoryProfilesByEmployeeId(
      employeeId
    );

    await supabaseAdmin
      .from(
        "employee_bank_accounts"
      )
      .delete()
      .eq(
        "employee_id",
        employeeId
      );

    await supabaseAdmin
      .from(
        "employee_compensations"
      )
      .delete()
      .eq(
        "employee_id",
        employeeId
      );

    await supabaseAdmin
      .from(
        "user_accounts"
      )
      .delete()
      .eq(
        "employee_id",
        employeeId
      );

    await supabaseAdmin
      .from(
        "employees"
      )
      .delete()
      .eq(
        "id",
        employeeId
      );
  }

  if (authUserId) {
    try {
      await supabaseAdmin.auth.admin.deleteUser(
        authUserId
      );
    } catch (error) {
      console.error(
        "ROLLBACK_EMPLOYEE_AUTH_USER_AFTER_RELATED_DATA_ERROR:",
        error
      );
    }
  }
}

function parsePositiveInteger(
  value,
  fallback,
  max = null
) {
  const parsed =
    Number(value);

  if (
    !Number.isInteger(parsed) ||
    parsed < 1
  ) {
    return fallback;
  }

  if (
    max !== null &&
    parsed > max
  ) {
    return max;
  }

  return parsed;
}

function parseBoolean(
  value,
  fallback = false
) {
  if (
    typeof value ===
    "boolean"
  ) {
    return value;
  }

  if (
    value === "true" ||
    value === "1" ||
    value === 1
  ) {
    return true;
  }

  if (
    value === "false" ||
    value === "0" ||
    value === 0
  ) {
    return false;
  }

  return fallback;
}

function sanitizeSearch(
  value
) {
  return cleanText(value)
    .replaceAll(
      ",",
      " "
    )
    .replaceAll(
      "(",
      " "
    )
    .replaceAll(
      ")",
      " "
    )
    .replaceAll(
      "%",
      ""
    )
    .replaceAll(
      "*",
      ""
    )
    .trim();
}

function getFilterValue(
  searchParams,
  key
) {
  return cleanNullableText(
    searchParams.get(key)
  );
}

function normalizeSortField(
  value
) {
  const field =
    cleanText(value);

  if (
    ALLOWED_SORT_FIELDS.includes(
      field
    )
  ) {
    return field;
  }

  return "created_at";
}

function normalizeSortDirection(
  value
) {
  const direction =
    cleanText(value)
      .toLowerCase();

  if (
    ALLOWED_SORT_DIRECTIONS.includes(
      direction
    )
  ) {
    return direction;
  }

  return "desc";
}

function getErrorStatus(
  error
) {
  if (!error) {
    return 500;
  }

  /*
    Unique violation
  */

  if (
    error.code ===
    "23505"
  ) {
    return 409;
  }

  /*
    Foreign key violation
  */

  if (
    error.code ===
    "23503"
  ) {
    return 400;
  }

  /*
    Check constraint violation
  */

  if (
    error.code ===
    "23514"
  ) {
    return 400;
  }

  /*
    Invalid UUID / invalid text representation
  */

  if (
    error.code ===
    "22P02"
  ) {
    return 400;
  }

  /*
    Not-null violation
  */

  if (
    error.code ===
    "23502"
  ) {
    return 400;
  }

  /*
    Undefined column
  */

  if (
    error.code ===
    "42703"
  ) {
    return 500;
  }

  /*
    PostgREST relationship error
  */

  if (
    error.code ===
    "PGRST200"
  ) {
    return 500;
  }

  return 500;
}

/* =========================================================
   DATABASE ERROR DETAILS
========================================================= */

function getDatabaseErrorDetails(
  error
) {
  if (!error) {
    return null;
  }

  return {
    code:
      error.code || null,

    message:
      error.message || null,

    details:
      error.details || null,

    hint:
      error.hint || null,
  };
}

/* =========================================================
   UUID HELPERS
========================================================= */

function isUuid(
  value
) {
  if (!value) {
    return false;
  }

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value).trim()
  );
}

function validateOptionalUuid(
  value,
  fieldLabel
) {
  if (!value) {
    return null;
  }

  if (!isUuid(value)) {
    return `${fieldLabel} ไม่ถูกต้อง`;
  }

  return null;
}

/* =========================================================
   FILTER VALIDATION
========================================================= */

function validateEmployeeFilters({
  companyId,
  branchGroupId,
  branchId,
  departmentId,
  divisionId,
  unitId,

  positionFamilyId,
  positionLevelId,
  positionId,
  jobId,

  businessUnitId,
  costCenterId,
  profitCenterId,

  employeeStatusId,
  employmentTypeId,
  genderId,
  nationalityId,

  payrollCompanyId,
  payrollTypeId,
  payrollGroupId,
  positionLevelBandId,
}) {
  const filters = [
    [
      companyId,
      "รหัสบริษัท",
    ],

    [
      branchGroupId,
      "รหัสกรุ๊ปสังกัด",
    ],

    [
      branchId,
      "รหัสสังกัด",
    ],

    [
      departmentId,
      "รหัสแผนก",
    ],

    [
      divisionId,
      "รหัสฝ่าย",
    ],

    [
      unitId,
      "รหัสหน่วยงาน",
    ],

    [
      positionFamilyId,
      "รหัสกลุ่มสายงาน",
    ],

    [
      positionLevelId,
      "รหัสระดับตำแหน่ง",
    ],

    [
      positionId,
      "รหัสตำแหน่ง",
    ],

    [
      jobId,
      "รหัสบทบาทงาน",
    ],

    [
      businessUnitId,
      "รหัส Business Unit",
    ],

    [
      costCenterId,
      "รหัส Cost Center",
    ],

    [
      profitCenterId,
      "รหัส Profit Center",
    ],

    [
      employeeStatusId,
      "รหัสสถานะพนักงาน",
    ],

    [
      employmentTypeId,
      "รหัสประเภทการจ้าง",
    ],

    [
      genderId,
      "รหัสเพศ",
    ],

    [
      nationalityId,
      "รหัสสัญชาติ",
    ],

    [
      payrollCompanyId,
      "รหัสบริษัทเงินเดือน",
    ],

    [
      payrollTypeId,
      "รหัสประเภทเงินเดือน",
    ],

    [
      payrollGroupId,
      "รหัสกลุ่มเงินเดือน",
    ],

    [
      positionLevelBandId,
      "รหัสช่วงเงินเดือน",
    ],
  ];

  for (
    const [
      value,
      label,
    ] of filters
  ) {
    const error =
      validateOptionalUuid(
        value,
        label
      );

    if (error) {
      return error;
    }
  }

  return null;
}

/* =========================================================
   STATUS VALIDATION
========================================================= */

function validateEmployeeStatusFilter(
  status
) {
  if (!status) {
    return null;
  }

  if (
    !ALLOWED_STATUSES.includes(
      status
    )
  ) {
    return "สถานะพนักงานไม่ถูกต้อง";
  }

  return null;
}


/* =========================================================
   EMPLOYEE SUMMARY
========================================================= */

async function getEmployeeSummary({
  guard = null,
  currentEmployeeId = null,

  companyId = null,
  branchGroupId = null,
  branchId = null,
  departmentId = null,
  divisionId = null,
  unitId = null,

  positionFamilyId = null,
  positionLevelId = null,
  positionId = null,
  jobId = null,

  employeeStatusId = null,
  employmentTypeId = null,

  status = null,
} = {}) {
  const SUMMARY_SELECT = `
    id,
    employee_status_id,
    employment_type_id,
    start_work_date,
    resignation_date,
    status,
    employee_statuses:employee_status_id (
      id,
      status_code,
      status_name,
      is_working,
      is_payroll,
      is_benefit,
      is_headcount
    )
  `;

  const applySummaryFilters = (query) => {
    query = query.eq("is_deleted", false);

    if (companyId) {
      query = query.eq("company_id", companyId);
    }

    if (branchGroupId) {
      query = query.eq("branch_group_id", branchGroupId);
    }

    if (branchId) {
      query = query.eq("branch_id", branchId);
    }

    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    if (divisionId) {
      query = query.eq("division_id", divisionId);
    }

    if (unitId) {
      query = query.eq("unit_id", unitId);
    }

    if (positionFamilyId) {
      query = query.eq("position_family_id", positionFamilyId);
    }

    if (positionLevelId) {
      query = query.eq("position_level_id", positionLevelId);
    }

    if (positionId) {
      query = query.eq("position_id", positionId);
    }

    if (jobId) {
      query = query.eq("job_id", jobId);
    }

    if (employeeStatusId) {
      query = query.eq("employee_status_id", employeeStatusId);
    }

    if (employmentTypeId) {
      query = query.eq("employment_type_id", employmentTypeId);
    }

    if (status) {
      query = query.eq("status", status);
    }

    return query;
  };

  try {
    /* =====================================================
       SCOPE ROWS

       ตัวเองถูกแยกออกจาก Scoped Query แล้วเติมกลับ 1 ครั้ง
       เพื่อให้กฎเป็น:

       SELF + EMPLOYEES IN SCOPE
    ===================================================== */

    let scopedQuery = supabaseAdmin
      .from("employees")
      .select(SUMMARY_SELECT);

    if (guard) {
      scopedQuery = guard.applyEmployeeScope(scopedQuery);
    }

    if (currentEmployeeId) {
      scopedQuery = scopedQuery.neq("id", currentEmployeeId);
    }

    scopedQuery = applySummaryFilters(scopedQuery);

    const {
      data: scopedData,
      error: scopedError,
    } = await scopedQuery;

    if (scopedError) {
      console.error("getEmployeeSummary scoped error:", scopedError);
      return null;
    }

    let rows = Array.isArray(scopedData)
      ? scopedData
      : [];

    /* =====================================================
       SELF ROW

       Self View bypass เฉพาะ Scope เท่านั้น
       Permission ems.employees.view ยังถูกตรวจโดย guard ก่อนแล้ว
       และ Filter ที่ผู้ใช้เลือกยังทำงานตามปกติ
    ===================================================== */

    if (currentEmployeeId) {
      let selfQuery = supabaseAdmin
        .from("employees")
        .select(SUMMARY_SELECT)
        .eq("id", currentEmployeeId);

      selfQuery = applySummaryFilters(selfQuery);

      const {
        data: selfData,
        error: selfError,
      } = await selfQuery.maybeSingle();

      if (selfError) {
        console.error("getEmployeeSummary self error:", selfError);
      } else if (selfData) {
        rows = [selfData, ...rows];
      }
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const summary = {
      total: rows.length,
      active: 0,
      inactive: 0,
      probation: 0,
      regular: 0,
      resigned: 0,
      newThisMonth: 0,
      newThisYear: 0,
      resignedThisMonth: 0,
      resignedThisYear: 0,
    };

    for (const employee of rows) {
      const employeeStatus = employee.employee_statuses || null;

      const statusCode = String(
        employeeStatus?.status_code || ""
      )
        .trim()
        .toUpperCase();

      if (employeeStatus?.is_working === true) {
        summary.active += 1;
      }

      if (statusCode === "PROBATION") {
        summary.probation += 1;
      }

      if (statusCode === "ACTIVE") {
        summary.regular += 1;
      }

      if (statusCode === "RESIGNED") {
        summary.resigned += 1;
      }

      if (
        employeeStatus?.is_working === false &&
        statusCode !== "RESIGNED"
      ) {
        summary.inactive += 1;
      }

      if (employee.start_work_date) {
        const startDate = new Date(employee.start_work_date);

        if (!Number.isNaN(startDate.getTime())) {
          if (startDate.getFullYear() === currentYear) {
            summary.newThisYear += 1;

            if (startDate.getMonth() === currentMonth) {
              summary.newThisMonth += 1;
            }
          }
        }
      }

      if (
        statusCode === "RESIGNED" &&
        employee.resignation_date
      ) {
        const resignationDate = new Date(
          employee.resignation_date
        );

        if (!Number.isNaN(resignationDate.getTime())) {
          if (resignationDate.getFullYear() === currentYear) {
            summary.resignedThisYear += 1;

            if (resignationDate.getMonth() === currentMonth) {
              summary.resignedThisMonth += 1;
            }
          }
        }
      }
    }

    return summary;
  } catch (error) {
    console.error("getEmployeeSummary exception:", error);
    return null;
  }
}

async function findDuplicateEmployee({field,value,}) {
  if (!field || !value) {
    return {
      success: true,
      data: null,
    };
  }

  try {
    let query = supabaseAdmin
      .from("employees")
      .select(
        `
          id,
          employee_code,
          first_name_th,
          last_name_th
        `
      )
      .limit(1);

    if (
      field === "work_email" ||
      field === "personal_email"
    ) {
      query = query.ilike(
        field,
        value
      );
    } else {
      query = query.eq(
        field,
        value
      );
    }

    const {
      data,
      error,
    } = await query.maybeSingle();

    if (error) {
      return {
        success: false,
        data: null,
        error,
      };
    }

    return {
      success: true,
      data: data || null,
    };
  } catch (error) {
    return {
      success: false,
      data: null,
      error,
    };
  }
}

async function checkEmployeeDuplicates(employee) {
  try {
    const duplicateRules = [
      {
        field: "citizen_id",

        value:
          employee.citizen_id,

        duplicateMessage:
          "เลขบัตรประชาชนนี้มีอยู่ในระบบแล้ว",

        checkErrorMessage:
          "ไม่สามารถตรวจสอบเลขบัตรประชาชนซ้ำได้",
      },

      {
        field: "passport_no",

        value:
          employee.passport_no,

        duplicateMessage:
          "เลขหนังสือเดินทางนี้มีอยู่ในระบบแล้ว",

        checkErrorMessage:
          "ไม่สามารถตรวจสอบเลขหนังสือเดินทางซ้ำได้",
      },

      {
        field: "work_email",

        value:
          employee.work_email,

        duplicateMessage:
          "อีเมลบริษัทนี้มีอยู่ในระบบแล้ว",

        checkErrorMessage:
          "ไม่สามารถตรวจสอบอีเมลบริษัทซ้ำได้",
      },
    ];

    for (
      const rule of duplicateRules
    ) {
      if (!rule.value) {
        continue;
      }

      const result =
        await findDuplicateEmployee({
          field:
            rule.field,

          value:
            rule.value,
        });

      if (!result.success) {
        return {
          success: false,

          message:
            rule.checkErrorMessage,

          status: 500,

          error:
            result.error,
        };
      }

      if (result.data) {
        return {
          success: false,

          message:
            rule.duplicateMessage,

          status: 409,

          duplicate: {
            field:
              rule.field,

            employee_id:
              result.data.id,

            employee_code:
              result.data
                .employee_code,

            employee_name:
              `${result.data.first_name_th || ""} ${result.data.last_name_th || ""}`.trim(),
          },
        };
      }
    }

    return {
      success: true,
    };
  } catch (error) {
    console.error(
      "checkEmployeeDuplicates exception:",
      error
    );

    return {
      success: false,

      message:
        "เกิดข้อผิดพลาดในการตรวจสอบข้อมูลพนักงานซ้ำ",

      status: 500,

      error,
    };
  }
}

async function validatePositionArchitecture({positionFamilyId,positionLevelId,positionId,jobId = null,}) {
  try {
    if (!positionFamilyId) {
      return {
        success: false,

        status: 400,

        message:
          "กรุณาเลือกกลุ่มสายงาน",
      };
    }

    if (!positionLevelId) {
      return {
        success: false,

        status: 400,

        message:
          "กรุณาเลือกระดับตำแหน่ง",
      };
    }

    if (!positionId) {
      return {
        success: false,

        status: 400,

        message:
          "กรุณาเลือกตำแหน่ง",
      };
    }

    /* -----------------------------------------------------
       Validate Family
    ----------------------------------------------------- */

    const {
      data: family,
      error: familyError,
    } = await supabaseAdmin
      .from(
        "position_families"
      )
      .select(
        `
          id,
          family_code,
          family_name,
          status
        `
      )
      .eq(
        "id",
        positionFamilyId
      )
      .maybeSingle();

    if (familyError) {
      return {
        success: false,

        status:
          getErrorStatus(
            familyError
          ),

        message:
          "ไม่สามารถตรวจสอบกลุ่มสายงานได้",

        error:
          familyError,
      };
    }

    if (!family) {
      return {
        success: false,

        status: 404,

        message:
          "ไม่พบกลุ่มสายงานที่เลือก",
      };
    }

    if (
      family.status &&
      family.status !== "active"
    ) {
      return {
        success: false,

        status: 400,

        message:
          "กลุ่มสายงานที่เลือกไม่ได้เปิดใช้งาน",
      };
    }

    /* -----------------------------------------------------
       Validate Level
    ----------------------------------------------------- */

    const {
      data: level,
      error: levelError,
    } = await supabaseAdmin
      .from(
        "position_levels"
      )
      .select(
        `
          id,
          level_code,
          level_name,
          status
        `
      )
      .eq(
        "id",
        positionLevelId
      )
      .maybeSingle();

    if (levelError) {
      return {
        success: false,

        status:
          getErrorStatus(
            levelError
          ),

        message:
          "ไม่สามารถตรวจสอบระดับตำแหน่งได้",

        error:
          levelError,
      };
    }

    if (!level) {
      return {
        success: false,

        status: 404,

        message:
          "ไม่พบระดับตำแหน่งที่เลือก",
      };
    }

    if (
      level.status &&
      level.status !== "active"
    ) {
      return {
        success: false,

        status: 400,

        message:
          "ระดับตำแหน่งที่เลือกไม่ได้เปิดใช้งาน",
      };
    }

    /* -----------------------------------------------------
       Validate Family ↔ Level Mapping
    ----------------------------------------------------- */

    const {
      data: familyLevel,
      error:
        familyLevelError,
    } = await supabaseAdmin
      .from(
        "position_family_levels"
      )
      .select(
        `
          id,
          position_family_id,
          position_level_id
        `
      )
      .eq(
        "position_family_id",
        positionFamilyId
      )
      .eq(
        "position_level_id",
        positionLevelId
      )
      .maybeSingle();

    if (familyLevelError) {
      return {
        success: false,

        status:
          getErrorStatus(
            familyLevelError
          ),

        message:
          "ไม่สามารถตรวจสอบระดับของกลุ่มสายงานได้",

        error:
          familyLevelError,
      };
    }

    if (!familyLevel) {
      return {
        success: false,

        status: 400,

        message:
          "ระดับตำแหน่งที่เลือกไม่ได้อยู่ในกลุ่มสายงานนี้",
      };
    }

    /* -----------------------------------------------------
       Validate Position
    ----------------------------------------------------- */

    const {
      data: position,
      error:
        positionError,
    } = await supabaseAdmin
      .from("positions")
      .select(
        `
          id,
          position_code,
          position_name,
          position_family_id,
          job_id,
          is_manager,
          is_executive,
          status
        `
      )
      .eq(
        "id",
        positionId
      )
      .maybeSingle();

    if (positionError) {
      return {
        success: false,

        status:
          getErrorStatus(
            positionError
          ),

        message:
          "ไม่สามารถตรวจสอบตำแหน่งได้",

        error:
          positionError,
      };
    }

    if (!position) {
      return {
        success: false,

        status: 404,

        message:
          "ไม่พบตำแหน่งที่เลือก",
      };
    }

    if (
      position.status !==
      "active"
    ) {
      return {
        success: false,

        status: 400,

        message:
          "ตำแหน่งที่เลือกไม่ได้เปิดใช้งาน",
      };
    }

    if (
      position.position_family_id !==
      positionFamilyId
    ) {
      return {
        success: false,

        status: 400,

        message:
          "ตำแหน่งที่เลือกไม่ได้อยู่ในกลุ่มสายงานนี้",
      };
    }

    /* -----------------------------------------------------
       Validate Job
    ----------------------------------------------------- */

    const resolvedJobId =
      jobId ||
      position.job_id ||
      null;

    if (
      jobId &&
      position.job_id &&
      jobId !==
        position.job_id
    ) {
      return {
        success: false,

        status: 400,

        message:
          "บทบาทงานที่เลือกไม่ตรงกับตำแหน่ง",
      };
    }

    if (resolvedJobId) {
      const {
        data: job,
        error: jobError,
      } = await supabaseAdmin
        .from("jobs")
        .select(
          `
            id,
            job_code,
            job_name,
            status
          `
        )
        .eq(
          "id",
          resolvedJobId
        )
        .maybeSingle();

      if (jobError) {
        return {
          success: false,

          status:
            getErrorStatus(
              jobError
            ),

          message:
            "ไม่สามารถตรวจสอบบทบาทงานได้",

          error:
            jobError,
        };
      }

      if (!job) {
        return {
          success: false,

          status: 404,

          message:
            "ไม่พบบทบาทงานที่เลือก",
        };
      }

      if (
        job.status &&
        job.status !==
          "active"
      ) {
        return {
          success: false,

          status: 400,

          message:
            "บทบาทงานที่เลือกไม่ได้เปิดใช้งาน",
        };
      }

      return {
        success: true,

        data: {
          family,

          level,

          familyLevel,

          position,

          job,

          resolvedJobId,
        },
      };
    }

    return {
      success: true,

      data: {
        family,

        level,

        familyLevel,

        position,

        job: null,

        resolvedJobId: null,
      },
    };
  } catch (error) {
    console.error(
      "validatePositionArchitecture exception:",
      error
    );

    return {
      success: false,

      status: 500,

      message:
        "เกิดข้อผิดพลาดในการตรวจสอบโครงสร้างตำแหน่ง",

      error,
    };
  }
}

export async function GET(req) {
  try {
    /* =======================================================
       Permission + Scope

       Enterprise Rule:
       - ต้องมี ems.employees.view
       - ตัวเองเห็นได้เสมอเมื่อมี Permission นี้
       - คนอื่นต้องอยู่ใน Scope ของ Login User
       - Search / Filter ยังจำกัดทั้ง Self และ Scoped Rows
    ========================================================= */

    const guard = await requireScopedAccess(
      "ems.employees",
      "view"
    );

    if (!guard.ok) {
      return guard.response;
    }

    const currentEmployeeId =
      guard?.access?.employee_id ||
      guard?.access?.user?.employee_id ||
      guard?.user?.employee_id ||
      guard?.employee_id ||
      null;

    const { searchParams } = new URL(req.url);

    /* -----------------------------------------------------
       GENERAL PARAMETERS
    ----------------------------------------------------- */

    const search = sanitizeSearch(
      searchParams.get("search")
    );

    const all = parseBoolean(
      searchParams.get("all"),
      false
    );

    const includeSummary = parseBoolean(
      searchParams.get("include_summary"),
      false
    );

    const listView = parseBoolean(
      searchParams.get("list_view"),
      false
    );

    const summaryOnly = parseBoolean(
      searchParams.get("summary_only"),
      false
    );

    const page = parsePositiveInteger(
      searchParams.get("page"),
      DEFAULT_PAGE
    );

    const pageSize = parsePositiveInteger(
      searchParams.get("pageSize"),
      DEFAULT_PAGE_SIZE,
      MAX_PAGE_SIZE
    );

    const sortField = normalizeSortField(
      searchParams.get("sort_field")
    );

    const sortDirection = normalizeSortDirection(
      searchParams.get("sort_direction")
    );

    /* -----------------------------------------------------
       ORGANIZATION FILTERS
    ----------------------------------------------------- */

    const companyId = getFilterValue(
      searchParams,
      "company_id"
    );

    const branchGroupId = getFilterValue(
      searchParams,
      "branch_group_id"
    );

    const branchId = getFilterValue(
      searchParams,
      "branch_id"
    );

    const departmentId = getFilterValue(
      searchParams,
      "department_id"
    );

    const divisionId = getFilterValue(
      searchParams,
      "division_id"
    );

    const unitId = getFilterValue(
      searchParams,
      "unit_id"
    );

    /* -----------------------------------------------------
       JOB ARCHITECTURE FILTERS
    ----------------------------------------------------- */

    const positionFamilyId = getFilterValue(
      searchParams,
      "position_family_id"
    );

    const positionLevelId = getFilterValue(
      searchParams,
      "position_level_id"
    );

    const positionId = getFilterValue(
      searchParams,
      "position_id"
    );

    const jobId = getFilterValue(
      searchParams,
      "job_id"
    );

    /* -----------------------------------------------------
       COST STRUCTURE FILTERS
    ----------------------------------------------------- */

    const businessUnitId = getFilterValue(
      searchParams,
      "business_unit_id"
    );

    const costCenterId = getFilterValue(
      searchParams,
      "cost_center_id"
    );

    const profitCenterId = getFilterValue(
      searchParams,
      "profit_center_id"
    );

    /* -----------------------------------------------------
       EMPLOYEE FILTERS
    ----------------------------------------------------- */

    const status = getFilterValue(
      searchParams,
      "status"
    );

    const excludedEmployeeCodes = String(
      searchParams.get("exclude_employee_codes") || ""
    )
      .split(",")
      .map((code) => code.trim())
      .filter(Boolean);

    const employeeStatusId = getFilterValue(
      searchParams,
      "employee_status_id"
    );

    const employmentTypeId = getFilterValue(
      searchParams,
      "employment_type_id"
    );

    const startWorkDateFrom = getFilterValue(
      searchParams,
      "start_work_date_from"
    );

    const startWorkDateTo = getFilterValue(
      searchParams,
      "start_work_date_to"
    );

    const genderId = getFilterValue(
      searchParams,
      "gender_id"
    );

    const nationalityId = getFilterValue(
      searchParams,
      "nationality_id"
    );

    const countryId = getFilterValue(
      searchParams,
      "country_id"
    );

    /* -----------------------------------------------------
       PAYROLL FILTERS
    ----------------------------------------------------- */

    const payrollCompanyId = getFilterValue(
      searchParams,
      "payroll_company_id"
    );

    const payrollTypeId = getFilterValue(
      searchParams,
      "payroll_type_id"
    );

    const payrollGroupId = getFilterValue(
      searchParams,
      "payroll_group_id"
    );

    const positionLevelBandId = getFilterValue(
      searchParams,
      "position_level_band_id"
    );

    /* -----------------------------------------------------
       ACCOUNT FILTERS
    ----------------------------------------------------- */

    const hasUserAccount = getFilterValue(
      searchParams,
      "has_user_account"
    );

    /* -----------------------------------------------------
       VALIDATION
    ----------------------------------------------------- */

    const filterValidationError = validateEmployeeFilters({
      companyId,
      branchGroupId,
      branchId,
      departmentId,
      divisionId,
      unitId,
      positionFamilyId,
      positionLevelId,
      positionId,
      jobId,
      businessUnitId,
      costCenterId,
      profitCenterId,
      employeeStatusId,
      employmentTypeId,
      genderId,
      nationalityId,
      payrollCompanyId,
      payrollTypeId,
      payrollGroupId,
      positionLevelBandId,
    });

    if (filterValidationError) {
      return errorResponse(
        filterValidationError,
        { status: 400 }
      );
    }

    const statusValidationError =
      validateEmployeeStatusFilter(status);

    if (statusValidationError) {
      return errorResponse(
        statusValidationError,
        { status: 400 }
      );
    }

    const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);
    if ((startWorkDateFrom && !validDate(startWorkDateFrom)) ||
        (startWorkDateTo && !validDate(startWorkDateTo))) {
      return errorResponse("รูปแบบวันที่เริ่มงานไม่ถูกต้อง", { status: 400 });
    }
    if (startWorkDateFrom && startWorkDateTo && startWorkDateFrom > startWorkDateTo) {
      return errorResponse("วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด", { status: 400 });
    }

    /* =====================================================
       ACCOUNT IDS FOR has_user_account=false
    ===================================================== */

    let employeeIdsWithAccount = [];

    if (hasUserAccount === "false") {
      const {
        data: accountRows,
        error: accountError,
      } = await supabaseAdmin
        .from("user_accounts")
        .select("employee_id")
        .not("employee_id", "is", null);

      if (accountError) {
        console.error(
          "GET employee account filter error:",
          accountError
        );

        return errorResponse(
          "ไม่สามารถกรองพนักงานที่ไม่มีบัญชีผู้ใช้งานได้",
          {
            status: getErrorStatus(accountError),
            error: mapEmployeeDatabaseError(accountError),
            details: getDatabaseErrorDetails(accountError),
          }
        );
      }

      employeeIdsWithAccount = (accountRows || [])
        .map((item) => item.employee_id)
        .filter(Boolean);
    }

    /* =====================================================
       SHARED FILTER BUILDER

       ใช้ตัวเดียวกันทั้ง Self Query และ Scoped Query
       เพื่อไม่ให้ Self ฝืน Search/Filter ที่ผู้ใช้เลือก
    ===================================================== */

    const applyListFilters = (inputQuery) => {
      let query = inputQuery;

      query = query.eq("is_deleted", false);

      for (const employeeCode of excludedEmployeeCodes) {
        query = query.neq("employee_code", employeeCode);
      }

      if (search) {
        query = query.or(
          [
            `employee_code.ilike.%${search}%`,
            `first_name_th.ilike.%${search}%`,
            `middle_name_th.ilike.%${search}%`,
            `last_name_th.ilike.%${search}%`,
            `first_name_en.ilike.%${search}%`,
            `middle_name_en.ilike.%${search}%`,
            `last_name_en.ilike.%${search}%`,
            `nickname_th.ilike.%${search}%`,
            `nickname_en.ilike.%${search}%`,
            `nick_name.ilike.%${search}%`,
            `citizen_id.ilike.%${search}%`,
            `passport_no.ilike.%${search}%`,
            `tax_id.ilike.%${search}%`,
            `social_security_no.ilike.%${search}%`,
            `mobile_phone.ilike.%${search}%`,
            `home_phone.ilike.%${search}%`,
            `work_phone.ilike.%${search}%`,
            `phone.ilike.%${search}%`,
            `personal_email.ilike.%${search}%`,
            `work_email.ilike.%${search}%`,
            `email.ilike.%${search}%`,
            `line_id.ilike.%${search}%`,
            `birth_place.ilike.%${search}%`,
            `birth_postcode.ilike.%${search}%`,
          ].join(",")
        );
      }

      if (companyId) {
        query = query.eq("company_id", companyId);
      }

      if (branchGroupId) {
        query = query.eq("branch_group_id", branchGroupId);
      }

      if (branchId) {
        query = query.eq("branch_id", branchId);
      }

      if (departmentId) {
        query = query.eq("department_id", departmentId);
      }

      if (divisionId) {
        query = query.eq("division_id", divisionId);
      }

      if (unitId) {
        query = query.eq("unit_id", unitId);
      }

      if (startWorkDateFrom) query = query.gte("start_work_date", startWorkDateFrom);
      if (startWorkDateTo) query = query.lte("start_work_date", startWorkDateTo);

      if (positionFamilyId) {
        query = query.eq("position_family_id", positionFamilyId);
      }

      if (positionLevelId) {
        query = query.eq("position_level_id", positionLevelId);
      }

      if (positionId) {
        query = query.eq("position_id", positionId);
      }

      if (jobId) {
        query = query.eq("job_id", jobId);
      }

      if (businessUnitId) {
        query = query.eq("business_unit_id", businessUnitId);
      }

      if (costCenterId) {
        query = query.eq("cost_center_id", costCenterId);
      }

      if (profitCenterId) {
        query = query.eq("profit_center_id", profitCenterId);
      }

      if (status) {
        query = query.eq("status", status);
      }

      if (employeeStatusId) {
        query = query.eq("employee_status_id", employeeStatusId);
      }

      if (employmentTypeId) {
        query = query.eq("employment_type_id", employmentTypeId);
      }

      if (genderId) {
        query = query.eq("gender_id", genderId);
      }

      if (nationalityId) {
        query = query.eq("nationality_id", nationalityId);
      }

      if (countryId) {
        query = query.eq("country_id", countryId);
      }

      if (payrollCompanyId) {
        query = query.eq("payroll_company_id", payrollCompanyId);
      }

      if (payrollTypeId) {
        query = query.eq("payroll_type_id", payrollTypeId);
      }

      if (payrollGroupId) {
        query = query.eq("payroll_group_id", payrollGroupId);
      }

      if (positionLevelBandId) {
        query = query.eq(
          "position_level_band_id",
          positionLevelBandId
        );
      }

      if (hasUserAccount === "true") {
        query = query.not("user_accounts", "is", null);
      }

      if (
        hasUserAccount === "false" &&
        employeeIdsWithAccount.length > 0
      ) {
        query = query.not(
          "id",
          "in",
          `(${employeeIdsWithAccount.join(",")})`
        );
      }

      return query;
    };

    if (summaryOnly) {
      const summary = await getEmployeeSummary({
        guard,
        currentEmployeeId,
        companyId,
        branchGroupId,
        branchId,
        departmentId,
        divisionId,
        unitId,
        positionFamilyId,
        positionLevelId,
        positionId,
        jobId,
        employeeStatusId,
        employmentTypeId,
        status,
      });

      const total = Number(summary?.total || 0);
      return successResponse([], {
        pagination: {
          page: 1,
          pageSize: 0,
          total,
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false,
        },
        meta: {
          summary: summary || {
            total: 0,
            active: 0,
            inactive: 0,
            probation: 0,
            regular: 0,
            resigned: 0,
          },
          summaryOnly: true,
        },
      });
    }

    /* =====================================================
       1. LOAD SELF

       สำคัญ:
       - ไม่ apply Scope กับ Query นี้
       - แต่ Permission ผ่าน guard แล้ว
       - Filter/Search ยังบังคับตามปกติ
    ===================================================== */

    let selfEmployee = null;

    if (currentEmployeeId) {
      let selfQuery = supabaseAdmin
        .from("employees")
        .select(listView ? EMPLOYEE_LIST_SELECT : EMPLOYEE_DETAIL_SELECT)
        .eq("id", currentEmployeeId);

      selfQuery = applyListFilters(selfQuery);

      const {
        data: selfData,
        error: selfError,
      } = await selfQuery.maybeSingle();

      if (selfError) {
        console.error(
          "GET /api/admin/employees self query error:",
          selfError
        );
      } else {
        selfEmployee = selfData || null;
      }
    }

    const includeSelf = Boolean(selfEmployee);

    /* =====================================================
       2. SCOPED EMPLOYEES

       ตัวเองถูก exclude จาก Scoped Query เสมอ
       เพื่อไม่ให้ซ้ำ และทำ Pagination ได้ถูกต้อง
    ===================================================== */

    let query = supabaseAdmin
      .from("employees")
      .select(
        listView ? EMPLOYEE_LIST_SELECT : EMPLOYEE_DETAIL_SELECT,
        {
          count: all ? undefined : "exact",
        }
      );

    query = guard.applyEmployeeScope(query);

    if (currentEmployeeId) {
      query = query.neq("id", currentEmployeeId);
    }

    query = applyListFilters(query);

    query = query
      .order(sortField, {
        ascending: sortDirection === "asc",
        nullsFirst: false,
      })
      .order("employee_code", {
        ascending: true,
      });

    /* =====================================================
       3. PAGINATION

       ถ้า Self ผ่าน Search/Filter:
       - Self เป็น Row แรกของหน้า 1
       - Scoped rows เลื่อน Offset ไป 1
       - หน้า 2/3/... ไม่ข้ามหรือซ้ำ
    ===================================================== */

    let discardFetchedRows = false;

    if (all) {
      const scopedLimit = Math.max(
        ALL_LIMIT - (includeSelf ? 1 : 0),
        0
      );

      query = query.limit(scopedLimit);
    } else {
      const globalFrom =
        (page - 1) * pageSize;

      const rowsForThisPage =
        includeSelf && page === 1
          ? Math.max(pageSize - 1, 0)
          : pageSize;

      const scopedFrom = includeSelf
        ? Math.max(globalFrom - 1, 0)
        : globalFrom;

      if (rowsForThisPage === 0) {
        /*
         * ยังต้อง execute เพื่อให้ count ถูกต้อง
         * แต่จะ discard data row ที่ fetch มา
         */
        discardFetchedRows = true;
        query = query.range(
          scopedFrom,
          scopedFrom
        );
      } else {
        const scopedTo =
          scopedFrom +
          rowsForThisPage -
          1;

        query = query.range(
          scopedFrom,
          scopedTo
        );
      }
    }

    const {
      data,
      error,
      count,
    } = await query;

    if (error) {
      console.error(
        "GET /api/admin/employees error:",
        error
      );

      return errorResponse(
        "ไม่สามารถโหลดข้อมูลพนักงานได้",
        {
          status: getErrorStatus(error),
          error: mapEmployeeDatabaseError(error),
          details: getDatabaseErrorDetails(error),
        }
      );
    }

    let scopedRows = Array.isArray(data)
      ? data
      : [];

    if (discardFetchedRows) {
      scopedRows = [];
    }

    const rows =
      includeSelf && (all || page === 1)
        ? [selfEmployee, ...scopedRows]
        : scopedRows;

    /* -----------------------------------------------------
       ALL RESPONSE
    ----------------------------------------------------- */

    if (all) {
      return successResponse(
        rows,
        {
          meta: {
            total: rows.length,
            limit: ALL_LIMIT,
            all: true,
            selfIncluded: includeSelf,
            currentEmployeeId,
          },
        }
      );
    }

    /* -----------------------------------------------------
       PAGINATION RESPONSE
    ----------------------------------------------------- */

    const scopedTotal = Number(count || 0);

    const total =
      scopedTotal +
      (includeSelf ? 1 : 0);

    const totalPages = Math.max(
      Math.ceil(total / pageSize),
      1
    );

    /* -----------------------------------------------------
       SUMMARY = SELF + SCOPE
    ----------------------------------------------------- */

    let summary = null;

    if (includeSummary) {
      summary = await getEmployeeSummary({
        guard,
        currentEmployeeId,
        companyId,
        branchGroupId,
        branchId,
        departmentId,
        divisionId,
        unitId,
        positionFamilyId,
        positionLevelId,
        positionId,
        jobId,
        employeeStatusId,
        employmentTypeId,
        status,
      });
    }

    return successResponse(
      rows,
      {
        pagination: {
          page,
          pageSize,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },

        meta: {
          sortField,
          sortDirection,
          search: search || null,

          access: {
            currentEmployeeId,
            selfIncluded: includeSelf,
            rule: "SELF_PLUS_SCOPE",
          },

          filters: {
            companyId,
            branchGroupId,
            branchId,
            departmentId,
            divisionId,
            unitId,
            positionFamilyId,
            positionLevelId,
            positionId,
            jobId,
            businessUnitId,
            costCenterId,
            profitCenterId,
            employeeStatusId,
            employmentTypeId,
            genderId,
            nationalityId,
            countryId,
            payrollCompanyId,
            payrollTypeId,
            payrollGroupId,
            positionLevelBandId,
            status,
            hasUserAccount,
          },

          summary,
        },
      }
    );
  } catch (error) {
    console.error(
      "GET /api/admin/employees exception:",
      error
    );

    return errorResponse(
      "เกิดข้อผิดพลาดในการโหลดข้อมูลพนักงาน",
      {
        status: 500,
        error: error?.message || "Unknown error",
        details: getDatabaseErrorDetails(error),
      }
    );
  }
}

export async function POST(req) {
  try {
    /* -----------------------------------------------------
       READ BODY
    ----------------------------------------------------- */

    let body = null;

    try {
      body = await req.json();
    } catch (error) {
      return errorResponse(
        "รูปแบบ Request Body ไม่ถูกต้อง",
        {
          status: 400,

          error:
            error?.message ||
            null,
        }
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return errorResponse(
        "Request Body ต้องเป็น Object",
        {
          status: 400,
        }
      );
    }

    /* -----------------------------------------------------
       NORMALIZE WIZARD PAYLOAD
    ----------------------------------------------------- */

    const employee =
      normalizeEmployeePayload(
        body
      );

    /*
      Salary Band เป็นส่วนของ Job/Compensation architecture
      บังคับให้รับค่าจาก Wizard แม้ normalizeEmployeePayload
      เวอร์ชันเก่ายังไม่ได้ map field นี้
    */
    employee.position_level_band_id =
      employee.position_level_band_id ||
      cleanNullableText(
        body.position_level_band_id
      );

    const guard = await requireScopedAccess("ems.employees","create");
    if (!guard.ok) {
      return guard.response;
    }


    /* -----------------------------------------------------
   RESOLVE EMPLOYMENT TYPE DEFAULTS

   employment_types
     → default_employee_status_id
     → employee_statuses
----------------------------------------------------- */

if (
  employee.employment_type_id
) {
  if (
    !isUuid(
      employee.employment_type_id
    )
  ) {
    return errorResponse(
      "ประเภทการจ้างไม่ถูกต้อง",
      {
        status: 400,
      }
    );
  }

  const {
    data: employmentType,
    error: employmentTypeError,
  } = await supabaseAdmin
    .from("employment_types")
    .select(`
      id,
      type_code,
      type_name,
      status,
      probation_required,
      probation_days,
      auto_confirm_after_probation,
      default_employee_status_id
    `)
    .eq(
      "id",
      employee.employment_type_id
    )
    .maybeSingle();

  if (employmentTypeError) {
    return errorResponse(
      "ไม่สามารถตรวจสอบประเภทการจ้างได้",
      {
        status:
          getErrorStatus(
            employmentTypeError
          ),

        error:
          employmentTypeError.message,

        details:
          getDatabaseErrorDetails(
            employmentTypeError
          ),
      }
    );
  }

  if (!employmentType) {
    return errorResponse(
      "ไม่พบประเภทการจ้างที่เลือก",
      {
        status: 404,
      }
    );
  }

  if (
    employmentType.status !==
    "active"
  ) {
    return errorResponse(
      "ประเภทการจ้างที่เลือกไม่ได้เปิดใช้งาน",
      {
        status: 400,
      }
    );
  }

  /* =====================================================
     Default Employee Status

     เป็น DEFAULT
     ถ้า Frontend ยังไม่ได้ส่ง employee_status_id
     ให้ใช้ค่าจาก employment_types
  ===================================================== */

  if (
    !employee.employee_status_id &&
    employmentType
      .default_employee_status_id
  ) {
    employee.employee_status_id =
      employmentType
        .default_employee_status_id;
  }

  /* =====================================================
     Default Probation Days
  ===================================================== */

  if (
    employmentType
      .probation_required
  ) {
    employee.probation_days =
      Number(
        employmentType
          .probation_days || 0
      );
  }
}

    const account =
      normalizeAccountPayload(
        body
      );

    const codeRequest =
      normalizeEmployeeCodeRequest(
        body
      );

    const initialBankAccount =
      normalizeInitialBankAccount(
        body
      );

    const initialBankAccountEnabled =
      hasInitialBankAccount(
        initialBankAccount
      );

    const initialBankAccountValidationError =
      validateInitialBankAccount(
        initialBankAccount
      );

    if (
      initialBankAccountValidationError
    ) {
      return errorResponse(
        initialBankAccountValidationError,
        {
          status: 400,
        }
      );
    }

    /* -----------------------------------------------------
       VALIDATE CREATE PAYLOAD
    ----------------------------------------------------- */

    const validationError =
      validateEmployeeCreatePayload({
        employee,
        account,
        codeRequest,
      });

    if (validationError) {
      return errorResponse(
        validationError,
        {
          status: 400,
        }
      );
    }

    if (employee.status === "resigned" && (!employee.resignation_date || !cleanText(body.resignation_reason))) {
      return errorResponse("กรุณาระบุวันที่ทำงานวันสุดท้ายและเหตุผลการลาออก", { status: 400 });
    }

    /* -----------------------------------------------------
       CURRENT USER SCOPE

       ใช้ Scope ของรหัสพนักงานที่ Login อยู่เท่านั้น
       หลาย ID ในระดับเดียวกัน = OR
       คนละระดับที่มี Scope = AND
    ----------------------------------------------------- */

    if (!guard.canAccessEmployee(employee)) {
      return errorResponse(
        "คุณไม่มีสิทธิ์เพิ่มพนักงานใน Scope องค์กรที่เลือก",
        {
          status: 403,
        }
      );
    }

    /* -----------------------------------------------------
       INITIAL STATUTORY PROFILE

       Employee Wizard ส่งข้อมูล Tax / ภ.ง.ด. / SSO
       เข้ามาพร้อมการสร้างพนักงาน

       ใช้ Permission + Organization Scope ของ
       ems.employees.create ที่ตรวจผ่าน guard ด้านบนแล้ว
       เพื่อให้การสร้างข้อมูลเริ่มต้นเป็นส่วนหนึ่งของ Employee Wizard
    ----------------------------------------------------- */

    const initialStatutoryEnabled =
      hasEmployeeStatutoryPayload(
        body
      );

    let initialStatutoryProfile = null;

    if (initialStatutoryEnabled) {
      initialStatutoryProfile =
        normalizeEmployeeStatutoryPayload(
          body,
          {
            employee,
          }
        );

      /*
       * SSO-only:
       * employee_statutory_profiles บังคับ Tax Identity เป็น NOT NULL
       * แม้บริษัทไม่นำส่งภาษี จึงต้องคง Identity ของพนักงานไว้
       * และล้างเฉพาะข้อมูลกลุ่มการยื่น/นำส่งภาษี
       */
      const taxWithholdingEnabled =
        parseBoolean(
          body?.tax_withholding_enabled,
          false
        );

      if (!taxWithholdingEnabled) {
        const statutoryIdentityType =
          initialStatutoryProfile
            ?.tax_identity_type ||
          (employee?.citizen_id
            ? "citizen_id"
            : employee?.passport_no
              ? "passport"
              : null);

        const statutoryIdentityNo =
          initialStatutoryProfile
            ?.tax_identification_no ||
          (statutoryIdentityType ===
          "citizen_id"
            ? employee?.citizen_id
            : statutoryIdentityType ===
                "passport"
              ? employee?.passport_no
              : null);

        initialStatutoryProfile = {
          ...initialStatutoryProfile,

          tax_identity_type:
            statutoryIdentityType,
          tax_identification_no:
            statutoryIdentityNo,
          tax_filing_form_code: null,
          tax_resident_status: null,
          tax_withholding_company_id: null,
        };
      }

      const statutoryValidationError =
        validateEmployeeStatutoryPayload(
          initialStatutoryProfile,
          employee
        );

      if (statutoryValidationError) {
        return errorResponse(
          statutoryValidationError,
          {
            status: 400,
          }
        );
      }

      const statutoryCompaniesResult =
        await validateEmployeeStatutoryCompanies(
          initialStatutoryProfile
        );

      if (!statutoryCompaniesResult.ok) {
        return errorResponse(
          statutoryCompaniesResult.message,
          {
            status:
              statutoryCompaniesResult.error
                ? getErrorStatus(
                    statutoryCompaniesResult.error
                  )
                : 400,

            error:
              statutoryCompaniesResult.error
                ?.message ||
              null,

            details:
              getDatabaseErrorDetails(
                statutoryCompaniesResult.error
              ),
          }
        );
      }

      /*
       * Legacy compatibility
       * Source of Truth ของ Statutory อยู่ที่
       * employee_statutory_profiles
       */
      employee.tax_id =
        initialStatutoryProfile
          .tax_identification_no ||
        employee.tax_id ||
        null;

      employee.social_security_no =
        initialStatutoryProfile
          .social_security_registered
          ? initialStatutoryProfile
              .social_security_no
          : null;
    }

    /* -----------------------------------------------------
       INITIAL BANK ACCOUNT MASTER VALIDATION

       ข้อมูลบัญชีธนาคารเริ่มต้นเป็นส่วนหนึ่งของ Employee Wizard
       ใช้ Permission + Organization Scope ของ
       ems.employees.create ที่ตรวจผ่าน guard ด้านบนแล้ว
    ----------------------------------------------------- */

    if (initialBankAccountEnabled) {
      if (
        !isUuid(
          initialBankAccount.bank_id
        )
      ) {
        return errorResponse(
          "ธนาคารไม่ถูกต้อง",
          {
            status: 400,
          }
        );
      }

      if (
        initialBankAccount.payment_method_id &&
        !isUuid(
          initialBankAccount.payment_method_id
        )
      ) {
        return errorResponse(
          "วิธีการจ่ายเงินไม่ถูกต้อง",
          {
            status: 400,
          }
        );
      }

      const [
        bankResult,
        paymentMethodResult,
        duplicateBankAccountResult,
      ] =
        await Promise.all([
          supabaseAdmin
            .from(
              "banks"
            )
            .select(
              "id, status"
            )
            .eq(
              "id",
              initialBankAccount.bank_id
            )
            .maybeSingle(),

          initialBankAccount.payment_method_id
            ? supabaseAdmin
                .from(
                  "payment_methods"
                )
                .select(
                  "id, status, supports_payroll"
                )
                .eq(
                  "id",
                  initialBankAccount.payment_method_id
                )
                .maybeSingle()
            : Promise.resolve({
                data: null,
                error: null,
              }),

          supabaseAdmin
            .from(
              "employee_bank_accounts"
            )
            .select(
              "id"
            )
            .eq(
              "bank_id",
              initialBankAccount.bank_id
            )
            .eq(
              "account_no",
              initialBankAccount.account_no
            )
            .maybeSingle(),
        ]);

      if (bankResult.error) {
        return errorResponse(
          "ไม่สามารถตรวจสอบธนาคารได้",
          {
            status:
              getErrorStatus(
                bankResult.error
              ),
            error:
              bankResult.error.message,
            details:
              getDatabaseErrorDetails(
                bankResult.error
              ),
          }
        );
      }

      if (
        !bankResult.data ||
        bankResult.data.status ===
          "inactive"
      ) {
        return errorResponse(
          "ธนาคารที่เลือกไม่พร้อมใช้งาน",
          {
            status: 400,
          }
        );
      }

      if (
        paymentMethodResult.error
      ) {
        return errorResponse(
          "ไม่สามารถตรวจสอบวิธีการจ่ายเงินได้",
          {
            status:
              getErrorStatus(
                paymentMethodResult.error
              ),
            error:
              paymentMethodResult.error.message,
          }
        );
      }

      if (
        initialBankAccount.payment_method_id &&
        (!paymentMethodResult.data ||
          paymentMethodResult.data.status ===
            "inactive" ||
          paymentMethodResult.data.supports_payroll ===
            false)
      ) {
        return errorResponse(
          "วิธีการจ่ายเงินที่เลือกไม่รองรับ Payroll",
          {
            status: 400,
          }
        );
      }

      if (
        duplicateBankAccountResult.error
      ) {
        return errorResponse(
          "ไม่สามารถตรวจสอบเลขบัญชีธนาคารซ้ำได้",
          {
            status:
              getErrorStatus(
                duplicateBankAccountResult.error
              ),
            error:
              duplicateBankAccountResult.error.message,
          }
        );
      }

      if (
        duplicateBankAccountResult.data
      ) {
        return errorResponse(
          "เลขบัญชีนี้มีอยู่ในธนาคารแล้ว",
          {
            status: 409,
          }
        );
      }
    }

    /* -----------------------------------------------------
       VALIDATE POSITION ARCHITECTURE

       Flow:
       Position Family
       → Position Family Level
       → Position Level
       → Position
       → Job
    ----------------------------------------------------- */

    const architectureResult =
      await validatePositionArchitecture({
        positionFamilyId:
          employee.position_family_id,

        positionLevelId:
          employee.position_level_id,

        positionId:
          employee.position_id,

        jobId:
          employee.job_id,
      });

    if (
      !architectureResult.success
    ) {
      return errorResponse(
        architectureResult.message ||
          "โครงสร้างตำแหน่งไม่ถูกต้อง",
        {
          status:
            architectureResult.status ||
            400,

          error:
            architectureResult.error
              ?.message ||
            architectureResult.error ||
            null,

          details:
            getDatabaseErrorDetails(
              architectureResult.error
            ),
        }
      );
    }

    /*
      ถ้า Frontend ไม่ส่ง job_id
      แต่ Position มี job_id
      ให้ใช้ค่าจาก Position อัตโนมัติ
    */

    if (
      !employee.job_id &&
      architectureResult.data
        ?.resolvedJobId
    ) {
      employee.job_id =
        architectureResult.data
          .resolvedJobId;
    }

    /* -----------------------------------------------------
       VALIDATE ACCOUNT OPTION

       create_user_account = false
       ไม่บังคับ role_id / auth_email
    ----------------------------------------------------- */

    if (
      account.create_user_account &&
      !account.role_id
    ) {
      return errorResponse(
        "กรุณาเลือกบทบาทผู้ใช้งาน",
        {
          status: 400,
        }
      );
    }

    /* -----------------------------------------------------
       VALIDATE ROLE

       Role 1 รายการ
       เชื่อมหลาย Permission ผ่าน role_permissions
    ----------------------------------------------------- */

    if (
      account.create_user_account &&
      account.role_id
    ) {
      const {
        data: role,
        error: roleError,
      } = await supabaseAdmin
        .from("roles")
        .select(
          `
            id,
            role_code,
            role_name,
            is_active,
            is_system
          `
        )
        .eq(
          "id",
          account.role_id
        )
        .maybeSingle();

      if (roleError) {
        return errorResponse(
          "ไม่สามารถตรวจสอบบทบาทผู้ใช้งานได้",
          {
            status:
              getErrorStatus(
                roleError
              ),

            error:
              mapEmployeeDatabaseError(
                roleError
              ),

            details:
              getDatabaseErrorDetails(
                roleError
              ),
          }
        );
      }

      if (!role) {
        return errorResponse(
          "ไม่พบบทบาทผู้ใช้งานที่เลือก",
          {
            status: 404,
          }
        );
      }

      if (
        role.is_active ===
        false
      ) {
        return errorResponse(
          "บทบาทผู้ใช้งานที่เลือกไม่ได้เปิดใช้งาน",
          {
            status: 400,
          }
        );
      }
    }

    /* -----------------------------------------------------
       VALIDATE EMPLOYEE CODE SETTING
    ----------------------------------------------------- */

    if (
      !codeRequest
        .employee_code_setting_id
    ) {
      return errorResponse(
        "กรุณาเลือกรูปแบบรหัสพนักงาน",
        {
          status: 400,
        }
      );
    }

    if (
      !codeRequest.employee_type
    ) {
      return errorResponse(
        "กรุณาเลือกประเภทสำหรับสร้างรหัสพนักงาน",
        {
          status: 400,
        }
      );
    }

    if (
      !codeRequest.running_date
    ) {
      return errorResponse(
        "กรุณาระบุวันที่ Running",
        {
          status: 400,
        }
      );
    }

    const {
      data: codeSetting,
      error: codeSettingError,
    } = await supabaseAdmin
      .from(
        "employee_code_settings"
      )
      .select(
        `
          id,
          company_id,
          code_name,
          code_pattern,
          running_digits,
          year_digits,
          executive_digit,
          thai_digit,
          non_b_digit,
          myanmar_digit,
          parttime_digit,
          running_start,
          reset_policy,
          is_default,
          effective_date,
          expire_date,
          status
        `
      )
      .eq(
        "id",
        codeRequest
          .employee_code_setting_id
      )
      .maybeSingle();

    if (codeSettingError) {
      return errorResponse(
        "ไม่สามารถตรวจสอบรูปแบบรหัสพนักงานได้",
        {
          status:
            getErrorStatus(
              codeSettingError
            ),

          error:
            mapEmployeeDatabaseError(
              codeSettingError
            ),

          details:
            getDatabaseErrorDetails(
              codeSettingError
            ),
        }
      );
    }

    if (!codeSetting) {
      return errorResponse(
        "ไม่พบรูปแบบรหัสพนักงานที่เลือก",
        {
          status: 404,
        }
      );
    }

    if (
      codeSetting.status !==
      "active"
    ) {
      return errorResponse(
        "รูปแบบรหัสพนักงานที่เลือกไม่ได้เปิดใช้งาน",
        {
          status: 400,
        }
      );
    }

    if (
      codeSetting.company_id !==
      employee.company_id
    ) {
      return errorResponse(
        "รูปแบบรหัสพนักงานไม่ได้อยู่ในบริษัทที่เลือก",
        {
          status: 400,
        }
      );
    }

    const runningDate =
      new Date(
        codeRequest.running_date
      );

    if (
      Number.isNaN(
        runningDate.getTime()
      )
    ) {
      return errorResponse(
        "วันที่ Running ไม่ถูกต้อง",
        {
          status: 400,
        }
      );
    }

    const effectiveDate =
      codeSetting.effective_date
        ? new Date(
            codeSetting
              .effective_date
          )
        : null;

    const expireDate =
      codeSetting.expire_date
        ? new Date(
            codeSetting
              .expire_date
          )
        : null;

    if (
      effectiveDate &&
      !Number.isNaN(
        effectiveDate.getTime()
      ) &&
      runningDate <
        effectiveDate
    ) {
      return errorResponse(
        "วันที่ Running อยู่ก่อนวันที่เริ่มใช้งานรูปแบบรหัสพนักงาน",
        {
          status: 400,
        }
      );
    }

    if (
      expireDate &&
      !Number.isNaN(
        expireDate.getTime()
      ) &&
      runningDate >
        expireDate
    ) {
      return errorResponse(
        "รูปแบบรหัสพนักงานหมดอายุแล้ว",
        {
          status: 400,
        }
      );
    }

    /* -----------------------------------------------------
       DUPLICATE CHECKS

       employee_code ยังตรวจไม่ได้ตรงนี้
       เพราะต้อง Reserve Running ก่อน
    ----------------------------------------------------- */

    const duplicateResult =
      await checkEmployeeDuplicates(
        employee
      );

    if (
      !duplicateResult.success
    ) {
      return errorResponse(
        duplicateResult.message,
        {
          status:
            duplicateResult.status ||
            409,

          error:
            duplicateResult.error
              ?.message ||
            null,

          details:
            duplicateResult.duplicate ||
            getDatabaseErrorDetails(
              duplicateResult.error
            ),
        }
      );
    }

    /* -----------------------------------------------------
       CREATE EMPLOYEE TRANSACTION

       Flow:
       1. Validate organization
       2. Validate payroll
       3. Validate role
       4. Reserve employee running number
       5. Generate employee code
       6. bcrypt hash employee code
       7. Create Supabase Auth user
       8. Insert employees
       9. Insert employee_compensations (Initial Base Salary)
       10. Insert user_accounts
       11. Write activity log
       12. Insert employee_bank_accounts (ถ้ามีข้อมูลบัญชีเริ่มต้น)
       13. Insert employee_statutory_profiles (Tax / ภ.ง.ด. / SSO)
    ----------------------------------------------------- */

    const result =
      await createEmployeeTransaction({
        employee,

        account,

        codeRequest,

        compensation: {
          base_salary:
            body.base_salary,
        },
        req,
      });

    if (!result.success) {
      const status =
        Number(
          result.status
        ) || 500;

      return errorResponse(
        result.message ||
          "ไม่สามารถเพิ่มพนักงานได้",
        {
          status,

          error:
            result.error?.message ||
            result.error ||
            null,

          details:
            getDatabaseErrorDetails(
              result.error
            ),
        }
      );
    }

    if (employee.status === "resigned") {
      await recordEmployeeResignation({
        employeeId: result?.data?.employee?.id,
        oldStatusId: null,
        newStatusId: employee.employee_status_id,
        effectiveDate: employee.resignation_date,
        reason: body.resignation_reason,
        actorUserAccountId: guard?.access?.id || null,
      });
    }

    /* -----------------------------------------------------
       INSERT INITIAL EMPLOYEE BANK ACCOUNT

       employee_bank_accounts แยกจาก employees
       และทำหลังได้ employee.id แล้ว
    ----------------------------------------------------- */

    let insertedBankAccount =
      null;

    if (initialBankAccountEnabled) {
      const employeeId =
        result?.data?.employee?.id ||
        null;

      if (!employeeId) {
        await rollbackCreatedEmployeeAfterRelatedDataError(
          result
        );

        return errorResponse(
          "สร้างพนักงานแล้วแต่ไม่พบ employee_id สำหรับบันทึกบัญชีธนาคาร ระบบยกเลิกการสร้างพนักงานแล้ว",
          {
            status: 500,
          }
        );
      }

      const actorId =
        guard?.access?.id ||
        null;

      const {
        data: bankAccountData,
        error: bankAccountError,
      } =
        await supabaseAdmin
          .from(
            "employee_bank_accounts"
          )
          .insert({
            employee_id:
              employeeId,

            bank_id:
              initialBankAccount.bank_id,

            payment_method_id:
              initialBankAccount.payment_method_id ||
              null,

            account_no:
              initialBankAccount.account_no,

            account_name:
              initialBankAccount.account_name,

            branch_name:
              initialBankAccount.branch_name,

            is_primary: true,

            effective_date:
              employee.start_work_date ||
              new Date()
                .toISOString()
                .slice(0, 10),

            expire_date: null,

            status: "active",

            remark:
              "สร้างจาก Employee Wizard",

            created_by:
              actorId,

            updated_by:
              actorId,
          })
          .select(
            `
              id,
              employee_id,
              bank_id,
              payment_method_id,
              account_no,
              account_name,
              branch_name,
              is_primary,
              effective_date,
              expire_date,
              status,
              remark,
              created_at,
              updated_at
            `
          )
          .single();

      if (bankAccountError) {
        console.error(
          "CREATE_INITIAL_EMPLOYEE_BANK_ACCOUNT_ERROR:",
          bankAccountError
        );

        await rollbackCreatedEmployeeAfterRelatedDataError(
          result
        );

        return errorResponse(
          "ไม่สามารถบันทึกบัญชีธนาคารเริ่มต้นได้ ระบบยกเลิกการสร้างพนักงานแล้ว",
          {
            status:
              getErrorStatus(
                bankAccountError
              ),

            error:
              bankAccountError.message,

            details:
              getDatabaseErrorDetails(
                bankAccountError
              ),
          }
        );
      }

      insertedBankAccount =
        bankAccountData;

      result.data = {
        ...result.data,
        employee_bank_account:
          insertedBankAccount,
      };
    }

    /* -----------------------------------------------------
       INSERT INITIAL EMPLOYEE STATUTORY PROFILE

       ทำหลังได้ employee.id แล้ว
       ถ้าบันทึกไม่สำเร็จ ให้ Rollback Employee + Related Data
       เพื่อไม่ให้เกิดข้อมูลครึ่งชุด
    ----------------------------------------------------- */

    let insertedStatutoryProfile =
      null;

    if (
      initialStatutoryEnabled &&
      initialStatutoryProfile
    ) {
      const employeeId =
        result?.data?.employee?.id ||
        null;

      if (!employeeId) {
        await rollbackCreatedEmployeeAfterRelatedDataError(
          result
        );

        return errorResponse(
          "สร้างพนักงานแล้วแต่ไม่พบ employee_id สำหรับบันทึกข้อมูลภาษีและประกันสังคม ระบบยกเลิกการสร้างพนักงานแล้ว",
          {
            status: 500,
          }
        );
      }

      const actorId =
        guard?.access?.id ||
        null;

      const {
        data: statutoryData,
        error: statutoryError,
      } =
        await createEmployeeStatutoryProfile({
          employeeId,
          payload:
            initialStatutoryProfile,
          actorId,
        });

      if (statutoryError) {
        console.error(
          "CREATE_INITIAL_EMPLOYEE_STATUTORY_PROFILE_ERROR:",
          statutoryError
        );

        await rollbackCreatedEmployeeAfterRelatedDataError(
          result
        );

        return errorResponse(
          "ไม่สามารถบันทึกข้อมูลภาษีและประกันสังคมเริ่มต้นได้ ระบบยกเลิกการสร้างพนักงานแล้ว",
          {
            status:
              getErrorStatus(
                statutoryError
              ),

            error:
              statutoryError.message,

            details:
              getDatabaseErrorDetails(
                statutoryError
              ),
          }
        );
      }

      insertedStatutoryProfile =
        statutoryData;

      result.data = {
        ...result.data,
        employee_statutory_profile:
          insertedStatutoryProfile,
      };
    }

    /* -----------------------------------------------------
       SUCCESS RESPONSE
    ----------------------------------------------------- */

    return successResponse(
      result.data,
      {
        status: 201,

        message:
          result.message ||
          "เพิ่มพนักงานเรียบร้อยแล้ว",

        meta: {
          accountCreated:
            Boolean(
              account
                .create_user_account
            ),

          bankAccountCreated:
            Boolean(
              insertedBankAccount
            ),

          statutoryProfileCreated:
            Boolean(
              insertedStatutoryProfile
            ),

          roleId:
            account.role_id ||
            null,

          positionArchitecture: {
            positionFamilyId:
              employee
                .position_family_id ||
              null,

            positionLevelId:
              employee
                .position_level_id ||
              null,

            positionId:
              employee.position_id ||
              null,

            jobId:
              employee.job_id ||
              null,
          },

          employeeCodeSettingId:
            codeRequest
              .employee_code_setting_id ||
            null,

          /*
            Permission ไม่ได้บันทึกตรง user_accounts

            user_accounts.role_id
              → roles.id
              → role_permissions.role_id
              → permissions.id
          */

          permissionModel:
            "role_permissions",
        },
      }
    );
  } catch (error) {
    console.error(
      "POST /api/admin/employees exception:",
      error
    );

    return errorResponse(
      "เกิดข้อผิดพลาดในการเพิ่มพนักงาน",
      {
        status: 500,

        error:
          error?.message ||
          "Unknown error",

        details:
          getDatabaseErrorDetails(
            error
          ),
      }
    );
  }
}

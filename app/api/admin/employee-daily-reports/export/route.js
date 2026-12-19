import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";

const SELECT = `
  id, employee_code, first_name_th, middle_name_th, last_name_th,
  first_name_en, middle_name_en, last_name_en, nick_name, nickname_th, nickname_en,
  gender, nationality, birth_date, citizen_id, passport_no, passport_expire_date,
  phone, mobile_phone, start_work_date, hire_date, resignation_date, termination_date, retirement_date, remark,
  company_id, branch_id, department_id, division_id, unit_id, position_level_id,
  companies:companies!employees_company_id_fkey(company_name_th,company_code),
  branches:branches!employees_branch_id_fkey(branch_name,branch_code),
  departments:departments!employees_department_id_fkey(department_name,department_code),
  divisions:divisions!employees_division_id_fkey(division_name,division_code),
  units:units!employees_unit_id_fkey(unit_name,unit_code),
  positions:positions!employees_position_id_fkey(position_name,position_code),
  position_levels:position_levels!employees_position_level_id_fkey(level_code),
  employee_statuses:employee_statuses!employees_employee_status_id_fkey(status_name,status_code)
`;

const dateOnly = (value) => String(value || "").slice(0, 10);
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
const safeCell = (value) => {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /^[=+@-]/.test(text) ? `'${text}` : text;
};
const formatDate = (value) => {
  const date = dateOnly(value);
  if (!date) return "";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
};
const fullName = (row, first, middle, last) => [row[first], row[middle], row[last]].filter(Boolean).join(" ");

async function loadCompensations(employeeIds) {
  const map = new Map();
  for (let index = 0; index < employeeIds.length; index += 100) {
    const ids = employeeIds.slice(index, index + 100);
    const { data, error } = await supabaseAdmin
      .from("employee_compensations")
      .select("employee_id,base_salary,effective_from,status")
      .in("employee_id", ids)
      .eq("status", "active")
      .order("effective_from", { ascending: false });
    if (error) throw error;
    for (const row of data || []) if (!map.has(row.employee_id)) map.set(row.employee_id, row);
  }
  return map;
}

export async function GET(request) {
  try {
    const guard = await requireScopedAccess("ems.employee_reports", "export", {
      scopeType: "employee",
      lineageScope: true,
    });
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const report = searchParams.get("report") === "exit" ? "exit" : "new";
    const audience = searchParams.get("audience") === "audit" ? "audit" : "hr";
    const from = searchParams.get("from") || "";
    const to = searchParams.get("to") || "";
    const isPreview = searchParams.get("format") === "json";
    if ((!isPreview && (!validDate(from) || !validDate(to))) || (from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to)) {
      return NextResponse.json({ success: false, error: "กรุณาระบุช่วงวันที่ให้ถูกต้อง" }, { status: 400 });
    }

    let query = supabaseAdmin.from("employees").select(SELECT).eq("is_deleted", false);
    query = guard.applyEmployeeScope(query);
    const { data, error } = await query.order("employee_code", { ascending: true });
    if (error) throw error;

    const branchId = searchParams.get("branch_id") || "";
    const departmentId = searchParams.get("department_id") || "";
    const divisionId = searchParams.get("division_id") || "";
    const unitId = searchParams.get("unit_id") || "";
    const levelId = searchParams.get("position_level_id") || "";
    const allowedExitStatuses = new Set(["RESIGNED", "RETIRED", "TERMINATED"]);

    const filtered = (data || []).filter((row) => {
      const status = String(row.employee_statuses?.status_code || "").toUpperCase();
      const date = dateOnly(report === "new" ? (row.start_work_date || row.hire_date) : (row.resignation_date || row.termination_date || row.retirement_date));
      return (
        (report === "new" ? status === "PROBATION" : allowedExitStatuses.has(status)) &&
        (!from || date >= from) && (!to || date <= to) &&
        (!branchId || row.branch_id === branchId) &&
        (!departmentId || row.department_id === departmentId) &&
        (!divisionId || row.division_id === divisionId) &&
        (!unitId || row.unit_id === unitId) &&
        (!levelId || row.position_level_id === levelId)
      );
    });

    const compensationMap = audience === "hr" ? await loadCompensations(filtered.map((row) => row.id)) : new Map();
    const readableRows = filtered.map((row) => {
      const result = {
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
        "สถานะพนักงาน": row.employee_statuses?.status_name || row.employee_statuses?.status_code,
        "เพศ": row.gender,
        "สัญชาติ": row.nationality,
        "วันเกิด": formatDate(row.birth_date),
        "เลขบัตรประชาชน": row.citizen_id,
        "เลขที่หนังสือเดินทาง": row.passport_no,
        "วันหมดอายุหนังสือเดินทาง": formatDate(row.passport_expire_date),
        "เบอร์โทรศัพท์": row.phone,
        "เบอร์มือถือ": row.mobile_phone,
        "วันที่เริ่มงาน": formatDate(row.start_work_date || row.hire_date),
        "วันที่ลาออก": formatDate(row.resignation_date || row.termination_date || row.retirement_date),
        "หมายเหตุ": row.remark,
      };
      if (audience === "hr") result["เงินเดือน"] = compensationMap.get(row.id)?.base_salary ?? "";
      return Object.fromEntries(Object.entries(result).map(([key, value]) => [key, safeCell(value)]));
    });

    if (isPreview) return NextResponse.json({ success: true, data: readableRows, total: readableRows.length });
    if (!readableRows.length) return NextResponse.json({ success: false, error: "ไม่พบพนักงานตามเงื่อนไขที่เลือก" }, { status: 404 });

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Employees");
    const headers = Object.keys(readableRows[0]);
    worksheet.columns = headers.map((header) => ({ header, key: header, width: Math.min(36, Math.max(16, header.length + 2)) }));
    readableRows.forEach((row) => worksheet.addRow(row));
    worksheet.views = [{ state: "frozen", ySplit: 1 }];
    worksheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    worksheet.getRow(1).height = 24;
    worksheet.getRow(1).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FF000000" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFC000" } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    });
    worksheet.eachRow((row) => row.eachCell((cell) => {
      cell.border = { top: { style: "thin", color: { argb: "FF808080" } }, left: { style: "thin", color: { argb: "FF808080" } }, bottom: { style: "thin", color: { argb: "FF808080" } }, right: { style: "thin", color: { argb: "FF808080" } } };
      if (row.number > 1) cell.alignment = { vertical: "middle", wrapText: true };
    }));

    const buffer = await workbook.xlsx.writeBuffer();
    const filename = `employee-${report}-report-${from}-to-${to}-${audience}.xlsx`;
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/admin/employee-daily-reports/export error:", error);
    return NextResponse.json({ success: false, error: "ไม่สามารถส่งออกรายงานได้" }, { status: 500 });
  }
}

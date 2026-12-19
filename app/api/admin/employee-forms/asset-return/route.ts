import { NextResponse } from "next/server";
import { mainAssetRows } from "./assetRows";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { requireScopedAccess } from "@/lib/auth/requireScopedAccess";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const text = (value: unknown) => String(value ?? "").trim();

function formatDateDMY(value: unknown) {
  const date = text(value);
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) return date;

  const [, year, month, day] = match;
  return `${day}-${month}-${year}`;
}

function employeeName(employee: Record<string, unknown>) {
  return (
    [employee.first_name_th, employee.middle_name_th, employee.last_name_th]
      .filter(Boolean)
      .join(" ") ||
    [employee.first_name_en, employee.last_name_en].filter(Boolean).join(" ") ||
    "ไม่ระบุชื่อ"
  );
}

async function getEmployee(employeeId: string) {
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select(
      "id,employee_code,first_name_th,middle_name_th,last_name_th,first_name_en,last_name_en,nickname_th,citizen_id,mobile_phone,work_phone,current_address_no,current_moo,current_soi,current_street,current_subdistrict,current_district,current_province,current_postcode,start_work_date,hire_date,branch_id,department_id,division_id,unit_id,position_id,position_level_id,employee_status_id,is_deleted",
    )
    .eq("id", employeeId)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function relatedName(table: string, id: unknown, column: string) {
  if (!id) return "";
  const { data, error } = await supabaseAdmin
    .from(table)
    .select(column)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return text(data?.[column]);
}

async function getEmployeeView(employee: Record<string, unknown>) {
  const [branch, department, division, unit, position, level] =
    await Promise.all([
      relatedName("branches", employee.branch_id, "branch_name"),
      relatedName("departments", employee.department_id, "department_name"),
      relatedName("divisions", employee.division_id, "division_name"),
      relatedName("units", employee.unit_id, "unit_name"),
      relatedName("positions", employee.position_id, "position_name"),
      relatedName("position_levels", employee.position_level_id, "level_code"),
    ]);

  return {
    ...employee,
    full_name: employeeName(employee),
    branch_name: branch,
    department_name: department,
    division_name: division,
    unit_name: unit,
    position_name: position,
    level_code: level,
  };
}

function drawValue(
  page: any,
  font: any,
  value: unknown,
  x: number,
  y: number,
  width = 180,
  size = 10,
) {
  const content = text(value);
  if (!content) return;
  page.drawText(content.slice(0, 120), {
    x,
    y,
    size,
    font,
    color: rgb(0.04, 0.25, 0.65),
    maxWidth: width,
  });
}

export async function GET(request: Request) {
  try {
    const guard = await requireScopedAccess("ems.employees", "view", {
      scopeType: "employee",
      lineageScope: true,
    });
    if (!guard.ok) return guard.response;

    const employeeId = new URL(request.url).searchParams.get("employeeId");
    if (!employeeId) {
      return NextResponse.json(
        { success: false, error: "กรุณาเลือกพนักงาน" },
        { status: 400 },
      );
    }

    const employee = await getEmployee(employeeId);
    if (employeeId && !employee) {
      return NextResponse.json(
        { success: false, error: "ไม่พบข้อมูลพนักงาน" },
        { status: 404 },
      );
    }
    if (employee && !(guard as any).canAccessEmployee(employee)) {
      return NextResponse.json(
        { success: false, error: "ไม่มีสิทธิ์ดูข้อมูลพนักงานคนนี้" },
        { status: 403 },
      );
    }

    return NextResponse.json({
      success: true,
      data: await getEmployeeView(employee),
    });
  } catch (error) {
    console.error("Load asset return employee failed", error);
    return NextResponse.json(
      { success: false, error: "ไม่สามารถโหลดข้อมูลพนักงานได้" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireScopedAccess("ems.employees", "view", {
      scopeType: "employee",
      lineageScope: true,
    });
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const employeeId = text(body.employeeId);
    const employee = employeeId ? await getEmployee(employeeId) : null;
    if (!employee) {
      return NextResponse.json(
        { success: false, error: "ไม่พบข้อมูลพนักงาน" },
        { status: 404 },
      );
    }
    if (!(guard as any).canAccessEmployee(employee)) {
      return NextResponse.json(
        { success: false, error: "ไม่มีสิทธิ์ดูข้อมูลพนักงานคนนี้" },
        { status: 403 },
      );
    }

    const employeeView: any = employee ? await getEmployeeView(employee) : null;
    const templatePath = path.join(
      process.cwd(),
      "app",
      "doc_template",
      "AssetForm.pdf",
    );
    const pdf = await PDFDocument.load(await readFile(templatePath));
    pdf.registerFontkit(fontkit);
    const fontBytes = await readFile(
      path.join(process.cwd(), "public", "fonts", "BaiJamjuree-Regular.ttf"),
    );
    const font = await pdf.embedFont(fontBytes);
    const page = pdf.getPages()[0];
    const form = body.form || {};

    // AssetForm.pdf has fixed fields in the header. Keep the template title
    // untouched and write only inside the dotted employee-information lines.
    const documentDate = text(form.documentDate).replace(
      /^(\d{4})-(\d{2})-(\d{2})$/,
      "$3-$2-$1",
    );
    drawValue(page, font, documentDate, 430, 785, 110, 9);
    drawValue(page, font, employeeView?.full_name, 66, 714, 135, 7);
    const nickname = text(employeeView?.nickname_th);
    if (nickname) {
      // Include contextual Thai tone marks with their zero advance width.
      const nicknameFont = await pdf.embedFont(fontBytes, { subset: true });
      drawValue(page, nicknameFont, nickname, 225, 714, 38, 7);
    }
    drawValue(page, font, employeeView?.position_name, 294, 714, 98, 7);
    drawValue(
      page,
      font,
      employeeView?.branch_name || employeeView?.department_name,
      415,
      714,
      75,
      7,
    );
    drawValue(page, font, employeeView?.level_code, 511, 714, 62, 7);
    drawValue(page, font, employeeView?.employee_code, 76, 687, 48, 7);
    const startWorkDate = formatDateDMY(employeeView?.start_work_date);
    drawValue(page, font, startWorkDate, 173, 687, 120, 7);

    const rows = Array.isArray(form.assets) ? form.assets : [];
    rows.forEach((row: Record<string, unknown>) => {
      const y = mainAssetRows.get(text(row.label));
      if (y === undefined) return;
      drawValue(page, font, row.detail, 185, y, 118, 5.5);
      drawValue(page, font, row.received, 315, y, 68, 6);
      drawValue(page, font, row.returned, 396, y, 76, 6);
      drawValue(page, font, row.recipient, 482, y, 96, 5.5);
    });

    const staffRowY = [115, 94, 73];
    const staffRows = Array.isArray(form.staffAssets)
      ? form.staffAssets.slice(0, staffRowY.length)
      : [];
    staffRows.forEach((row: Record<string, unknown>, index: number) => {
      const y = staffRowY[index];
      drawValue(page, font, row.detail, 185, y, 118, 5.5);
      drawValue(page, font, row.received, 315, y, 68, 6);
      drawValue(page, font, row.returned, 396, y, 76, 6);
      drawValue(page, font, row.recipient, 482, y, 96, 5.5);
    });

    // The summary line is below the Staff Asset table. Keep these values out
    // of the Staff Asset rows; the template has no separate issuer field there.
    drawValue(page, font, form.expenseItemCount, 215, 50, 85, 7);
    drawValue(page, font, form.expenseAmount, 315, 50, 95, 7);
    drawValue(page, font, form.inspectorName, 450, 50, 120, 7);

    const bytes = await pdf.save();
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Asset-Return-${text(employee?.employee_code || "Blank")}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Create asset return form failed", error);
    return NextResponse.json(
      { success: false, error: "สร้างแบบฟอร์มไม่สำเร็จ" },
      { status: 500 },
    );
  }
}

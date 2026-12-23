import { NextResponse } from "next/server";
import { assetSections, signatureSlots, type AssetValues } from "./assetRows";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFPage, type PDFFont } from "pdf-lib";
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
      "id,employee_code,first_name_th,middle_name_th,last_name_th,first_name_en,last_name_en,nickname_th,nick_name,start_work_date,hire_date,resignation_date,termination_date,company_id,branch_group_id,branch_id,department_id,division_id,unit_id,position_id,position_level_id,employee_status_id,is_deleted",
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

function drawValue(page: PDFPage, font: PDFFont, value: unknown, x: number, y: number, width: number, size = 10) {
  const content = text(value).replace(/\s+/g, " ");
  if (!content) return;
  const measured = font.widthOfTextAtSize(content, size);
  const scale = Math.min(1, width / measured);
  page.drawText(content, {
    font, size: size * scale, x: x + (width - measured * scale) / 2, y,
    color: rgb(0.04, 0.25, 0.65),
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
    const font = await pdf.embedFont(fontBytes, { subset: true });
    const pages = pdf.getPages();
    const page = pages[0];
    const form = body.form || {};
    pdf.setTitle("แบบฟอร์มการรับ - คืนทรัพย์สินของพนักงาน");

    drawValue(page, font, employeeView.full_name, 101, 702, 149);
    drawValue(page, font, employeeView.nickname_th || employeeView.nick_name, 302, 702, 54);
    drawValue(page, font, employeeView.position_name, 415, 702, 132);
    drawValue(page, font, employeeView.department_name, 82, 683, 172);
    drawValue(page, font, employeeView.branch_name, 296, 683, 80);
    drawValue(page, font, employeeView.employee_code, 122, 664, 79);
    drawValue(page, font, formatDateDMY(employeeView.start_work_date || employeeView.hire_date), 296, 664, 65);
    const endDate = form.endDate ?? employeeView.resignation_date ?? employeeView.termination_date;
    drawValue(page, font, formatDateDMY(endDate), 432, 664, 114);

    assetSections.forEach(({ page, rows }, sectionIndex) => {
      rows.forEach(({ slots, y }, rowIndex) => {
        const values: AssetValues = form.assets?.[sectionIndex]?.[rowIndex] ?? {};
        for (const { key, x, width } of [...slots, ...signatureSlots]) {
          drawValue(pages[page], font, values[key], x, y + 1.5, width, 9);
        }
      });
    });

    drawValue(pages[1], font, form.expenseItemCount, 249, 148, 19);
    drawValue(pages[1], font, form.expenseAmount, 361, 148, 35);
    drawValue(pages[1], font, form.inspectorName, 495, 148, 57);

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

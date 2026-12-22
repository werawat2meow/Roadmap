import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import path from "node:path";
import { PDFDocument, PDFName, PDFRawStream, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { getCurrentRoadmapAccess } from "@/lib/roadmap/permissions";
import { fetchImageAsBuffer } from "@/app/recruitment/components/pdf/employment-contract/fetchImageAsBuffer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const value = (input: unknown) => String(input ?? "").trim();
const meaningful = (input: unknown) => {
  const text = value(input);
  return text && text !== "-" ? text : "";
};
const dateText = (input: unknown) =>
  input
    ? new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Bangkok",
      }).format(new Date(String(input)))
    : "";
const money = (input: unknown) =>
  input === null || input === undefined || input === ""
    ? ""
    : Number(input).toLocaleString("en-US");

function contractPeriod(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value || 0);
  const month = Number(parts.find((part) => part.type === "month")?.value || 0);
  return { month, gregorianYear: year };
}

async function nextContractSequence(
  companyId: string | null,
  companyCode: string,
  period: ReturnType<typeof contractPeriod>,
) {
  if (!companyId || !companyCode)
    throw new Error("Employee company is required for contract numbering");
  const { data, error } = await supabaseAdmin.rpc(
    "next_employment_contract_sequence",
    {
      p_company_id: companyId,
      p_company_code: companyCode,
      p_running_year: period.gregorianYear,
    },
  );
  if (error) throw error;
  return Number(data);
}

async function one(
  table: string,
  id: string | null,
  columns: string,
): Promise<any> {
  if (!id) return null;
  const { data, error } = await supabaseAdmin
    .from(table)
    .select(columns)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

function drawField(
  page: any,
  font: any,
  text: string,
  x: number,
  y: number,
  width: number,
  size = 8,
  height = size + 7,
) {
  if (!text) return;
  void height;
  page.drawText(text.slice(0, 120), {
    x,
    y,
    size,
    font,
    color: rgb(0.06, 0.28, 0.72),
    maxWidth: width,
  });
}

function drawLines(
  page: any,
  font: any,
  lines: string[],
  x: number,
  y: number,
  width: number,
  size = 8,
  lineHeight = 11,
) {
  const visible = lines.filter(Boolean).slice(0, 3);
  if (!visible.length) return;
  visible.forEach((line, index) =>
    page.drawText(line.slice(0, 120), {
      x,
      y: y - index * lineHeight,
      size,
      font,
      color: rgb(0.06, 0.28, 0.72),
      maxWidth: width,
    }),
  );
}

function removeSampleBlueText(pdf: PDFDocument) {
  for (const page of pdf.getPages()) {
    const contents = page.node.Contents();
    if (!(contents instanceof PDFRawStream)) continue;

    const source = Buffer.from(contents.getContents());
    let decoded: string;
    try {
      decoded = inflateSync(source).toString("latin1");
    } catch {
      decoded = source.toString("latin1");
    }

    const cleaned = decoded.replace(/q\r?\n[\s\S]*?ET\r?\nQ/g, (block) => {
      if (!block.includes("0.184 0.357 0.718 rg")) return block;
      return block
        .replace(/\[[\s\S]*?\]\s*TJ/g, "[] TJ")
        .replace(/\([^)]*\)\s*Tj/g, "() Tj");
    });
    const stream = PDFRawStream.of(
      pdf.context.obj({}),
      Buffer.from(cleaned, "latin1"),
    );
    page.node.set(PDFName.of("Contents"), pdf.context.register(stream));
  }
}

export async function GET(request: Request) {
  try {
    const access = await getCurrentRoadmapAccess();
    if (!access.ok) return access.response;
    if (!access.isSuperAdmin && !access.menus.includes("Employment Contract")) {
      return NextResponse.json(
        { success: false, error: "ไม่มีสิทธิ์ใช้งานเมนูออกสัญญาจ้าง" },
        { status: 403 },
      );
    }

    const searchParams = new URL(request.url).searchParams;
    const employeeId = searchParams.get("employeeId");
    if (!employeeId)
      return NextResponse.json(
        { success: false, error: "กรุณาเลือกพนักงาน" },
        { status: 400 },
      );
    const employee = await one(
      "employees",
      employeeId,
      "id,employee_code,contract_number,first_name_th,last_name_th,first_name_en,last_name_en,nickname_th,nationality_id,citizen_id,passport_no,mobile_phone,home_phone,phone,current_address_no,current_moo,current_soi,current_street,current_subdistrict,current_district,current_province,current_postcode,start_work_date,hire_date,company_id,branch_id,department_id,division_id,position_id,position_level_id",
    );
    if (!employee)
      return NextResponse.json(
        { success: false, error: "ไม่พบพนักงาน" },
        { status: 404 },
      );

    const [
      company,
      branch,
      department,
      division,
      position,
      level,
      nationality,
      evaluationResult,
      compensationResult,
      contractHistoryResult,
    ] = await Promise.all([
      one(
        "companies",
        employee.company_id,
        "company_code,company_name_th,company_name_en,address,tax_id,phone,logo_url,logo_path",
      ),
      one(
        "branches",
        employee.branch_id,
        "branch_name,branch_image_url,branch_image_path",
      ),
      one("departments", employee.department_id, "department_name"),
      one("divisions", employee.division_id, "division_name"),
      one("positions", employee.position_id, "position_name"),
      one(
        "position_levels",
        employee.position_level_id,
        "level_code,level_name",
      ),
      one(
        "nationalities",
        employee.nationality_id,
        "nationality_name_th,nationality_name_en",
      ),
      supabaseAdmin
        .from("rm_evaluations")
        .select("newSalary,currentSalary,new_designation,new_level")
        .eq("employee_id", employee.id)
        .in("status", ["Completed", "SalaryUpdated"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("employee_compensations")
        .select(
          "base_salary,employee_compensation_components(amount,salary_components(component_code,component_name))",
        )
        .eq("employee_id", employee.id)
        .eq("status", "active")
        .order("effective_from", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("employee_employment_contracts")
        .select(
          "id,contract_number,contract_date,contract_status,created_at,snapshot_data",
        )
        .eq("employee_id", employee.id)
        .order("created_at", { ascending: false }),
    ]);
    if (evaluationResult.error) throw evaluationResult.error;
    if (compensationResult.error) throw compensationResult.error;
    if (contractHistoryResult.error) throw contractHistoryResult.error;

    const modeNew = searchParams.get("mode") === "new";
    const contractId = searchParams.get("contractId");
    const contractHistory: any[] = contractHistoryResult.data || [];
    const selectedContract = modeNew
      ? null
      : contractHistory.find((contract) => contract.id === contractId) ||
        contractHistory[0] ||
        null;
    const period = contractPeriod();
    const contractNo = value(
      selectedContract?.contract_number ||
        (!modeNew ? employee.contract_number : ""),
    );

    const evaluation: any = evaluationResult.data || {};
    const salary =
      evaluation.newSalary ??
      compensationResult.data?.base_salary ??
      evaluation.currentSalary;
    const compensationComponents: any[] =
      compensationResult.data?.employee_compensation_components || [];
    const compensationByCode = (codes: string[]) => {
      const item = compensationComponents.find((component) =>
        codes.includes(component.salary_components?.component_code),
      );
      return item?.amount ?? "";
    };
    const positionAllowance = compensationByCode(["POSITION_ALLOWANCE"]);
    const livingAllowance = compensationByCode(["LIVING_ALLOWANCE"]);
    const fuelAllowance = compensationByCode(["FUEL_ALLOWANCE"]);
    const specialAllowance = compensationByCode(["SPECIAL_AGREEMENT"]);
    const otherAllowance = compensationByCode(["OTHER_ALLOWANCE"]);
    const totalCompensation = [
      salary,
      positionAllowance,
      livingAllowance,
      fuelAllowance,
      specialAllowance,
      otherAllowance,
    ]
      .map((amount) => Number(amount || 0))
      .reduce((total, amount) => total + amount, 0);
    const employeeAddress = [
      employee.current_address_no,
      employee.current_moo ? `หมู่ ${employee.current_moo}` : "",
      employee.current_soi ? `ซอย ${employee.current_soi}` : "",
      employee.current_street ? `ถนน ${employee.current_street}` : "",
      employee.current_subdistrict
        ? `ตำบล ${employee.current_subdistrict}`
        : "",
      employee.current_district ? `อำเภอ ${employee.current_district}` : "",
      employee.current_province,
      employee.current_postcode,
    ]
      .filter(Boolean)
      .join(" ");
    const storedFields =
      selectedContract?.snapshot_data &&
      typeof selectedContract.snapshot_data === "object"
        ? (
            selectedContract.snapshot_data as {
              fields?: Record<string, string>;
            }
          ).fields
        : null;
    const previousContractReference = modeNew
      ? value(contractHistory[0]?.contract_number)
      : value(storedFields?.previousContractReference);
    const defaults = {
      contractNo,
      contractDate: dateText(new Date()),
      companyNameTh: value(
        company?.company_name_th || company?.company_name_en,
      ),
      companyNameEn: value(company?.company_name_en),
      companyAddress: value(company?.address),
      taxId: value(company?.tax_id),
      companyPhone: value(company?.phone),
      signerNameTh: "",
      signerNameEn: "",
      signerPosition: "",
      employeeNameTh:
        `${value(employee.first_name_th)} ${value(employee.last_name_th)}`.trim(),
      nickname: value(employee.nickname_th),
      employeeNameEn:
        `${value(employee.first_name_en)} ${value(employee.last_name_en)}`.trim(),
      nationality: value(
        nationality?.nationality_name_th || nationality?.nationality_name_en,
      ),
      idOrPassport: value(employee.citizen_id || employee.passport_no),
      employeePhone: value(
        employee.mobile_phone || employee.home_phone || employee.phone,
      ),
      employeeAddress,
      position:
        meaningful(evaluation.new_designation) ||
        meaningful(position?.position_name),
      level: meaningful(evaluation.new_level) || meaningful(level?.level_code),
      department: value(department?.department_name),
      divisionUnit: value(division?.division_name),
      startDate: dateText(employee.start_work_date || employee.hire_date),
      previousContractReference,
      salary: money(salary),
      positionAllowance: money(positionAllowance),
      livingAllowance: money(livingAllowance),
      fuelAllowance: money(fuelAllowance),
      specialAllowance: money(specialAllowance),
      otherAllowance: money(otherAllowance),
      totalCompensation: money(totalCompensation),
    };
    const fields = { ...defaults, ...(storedFields || {}) };
    fields.contractNo = contractNo;
    Object.keys(fields).forEach((key) => {
      if (key !== "contractNo" && searchParams.has(key))
        fields[key as keyof typeof fields] = value(searchParams.get(key));
    });
    if (searchParams.get("format") === "json") {
      return NextResponse.json({
        success: true,
        data: fields,
        contracts: contractHistory.map(
          ({
            id,
            contract_number,
            contract_date,
            contract_status,
            created_at,
          }) => ({
            id,
            contract_number,
            contract_date,
            contract_status,
            created_at,
          }),
        ),
        activeContractId: selectedContract?.id || null,
      });
    }

    let savedContractId = selectedContract?.id || null;
    if (!selectedContract && searchParams.get("preview") !== "true") {
      const sequence = await nextContractSequence(
        employee.company_id,
        value(company?.company_code),
        period,
      );
      fields.contractNo = `${value(company?.company_code).toUpperCase()} ${String(sequence).padStart(3, "0")} - ${String(period.month).padStart(2, "0")}/${period.gregorianYear + 543}`;
      const { data: savedContract, error: saveContractError } =
        await supabaseAdmin
          .from("employee_employment_contracts")
          .insert({
            employee_id: employee.id,
            company_id: employee.company_id,
            company_code: value(company?.company_code).toUpperCase(),
            contract_number: fields.contractNo,
            contract_date: new Date().toISOString().slice(0, 10),
            running_sequence: sequence,
            running_month: period.month,
            running_year: period.gregorianYear,
            base_salary: salary || null,
            position_allowance: positionAllowance || null,
            living_allowance: livingAllowance || null,
            fuel_allowance: fuelAllowance || null,
            special_agreement: specialAllowance || null,
            other_allowance: otherAllowance || null,
            position_name: fields.position,
            level_code: fields.level,
            department_name: fields.department,
            division_unit: fields.divisionUnit,
            snapshot_data: { fields },
          })
          .select("id")
          .single();
      if (saveContractError) throw saveContractError;
      savedContractId = savedContract.id;
      const { error: employeeUpdateError } = await supabaseAdmin
        .from("employees")
        .update({
          contract_number: fields.contractNo,
          updated_at: new Date().toISOString(),
        })
        .eq("id", employee.id);
      if (employeeUpdateError) throw employeeUpdateError;
    }
    const pdf = await PDFDocument.load(
      await readFile(path.join(process.cwd(), "app", "doc_template", "Contract.pdf")),
    );
    removeSampleBlueText(pdf);
    pdf.registerFontkit(fontkit);
    const font = await pdf.embedFont(
      await readFile(
        path.join(process.cwd(), "public", "fonts", "BaiJamjuree-Regular.ttf"),
      ),
      { subset: true },
    );
    const first = pdf.getPages()[0];
    // Prefer the employee's company logo, then fall back to the branch logo.
    const logoSource = value(
      company?.logo_path ||
        company?.logo_url ||
        branch?.branch_image_path ||
        branch?.branch_image_url,
    );
    const logo = await fetchImageAsBuffer(logoSource || null);
    if (logo) {
      first.drawRectangle({
        x: 42,
        y: 764,
        width: 64,
        height: 38,
        color: rgb(1, 1, 1),
        opacity: 0.98,
      });
      const embeddedLogo =
        logo.contentType === "image/png"
          ? await pdf.embedPng(logo.buffer)
          : await pdf.embedJpg(logo.buffer);
      const scale = Math.min(54 / embeddedLogo.width, 30 / embeddedLogo.height);
      first.drawImage(embeddedLogo, {
        x: 47 + (54 - embeddedLogo.width * scale) / 2,
        y: 768 + (30 - embeddedLogo.height * scale) / 2,
        width: embeddedLogo.width * scale,
        height: embeddedLogo.height * scale,
      });
    }

    // Coordinates are tied to the supplied A4 template. The template remains
    // untouched; white masks only cover its sample values before drawing data.
    drawField(first, font, fields.contractNo, 152.78, 739.9, 120, 9, 16);
    drawField(first, font, fields.contractDate, 407.83, 739.9, 125, 9, 16);
    drawField(first, font, fields.companyNameTh, 152.78, 683.02, 390, 9, 15);
    drawField(first, font, fields.companyNameEn, 152.78, 669.94, 390, 8, 14);
    drawLines(
      first,
      font,
      fields.companyAddress.split(/\r?\n|(?<=\d{5})\s+/),
      152.78,
      649.78,
      390,
      8,
      13,
    );
    drawField(first, font, fields.taxId, 152.78, 621.58, 160, 9, 15);
    drawField(first, font, fields.companyPhone, 407.83, 621.58, 140, 9, 15);
    drawField(first, font, fields.signerNameTh, 152.78, 592.78, 150, 9, 15);
    drawField(first, font, fields.signerPosition, 407.83, 592.78, 140, 9, 15);
    // These coordinates match the current blank Contract.pdf layout.
    drawField(first, font, fields.employeeNameTh, 163.46, 531.79, 145, 9, 15);
    drawField(first, font, fields.nickname, 407.83, 531.79, 140, 9, 15);
    drawField(first, font, fields.employeeNameEn, 163.46, 503.11, 145, 9, 15);
    drawField(first, font, fields.nationality, 407.83, 503.11, 140, 9, 15);
    drawField(first, font, fields.idOrPassport, 163.46, 467.95, 145, 9, 15);
    drawField(first, font, fields.employeePhone, 407.83, 467.95, 140, 9, 15);
    drawLines(
      first,
      font,
      [fields.employeeAddress],
      163.46,
      432.79,
      390,
      8,
      13,
    );
    drawField(first, font, fields.position, 163.46, 371.81, 140, 9, 15);
    drawField(first, font, fields.level, 407.83, 371.81, 140, 9, 15);
    drawField(first, font, fields.department, 163.46, 343.13, 140, 9, 15);
    drawField(first, font, fields.divisionUnit, 407.83, 343.13, 140, 9, 15);
    drawField(first, font, fields.startDate, 163.46, 314.45, 140, 9, 15);
    drawField(
      first,
      font,
      fields.previousContractReference,
      163.46,
      285.77,
      390,
      9,
      15,
    );
    drawField(first, font, fields.salary, 134.18, 207.29, 80, 9, 15);
    drawField(first, font, fields.positionAllowance, 284, 207.29, 80, 9, 15);
    drawField(first, font, fields.livingAllowance, 488, 207.29, 70, 9, 15);
    drawField(first, font, fields.fuelAllowance, 134.18, 178.6, 80, 9, 15);
    drawField(first, font, fields.specialAllowance, 284, 178.6, 180, 9, 15);
    drawField(first, font, fields.otherAllowance, 488, 178.6, 70, 9, 15);
    drawField(first, font, fields.totalCompensation, 134.18, 149.9, 80, 9, 15);

    const bytes = await pdf.save();
    const filename = `Employment-Contract-${value(employee.employee_code || employeeId)}.pdf`;
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
        ...(savedContractId ? { "X-Contract-Id": savedContractId } : {}),
        ...(fields.contractNo
          ? { "X-Contract-Number": fields.contractNo }
          : {}),
      },
    });
  } catch (error) {
    console.error("Export employment contract failed", error);
    return NextResponse.json(
      { success: false, error: "สร้างสัญญาจ้างไม่สำเร็จ" },
      { status: 500 },
    );
  }
}

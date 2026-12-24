import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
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
      await readFile(path.join(process.cwd(), "app", "doc_template", "Employment Contract.pdf")),
    );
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
      const embeddedLogo =
        logo.contentType === "image/png"
          ? await pdf.embedPng(logo.buffer)
          : await pdf.embedJpg(logo.buffer);
      const scale = Math.min(60 / embeddedLogo.width, 36 / embeddedLogo.height);
      first.drawImage(embeddedLogo, {
        x: 43 + (60 - embeddedLogo.width * scale) / 2,
        y: 798 + (36 - embeddedLogo.height * scale) / 2,
        width: embeddedLogo.width * scale,
        height: embeddedLogo.height * scale,
      });
    }

    const last = pdf.getPage(4);
    const color = rgb(0.1, 0.23, 0.42);

    // Cell coordinates measured from the upper left of the A4 template, in points.
    function cell(value: string, left: number, right: number, top: number, bottom: number, size = 8.5, page = first) {
      const text = String(value ?? "").replace(/\s+/g, " ").trim();
      if (!text) return;
      const width = right - left - 10;
      const measure = (s: string) => font.widthOfTextAtSize(s, 1);
      let lines = [text];
      if (measure(text) * size > width && bottom - top >= 25) {
        const words = [...new Intl.Segmenter("th", { granularity: "word" }).segment(text)];
        const split = words.reduce((best, word) =>
          Math.abs(word.index - text.length / 2) < Math.abs(best - text.length / 2) ? word.index : best, 0);
        if (split) lines = [text.slice(0, split).trim(), text.slice(split).trim()];
      }
      const actual = Math.min(size, width / Math.max(...lines.map(measure)));
      lines.forEach((line, i) => {
        const center = (top + bottom) / 2 + (i - (lines.length - 1) / 2) * actual * 1.35;
        page.drawText(line, { x: left + 5 + (width - measure(line) * actual) / 2,
          y: page.getHeight() - center - actual * 0.32, size: actual, font, color });
      });
    }

    cell(fields.contractNo, 145, 298, 90, 117);
    cell(fields.contractDate, 400, 553, 90, 117);
    cell([fields.companyNameTh, fields.companyNameEn].filter(Boolean).join(" / "), 145, 553, 144, 171);
    cell(fields.companyAddress, 145, 553, 171, 208);
    cell(fields.taxId, 145, 305, 208, 235);
    cell(fields.companyPhone, 400, 553, 208, 235);
    cell(fields.signerNameTh, 145, 305, 235, 263);
    cell(fields.signerPosition, 400, 553, 235, 263);
    cell(fields.employeeNameTh, 156, 305, 289, 316);
    cell(fields.nickname, 400, 553, 289, 316);
    cell(fields.employeeNameEn, 156, 305, 316, 344);
    cell(fields.nationality, 400, 553, 316, 344);
    cell(fields.idOrPassport, 156, 305, 344, 371);
    cell(fields.employeePhone, 400, 553, 344, 371);
    cell(fields.employeeAddress, 156, 553, 371, 399);
    cell(fields.position, 156, 298, 425, 452);
    cell(fields.level, 400, 553, 425, 452);
    cell(fields.department, 156, 298, 452, 480);
    cell(fields.divisionUnit, 400, 553, 452, 480);
    cell(fields.startDate, 156, 298, 480, 507);
    cell(fields.previousContractReference, 156, 553, 507, 555);
    cell(fields.salary, 129, 190, 581, 618);
    cell(fields.positionAllowance, 345, 407, 581, 618);
    cell(fields.livingAllowance, 492, 553, 581, 618);
    cell(fields.fuelAllowance, 129, 190, 618, 646);
    cell(fields.specialAllowance, 345, 407, 618, 646);
    cell(fields.otherAllowance, 492, 553, 618, 646);
    cell(fields.totalCompensation, 129, 553, 646, 673, 9);
    cell(fields.signerNameTh, 111, 229, 368, 382, 8, last);
    cell(fields.employeeNameTh || fields.employeeNameEn, 366, 484, 368, 382, 8, last);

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

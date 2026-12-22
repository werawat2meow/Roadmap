"use client";

import { useEffect, useMemo, useState } from "react";
import SearchBar from "@/app/roadmap/components/SearchBar";
import ReportTable from "./ReportTable";
import EvaluationPreviewModal from "./EvaluationPreviewModal";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

type FilterState = {
  department: string;
  division: string;
  unit: string;
  level: string;
};

type EvaluationRecord = {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  branch: string;
  department: string;
  division: string;
  unit: string;
  level: string;
  position?: string;
  requesterName?: string;
  currentSalary?: number | null;
  newSalary?: number | null;
  newDesignation?: string;
  newLevel?: string;
  diff?: number;
  evaluationType: string;
  latestDate: string | null;
  approvedAt?: string | null;
  score: number | null;
  status: string;
  evaluationCount: number;
  approvedByName?: string;
  approvalNote?: string | null;
  salaryEffectiveMonth?: string | null;
  scorePercent: string;
  rawEmployeeId?: string;
  evaluationPeriodContinued?: string;
  isProbationExtended?: boolean;
  probationExtendPeriod?: string;
  probationExtendedLateData?: { count: number; minutes: number }[];
  employeeProbationStatus?: string | null;
  employeeProbationEndDate?: string | null;
  employeeConfirmationDate?: string | null;
  canConfirmProbation?: boolean;
};

const MONTH_OPTIONS = [
  { value: "", label: "ทุกเดือน" },
  { value: "1", label: "ม.ค." },
  { value: "2", label: "ก.พ." },
  { value: "3", label: "มี.ค." },
  { value: "4", label: "เม.ย." },
  { value: "5", label: "พ.ค." },
  { value: "6", label: "มิ.ย." },
  { value: "7", label: "ก.ค." },
  { value: "8", label: "ส.ค." },
  { value: "9", label: "ก.ย." },
  { value: "10", label: "ต.ค." },
  { value: "11", label: "พ.ย." },
  { value: "12", label: "ธ.ค." },
];

function formatReportDate(value: string | null | undefined, options: Intl.DateTimeFormatOptions) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("th-TH", { ...options, timeZone: "Asia/Bangkok" })
    : "-";
}

export default function EvaluationHistoryPanel({
  evaluationType,
}: {
  evaluationType: string;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState<FilterState>({
    department: "",
    division: "",
    unit: "",
    level: "",
  });
  const [rows, setRows] = useState<EvaluationRecord[]>([]);
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const [filterMonth, setFilterMonth] = useState(
    String(new Date().getMonth() + 1),
  );
  const [filterYear, setFilterYear] = useState(
    String(new Date().getFullYear()),
  );

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return [
      { value: "", label: "ทุกปี" },
      ...Array.from({ length: 6 }, (_, idx) => {
        const year = currentYear - idx;
        return { value: String(year), label: String(year) };
      }),
    ];
  }, []);

  const branches = useMemo(
    () => [...new Set(rows.map((row) => row.branch).filter(Boolean))],
    [rows],
  );
  const departments = useMemo(
    () => [...new Set(rows.map((row) => row.department).filter(Boolean))],
    [rows],
  );
  const divisions = useMemo(
    () => [...new Set(rows.map((row) => row.division).filter(Boolean))],
    [rows],
  );
  const units = useMemo(
    () => [...new Set(rows.map((row) => row.unit).filter(Boolean))],
    [rows],
  );
  const levels = useMemo(
    () => [...new Set(rows.map((row) => row.level).filter(Boolean))],
    [rows],
  );
  const items = useMemo(
    () =>
      rows.map((row) => ({
        branch: row.branch || "",
        department: row.department || "",
        division: row.division || "",
        unit: row.unit || "",
        level: row.level || "",
      })),
    [rows],
  );

  useEffect(() => {
    async function load() {
      const params = new URLSearchParams();
      params.set("type", evaluationType);
      if (filterMonth) params.set("month", filterMonth);
      if (filterYear) params.set("year", filterYear);

      const res = await fetch(
        `/roadmap/api/reports/evaluation-history?${params.toString()}`,
      );
      const json = await res.json();
      if (json.success) setRows(json.data || []);
    }
    load();
  }, [evaluationType, filterMonth, filterYear]);

  const handlePreview = async (record: EvaluationRecord) => {
    setIsLoadingPreview(true);
    const res = await fetch(
      `/roadmap/api/reports/evaluation-preview?id=${encodeURIComponent(record.id)}`,
    );
    const json = await res.json();
    if (json.success) {
      setPreviewData(json.data);
      setIsPreviewOpen(true);
    }
    setIsLoadingPreview(false);
  };

  const handleConfirmProbation = async (record: EvaluationRecord) => {
    const confirmed = window.confirm(
      "ยืนยันอัปเดตพนักงานคนนี้เป็นพนักงานประจำ?",
    );

    if (!confirmed) return;

    const res = await fetch("/roadmap/api/employees/confirm-probation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        employeeId: record.rawEmployeeId,
        evaluationId: record.id,
      }),
    });

    const json = await res.json();

    if (!res.ok || !json.success) {
      window.alert(json.error || "อัปเดตไม่สำเร็จ");
      return;
    }

    window.alert("อัปเดตเป็นพนักงานประจำเรียบร้อยแล้ว");

    setRows((prev) =>
      prev.map((item) =>
        item.id === record.id
          ? {
              ...item,
              employeeProbationStatus: "passed",
              employeeConfirmationDate: new Date().toISOString(),
              canConfirmProbation: false,
            }
          : item,
      ),
    );
  };

  const columns: {
    header: string;
    key: string;
    align: "left" | "center" | "right";
  }[] = [
    { header: "พนักงาน", key: "name", align: "center" },
    { header: "รอบประเมิน", key: "reportPeriod", align: "center" },
    { header: "สังกัด", key: "branch", align: "center" },
    { header: "แผนก", key: "department", align: "center" },
    { header: "ฝ่าย", key: "division", align: "center" },
    { header: "หน่วย", key: "unit", align: "center" },
    { header: "Level", key: "level", align: "center" },
    { header: "คะแนน", key: "scorePercent", align: "center" },
    { header: "สถานะ", key: "status", align: "center" },
    { header: "ผู้อนุมัติ", key: "approvedByName", align: "center" },
    { header: "วันที่อนุมัติ", key: "approvedDate", align: "center" },
    { header: "Actions", key: "actions", align: "center" },
  ];

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      const matchesSearch = row.name
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      const matchesDepartment = filters.department
        ? row.department === filters.department
        : true;
      const matchesDivision = filters.division
        ? row.division === filters.division
        : true;
      const matchesUnit = filters.unit ? row.unit === filters.unit : true;
      const matchesLevel = filters.level ? row.level === filters.level : true;
      return (
        matchesSearch &&
        matchesDepartment &&
        matchesDivision &&
        matchesUnit &&
        matchesLevel
      );
    });
  }, [rows, searchTerm, filters]);

  const handleExportExcel = async () => {
    fetch("/roadmap/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        page: "Reports",
        action: "report_export_excel",
        description: "Export Excel รายงาน Roadmap",
        metadata: {
          evaluationType,
          filterMonth,
          filterYear,
        },
      }),
    }).catch(console.error);
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Roadmap Report");

    const thaiMonth = filterMonth
      ? MONTH_OPTIONS.find((item) => item.value === filterMonth)?.label || ""
      : new Intl.DateTimeFormat("th-TH", { month: "long" }).format(new Date());
    const thaiYear = filterYear
      ? Number(filterYear) + 543
      : new Date().getFullYear() + 543;

    const titleCell = worksheet.getCell("A1");
    titleCell.value = `รายการปรับ Road Map ประจำเดือน${thaiMonth} ${thaiYear}`;
    titleCell.font = { name: "Sarabun", size: 16, bold: true };
    worksheet.mergeCells("A1:Y1");

    const row2 = worksheet.getRow(2);
    row2.values = [
      "ลำดับ",
      "ข้อมูลผู้ขอปรับ",
      "",
      "",
      "",
      "",
      "",
      "เงินเดือนปัจจุบัน",
      "",
      "",
      "",
      "",
      "",
      "",
      "เงินเดือนใหม่",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "ครั้งที่",
      "หมายเหตุ",
    ];

    const row3 = worksheet.getRow(3);
    row3.values = [
      "",
      "รหัส",
      "ผู้ขอปรับ",
      "แผนก",
      "ชื่อ-สกุล",
      "สังกัด",
      "ตำแหน่ง",
      "ระดับเดิม",
      "เงินเดือนเดิม",
      "ค่าตำแหน่งเดิม",
      "ค่าครองชีพเดิม",
      "ค่าพาหนะเดิม",
      "ค่าเบี้ยเลี้ยงเดิม",
      "ยอดปรับเดิม",
      "ประเภท",
      "ตำแหน่งใหม่",
      "ระดับใหม่",
      "เงินเดือนใหม่",
      "ค่าตำแหน่งใหม่",
      "ค่าครองชีพใหม่",
      "ค่าพาหนะใหม่",
      "ค่าเบี้ยเลี้ยงใหม่",
      "รวมปรับ",
      "",
      "",
    ];

    worksheet.mergeCells("A2:A3");
    worksheet.mergeCells("B2:G2");
    worksheet.mergeCells("H2:N2");
    worksheet.mergeCells("O2:W2");
    worksheet.mergeCells("X2:X3");
    worksheet.mergeCells("Y2:Y3");

    filteredRows.forEach((row, index) => {
      worksheet.addRow([
        row.evaluationCount ?? 1,
        row.employeeId || "",
        row.requesterName || "",
        row.department || "",
        row.name || "",
        row.branch || "",
        row.position || "",
        row.level || "",
        row.currentSalary ?? "",
        "",
        "",
        "",
        "",
        row.diff ?? "",
        row.evaluationType || "",
        row.newDesignation || "",
        row.newLevel || "",
        row.newSalary ?? "",
        "",
        "",
        "",
        "",
        row.diff ?? "",
        index + 1,
        "",
      ]);
    });

    worksheet.eachRow((row, rowNumber) => {
      row.eachCell((cell, colNumber) => {
        cell.border = {
          top: { style: "thin" },
          left: { style: "thin" },
          bottom: { style: "thin" },
          right: { style: "thin" },
        };
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.font = { name: "Sarabun", size: 10 };

        if (rowNumber === 2 || rowNumber === 3) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE7E6E6" },
          };
          cell.font = { bold: true, name: "Sarabun" };
          if (colNumber >= 15 && colNumber <= 23) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFDDEBF7" },
            };
          }
          if (colNumber === 24) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FF2E7D32" },
            };
            cell.font = { color: { argb: "FFFFFFFF" }, bold: true };
          }
          if (colNumber === 25) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFFFEB3B" },
            };
          }
        }

        if (rowNumber > 3 && colNumber === 24) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF4CAF50" },
          };
          cell.font = { color: { argb: "FFFFFFFF" }, bold: true };
        }
      });
    });

    worksheet.getColumn(5).width = 25;
    worksheet.getColumn(4).width = 15;
    worksheet.getColumn(25).width = 20;

    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(
      new Blob([buffer]),
      `Roadmap-Report-${thaiMonth || "all"}-${thaiYear}.xlsx`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">
            ประวัติการประเมิน {evaluationType}
          </h2>
          <p className="text-sm text-slate-500">แสดงผลที่อนุมัติแล้วตามเดือนสิ้นสุดรอบประเมิน</p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex gap-2">
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm text-black"
            >
              {MONTH_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm text-black"
            >
              {yearOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="rounded-2xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
            Export Excel
          </button>

          <SearchBar
            placeholder="ค้นหาชื่อพนักงาน..."
            onSearch={setSearchTerm}
            onFilter={setFilters}
            filterOptions={{
              branches,
              departments,
              divisions,
              units,
              levels,
              statuses: ["Active", "On Leave"],
              items,
            }}
          />
        </div>
      </div>

      <ReportTable
        columns={columns}
        rows={filteredRows.map((row) => ({
          name: row.name,
          reportPeriod: formatReportDate(row.latestDate, { month: "short", year: "numeric" }),
          approvedDate: formatReportDate(row.approvedAt, { day: "numeric", month: "short", year: "numeric" }),
          branch: row.branch,
          department: row.department,
          division: row.division,
          unit: row.unit,
          level: row.level,
          scorePercent: row.scorePercent,
          approvedByName: row.approvedByName || "ไม่ระบุ",
          status: (
            <div className="flex flex-col items-center gap-1">
              <span>{row.status}</span>

              {row.salaryEffectiveMonth && (
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 ring-1 ring-blue-100">
                  รอบปรับเงิน: {row.salaryEffectiveMonth}
                </span>
              )}

              {row.approvalNote && (
                <span
                  className="max-w-[220px] truncate text-[11px] font-medium text-slate-500"
                  title={row.approvalNote}
                >
                  หมายเหตุ: {row.approvalNote}
                </span>
              )}

              {row.isProbationExtended && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
                  ต่อโปร
                  {row.probationExtendPeriod
                    ? ` (${row.probationExtendPeriod})`
                    : ""}
                </span>
              )}

              {row.employeeConfirmationDate && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                  พนักงานประจำ
                </span>
              )}
            </div>
          ),
          actions: (
            <div className="flex flex-col items-center gap-2">
              <button
                className="rounded-full bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-500 hover:to-yellow-500 active:from-amber-600 active:to-yellow-600 text-amber-950 text-xs font-semibold px-4 py-2 transition-all duration-200 cursor-pointer shadow-sm hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => handlePreview(row)}
                disabled={isLoadingPreview}
              >
                Preview
              </button>

              {row.canConfirmProbation && (
                <button
                  type="button"
                  onClick={() => handleConfirmProbation(row)}
                  className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  อัปเดตเป็นพนักงานประจำ
                </button>
              )}
            </div>
          ),
        }))}
      />

      <EvaluationPreviewModal
        open={isPreviewOpen}
        data={previewData}
        onClose={() => setIsPreviewOpen(false)}
      />
    </div>
  );
}

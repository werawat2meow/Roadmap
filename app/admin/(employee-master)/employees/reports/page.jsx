"use client";

import { useEffect, useState } from "react";
import { DatePicker } from "antd";
import dayjs from "dayjs";
import {
  ArrowUpFromLine,
  ClipboardCheck,
  Download,
  FileBarChart,
  LoaderCircle,
  MousePointerClick,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";

const reports = [
  {
    id: "new-hr",
    report: "new",
    audience: "hr",
    title: "รายงานคนเข้าใหม่ประจำวัน HR",
    description: "สรุปรายชื่อพนักงานทดลองงานสำหรับฝ่าย HR",
    icon: UsersRound,
    tone: "from-emerald-500 to-teal-600",
  },
  {
    id: "new-audit",
    report: "new",
    audience: "audit",
    title: "รายงานคนเข้าใหม่ประจำวัน Audit",
    description: "ตรวจสอบข้อมูลพนักงานเข้าใหม่โดยไม่มีข้อมูลเงินเดือน",
    icon: ClipboardCheck,
    tone: "from-sky-500 to-blue-600",
  },
  {
    id: "exit-hr",
    report: "exit",
    audience: "hr",
    title: "รายงานคนออกประจำวัน HR",
    description: "สรุปรายชื่อพนักงานพ้นสภาพสำหรับฝ่าย HR",
    icon: ArrowUpFromLine,
    tone: "from-orange-500 to-amber-600",
  },
  {
    id: "exit-audit",
    report: "exit",
    audience: "audit",
    title: "รายงานคนออกประจำวัน Audit",
    description: "ตรวจสอบข้อมูลพนักงานออกโดยไม่มีข้อมูลเงินเดือน",
    icon: ShieldCheck,
    tone: "from-rose-500 to-red-600",
  },
];

const emptyFilters = {
  from: "",
  to: "",
  branch_id: "",
  department_id: "",
  division_id: "",
  unit_id: "",
  position_level_id: "",
};

function SelectField({ label, value, onChange, options, nameKey }) {
  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 h-10 w-full cursor-pointer rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
      >
        <option value="">ทั้งหมด</option>
        {(options || []).map((option) => (
          <option key={option.id} value={option.id}>
            {option[nameKey]}
          </option>
        ))}
      </select>
    </label>
  );
}

function PreviewTable({ rows, audience, report }) {
  const columns = [
    ["รหัสพนักงาน", "รหัสพนักงาน"],
    ["ชื่อ-นามสกุล (ไทย)", "ชื่อ-นามสกุล"],
    ["ชื่อสังกัด", "สังกัด"],
    ["แผนก", "แผนก"],
    ["ฝ่าย", "ฝ่าย"],
    ["หน่วย", "หน่วย"],
    ["Level P", "Level P"],
    ["สถานะพนักงาน", "สถานะ"],
    [
      report === "new" ? "วันที่เริ่มงาน" : "วันที่ลาออก",
      report === "new" ? "วันที่เริ่มงาน" : "วันที่ลาออก",
    ],
  ];
  if (audience === "hr") columns.push(["เงินเดือน", "เงินเดือน"]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-inner">
      <div className="max-h-[35vh] overflow-auto">
        <table className="min-w-[980px] w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-900 text-white">
            <tr>
              {columns.map(([, label]) => (
                <th
                  key={label}
                  className="whitespace-nowrap px-4 py-3 font-semibold"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, index) => (
              <tr
                key={`${row["รหัสพนักงาน"]}-${index}`}
                className="hover:bg-emerald-50/50"
              >
                {columns.map(([key]) => (
                  <td
                    key={key}
                    className="whitespace-nowrap px-4 py-3 text-slate-700"
                  >
                    {row[key] || "-"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <div className="px-6 py-10 text-center text-sm text-slate-500">
          ไม่พบพนักงานตามตัวกรองที่เลือก
        </div>
      )}
    </div>
  );
}

export default function EmployeeReportsMenuPage() {
  const [selectedReport, setSelectedReport] = useState(null);
  const [filters, setFilters] = useState(emptyFilters);
  const [options, setOptions] = useState({});
  const [rows, setRows] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/admin/employee-daily-reports/options", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success)
          throw new Error(result.error || "ไม่สามารถโหลดตัวเลือกได้");
        if (active) setOptions(result.data || {});
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedReport) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const params = new URLSearchParams({
          format: "json",
          report: selectedReport.report,
          audience: selectedReport.audience,
        });
        Object.entries(filters).forEach(([key, value]) => {
          if (value) params.set(key, value);
        });
        const response = await fetch(
          `/api/admin/employee-daily-reports/export?${params}`,
          { cache: "no-store", signal: controller.signal },
        );
        const result = await response.json();
        if (!response.ok || !result.success)
          throw new Error(result.error || "ไม่สามารถโหลด Preview ได้");
        setRows(result.data || []);
        setError("");
      } catch (previewError) {
        if (previewError.name !== "AbortError") {
          setRows([]);
          setError(previewError.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingPreview(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedReport, filters]);

  const updateFilter = (key, value) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const openReport = (report) => {
    setError("");
    setFilters(emptyFilters);
    setRows([]);
    setSelectedReport(report);
  };

  const exportReport = async () => {
    if (!filters.from || !filters.to)
      return setError("กรุณาเลือกวันที่เริ่มต้นและวันที่สิ้นสุดก่อนส่งออก");
    if (filters.from > filters.to)
      return setError("วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด");
    setExporting(true);
    setError("");
    try {
      const params = new URLSearchParams({
        report: selectedReport.report,
        audience: selectedReport.audience,
        ...filters,
      });
      const response = await fetch(
        `/api/admin/employee-daily-reports/export?${params}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "ไม่สามารถส่งออกรายงานได้");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `employee-${selectedReport.report}-report-${filters.from}-to-${filters.to}-${selectedReport.audience}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(exportError.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] space-y-6">
      <section className="rounded-[1.75rem] border border-slate-200 bg-white px-6 py-5 shadow-sm sm:px-8 sm:py-6">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/20">
            <FileBarChart size={24} />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">
              Daily reports
            </p>
            <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl">
              Reports
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              เลือกรายงานเพื่อดู Preview และส่งออกข้อมูล
            </p>
            <span className="ml-1 text-xs text-slate-400">
              (Touch to select report)
            </span>
          </div>
        </div>
      </section>
      <section className="grid gap-5 sm:grid-cols-2">
        {reports.map((report) => {
          const Icon = report.icon;
          return (
            <button
              key={report.id}
              type="button"
              onClick={() => openReport(report)}
              className={`group relative flex min-h-28 cursor-pointer items-center gap-4 overflow-hidden rounded-full border border-white/70 bg-gradient-to-r ${report.tone} px-5 py-4 text-left text-white shadow-[0_8px_0_rgba(15,23,42,0.16),0_16px_24px_rgba(15,23,42,0.14)] ring-1 ring-white/25 transition duration-150 hover:-translate-y-1 active:translate-y-1 focus:outline-none focus:ring-4 focus:ring-emerald-300/60 sm:px-6`}
            >
              <span className="pointer-events-none absolute inset-1 rounded-full border border-white/20" />
              <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 shadow-inner shadow-white/20">
                <Icon size={24} />
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block truncate text-base font-bold leading-snug sm:text-lg">
                  {report.title}
                </span>
                <span className="mt-1 block truncate text-xs text-white/80 sm:text-sm">
                  {report.description}
                </span>
              </span>
              <span className="relative inline-flex shrink-0 items-center gap-1 rounded-full border border-white/25 bg-white/15 px-3 py-2 text-[0px] font-semibold shadow-inner shadow-white/10 transition group-hover:bg-white/25 sm:px-4">
                <span className="hidden text-xs sm:inline">กดที่นี่</span>
                <MousePointerClick size={15} /> กดเพื่อเปิด Preview
              </span>
            </button>
          );
        })}
      </section>

      {selectedReport && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="daily-report-title"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute left-1/2 top-1/4 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-400/20 blur-3xl" />
            <div className="absolute bottom-1/4 right-1/4 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl" />
          </div>
          <div className="relative my-4 flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-gradient-to-br from-white via-white to-emerald-50/70 shadow-[0_30px_80px_rgba(15,23,42,0.35)]">
            <div className="relative flex shrink-0 items-start justify-between border-b border-emerald-100/80 bg-gradient-to-r from-white/95 via-white/90 to-emerald-50/80 p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-600">
                  Preview รายงาน
                </p>
                <h2
                  id="daily-report-title"
                  className="mt-1 text-xl font-black text-slate-900"
                >
                  {selectedReport.title}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  พบข้อมูล {rows.length.toLocaleString()} รายการ ·{" "}
                  {selectedReport.report === "new"
                    ? "เฉพาะสถานะทดลองงาน"
                    : "เฉพาะพนักงานพ้นสภาพ"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="cursor-pointer rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-slate-700 hover:shadow-sm"
                aria-label="ปิด"
              >
                <X size={20} />
              </button>
            </div>
            <div className="relative min-h-0 space-y-5 overflow-y-auto bg-white/55 p-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                <label className="text-sm font-semibold text-slate-700">
                  ตั้งแต่วันที่
                  <DatePicker
                    value={filters.from ? dayjs(filters.from) : null}
                    format="DD/MM/YYYY"
                    onChange={(value) =>
                      updateFilter("from", value ? value.format("YYYY-MM-DD") : "")
                    }
                    className="!mt-1.5 !h-10 !w-full !rounded-xl !border-slate-200 !bg-white/90 !px-3 text-sm font-normal shadow-none hover:!border-emerald-500 focus-within:!border-emerald-500 focus-within:!shadow-[0_0_0_4px_rgba(209,250,229,1)]"
                  />
                </label>
                <label className="text-sm font-semibold text-slate-700">
                  ถึงวันที่
                  <DatePicker
                    value={filters.to ? dayjs(filters.to) : null}
                    format="DD/MM/YYYY"
                    onChange={(value) =>
                      updateFilter("to", value ? value.format("YYYY-MM-DD") : "")
                    }
                    className="!mt-1.5 !h-10 !w-full !rounded-xl !border-slate-200 !bg-white/90 !px-3 text-sm font-normal shadow-none hover:!border-emerald-500 focus-within:!border-emerald-500 focus-within:!shadow-[0_0_0_4px_rgba(209,250,229,1)]"
                  />
                </label>
                <SelectField
                  label="สังกัด"
                  nameKey="branch_name"
                  options={options.branches}
                  value={filters.branch_id}
                  onChange={(value) => updateFilter("branch_id", value)}
                />
                <SelectField
                  label="แผนก"
                  nameKey="department_name"
                  options={options.departments}
                  value={filters.department_id}
                  onChange={(value) => updateFilter("department_id", value)}
                />
                <SelectField
                  label="ฝ่าย"
                  nameKey="division_name"
                  options={options.divisions}
                  value={filters.division_id}
                  onChange={(value) => updateFilter("division_id", value)}
                />
                <SelectField
                  label="หน่วย"
                  nameKey="unit_name"
                  options={options.units}
                  value={filters.unit_id}
                  onChange={(value) => updateFilter("unit_id", value)}
                />
                <SelectField
                  label="Level P"
                  nameKey="level_code"
                  options={options.position_levels}
                  value={filters.position_level_id}
                  onChange={(value) => updateFilter("position_level_id", value)}
                />
              </div>
              {loadingOptions && (
                <p className="text-sm text-slate-500">กำลังโหลดตัวเลือก...</p>
              )}
              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-slate-900">
                  รายชื่อพนักงาน
                </h3>
                {loadingPreview && (
                  <span className="inline-flex items-center gap-2 text-sm text-emerald-600">
                    <LoaderCircle size={16} className="animate-spin" />
                    กำลังโหลด Preview...
                  </span>
                )}
              </div>
              <PreviewTable
                rows={rows}
                audience={selectedReport.audience}
                report={selectedReport.report}
              />
            </div>
            <div className="relative flex shrink-0 flex-col-reverse gap-3 border-t border-emerald-100/80 bg-white/80 p-6 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="cursor-pointer rounded-xl border border-red-200 bg-gradient-to-b from-red-500 to-rose-700 px-5 py-3 font-semibold text-white shadow-lg shadow-red-600/20 transition hover:-translate-y-0.5 hover:from-red-600 hover:to-rose-800 active:translate-y-0"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={exporting || loadingOptions || loadingPreview}
                onClick={() => void exportReport()}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-700/20 bg-gradient-to-b from-emerald-400 via-emerald-600 to-green-700 px-5 py-3 font-semibold text-white shadow-lg shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:from-emerald-500 hover:to-green-800 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? (
                  <LoaderCircle size={18} className="animate-spin" />
                ) : (
                  <Download size={18} />
                )}{" "}
                ส่งออก Excel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

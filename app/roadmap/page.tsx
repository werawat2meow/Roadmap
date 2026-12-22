"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Users,
  ClipboardCheck,
  TrendingUp,
  CheckCircle,
  Calendar,
} from "lucide-react";
import StatCard from "./components/StatCard";
import EvaluationChart from "./components/EvaluationChart";
import RecentEvaluations from "./components/RecentEvaluations";

const MONTHS = [
  { val: "all", label: "แสดงทั้งหมด (ทั้งปี)" },
  { val: "1", label: "มกราคม" },
  { val: "2", label: "กุมภาพันธ์" },
  { val: "3", label: "มีนาคม" },
  { val: "4", label: "เมษายน" },
  { val: "5", label: "พฤษภาคม" },
  { val: "6", label: "มิถุนายน" },
  { val: "7", label: "กรกฎาคม" },
  { val: "8", label: "สิงหาคม" },
  { val: "9", label: "กันยายน" },
  { val: "10", label: "ตุลาคม" },
  { val: "11", label: "พฤศจิกายน" },
  { val: "12", label: "ธันวาคม" },
];

type OverviewApiData = {
  stats: {
    totalEmployees: number;
    evaluations: number;
    completed: number;
    promotions: number;
    evalPercent?: number;
  };
  chartData: Array<{ name: string; Total: number; Completed: number }>;
  recentEvaluations: any[];
  branchSummary: any[];
};

type MonitorReport = {
  id: string;
  name?: string;
  evaluationType?: string;
  scorePercent?: string;
  status?: string;
  latestDate?: string | null;
};

type SpecialPermission = {
  id: string;
  expires_at: string;
  status: string;
  isActive: boolean;
  employees?: {
    employee_code?: string;
    first_name_th?: string;
    last_name_th?: string;
  };
};

export default function OverviewPage() {
  const router = useRouter();
  const [showPopup, setShowPopup] = useState(true);
  const [apiData, setApiData] = useState<OverviewApiData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterMonth, setFilterMonth] = useState("all");
  const [filterYear, setFilterYear] = useState(
    new Date().getFullYear().toString(),
  );
  const [monitorTab, setMonitorTab] = useState("overview");
  const [monitorPresentRows, setMonitorPresentRows] = useState<any[]>([]);
  const [monitorReports, setMonitorReports] = useState<MonitorReport[]>([]);
  const [monitorChecklistRows, setMonitorChecklistRows] = useState<any[]>([]);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [presentLevelFilter, setPresentLevelFilter] = useState("p7-plus");
  const [specialPermissions, setSpecialPermissions] = useState<SpecialPermission[]>([]);
  const [managerLockDay, setManagerLockDay] = useState<number | null>(null);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      try {
        const res = await fetch(
          `/roadmap/api?month=${filterMonth}&year=${filterYear}`,
        );
        const json = await res.json();
        if (json.success) {
          setApiData(json);
        } else {
          setApiData(null);
          console.error("API error:", json.error);
        }
      } catch (err) {
        console.error("Fetch error:", err);
        setApiData(null);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [filterMonth, filterYear]);

  useEffect(() => {
    async function fetchMonitorData() {
      setMonitorLoading(true);
      try {
        const reportTypes = [
          "probation",
          "performance",
          "promote",
          "progression",
          "annual-evaluation",
        ];
        const reportQuery = filterMonth === "all"
          ? `year=${filterYear}`
          : `month=${filterMonth}&year=${filterYear}`;
        const [
          checklistResponse,
          cycleResponse,
          exceptionResponse,
          ...reportResponses
        ] =
          await Promise.all([
            fetch("/roadmap/api/checklist", { cache: "no-store" }),
            fetch("/roadmap/api/settings/cycle", { cache: "no-store" }),
            fetch("/roadmap/api/settings/cycle/exceptions", { cache: "no-store" }),
            ...reportTypes.map((type) =>
              fetch(`/roadmap/api/reports/evaluation-history?type=${type}&${reportQuery}`, {
                cache: "no-store",
              }),
            ),
          ]);

        const checklistJson = await checklistResponse.json();
        const cycleJson = await cycleResponse.json();
        const exceptionJson = await exceptionResponse.json();

        setManagerLockDay(
          cycleJson.success
            ? Number(cycleJson.data?.manager_lock_day || 0)
            : null,
        );
        setSpecialPermissions(
          exceptionJson.success
            ? (exceptionJson.data || []).filter(
                (item: SpecialPermission) =>
                  item.status === "active" && item.isActive,
              )
            : [],
        );
        setMonitorPresentRows(checklistJson.success ? checklistJson.data || [] : []);
        setMonitorChecklistRows(checklistJson.success ? checklistJson.data || [] : []);

        const reportJson = await Promise.all(
          reportResponses.map((response) => response.json()),
        );
        setMonitorReports(
          reportJson
            .flatMap((result) => (result.success ? result.data || [] : []))
            .sort((a, b) => String(b.latestDate || "").localeCompare(String(a.latestDate || ""))),
        );
      } catch (error) {
        console.error("Monitor data error:", error);
        setMonitorPresentRows([]);
        setMonitorReports([]);
        setMonitorChecklistRows([]);
        setSpecialPermissions([]);
        setManagerLockDay(null);
      } finally {
        setMonitorLoading(false);
      }
    }

    fetchMonitorData();
  }, [filterMonth, filterYear]);

  const monitorPresentPreview = monitorPresentRows
    .filter((row) => {
      const level = Number(String(row.level || "").match(/P(\d+)/i)?.[1] || 0);
      const applicable = (row.checklist || []).filter(
        (item: any) => item.applicability !== "not_applicable",
      );
      return (
        row.evaluationStatus === "Completed" &&
        applicable.length > 0 &&
        applicable.every((item: any) => item.status === "passed") &&
        (presentLevelFilter === "p2-p6"
          ? level >= 2 && level <= 6
          : level >= 7)
      );
    })
    .slice(0, 2);

  const monitorReportPreview = monitorReports.slice(0, 2);
  const monitorChecklistPreview = monitorChecklistRows
    .filter((row) => {
      const applicable = (row.checklist || []).filter(
        (item: any) => item.status !== "not_applicable",
      );
      return applicable.some((item: any) => item.status !== "passed");
    })
    .slice(0, 2);

  const monitorChecklistCompletedCount = monitorChecklistRows.filter((row) => {
    const applicable = (row.checklist || []).filter(
      (item: any) => item.status !== "not_applicable",
    );
    return applicable.length > 0 && applicable.every((item: any) => item.status === "passed");
  }).length;

  const monitorChecklistCompletedPreview = monitorChecklistRows
    .filter((row) => {
      const applicable = (row.checklist || []).filter(
        (item: any) => item.status !== "not_applicable",
      );
      return applicable.length > 0 && applicable.every((item: any) => item.status === "passed");
    })
    .slice(0, 2);

  const stats = apiData
    ? [
        {
          title: "TOTAL EMPLOYEES",
          value: apiData.stats.totalEmployees.toLocaleString(),
          percentage: 0, // ยอดสะสมอาจไม่ต้องโชว์ %
          icon: <Users />,
          color: "#EF4444",
        },
        {
          title: "EVALUATIONS",
          value: apiData.stats.evaluations.toLocaleString(),
          percentage: apiData.stats.evalPercent ?? 0, // ใช้ % ความสำเร็จรวม
          icon: <ClipboardCheck />,
          color: "#8B5CF6",
        },
        {
          title: "COMPLETED",
          value: apiData.stats.completed.toLocaleString(),
          percentage: apiData.stats.evalPercent ?? 0,
          icon: <CheckCircle />,
          color: "#10B981",
        },
        {
          title: "PROMOTIONS",
          value: apiData.stats.promotions.toLocaleString(),
          percentage: 0,
          icon: <TrendingUp />,
          color: "#F97316",
        },
      ]
    : [];

  const currentYearNum = new Date().getFullYear();
  const yearOptions = [
    currentYearNum - 2,
    currentYearNum - 1,
    currentYearNum,
    currentYearNum + 1,
  ];

  return (
    <>
      {showPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-[28px] bg-white p-6 shadow-xl">
            <h2 className="text-2xl font-bold text-slate-900">
              เริ่มต้นประเมินพนักงาน
            </h2>
            <p className="mt-3 text-slate-600">
              หากต้องการทำแบบฟอร์มประเมิน ให้คลิกที่เมนู Employee
              เพื่อเลือกพนักงานและประเมิน
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setShowPopup(false)}
                className="cursor-pointer w-full rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white"
              >
                ดู Overview ต่อ
              </button>
              <button
                type="button"
                onClick={() => router.push("/roadmap/employee")}
                className="cursor-pointer w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-3 text-sm font-semibold text-white"
              >
                ไปที่เมนู Employee
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="p-4 md:p-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-4xl font-black text-slate-900">Overview</h1>
            <p className="mt-2 text-sm text-slate-700">
              ภาพรวมผลการประเมินประจำปี {filterYear}{" "}
              {filterMonth !== "all"
                ? `(เดือน${MONTHS.find((m) => m.val === filterMonth)?.label})`
                : ""}
            </p>
          </div>

          <div className="flex items-center gap-3 bg-white p-2 px-4 rounded-2xl border border-slate-200 shadow-sm">
            <Calendar className="w-5 h-5 text-slate-400" />
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="bg-transparent text-sm font-bold text-slate-700 outline-none cursor-pointer"
            >
              {MONTHS.map((m) => (
                <option key={m.val} value={m.val}>
                  {m.label}
                </option>
              ))}
            </select>

            <div className="w-[1px] h-6 bg-slate-200 mx-1" />

            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="bg-transparent text-sm font-bold text-slate-700 outline-none cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y.toString()}>
                  {(y +543).toString()}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading
            ? [1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-32 rounded-2xl bg-slate-100 animate-pulse"
                />
              ))
            : stats.map((stat) => <StatCard key={stat.title} {...stat} />)}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <EvaluationChart data={apiData?.chartData ?? []} />
          </div>
          <div>
            <RecentEvaluations
              data={apiData?.branchSummary ?? []}
              month={filterMonth}
              year={filterYear}
            />
          </div>
        </div>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
          <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="mt-1 text-2xl font-black text-slate-900">
                ข้อมูลเบื้องต้น
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                ดูสถานะสำคัญของแต่ละส่วนจากหน้าเดียว
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-400">
              ข้อมูลตามตัวกรองด้านบน
            </span>
          </div>

          <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
            {[
              ["overview", "ภาพรวม"],
              ["evaluations", "การประเมิน"],
              ["employees", "พนักงาน"],
              ["approvals", "อนุมัติและรายงาน"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMonitorTab(key)}
                className={`cursor-pointer rounded-xl px-4 py-2 text-sm font-bold transition ${
                  monitorTab === key
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {key === "overview"
                  ? "Present"
                  : key === "evaluations"
                    ? "ผลการประเมิน"
                    : key === "employees"
                      ? "Checklist"
                      : "อนุมัติ"}
              </button>
            ))}
          </div>

          {loading || !apiData ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : (
            <>
              {monitorTab === "overview" && (
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">ข้อมูล Present</h3>
                      <p className="text-sm text-slate-500">แสดงตัวอย่าง 2 รายการจากเมนู Present</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={presentLevelFilter}
                        onChange={(event) => setPresentLevelFilter(event.target.value)}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
                      >
                        <option value="p7-plus">P7 ขึ้นไป</option>
                        <option value="p2-p6">P2–P6</option>
                      </select>
                      <button type="button" onClick={() => router.push("/roadmap/present")} className="cursor-pointer rounded-xl bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-700">
                        ดูทั้งหมด
                      </button>
                    </div>
                  </div>
                  {monitorLoading ? (
                    <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
                  ) : monitorPresentPreview.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                      ยังไม่มีพนักงานที่ผ่านเงื่อนไขในกลุ่มนี้
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {monitorPresentPreview.map((row) => (
                        <div key={row.id} className="flex items-center justify-between rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-blue-50 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                          <div>
                            <p className="font-bold text-slate-900">{row.employeeName}</p>
                            <p className="mt-1 text-xs text-slate-500">{row.position || "-"} · {row.department || "-"}</p>
                          </div>
                          <div className="text-right">
                            <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-black text-indigo-700">{row.level || "-"}</span>
                            <p className="mt-2 text-xs font-semibold text-emerald-700">พร้อมดูใน Present</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {monitorTab === "evaluations" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">ผลการประเมินล่าสุด</h3>
                      <p className="text-sm text-slate-500">แสดงตัวอย่าง 2 รายการจากเมนู Reports</p>
                    </div>
                      <button type="button" onClick={() => router.push("/roadmap/reports")} className="cursor-pointer rounded-xl bg-emerald-600 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-700">
                      ดู Reports ทั้งหมด
                    </button>
                  </div>
                  {monitorLoading ? (
                    <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
                  ) : monitorReportPreview.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                      ยังไม่มีผลการประเมินในช่วงที่เลือก
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {monitorReportPreview.map((row) => (
                        <div key={row.id} className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-bold text-slate-900">{row.name || "ไม่ระบุชื่อ"}</p>
                              <p className="mt-1 text-xs text-slate-500">{row.evaluationType || "-"}</p>
                            </div>
                            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">{row.scorePercent || "-"}</span>
                          </div>
                          <div className="mt-3 flex justify-between text-xs text-slate-500">
                            <span>สถานะ: {row.status || "-"}</span>
                            <span>{row.latestDate ? new Date(row.latestDate).toLocaleDateString("th-TH") : "-"}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {monitorTab === "employees" && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900">Checklist ที่ต้องติดตาม</h3>
                      <p className="text-sm text-slate-500">แสดงตัวอย่างรายการที่ยังตรวจไม่ครบ 2 รายการ</p>
                      <p className="mt-2 text-sm font-semibold text-emerald-700">
                        ตรวจครบแล้ว {monitorChecklistCompletedCount} รายการ
                      </p>
                    </div>
                    <button type="button" onClick={() => router.push("/roadmap/checklist")} className="cursor-pointer rounded-xl bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-700">
                      ดู Checklist ทั้งหมด
                    </button>
                  </div>
                  {monitorLoading ? (
                    <div className="h-24 animate-pulse rounded-2xl bg-slate-100" />
                  ) : monitorChecklistPreview.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                      Checklist ครบถ้วนแล้ว หรือยังไม่มีรายการ
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {monitorChecklistPreview.map((row) => {
                        const applicable = (row.checklist || []).filter((item: any) => item.status !== "not_applicable");
                        const passed = applicable.filter((item: any) => item.status === "passed").length;
                        return (
                        <div key={row.id} className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                            <div className="flex items-center justify-between">
                              <p className="font-bold text-slate-900">{row.employeeName}</p>
                              <span className="text-sm font-black text-amber-700">{passed}/{applicable.length}</span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">{row.evaluationType || "-"} · {row.department || "-"}</p>
                            <p className="mt-3 text-xs font-semibold text-amber-800">อยู่ระหว่างตรวจสอบ</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {!monitorLoading && monitorChecklistCompletedPreview.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-bold text-emerald-800">ตัวอย่าง Checklist ที่ตรวจครบแล้ว</h4>
                      <div className="grid gap-3 md:grid-cols-2">
                        {monitorChecklistCompletedPreview.map((row) => (
                          <div key={`completed-${row.id}`} className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-4 shadow-sm">
                            <div className="flex items-center justify-between gap-3">
                              <p className="font-bold text-slate-900">{row.employeeName}</p>
                              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">ตรวจครบแล้ว</span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">{row.evaluationType || "-"} · {row.department || "-"}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {monitorTab === "legacy-overview" && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl bg-blue-50 p-5">
                    <p className="text-sm font-semibold text-blue-700">รายการประเมินทั้งหมด</p>
                    <p className="mt-2 text-3xl font-black text-blue-950">{apiData.stats.evaluations}</p>
                    <p className="mt-1 text-xs text-blue-700">ตามเดือน/ปีที่เลือก</p>
                  </div>
                  <div className="rounded-2xl bg-emerald-50 p-5">
                    <p className="text-sm font-semibold text-emerald-700">ดำเนินการเสร็จแล้ว</p>
                    <p className="mt-2 text-3xl font-black text-emerald-950">{apiData.stats.completed}</p>
                    <p className="mt-1 text-xs text-emerald-700">จากรายการประเมินทั้งหมด</p>
                  </div>
                  <div className="rounded-2xl bg-amber-50 p-5">
                    <p className="text-sm font-semibold text-amber-700">อยู่ระหว่างดำเนินการ</p>
                    <p className="mt-2 text-3xl font-black text-amber-950">
                      {Math.max(apiData.stats.evaluations - apiData.stats.completed, 0)}
                    </p>
                    <p className="mt-1 text-xs text-amber-700">ควรติดตามต่อ</p>
                  </div>
                  <div className="rounded-2xl bg-orange-50 p-5">
                    <p className="text-sm font-semibold text-orange-700">รายการปรับตำแหน่ง</p>
                    <p className="mt-2 text-3xl font-black text-orange-950">{apiData.stats.promotions}</p>
                    <p className="mt-1 text-xs text-orange-700">จากข้อมูลที่อนุมัติแล้ว</p>
                  </div>
                </div>
              )}

              {monitorTab === "legacy-evaluations" && (
                <div className="grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
                  <div className="rounded-2xl border border-slate-200 p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900">ความคืบหน้าการประเมิน</h3>
                      <span className="text-sm font-black text-blue-600">{apiData.stats.evalPercent ?? 0}%</span>
                    </div>
                    <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-500 to-emerald-500"
                        style={{ width: `${Math.min(apiData.stats.evalPercent ?? 0, 100)}%` }}
                      />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-slate-500">ทั้งหมด</p>
                        <p className="mt-1 text-xl font-black text-slate-900">{apiData.stats.evaluations}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-50 p-3">
                        <p className="text-emerald-700">เสร็จแล้ว</p>
                        <p className="mt-1 text-xl font-black text-emerald-900">{apiData.stats.completed}</p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-5">
                    <h3 className="font-bold text-slate-900">ประเภทข้อมูลที่ติดตาม</h3>
                    <div className="mt-4 space-y-3 text-sm">
                      {apiData.chartData.slice(-4).map((item) => (
                        <div key={item.name} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                          <span className="text-slate-600">{item.name}</span>
                          <span className="font-bold text-slate-900">{item.Completed}/{item.Total}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {monitorTab === "legacy-employees" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 p-5">
                    <p className="text-sm font-semibold text-slate-500">พนักงานในระบบ</p>
                    <p className="mt-2 text-4xl font-black text-slate-900">{apiData.stats.totalEmployees}</p>
                    <button type="button" onClick={() => router.push("/roadmap/employee")} className="mt-4 cursor-pointer rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
                      ไปที่เมนู Employee
                    </button>
                  </div>
                  <div className="rounded-2xl border border-slate-200 p-5">
                    <p className="text-sm font-semibold text-slate-500">การติดตามรอบประเมิน</p>
                    <p className="mt-2 text-4xl font-black text-slate-900">{apiData.stats.evaluations}</p>
                    <p className="mt-1 text-sm text-slate-500">มีรายการประเมินในช่วงที่เลือก</p>
                  </div>
                </div>
              )}

              {monitorTab === "approvals" && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                    <p className="text-sm font-semibold text-emerald-700">รายการเสร็จสิ้น</p>
                    <p className="mt-2 text-3xl font-black text-emerald-950">{apiData.stats.completed}</p>
                    <button type="button" onClick={() => router.push("/roadmap/reports")} className="mt-4 cursor-pointer text-sm font-bold text-emerald-700 hover:text-emerald-900">
                      ดูที่ Reports →
                    </button>
                  </div>
                  <div className="rounded-2xl border border-orange-200 bg-orange-50 p-5">
                    <p className="text-sm font-semibold text-orange-700">การอนุมัติ</p>
                    <p className="mt-2 text-3xl font-black text-orange-950">{apiData.stats.promotions}</p>
                    <button type="button" onClick={() => router.push("/roadmap/executive")} className="mt-4 cursor-pointer text-sm font-bold text-orange-700 hover:text-orange-900">
                      ดูที่ Management →
                    </button>
                  </div>
                  <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
                    <p className="text-sm font-semibold text-blue-700">ตรวจสอบ Checklist</p>
                    <p className="mt-2 text-3xl font-black text-blue-950">ดูรายการ</p>
                    <button type="button" onClick={() => router.push("/roadmap/checklist")} className="mt-4 cursor-pointer text-sm font-bold text-blue-700 hover:text-blue-900">
                      ดูที่ Checklist →
                    </button>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                    <div className="mb-4">
                      <h3 className="font-bold text-amber-900">
                        สิทธิ์ประเมินกรณีพิเศษ
                      </h3>
                      <p className="mt-1 text-sm text-amber-700">
                        รอบปกติปิดรับวันที่ {managerLockDay || "-"} ของรอบเดือน
                      </p>
                    </div>

                    {specialPermissions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-amber-300 bg-white p-4 text-center text-sm text-slate-500">
                        ไม่มีผู้ได้รับสิทธิ์ประเมินกรณีพิเศษ
                      </div>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2">
                        {specialPermissions.slice(0, 2).map((permission) => {
                          const employee = permission.employees;
                          const employeeName = [
                            employee?.first_name_th,
                            employee?.last_name_th,
                          ]
                            .filter(Boolean)
                            .join(" ") || "ไม่ระบุชื่อ";

                          return (
                            <div
                              key={permission.id}
                              className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <p className="font-bold text-slate-900">
                                    {employeeName}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    รอบปกติปิดรับวันที่ {managerLockDay || "-"}
                                  </p>
                                </div>
                                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                                  ได้รับสิทธิ์
                                </span>
                              </div>
                              <p className="mt-3 text-sm font-semibold text-red-600">
                                อนุญาตให้ประเมินถึงวันที่ {new Date(
                                  permission.expires_at,
                                ).toLocaleDateString("th-TH")}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileImage,
  Presentation,
  Search,
  X,
} from "lucide-react";
import { toPng } from "html-to-image";
import JSZip from "jszip";

type Employee = {
  id: string;
  employeeCode: string;
  name: string;
  englishName: string;
  nickname: string;
  englishNickname: string;
  phone: string;
  reason: string;
  photoUrl: string | null;
  branch: string;
  branchCode: string;
  branchLogoUrl: string | null;
  branchTextColor: string | null;
  branchMutedTextColor: string | null;
  department: string;
  division: string;
  unit: string;
  position: string;
  level: string;
  hireDate: string | null;
  resignationDate: string | null;
  statusCode: string;
};
type Filters = {
  branch: string;
  department: string;
  division: string;
  unit: string;
};

const emptyFilters: Filters = {
  branch: "",
  department: "",
  division: "",
  unit: "",
};
const dateText = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "-";
const presentationImageUrl = (value: string | null) => {
  if (!value || value.startsWith("/")) return value;
  return `/recruitment/api/image-proxy?url=${encodeURIComponent(value)}`;
};

export default function ResignedEmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [search, setSearch] = useState("");
  const [presentation, setPresentation] = useState<Employee[] | null>(null);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/roadmap/api/resigned-employees", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success)
          throw new Error(result.error || "โหลดข้อมูลไม่สำเร็จ");
        setEmployees(result.data || []);
      })
      .catch((loadError: Error) => setError(loadError.message))
      .finally(() => setLoading(false));
  }, []);

  const options = useMemo(
    () => ({
      branch: [
        ...new Set(employees.map((e) => e.branch).filter(Boolean)),
      ].sort(),
      department: [
        ...new Set(
          employees
            .filter((e) => !filters.branch || e.branch === filters.branch)
            .map((e) => e.department)
            .filter(Boolean),
        ),
      ].sort(),
      division: [
        ...new Set(
          employees
            .filter(
              (e) =>
                (!filters.branch || e.branch === filters.branch) &&
                (!filters.department || e.department === filters.department),
            )
            .map((e) => e.division)
            .filter(Boolean),
        ),
      ].sort(),
      unit: [
        ...new Set(
          employees
            .filter(
              (e) =>
                (!filters.branch || e.branch === filters.branch) &&
                (!filters.department || e.department === filters.department) &&
                (!filters.division || e.division === filters.division),
            )
            .map((e) => e.unit)
            .filter(Boolean),
        ),
      ].sort(),
    }),
    [employees, filters],
  );

  const filtered = useMemo(
    () =>
      employees.filter((employee) => {
        const haystack =
          `${employee.name} ${employee.englishName} ${employee.nickname} ${employee.englishNickname} ${employee.employeeCode}`.toLowerCase();
        return (
          (!search || haystack.includes(search.toLowerCase())) &&
          (!filters.branch || employee.branch === filters.branch) &&
          (!filters.department || employee.department === filters.department) &&
          (!filters.division || employee.division === filters.division) &&
          (!filters.unit || employee.unit === filters.unit)
        );
      }),
    [employees, filters, search],
  );

  const toggleAll = () =>
    setSelectedIds(
      selectedIds.length === filtered.length
        ? []
        : filtered.map((employee) => employee.id),
    );
  const toggle = (id: string) =>
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  const openPresentation = () => {
    const selected = employees.filter((employee) =>
      selectedIds.includes(employee.id),
    );
    if (selected.length) {
      setPresentation(selected);
      setPage(0);
    }
  };
  const setFilter = (key: keyof Filters, value: string) =>
    setFilters((current) => ({
      ...current,
      [key]: value,
      ...(key === "branch" ? { department: "", division: "", unit: "" } : {}),
      ...(key === "department" ? { division: "", unit: "" } : {}),
      ...(key === "division" ? { unit: "" } : {}),
    }));

  if (presentation)
    return (
      <PresentationViewer
        employees={presentation}
        page={page}
        setPage={setPage}
        onClose={() => setPresentation(null)}
      />
    );

  return (
    <div className="resigned-employees-page min-h-screen bg-[#f8fafc] p-6 text-slate-900 lg:p-10">
      <style jsx global>{`
        .resigned-employees-page button:not(:disabled),
        .resigned-employees-page select,
        .resigned-employees-page input[type="checkbox"] {
          cursor: pointer;
        }
      `}</style>
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black">Resigned Employees</h1>
            <p className="mt-1 text-sm text-slate-500">
              รายชื่อพนักงานที่ลาออกแล้ว และดู Present รายบุคคลหรือหลายคนได้
            </p>
          </div>
          <button
            onClick={openPresentation}
            disabled={!selectedIds.length}
            className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Presentation className="mr-2 inline" size={17} />
            ดู Present Resigned ({selectedIds.length})
          </button>
        </div>
        {error && (
          <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap gap-3">
            <div className="flex min-w-[260px] flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Search size={18} className="text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="ค้นหาชื่อ หรือรหัสพนักงาน"
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>
            {(
              [
                ["branch", "สังกัด"],
                ["department", "แผนก"],
                ["division", "ฝ่าย"],
                ["unit", "หน่วย"],
              ] as [keyof Filters, string][]
            ).map(([key, label]) => (
              <select
                key={key}
                value={filters[key]}
                onChange={(event) => setFilter(key, event.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"
              >
                <option value="">ทุก{label}</option>
                {options[key].map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ))}
          </div>
          <div className="mb-3 flex items-center justify-between text-sm text-slate-500">
            <span>พบ {filtered.length} คน</span>
            <button
              onClick={() => {
                setFilters(emptyFilters);
                setSearch("");
                setSelectedIds([]);
              }}
              className="text-blue-600 hover:underline"
            >
              ล้างตัวกรอง
            </button>
          </div>
          {loading ? (
            <p className="py-12 text-center text-slate-500">
              กำลังโหลดข้อมูล...
            </p>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              <FileImage className="mx-auto mb-3" size={36} />
              <p>ไม่พบรายชื่อพนักงานที่ลาออกแล้ว</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={
                          filtered.length > 0 &&
                          filtered.every((employee) =>
                            selectedIds.includes(employee.id),
                          )
                        }
                        onChange={toggleAll}
                      />
                    </th>
                    <th className="px-4 py-3">พนักงาน</th>
                    <th className="px-4 py-3">สังกัด / แผนก</th>
                    <th className="px-4 py-3">ฝ่าย / หน่วย</th>
                    <th className="px-4 py-3">วันที่ลาออก</th>
                    <th className="px-4 py-3">สถานะ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((employee) => (
                    <tr key={employee.id} className="hover:bg-slate-50">
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(employee.id)}
                          onChange={() => toggle(employee.id)}
                        />
                      </td>
                      <td className="px-4 py-4">
                        <div className="font-semibold">{employee.name}</div>
                        <div className="text-xs text-slate-400">
                          {employee.employeeCode} · {employee.position || "-"}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {employee.branch || "-"}
                        <div className="text-xs text-slate-400">
                          {employee.department || "-"}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {employee.division || "-"}
                        <div className="text-xs text-slate-400">
                          {employee.unit || "-"}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {dateText(employee.resignationDate)}
                      </td>
                      <td className="px-4 py-4">
                        <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                          {employee.statusCode || "RESIGNED"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function PresentationViewer({
  employees,
  page,
  setPage,
  onClose,
}: {
  employees: Employee[];
  page: number;
  setPage: (page: number) => void;
  onClose: () => void;
}) {
  const exportRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [textColor, setTextColor] = useState<"branch" | "white" | "black">(
    "branch",
  );
  const employee = employees[page];
  const templateCode = employee.branchCode || "OB";
  const displayName = employee.englishName || employee.name;
  const displayNickname = employee.englishNickname || employee.nickname || "-";
  const resolvedTextColor =
    textColor === "branch"
      ? employee.branchTextColor || "#FFFFFF"
      : textColor === "white"
        ? "#FFFFFF"
        : "#0F172A";
  const resolvedMutedTextColor =
    textColor === "branch"
      ? employee.branchMutedTextColor || resolvedTextColor
      : resolvedTextColor;
  const textColorClass =
    textColor === "white"
      ? "text-white"
      : textColor === "black"
        ? "text-slate-900"
        : "";
  const dividerClass =
    textColor === "white"
      ? "border-white/70"
      : textColor === "black"
        ? "border-slate-900/50"
        : "border-current/40";
  const textStyle = {
    color: resolvedTextColor,
    "--present-muted-color": resolvedMutedTextColor,
  } as CSSProperties;
  const download = async () => {
    if (!exportRef.current || downloading) return;
    setDownloading(true);
    try {
      await document.fonts.ready;
      const zip = employees.length > 1 ? new JSZip() : null;
      let singleDataUrl = "";
      for (let index = 0; index < employees.length; index += 1) {
        setPage(index);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const dataUrl = await toPng(exportRef.current, {
          pixelRatio: 2,
          cacheBust: true,
          backgroundColor: "#ffffff",
        });
        const filename = `present-resigned-${employees[index].employeeCode || index + 1}.png`;
        if (zip) zip.file(filename, dataUrl.split(",")[1], { base64: true });
        else singleDataUrl = dataUrl;
      }
      const link = document.createElement("a");
      if (zip) {
        link.href = URL.createObjectURL(
          await zip.generateAsync({ type: "blob" }),
        );
        link.download = "present-resigned.zip";
      } else {
        link.href = singleDataUrl;
        link.download = `present-resigned-${employee.employeeCode || "employee"}.png`;
      }
      document.body.appendChild(link);
      link.click();
      link.remove();
    } finally {
      setDownloading(false);
    }
  };
  return (
    <div className="resigned-employees-page min-h-screen bg-white p-4 text-slate-900 lg:p-6">
      <style jsx global>{`
        .resigned-employees-page button:not(:disabled),
        .resigned-employees-page select,
        .resigned-employees-page input[type="checkbox"] {
          cursor: pointer;
        }
      `}</style>
      <div className="mx-auto max-w-[1420px]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">
            ตัวอย่าง Present Resigned ({page + 1}/{employees.length})
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={22} />
          </button>
        </div>
        <div
          ref={exportRef}
          className="relative aspect-[1672/941] overflow-hidden border border-slate-200 bg-[#03264c] shadow-sm"
        >
          <img
            src={`/presentation/${encodeURIComponent(templateCode)}/BG_H.png`}
            alt="Presentation header"
            className="absolute inset-x-0 top-0 h-[49.95%] w-full object-fill"
          />
          <img
            src={`/presentation/${encodeURIComponent(templateCode)}/BG_F.png`}
            alt="Presentation footer"
            className="absolute inset-x-0 bottom-0 h-[50.05%] w-full object-fill"
          />
          <div className="absolute left-[5%] top-[5.7%] z-10 flex h-[16%] w-[10%] items-center justify-center rounded-xl bg-white/50 p-2 shadow-lg">
            <img
              src={
                presentationImageUrl(employee.branchLogoUrl) ||
                `/logo/${encodeURIComponent(templateCode)}.jpg`
              }
              alt="โลโก้สังกัด"
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-[3%] top-[22%] z-20 -rotate-[14deg] border-[5px] border-red-600/85 px-5 py-2 text-red-600/85"
            style={{
              fontSize: "clamp(1.5rem, 4vw, 4rem)",
              fontWeight: 900,
              letterSpacing: "0.06em",
              lineHeight: 1,
              textShadow: "0 0 1px rgba(153, 0, 0, 0.5)",
            }}
          >
            RESIGN
          </div>
          <div
            className={`absolute inset-x-0 bottom-0 z-10 grid h-[48%] grid-cols-[minmax(180px,25%)_1fr] items-center gap-[3%] px-[7%] py-[4%] ${textColorClass}`}
            style={textStyle}
          >
            <div className="flex aspect-square max-w-[300px] items-center justify-center overflow-hidden rounded-2xl bg-slate-100 text-7xl font-black text-slate-500 shadow-lg">
              {employee.photoUrl ? (
                <img
                  src={presentationImageUrl(employee.photoUrl) || undefined}
                  alt={displayName}
                  className="h-full w-full object-contain"
                />
              ) : (
                displayName.slice(0, 1)
              )}
            </div>
            <div className={textColorClass}>
              <h3 className="text-4xl font-black leading-none">
                RESIGNED
                <br />
                EMPLOYEE
              </h3>
              <div className={`mt-4 border-t ${dividerClass} pt-3`}>
                <div className="grid grid-cols-3 gap-x-8 gap-y-3 text-sm md:text-base">
                  <Info label="Full Name" value={displayName} />
                  <Info label="Nickname" value={displayNickname} />
                  <Info label="Employee ID" value={employee.employeeCode} />
                  <Info label="Phone Number" value={employee.phone || "-"} />
                  <Info label="Position" value={employee.position || "-"} />
                  <Info label="Level" value={employee.level || "-"} />
                  <Info label="Division" value={employee.division || "-"} />
                  <Info label="Department" value={employee.department || "-"} />
                  <Info
                    label="Employment Start Date"
                    value={dateText(employee.hireDate)}
                  />
                  <Info
                    label="Last Working Date"
                    value={dateText(employee.resignationDate)}
                  />
                  <Info label="Reason" value={employee.reason || "-"} />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-1 text-xs">
            <span className="px-2 text-slate-500">Text color</span>
            <button
              onClick={() => setTextColor("branch")}
              disabled={downloading}
              className={`rounded-md px-3 py-1.5 font-semibold ${textColor === "branch" ? "bg-blue-100 text-blue-700" : "text-slate-600 hover:bg-slate-100"}`}
            >
              Branch setting
            </button>
            <button
              onClick={() => setTextColor("white")}
              disabled={downloading}
              className={`rounded-md px-3 py-1.5 font-semibold ${textColor === "white" ? "bg-slate-800 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              White
            </button>
            <button
              onClick={() => setTextColor("black")}
              disabled={downloading}
              className={`rounded-md px-3 py-1.5 font-semibold ${textColor === "black" ? "bg-slate-200 text-slate-900" : "text-slate-600 hover:bg-slate-100"}`}
            >
              Black
            </button>
          </div>
          <button
            onClick={() => setPage(Math.max(0, page - 1))}
            disabled={page === 0 || downloading}
            className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40"
          >
            <ChevronLeft className="mr-1 inline" size={16} />
            ก่อนหน้า
          </button>
          <button
            onClick={() => setPage(Math.min(employees.length - 1, page + 1))}
            disabled={page === employees.length - 1 || downloading}
            className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40"
          >
            ถัดไป
            <ChevronRight className="ml-1 inline" size={16} />
          </button>
          <button
            onClick={() => void download()}
            disabled={downloading}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            <Download className="mr-1 inline" size={16} />
            {downloading
              ? "กำลังดาวน์โหลด..."
              : employees.length > 1
                ? "ดาวน์โหลดทั้งหมด (.zip)"
                : "ดาวน์โหลดรูป"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div
        className="text-xs font-semibold"
        style={{ color: "var(--present-muted-color)", opacity: 0.9 }}
      >
        {label}
      </div>
      <div className="font-bold">{value}</div>
    </div>
  );
}

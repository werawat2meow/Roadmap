"use client";

import { useEffect, useState } from "react";
import { FileText, RefreshCw, Search } from "lucide-react";

type Employee = {
  id: string;
  employee_code?: string;
  first_name_th?: string;
  last_name_th?: string;
  position_name?: string;
  level_code?: string;
  evaluation?: { new_designation?: string; new_level?: string; newSalary?: number | string };
};

type ContractFields = Record<string, string>;

const meaningful = (value?: string) => value && value !== "-" ? value : "";

const editableFields = [
  ["contractNo", "เลขที่สัญญาจ้าง"], ["contractDate", "วันที่ทำสัญญา"],
  ["companyNameTh", "ชื่อบริษัท (ไทย)"], ["companyNameEn", "ชื่อบริษัท (อังกฤษ)"],
  ["companyAddress", "ที่อยู่บริษัท"], ["taxId", "เลขประจำตัวผู้เสียภาษี"], ["companyPhone", "เบอร์โทรบริษัท"],
  ["signerNameTh", "ผู้มีอำนาจลงนาม (ไทย)"], ["signerNameEn", "ผู้มีอำนาจลงนาม (อังกฤษ)"], ["signerPosition", "ตำแหน่งผู้มีอำนาจลงนาม"],
  ["employeeNameTh", "ชื่อ-นามสกุลพนักงาน (ไทย)"], ["nickname", "ชื่อเล่น"], ["employeeNameEn", "ชื่อ-นามสกุลพนักงาน (อังกฤษ)"],
  ["nationality", "สัญชาติ"], ["idOrPassport", "เลขบัตรประชาชน / หนังสือเดินทาง"], ["employeePhone", "เบอร์โทรพนักงาน"],
  ["employeeAddress", "ที่อยู่พนักงาน"], ["position", "ตำแหน่ง"], ["level", "ระดับ"], ["department", "แผนก"],
  ["divisionUnit", "ฝ่าย / หน่วย"], ["startDate", "วันเริ่มสัญญา"], ["salary", "เงินเดือน"],
] as const;

export default function EmploymentContractPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [pdfUrl, setPdfUrl] = useState("/Contract.pdf");
  const [fields, setFields] = useState<ContractFields>({});
  const [loading, setLoading] = useState(true);
  const [loadingFields, setLoadingFields] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/roadmap/api/employment-contract/employees", { cache: "no-store" })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error(json.error || "โหลดรายชื่อไม่สำเร็จ");
        if (active) setEmployees(Array.isArray(json.data) ? json.data : []);
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "โหลดรายชื่อไม่สำเร็จ"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function selectEmployee(employeeId: string) {
    setSelectedId(employeeId); setFields({}); setPdfUrl("/Contract.pdf"); setLoadingFields(true); setError("");
    try {
      const response = await fetch(`/roadmap/api/employment-contract/export?format=json&employeeId=${encodeURIComponent(employeeId)}`, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok || !json.success) throw new Error(json.error || "โหลดข้อมูลสัญญาไม่สำเร็จ");
      setFields(json.data || {});
    } catch (reason) { setError(reason instanceof Error ? reason.message : "โหลดข้อมูลสัญญาไม่สำเร็จ"); }
    finally { setLoadingFields(false); }
  }

  async function generate() {
    if (!selectedId || loadingFields) return;
    setGenerating(true); setError("");
    try {
      const params = new URLSearchParams({ employeeId: selectedId, ...fields });
      const response = await fetch(`/roadmap/api/employment-contract/export?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) { const json = await response.json().catch(() => null); throw new Error(json?.error || "สร้าง PDF ไม่สำเร็จ"); }
      const nextUrl = URL.createObjectURL(await response.blob());
      setPdfUrl((oldUrl) => { if (oldUrl.startsWith("blob:")) URL.revokeObjectURL(oldUrl); return nextUrl; });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "สร้าง PDF ไม่สำเร็จ"); }
    finally { setGenerating(false); }
  }

  const filtered = employees.filter((employee) => `${employee.employee_code || ""} ${employee.first_name_th || ""} ${employee.last_name_th || ""}`.toLowerCase().includes(search.toLowerCase()));
  const updateField = (key: string, value: string) => setFields((current) => ({ ...current, [key]: value }));

  return (
    <main className="min-h-screen bg-[#f7f4f1] p-4 md:p-8">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div><div className="mb-2 flex items-center gap-3"><span className="rounded-2xl bg-amber-100 p-3 text-amber-700"><FileText size={25} /></span><div><p className="text-sm font-semibold text-amber-700">Employment Contract</p><h1 className="text-3xl font-black text-slate-900">ออกสัญญาจ้าง</h1></div></div><p className="text-sm text-slate-500">เลือกพนักงาน เติมหรือแก้ไขข้อมูล แล้วจึงสร้างสัญญาจ้างจากข้อมูล</p></div>
          <button type="button" onClick={() => void generate()} disabled={!selectedId || loadingFields || generating} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{generating ? <RefreshCw className="animate-spin" size={17} /> : <FileText size={17} />} {generating ? "กำลังสร้าง PDF..." : "สร้างสัญญาจ้างจากข้อมูล"}</button>
        </div>
        {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
        <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
          <div className="space-y-5">
            <section className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-1 text-lg font-black text-slate-900">เลือกพนักงาน</h2>
              <p className="mb-4 text-xs text-slate-500">รายชื่อที่มีผลประเมินสถานะ Completed หรือ SalaryUpdated</p>
              <label className="relative mb-4 block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ค้นหาชื่อหรือรหัส" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500" /></label>
              {loading ? <p className="py-8 text-center text-sm text-slate-500">กำลังโหลดรายชื่อ...</p> : filtered.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">ยังไม่มีรายชื่อพนักงานที่ผ่านการประเมิน</p> : <div className="max-h-[420px] space-y-2 overflow-y-auto">{filtered.map((employee) => { const position = meaningful(employee.evaluation?.new_designation) || meaningful(employee.position_name); const level = meaningful(employee.evaluation?.new_level) || meaningful(employee.level_code); return <button type="button" key={employee.id} onClick={() => void selectEmployee(employee.id)} className={`w-full rounded-xl border p-3 text-left transition ${selectedId === employee.id ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 hover:border-blue-300 hover:bg-slate-50"}`}><div className="font-bold text-slate-900">{employee.first_name_th} {employee.last_name_th}</div><div className="mt-1 text-xs text-slate-500">{employee.employee_code || "-"}</div>{(position || level) && <div className="mt-1 text-xs text-blue-700">{position || "-"} {level ? ` · ${level}` : ""}</div>}</button>; })}</div>}
            </section>
            {selectedId && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-1 text-lg font-black text-slate-900">แก้ไขข้อมูลก่อนสร้างสัญญา</h2>
              <p className="mb-4 text-xs text-slate-500">ระบบเติมข้อมูลให้อัตโนมัติแล้ว สามารถแก้ไขได้ตามต้องการ</p>
              {loadingFields ? <p className="py-6 text-center text-sm text-slate-500">กำลังโหลดข้อมูล...</p> : <div className="space-y-3">{editableFields.map(([key, label]) => <label key={key} className="block text-sm font-semibold text-slate-800">{label}{key === "companyAddress" || key === "employeeAddress" ? <textarea value={fields[key] || ""} onChange={(event) => updateField(key, event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-blue-500" /> : <input value={fields[key] || ""} onChange={(event) => updateField(key, event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-normal outline-none focus:border-blue-500" />}</label>)}</div>}
            </section>}
          </div>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 p-3 shadow-sm"><iframe title="ตัวอย่างสัญญาจ้าง" src={pdfUrl} className="h-[1600px] min-h-[calc(100vh-120px)] w-full rounded-xl bg-white" /></section>
        </div>
      </div>
    </main>
  );
}

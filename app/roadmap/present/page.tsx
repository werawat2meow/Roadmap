"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, FileSearch, Printer, Search, X } from "lucide-react";

type ChecklistItem = { status: string; applicability: string };
type PresentRecord = {
  id: string;
  employeeId?: string;
  employeeCode: string;
  employeeName: string;
  nickname?: string;
  employeePhotoUrl?: string | null;
  company?: string;
  branchCode?: string;
  branchName?: string;
  hireDate?: string | null;
  department: string;
  division?: string;
  unit?: string;
  position: string;
  level: string;
  evaluationStatus: string;
  evaluationType?: string | null;
  currentPosition?: string;
  currentLevel?: string;
  currentSalary?: number | null;
  newDesignation?: string;
  newLevel?: string;
  newSalary?: number | null;
  salaryIncrease?: number | string | null;
  approvedAt?: string | null;
  createdAt?: string | null;
  checklist: ChecklistItem[];
};
type Rule = {
  position_level_id: string;
  is_allowed: boolean;
  limit_amount: number | null;
  limit_unit: string | null;
  scope_text: string | null;
  condition_text: string | null;
};
type Authority = { id: string; authority_name: string; rules: Rule[] };
type CategoryLevelRule = { position_level_id: string; is_allowed: boolean; limit_amount?: number | null; limit_unit?: string | null; scope_text?: string | null; condition_text?: string | null };
type AuthorityCategory = { id: string; category_code: string; category_name: string; levelRules: CategoryLevelRule[]; authorities: Authority[] };
type Level = { id: string; level_code: string; level_name: string };
type BenefitRule = { position_level: string; is_active: boolean; quota_amount: number | null; quota_unit: string | null; quota_frequency: string | null; is_unlimited: boolean };
type Benefit = { id: string; benefit_name: string; rules: BenefitRule[] };
type BenefitCategory = { id: string; category_code: string; category_name: string; benefits: Benefit[] };
type PresentOverride = {
  id: string;
  employee_id: string;
  override_type: "authority" | "benefit";
  title: string;
  code?: string | null;
  description?: string | null;
  is_allowed: boolean;
  amount?: number | null;
  amount_unit?: string | null;
  quota_frequency?: string | null;
  is_unlimited: boolean;
  scope_text?: string | null;
  condition_text?: string | null;
  note?: string | null;
  apply_scope: "permanent" | "document";
};

const isPresentReady = (record: PresentRecord) => {
  const levelNumber = Number(record.level.match(/P(\d+)/i)?.[1] || 0);
  const applicable = record.checklist.filter((item) => item.applicability !== "not_applicable");
  return levelNumber >= 2 && record.evaluationStatus === "Completed" && applicable.length > 0 && applicable.every((item) => item.status === "passed");
};

const levelNumber = (record: PresentRecord) => Number(record.level.match(/P(\d+)/i)?.[1] || 0);
const isP2ToP6 = (record: PresentRecord) => levelNumber(record) >= 2 && levelNumber(record) <= 6;
const formatAmount = (value: number | string | null | undefined) => {
  if (value === null || value === undefined || value === "-") return "-";
  const amount = Number(value);
  return Number.isFinite(amount) ? amount.toLocaleString("th-TH") : String(value);
};
const formatServiceDuration = (hireDate: string | null | undefined) => {
  if (!hireDate) return "-";
  const start = new Date(hireDate);
  if (Number.isNaN(start.getTime())) return "-";
  const now = new Date();
  const months = Math.max(0, (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth() - (now.getDate() < start.getDate() ? 1 : 0));
  return `${Math.floor(months / 12)} ปี ${months % 12} เดือน`;
};

export default function PresentPage() {
  const [records, setRecords] = useState<PresentRecord[]>([]);
  const [categories, setCategories] = useState<AuthorityCategory[]>([]);
  const [benefitCategories, setBenefitCategories] = useState<BenefitCategory[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [selected, setSelected] = useState<PresentRecord | null>(null);
  const [selectedPresentType, setSelectedPresentType] = useState<"pre" | "final" | null>(null);
  const [selectedOverrides, setSelectedOverrides] = useState<PresentOverride[]>([]);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [overrideForm, setOverrideForm] = useState({ overrideType: "authority" as "authority" | "benefit", title: "", code: "", description: "", amount: "", amountUnit: "", scopeText: "", conditionText: "", note: "" });
  const [selectedGroup, setSelectedGroup] = useState<PresentRecord[] | null>(null);
  const [levelFilter, setLevelFilter] = useState<"all" | "p2-p6" | "p7-plus">("all");
  const [orgFilters, setOrgFilters] = useState({ branch: "", department: "", division: "", unit: "" });
  const [monthFilter, setMonthFilter] = useState("latest");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [checklistResponse, authorityResponse, benefitResponse] = await Promise.all([
          fetch("/roadmap/api/checklist", { cache: "no-store" }),
          fetch("/api/admin/authority-settings", { cache: "no-store" }),
          fetch("/api/admin/benefit-settings", { cache: "no-store" }),
        ]);
        const checklist = await checklistResponse.json();
        const authority = await authorityResponse.json();
        const benefits = await benefitResponse.json();
        if (!checklistResponse.ok || !checklist.success) throw new Error(checklist.error || "โหลดข้อมูล Present ไม่สำเร็จ");
        if (!authorityResponse.ok || !authority.success) throw new Error(authority.error || "โหลดข้อมูลอำนาจไม่สำเร็จ");
        if (!benefitResponse.ok || !benefits.success) throw new Error(benefits.error || "โหลดข้อมูลสิทธิประโยชน์ไม่สำเร็จ");
        setRecords(checklist.data || []);
        setCategories(authority.data || []);
        setBenefitCategories(benefits.data || []);
        setLevels(authority.levels || []);
      } catch (loadError: any) {
        setError(loadError?.message || "โหลดข้อมูลไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    };
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const loadOverrides = async (record: PresentRecord) => {
    if (!record.employeeId) {
      setSelectedOverrides([]);
      return;
    }
    const response = await fetch(`/roadmap/api/present-overrides?employee_id=${encodeURIComponent(record.employeeId)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.error || "โหลดสิทธิ์เฉพาะบุคคลไม่สำเร็จ");
    setSelectedOverrides(result.data || []);
  };

  const openIndividualPresent = async (record: PresentRecord, type: "pre" | "final") => {
    try {
      await loadOverrides(record);
      setSelected(record);
      setSelectedGroup(null);
      setSelectedPresentType(type);
    } catch (loadError: any) {
      setError(loadError?.message || "โหลดสิทธิ์เฉพาะบุคคลไม่สำเร็จ");
    }
  };

  const saveOverride = async () => {
    if (!selected?.employeeId || !overrideForm.title.trim()) return;
    try {
      const response = await fetch("/roadmap/api/present-overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: selected.employeeId, ...overrideForm }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "บันทึกสิทธิ์เฉพาะบุคคลไม่สำเร็จ");
      setSelectedOverrides((current) => [...current, result.data]);
      setOverrideForm({ overrideType: "authority", title: "", code: "", description: "", amount: "", amountUnit: "", scopeText: "", conditionText: "", note: "" });
      setOverrideModalOpen(false);
    } catch (saveError: any) {
      setError(saveError?.message || "บันทึกสิทธิ์เฉพาะบุคคลไม่สำเร็จ");
    }
  };

  const removeOverride = async (id: string) => {
    try {
      const response = await fetch("/roadmap/api/present-overrides", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "ลบสิทธิ์เฉพาะบุคคลไม่สำเร็จ");
      setSelectedOverrides((current) => current.filter((item) => item.id !== id));
    } catch (deleteError: any) {
      setError(deleteError?.message || "ลบสิทธิ์เฉพาะบุคคลไม่สำเร็จ");
    }
  };

  const latestRecords = useMemo(() => {
    const latestByEmployee = new Map<string, PresentRecord>();
    records.forEach((record) => {
      const key = record.employeeId || record.id;
      const recordDate = new Date(record.createdAt || record.approvedAt || 0).getTime();
      const current = latestByEmployee.get(key);
      const currentDate = current ? new Date(current.createdAt || current.approvedAt || 0).getTime() : -1;
      if (!current || recordDate >= currentDate) latestByEmployee.set(key, record);
    });
    return Array.from(latestByEmployee.values());
  }, [records]);
  const monthOptions = useMemo(() => {
    const uniqueMonths = new Map<string, string>();
    records.filter((record) => record.evaluationStatus === "Completed" && record.approvedAt).forEach((record) => {
      const date = new Date(record.approvedAt as string);
      if (!Number.isNaN(date.getTime())) {
        const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        uniqueMonths.set(value, date.toLocaleDateString("th-TH", { month: "long", year: "numeric" }));
      }
    });
    return Array.from(uniqueMonths.entries()).sort(([a], [b]) => b.localeCompare(a)).map(([value, label]) => ({ value, label }));
  }, [records]);
  const latestMonth = monthOptions[0]?.value || "";
  const selectedMonth = monthFilter === "latest" ? latestMonth : monthFilter === "all" ? "" : monthFilter;
  const readyRecords = useMemo(
    () => latestRecords
      .filter(isPresentReady)
      .filter((record) => !selectedMonth || (record.approvedAt && `${new Date(record.approvedAt).getFullYear()}-${String(new Date(record.approvedAt).getMonth() + 1).padStart(2, "0")}` === selectedMonth))
      .filter((record) => levelFilter === "p2-p6" ? isP2ToP6(record) : levelFilter === "p7-plus" ? levelNumber(record) >= 7 : true)
      .filter((record) => !orgFilters.branch || record.branchName === orgFilters.branch)
      .filter((record) => !orgFilters.department || record.department === orgFilters.department)
      .filter((record) => !orgFilters.division || record.division === orgFilters.division)
      .filter((record) => !orgFilters.unit || record.unit === orgFilters.unit)
      .filter((record) => `${record.employeeName} ${record.employeeCode} ${record.department}`.toLowerCase().includes(search.toLowerCase())),
    [latestRecords, search, levelFilter, orgFilters, selectedMonth],
  );
  const organizationOptions = useMemo(() => ({
    branch: Array.from(new Set(records.map((record) => record.branchName).filter((value): value is string => Boolean(value && value !== "-")))).sort(),
    department: Array.from(new Set(records.map((record) => record.department).filter((value) => Boolean(value && value !== "-")))).sort(),
    division: Array.from(new Set(records.map((record) => record.division).filter((value): value is string => Boolean(value && value !== "-")))).sort(),
    unit: Array.from(new Set(records.map((record) => record.unit).filter((value): value is string => Boolean(value && value !== "-")))).sort(),
  }), [records]);
  const selectedLevel = selected ? levels.find((level) => level.level_code.toUpperCase() === selected.level.toUpperCase()) : undefined;
  const groupRecords = readyRecords.filter(isP2ToP6);

  return (
    <div className="present-root min-h-screen p-6 text-slate-900 lg:p-10">
      <style jsx global>{`@media print { @page { margin: 0; } body { margin: 0; } body * { visibility: hidden; } .present-root { min-height: 0 !important; padding: 0 !important; } .present-print-area, .present-print-area * { visibility: visible; } .present-print-area { position: static !important; inset: auto !important; width: 100% !important; max-width: none !important; background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; } .present-toolbar, .present-list { display: none !important; } .present-page { min-height: 0 !important; height: auto !important; break-after: auto; page-break-after: auto; box-shadow: none !important; margin: 0 !important; } .present-page:not(:last-child) { break-after: page; page-break-after: always; } .present-final-page { padding: 16px !important; } .present-final-page > section { margin-bottom: 8px !important; } .present-final-signatures { margin-top: 24px !important; } }`}</style>
      <div className="present-toolbar mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-black">Present</h1>
          <p className="mt-1 text-slate-500">เอกสารอำนาจการบริหารสำหรับพนักงานที่ผ่านการประเมินและ Checklist แล้ว</p>
        </div>
        {(selected || selectedGroup) && (
          <div className="flex gap-2">
            <button type="button" onClick={() => { setSelected(null); setSelectedGroup(null); setSelectedPresentType(null); setSelectedOverrides([]); }} className="cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-amber-500 hover:to-orange-600"><X size={16} className="mr-2 inline" />กลับรายการ</button>
            {selected && <button type="button" onClick={() => setOverrideModalOpen(true)} className="cursor-pointer rounded-xl bg-gradient-to-r from-emerald-500 to-green-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-emerald-600 hover:to-green-800">เพิ่มสิทธิ์รายคน</button>}
            <button type="button" onClick={() => window.print()} className="cursor-pointer rounded-xl bg-gradient-to-r from-red-500 to-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-red-600 hover:to-rose-800"><Printer size={16} className="mr-2 inline" />พิมพ์ / PDF</button>
          </div>
        )}
      </div>

      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {!selected && !selectedGroup ? (
        <section className="present-list rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <PresentOrganizationFilters filters={orgFilters} options={organizationOptions} monthFilter={monthFilter} monthOptions={monthOptions} onMonthChange={setMonthFilter} onChange={(key, value) => setOrgFilters((current) => ({ ...current, [key]: value }))} />
          <div className="mb-5 flex flex-wrap gap-3"><div className="flex flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"><Search size={18} className="text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ค้นหาชื่อหรือรหัสพนักงาน" className="w-full bg-transparent text-sm outline-none" /></div><select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value as typeof levelFilter)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><option value="all">ทุก Level</option><option value="p2-p6">P2–P6 · Present แบบกลุ่ม</option><option value="p7-plus">P7 ขึ้นไป · Present รายบุคคล</option></select></div>
          {loading ? <p className="py-12 text-center text-slate-500">กำลังโหลดข้อมูล...</p> : readyRecords.length === 0 ? <div className="py-16 text-center text-slate-500"><FileSearch className="mx-auto mb-3 text-slate-300" size={36} /><p className="font-semibold">ยังไม่มีพนักงานที่พร้อม Present</p><p className="mt-1 text-sm">ต้องเป็น Level P2 ขึ้นไป และผ่าน Evaluation กับ Checklist ครบแล้ว</p></div> : <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">พบ {readyRecords.length} คน</p>{groupRecords.length > 0 && <button type="button" onClick={() => setSelectedGroup(groupRecords)} className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">ดู Present แบบกลุ่ม ({groupRecords.length} คน)</button>}</div><div className="overflow-x-auto"><table className="w-full min-w-[800px] text-sm"><thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="px-4 py-3">พนักงาน</th><th className="px-4 py-3">ตำแหน่ง</th><th className="px-4 py-3">แผนก</th><th className="px-4 py-3">Level</th><th className="px-4 py-3">สถานะ</th><th className="px-4 py-3 text-right">ดำเนินการ</th></tr></thead><tbody className="divide-y divide-slate-100">{readyRecords.map((record) => <tr key={record.id}><td className="px-4 py-4"><div className="font-semibold">{record.employeeName}</div><div className="text-xs text-slate-500">{record.employeeCode}</div></td><td className="px-4 py-4">{record.position}</td><td className="px-4 py-4">{record.department}</td><td className="px-4 py-4"><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{record.level}</span></td><td className="px-4 py-4"><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">พร้อม Present</span></td><td className="px-4 py-4 text-right">{isP2ToP6(record) ? <span className="text-xs font-semibold text-slate-400">รวมใน Present แบบกลุ่ม</span> : <div className="flex justify-end gap-2"><button type="button" onClick={() => void openIndividualPresent(record, "pre")} className="cursor-pointer rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-600">Pre-Present</button><button type="button" onClick={() => void openIndividualPresent(record, "final")} className="cursor-pointer rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">Final Present</button></div>}</td></tr>)}</tbody></table></div></>}
        </section>
      ) : selectedGroup ? <PresentGroupDocument records={selectedGroup} /> : selected ? selectedPresentType === "pre" ? <PrePresentDocument record={selected} categories={categories} benefitCategories={benefitCategories} level={selectedLevel} overrides={selectedOverrides} /> : <PresentDocument record={selected} categories={categories} level={selectedLevel} presentType="final" overrides={selectedOverrides} /> : null}
      {overrideModalOpen && selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOverrideModalOpen(false); }}><div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="present-override-title"><div className="flex items-start justify-between gap-4"><div><h2 id="present-override-title" className="text-lg font-bold">เพิ่มสิทธิ์เฉพาะบุคคล</h2><p className="mt-1 text-sm text-slate-500">{selected.employeeName} · {selected.level}</p></div><button type="button" onClick={() => setOverrideModalOpen(false)} className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100">×</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">ประเภท<select value={overrideForm.overrideType} onChange={(event) => setOverrideForm((current) => ({ ...current, overrideType: event.target.value as "authority" | "benefit" }))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal"><option value="authority">อำนาจอนุมัติ</option><option value="benefit">สวัสดิการ / สิทธิประโยชน์</option></select></label><label className="text-sm font-semibold">ชื่อรายการ<input value={overrideForm.title} onChange={(event) => setOverrideForm((current) => ({ ...current, title: event.target.value }))} placeholder="เช่น อนุมัติงบพิเศษ" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">รหัสรายการ<input value={overrideForm.code} onChange={(event) => setOverrideForm((current) => ({ ...current, code: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">จำนวนเงิน / โควตา<input type="number" value={overrideForm.amount} onChange={(event) => setOverrideForm((current) => ({ ...current, amount: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">หน่วย<input value={overrideForm.amountUnit} onChange={(event) => setOverrideForm((current) => ({ ...current, amountUnit: event.target.value }))} placeholder="บาท / รายการ" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold sm:col-span-2">ขอบเขต<textarea value={overrideForm.scopeText} onChange={(event) => setOverrideForm((current) => ({ ...current, scopeText: event.target.value }))} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold sm:col-span-2">เงื่อนไข<textarea value={overrideForm.conditionText} onChange={(event) => setOverrideForm((current) => ({ ...current, conditionText: event.target.value }))} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold sm:col-span-2">หมายเหตุ<textarea value={overrideForm.note} onChange={(event) => setOverrideForm((current) => ({ ...current, note: event.target.value }))} rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label></div><div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-5"><button type="button" onClick={() => setOverrideModalOpen(false)} className="cursor-pointer rounded-lg bg-gradient-to-r from-red-500 to-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-red-600 hover:to-rose-800">ยกเลิก</button><button type="button" onClick={() => void saveOverride()} disabled={!overrideForm.title.trim()} className="cursor-pointer rounded-lg bg-gradient-to-r from-emerald-500 to-green-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-emerald-600 hover:to-green-800 disabled:opacity-50">บันทึกสิทธิ์</button></div><div className="mt-6 border-t border-slate-100 pt-4"><h3 className="text-sm font-bold">รายการพิเศษที่บันทึกไว้</h3>{selectedOverrides.length === 0 ? <p className="mt-2 text-sm text-slate-400">ยังไม่มีรายการพิเศษ</p> : <div className="mt-2 space-y-2">{selectedOverrides.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-amber-100 bg-amber-50/50 px-3 py-2 text-sm"><span><b>{item.override_type === "authority" ? "อำนาจ" : "สวัสดิการ"}</b> · {item.title}</span><button type="button" onClick={() => void removeOverride(item.id)} className="text-xs font-semibold text-red-600 hover:text-red-800">ลบ</button></div>)}</div>}</div></div></div>}
    </div>
  );
}

type OrganizationFilterKey = "branch" | "department" | "division" | "unit";
type OrganizationFilters = Record<OrganizationFilterKey, string>;
type OrganizationOptions = Record<OrganizationFilterKey, string[]>;

function PresentOrganizationFilters({ filters, options, monthFilter, monthOptions, onMonthChange, onChange }: { filters: OrganizationFilters; options: OrganizationOptions; monthFilter: string; monthOptions: { value: string; label: string }[]; onMonthChange: (value: string) => void; onChange: (key: OrganizationFilterKey, value: string) => void }) {
  const labels: Record<OrganizationFilterKey, string> = { branch: "สังกัด", department: "แผนก", division: "ฝ่าย", unit: "หน่วย" };

  return (
    <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-xs font-semibold text-slate-600">เดือน
        <select value={monthFilter} onChange={(event) => onMonthChange(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900">
          <option value="latest">เดือนล่าสุด</option>
          <option value="all">ทุกเดือน</option>
          {monthOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {(["branch", "department", "division", "unit"] as OrganizationFilterKey[]).map((key) => (
        <label key={key} className="text-xs font-semibold text-slate-600">
          {labels[key]}
          <select value={filters[key]} onChange={(event) => onChange(key, event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900">
            <option value="">ทั้งหมด</option>
            {options[key].map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}

function PresentGroupDocument({ records }: { records: PresentRecord[] }) {
  const pages = Array.from({ length: Math.ceil(records.length / 6) }, (_, index) => records.slice(index * 6, index * 6 + 6));

  return (
    <div className="present-print-area mx-auto max-w-[850px]">
      {pages.map((pageRecords, pageIndex) => <article key={pageIndex} className="present-page min-h-[1120px] bg-white p-8 shadow-xl">
        <div className="mb-6 border-b-2 border-slate-300 pb-4 text-center">
          <div className="text-xl font-black text-slate-800">ROAD MAP IN {new Date().toLocaleString("en-US", { month: "long", year: "numeric" }).toUpperCase()}</div>
          <div className="mt-2 inline-block rounded-lg border border-slate-300 bg-slate-200 px-6 py-2 text-lg font-black text-slate-800">P2–P6</div>
        </div>
        <div className="grid grid-cols-3 gap-5">
          {pageRecords.map((record) => (
            <div key={record.id} className="text-center">
              <div className="rounded-lg border border-slate-300 bg-sky-100 px-2 py-1 text-sm font-black">{record.evaluationType || "Present"}</div>
              <div className="mx-auto mt-2 flex h-28 w-28 items-center justify-center rounded-full border border-slate-400 bg-slate-100 text-4xl font-black text-slate-400">{record.employeeName.slice(0, 1)}</div>
              <div className="mt-2 min-h-48 border border-slate-200 px-3 py-3 text-xs text-slate-700">
                <div className="font-semibold">{record.employeeName}</div>
                <div className="mt-3 font-semibold">ตำแหน่งปัจจุบัน</div>
                <div>{record.currentPosition || record.position}</div>
                <div className="text-slate-500">ระดับ {record.currentLevel || record.level}</div>
                <div className="mt-3 font-semibold">ตำแหน่งใหม่</div>
                <div>{record.newDesignation || "-"}</div>
                <div className="text-slate-500">ระดับ {record.newLevel || "-"}</div>
                <div className="mt-3 font-semibold">เงินเดือนปัจจุบัน</div>
                <div>{formatAmount(record.currentSalary)}</div>
                <div className="mt-2 font-semibold">เงินเดือนใหม่</div>
                <div>{formatAmount(record.newSalary)}</div>
                <div className="text-slate-500">{record.salaryIncrease !== "-" && record.salaryIncrease != null ? `+${formatAmount(record.salaryIncrease)}` : "-"}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 text-right text-xs text-slate-400">{pageIndex + 1} / {pages.length}</div>
      </article>)}
    </div>
  );
}

function PrePresentDocument({ record, categories, benefitCategories, level, overrides }: { record: PresentRecord; categories: AuthorityCategory[]; benefitCategories: BenefitCategory[]; level?: Level; overrides: PresentOverride[] }) {
  const levelCode = level?.level_code || record.level;
  const visibleAuthorities = categories.flatMap((category) => category.authorities
    .map((authority) => ({ category, authority, rule: authority.rules.find((rule) => rule.position_level_id === level?.id) }))
    .filter(({ rule }) => rule?.is_allowed));
  const visibleBenefits = benefitCategories.flatMap((category) => category.benefits
    .map((benefit) => ({ category, benefit, rule: benefit.rules.find((rule) => rule.position_level === levelCode && rule.is_active) }))
    .filter(({ rule }) => Boolean(rule)));
  const dateText = record.hireDate ? new Date(record.hireDate).toLocaleDateString("th-TH") : "-";

  return (
    <div className="present-print-area mx-auto max-w-[850px]">
      <article className="present-page min-h-[1120px] bg-[#faf9f5] p-8 shadow-xl">
        <div className="relative border-t-4 border-slate-800 pb-4 text-center">
          <div className="absolute left-0 top-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-lg font-black text-sky-400">{record.branchCode && record.branchCode !== "-" ? record.branchCode : "-"}</div>
          <div className="text-2xl font-black leading-tight text-slate-900">ROAD MAP<br />IN {new Date().toLocaleString("en-US", { month: "long", year: "numeric" }).toUpperCase()}</div>
          <div className="mt-2 text-[10px] text-slate-500">ข้อมูลพนักงาน • สวัสดิการ • อำนาจการอนุมัติ</div>
          <div className="absolute right-0 top-2 rounded-full bg-blue-500 px-5 py-2 text-[10px] font-bold text-white">{record.evaluationType || "PRESENT"}</div>
        </div>
        <section className="mt-2 rounded-xl border border-slate-300 bg-white p-4">
          <div className="mb-3 border-b border-slate-200 pb-2 text-sm font-black text-slate-900">ข้อมูลพนักงาน</div>
          <div className="grid grid-cols-[100px_1fr] gap-4">
            <div className="flex h-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-300 bg-slate-100 text-3xl font-black text-slate-300">{record.employeePhotoUrl ? <img src={record.employeePhotoUrl} alt={record.employeeName} className="h-full w-full object-cover" /> : record.employeeName.slice(0, 1)}</div>
            <div className="grid grid-cols-[120px_1fr] gap-y-1 text-xs"><b>ชื่อ - นามสกุล</b><span>{record.employeeName} {record.nickname ? `(${record.nickname})` : ""}</span><b>ตำแหน่ง</b><span>{record.position}</span><b>วันเริ่มงาน</b><span>{dateText}</span><b>อายุงาน</b><span>{formatServiceDuration(record.hireDate)}</span><b>แผนก</b><span>{record.department}</span><b>ระดับ</b><span>{record.level}</span></div>
          </div>
        </section>
        <div className="mt-5 grid grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-300 bg-white p-3"><div className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-black text-white">สวัสดิการ <span className="float-right text-[9px]">BENEFITS</span></div><div className="mt-3 space-y-2 text-[10px]">{visibleBenefits.length === 0 ? <p className="text-slate-400">ยังไม่มีสิทธิประโยชน์สำหรับ Level นี้</p> : visibleBenefits.map(({ category, benefit, rule }) => <div key={benefit.id} className="flex items-start gap-2 border-b border-slate-100 pb-1"><span className="mt-0.5 text-amber-500">☑</span><span><b>{category.category_name}</b> · {benefit.benefit_name}{rule?.quota_amount != null ? ` : ${Number(rule.quota_amount).toLocaleString()} ${rule.quota_unit || ""}` : rule?.is_unlimited ? " : ไม่จำกัด" : ""}</span></div>)}</div><div className="mt-5 min-h-24 rounded-2xl border border-amber-200 bg-amber-50/40 p-3 text-[10px] text-slate-500"><b className="text-amber-700">หมายเหตุ</b><div className="mt-3 border-b border-dotted border-slate-300" /><div className="mt-3 border-b border-dotted border-slate-300" /><div className="mt-3 border-b border-dotted border-slate-300" /></div></section>
          <section className="rounded-2xl border border-slate-300 bg-white p-3"><div className="rounded-xl bg-teal-600 px-3 py-2 text-sm font-black text-white">อำนาจการอนุมัติ <span className="float-right text-[9px]">APPROVAL</span></div><div className="mt-3 space-y-2 text-[10px]">{visibleAuthorities.length === 0 ? <p className="text-slate-400">ยังไม่มีอำนาจสำหรับ Level นี้</p> : visibleAuthorities.map(({ category, authority, rule }) => <div key={authority.id} className="flex items-start gap-2 border-b border-slate-100 pb-1"><span className="mt-0.5 text-teal-600">☑</span><span><b>{category.category_name}</b> · {authority.authority_name}{rule?.limit_amount != null ? ` : ${Number(rule.limit_amount).toLocaleString()} ${rule.limit_unit || ""}` : ""}</span></div>)}</div><div className="mt-5 min-h-24 rounded-2xl border border-teal-200 bg-teal-50 p-3 text-[10px] text-slate-500"><b className="text-teal-700">เงื่อนไข / หมายเหตุ</b><div className="mt-3 border-b border-dotted border-slate-300" /><div className="mt-3 border-b border-dotted border-slate-300" /><div className="mt-3 border-b border-dotted border-slate-300" /></div></section>
        </div>
        {overrides.length > 0 && <section className="mt-5 rounded-2xl border border-amber-300 bg-amber-50/50 p-3"><div className="font-black text-amber-800">สิทธิ์พิเศษเฉพาะบุคคล</div><div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">{overrides.map((item) => <div key={item.id} className="rounded-lg border border-amber-200 bg-white px-2 py-1"><b>{item.override_type === "authority" ? "อำนาจ" : "สวัสดิการ"}</b> · {item.title}{item.amount != null ? ` · ${Number(item.amount).toLocaleString()} ${item.amount_unit || ""}` : item.is_unlimited ? " · ไม่จำกัด" : ""}</div>)}</div></section>}
        <div className="mt-8 border-t border-slate-200 pt-2 text-[9px] text-slate-400">ระดับ {record.level} · Pre-Present · ใช้สำหรับนำเสนอเพื่อพิจารณาอนุมัติ</div>
      </article>
    </div>
  );
}

function PresentDocument({ record, categories, level, presentType, overrides }: { record: PresentRecord; categories: AuthorityCategory[]; level?: Level; presentType: "pre" | "final"; overrides: PresentOverride[] }) {
  const visibleCategories = categories.filter((category) => {
    if (!level) return false;
    const categoryRule = category.levelRules?.find((item) => item.position_level_id === level.id);
    if (categoryRule && !categoryRule.is_allowed) return false;
    const hasAllowedAuthority = category.authorities.some((authority) => {
      const authorityRule = authority.rules.find((rule) => rule.position_level_id === level.id);
      return (authorityRule || categoryRule)?.is_allowed === true;
    });
    return presentType === "final" ? hasAllowedAuthority : categoryRule ? categoryRule.is_allowed : hasAllowedAuthority;
  });

  const renderCategory = (category: AuthorityCategory) => (
    <section key={category.id} className="mb-4 break-inside-avoid page-break-inside-avoid">
      <div className="bg-slate-900 px-3 py-2 text-sm font-bold text-white">{category.category_name}</div>
      <div className="grid grid-cols-[1fr_72px_1fr] bg-slate-100 px-3 py-1 text-[10px] font-bold text-slate-700"><span>ข้อ / รายการอำนาจ</span><span className="text-center">ได้รับสิทธิ์</span><span>ขอบเขต / เงื่อนไข</span></div>
      {category.authorities.map((authority, index) => {
        const explicitRule = level ? authority.rules.find((item) => item.position_level_id === level.id) : undefined;
        const categoryRule = level ? category.levelRules?.find((item) => item.position_level_id === level.id) : undefined;
        const rule = explicitRule || categoryRule;
        const detail = [rule?.scope_text, rule?.condition_text, rule?.limit_amount != null ? `${rule.limit_amount.toLocaleString()} ${rule.limit_unit || ""}` : ""].filter(Boolean).join(" · ");
        if (presentType === "final" && !rule?.is_allowed) return null;
        const itemName = presentType === "final" ? authority.authority_name : `${category.category_code}.${index + 1} ${authority.authority_name}`;
        return <div key={authority.id} className="grid grid-cols-[1fr_72px_1fr] break-inside-avoid border-b border-slate-200 px-3 py-2 text-[10px]"><span>{itemName}</span><span className="text-center">{rule?.is_allowed ? <Check className="mx-auto text-emerald-600" size={14} /> : <span className="text-slate-400">□</span>}</span><span>{detail || "-"}</span></div>;
      })}
    </section>
  );

  return (
    <div className="present-print-area mx-auto max-w-[850px]" data-present-type={presentType}>
      <article className="present-page present-final-page bg-white p-8 shadow-xl">
        <div className="border-t-4 border-amber-500 pb-3 text-center text-xs font-bold text-slate-900">INTERNAL DELEGATION OF AUTHORITY</div>
        <div className="mb-4 border-b border-slate-300 pb-3 text-lg font-black text-slate-800">{record.branchCode || "-"}<span className="float-right text-xs font-normal">วันที่ออกประกาศ: ____/____/____</span></div>
        <div className="mb-4 grid grid-cols-[100px_1fr] gap-4 rounded-xl border border-slate-300 p-3 break-inside-avoid">
          <div className="flex h-24 w-[100px] items-center justify-center overflow-hidden bg-slate-100 text-3xl font-black text-slate-300">{record.employeePhotoUrl ? <img src={record.employeePhotoUrl} alt={record.employeeName} className="h-full w-full object-cover" /> : record.employeeName.slice(0, 1)}</div>
          <div className="grid grid-cols-2 gap-y-2 text-xs"><b>ชื่อ-นามสกุล</b><span>{record.employeeName}</span><b>ตำแหน่ง</b><span>{record.position}</span><b>แผนก</b><span>{record.department}</span><b>ระดับ</b><span className="font-bold">{record.level}</span></div>
        </div>
        {visibleCategories.map(renderCategory)}
        {overrides.length > 0 && <section className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs break-inside-avoid"><b>สิทธิ์พิเศษเฉพาะบุคคล</b><div className="mt-2 space-y-1">{overrides.map((item) => <div key={item.id}>• {item.override_type === "authority" ? "อำนาจ" : "สวัสดิการ"} · {item.title}</div>)}</div></section>}
        <div className="present-final-signatures mt-12 grid grid-cols-2 gap-8 text-center text-xs break-inside-avoid"><div className="border-t border-slate-400 pt-3">ผู้รับมอบอำนาจรับทราบ<br /><br />ลงชื่อ ____________________</div><div className="border-t border-slate-400 pt-3">ผู้มีอำนาจอนุมัติ<br /><br />ลงชื่อ ____________________</div></div>
      </article>
    </div>
  );
}

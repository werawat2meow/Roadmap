"use client";

import { useEffect, useMemo, useState } from "react";

import { benefitFields, type IncomeCertificateEmployeeData } from "./types";

const formatAmount = (value?: number) => value?.toLocaleString("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
}) ?? "";

type EmployeeOption = { id: string; employee_code: string; first_name_th: string; last_name_th: string };
type VariableRow = { month: string; type: string; amount: string };

const benefitLabels = ["ค่าโทรศัพท์มือถือ", "กองทุนสำรองเลี้ยงชีพ", "ทุนการศึกษาพนักงานหรือบุตร", "รถรับ-ส่ง เดินทางส่วนตัว", "ค่าเดินทางและเบี้ยเลี้ยงปฏิบัติงาน", "วงเงินร้านอาหารบริษัทในเครือ (OC)", "สิทธิพิเศษผู้บริหารในเครือ", "อื่นๆ"];
const monthValue = (offset: number) => { const date = new Date(); date.setMonth(date.getMonth() - offset); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; };

type IncomeCertificateDraft = {
  employeeId: string;
  issueDate: string;
  otherIncome: string;
  variableIncome: VariableRow[];
  additionalBenefits: { label: string; value: string }[];
  hrSignerName: string;
  hrSignerDate: string;
  manualCompensation?: Record<string, number>;
};

export default function IncomeCertificateForm({ fixedEmployeeId, apiBase = "/roadmap/api/employment-attachments/income-certificate", onSelect, initial }: { fixedEmployeeId?: string; apiBase?: string; onSelect?: (draft: IncomeCertificateDraft) => void; initial?: Partial<IncomeCertificateDraft> }) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedId, setEmployeeId] = useState("");
  const employeeId = fixedEmployeeId || selectedId;
  const [employee, setEmployee] = useState<IncomeCertificateEmployeeData | null>(null);
  const [compensationMissing, setCompensationMissing] = useState(false);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [otherIncome, setOtherIncome] = useState("");
  const [rows, setRows] = useState<VariableRow[]>(Array.from({ length: 6 }, (_, index) => ({ month: monthValue(index), type: "", amount: "" })));
  const [benefits, setBenefits] = useState(benefitLabels.map((label) => ({ label, value: "" })));
  const [hrSignerName, setHrSignerName] = useState("");
  const [hrSignerDate, setHrSignerDate] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (fixedEmployeeId) return; fetch("/roadmap/api/employment-attachments/employees", { cache: "no-store" }).then((response) => response.json()).then((json) => setEmployees(json.data || [])).catch(() => setMessage("โหลดรายชื่อพนักงานไม่สำเร็จ")); }, [fixedEmployeeId]);
  useEffect(() => { if (!employeeId) return; const controller = new AbortController(); fetch(`${apiBase}?employeeId=${encodeURIComponent(employeeId)}`, { cache: "no-store", signal: controller.signal }).then(async (response) => { const json = await response.json(); if (!response.ok) throw new Error(json.error || "โหลดข้อมูลไม่สำเร็จ"); if (!controller.signal.aborted) { const loaded = json.employee; const manual = initial?.manualCompensation; setEmployee(manual ? { ...loaded, ...manual } : loaded); const missing = Boolean(json.warning) || Boolean(manual); setCompensationMissing(missing); if (json.warning) window.alert(json.warning); } }).catch((error) => { if (controller.signal.aborted) return; setEmployee(null); setMessage(error.message); }); return () => controller.abort(); }, [employeeId, apiBase]);
  useEffect(() => { if (!initial) return; setIssueDate(initial.issueDate || new Date().toISOString().slice(0, 10)); setOtherIncome(initial.otherIncome || ""); if (initial.variableIncome) setRows(initial.variableIncome); if (initial.additionalBenefits) setBenefits(initial.additionalBenefits); setHrSignerName(initial.hrSignerName || ""); setHrSignerDate(initial.hrSignerDate || ""); }, [initial]);

  const total = useMemo(() => rows.reduce((sum, row) => sum + Number(row.amount || 0), 0), [rows]);
  const updateRow = (index: number, key: keyof VariableRow, value: string) => setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row));
  const updateCompensation = (field: keyof IncomeCertificateEmployeeData, value: string) => setEmployee((current) => current ? { ...current, [field]: Number(value) || 0 } : current);
  const compensationValue = (field: keyof IncomeCertificateEmployeeData) => String(employee?.[field] ?? "");
  const download = async (event: React.FormEvent) => { event.preventDefault(); setMessage(""); if (!employeeId || !employee) return setMessage("กรุณาเลือกพนักงานและตรวจสอบข้อมูลค่าตอบแทน"); if (rows.some((row) => !row.month || !row.type)) return setMessage("กรุณาเลือกเดือนและกรอกประเภทให้ครบ 6 เดือน"); const draft: IncomeCertificateDraft = { employeeId, issueDate, otherIncome, variableIncome: rows, additionalBenefits: benefits, hrSignerName, hrSignerDate, manualCompensation: compensationMissing ? { salary: employee.salary, positionAllowance: employee.positionAllowance, livingAllowance: employee.livingAllowance, specialAllowance: employee.specialAllowance, phoneAllowance: employee.phoneAllowance, ocAllowance: employee.ocAllowance, fuelAllowance: employee.fuelAllowance } : undefined }; if (onSelect) { onSelect(draft); return; } setBusy(true); try { const response = await fetch(apiBase, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) }); if (!response.ok) { const json = await response.json().catch(() => null); if (json?.code === "COMPENSATION_MISSING") window.alert(json.error); throw new Error(json?.error || "สร้าง PDF ไม่สำเร็จ"); } const blob = await response.blob(); const url = URL.createObjectURL(blob); const opened = window.open(url, "_blank", "noopener,noreferrer"); if (!opened) setMessage("เบราว์เซอร์บล็อกการเปิด PDF กรุณาอนุญาต Pop-up แล้วลองใหม่"); window.setTimeout(() => URL.revokeObjectURL(url), 60000); } catch (error) { setMessage(error instanceof Error ? error.message : "สร้าง PDF ไม่สำเร็จ"); } finally { setBusy(false); } };

  return <form onSubmit={download} className="space-y-5">
    <div className="grid gap-3 md:grid-cols-2">{!fixedEmployeeId && (<label className="text-sm font-semibold">พนักงาน<select value={employeeId} onChange={(event) => { setEmployee(null); setMessage(""); setEmployeeId(event.target.value); }} className="mt-1 w-full rounded-lg border p-2"><option value="">เลือกพนักงาน</option>{employees.map((item) => <option key={item.id} value={item.id}>{item.employee_code} - {item.first_name_th} {item.last_name_th}</option>)}</select></label>)}<label className="text-sm font-semibold">วันที่ออกเอกสาร (ค.ศ.)<input type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label></div>
    {employee && <div className="rounded-lg bg-slate-50 p-3 text-sm">{employee.employeeNameTh} · เงินเดือน {employee.salary.toLocaleString("en-US")} · Position Allowance {employee.positionAllowance.toLocaleString("en-US")}</div>}
    {compensationMissing && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-800">ไม่พบข้อมูลค่าตอบแทน ระบบใช้ค่าเริ่มต้นเป็น 0 กรุณากรอกข้อมูลด้านล่าง ใช้สำหรับ Export PDF เท่านั้น</div>}
    <section className="grid gap-3 md:grid-cols-2">
      {([['salary', 'ฐานเงินเดือน'], ['positionAllowance', 'ค่าตำแหน่ง'], ['livingAllowance', 'ค่าครองชีพ'], ['fuelAllowance', 'ค่าน้ำมัน']] as const).map(([field, label]) => (
        <label key={field} className="text-sm font-semibold">{label}
          <input type="number" step="0.01" readOnly={!compensationMissing} value={compensationMissing ? compensationValue(field) : formatAmount(employee?.[field])}
            onChange={(event) => updateCompensation(field, event.target.value)} className="mt-1 w-full rounded-lg border bg-slate-50 p-2 read-only:cursor-not-allowed" />
        </label>
      ))}
    </section>
    <div className="grid gap-3 md:grid-cols-2">
      <label className="text-sm font-semibold">Fixed Allowance
        <input type="number" step="0.01" readOnly={!compensationMissing} value={compensationMissing ? compensationValue("specialAllowance") : formatAmount(employee?.specialAllowance)}
          onChange={(event) => updateCompensation("specialAllowance", event.target.value)} className="mt-1 w-full rounded-lg border bg-slate-50 p-2 read-only:cursor-not-allowed" />
      </label>
      <label className="text-sm font-semibold">รายได้ประจำอื่น ๆ (ถ้ามี)
        <input type="number" step="0.01" value={otherIncome} onChange={(event) => setOtherIncome(event.target.value)} className="mt-1 w-full rounded-lg border p-2" />
      </label>
    </div>
    <section><h3 className="mb-2 font-bold">Variable (Last 6 Months)</h3><div className="space-y-2">{rows.map((row, index) => <div key={index} className="grid gap-2 md:grid-cols-[150px_1fr_160px]"><input type="month" value={row.month} onChange={(event) => updateRow(index, "month", event.target.value)} className="rounded-lg border p-2" /><input placeholder="ประเภทค่าตอบแทน" value={row.type} onChange={(event) => updateRow(index, "type", event.target.value)} className="rounded-lg border p-2" /><input type="number" step="0.01" placeholder="ยอดจ่าย" value={row.amount} onChange={(event) => updateRow(index, "amount", event.target.value)} className="rounded-lg border p-2 text-right" /></div>)}</div><p className="mt-2 text-right text-sm font-semibold">รวม 6 เดือน: {total.toLocaleString("en-US", { minimumFractionDigits: 2 })} · เฉลี่ย: {(total / 6).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p></section>
    <section>
      <h3 className="mb-2 font-bold">สวัสดิการเพิ่มเติม</h3>
      <div className="grid gap-2 md:grid-cols-2">
        {benefits.map((benefit, index) => {
          const field = benefitFields[index];
          return (
          <label key={benefit.label} className="text-sm">
            {benefit.label}
            {field && !compensationMissing ? (
              <input readOnly value={formatAmount(employee?.[field])} className="mt-1 w-full rounded-lg border bg-slate-50 p-2" />
            ) : field ? (
              <input type="number" step="0.01" value={compensationValue(field)} onChange={(event) => updateCompensation(field, event.target.value)} className="mt-1 w-full rounded-lg border p-2" />
            ) : (
              <input value={benefit.value} onChange={(event) => setBenefits((current) =>
                current.map((item, i) => i === index ? { ...item, value: event.target.value } : item)
              )} className="mt-1 w-full rounded-lg border p-2" />
            )}
          </label>
          );
        })}
      </div>
    </section>
    <div className="grid gap-3 md:grid-cols-2"><label className="text-sm font-semibold">ผู้ลงนาม HR<input value={hrSignerName} onChange={(event) => setHrSignerName(event.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label><label className="text-sm font-semibold">วันที่ลงนาม<input type="date" value={hrSignerDate} onChange={(event) => setHrSignerDate(event.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label></div>
    {message && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{message}</p>}<button disabled={busy || !employee} className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-50">{busy ? "กำลังสร้าง PDF..." : onSelect ? "ใช้ข้อมูลนี้แนบสัญญา" : "สร้าง Income Certificate"}</button>
  </form>;
}


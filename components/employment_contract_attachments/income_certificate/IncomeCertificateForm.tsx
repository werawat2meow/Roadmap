"use client";

import { useEffect, useMemo, useState } from "react";
import PdfPreviewActions from "../PdfPreviewActions";

import { benefitFields, type IncomeCertificateEmployeeData, type IncomeCertificateFormData } from "./types";

const formatAmount = (value?: number) => value?.toLocaleString("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
}) ?? "";

type EmployeeOption = { id: string; employee_code: string; first_name_th: string; last_name_th: string };
type VariableRow = { month: string; type: string; amount: string };
type PayField = keyof NonNullable<IncomeCertificateFormData["manualCompensation"]>;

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

export default function IncomeCertificateForm({ fixedEmployeeId, onPreview, apiBase = "/roadmap/api/employment-attachments/income-certificate", onSelect, initial }: { fixedEmployeeId?: string; onPreview?: (pdf: Blob) => void; apiBase?: string; onSelect?: (draft: IncomeCertificateDraft) => void; initial?: Partial<IncomeCertificateDraft> }) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedId, setEmployeeId] = useState("");
  const employeeId = fixedEmployeeId || selectedId;
  const [employee, setEmployee] = useState<IncomeCertificateEmployeeData | null>(null);
  const [compensationMissing, setCompensationMissing] = useState(false);
  const [edits, setEdits] = useState<Partial<Record<PayField, string>>>({});
  const [issueDate, setIssueDate] = useState(() => initial?.issueDate || new Date().toISOString().slice(0, 10));
  const [otherIncome, setOtherIncome] = useState(initial?.otherIncome ?? "");
  const [rows, setRows] = useState<VariableRow[]>(() =>
    initial?.variableIncome ?? Array.from({ length: 6 }, (_, index) => ({ month: monthValue(index), type: "", amount: "" }))
  );
  const [benefits, setBenefits] = useState(() =>
    initial?.additionalBenefits ?? benefitLabels.map((label) => ({ label, value: "" }))
  );
  const [hrSignerName, setHrSignerName] = useState(initial?.hrSignerName ?? "");
  const [hrSignerDate, setHrSignerDate] = useState(initial?.hrSignerDate ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (fixedEmployeeId) return; fetch("/roadmap/api/employment-attachments/employees", { cache: "no-store" }).then((response) => response.json()).then((json) => setEmployees(json.data || [])).catch(() => setMessage("โหลดรายชื่อพนักงานไม่สำเร็จ")); }, [fixedEmployeeId]);
  const manual = initial?.manualCompensation;
  useEffect(() => {
    if (!employeeId) return;
    const controller = new AbortController();
    fetch(`${apiBase}?employeeId=${encodeURIComponent(employeeId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || "โหลดข้อมูลไม่สำเร็จ");
        if (controller.signal.aborted) return;
        setEmployee(manual ? { ...json.employee, ...manual } : json.employee);
        setEdits({});
        setCompensationMissing(Boolean(json.warning) || Boolean(manual));
        if (json.warning) window.alert(json.warning);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setEmployee(null);
        setMessage(error.message);
      });
    return () => controller.abort();
  }, [employeeId, apiBase, manual]);

  const total = useMemo(() => rows.reduce((sum, row) => sum + Number(row.amount || 0), 0), [rows]);
  const updateRow = (index: number, key: keyof VariableRow, value: string) => setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row));
  const updateCompensation = (field: PayField, value: string) => {
    setEdits((current) => ({ ...current, [field]: value }));
    setEmployee((current) => current ? { ...current, [field]: Number(value) || 0 } : current);
  };
  const compensationInput = (field: PayField) =>
    compensationMissing || onPreview
      ? { type: "number", min: "0", step: "0.01", value: edits[field] ?? employee?.[field] ?? "" }
      : { type: "text", readOnly: true, value: formatAmount(employee?.[field]) };
  const download = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage("");
    if (!employeeId || !employee) return setMessage("กรุณาเลือกพนักงานและตรวจสอบข้อมูลค่าตอบแทน");
    if (rows.some((row) => !row.month || !row.type)) return setMessage("กรุณาเลือกเดือนและกรอกประเภทให้ครบ 6 เดือน");
    const manualCompensation = compensationMissing
      ? {
          salary: employee.salary, positionAllowance: employee.positionAllowance,
          livingAllowance: employee.livingAllowance, specialAllowance: employee.specialAllowance,
          phoneAllowance: employee.phoneAllowance, ocAllowance: employee.ocAllowance,
          fuelAllowance: employee.fuelAllowance,
        }
      : Object.keys(edits).length
        ? Object.fromEntries(Object.entries(edits).map(([field, value]) => [field, Number(value)]))
        : undefined;
    const draft: IncomeCertificateDraft = {
      employeeId, issueDate, otherIncome, variableIncome: rows, additionalBenefits: benefits,
      hrSignerName, hrSignerDate, manualCompensation,
    };
    if (onSelect) return onSelect(draft);
    setBusy(true);
    try {
      const response = await fetch(apiBase, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft),
      });
      if (!response.ok) {
        const json = await response.json().catch(() => null);
        if (json?.code === "COMPENSATION_MISSING") window.alert(json.error);
        throw new Error(json?.error || "สร้าง PDF ไม่สำเร็จ");
      }
      const blob = await response.blob();
      if (onPreview) return onPreview(blob);
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (!opened) setMessage("เบราว์เซอร์บล็อกการเปิด PDF กรุณาอนุญาต Pop-up แล้วลองใหม่");
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "สร้าง PDF ไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  return <form onSubmit={download} className="space-y-5">
    <div className="grid gap-3 md:grid-cols-2">{!fixedEmployeeId && (<label className="text-sm font-semibold">พนักงาน<select value={employeeId} onChange={(event) => { setEmployee(null); setMessage(""); setEmployeeId(event.target.value); }} className="mt-1 w-full rounded-lg border p-2"><option value="">เลือกพนักงาน</option>{employees.map((item) => <option key={item.id} value={item.id}>{item.employee_code} - {item.first_name_th} {item.last_name_th}</option>)}</select></label>)}<label className="text-sm font-semibold">วันที่ออกเอกสาร (ค.ศ.)<input type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} className="mt-1 w-full rounded-lg border p-2" /></label></div>
    {employee && <div className="rounded-lg bg-slate-50 p-3 text-sm">{employee.employeeNameTh} · เงินเดือน {formatAmount(employee.salary)} · Position Allowance {formatAmount(employee.positionAllowance)}</div>}
    {onPreview && employee && !compensationMissing && <p className="text-sm text-slate-600">แก้ไขค่าตอบแทนได้เฉพาะ PDF ฉบับนี้ ช่องที่เว้นว่างจะคิดเป็น 0 บาท</p>}
    {compensationMissing && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-800">ไม่พบข้อมูลค่าตอบแทน ระบบใช้ค่าเริ่มต้นเป็น 0 กรุณากรอกข้อมูลด้านล่าง ใช้สำหรับ Export PDF เท่านั้น</div>}
    <section className="grid gap-3 md:grid-cols-2">
      {([['salary', 'ฐานเงินเดือน'], ['positionAllowance', 'ค่าตำแหน่ง'], ['livingAllowance', 'ค่าครองชีพ'], ['fuelAllowance', 'ค่าน้ำมัน']] as const).map(([field, label]) => (
        <label key={field} className="text-sm font-semibold">{label}
          <input {...compensationInput(field)}
            onChange={(event) => updateCompensation(field, event.target.value)} className="mt-1 w-full rounded-lg border bg-slate-50 p-2 read-only:cursor-not-allowed" />
        </label>
      ))}
    </section>
    <div className="grid gap-3 md:grid-cols-2">
      <label className="text-sm font-semibold">Fixed Allowance
        <input {...compensationInput("specialAllowance")}
          onChange={(event) => updateCompensation("specialAllowance", event.target.value)} className="mt-1 w-full rounded-lg border bg-slate-50 p-2 read-only:cursor-not-allowed" />
      </label>
      <label className="text-sm font-semibold">รายได้ประจำอื่น ๆ (ถ้ามี)
        <input type="number" step="0.01" value={otherIncome} onChange={(event) => setOtherIncome(event.target.value)} className="mt-1 w-full rounded-lg border p-2" />
      </label>
    </div>
    <section>
      <h3 className="mb-2 font-bold">{onPreview ? "รายได้ผันแปรย้อนหลัง 6 เดือน" : "Variable (Last 6 Months)"}</h3>
      <div className="space-y-2">
        {rows.map((row, index) => (
          <div key={index} className={onPreview ? "@container" : ""}>
            <div className={onPreview
              ? "grid grid-cols-2 gap-2 border-b border-slate-200 pb-3 @min-[470px]:grid-cols-[1.4fr_1.4fr_1fr] @min-[470px]:border-0 @min-[470px]:pb-0"
              : "grid gap-2 md:grid-cols-[150px_1fr_160px]"}>
              <input type="month" required={Boolean(onPreview)} aria-label={`เดือนที่ ${index + 1}`}
                value={row.month} onChange={(event) => updateRow(index, "month", event.target.value)}
                className={onPreview ? "col-span-2 w-full rounded-lg border p-2 @min-[470px]:col-span-1" : "rounded-lg border p-2"} />
              <input placeholder="ประเภทค่าตอบแทน" required={Boolean(onPreview)} aria-label={`ประเภทค่าตอบแทน เดือนที่ ${index + 1}`}
                value={row.type} onChange={(event) => updateRow(index, "type", event.target.value)}
                className="rounded-lg border p-2" />
              <input type="number" step="0.01" placeholder="ยอดจ่าย" aria-label={`ยอดจ่าย เดือนที่ ${index + 1}`}
                value={row.amount} onChange={(event) => updateRow(index, "amount", event.target.value)}
                className="rounded-lg border p-2 text-right" />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-right text-sm font-semibold">รวม 6 เดือน: {total.toLocaleString("en-US", { minimumFractionDigits: 2 })} · เฉลี่ย: {(total / 6).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p></section>
    <section>
      <h3 className="mb-2 font-bold">สวัสดิการเพิ่มเติม</h3>
      <div className="grid gap-2 md:grid-cols-2">
        {benefits.map((benefit, index) => {
          const field = benefitFields[index];
          return (
          <label key={benefit.label} className="text-sm">
            {benefit.label}
            {field ? (
              <input {...compensationInput(field)} onChange={(event) => updateCompensation(field, event.target.value)} className="mt-1 w-full rounded-lg border p-2 read-only:bg-slate-50" />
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
    {onPreview ? (
      <PdfPreviewActions busy={busy} disabled={!employee} message={message}
        hint={!employee ? "กำลังโหลดข้อมูลพนักงาน…" : undefined} />
    ) : <>
      {message && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{message}</p>}
      <button disabled={busy || !employee} className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-50">{busy ? "กำลังสร้าง PDF..." : onSelect ? "ใช้ข้อมูลนี้แนบสัญญา" : "สร้าง Income Certificate"}</button>
    </>}
  </form>;
}


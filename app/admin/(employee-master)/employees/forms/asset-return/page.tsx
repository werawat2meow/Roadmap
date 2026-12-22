"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { assetSections, signatureSlots, type AssetField, type AssetValues } from "@/app/api/admin/employee-forms/asset-return/assetRows";

const fieldLabels: Record<AssetField, string> = {
  quantity: "จำนวน", size: "Size", hats: "จำนวนหมวก", color: "สี", detail: "รายละเอียด",
  received: "ลงชื่อรับ", returned: "ลงชื่อคืน", recipient: "ชื่อผู้รับคืน",
};

export default function AssetReturnFormPage() { return <AssetReturnForm />; }

export function AssetReturnForm({ fixedEmployeeId, onSelect, initial }: { fixedEmployeeId?: string; onSelect?: (form: any) => void; initial?: any }) {
  const [employee, setEmployee] = useState<any>(null);
  const employeeIdRef = useRef("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [endDate, setEndDate] = useState("");
  const [assets, setAssets] = useState<AssetValues[][]>(() =>
    assetSections.map(({ rows }) => rows.map(() => ({})))
  );
  const [expenseItemCount, setExpenseItemCount] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [inspectorName, setInspectorName] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [generating, setGenerating] = useState(false);
  const modalSnapshotRef = useRef<any>(null);

  useEffect(() => {
    const id = fixedEmployeeId || new URLSearchParams(window.location.search).get("employeeId") || "";
    employeeIdRef.current = id;
    fetch(`/api/admin/employee-forms/asset-return?employeeId=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || "โหลดข้อมูลไม่สำเร็จ");
        setEmployee(result.data);
        setEndDate((result.data.resignation_date || result.data.termination_date || "").slice(0, 10));
        if (initial) restoreFormState(initial);
        if (onSelect) setModalOpen(true);
      })
      .catch((reason) => setError(reason.message || "โหลดข้อมูลไม่สำเร็จ"))
      .finally(() => setLoading(false));
  }, [fixedEmployeeId]);

  useEffect(() => () => {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  }, [pdfUrl]);

  const employeeSubtitle = useMemo(() => employee ? [employee.employee_code, employee.position_name, employee.department_name].filter(Boolean).join(" · ") : "", [employee]);

  function currentFormState() {
    return { endDate, assets, expenseItemCount, expenseAmount, inspectorName };
  }

  function restoreFormState(snapshot: any) {
    if (typeof snapshot.endDate === "string") setEndDate(snapshot.endDate);
    setAssets(assetSections.map(({ rows }, section) =>
      rows.map((_, index) => snapshot.assets?.[section]?.[index] ?? {})
    ));
    setExpenseItemCount(snapshot.expenseItemCount);
    setExpenseAmount(snapshot.expenseAmount);
    setInspectorName(snapshot.inspectorName);
  }

  function openFormModal() {
    modalSnapshotRef.current = currentFormState();
    setModalOpen(true);
  }

  function cancelFormModal() {
    if (modalSnapshotRef.current) restoreFormState(modalSnapshotRef.current);
    modalSnapshotRef.current = null;
    setModalOpen(false);
  }

  function updateRow(section: number, index: number, key: AssetField, value: string) {
    setAssets(current => current.map((rows, i) => i !== section ? rows :
      rows.map((row, j) => j !== index ? row : { ...row, [key]: value })
    ));
  }

  async function createPdf() {
    if (onSelect) { onSelect(currentFormState()); return; }
    setGenerating(true);
    setError("");
    try {
      const response = await fetch("/api/admin/employee-forms/asset-return", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: employeeIdRef.current,
          form: currentFormState(),
        }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "สร้าง PDF ไม่สำเร็จ");
      }
      const nextUrl = URL.createObjectURL(await response.blob());
      setPdfUrl((previous) => { if (previous) URL.revokeObjectURL(previous); return nextUrl; });
      modalSnapshotRef.current = null;
      setModalOpen(false);
    } catch (reason: any) {
      setError(reason.message || "สร้าง PDF ไม่สำเร็จ");
    } finally {
      setGenerating(false);
    }
  }

  return <main className="min-h-screen min-w-0 overflow-x-hidden bg-slate-100 p-4 text-slate-900 sm:p-8">
    <div className="mx-auto w-full min-w-0 max-w-[1600px]">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-slate-950 via-slate-800 to-emerald-800 p-6 text-white shadow-xl">
        <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Employee Form</p><h1 className="mt-2 text-2xl font-black">ฟอร์มการรับ - คืนทรัพย์สิน</h1><p className="mt-1 text-sm text-slate-200">{loading ? "กำลังโหลดข้อมูลพนักงาน..." : employee ? `${employee.full_name} · ${employeeSubtitle}` : ""}</p></div>
        <button type="button" disabled={loading || !employee} onClick={openFormModal} className="cursor-pointer rounded-xl bg-white/15 px-4 py-3 text-sm font-bold text-white ring-1 ring-white/30 hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-50">กรอกข้อมูลลงฟอร์ม</button>
      </header>
      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}
      <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-black">Preview แบบฟอร์ม</h2><p className="text-sm text-slate-500">สร้างได้ทั้งแบบฟอร์มเปล่าและแบบมีข้อมูล โดยไม่บันทึก Database</p></div><button type="button" disabled={loading || generating || !employee} onClick={createPdf} className="cursor-pointer rounded-xl bg-gradient-to-r from-rose-500 via-red-600 to-red-700 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-200 disabled:cursor-not-allowed disabled:opacity-50">{generating ? "กำลังสร้าง PDF..." : "สร้าง Preview PDF"}</button></div>
        <div className="min-h-[820px] min-w-0 overflow-hidden rounded-2xl bg-slate-800 p-2 sm:p-4">{pdfUrl ? <iframe title="ตัวอย่างฟอร์มการรับ - คืนทรัพย์สิน" src={`${pdfUrl}#page=1&zoom=page-width`} className="block h-[84vh] min-h-[780px] min-w-0 w-full max-w-full rounded-2xl border-0 bg-white" /> : <div className="flex min-h-[780px] items-center justify-center rounded-2xl bg-slate-50 text-center text-sm text-slate-500">กด “กรอกข้อมูลลงฟอร์ม” เพื่อกรอกข้อมูล หรือสร้าง Preview PDF เปล่า</div>}</div>
      </section>

      {modalOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="asset-form-modal-title">
        <div className="my-4 max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[2rem] border border-white/70 bg-gradient-to-br from-white via-white to-emerald-50/70 shadow-[0_30px_80px_rgba(15,23,42,0.4)]">
          <div className="sticky top-0 z-10 flex items-start justify-between border-b border-emerald-100 bg-gradient-to-r from-white via-white to-emerald-50 p-6"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-600">Asset Form</p><h2 id="asset-form-modal-title" className="mt-1 text-xl font-black">กรอกข้อมูลตามช่องใน PDF</h2><p className="mt-1 text-sm text-slate-500">รายการด้านล่างจัดตามตารางใน AssetForm.pdf และไม่บันทึกลง Database</p></div><button type="button" onClick={cancelFormModal} className="cursor-pointer rounded-xl p-2 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="ปิด"><X size={21} /></button></div>
          <div className="space-y-5 p-6">
            <label className="block text-sm font-semibold">วันที่สิ้นสุด
              <input type="date" value={endDate} onChange={event => setEndDate(event.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2.5 sm:w-64" />
            </label>
            {assetSections.map(({ title, rows }, section) => (
              <section key={title} className="rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="mb-3 font-black">{title}</h3>
                {rows.map(({ label, slots }, index) => (
                  <fieldset key={label} className="mb-3 rounded-xl border border-slate-200 p-3">
                    <legend className="px-1 text-sm font-bold">{index + 1}. {label}</legend>
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                      {[...slots, ...signatureSlots].map(({ key }) => {
                        const props = {
                          value: assets[section][index][key] ?? "",
                          className: "mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-normal outline-none focus:border-emerald-500",
                          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
                            updateRow(section, index, key, event.target.value),
                        };
                        return (
                          <label key={key} className="min-w-0 flex-1 text-xs font-semibold">
                            {fieldLabels[key]}
                            {key === "color" ? (
                              <select {...props}>
                                <option value="">เลือกสี</option>
                                <option>สีน้ำเงิน</option>
                                <option>สีครีม</option>
                              </select>
                            ) : <input {...props} inputMode={key === "quantity" || key === "hats" ? "numeric" : "text"} />}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </section>
            ))}
            <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-3"><label className="text-sm font-semibold">จำนวนรายการค่าใช้จ่าย<input value={expenseItemCount} onChange={(event) => setExpenseItemCount(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" /></label><label className="text-sm font-semibold">ยอดเงิน<input value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" /></label><label className="text-sm font-semibold">ลงชื่อผู้ตรวจสอบ<input value={inspectorName} onChange={(event) => setInspectorName(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5" /></label></div>
          </div>
          <div className="sticky bottom-0 flex justify-end gap-3 border-t border-emerald-100 bg-white/95 p-5"><button type="button" onClick={cancelFormModal} className="cursor-pointer rounded-xl bg-gradient-to-r from-rose-500 to-red-600 px-5 py-3 font-bold text-white shadow-md shadow-rose-200">ยกเลิก</button><button type="button" disabled={generating} onClick={createPdf} className="cursor-pointer rounded-xl bg-gradient-to-r from-emerald-600 to-green-700 px-5 py-3 font-bold text-white shadow-md shadow-emerald-200 disabled:cursor-not-allowed disabled:opacity-50">{generating ? "กำลังสร้าง..." : onSelect ? "ใช้ข้อมูลนี้แนบสัญญา" : "นำข้อมูลลงฟอร์ม"}</button></div>
        </div>
      </div>}
    </div>
  </main>;
}

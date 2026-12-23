"use client";

import { useEffect, useRef, useState } from "react";
import { sections, type CheckValues } from "./documentCheckFields";

type Props = { employeeId: string; name: string; onClose: () => void };
const input = "mt-1 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm focus:border-teal-600";

export default function DocumentCheckDialog({ employeeId, name, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<CheckValues>();
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint = "/api/admin/employee-forms/document-check?employeeId=" + encodeURIComponent(employeeId);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setValues(data);
      })
      .catch(err => { if (!controller.signal.aborted) setError(err.message || "โหลดข้อมูลพนักงานไม่สำเร็จ"); });
    return () => { controller.abort(); el.close(); };
  }, [endpoint]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function update(key: string, value: string) {
    setValues(current => ({ ...current, [key]: value }));
    setPreview("");
    setError("");
  }

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const blob = await response.blob();
      if (dialog.current?.open) setPreview(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error && err.message || "สร้าง PDF ไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} onCancel={onClose} aria-label="ตรวจสอบเอกสารพนักงานต่างชาติ"
      className="m-auto w-[96vw] max-w-[1500px] rounded-3xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/60">
      <header className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-lg font-bold">ตรวจสอบเอกสารพนักงานต่างชาติ</h2>
          <p className="text-sm text-teal-700">{name}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-xl bg-linear-to-r from-rose-500 to-red-700 px-4 py-2 text-white">ปิด</button>
      </header>
      <div className="grid gap-5 lg:h-[74vh] lg:grid-cols-[410px_minmax(0,1fr)]">
        <form className="flex min-h-0 flex-col gap-3 text-sm" onSubmit={event => { event.preventDefault(); void generate(); }}>
          <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-2 lg:max-h-none">
            {values && sections.map(({ title, fields }, index) => (
              <details key={title} open={index === 0} className="rounded-xl border border-slate-200 p-3">
                <summary className="cursor-pointer font-bold text-teal-800">{title}</summary>
                <fieldset disabled={busy} className="mt-3 grid min-w-0 grid-cols-2 gap-3">
                  {fields.map(({ key, type, label, options }) => {
                    const value = values[key] || "";
                    if (type === "check") return (
                      <label key={key} className="flex items-center gap-2">
                        <input type="checkbox" checked={value === "yes"} className="size-4 accent-teal-600"
                          onChange={event => update(key, event.target.checked ? "yes" : "")} />{label}
                      </label>
                    );
                    return (
                      <label key={key} className={type === "text" ? "col-span-2" : "min-w-0"}>
                        {label}
                        {options ? (
                          <select className={input} value={value} onChange={event => update(key, event.target.value)}>
                            <option value="">ยังไม่ระบุ</option>
                            {options.map(([option]) => <option key={option}>{option}</option>)}
                          </select>
                        ) : (
                          <input type={type} className={input} maxLength={250} value={value}
                            onChange={event => update(key, event.target.value)} />
                        )}
                      </label>
                    );
                  })}
                </fieldset>
              </details>
            ))}
          </div>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <p className="text-xs text-slate-600">เว้นรายการไว้ติ๊กบนกระดาษได้ ข้อมูลใช้เฉพาะ PDF นี้</p>
          <button disabled={busy || !values} className="rounded-xl bg-linear-to-r from-rose-500 to-red-700 py-3 font-bold text-white disabled:opacity-60">
            {busy ? "กำลังสร้าง PDF…" : "สร้างตัวอย่าง PDF"}
          </button>
        </form>
        {preview ? <div className="flex min-h-0 flex-col gap-2">
          <a href={preview} download="REQUISITION.pdf" className="font-bold text-blue-600">ดาวน์โหลด PDF</a>
          <iframe title="แบบตรวจสอบเอกสาร" src={preview + "#navpanes=0&view=FitH"} className="min-h-0 w-full flex-auto rounded-xl max-lg:h-[65vh]" />
        </div> : <div className="grid place-items-center rounded-xl bg-slate-100 p-6 text-sm text-slate-600">
          {values ? "ตรวจสอบข้อมูลแล้วกดสร้างตัวอย่าง PDF" : !error && "กำลังโหลดข้อมูลพนักงาน…"}
        </div>}
      </div>
    </dialog>
  );
}

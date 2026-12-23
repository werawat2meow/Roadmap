"use client";

import { useEffect, useRef, useState } from "react";
import { ageAt, groups, type GuaranteeFields } from "./employmentGuaranteeFields";

type Props = { employeeId: string; name: string; onClose: () => void };

export default function EmploymentGuaranteeDialog({ employeeId, name, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState<GuaranteeFields>();
  const [birth, setBirth] = useState("");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const endpoint = "/api/admin/employee-forms/employment-guarantee?employeeId=" + encodeURIComponent(employeeId);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.fields) throw new Error(data.error || "โหลดข้อมูลพนักงานไม่สำเร็จ");
        setFields(data.fields);
        setBirth(data.birth);
      })
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => { controller.abort(); el.close(); };
  }, [endpoint]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields),
      });
      if (!response.ok) throw new Error((await response.json()).error || "สร้างสัญญาไม่สำเร็จ");
      const blob = await response.blob();
      if (dialog.current?.open) setPreview(URL.createObjectURL(blob));
    } catch (err) {
      setError(err instanceof Error ? err.message : "สร้างสัญญาไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} onCancel={onClose} aria-label="สัญญาค้ำประกัน"
      className="m-auto w-[96vw] max-w-[1500px] rounded-3xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/60">
      <header className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
        <div>
          <h2 className="text-lg font-bold">สัญญาค้ำประกันบุคคลเข้าทำงาน</h2>
          <p className="text-sm text-indigo-600">{name}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-xl bg-linear-to-r from-rose-500 to-red-700 px-4 py-2 text-white">ปิด</button>
      </header>
      <div className="grid gap-5 lg:h-[73vh] lg:grid-cols-[390px_minmax(0,1fr)]">
        <form className="flex min-h-0 flex-col gap-3 text-sm" onSubmit={event => { event.preventDefault(); void generate(); }}>
          <div className="space-y-4 pr-2 lg:overflow-y-auto">
            {fields && groups.map(group => (
              <fieldset key={group.title} disabled={busy} className="grid grid-cols-2 gap-3">
                <legend className="mb-2 font-bold text-indigo-800">{group.title}</legend>
                {group.fields.map(field => {
                  const [key, label, type = "text"] = field;
                  const wide = ["company", "companyEn", "address", "guarantorAddress", "position"].includes(key);
                  return (
                    <label key={key} className={wide ? "col-span-2" : ""}>
                      {label}
                      <input type={type} value={fields[key]} maxLength={500}
                        min={type === "number" ? 0 : undefined} step={key === "limit" ? "0.01" : undefined}
                        className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 py-2 focus:border-indigo-500"
                        onChange={event => {
                          const value = event.target.value;
                          const next = { ...fields, [key]: value };
                          if (key === "date" && birth) next.age = ageAt(birth, value);
                          setFields(next);
                          setPreview("");
                          setError("");
                        }} />
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
          {error && <p role="alert" className="text-red-700">{error}</p>}
          <p className="text-xs text-slate-600">ใช้ข้อมูลเฉพาะเอกสารนี้ ช่องที่เว้นว่างสามารถเขียนเพิ่มหลังพิมพ์ได้</p>
          <button disabled={busy || !fields} className="rounded-xl bg-linear-to-r from-rose-500 to-red-700 py-3 font-bold text-white disabled:opacity-60">
            {busy ? "กำลังสร้าง PDF…" : "สร้างตัวอย่าง PDF"}
          </button>
        </form>
        {preview ? <div className="flex min-h-0 flex-col gap-2">
          <a href={preview} download="Guarantee Contract.pdf" className="font-bold text-blue-600">ดาวน์โหลด PDF</a>
          <iframe title="ตัวอย่างสัญญาค้ำประกัน" src={preview + "#navpanes=0&view=FitH"} className="h-[65vh] w-full flex-auto rounded-xl" />
        </div> : <div className="grid place-items-center rounded-xl bg-slate-100 p-6 text-sm text-slate-600">
          {fields ? "ตรวจสอบข้อมูลแล้วกดสร้างตัวอย่าง PDF" : !error && "กำลังโหลดข้อมูลพนักงาน…"}
        </div>}
      </div>
    </dialog>
  );
}

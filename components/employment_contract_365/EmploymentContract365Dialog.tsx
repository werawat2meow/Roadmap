"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FileText, X } from "lucide-react";
import { amounts, dates, displayDate, endDate, groups, labels, total, validate, type Fields } from "./employmentContract365Fields";

type Props = { employeeId: string; name: string; onClose: () => void };

async function check(response: Response) {
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(response.status === 403 ? "ต้องมีสิทธิ์แก้ไขข้อมูลพนักงานเพื่อดูสัญญาและเงินเดือน" :
      result?.error || result?.message || "โหลดสัญญาไม่สำเร็จ");
  }
  return response;
}

export default function EmploymentContract365Dialog({ employeeId, name, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const active = useRef<AbortController | null>(null);
  const [fields, setFields] = useState<Fields>();
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const endpoint = "/api/admin/employee-forms/employment-contract-365?employeeId=" + encodeURIComponent(employeeId);

  const generate = useCallback(async (values: Fields, signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    try {
      const invalid = validate(values);
      if (invalid) throw new Error(invalid);
      const response = await check(await fetch(endpoint, {
        method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      }));
      const blob = await response.blob();
      if (blob.type !== "application/pdf") throw new Error("ไม่พบไฟล์ PDF กรุณาเข้าสู่ระบบอีกครั้ง");
      if (!signal?.aborted) setPreview(URL.createObjectURL(blob));
    } catch (reason) {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "สร้าง PDF ไม่สำเร็จ");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [endpoint]);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const controller = new AbortController();
    active.current = controller;
    const signal = controller.signal;
    fetch(endpoint, { signal, cache: "no-store" }).then(check).then(response => response.json())
      .then(({ fields }: { fields: Fields }) => {
        if (signal.aborted) return;
        setFields(fields);
        return generate(fields, signal);
      }).catch(reason => {
        if (!signal.aborted) {
          setError(reason.message);
          setBusy(false);
        }
      });
    return () => {
      controller.abort();
      element.close();
    };
  }, [endpoint, generate]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  return (
    <dialog ref={dialog} aria-labelledby="contract365-title" onCancel={onClose}
      className="m-auto h-[94dvh] max-h-none w-[96vw] max-w-[1500px] rounded-3xl bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-950/60">
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="contract365-title" className="text-lg font-bold">สัญญาจ้าง 365 วัน</h2>
            <p className="text-sm text-teal-700">{name}</p>
          </div>
          <button type="button" onClick={onClose} className="flex cursor-pointer items-center gap-1 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 px-4 py-2 text-sm font-bold text-white">
            <X size={16} /> ปิด
          </button>
        </header>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[370px_1fr] lg:grid-rows-[minmax(0,1fr)]">
          <div className="flex min-h-0 flex-col gap-3 text-sm">
            <p className="text-xs text-slate-600">แก้ไขได้เฉพาะเอกสารนี้ ระบบจะไม่บันทึกข้อมูลหรือออกเลขสัญญาใหม่</p>
            {error && <p role="alert" className="text-red-600">{error}</p>}
            {fields && <>
              <fieldset disabled={busy} className="space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-2">
                {Object.entries(groups).map(([title, group], index) => (
                  <details key={title} open={index === 0} className="rounded-xl border border-slate-200">
                    <summary className="cursor-pointer rounded-xl bg-teal-50 p-3 font-semibold text-teal-900">{title}</summary>
                    <div className="space-y-3 p-3">
                      {(Object.keys(group) as (keyof Fields)[]).map(key => (
                        <label key={key} className="block">
                          {labels[key]}
                          <input type={dates.includes(key) ? "date" : "text"} inputMode={key in amounts ? "decimal" : undefined}
                            maxLength={300} value={fields[key]} onChange={event => {
                              setFields({ ...fields, [key]: event.target.value });
                              setPreview("");
                              setError("");
                            }} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-teal-600" />
                          {key === "start" && <span className="mt-1 block text-xs text-teal-800">สิ้นสุด {displayDate(endDate(fields.start)) || "—"} (นับรวมวันเริ่มสัญญา)</span>}
                        </label>
                      ))}
                      {group === amounts && <p className="font-semibold">รวม {total(fields) || "—"} บาท/เดือน</p>}
                    </div>
                  </details>
                ))}
              </fieldset>
              {preview ? (
                <a href={preview} download="Employment-Contract-365.pdf" className="flex items-center justify-center gap-2 rounded-xl bg-teal-700 py-3 font-bold text-white">
                  <Download size={18} /> ดาวน์โหลด PDF
                </a>
              ) : (
                <button type="button" disabled={busy} onClick={() => generate(fields, active.current?.signal)}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-red-700 py-3 font-bold text-white disabled:opacity-60">
                  <FileText size={18} /> {busy ? "กำลังสร้าง PDF…" : "สร้างตัวอย่าง PDF"}
                </button>
              )}
            </>}
          </div>
          {preview ? <iframe title="ตัวอย่างสัญญาจ้าง 365 วัน" src={preview + "#navpanes=0&zoom=page-width"}
            className="h-[70dvh] w-full rounded-xl border-0 lg:h-full" /> :
            <div role="status" className="grid min-h-32 place-items-center rounded-xl bg-slate-100 text-sm text-slate-600">
              {busy ? "กำลังโหลดตัวอย่างสัญญา…" : error ? "ยังไม่มีตัวอย่าง PDF" : "กดสร้างตัวอย่าง PDF เพื่อดูข้อมูลที่แก้ไข"}
            </div>}
        </div>
      </div>
    </dialog>
  );
}

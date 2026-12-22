"use client";

import { useCallback, useEffect, useState } from "react";
import { SelectContractSignerModal } from "@/app/recruitment/components/pdf/employment-contract/SelectContractSignerModal";
import { EmployeeForm } from "../../list/new/page";

export default function ContractExport({ employeeId }: { employeeId: string }) {
  const endpoint = `/api/admin/employee-forms/contract-119/${encodeURIComponent(employeeId)}/number`;
  const [original, setOriginal] = useState("");
  const [number, setNumber] = useState("");
  const [newDocument, setNewDocument] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const input = { expected: original, number: number.trim(), newDocument };
  const changed = newDocument || input.number !== original;

  function reset(value: string) {
    setNumber(value);
    setOriginal(value);
    setNewDocument(false);
  }

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(endpoint, { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "โหลดเลขสัญญาไม่สำเร็จ");
      if (!signal?.aborted) reset(result.number);
    } catch (reason) {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "โหลดเลขสัญญาไม่สำเร็จ");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  async function proceed(exporting: boolean) {
    if (exporting) {
      setOpen(true);
      return;
    }
    if (!changed) return;
    if (!input.number) {
      if (!newDocument) reset(original);
      return;
    }
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "ไม่สามารถบันทึกเลขสัญญาได้");
    reset(result.number);
  }

  return <>
    <EmployeeForm employeeId={employeeId} contractExport={{
      changed, pendingNumber: newDocument && !input.number,
      disabled: loading || !!error || open, proceed,
      header: <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-0 flex-1 flex-col gap-2 text-sm font-semibold">
            {newDocument ? "เลขที่สัญญาจ้างฉบับใหม่" : "เลขที่สัญญาจ้าง"} / Contract No.
            <input className="h-12 rounded-xl border border-slate-300 px-4 font-normal disabled:bg-slate-100"
              disabled={loading || !!error} value={number} onChange={event => setNumber(event.target.value)}
              placeholder={loading ? "กำลังโหลดเลขสัญญา…" : "เว้นว่างเพื่อให้ระบบตรวจสอบและออกเลขตอน Export"} />
          </label>
          {original && <button type="button" disabled={loading || !!error}
            className="h-12 rounded-xl border border-indigo-300 px-4 font-semibold text-indigo-700"
            onClick={() => { setNumber(newDocument ? original : ""); setNewDocument(!newDocument); }}>
            {newDocument ? "กลับไปใช้ฉบับเดิม" : "สร้างฉบับใหม่"}
          </button>}
        </div>
        {error ? <div role="alert" className="mt-3 text-red-700">{error}
          <button type="button" className="ml-3 underline" onClick={() => void refresh()}>ลองอีกครั้ง</button>
        </div> : <p className="mt-2 text-sm text-slate-600">
          {original && <>เลขเดิม <strong>{original}</strong> · </>}
          {newDocument ? "ระบบจะเก็บประวัติฉบับเดิมไว้ เว้นว่างเพื่อออกเลขใหม่เมื่อยืนยัน Export"
            : original ? "แก้ไขเลขได้โดยตรง หากเว้นว่างระบบจะตรวจสอบและใช้เลขเดิม"
            : "กรอกเลขเดิมได้ทุกรูปแบบ หากเว้นว่างระบบจะตรวจสอบอีกครั้งก่อนออกเลขอัตโนมัติ"}
        </p>}
      </section>,
    }} />
    {open && <SelectContractSignerModal open employeeMaster contractId={employeeId}
      contractNumber={input} onSaved={() => void refresh()} onClose={() => setOpen(false)} />}
  </>;
}

"use client";

import { CalendarDays } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

type Props = { employeeId: string; name: string; onClose: () => void };

export default function EmploymentClearanceDialog({
  employeeId,
  name,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [dates, setDates] = useState<{ start: string; end: string } | null>(
    null,
  );
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pdf, setPdf] = useState("");
  const [signatureName, setSignatureName] = useState("");
  const endDatePicker = useRef<HTMLInputElement>(null);
  const url =
    "/api/admin/employee-forms/employment-clearance?employeeId=" +
    encodeURIComponent(employeeId);
  const input =
    "mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 read-only:bg-slate-50";
  const displayDate = (value: string) =>
    value ? value.split("-").reverse().join("/") : "";
  const toIsoDate = (value: string) => {
    const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return match
      ? `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`
      : value;
  };

  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "โหลดข้อมูลไม่สำเร็จ");
        setDates(result);
        setEndDate(result.end || "");
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, [url]);

  useEffect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf);
    },
    [pdf],
  );

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new FormData(event.currentTarget);
    body.set("start", toIsoDate(String(body.get("start") || "")));
    body.set("end", toIsoDate(String(body.get("end") || "")));
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, { method: "POST", body });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "สร้าง PDF ไม่สำเร็จ");
      }
      const blob = await response.blob();
      if (blob.type !== "application/pdf")
        throw new Error("ไม่ได้รับไฟล์ PDF กรุณาเข้าสู่ระบบอีกครั้ง");
      if (dialog.current) setPdf(URL.createObjectURL(blob));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "สร้าง PDF ไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="clearance-title"
      className="m-auto max-h-[96vh] w-[98vw] max-w-[1500px] overflow-y-auto rounded-3xl bg-white p-4 text-sm text-slate-800 shadow-xl backdrop:bg-slate-950/60 sm:p-5"
    >
      <header className="mb-5 flex items-start justify-between border-b border-slate-200 pb-4">
        <div>
          <h2 id="clearance-title" className="text-xl font-bold">
            แบบฟอร์มผ่านงาน
          </h2>
          <p className="mt-1 text-indigo-700">{name}</p>
        </div>
        <button
          type="button"
          className="cursor-pointer rounded-xl bg-gradient-to-r from-rose-500 via-red-600 to-red-700 px-4 py-2 font-bold text-white shadow-md shadow-red-200 transition hover:-translate-y-0.5 hover:from-rose-600 hover:via-red-700 hover:to-red-800"
          onClick={onClose}
        >
          ปิด
        </button>
      </header>
      {error && (
        <p role="alert" className="mb-4 text-red-700">
          {error}
        </p>
      )}
      {!dates ? (
        !error && "กำลังโหลดข้อมูล..."
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
          <form onSubmit={preview} onChange={() => setPdf("")}>
            <fieldset disabled={busy} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <label>
                  วันเริ่มงาน
                  <input
                    required
                    type="text"
                    name="start"
                    inputMode="numeric"
                    placeholder="วว/ดด/ค.ศ."
                    className={input}
                    defaultValue={displayDate(dates.start)}
                    readOnly={!!dates.start}
                  />
                </label>
                <label>
                  วันสิ้นสุดงาน
                  <span className="relative mt-1 block">
                    <input
                      required
                      type="text"
                      name="end"
                      inputMode="numeric"
                      placeholder="วว/ดด/ค.ศ."
                      className={`${input} pr-10`}
                      value={displayDate(endDate)}
                      readOnly
                      aria-label="วันสิ้นสุดงาน"
                    />
                    <input
                      ref={endDatePicker}
                      type="date"
                      value={endDate}
                      min={dates.start || undefined}
                      onChange={(event) => setEndDate(event.target.value)}
                      aria-label="เลือกวันสิ้นสุดงาน"
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const picker = endDatePicker.current;
                        if (!picker) return;
                        picker.showPicker?.();
                        picker.focus();
                      }}
                      className="absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-2 text-rose-600 transition hover:bg-rose-50"
                      aria-label="เปิดปฏิทินวันสิ้นสุดงาน"
                    >
                      <CalendarDays size={18} />
                    </button>
                  </span>
                </label>
              </div>
              <fieldset className="space-y-2 rounded-xl bg-indigo-50 p-3">
                <legend className="font-bold">Professional Attributes</legend>
                <label className="block">
                  <input required type="radio" name="departure" value="good" />{" "}
                  ออกปกติ · แสดงข้อความรับรอง
                </label>
                <label className="block">
                  <input type="radio" name="departure" value="other" /> ออกไม่ปกติ
                  · เว้นพื้นที่ว่าง
                </label>
              </fieldset>
              <label className="block">
                ชื่อผู้ลงนาม
                <input
                  required
                  name="signer"
                  maxLength={100}
                  className={input}
                />
              </label>
              <label className="block">
                ตำแหน่งผู้ลงนาม
                <input
                  required
                  name="title"
                  maxLength={100}
                  className={input}
                />
              </label>
              <div className="block">
                <span>ลายเซ็น (PNG หรือ JPG ไม่เกิน 2 MB)</span>
                <label
                  htmlFor="clearance-signature"
                  className="mt-1 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-rose-300 bg-gradient-to-r from-rose-50 to-orange-50 px-3 py-2.5 text-sm transition hover:border-rose-500 hover:from-rose-100 hover:to-orange-100"
                >
                  <span className="rounded-lg bg-gradient-to-r from-rose-500 to-red-600 px-3 py-2 font-bold text-white shadow-sm">
                    เลือกไฟล์
                  </span>
                  <span className="min-w-0 truncate text-slate-600">
                    {signatureName || "ยังไม่ได้เลือกไฟล์"}
                  </span>
                </label>
                <input
                  id="clearance-signature"
                  type="file"
                  name="signature"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  onChange={(event) =>
                    setSignatureName(event.target.files?.[0]?.name || "")
                  }
                />
              </div>
              <p className="text-xs text-slate-600">
                เว้นไฟล์ไว้หากต้องการเซ็นบนกระดาษ ข้อมูลที่กรอกใช้เฉพาะเอกสารนี้
              </p>
              <button className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-rose-500 via-red-600 to-red-700 p-3 font-bold text-white shadow-lg shadow-red-200 transition hover:-translate-y-0.5 hover:from-rose-600 hover:via-red-700 hover:to-red-800 disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? "กำลังสร้าง..." : "สร้างตัวอย่าง PDF"}
              </button>
            </fieldset>
          </form>
          {pdf ? (
            <div className="min-w-0">
              <a
                download="CCF.pdf"
                href={pdf}
                className="mb-3 inline-block font-bold text-indigo-700 underline"
              >
                ดาวน์โหลด PDF
              </a>
              <iframe
                title="ตัวอย่างหนังสือรับรองการผ่านงาน"
                src={pdf}
                className="h-[72vh] min-h-[480px] w-full rounded-xl"
              />
            </div>
          ) : (
            <div className="grid min-h-32 place-items-center rounded-xl bg-slate-100 p-5 text-slate-600">
              กรอกข้อมูลแล้วกดสร้างตัวอย่างเพื่อตรวจเอกสาร
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

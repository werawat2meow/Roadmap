"use client";

import { useEffect, useMemo, useState } from "react";
import IncomeCertificateForm from "@/components/employment_contract_attachments/income_certificate/IncomeCertificateForm";
import ResignationForm from "@/components/employment_contract_attachments/resignation_form/ResignationForm";
import {
  departments,
  groups,
} from "@/components/employment_contract_attachments/internal_management_authority/model";

const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
const fullName = (person) =>
  [person?.first_name_th, person?.middle_name_th, person?.last_name_th]
    .filter(Boolean)
    .join(" ") || "ไม่ระบุชื่อ";

function EmployeeSearch({ label, value, onChange, exclude = [] }) {
  const manual = value.name !== undefined;
  const [query, setQuery] = useState("");
  const [items, setItems] = useState([]);
  const excludeKey = exclude.join("|");
  useEffect(() => {
    if (manual) return;
    const controller = new AbortController();
    fetch(`/api/admin/employee-forms/render?q=${encodeURIComponent(query)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((data) => {
        const excluded = new Set(excludeKey.split("|").filter(Boolean));
        setItems(
          Array.isArray(data)
            ? data.filter((item) => !excluded.has(item.id))
            : [],
        );
      })
      .catch(() => {});
    return () => controller.abort();
  }, [query, excludeKey, manual]);
  return (
    <div className="text-sm font-semibold text-slate-700">
      <div className="flex justify-between gap-2">
        <span>{label}</span>
        <button
          type="button"
          className="text-indigo-700"
          onClick={() => {
            onChange(manual ? {} : { name: "" });
            setQuery("");
          }}
        >
          {manual ? "เลือกจากรายชื่อ" : "พิมพ์ชื่อเอง"}
        </button>
      </div>
      {manual ? (
        <input
          aria-label={label}
          required
          maxLength={120}
          value={value.name}
          placeholder="กรอกชื่อ-นามสกุล"
          onChange={(event) => onChange({ name: event.target.value })}
          className="mt-1 w-full rounded-lg border p-2"
        />
      ) : (
        <>
          <input
            aria-label={"ค้นหา" + label}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              onChange({});
            }}
            placeholder="ค้นหาชื่อหรือรหัสพนักงาน"
            className="mt-1 w-full rounded-lg border p-2"
          />
          <select
            aria-label={label}
            required
            value={value.id || ""}
            onChange={(event) => onChange({ id: event.target.value })}
            className="mt-1 w-full rounded-lg border p-2"
          >
            <option value="">เลือกพนักงาน</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </>
      )}
    </div>
  );
}

function FormShell({ title, employee, onBack, onClose, children }) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl rounded-2xl bg-white text-slate-900 shadow-2xl">
        <div className="flex items-start justify-between border-b p-5">
          <div>
            <h2 className="text-xl font-black text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {fullName(employee)} · {employee?.employee_code || "-"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1 text-2xl text-slate-400 hover:bg-slate-100"
            aria-label="ปิด"
          >
            ×
          </button>
        </div>
        <div className="max-h-[78vh] overflow-y-auto p-5">{children}</div>
        <div className="flex justify-between border-t p-4">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border px-4 py-2 font-semibold"
          >
            ย้อนกลับ
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}

function usePdfSubmit(kind, employeeId, onClose) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const submit = async (payload) => {
    setBusy(true);
    setMessage("");
    const preview = window.open("about:blank", "_blank");
    if (preview) preview.opener = null;
    try {
      const response = await fetch("/api/admin/employee-forms/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, employeeId, kind }),
      });
      const data = response.headers
        .get("content-type")
        ?.includes("application/pdf")
        ? null
        : await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "สร้าง PDF ไม่สำเร็จ");
      const url = URL.createObjectURL(await response.blob());
      if (preview && !preview.closed) {
        preview.location.replace(url);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = kind + ".pdf";
        link.click();
      }
      onClose();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      preview?.close();
      setMessage(
        error instanceof Error ? error.message : "สร้าง PDF ไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  };
  return { busy, message, submit };
}

export function InternalAuthorityForm({
  employee,
  onBack,
  onClose,
  onSelect,
  initial,
}) {
  const [approver, setApprover] = useState(
    initial?.approverName !== undefined
      ? { name: initial.approverName }
      : { id: initial?.approverId },
  );
  const [issueDate, setIssueDate] = useState(initial?.issueDate || today());
  const [notified, setNotified] = useState(initial?.notified || []);
  const [grants, setGrants] = useState(initial?.grants || {});
  const { busy, message, submit } = usePdfSubmit(
    "internal_management_authority",
    employee.id,
    onClose,
  );
  const rows = useMemo(
    () =>
      groups.flatMap((group) =>
        group.rows.map(([code, label]) => ({ code, label })),
      ),
    [],
  );
  const toggleGrant = (code) =>
    setGrants((current) => {
      const next = { ...current };
      if (next[code]) delete next[code];
      else next[code] = "ระบุขอบเขต / เงื่อนไข";
      return next;
    });
  const send = () =>
    (onSelect || submit)({
      approverId: approver.id,
      approverName: approver.name,
      issueDate,
      grants,
      notified,
    });
  return (
    <FormShell
      title="แบบฟอร์มแจ้งอำนาจการบริหารงาน"
      employee={employee}
      onBack={onBack}
      onClose={onClose}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <EmployeeSearch
          label="ผู้อนุมัติ"
          value={approver}
          onChange={setApprover}
          exclude={[employee.id]}
        />
        <label className="text-sm font-semibold">
          วันที่ออกประกาศ
          <input
            type="date"
            value={issueDate}
            onChange={(event) => setIssueDate(event.target.value)}
            className="mt-1 w-full rounded-lg border p-2"
          />
        </label>
      </div>
      <section className="mt-5">
        <h3 className="mb-2 font-bold">สิทธิ์ทั้ง 8 หมวด</h3>
        <div className="grid gap-2 md:grid-cols-2">
          {rows.map((row) => (
            <label key={row.code} className="rounded-lg border p-3 text-sm">
              <span className="flex gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(grants[row.code])}
                  onChange={() => toggleGrant(row.code)}
                />
                {row.code} {row.label}
              </span>
              {grants[row.code] !== undefined && (
                <input
                  value={grants[row.code]}
                  onChange={(event) =>
                    setGrants((current) => ({
                      ...current,
                      [row.code]: event.target.value,
                    }))
                  }
                  className="mt-2 w-full rounded border p-1"
                />
              )}
            </label>
          ))}
        </div>
      </section>
      <section className="mt-5">
        <h3 className="mb-2 font-bold">หน่วยงานที่รับทราบ</h3>
        <div className="flex flex-wrap gap-3">
          {departments.map((item) => (
            <label key={item} className="text-sm">
              <input
                type="checkbox"
                checked={notified.includes(item)}
                onChange={() =>
                  setNotified((current) =>
                    current.includes(item)
                      ? current.filter((value) => value !== item)
                      : [...current, item],
                  )
                }
              />{" "}
              {item}
            </label>
          ))}
        </div>
      </section>
      {message && (
        <p className="mt-4 rounded bg-red-50 p-3 text-sm text-red-700">
          {message}
        </p>
      )}
      <button
        type="button"
        disabled={
          busy ||
          !(approver.id || approver.name?.trim()) ||
          !Object.keys(grants).length
        }
        onClick={send}
        className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-50"
      >
        {busy
          ? "กำลังสร้าง PDF..."
          : onSelect
            ? "ใช้ข้อมูลนี้แนบสัญญา"
            : "สร้าง PDF"}
      </button>
    </FormShell>
  );
}

function SimpleAttachmentForm({
  kind,
  title,
  employee,
  onBack,
  onClose,
  children,
  disabled = false,
  submitLabel = "สร้าง PDF",
  onSubmit,
}) {
  const { busy, message, submit } = usePdfSubmit(kind, employee.id, onClose);
  return (
    <FormShell
      title={title}
      employee={employee}
      onBack={onBack}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(submit);
        }}
        className="space-y-4"
      >
        {children}
        {message && (
          <p className="rounded bg-red-50 p-3 text-sm text-red-700">
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || disabled}
          className="rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white disabled:opacity-50"
        >
          {busy ? "กำลังสร้าง PDF..." : submitLabel}
        </button>
      </form>
    </FormShell>
  );
}

export default function EmployeeFormModal({
  employee,
  formKey,
  onBack,
  onClose,
}) {
  if (!employee || !formKey) return null;
  if (formKey === "resignation")
    return (
      <FormShell
        title="แบบฟอร์มแจ้งลาออก"
        employee={employee}
        onBack={onBack}
        onClose={onClose}
      >
        <ResignationForm
          fixedEmployeeId={employee.id}
          apiBase="/api/admin/employee-forms/render"
          allowManualManager
        />
      </FormShell>
    );
  if (formKey === "income_certificate")
    return (
      <FormShell
        title="แบบฟอร์มรับรองเงินเดือน"
        employee={employee}
        onBack={onBack}
        onClose={onClose}
      >
        <IncomeCertificateForm
          fixedEmployeeId={employee.id}
          apiBase="/api/admin/employee-forms/income-certificate"
        />
      </FormShell>
    );
  if (formKey === "internal_management_authority")
    return (
      <InternalAuthorityForm
        employee={employee}
        onBack={onBack}
        onClose={onClose}
      />
    );
  if (formKey === "orientation_acknowledgement")
    return (
      <OrientationForm employee={employee} onBack={onBack} onClose={onClose} />
    );
  if (formKey === "business_agreement_letter")
    return (
      <BusinessForm
        key={employee.id}
        employee={employee}
        onBack={onBack}
        onClose={onClose}
      />
    );
  if (formKey === "driving_accident")
    return (
      <DrivingForm employee={employee} onBack={onBack} onClose={onClose} />
    );
  return <TipForm employee={employee} onBack={onBack} onClose={onClose} />;
}

function OrientationForm({ employee, onBack, onClose }) {
  const [date, setDate] = useState(today);
  const [location, setLocation] = useState("");
  return (
    <SimpleAttachmentForm
      kind="orientation_acknowledgement"
      title="แบบฟอร์มรับทราบการปฐมนิเทศ"
      employee={employee}
      onBack={onBack}
      onClose={onClose}
      onSubmit={(submit) =>
        submit({
          orientationDate: date,
          orientationLocation: location,
          issueDate: date,
        })
      }
    >
      <label className="block text-sm font-semibold">
        วันที่ปฐมนิเทศ
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
          className="mt-1 w-full rounded-lg border p-2"
        />
      </label>
      <label className="block text-sm font-semibold">
        สถานที่ปฐมนิเทศ
        <input
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          required
          className="mt-1 w-full rounded-lg border p-2"
        />
      </label>
    </SimpleAttachmentForm>
  );
}

function DrivingForm({ employee, onBack, onClose }) {
  const [briefedBy, setBriefedBy] = useState({});
  return (
    <SimpleAttachmentForm
      kind="driving_accident"
      title="หนังสือแนบท้ายอุบัติเหตุในการขับรถ"
      employee={employee}
      onBack={onBack}
      onClose={onClose}
      onSubmit={(submit) =>
        submit({
          issueDate: today(),
          briefedById: briefedBy.id,
          briefedByName: briefedBy.name,
        })
      }
    >
      <EmployeeSearch
        label="หัวหน้าแผนก / ผู้ชี้แจง"
        value={briefedBy}
        onChange={setBriefedBy}
        exclude={[employee.id]}
      />
    </SimpleAttachmentForm>
  );
}

function BusinessForm({ employee, onBack, onClose }) {
  const [rate, setRate] = useState("");
  const [date, setDate] = useState(today());
  const [loaded, setLoaded] = useState(false);
  const [signers, setSigners] = useState([]);
  const [signerId, setSignerId] = useState("");
  const [address, setAddress] = useState("");
  const [loadError, setLoadError] = useState("");
  const signer = signers.find((row) => row.id === signerId);
  const [savedNumber, setSavedNumber] = useState("");
  const [number, setNumber] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(
      `/api/admin/employee-forms/render?kind=business_agreement_letter&employeeId=${encodeURIComponent(employee.id)}`,
      { signal: controller.signal },
    )
      .then((response) => {
        if (!response.ok)
          throw new Error(
            "โหลดข้อมูลหนังสือข้อตกลงไม่สำเร็จ กรุณาปิดแล้วเปิดใหม่",
          );
        return response.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setSavedNumber(data.contractNo?.trim() || "");
        setSigners(data.signers || []);
        setAddress(data.employeeAddressTh || "");
        if (!data.signers?.length) setLoadError("ไม่พบผู้ลงนามที่เปิดใช้งาน");
        if (data.businessRate !== undefined) setRate(String(data.businessRate));
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });
    return () => controller.abort();
  }, [employee.id]);
  return (
    <SimpleAttachmentForm
      kind="business_agreement_letter"
      title="หนังสือข้อตกลงทางธุรกิจ"
      employee={employee}
      onBack={onBack}
      onClose={onClose}
      onSubmit={(submit) => {
        if (loaded && signer)
          submit({
            contractNo: savedNumber || number.trim(),
            issueDate: date,
            businessRate: rate,
            signerId: signer.id,
            employeeAddressTh: address.trim(),
          });
      }}
      disabled={!loaded || !signer}
    >
      {loadError && (
        <p role="alert" className="text-sm text-red-700">
          {loadError}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold">
          ผู้มีอำนาจลงนาม
          <select
            required
            disabled={!loaded}
            value={signerId}
            onChange={(event) => setSignerId(event.target.value)}
            className="mt-1 w-full rounded-lg border p-2"
          >
            <option value="">
              {loaded ? "เลือกผู้ลงนาม" : "กำลังโหลด..."}
            </option>
            {signers.map((row) => (
              <option key={row.id} value={row.id}>
                {[row.name, row.position].filter(Boolean).join(" — ")}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          ตำแหน่ง
          <input
            readOnly
            value={signer?.position || ""}
            placeholder={signer ? "ไม่พบตำแหน่งในระบบ" : "เลือกผู้ลงนามก่อน"}
            className="mt-1 w-full rounded-lg border bg-slate-50 p-2"
          />
        </label>
      </div>
      <label className="block text-sm font-semibold">
        ที่อยู่พนักงาน
        <input
          disabled={!loaded}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="กรอกที่อยู่พนักงาน"
          className="mt-1 w-full rounded-lg border p-2"
        />
        <span className="text-xs font-normal text-slate-500">
          แก้ไขสำหรับ PDF ฉบับนี้เท่านั้น
        </span>
      </label>
      <label className="block text-sm font-semibold">
        แนบท้ายสัญญาจ้างเลขที่ / Contract No.
        <input
          required
          disabled={!loaded}
          readOnly={!!savedNumber}
          maxLength={100}
          placeholder={
            loaded ? "กรอกเลขสัญญาจ้างสำหรับ PDF นี้" : "กำลังโหลด..."
          }
          value={savedNumber || number}
          onChange={(event) => setNumber(event.target.value)}
          className="mt-1 w-full rounded-lg border p-2 read-only:bg-slate-50"
        />
      </label>
      <label className="block text-sm font-semibold">
        วันที่ทำข้อตกลง
        <input
          required
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="mt-1 w-full rounded-lg border p-2"
        />
      </label>
      <label className="block text-sm font-semibold">
        อัตราค่าตอบแทน
        <input
          required
          disabled={!loaded}
          type="number"
          min="0"
          step="0.01"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
          className="mt-1 w-full rounded-lg border p-2"
        />
      </label>
    </SimpleAttachmentForm>
  );
}

function TipForm({ employee, onBack, onClose }) {
  const [one, setOne] = useState({});
  const [two, setTwo] = useState({});
  return (
    <SimpleAttachmentForm
      kind="tip_consent"
      title="หนังสือแบบฟอร์ม ทริปพนักงาน"
      employee={employee}
      onBack={onBack}
      onClose={onClose}
      onSubmit={(submit) => {
        submit({
          issueDate: today(),
          witnessOneId: one.id,
          witnessTwoId: two.id,
          witnessOneName: one.name,
          witnessTwoName: two.name,
        });
      }}
    >
      <EmployeeSearch
        label="พยานคนที่ 1"
        value={one}
        onChange={setOne}
        exclude={[employee.id, two.id]}
      />
      <EmployeeSearch
        label="พยานคนที่ 2"
        value={two}
        onChange={setTwo}
        exclude={[employee.id, one.id]}
      />
    </SimpleAttachmentForm>
  );
}

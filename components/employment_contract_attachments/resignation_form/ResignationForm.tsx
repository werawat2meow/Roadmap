"use client";

import { useEffect, useRef, useState } from "react";
import { resignationAllowances } from "./types";
import PdfPreviewActions from "../PdfPreviewActions";

const formatBaht = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

type EmployeeOption = { id: string; employee_code: string; first_name_th: string; last_name_th: string };
const reasons = [
  ["newJob", "ได้รับโอกาสงานใหม่"],
  ["betterSalary", "ต้องการรายได้และสวัสดิการที่ดีกว่า"],
  ["careerAdvancement", "ต้องการโอกาสความก้าวหน้าในสายอาชีพ"],
  ["careerChange", "ต้องการเปลี่ยนสายงาน"],
  ["jobRoleDissatisfaction", "ไม่พอใจกับโครงสร้างงานหรือความรับผิดชอบ"],
  ["workEnvironment", "สภาพแวดล้อมในการทำงานไม่เอื้อต่อการทำงาน"],
  ["relationshipIssues", "มีปัญหากับหัวหน้างานหรือเพื่อนร่วมงาน"],
  ["personalFamily", "ต้องการเวลากับชีวิตส่วนตัวหรือครอบครัว"],
  ["furtherEducation", "ต้องการศึกษาต่อ"],
  ["health", "ปัญหาสุขภาพ"],
  ["relocation", "ย้ายที่อยู่อาศัย"],
  ["ownBusiness", "ทำธุรกิจส่วนตัว"],
  ["other", "อื่นๆ"],
] as const;
const checklistKeys = [
  "resignationApproved",
  "socialSecurityNotified",
  "managementInsuranceNotified",
  "removedFromPayroll",
  "personnelFileSeparated",
  "contractChecked",
  "providentFundNotified",
  "debtChecked",
  "assetChecked",
  "leaveBalanceChecked",
  "workCertificateIssued",
];
const checklistLabels = [
  "ใบลาออกที่ได้รับอนุมัติ",
  "แจ้งออกประกันสังคม",
  "แจ้งออกประกันกลุ่มพนักงานผู้บริหาร",
  "นำออกจากระบบเงินเดือน",
  "แยกแฟ้มประวัติพนักงาน",
  "ตรวจสอบสัญญา",
  "แจ้งออกกองทุนสำรองเลี้ยงชีพ",
  "ตรวจสอบหนี้สิน",
  "ตรวจสอบทรัพย์สิน",
  "ตรวจสอบวันลาคงเหลือ",
  "ออกหนังสือรับรองการผ่านงาน",
];
const Input = ({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: any;
  onChange: (value: string) => void;
  type?: string;
}) => (
  <label className="text-sm">
    {label}
    <input
      type={type}
      step={type === "number" ? "any" : undefined}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      className="mt-1 w-full rounded-lg border p-2"
    />
  </label>
);

export default function ResignationForm({
  fixedEmployeeId,
  onPreview,
  allowManualManager = false,
  apiBase = "/roadmap/api/employment-attachments/resignation-form",
}: {
  fixedEmployeeId?: string;
  onPreview?: (pdf: Blob) => void;
  allowManualManager?: boolean;
  apiBase?: string;
}) {
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedId, setEmployeeId] = useState("");
  const employeeId = fixedEmployeeId || selectedId;
  const [employee, setEmployee] = useState<any>(null);
  const [managerQuery, setManagerQuery] = useState("");
  const [manualManager, setManualManager] = useState(false);
  const [managerName, setManagerName] = useState("");
  const managerInput = useRef<HTMLInputElement>(null);
  const [managerHint, setManagerHint] = useState("");
  const [managers, setManagers] = useState<any[]>([]);
  const [manager, setManager] = useState<any>(null);
  const hasManager = manualManager ? Boolean(managerName.trim()) : Boolean(manager?.id);
  function selectManager(item: (typeof managers)[number]) {
    setManager(item);
    setManagers([]);
    setManagerHint("");
  }
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [effective, setEffective] = useState("");
  const [lastWorking, setLastWorking] = useState("");
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [comments, setComments] = useState("");
  const [compliance, setCompliance] = useState<"compliant" | "not_compliant" | "">("");
  const [finalPay, setFinalPay] = useState<Record<string, string>>({});
  const [checklist, setChecklist] = useState<Record<string, any>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [manualSalary, setManualSalary] = useState<string>();
  const [manualAllowances, setManualAllowances] = useState<Record<string, string>>({});
  const needsSalary = employee?.salary === null;
  useEffect(() => {
    if (fixedEmployeeId) return;
    fetch("/roadmap/api/employment-attachments/employees", { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => setEmployees(json.data || []))
      .catch(() => setMessage("โหลดรายชื่อพนักงานไม่สำเร็จ"));
  }, [fixedEmployeeId]);
  useEffect(() => {
    if (!employeeId) return;
    const controller = new AbortController();
    fetch(`${apiBase}?kind=resignation&employeeId=${encodeURIComponent(employeeId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const json = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(json.error || "โหลดข้อมูลไม่สำเร็จ");
        setManualSalary(undefined);
        setManualAllowances({});
        setEmployee(json.employee);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setEmployee(null);
        setMessage(error.message);
        if (error.message.includes("ไม่พบข้อมูลค่าตอบแทน")) window.alert(error.message);
      });
    return () => controller.abort();
  }, [apiBase, employeeId]);
  useEffect(() => {
    if (manualManager || !managerQuery.trim() || manager) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `${apiBase}?kind=resignation&mode=managers&q=${encodeURIComponent(managerQuery)}`,
          { cache: "no-store", signal: controller.signal },
        );
        const json = await response.json();
        if (!response.ok) throw new Error();
        const results = Array.isArray(json) ? json : json.data || [];
        if (controller.signal.aborted) return;
        const options = results.filter((item: EmployeeOption) => item.id !== employeeId);
        setManagers(options);
        setManagerHint(options.length ? "" : "ไม่พบหัวหน้างานที่เลือกได้ ลองค้นหาด้วยรหัสหรือชื่ออื่น");
      } catch {
        if (!controller.signal.aborted) {
          setManagers([]);
          setManagerHint("ค้นหาหัวหน้างานไม่สำเร็จ กรุณาลองอีกครั้ง");
        }
      }
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [apiBase, managerQuery, manager, employeeId, manualManager]);
  const updatePay = (key: string, value: string) => setFinalPay((current) => ({ ...current, [key]: value }));
  const download = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage("");
    if (!employeeId || !employee) return setMessage("กรุณาเลือกพนักงาน");
    if (!hasManager) {
      managerInput.current?.focus();
      managerInput.current?.scrollIntoView({ block: "center" });
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "resignation",
          employeeId,
          manualSalary,
          manualAllowances: Object.keys(manualAllowances).length ? manualAllowances : undefined,
          formDate,
          resignationEffectiveDate: effective,
          lastWorkingDate: lastWorking,
          directManagerId: manualManager ? "" : manager.id,
          directManagerName: manualManager ? managerName.trim() : "",
          resignationCompliance: compliance,
          resignationReasons: selectedReasons,
          otherReason: finalPay.otherReason || "",
          additionalComments: comments,
          priorLeave: [
            { type: finalPay.leaveType1 || "", days: finalPay.leaveDays1 || "" },
            { type: finalPay.leaveType2 || "", days: finalPay.leaveDays2 || "" },
            { type: finalPay.leaveType3 || "", days: finalPay.leaveDays3 || "" },
          ],
          finalPay,
          checklist,
        }),
      });
      if (!response.ok) {
        const json = await response.json().catch(() => null);
        if (json?.code === "COMPENSATION_MISSING") window.alert(json.error);
        throw new Error(json?.error || "สร้าง PDF ไม่สำเร็จ");
      }
      const pdf = await response.blob();
      if (onPreview) return onPreview(pdf);
      window.open(URL.createObjectURL(pdf), "_blank", "noopener,noreferrer");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "สร้าง PDF ไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={download} className="space-y-5">
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="วันที่แบบฟอร์ม (ค.ศ.)" type="date" value={formDate} onChange={setFormDate} />
        {!fixedEmployeeId && (
          <label className="text-sm">
            พนักงาน
            <select
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              className="mt-1 w-full rounded-lg border p-2"
            >
              <option value="">เลือกพนักงาน</option>
              {employees.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.employee_code} - {item.first_name_th} {item.last_name_th}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {employee && (
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          {employee.employeeNameTh} · {employee.companyName}
        </div>
      )}
      {employee && !needsSalary && !onPreview && (
        <div className="grid gap-3 md:grid-cols-2">
          {([["salary", "เงินเดือน"], ...resignationAllowances] as const).map(([field, label]) => (
            <label key={field} className={`text-sm font-semibold ${field === "salary" ? "md:col-span-2" : ""}`}>
              {label} (บาท)
              <input readOnly value={formatBaht.format(employee[field])}
                className="mt-1 w-full rounded-lg border bg-slate-50 p-2" />
            </label>
          ))}
        </div>
      )}
      {employee && (needsSalary || onPreview) && (
        <div className={needsSalary ? "space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm" : "space-y-3 text-sm"}>
          {needsSalary ? <p role="status" className="text-amber-900">
            ไม่พบข้อมูลค่าตอบแทน กรุณากรอกเงินเดือนและค่าตอบแทนที่ได้รับ ช่องค่าตอบแทนที่เว้นว่างจะคิดเป็น 0 บาท
            ข้อมูลนี้ใช้เฉพาะ PDF ฉบับนี้และจะไม่บันทึกลงประวัติพนักงาน
          </p> : <p className="text-slate-600">แก้ไขค่าตอบแทนได้เฉพาะ PDF ฉบับนี้ ช่องค่าตอบแทนเพิ่มเติมที่เว้นว่างจะคิดเป็น 0 บาท</p>}
          <label className="block font-semibold">
            เงินเดือน (บาท)
            <input type="number" required min="0.01" step="0.01" inputMode="decimal"
              value={manualSalary ?? employee.salary ?? ""} onChange={(event) => setManualSalary(event.target.value)}
              placeholder="กรอกเงินเดือน" className="mt-1 w-full rounded-lg border bg-white p-2" />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            {resignationAllowances.map(([field, label]) => (
              <label key={field} className="block text-sm font-semibold">
                {label} (บาท)
                <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00"
                  value={manualAllowances[field] ?? employee[field] ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setManualAllowances((current) => ({ ...current, [field]: value }));
                  }}
                  className="mt-1 w-full rounded-lg border bg-white p-2" />
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="วันที่มีผลลาออก" type="date" value={effective} onChange={setEffective} />
        <Input label="วันทำงานสุดท้าย" type="date" value={lastWorking} onChange={setLastWorking} />
        <div className="relative md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
            <label htmlFor="resignation-manager">หัวหน้างาน (Direct Manager) *</label>
            {allowManualManager && (
              <label className="flex cursor-pointer items-center gap-1">
                <input
                  type="checkbox"
                  checked={manualManager}
                  onChange={(event) => {
                    setManualManager(event.target.checked);
                    setMessage("");
                    managerInput.current?.focus();
                  }}
                />
                กรอกเอง
              </label>
            )}
          </div>
          <input
            id="resignation-manager"
            ref={managerInput}
            maxLength={manualManager ? 120 : undefined}
            aria-required="true"
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (!manualManager && managers.length === 1) selectManager(managers[0]);
            }}
            value={
              manualManager
                ? managerName
                : manager
                  ? (manager.label ?? `${manager.employeeCode} - ${manager.name}`)
                  : managerQuery
            }
            onChange={(event) => {
              if (manualManager) {
                setManagerName(event.target.value);
                return;
              }
              setManager(null);
              setManagerHint(event.target.value.trim() ? "กำลังค้นหาหัวหน้างาน…" : "");
              setManagers([]);
              setManagerQuery(event.target.value);
            }}
            placeholder={manualManager ? "ชื่อ-นามสกุลหัวหน้างาน" : "ค้นหารหัสหรือชื่อ"}
            className="mt-1 w-full rounded-lg border p-2"
          />
          <p role="status" className="mt-1 text-xs text-slate-600">
            {manualManager
              ? "ใช้ชื่อนี้ในเอกสารเท่านั้น"
              : manager
                ? "เลือกหัวหน้างานแล้ว"
                : managerHint ||
                  (managers.length === 1
                    ? "คลิกชื่อหรือกด Enter เพื่อเลือก"
                    : "พิมพ์รหัสหรือชื่อ แล้วเลือกหัวหน้างานจากรายการ")}
          </p>
          {!manualManager && !manager && managers.length > 0 && (
            <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border bg-white shadow">
              {managers.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => selectManager(item)}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50"
                >
                  {item.label ?? `${item.employeeCode} - ${item.name}`}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-bold">การพิจารณาการลาออก</p>
        <label className="mr-4 text-sm">
          <input type="radio" checked={compliance === "compliant"} onChange={() => setCompliance("compliant")} />{" "}
          ลาออกถูกต้อง
        </label>
        <label className="text-sm">
          <input
            type="radio"
            checked={compliance === "not_compliant"}
            onChange={() => setCompliance("not_compliant")}
          />{" "}
          ลาออกไม่ตรงตามกำหนด
        </label>
      </div>
      <section>
        <h3 className="mb-2 font-bold">เหตุผลในการลาออก</h3>
        <div className="grid gap-2 md:grid-cols-2">
          {reasons.map(([key, label]) => (
            <label key={key} className="text-sm">
              <input
                type="checkbox"
                checked={selectedReasons.includes(key)}
                onChange={(event) =>
                  setSelectedReasons((current) =>
                    event.target.checked ? [...current, key] : current.filter((item) => item !== key),
                  )
                }
              />{" "}
              {label}
            </label>
          ))}
        </div>
        {selectedReasons.includes("other") && (
          <Input
            label="ระบุเหตุผลอื่น ๆ"
            value={finalPay.otherReason}
            onChange={(value) => updatePay("otherReason", value)}
          />
        )}
        <Input label="ความคิดเห็นเพิ่มเติม" value={comments} onChange={setComments} />
      </section>
      <section>
        <h3 className="mb-2 font-bold">วันลาที่ใช้ล่วงหน้าก่อนลาออก (ถ้ามี)</h3>
        {[1, 2, 3].map((i) => (
          <div key={i} className="grid grid-cols-2 gap-3">
            <Input
              label={`ประเภทการลา ${i}`}
              value={finalPay[`leaveType${i}`]}
              onChange={(value) => updatePay(`leaveType${i}`, value)}
            />
            <Input
              label="จำนวนวัน"
              type="number"
              value={finalPay[`leaveDays${i}`]}
              onChange={(value) => updatePay(`leaveDays${i}`, value)}
            />
          </div>
        ))}
      </section>
      <section>
        <h3 className="mb-2 font-bold">รายการเงินงวดสุดท้าย</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["workingDays", "จำนวนวันทำงาน"],
            ["remainingPublicHolidayDays", "วันหยุดนักขัตฤกษ์คงเหลือ"],
            ["remainingPublicHolidayAmount", "เงินวันหยุดนักขัตฤกษ์"],
            ["remainingAnnualLeaveDays", "วันลาพักร้อนคงเหลือ"],
            ["remainingAnnualLeaveAmount", "เงินวันลาพักร้อน"],
            ["remainingOvertimeDays", "จำนวน OT คงเหลือ"],
            ["remainingOvertimeAmount", "เงิน OT คงเหลือ"],
            ["otherRemainingDays", "วันอื่น ๆ คงเหลือ"],
            ["otherRemainingAmount", "เงินวันอื่น ๆ"],
            ["otherIncomeDescription", "ระบุรายได้อื่น"],
            ["otherIncomeAmount", "รายได้อื่น"],
            ["uniformQuantity", "จำนวนชุด"],
            ["uniformDeduction", "หักค่า Uniform"],
            ["dormitoryFee", "ค่าหอพัก"],
            ["socialSecurityContribution", "ประกันสังคม"],
            ["outstandingLoan", "เงินกู้คงค้าง"],
            ["otherPendingDescription", "ระบุรายการหักอื่น"],
            ["otherPendingAmount", "รายการหักอื่นๆ"],
          ].map(([key, label]) => (
            <Input
              key={key}
              label={label}
              type={key.endsWith("Description") ? "text" : "number"}
              value={finalPay[key]}
              onChange={(value) => updatePay(key, value)}
            />
          ))}
        </div>
      </section>
      <section>
        <h3 className="mb-2 font-bold">Employee Exit Checklist</h3>
        {checklistKeys.map((key, i) => {
          const row = checklist[key] || {};
          const update = (fields: Record<string, string | boolean>) =>
            setChecklist((current) => ({ ...current, [key]: { ...current[key], ...fields } }));
          return (
            <div key={key} className="grid items-center gap-3 py-1 md:grid-cols-3">
              <label className="text-sm">
                <input
                  type="checkbox"
                  checked={!!row.checked}
                  onChange={(event) =>
                    update({
                      checked: event.target.checked,
                      date: event.target.checked ? row.date || formDate : "",
                    })
                  }
                />{" "}
                {checklistLabels[i]}
              </label>
              <Input label="วันที่ดำเนินการ" type="date" value={row.date} onChange={(date) => update({ date })} />
              <Input label="หมายเหตุ" value={row.remark} onChange={(remark) => update({ remark })} />
            </div>
          );
        })}
      </section>
      {!onPreview && message && <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{message}</p>}
      {employee && !hasManager && (
        <button
          type="button"
          className="block text-sm font-semibold text-blue-700 underline"
          onClick={() => managerInput.current?.focus()}
        >
          {manualManager ? "กรอกชื่อหัวหน้างานก่อนสร้าง PDF" : "เลือกหัวหน้างานก่อนสร้าง PDF"}
        </button>
      )}
      {onPreview ? (
        <PdfPreviewActions busy={busy} disabled={!employee} message={message}
          hint={!employee ? "กำลังโหลดข้อมูลพนักงาน…" : undefined} />
      ) : <button
        disabled={busy || !employee}
        className="rounded-lg bg-rose-600 px-4 py-2 font-bold text-white disabled:opacity-50"
      >
        {busy ? "กำลังสร้าง PDF..." : "สร้าง Resignation Form"}
      </button>}
    </form>
  );
}

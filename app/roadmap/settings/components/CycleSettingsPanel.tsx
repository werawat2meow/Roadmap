"use client";

import { useEffect, useState } from "react";

type CycleSettingsForm = {
  nomination_alert_start_day: number;
  nomination_alert_end_day: number;
  nomination_start_day: number;
  nomination_end_day: number;
  hr_prepare_deadline_day: number;
  evaluation_alert_start_day: number;
  evaluation_alert_end_day: number;
  manager_lock_day: number;
};

type ManagerOption = {
  id: string;
  employeeCode: string;
  name: string;
};

type SubmissionException = {
  id: string;
  manager_id: string;
  expires_at: string;
  reason: string;
  status: string;
  isActive?: boolean;
  employees?: {
    employee_code?: string;
    first_name_th?: string;
    last_name_th?: string;
  } | null;
};

const defaultForm: CycleSettingsForm = {
  nomination_alert_start_day: 26,
  nomination_alert_end_day: 27,
  nomination_start_day: 26,
  nomination_end_day: 28,
  hr_prepare_deadline_day: 2,
  evaluation_alert_start_day: 6,
  evaluation_alert_end_day: 7,
  manager_lock_day: 9,
};

const fields: {
  key: keyof CycleSettingsForm;
  label: string;
  help: string;
}[] = [
  {
    key: "nomination_alert_start_day",
    label: "เริ่มแจ้งเตือนขอรายชื่อ",
    help: "วันที่ HR เริ่มส่งแจ้งเตือนให้หัวหน้าเสนอรายชื่อ",
  },
  {
    key: "nomination_alert_end_day",
    label: "สิ้นสุดแจ้งเตือนขอรายชื่อ",
    help: "วันสุดท้ายของช่วงแจ้งเตือนให้เสนอรายชื่อ",
  },
  {
    key: "nomination_start_day",
    label: "เริ่มเสนอรายชื่อ",
    help: "วันที่หัวหน้าเริ่มส่งรายชื่อกลับมาให้ HR ได้",
  },
  {
    key: "nomination_end_day",
    label: "สิ้นสุดเสนอรายชื่อ",
    help: "วันสุดท้ายที่หัวหน้าส่งรายชื่อกลับมาให้ HR ได้",
  },
  {
    key: "hr_prepare_deadline_day",
    label: "HR เตรียมฟอร์มภายในวันที่",
    help: "กำหนดวันที่ HR ต้องออกใบประเมินให้เสร็จ",
  },
  {
    key: "evaluation_alert_start_day",
    label: "เริ่มแจ้งเตือนลงคะแนน",
    help: "วันที่เริ่มแจ้งเตือนให้หัวหน้าเข้ามาลงคะแนน",
  },
  {
    key: "evaluation_alert_end_day",
    label: "สิ้นสุดแจ้งเตือนลงคะแนน",
    help: "วันสุดท้ายของช่วงแจ้งเตือนให้ลงคะแนน",
  },
  {
    key: "manager_lock_day",
    label: "ปิดรับลงคะแนนตั้งแต่วันที่",
    help: "ตั้งแต่วันนี้เป็นต้นไป หัวหน้าจะไม่สามารถ submit คะแนนรอบเดือนนี้ได้",
  },
];

export default function CycleSettingsPanel() {
  const [form, setForm] = useState<CycleSettingsForm>(defaultForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [managerSearch, setManagerSearch] = useState("");
  const [submissionExceptions, setSubmissionExceptions] = useState<
    SubmissionException[]
  >([]);
  const [exceptionManagerId, setExceptionManagerId] = useState("");
  const [exceptionExpiresAt, setExceptionExpiresAt] = useState("");
  const [exceptionReason, setExceptionReason] = useState("");
  const [exceptionSaving, setExceptionSaving] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch("/roadmap/api/settings/cycle");
        const json = await res.json();

        if (res.ok && json.success && json.data) {
          setForm({
            nomination_alert_start_day:
              json.data.nomination_alert_start_day ?? 26,
            nomination_alert_end_day: json.data.nomination_alert_end_day ?? 27,
            nomination_start_day: json.data.nomination_start_day ?? 26,
            nomination_end_day: json.data.nomination_end_day ?? 28,
            hr_prepare_deadline_day: json.data.hr_prepare_deadline_day ?? 2,
            evaluation_alert_start_day:
              json.data.evaluation_alert_start_day ?? 6,
            evaluation_alert_end_day: json.data.evaluation_alert_end_day ?? 7,
            manager_lock_day: json.data.manager_lock_day ?? 9,
          });
        }
      } catch (error) {
        console.error("Load cycle settings failed:", error);
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  useEffect(() => {
    async function loadSubmissionExceptions() {
      try {
        const [employeesRes, userAccessRes, exceptionsRes] = await Promise.all([
          fetch("/roadmap/api/employees"),
          fetch("/roadmap/api/user-access"),
          fetch("/roadmap/api/settings/cycle/exceptions"),
        ]);
        const employeesJson = await employeesRes.json();
        const userAccessJson = await userAccessRes.json();
        const exceptionsJson = await exceptionsRes.json();

        if (
          employeesRes.ok &&
          employeesJson.success &&
          userAccessRes.ok &&
          userAccessJson.success
        ) {
          const employeeById = new Map<string, { employeeCode?: string }>(
            (employeesJson.data || []).map(
              (employee: any): [string, { employeeCode?: string }] => [
                employee.id,
                employee,
              ],
            ),
          );
          setManagers(
            (userAccessJson.data || [])
              .filter(
                (user: any) => user.role === "Manager" && user.employee_id,
              )
              .map((user: any) => ({
                id: user.employee_id,
                employeeCode:
                  employeeById.get(user.employee_id)?.employeeCode || "",
                name: user.name,
              })),
          );
        }
        if (exceptionsRes.ok && exceptionsJson.success) {
          setSubmissionExceptions(exceptionsJson.data || []);
        }
      } catch (error) {
        console.error("Load submission exceptions failed:", error);
      }
    }

    loadSubmissionExceptions();
  }, []);

  const updateField = (key: keyof CycleSettingsForm, value: number) => {
    const safeValue = Math.min(Math.max(value || 1, 1), 31);
    setForm((prev) => ({ ...prev, [key]: safeValue }));
  };

  const handleSave = async () => {
    setSaving(true);

    try {
      const res = await fetch("/roadmap/api/settings/cycle", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const json = await res.json();

      if (!res.ok || !json.success) {
        window.alert(json.error || "บันทึกการตั้งค่าวันที่ไม่สำเร็จ");
        return;
      }

      window.alert("บันทึกการตั้งค่าวันที่เรียบร้อยแล้ว");
    } catch (error) {
      console.error("Save cycle settings failed:", error);
      window.alert("บันทึกการตั้งค่าวันที่ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubmissionException = async () => {
    if (!exceptionManagerId || !exceptionExpiresAt || !exceptionReason.trim()) {
      window.alert("กรุณาระบุหัวหน้า วันหมดเขต และเหตุผล");
      return;
    }

    setExceptionSaving(true);
    try {
      const res = await fetch("/roadmap/api/settings/cycle/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          managerId: exceptionManagerId,
          expiresAt: exceptionExpiresAt,
          reason: exceptionReason.trim(),
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        window.alert(json.error || "เพิ่มสิทธิ์กรณีพิเศษไม่สำเร็จ");
        return;
      }

      setSubmissionExceptions((current) => [json.data, ...current]);
      setExceptionManagerId("");
      setExceptionExpiresAt("");
      setExceptionReason("");
      window.alert("เพิ่มสิทธิ์ส่งคะแนนกรณีพิเศษเรียบร้อยแล้ว");
    } catch (error) {
      console.error("Create submission exception failed:", error);
      window.alert("เพิ่มสิทธิ์กรณีพิเศษไม่สำเร็จ");
    } finally {
      setExceptionSaving(false);
    }
  };

  const handleRevokeSubmissionException = async (id: string) => {
    const res = await fetch("/roadmap/api/settings/cycle/exceptions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const json = await res.json();

    if (!res.ok || !json.success) {
      window.alert(json.error || "ยกเลิกสิทธิ์กรณีพิเศษไม่สำเร็จ");
      return;
    }

    setSubmissionExceptions((current) =>
      current.map((item) =>
        item.id === id ? { ...item, status: "revoked", isActive: false } : item,
      ),
    );
  };

  const visibleManagers = managers.filter((manager) => {
    const keyword = managerSearch.trim().toLowerCase();
    if (!keyword) return true;
    return `${manager.employeeCode} ${manager.name}`
      .toLowerCase()
      .includes(keyword);
  });

  if (loading) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        กำลังโหลดการตั้งค่าวันที่...
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5">
        <h2 className="text-xl font-bold text-slate-900">
          ตั้งค่ารอบ Roadmap
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          กำหนดวันที่แจ้งเตือน เสนอรายชื่อ ลงคะแนน และปิดรับคะแนน
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {fields.map((field) => (
          <label
            key={field.key}
            className="rounded-2xl border border-slate-100 bg-slate-50/60 p-4"
          >
            <span className="text-sm font-bold text-slate-800">
              {field.label}
            </span>
            <p className="mt-1 text-xs text-slate-500">{field.help}</p>

            <input
              type="number"
              min={1}
              max={31}
              value={form[field.key]}
              onChange={(event) =>
                updateField(field.key, Number(event.target.value))
              } 
              className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
            />
          </label>
        ))}
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="cursor-pointer rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-100 transition-all duration-200 hover:from-emerald-600 hover:to-green-700 hover:shadow-lg hover:shadow-emerald-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:from-gray-400 disabled:to-gray-500 disabled:opacity-60 disabled:shadow-none"
        >
          {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
        </button>
      </div>

      <div className="mt-8 rounded-3xl border border-amber-200 bg-amber-50/50 p-6">
        <div className="mb-5">
          <h2 className="text-xl font-bold text-slate-900">
            สิทธิ์ส่งคะแนนกรณีพิเศษ
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            เปิดให้หัวหน้าที่ส่งล่าช้าสามารถ Submit ได้เฉพาะ Performance, Promote และ Progression ไม่รวม Probation
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <label className="text-sm font-semibold text-slate-800">
            เลือกหัวหน้า / ผู้ประเมิน
            <input
              type="search"
              value={managerSearch}
              onChange={(event) => setManagerSearch(event.target.value)}
              placeholder="ค้นหาชื่อหรือรหัสพนักงาน"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
            />
            <select
              value={exceptionManagerId}
              onChange={(event) => setExceptionManagerId(event.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
            >
              <option value="">เลือกหัวหน้า</option>
              {visibleManagers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.employeeCode ? `${manager.employeeCode} - ` : ""}
                  {manager.name}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm font-semibold text-slate-800">
            อนุญาตถึงวันที่
            <input
              type="date"
              value={exceptionExpiresAt}
              onChange={(event) => setExceptionExpiresAt(event.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="text-sm font-semibold text-slate-800">
            เหตุผล
            <input
              type="text"
              value={exceptionReason}
              onChange={(event) => setExceptionReason(event.target.value)}
              placeholder="เช่น ได้รับรายชื่อล่าช้า"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={handleAddSubmissionException}
            disabled={exceptionSaving}
            className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-amber-600 hover:to-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exceptionSaving ? "กำลังบันทึก..." : "เพิ่มสิทธิ์กรณีพิเศษ"}
          </button>
        </div>

        <div className="mt-5 space-y-2">
          {submissionExceptions.length === 0 ? (
            <p className="rounded-xl bg-white p-4 text-sm text-slate-500">
              ยังไม่มีสิทธิ์ส่งคะแนนกรณีพิเศษ
            </p>
          ) : (
            submissionExceptions.map((item) => {
              const employee = item.employees;
              const employeeName = employee
                ? `${employee.first_name_th || ""} ${employee.last_name_th || ""}`.trim()
                : "ไม่พบชื่อหัวหน้า";
              const expiresAt = new Date(item.expires_at).toLocaleDateString(
                "th-TH",
              );
              const active = item.status === "active" && item.isActive !== false;

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl bg-white p-4 text-sm shadow-sm md:flex-row md:items-center md:justify-between"
                >
                  <div>
                    <p className="font-bold text-slate-800">{employeeName}</p>
                    <p className="mt-1 text-slate-600">
                      ใช้ได้ถึง {expiresAt} · {item.reason}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      ประเภท: Performance / Promote / Progression
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        active
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {active ? "ใช้งานอยู่" : "ปิดแล้ว"}
                    </span>
                    {active && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSubmissionException(item.id)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                      >
                        ปิดสิทธิ์
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

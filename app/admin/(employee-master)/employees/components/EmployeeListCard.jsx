"use client";

import { useState } from "react";

import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileBadge,
  FilePenLine,
  FileText,
  HandCoins,
  IdCard,
  NotebookPen,
  Pencil,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import DeleteConfirm from "@/app/admin/(employee-master)/components/master/DeleteConfirm";
import EmployeeFormModal from "./EmployeeFormModal";

const PAGE_SIZE = 10;

const employeeForms = [
  {
    key: "income_certificate",
    title: "แบบฟอร์มรับรองเงินเดือน",
    description: "ออกแบบและจัดทำสัญญาจ้าง",
    icon: FileText,
    tone: "from-emerald-500 to-teal-600",
  },
  {
    key: "employment-certificate",
    title: "แบบฟอร์มแจ้งสวัสดิการ",
    description: "ออกหนังสือรับรองข้อมูลพนักงาน",
    icon: FileBadge,
    tone: "from-sky-500 to-blue-600",
  },
  {
    key: "internal_management_authority",
    title: "แบบฟอร์มแจ้งอำนาจการบริหารงาน",
    description: "สร้างเอกสารรับรองเงินเดือน",
    icon: HandCoins,
    tone: "from-violet-500 to-indigo-600",
  },
  {
    key: "orientation_acknowledgement",
    title: "แบบฟอร์มรับทราบการปฐมนิเทศน์",
    description: "จัดทำเอกสารแจ้งเตือนพนักงาน",
    icon: ShieldCheck,
    tone: "from-rose-500 to-red-600",
  },
  {
    key: "employment-clearance",
    title: "แบบฟอร์มผ่านงาน",
    description: "จัดทำเอกสารรับรองการผ่านงาน",
    icon: FileBadge,
    tone: "from-blue-500 to-indigo-600",
  },
      {
    key: "asset-return",
    title: "แบบฟอร์มการรับ - คืนทรัพย์สิน",
    description: "จัดทำเอกสารส่งมอบงานก่อนพ้นสภาพ",
    icon: ClipboardCheck,
    tone: "from-slate-500 to-slate-700",
  },
  {
    key: "resignation",
    title: "แบบฟอร์มแจ้งลาออก",
    description: "จัดทำเอกสารแจ้งลาออก",
    icon: FilePenLine,
    tone: "from-orange-500 to-red-600",
  },
  {
    key: "resignation-interview",
    title: "แบบฟอร์มสัมภาษณ์การลาออก",
    description: "จัดทำแบบฟอร์มสัมภาษณ์พนักงานก่อนลาออก",
    icon: UserRound,
    tone: "from-amber-500 to-orange-600",
  },
  {
    key: "business_agreement_letter",
    title: "หนังสือแนบท้ายสัญญาข้อตกลงในการปกป้องธุรกิจ",
    description: "เปิดแบบฟอร์มประเมินทดลองงาน",
    icon: ClipboardCheck,
    tone: "from-orange-500 to-amber-600",
  },
  {
    key: "salary-adjustment",
    title: "หนังสือแนบท้ายใบอนุญาติทำงานต่างชาติ",
    description: "จัดทำเอกสารปรับค่าตอบแทน",
    icon: BadgeCheck,
    tone: "from-cyan-500 to-blue-600",
  },
  {
    key: "driving_accident",
    title: "หนังสือแนบท้ายอุบัติเหตุในการขับรถ",
    description: "รวบรวมข้อมูลประจำตัวพนักงาน",
    icon: IdCard,
    tone: "from-fuchsia-500 to-pink-600",
  },
  {
    key: "restaurant_staff_trip",
    title: "หนังสือแบบฟอร์ม ทริปพนักงาน",
    description: "จัดทำแบบฟอร์มคำขอลา",
    icon: NotebookPen,
    tone: "from-lime-500 to-green-600",
  },
];

function employeeName(employee) {
  return (
    [employee.first_name_th, employee.middle_name_th, employee.last_name_th]
      .filter(Boolean)
      .join(" ") ||
    [employee.first_name_en, employee.last_name_en].filter(Boolean).join(" ") ||
    "ไม่ระบุชื่อ"
  );
}

export default function EmployeeListCard({
  employees,
  loading,
  page,
  total,
  canEdit,
  canDelete,
  deletingId,
  onPageChange,
  onEdit,
  onDelete,
}) {
  const [formEmployee, setFormEmployee] = useState(null);
  const [selectedFormKey, setSelectedFormKey] = useState(null);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function openEmployeeForm(form) {
    if (["income_certificate", "internal_management_authority", "orientation_acknowledgement", "business_agreement_letter", "driving_accident", "restaurant_staff_trip"].includes(form.key)) {
      setSelectedFormKey(form.key);
      return;
    }
    const attachmentKeys = {
      "employment-certificate": "welfare_notice",
      "warning-letter": "orientation_acknowledgement",
      "probation-evaluation": "business_agreement_letter",
      "salary-adjustment": "foreign_work_permit",
    };
    if (attachmentKeys[form.key] && formEmployee?.id) {
      const params = new URLSearchParams({ employeeId: formEmployee.id, form: attachmentKeys[form.key] });
      window.open(`/api/admin/employee-forms/attachments?${params}`, "_blank", "noopener,noreferrer");
      return;
    }
    if (form.key === "asset-return" && formEmployee?.id) {
      const url = `/admin/employees/forms/asset-return?employeeId=${encodeURIComponent(formEmployee.id)}`;
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    setFormEmployee(null);
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
      <div className="border-b border-slate-100 px-6 py-5">
        <h2 className="text-base font-bold text-slate-900">รายการพนักงาน</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[850px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-6 py-4">พนักงาน</th>
              <th className="px-6 py-4">สังกัด / แผนก</th>
              <th className="px-6 py-4 text-center">ระดับ</th>
              <th className="px-6 py-4 text-center">สถานะ</th>
              <th className="px-6 py-4 text-center">วันที่เริ่มงาน</th>
              <th className="px-6 py-4 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-6 py-16 text-center text-sm text-slate-500"
                >
                  กำลังโหลดรายชื่อพนักงาน...
                </td>
              </tr>
            ) : employees.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-6 py-16 text-center text-sm text-slate-500"
                >
                  ไม่พบข้อมูลพนักงาน
                </td>
              </tr>
            ) : (
              employees.map((employee) => {
                const name = employeeName(employee);
                const account = Array.isArray(employee.user_accounts)
                  ? employee.user_accounts[0]
                  : employee.user_accounts;
                const protectedAccount = account?.roles?.is_system === true;
                const statusCode = String(
                  employee.employee_statuses?.status_code || "",
                ).toUpperCase();
                const isResigned =
                  statusCode === "RESIGNED" || employee.status === "resigned";
                const isProbation =
                  statusCode === "PROBATION" ||
                  employee.probation_status === "probation";
                const statusClass = isResigned
                  ? "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200"
                  : isProbation
                    ? "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200"
                    : "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200";
                return (
                  <tr
                    key={employee.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {employee.employee_photo_url ? (
                          <img
                            src={employee.employee_photo_url}
                            alt=""
                            className="h-10 w-10 shrink-0 rounded-full bg-white object-cover object-top"
                          />
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                            <UserRound size={20} />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-semibold text-slate-900">
                              {name}
                            </div>
                            <button
                              type="button"
                              title="ออกแบบฟอร์ม"
                              onClick={() => setFormEmployee(employee)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-yellow-300 bg-gradient-to-r from-yellow-400 to-amber-500 px-2.5 py-1 text-[11px] font-bold text-black shadow-sm transition hover:-translate-y-0.5 hover:from-yellow-500 hover:to-amber-600"
                            >
                              <FilePenLine size={13} />
                              ออกแบบฟอร์ม
                            </button>
                          </div>
                          {employee.nickname_th && (
                            <div className="text-xs text-slate-500">
                              ชื่อเล่น: {employee.nickname_th}
                            </div>
                          )}
                          <div className="text-xs text-slate-500">
                            {employee.employee_code || "-"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-700">
                      <div>
                        {employee.branches?.branch_name || "ยังไม่ระบุ"}
                      </div>
                      <div className="text-xs text-slate-500">
                        {employee.departments?.department_name || "ยังไม่ระบุ"}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                        {employee.position_levels?.level_code || "-"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}
                      >
                        {employee.employee_statuses?.status_name ||
                          employee.status ||
                          "-"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center text-sm text-slate-700">
                      {employee.start_work_date || "-"}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        {canEdit && (
                          <button
                            type="button"
                            title="แก้ไข"
                            aria-label={`แก้ไข ${name}`}
                            onClick={() => onEdit(employee)}
                            className="cursor-pointer rounded-lg p-2 text-amber-700 hover:bg-amber-50"
                          >
                            <Pencil size={18} />
                          </button>
                        )}
                        {canDelete && !protectedAccount && (
                          <DeleteConfirm
                            title="ลบพนักงาน"
                            description={`ยืนยันการลบพนักงาน ${employee.employee_code} ใช่หรือไม่`}
                            loading={deletingId === employee.id}
                            onConfirm={() => onDelete(employee)}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/30 px-6 py-4">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
          Page {page} of {totalPages}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="หน้าก่อนหน้า"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange(page - 1)}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white p-2 text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label="หน้าถัดไป"
            disabled={page >= totalPages || loading}
            onClick={() => onPageChange(page + 1)}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white p-2 text-slate-500 shadow-sm transition hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      {formEmployee && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-form-title"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute left-1/3 top-1/4 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />
            <div className="absolute bottom-1/4 right-1/3 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl" />
          </div>
          <div className="relative my-4 w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/70 bg-gradient-to-br from-white via-white to-emerald-50/70 shadow-[0_30px_80px_rgba(15,23,42,0.35)]">
            <div className="flex items-start justify-between border-b border-emerald-100/80 bg-gradient-to-r from-white/95 via-white/90 to-emerald-50/80 p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-600">
                  Employee forms
                </p>
                <h2
                  id="employee-form-title"
                  className="mt-1 text-xl font-black text-slate-900"
                >
                  เลือกแบบฟอร์ม
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {nameForFormEmployee(formEmployee)} ·{" "}
                  {formEmployee.employee_code || "-"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormEmployee(null)}
                className="cursor-pointer rounded-xl p-2 text-slate-400 transition hover:bg-white hover:text-slate-700 hover:shadow-sm"
                aria-label="ปิด"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid gap-4 p-6 sm:grid-cols-2">
              {employeeForms.map((form) => {
                const Icon = form.icon;
                return (
                  <button
                    key={form.key}
                    type="button"
                    disabled={form.key === "internal_management_authority" && !/^P?(7|8|9|10)$/i.test(String(formEmployee.position_levels?.level_code || ""))}
                    onClick={() => openEmployeeForm(form)}
                    className={`group relative flex min-h-24 cursor-pointer items-center gap-4 overflow-hidden rounded-full border border-white/70 bg-gradient-to-r ${form.tone} px-5 py-4 text-left text-white shadow-[0_8px_0_rgba(15,23,42,0.16),0_16px_24px_rgba(15,23,42,0.14)] ring-1 ring-white/25 transition duration-150 hover:-translate-y-1 active:translate-y-1 focus:outline-none focus:ring-4 focus:ring-emerald-300/60 disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <span className="pointer-events-none absolute inset-1 rounded-full border border-white/20" />
                    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20 shadow-inner shadow-white/20">
                      <Icon size={22} />
                    </span>
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate text-base font-bold">
                        {form.title}
                      </span>
                      <span className="mt-1 block truncate text-xs text-white/80">
                        {form.description}
                      </span>
                    </span>
                    <span className="relative shrink-0 rounded-full border border-white/25 bg-white/15 px-3 py-2 text-xs font-bold shadow-inner shadow-white/10 transition group-hover:bg-white/25">
                      กดที่นี่ ›
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {selectedFormKey && formEmployee && (
        <EmployeeFormModal employee={formEmployee} formKey={selectedFormKey} onBack={() => setSelectedFormKey(null)} onClose={() => { setSelectedFormKey(null); setFormEmployee(null); }} />
      )}
    </section>
  );
}

function nameForFormEmployee(employee) {
  return employee
    ? [employee.first_name_th, employee.middle_name_th, employee.last_name_th]
        .filter(Boolean)
        .join(" ") ||
        [employee.first_name_en, employee.last_name_en]
          .filter(Boolean)
          .join(" ") ||
        "ไม่ระบุชื่อ"
    : "ไม่ระบุชื่อ";
}

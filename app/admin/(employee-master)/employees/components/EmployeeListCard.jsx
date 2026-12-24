"use client";

import { useState } from "react";
import Image from "next/image";
import EmploymentClearanceDialog from "@/components/employment_clearance/EmploymentClearanceDialog";
import EmploymentContract365Dialog from "@/components/employment_contract_365/EmploymentContract365Dialog";
import EmploymentGuaranteeDialog from "@/components/employment_guarantee/EmploymentGuaranteeDialog";
import DocumentCheckDialog from "@/components/document_check/DocumentCheckDialog";

import {
  BadgeCheck,
  Ban,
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
import { canDelegate } from "@/components/employment_contract_attachments/internal_management_authority/model";
import EmployeeFormModal from "./EmployeeFormModal";

const PAGE_SIZE = 10;

const levelColors = {
  P2: "bg-sky-100 text-sky-800 ring-sky-200",
  P3: "bg-teal-100 text-teal-800 ring-teal-200",
  P4: "bg-lime-100 text-lime-800 ring-lime-200",
  P5: "bg-amber-100 text-amber-900 ring-amber-200",
  P6: "bg-orange-100 text-orange-800 ring-orange-200",
  P7: "bg-rose-100 text-rose-800 ring-rose-200",
  P8: "bg-fuchsia-100 text-fuchsia-800 ring-fuchsia-200",
  P9: "bg-violet-100 text-violet-800 ring-violet-200",
  P10: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  P11: "bg-blue-700 text-white ring-blue-800",
  P12: "bg-purple-800 text-white ring-purple-900",
};

function LevelBadge({ code }) {
  const level = String(code ?? "").trim().toUpperCase();
  const key = /^\d+$/.test(level) ? `P${level}` : level;
  const color = levelColors[key] || "bg-slate-100 text-slate-700 ring-slate-200";
  return (
    <span className={`inline-flex min-w-12 justify-center rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${color}`}>
      {code || "-"}
    </span>
  );
}

const employeeForms = [
  {
    key: "income_certificate",
    shortTitle: "รับรองรายได้",
    title: "แบบฟอร์มรับรองรายได้",
    description: "ออกแบบฟอร์มรับรองรายได้",
    icon: FileText,
    tone: "from-emerald-500 to-teal-600",
  },
  {
    key: "employment-certificate",
    shortTitle: "แจ้งสวัสดิการ",
    title: "แบบฟอร์มแจ้งสวัสดิการ",
    description: "ออกแบบฟอร์มแจ้งสวัสดิการ",
    icon: FileBadge,
    tone: "from-sky-500 to-blue-600",
  },
  {
    key: "internal_management_authority",
    shortTitle: "อำนาจการบริหาร",
    title: "แบบฟอร์มแจ้งอำนาจการบริหารงาน",
    description: "ออกแบบฟอร์มแจ้งอำนาจการบริหารงาน",
    icon: HandCoins,
    tone: "from-violet-500 to-indigo-600",
  },
  {
    key: "orientation_acknowledgement",
    shortTitle: "รับทราบปฐมนิเทศ",
    title: "แบบฟอร์มรับทราบการปฐมนิเทศน์",
    description: "ออกแบบฟอร์มรับทราบการปฐมนิเทศน์",
    icon: ShieldCheck,
    tone: "from-rose-500 to-red-600",
  },
  {
    key: "employment-clearance",
    shortTitle: "รับรองการทำงาน",
    title: "แบบฟอร์มรับรองการทำงาน",
    description: "ออกแบบฟอร์มรับรองการทำงาน",
    icon: FileBadge,
    tone: "from-blue-500 to-indigo-600",
  },
      {
    key: "asset-return",
    shortTitle: "รับ-คืนทรัพย์สิน",
    title: "แบบฟอร์มการรับ - คืนทรัพย์สิน",
    description: "ออกแบบฟอร์มการรับ - คืนทรัพย์สิน",
    icon: ClipboardCheck,
    tone: "from-slate-500 to-slate-700",
  },
  {
    key: "resignation",
    shortTitle: "ฟอร์มลาออก",
    title: "แบบฟอร์มลาออก",
    description: "ออกแบบฟอร์มลาออก",
    icon: FilePenLine,
    tone: "from-orange-500 to-red-600",
  },
  {
    key: "resignation-interview",
    shortTitle: "สัมภาษณ์ลาออก",
    title: "แบบฟอร์มสัมภาษณ์การลาออก",
    description: "ออกแบบฟอร์มสัมภาษณ์การลาออก",
    icon: UserRound,
    tone: "from-amber-500 to-orange-600",
    comingSoon: true,
  },
  {
    key: "business_agreement_letter",
    shortTitle: "แนบท้ายข้อตกลงธุรกิจ",
    title: "หนังสือแนบท้ายสัญญาข้อตกลงในการปกป้องธุรกิจ",
    description: "ออกหนังสือแนบท้ายสัญญาข้อตกลงในการปกป้องธุรกิจ",
    icon: ClipboardCheck,
    tone: "from-orange-500 to-amber-600",
  },
  {
    key: "salary-adjustment",
    shortTitle: "แนบท้ายใบอนุญาต",
    title: "หนังสือแนบท้ายใบอนุญาติทำงานต่างชาติ",
    description: "ออกหนังสือแนบท้ายใบอนุญาติทำงานต่างชาติ",
    icon: BadgeCheck,
    tone: "from-cyan-500 to-blue-600",
  },
  {
    key: "driving_accident",
    shortTitle: "อุบัติเหตุรถยนต์",
    title: "หนังสือแนบท้ายอุบัติเหตุในการขับรถ",
    description: "ออกหนังสือแนบท้ายอุบัติเหตุในการขับรถ",
    icon: IdCard,
    tone: "from-fuchsia-500 to-pink-600",
  },
  {
    key: "restaurant_staff_trip",
    shortTitle: "ทริปพนักงาน",
    title: "หนังสือแบบฟอร์ม ทริปพนักงาน",
    description: "ออกหนังสือแบบฟอร์ม ทริปพนักงาน",
    icon: NotebookPen,
    tone: "from-lime-500 to-green-600",
  },
  {
    key: "employment-contract-119",
    shortTitle: "สัญญาจ้าง 119 วัน",
    title: "สัญญาจ้าง 119 วัน",
    description: "จัดทำสัญญาจ้างระยะเวลา 119 วัน",
    icon: FileText,
    tone: "from-indigo-500 to-violet-600",
  },
  {
    key: "employment-contract-365",
    shortTitle: "สัญญาจ้าง 365 วัน",
    title: "สัญญาจ้าง 365 วัน",
    description: "จัดทำสัญญาจ้างระยะเวลา 365 วัน",
    icon: FileText,
    tone: "from-teal-500 to-cyan-600",
  },
  {
    key: "guarantee-contract",
    shortTitle: "สัญญาค้ำประกัน",
    title: "สัญญาค้ำประกัน",
    description: "จัดทำสัญญาค้ำประกัน",
    icon: FileText,
    tone: "from-slate-900 to-black",
  },
  {
    key: "document-check",
    title: "ตรวจสอบเอกสาร",
    description: "เอกสารพนักงานต่างชาติ",
    icon: ClipboardCheck,
    tone: "from-teal-600 to-emerald-800",
  },
];

function formatStartDate(value) {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T|$)/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value || "-";
}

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
  const [clearanceOpen, setClearanceOpen] = useState(false);
  const [contract365Open, setContract365Open] = useState(false);
  const [guaranteeOpen, setGuaranteeOpen] = useState(false);
  const [documentCheckOpen, setDocumentCheckOpen] = useState(false);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function openEmployeeForm(form) {
    if (form.key === "document-check" && formEmployee?.id) {
      setDocumentCheckOpen(true);
      return;
    }
    if (form.key === "guarantee-contract" && formEmployee?.id) {
      setGuaranteeOpen(true);
      return;
    }
    if (form.key === "employment-clearance" && formEmployee?.id) {
      setClearanceOpen(true);
      return;
    }
    if (form.key === "employment-contract-365" && formEmployee?.id) {
      setContract365Open(true);
      return;
    }
    if (form.comingSoon) return;
    if (["orientation_acknowledgement", "driving_accident", "restaurant_staff_trip"].includes(form.key)) {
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
                          <Image
                            src={employee.employee_photo_url}
                            alt=""
                            width={40}
                            height={40}
                            unoptimized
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
                      <LevelBadge code={employee.position_levels?.level_code} />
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
                      {formatStartDate(employee.start_work_date)}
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
      {clearanceOpen && formEmployee && (
        <EmploymentClearanceDialog
          employeeId={formEmployee.id}
          name={nameForFormEmployee(formEmployee)}
          onClose={() => setClearanceOpen(false)}
        />
      )}
      {contract365Open && formEmployee && (
        <EmploymentContract365Dialog
          employeeId={formEmployee.id}
          name={nameForFormEmployee(formEmployee)}
          onClose={() => setContract365Open(false)}
        />
      )}
      {guaranteeOpen && formEmployee && (
        <EmploymentGuaranteeDialog
          employeeId={formEmployee.id}
          name={nameForFormEmployee(formEmployee)}
          onClose={() => setGuaranteeOpen(false)}
        />
      )}
      {documentCheckOpen && formEmployee && (
        <DocumentCheckDialog
          employeeId={formEmployee.id}
          name={nameForFormEmployee(formEmployee)}
          onClose={() => setDocumentCheckOpen(false)}
        />
      )}
      {formEmployee && !clearanceOpen && !contract365Open && !guaranteeOpen && !documentCheckOpen && (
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
          <div className="relative my-4 w-full max-w-7xl overflow-hidden rounded-[2rem] border border-white/70 bg-gradient-to-br from-white via-white to-emerald-50/70 shadow-[0_30px_80px_rgba(15,23,42,0.35)]">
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
            <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
              {employeeForms.map((form) => {
                const levelRestricted =
                  form.key === "internal_management_authority" &&
                  !canDelegate(String(formEmployee.position_levels?.level_code ?? ""));
                const disabled = form.comingSoon || levelRestricted;
                const Icon = disabled ? Ban : form.icon;
                const standalone = ["resignation", "income_certificate", "business_agreement_letter", "internal_management_authority"].includes(form.key);
                const attachmentKey = {
                  "employment-certificate": "welfare_notice",
                  "salary-adjustment": "foreign_work_permit",
                }[form.key];
                const opensInNewTab = Boolean(attachmentKey) || form.key === "asset-return";
                if (!disabled && formEmployee?.id && (standalone || form.key === "employment-contract-119" || opensInNewTab)) {
                  const params = new URLSearchParams({ employeeId: formEmployee.id });
                  if (standalone) params.set("kind", form.key);
                  const href = attachmentKey
                    ? `/api/admin/employee-forms/attachments?${new URLSearchParams({ employeeId: formEmployee.id, form: attachmentKey })}`
                    : form.key === "asset-return"
                      ? `/admin/employees/forms/asset-return?employeeId=${encodeURIComponent(formEmployee.id)}`
                      : `/admin/employees/forms/${standalone ? "document" : "contract-119"}?${params}`;
                  return (
                    <a
                      key={form.key}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={form.title}
                      className={`group relative flex min-h-24 items-center gap-2 rounded-full border border-white/70 bg-gradient-to-r ${form.tone} px-3 py-4 text-left !text-white shadow-[0_8px_0_rgba(15,23,42,0.16),0_16px_24px_rgba(15,23,42,0.14)] ring-1 ring-white/25 transition duration-150 focus:outline-none focus:ring-4 focus:ring-emerald-300/60 cursor-pointer hover:-translate-y-1 active:translate-y-1`}
                    >
                      <span className="pointer-events-none absolute inset-1 rounded-full border border-white/20" />
                      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 shadow-inner shadow-white/20">
                        <Icon size={19} />
                      </span>
                      <span className="relative min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold !text-white">{form.shortTitle || form.title}</span>
                        <span className="mt-0.5 block truncate text-[11px] !text-white/80">{form.description}</span>
                      </span>
                      <span className="relative shrink-0 rounded-full border border-white/25 bg-white/15 px-3 py-2 text-xs font-bold !text-white shadow-inner shadow-white/10 transition group-hover:bg-white/25">
                        กดที่นี่ ›
                      </span>
                    </a>
                  );
                }
                return (
                  <button
                    key={form.key}
                    type="button"
                    disabled={disabled}
                    onClick={() => openEmployeeForm(form)}
                    title={levelRestricted ? "ออกเอกสารได้เฉพาะพนักงาน P7–P10" : form.title}
                    className={`group relative flex min-h-24 items-center gap-2 overflow-hidden rounded-full border border-white/70 bg-gradient-to-r ${levelRestricted ? "from-slate-500 to-slate-600" : form.tone} px-3 py-4 text-left text-white enabled:shadow-[0_8px_0_rgba(15,23,42,0.16),0_16px_24px_rgba(15,23,42,0.14)] ${form.comingSoon ? "opacity-60" : ""} ring-1 ring-white/25 transition duration-150 focus:outline-none focus:ring-4 focus:ring-emerald-300/60 ${disabled ? "cursor-not-allowed" : "cursor-pointer hover:-translate-y-1 active:translate-y-1"}`}
                  >
                    <span className="pointer-events-none absolute inset-1 rounded-full border border-white/20" />
                    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 shadow-inner shadow-white/20">
                      <Icon size={19} />
                    </span>
                    <span className="relative min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">
                        {form.shortTitle || form.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-white/80">
                        {levelRestricted ? "เฉพาะระดับ P7–P10" : form.description}
                      </span>
                    </span>
                    <span className={`relative shrink-0 rounded-full border border-white/25 bg-white/15 px-3 py-2 text-xs font-bold shadow-inner shadow-white/10 ${disabled ? "" : "transition group-hover:bg-white/25"}`}>
                      {levelRestricted ? "ไม่มีสิทธิ์" : form.comingSoon ? "เร็ว ๆ นี้" : "กดที่นี่ ›"}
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

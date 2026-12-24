"use client";

import {
  useEffect,
  useState,
  useRef,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { DatePicker, Select } from "antd";
import {
  ProvinceSelect,
  DistrictSelect,
  SubDistrictSelect,
} from "@/app/components/selectors/location";
import dayjs from "dayjs";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Save,
  Trash2,
  UploadCloud,
  UserPlus,
} from "lucide-react";

type Item = Record<string, any>;
type Lists = Record<string, Item[]>;

function formatThaiCitizenId(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 13);
  return [
    digits.slice(0, 1),
    digits.slice(1, 5),
    digits.slice(5, 10),
    digits.slice(10, 12),
    digits.slice(12, 13),
  ]
    .filter(Boolean)
    .join("-");
}
const paths: Record<string, string> = {
  employeeStatuses: "employee-statuses",
  branches: "branches",
  departments: "departments",
  divisions: "divisions",
  units: "units",
  positions: "positions",
  levels: "position-levels",
  titles: "titles",
  genders: "genders",
  nationalities: "nationalities",
  salaryComponents: "salary-components",
  banks: "banks",
  employees: "employees",
};
const initial = {
  employee_code: "",
  employee_status_id: "",
  resignation_date: "",
  resignation_reason: "",
  create_user_account: false,
  first_name_th: "",
  middle_name_th: "",
  last_name_th: "",
  first_name_en: "",
  middle_name_en: "",
  last_name_en: "",
  nickname_th: "",
  title_id: "",
  gender_id: "",
  nationality_id: "",
  birth_date: "",
  citizen_id: "",
  passport_no: "",
  mobile_phone: "",
  line_id: "",
  home_phone: "",
  work_phone: "",
  current_address_no: "",
  current_moo: "",
  current_soi: "",
  current_street: "",
  current_subdistrict: "",
  current_district: "",
  current_province: "",
  current_postcode: "",
  current_province_code: "",
  current_district_code: "",
  current_subdistrict_code: "",
  base_salary: "",
  bank_id: "",
  bank_account_no: "",
  start_work_date: "",
  branch_id: "",
  work_branch_id: "",
  supervisor_employee_id: "",
  department_id: "",
  division_id: "",
  unit_id: "",
  position_id: "",
  new_position_name: "",
  position_level_id: "",
  employee_photo_url: "",
  employee_photo_path: "",
};

type ContractControls = {
  header: React.ReactNode;
  disabled: boolean;
  changed: boolean;
  pendingNumber: boolean;
  proceed: (exporting: boolean) => Promise<void>;
};

export function EmployeeForm({ employeeId, contractExport }: { employeeId?: string; contractExport?: ContractControls }) {
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState("");
  const original = useRef("");
  const originalPay = useRef("");
  const contractMode = Boolean(contractExport);
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [legacyCodes, setLegacyCodes] = useState<string[]>([""]);
  const [compensationComponents, setCompensationComponents] = useState<
    { salary_component_id: string; amount: string }[]
  >([]);
  const [lists, setLists] = useState<Lists>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [createUserAccount, setCreateUserAccount] = useState(false);
  const [hasUserAccount, setHasUserAccount] = useState(false);
  const originalEmployeeCode = useRef("");
  const originalLegacyCodes = useRef<string[]>([]);
  const [initialLogin, setInitialLogin] = useState<{
    username: string;
    temporary_password: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      ...Object.entries(paths).map(async ([key, path]) => {
        if (contractMode && key === "banks") return [key, []] as const;
        const scoped = ["titles", "genders"].includes(key)
          ? ""
          : "&scope_context=ems.employees";
        const statusFilter = key === "employeeStatuses" ? "&status=active" : "";
        const response = await fetch(
          `/api/admin/${path}?all=true${statusFilter}${scoped}`,
        );
        const json = await response.json();
        if (!response.ok || !json.success)
          throw new Error(json.error || `โหลด ${key} ไม่สำเร็จ`);
        let items = Array.isArray(json.data)
          ? json.data
          : json.data?.items || json.items || [];
        // This API paginates even when all=true. Load every page of levels.
        if (key === "levels") {
          const totalPages = json.pagination?.totalPages || 1;
          for (let page = 2; page <= totalPages; page++) {
            const nextResponse = await fetch(
              `/api/admin/${path}?page=${page}${statusFilter}${scoped}`,
            );
            const nextJson = await nextResponse.json();
            if (!nextResponse.ok || !nextJson.success)
              throw new Error(nextJson.error || "โหลด Level P ไม่สำเร็จ");
            items = [...items, ...(nextJson.data || [])];
          }
        }
        return [key, items] as const;
      }),
      ...(employeeId
        ? [
            fetch(
              `/api/admin/employees/simple/${encodeURIComponent(employeeId)}`,
            ).then(async (response) => {
              const json = await response.json();
              if (!response.ok || !json.success)
                throw new Error(json.error || "โหลดข้อมูลพนักงานไม่สำเร็จ");
              return json.data;
            }),
          ]
        : []),
    ])
      .then((entries) => {
        if (!active) return;
        setLists(
          Object.fromEntries(
            entries.slice(0, Object.keys(paths).length) as (readonly [
              string,
              Item[],
            ])[],
          ),
        );
        if (employeeId) {
          const data = entries[entries.length - 1] as Item;
          const employeeForm = Object.fromEntries(
              Object.keys(initial).map((key) => [
                key,
                key === "start_work_date"
                  ? (data.employee?.start_work_date ??
                    data.employee?.hire_date ??
                    "")
                  : key === "base_salary"
                    ? String(data.employee?.base_salary ?? "")
                    : (data.employee?.[key] ?? ""),
              ]),
            ) as typeof initial;
          const codes = data.legacy_codes?.length ? data.legacy_codes : [""];
          const pay = (data.compensation_components || []).map((item: Item) => ({
              salary_component_id: String(item.salary_component_id || ""),
              amount: String(item.amount ?? ""),
            }));
          setForm(employeeForm);
          setLegacyCodes(codes);
          setCompensationComponents(pay);
          original.current = JSON.stringify([employeeForm, codes, pay]);
          originalPay.current = JSON.stringify([employeeForm.base_salary, pay]);
          setLoaded(true);
          originalEmployeeCode.current = String(
            data.employee?.employee_code ?? "",
          );
          originalLegacyCodes.current = data.legacy_codes || [];
          setHasUserAccount(Boolean(data.has_user_account));
        }
      })
      .catch((reason) => {
        if (active) setError(reason.message || "โหลดข้อมูลไม่สำเร็จ");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [employeeId, contractMode]);

  const departments = lists.departments || [];
  const divisions = lists.divisions || [];
  const units = lists.units || [];
  const supervisorOptions = (lists.employees || [])
    .filter((item) => String(item.id) !== String(employeeId || ""))
    .map((item) => ({
      value: String(item.id),
      label: [item.first_name_th, item.last_name_th]
        .filter(Boolean)
        .join(" ") || [item.first_name_en, item.last_name_en].filter(Boolean).join(" "),
    }));
  const levels = (lists.levels || []).filter((item: Item) =>
    /^P\d+$/i.test(item.level_code || ""),
  );
  const banks = lists.banks || [];
  const salaryComponents = lists.salaryComponents || [];
  const employeeStatusOptions = [
    ["PROBATION", "พนักงานทดลองงาน"],
    ["ACTIVE", "พนักงานประจำ"],
    ["RESIGNED", "ลาออกแล้ว"],
  ]
    .map(([code, label]) => ({
      code,
      label,
      item: (lists.employeeStatuses || []).find(
        (status) => String(status.status_code || "").toUpperCase() === code,
      ),
    }))
    .filter((option) => option.item?.id);

  const employeeTitleOptions = (lists.titles || []).filter((item) => {
    const titleText =
      `${item.title_name_th || ""} ${item.title_name_en || ""}`.toLocaleLowerCase();
    return (
      !titleText.includes("เด็กหญิง") &&
      !titleText.includes("เด็กชาย") &&
      !titleText.includes("miss") &&
      !titleText.includes("master")
    );
  });

  function change(name: keyof typeof initial, value: string) {
    setForm((old) => ({
      ...old,
      [name]: value,
      ...(name === "position_id" ? { new_position_name: "" } : {}),
    }));
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setInitialLogin(null);
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", file);
      const response = await fetch("/api/admin/employees/upload-photo", {
        method: "POST",
        body: data,
      });
      const json = await response.json();
      if (!response.ok || !json.success)
        throw new Error(json.error || "อัปโหลดรูปไม่สำเร็จ");
      setForm((old) => ({
        ...old,
        employee_photo_url: json.url,
        employee_photo_path: json.path,
      }));
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "อัปโหลดรูปไม่สำเร็จ",
      );
    } finally {
      setUploading(false);
    }
  }

  const snapshot = contractExport ? JSON.stringify([form, legacyCodes, compensationComponents]) : "";
  const changed = snapshot !== original.current;
  const dirty = changed || contractExport?.changed;
  const paySnapshot = JSON.stringify([form.base_salary, compensationComponents]);
  const submitPay = !contractMode || originalPay.current !== paySnapshot;
  async function save(event: FormEvent) {
    event.preventDefault();
    const exporting = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "export";
    if (contractExport) {
      if (!loaded || saving || uploading || contractExport.disabled) return;
      if (dirty && !window.confirm("การบันทึกจะอัปเดตข้อมูลที่แก้ไขใน Data Center และมีผลกับระบบอื่นที่ใช้ข้อมูลนี้" +
        (exporting ? " ข้อมูลพนักงานจะบันทึกก่อนเปิดหน้าต่าง Export ส่วนเลขสัญญาจะบันทึกเมื่อยืนยัน Export" : "") +
        " ยืนยันหรือไม่?")) return;
      setSaved("");
    }
    setError("");
    setSaving(true);
    let employeeSaved = false;
    try {
      if (contractExport && !changed) {
        await contractExport.proceed(exporting);
        if (!exporting) setSaved(snapshot);
        return;
      }
      const saveEmployee = (confirmDuplicateName?: string) => fetch(
        employeeId
          ? `/api/admin/employees/simple/${encodeURIComponent(employeeId)}`
          : "/api/admin/employees/simple",
        {
          method: employeeId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...form,
            confirmDuplicateName,
            work_branch_id: form.work_branch_id || form.branch_id,
            ...(contractMode ? { contract_119: true, employee_code: undefined } : {}),
            middle_name_th: contractMode ? form.middle_name_th : undefined,
            middle_name_en: contractMode ? form.middle_name_en : undefined,
            work_phone: contractMode ? form.work_phone : undefined,
            base_salary: submitPay ? form.base_salary : undefined,
            create_user_account: createUserAccount,
            legacy_codes: contractMode ? undefined : legacyCodes
              .map((value) => value.trim())
              .filter(Boolean),
            compensation_components: !submitPay ? undefined : compensationComponents
              .filter((item) => item.salary_component_id && item.amount !== "")
              .map((item) => ({
                salary_component_id: item.salary_component_id,
                amount: item.amount,
              })),
          }),
        },
      );
      let response = await saveEmployee();
      let json = await response.json();
      if (response.status === 409 && json.code === "DUPLICATE_EMPLOYEE_NAME") {
        const { default: Swal } = await import("sweetalert2");
        const result = await Swal.fire({
          icon: "warning",
          titleText: json.error,
          text: [form.first_name_th + " " + form.last_name_th, ...json.details,
            "กรุณาตรวจสอบข้อมูลเดิมก่อนบันทึก"].join("\n"),
          showCancelButton: true,
          focusCancel: true,
          cancelButtonText: "กลับไปตรวจสอบ",
          confirmButtonText: "ยืนยันว่าเป็นคนละคนและบันทึกต่อ",
          buttonsStyling: false,
          customClass: {
            htmlContainer: "whitespace-pre-line",
            actions: "gap-3",
            confirmButton: "cursor-pointer rounded-xl bg-gradient-to-r from-emerald-600 to-green-800 px-4 py-3 font-semibold text-white shadow-md hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700",
            cancelButton: "cursor-pointer rounded-xl bg-gradient-to-r from-rose-600 to-red-800 px-4 py-3 font-semibold text-white shadow-md hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700",
          },
        });
        if (!result.isConfirmed) return;
        response = await saveEmployee(json.confirmation);
        json = await response.json();
      }
      if (!response.ok || !json.success)
        throw new Error(json.error || "บันทึกไม่สำเร็จ");
      if (contractExport) {
        original.current = snapshot;
        originalPay.current = paySnapshot;
        employeeSaved = true;
        await contractExport.proceed(exporting);
        setSaved(snapshot);
        return;
      }
      if (json.data?.initial_login) {
        setInitialLogin(json.data.initial_login);
        return;
      }
      router.push("/admin/employees/list");
      router.refresh();
    } catch (reason) {
      setError((employeeSaved ? "บันทึกข้อมูลพนักงานแล้ว แต่ยังไม่ได้บันทึกเลขสัญญา · " : "") +
        (reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  const input = (
    label: string,
    name: keyof typeof initial,
    required = false,
    type = "text",
    disabled = false,
  ) => (
    <label className="block text-sm font-semibold text-slate-900">
      {label}
      {required && <span className="text-red-500"> *</span>}
      <input
        type={type}
        required={required}
        disabled={disabled}
        value={String(form[name] ?? "")}
        onChange={(event) => change(name, event.target.value)}
        className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
      />
    </label>
  );
  const dateInput = (
    label: string,
    name: keyof typeof initial,
    required = false,
  ) => (
    <label className="block text-sm font-semibold text-slate-900">
      {label}
      {required && <span className="text-red-500"> *</span>}
      <DatePicker
        required={required}
        format="DD/MM/YYYY"
        value={form[name] ? dayjs(String(form[name])) : null}
        onChange={(value) =>
          change(name, value ? value.format("YYYY-MM-DD") : "")
        }
        className="!mt-2 !h-12 !w-full !rounded-xl !border-slate-300 !bg-white !px-4 text-base text-slate-950 shadow-none hover:!border-emerald-500 focus-within:!border-emerald-500 focus-within:!shadow-[0_0_0_2px_rgba(209,250,229,1)]"
        placeholder="DD/MM/YYYY"
      />
    </label>
  );
  const select = (
    label: string,
    name: keyof typeof initial,
    items: Item[],
    key: string,
    required = false,
    onValueChange?: (value: string) => void,
  ) => {
    const selectedValue =
      name === "work_branch_id"
        ? String(form.work_branch_id || form.branch_id || "")
        : String(form[name] ?? "");

    if (name === "work_branch_id") {
      const options = [
        ...(form.work_branch_id &&
        !items.some((item) => item.id === form.work_branch_id)
          ? [
              {
                value: form.work_branch_id,
                label: "สถานที่เดิม (อยู่นอกตัวเลือก)",
                disabled: true,
              },
            ]
          : []),
        ...items.map((item) => ({
          value: item.id,
          label: String(item[key] || item.level_name || item.level_code || ""),
        })),
      ];

      return (
        <label className="block text-sm font-semibold text-slate-900">
          {label}
          {required && <span className="text-red-500"> *</span>}
          <Select
            showSearch
            allowClear
            value={selectedValue || undefined}
            placeholder="ตามสังกัด"
            optionFilterProp="label"
            filterOption={(input, option) =>
              String(option?.label || "")
                .toLowerCase()
                .includes(input.toLowerCase())
            }
            onChange={(value) => {
              const nextValue = value || "";
              change(name, nextValue);
              onValueChange?.(nextValue);
            }}
            options={options}
            size="large"
            className="!mt-2 !h-12 !w-full"
            style={{ width: "100%", height: "48px" }}
          />
        </label>
      );
    }

    return (
      <label className="block text-sm font-semibold text-slate-900">
        {label}
        {required && <span className="text-red-500"> *</span>}
        <select
          required={required}
          value={selectedValue}
          onChange={(event) => {
            const value = event.target.value;
            change(name, value);
            onValueChange?.(value);
          }}
          className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
        >
          <option value="">{"เลือก" + label}</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {String(item[key] || item.level_name || item.level_code || "")}
            </option>
          ))}
        </select>
      </label>
    );
  };

  return (
    <main className="min-h-screen bg-[#F9F5F2] px-4 py-8 text-slate-950 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <button
          type="button"
          onClick={() => router.push("/admin/employees/list")}
          className="mb-5 flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950"
        >
          <ArrowLeft size={18} /> กลับไปรายชื่อพนักงาน
        </button>
        <div className="mb-6 flex items-center gap-3">
          <span className="rounded-2xl bg-emerald-100 p-3 text-emerald-700">
            <UserPlus size={26} />
          </span>
          <div>
            <h1 className="text-2xl font-bold">
              {contractExport ? "สัญญาจ้าง 119 วัน" : employeeId ? "แก้ไขข้อมูลพนักงาน" : "เพิ่มพนักงาน"}
            </h1>
            <p className="text-sm text-slate-500">
              {contractExport ? "ตรวจสอบข้อมูลพนักงาน แล้วกด Export PDF เพื่อเลือกผู้ลงนามและเอกสารแนบ" : "กรอกข้อมูลที่จำเป็นในหน้าเดียว"}
            </p>
          </div>
        </div>
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl bg-red-50 px-5 py-4 text-red-700"
          >
            {error}
          </div>
        )}
        {loading ? (
          <p className="rounded-2xl bg-white p-8">กำลังโหลดข้อมูล...</p>
        ) : (
          <form onSubmit={save} noValidate={!!contractExport && !changed} className="space-y-5">
            {contractExport?.header}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-lg font-bold">รหัสและรูปพนักงาน</h2>
              <div className="grid gap-5 md:grid-cols-[1fr_2fr]">
                <label className="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-slate-600 hover:border-emerald-500">
                  {form.employee_photo_url ? (
                    <img
                      src={form.employee_photo_url}
                      alt="รูปพนักงาน"
                      className="h-28 w-28 rounded-full bg-white object-cover object-top"
                    />
                  ) : (
                    <UploadCloud size={34} />
                  )}
                  <span>
                    {uploading
                      ? "กำลังอัปโหลด..."
                      : "เลือกรูปพนักงาน (ไม่บังคับ)"}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadPhoto}
                    className="sr-only"
                  />
                </label>
                <div className="space-y-4">
                  {input(
                    createUserAccount
                      ? "รหัสพนักงานปัจจุบัน (สร้างอัตโนมัติ)"
                      : "รหัสพนักงานปัจจุบัน",
                    "employee_code",
                    !createUserAccount,
                    "text",
                    contractMode || createUserAccount,
                  )}
                  {!contractExport && !hasUserAccount && (
                    <label className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={createUserAccount}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setCreateUserAccount(checked);
                          if (checked) {
                            if (employeeId && originalEmployeeCode.current) {
                              setLegacyCodes((old) => {
                                const codes = old
                                  .map((code) => code.trim())
                                  .filter(Boolean);
                                return codes.includes(
                                  originalEmployeeCode.current,
                                )
                                  ? old
                                  : [
                                      ...old.filter(Boolean),
                                      originalEmployeeCode.current,
                                    ];
                              });
                            }
                            change("employee_code", "");
                          } else if (employeeId) {
                            change(
                              "employee_code",
                              originalEmployeeCode.current,
                            );
                            if (
                              !originalLegacyCodes.current.includes(
                                originalEmployeeCode.current,
                              )
                            ) {
                              setLegacyCodes((old) =>
                                old.filter(
                                  (code) =>
                                    code.trim() !==
                                    originalEmployeeCode.current,
                                ),
                              );
                            }
                          }
                        }}
                        className="h-5 w-5 accent-emerald-600"
                      />
                      สร้างรหัสเข้าใช้งานระบบให้พนักงาน
                    </label>
                  )}
                  {!contractMode && <div>
                    <p className="mb-2 text-sm font-semibold">
                      รหัสพนักงานเก่า (เพิ่มได้หลายรหัส)
                    </p>
                    <div className="space-y-2">
                      {legacyCodes.map((code, index) => (
                        <div key={index} className="flex gap-2">
                          <input
                            aria-label={`รหัสพนักงานเก่าลำดับที่ ${index + 1}`}
                            value={code}
                            onChange={(event) =>
                              setLegacyCodes((old) =>
                                old.map((value, i) =>
                                  i === index ? event.target.value : value,
                                ),
                              )
                            }
                            className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-base text-slate-950"
                            placeholder="กรอกรหัสเก่า"
                          />
                          <button
                            type="button"
                            aria-label="ลบรหัสเก่านี้"
                            onClick={() =>
                              setLegacyCodes((old) =>
                                old.length === 1
                                  ? [""]
                                  : old.filter((_, i) => i !== index),
                              )
                            }
                            className="cursor-pointer rounded-xl border border-red-200 px-4 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setLegacyCodes((old) => [...old, ""])}
                      className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-300 px-4 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-50"
                    >
                      <Plus size={17} /> เพิ่มรหัสเก่า
                    </button>
                  </div>}
                  <fieldset className="mt-4 rounded-xl border border-slate-200 p-4">
                    <legend className="px-1 text-sm font-semibold text-slate-900">
                      สถานะพนักงาน <span className="text-red-500">*</span>
                    </legend>
                    <div className="mt-2 flex flex-wrap gap-5">
                      {employeeStatusOptions.map((option) => (
                        <label
                          key={option.code}
                          className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700"
                        >
                          <input
                            type="radio"
                            name="employee_status_id"
                            value={String(option.item!.id)}
                            checked={
                              String(form.employee_status_id) ===
                              String(option.item!.id)
                            }
                            onChange={(event) => {
                              change("employee_status_id", event.target.value);
                              const selected = employeeStatusOptions.find(
                                (option) =>
                                  String(option.item?.id) ===
                                  String(event.target.value),
                              );
                              if (selected?.code !== "RESIGNED") {
                                setForm((old) => ({
                                  ...old,
                                  resignation_date: "",
                                  resignation_reason: "",
                                }));
                              }
                            }}
                            required
                            className="h-4 w-4 accent-emerald-600"
                          />
                          {option.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {String(form.employee_status_id) ===
                    String(
                      employeeStatusOptions.find(
                        (option) => option.code === "RESIGNED",
                      )?.item?.id,
                    ) && (
                    <div className="mt-4 grid gap-5 md:grid-cols-2">
                      {dateInput(
                        "วันที่ทำงานวันสุดท้าย (Last Working Date)",
                        "resignation_date",
                        true,
                      )}
                      <label className="block text-sm font-semibold text-slate-900">
                        เหตุผลการลาออก (Reason){" "}
                        <span className="text-red-500">*</span>
                        <textarea
                          required
                          value={String(form.resignation_reason ?? "")}
                          onChange={(event) =>
                            change("resignation_reason", event.target.value)
                          }
                          rows={3}
                          className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-lg font-bold">ข้อมูลส่วนตัว</h2>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {select(
                  "คำนำหน้า (ไทย / อังกฤษ)",
                  "title_id",
                  employeeTitleOptions.map((item) => ({
                    ...item,
                    display_name: [item.title_name_th, item.title_name_en]
                      .filter(Boolean)
                      .join(" / "),
                  })),
                  "display_name",
                  false,
                  (value) => {
                    const selectedTitle = employeeTitleOptions.find(
                      (item) => String(item.id) === String(value),
                    );
                    const titleThai = String(
                      selectedTitle?.title_name_th || "",
                    ).trim();
                    const titleEnglish = String(
                      selectedTitle?.title_name_en || "",
                    )
                      .trim()
                      .toLocaleLowerCase()
                      .replace(/\./g, "");
                    const genderName =
                      titleThai === "นาย" || titleEnglish === "mr"
                        ? ["ชาย", "male"]
                        : ["นาง", "นางสาว"].includes(titleThai) ||
                            ["mrs", "ms"].includes(titleEnglish)
                          ? ["หญิง", "female"]
                          : null;
                    if (genderName) {
                      const gender = (lists.genders || []).find((item) =>
                        genderName.some((name) =>
                          String(
                            item.gender_name_th || item.gender_name_en || "",
                          )
                            .toLocaleLowerCase()
                            .includes(name),
                        ),
                      );
                      if (gender) change("gender_id", String(gender.id));
                    }
                  },
                )}
                {input("ชื่อภาษาไทย", "first_name_th", true)}
                {contractMode && input("ชื่อกลางภาษาไทย", "middle_name_th")}
                {input("นามสกุลภาษาไทย", "last_name_th", true)}
                {input("ชื่อภาษาอังกฤษ", "first_name_en")}
                {contractMode && input("ชื่อกลางภาษาอังกฤษ", "middle_name_en")}
                {input("นามสกุลภาษาอังกฤษ", "last_name_en")}
                {input("ชื่อเล่น", "nickname_th")}
                {select(
                  "เพศ",
                  "gender_id",
                  lists.genders || [],
                  "gender_name_th",
                )}
                {select(
                  "สัญชาติ",
                  "nationality_id",
                  lists.nationalities || [],
                  "nationality_name_th",
                )}
                {dateInput("วันเกิด", "birth_date")}
                <label className="block text-sm font-semibold text-slate-900">
                  เลขบัตรประชาชน
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={17}
                    placeholder="x-xxxx-xxxxx-xx-x"
                    value={String(form.citizen_id ?? "")}
                    onChange={(event) =>
                      change(
                        "citizen_id",
                        formatThaiCitizenId(event.target.value),
                      )
                    }
                    className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </label>
                {input("เลขพาสปอร์ต", "passport_no")}
                {input("เบอร์โทรศัพท์มือถือ", "mobile_phone", false, "tel")}
                {input("LINE ID", "line_id")}
                {input("เบอร์โทรศัพท์บ้าน", "home_phone", false, "tel")}
                {contractMode && input("เบอร์โทรศัพท์ที่ทำงาน", "work_phone", false, "tel")}
                <label className="block text-sm font-semibold text-slate-900">
                  เงินเดือน (บาท/เดือน)
                  <input
                    type="number"
                    min="0"
                    max="999999999999.99"
                    step="0.01"
                    value={form.base_salary}
                    onChange={(event) =>
                      change("base_salary", event.target.value)
                    }
                    className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </label>
              </div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-lg font-bold">ที่อยู่ปัจจุบัน</h2>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {input("บ้านเลขที่", "current_address_no")}
                {input("หมู่ที่", "current_moo")}
                {input("ซอย", "current_soi")}
                {input("ถนน", "current_street")}
                <label className="block text-sm font-semibold text-slate-900">
                  จังหวัด
                  <ProvinceSelect
                    className="!mt-2 !h-12 !w-full [&_.ant-select-selector]:!h-12 [&_.ant-select-selector]:!rounded-xl [&_.ant-select-selector]:!border-slate-300 [&_.ant-select-selector]:!bg-white [&_.ant-select-selector]:!px-4 [&_.ant-select-selection-item]:!leading-[46px] [&_.ant-select-selection-placeholder]:!leading-[46px]"
                    value={form.current_province_code || undefined}
                    onChange={(code, province) => {
                      setForm((old) => ({
                        ...old,
                        current_province_code: code || "",
                        current_province: province?.name_th || "",
                        current_district_code: "",
                        current_district: "",
                        current_subdistrict_code: "",
                        current_subdistrict: "",
                        current_postcode: "",
                      }));
                    }}
                  />
                </label>
                <label className="block text-sm font-semibold text-slate-900">
                  อำเภอ / เขต
                  <DistrictSelect
                    className="!mt-2 !h-12 !w-full [&_.ant-select-selector]:!h-12 [&_.ant-select-selector]:!rounded-xl [&_.ant-select-selector]:!border-slate-300 [&_.ant-select-selector]:!bg-white [&_.ant-select-selector]:!px-4 [&_.ant-select-selection-item]:!leading-[46px] [&_.ant-select-selection-placeholder]:!leading-[46px]"
                    provinceCode={form.current_province_code}
                    value={form.current_district_code || undefined}
                    onChange={(code, district) => {
                      setForm((old) => ({
                        ...old,
                        current_district_code: code || "",
                        current_district: district?.name_th || "",
                        current_subdistrict_code: "",
                        current_subdistrict: "",
                        current_postcode: "",
                      }));
                    }}
                  />
                </label>
                <label className="block text-sm font-semibold text-slate-900">
                  ตำบล / แขวง
                  <SubDistrictSelect
                    className="!mt-2 !h-12 !w-full [&_.ant-select-selector]:!h-12 [&_.ant-select-selector]:!rounded-xl [&_.ant-select-selector]:!border-slate-300 [&_.ant-select-selector]:!bg-white [&_.ant-select-selector]:!px-4 [&_.ant-select-selection-item]:!leading-[46px] [&_.ant-select-selection-placeholder]:!leading-[46px]"
                    districtCode={form.current_district_code}
                    value={form.current_subdistrict_code || undefined}
                    onChange={(code, subdistrict) => {
                      setForm((old) => ({
                        ...old,
                        current_subdistrict_code: code || "",
                        current_subdistrict: subdistrict?.name_th || "",
                        current_postcode: subdistrict?.postcode || "",
                      }));
                    }}
                  />
                </label>

                <label className="block text-sm font-semibold text-slate-900">
                  รหัสไปรษณีย์
                  <input
                    type="text"
                    value={String(form.current_postcode || "")}
                    readOnly
                    className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-slate-100 px-4 text-base text-slate-950"
                  />
                </label>
              </div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">ค่าตอบแทนเพิ่มเติม</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    เลือกประเภทค่าตอบแทนและระบุจำนวนเงินต่อเดือน
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCompensationComponents((old) => [
                      ...old,
                      { salary_component_id: "", amount: "" },
                    ])
                  }
                  className="flex items-center gap-2 rounded-xl border border-emerald-300 px-4 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-50"
                >
                  <Plus size={17} /> เพิ่มค่าตอบแทน
                </button>
              </div>
              {compensationComponents.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                  ยังไม่มีค่าตอบแทนเพิ่มเติม
                </p>
              ) : (
                <div className="space-y-3">
                  {compensationComponents.map((item, index) => (
                    <div
                      key={`${index}-${item.salary_component_id}`}
                      className="grid gap-3 md:grid-cols-[1fr_220px_auto]"
                    >
                      <select
                        value={item.salary_component_id}
                        onChange={(event) =>
                          setCompensationComponents((old) =>
                            old.map((row, rowIndex) =>
                              rowIndex === index
                                ? {
                                    ...row,
                                    salary_component_id: event.target.value,
                                  }
                                : row,
                            ),
                          )
                        }
                        className="h-12 rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950"
                      >
                        <option value="">เลือกประเภทค่าตอบแทน</option>
                        {salaryComponents.map((component: Item) => (
                          <option key={component.id} value={component.id}>
                            {component.component_name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.amount}
                        onChange={(event) =>
                          setCompensationComponents((old) =>
                            old.map((row, rowIndex) =>
                              rowIndex === index
                                ? { ...row, amount: event.target.value }
                                : row,
                            ),
                          )
                        }
                        placeholder="จำนวนเงิน / เดือน"
                        className="h-12 rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950"
                      />
                      <button
                        type="button"
                        aria-label="ลบค่าตอบแทนรายการนี้"
                        onClick={() =>
                          setCompensationComponents((old) =>
                            old.filter((_, rowIndex) => rowIndex !== index),
                          )
                        }
                        className="h-12 rounded-xl border border-red-200 px-4 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-lg font-bold">ตั้งค่าสังกัด</h2>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {dateInput("วันที่เริ่มงาน", "start_work_date", true)}
                {select(
                  "สังกัด",
                  "branch_id",
                  lists.branches || [],
                  "branch_name",
                  true,
                )}
                {select(
                  "แผนก",
                  "department_id",
                  departments,
                  "department_name",
                  true,
                )}
                {select("ฝ่าย", "division_id", divisions, "division_name")}
                {select("หน่วย", "unit_id", units, "unit_name")}
                <label className="block text-sm font-semibold text-slate-900">
                  ตำแหน่ง<span className="text-red-500"> *</span>
                  <div className="mt-2 w-full">
                    <Select
                      showSearch
                      allowClear
                      aria-required="true"
                      value={form.position_id || undefined}
                      placeholder="ค้นหาหรือเลือกตำแหน่ง"
                      optionFilterProp="label"
                      filterOption={(input, option) =>
                        String(option?.label || "")
                          .toLowerCase()
                          .includes(input.toLowerCase())
                      }
                      onChange={(value) => change("position_id", value || "")}
                      options={[
                        ...(lists.positions || []).map((item) => ({
                          value: item.id,
                          label: item.position_name,
                        })),
                        {
                          value: "__new__",
                          label: "+ เพิ่มตำแหน่งใหม่",
                        },
                      ]}
                      size="large"
                      className="!h-12 !w-full"
                      style={{
                        width: "100%",
                        height: "48px",
                      }}
                      styles={{
                        root: {
                          width: "100%",
                          height: "48px",
                        },
                        placeholder: {
                          color: "#0f172a",
                        },
                        content: {
                          color: "#0f172a",
                        },
                      }}
                    />
                  </div>
                </label>
                {select(
                  "Level P",
                  "position_level_id",
                  levels,
                  "level_code",
                  true,
                )}
                {select(
                  "สถานที่ทำงานจริง",
                  "work_branch_id",
                  lists.branches || [],
                  "branch_name",
                )}
                <label className="block text-sm font-semibold text-slate-900">
                  หัวหน้างาน
                  <div className="mt-2 w-full">
                    <Select
                      showSearch
                      allowClear
                      value={form.supervisor_employee_id || undefined}
                      placeholder="ค้นหาหรือเลือกหัวหน้างาน"
                      optionFilterProp="label"
                      filterOption={(input, option) =>
                        String(option?.label || "")
                          .toLowerCase()
                          .includes(input.toLowerCase())
                      }
                      onChange={(value) =>
                        change("supervisor_employee_id", value || "")
                      }
                      options={supervisorOptions}
                      size="large"
                      className="!h-12 !w-full"
                      style={{ width: "100%", height: "48px" }}
                    />
                  </div>
                </label>
                {form.position_id === "__new__" && (
                  <div className="lg:col-span-2 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
                    {input("ชื่อตำแหน่งใหม่", "new_position_name", true)}
                  </div>
                )}
              </div>
            </section>
            {!contractExport && <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-lg font-bold">บัญชีรับเงินเดือน</h2>
              <div className="grid gap-5 md:grid-cols-2">
                {select("ธนาคาร", "bank_id", banks, "bank_name_th")}
                <label className="block text-sm font-semibold text-slate-900">
                  เลขที่บัญชี
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={13}
                    value={String(form.bank_account_no || "")}
                    onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, "").slice(0, 10);
                      const formatted = digits.length <= 3
                        ? digits
                        : digits.length <= 4
                          ? `${digits.slice(0, 3)}-${digits.slice(3)}`
                          : digits.length <= 9
                            ? `${digits.slice(0, 3)}-${digits.slice(3, 4)}-${digits.slice(4)}`
                            : `${digits.slice(0, 3)}-${digits.slice(3, 4)}-${digits.slice(4, 9)}-${digits.slice(9)}`;
                      change("bank_account_no", formatted);
                    }}
                    placeholder="123-4-56789-0"
                    className="mt-2 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-950 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </label>
              </div>
            </section>}
            {initialLogin && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
                <h2 className="font-bold">สร้างบัญชีเข้าใช้งานสำเร็จ</h2>
                <p>
                  Username: <strong>{initialLogin.username}</strong>
                </p>
                <p>
                  รหัสผ่านชั่วคราว:{" "}
                  <strong>{initialLogin.temporary_password}</strong>
                </p>
                <p className="mt-2 text-sm">
                  กรุณาบันทึกข้อมูลนี้ก่อนออกจากหน้า ระบบจะไม่แสดงรหัสผ่านนี้ซ้ำ
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/admin/employees/list")}
                  className="mt-4 rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white"
                >
                  เสร็จสิ้น
                </button>
              </div>
            )}
            {!initialLogin && (
              <div className={contractMode ? "sticky bottom-0 z-20 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-lg" : "flex flex-wrap justify-end gap-3 pb-8"}>
                {contractExport && <div role="status" className={`mr-auto text-sm ${error ? "text-red-700" : "text-slate-600"}`}>
                  {error || (contractExport.pendingNumber ? "เลขฉบับใหม่จะออกเมื่อยืนยัน Export" :
                    dirty ? "การบันทึกจะอัปเดตข้อมูลใน Data Center" :
                    saved === snapshot ? "บันทึกข้อมูลแล้ว" : "เลือกผู้ลงนามและเอกสารแนบได้ที่ Export PDF")}
                </div>}
                <button
                  type="button"
                  onClick={() => router.push("/admin/employees/list")}
                  className="h-12 cursor-pointer rounded-xl bg-gradient-to-r from-red-600 to-rose-500 px-7 font-bold text-white shadow-lg transition hover:from-red-700 hover:to-rose-600"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading || (!!contractExport && (!loaded || contractExport.disabled))}
                  className="flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-green-500 px-8 font-bold text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save size={18} />{" "}
                  {saving
                    ? "กำลังบันทึก..."
                    : contractExport ? "บันทึกข้อมูล" : employeeId
                      ? "บันทึกการแก้ไข"
                      : "บันทึกพนักงาน"}
                </button>
                {contractExport && <button type="submit" value="export"
                  disabled={saving || uploading || !loaded || contractExport.disabled}
                  className="h-12 rounded-xl bg-indigo-600 px-6 font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
                  Export PDF
                </button>}
              </div>
            )}
          </form>
        )}
      </div>
    </main>
  );
}

export default function NewEmployeePage() {
  return <EmployeeForm />;
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AutoComplete, ConfigProvider, Select } from "antd";

const formTheme = {
  token: { colorPrimary: "#047857", colorPrimaryHover: "#059669" },
  components: {
    Select: {
      optionActiveBg: "#ecfdf5",
      optionSelectedBg: "#d1fae5",
      activeOutlineColor: "rgba(5, 150, 105, 0.15)",
    },
  },
};
import { ArrowLeft, BriefcaseBusiness, ChevronDown, CircleHelp, ClipboardList, FileText, HeartHandshake, ListChecks, Plus, Save, Trash2, Wallet } from "lucide-react";

const buildLocalizedRow = (languages = []) => ({
  ...Object.fromEntries(
    languages.map((lang) => [lang.language_slug, ""])
  ),
});

const buildSectionRow = (languages = []) => ({
  text: buildLocalizedRow(languages),
  sort_order: 1,
  showpage: false,
});

const normalizeLocalizedRows = (rows, languages = [], textField = "") => {
  const baseText = buildLocalizedRow(languages);
  if (Array.isArray(rows) && rows.length > 0) {
    return rows.map((row) => {
      const source =
        (row?.text && typeof row.text === "object" && row.text) ||
        (typeof row?.[textField] === "object" ? row[textField] : {});

      return {
        id: row?.id,
        text: { ...baseText, ...source },
        sort_order: row?.sort_order ?? 1,
        showpage: row?.showpage ?? false,
      };
    });
  }
  return [{ text: baseText, sort_order: 1, showpage: false }];
};

// Same idea as normalizeLocalizedRows but for a single localized object
// (e.g. { th: "...", en: "..." }) instead of a repeatable list of rows.
const normalizeLocalizedObject = (data, languages = [], textField = "") => {
  const base = buildLocalizedRow(languages);
  const source = (textField && data?.[textField]) || data || {};
  return { ...base, ...(typeof source === "object" && !Array.isArray(source) ? source : {}) };
};

// Convert benefit_center records (from recruit_benefit_center) into the
// same shape used by the benefits SectionList in the form.
const buildBenefitFromRecords = (records = [], languages = []) =>
  records.length > 0
    ? records.map((r) => ({
        id: r.id,
        text: {
          ...buildLocalizedRow(languages),
          ...(r.text || r.benefit_name || {}),
        },
        sort_order: r.sort_order ?? 1,
        showpage: r.showpage ?? false,
      }))
    : [buildSectionRow(languages)];

const createEmptyForm = (languages = []) => ({
  // existing = ตำแหน่งที่มีอยู่แล้ว
  // special = ตำแหน่งใหม่พิเศษ
  position_mode: "existing",

  // ชื่อตำแหน่งใหม่พิเศษ
  special_position_name: "",

  branch_id: [],
  department_id: "",
  division_id: "",
  unit_id: "",
  positions_id: "",
  position_name: "",
  salary_mode: "range",
  salary_min: "",
  salary_max: "",
  type_of_work: "",
  salary_note: "",
  workplace: "",
  description: buildLocalizedRow(languages),
  requirements: [buildSectionRow(languages)],
  responsibilities: [buildSectionRow(languages)],
  benefits: [buildSectionRow(languages)],
  workday: "",
  dayoff: "",
  remark:"",
});

const buildFormData = (initialData, languages) => {
  const isSpecialPosition =
    initialData?.department_id == null &&
    initialData?.division_id == null &&
    initialData?.unit_id == null;

  return {
    position_mode: isSpecialPosition ? "special" : "existing",

    special_position_name: initialData?.positions?.position_name || "",

    branch_id:
      initialData.jobDescriptionBranches.length > 0
        ? initialData.jobDescriptionBranches.map((item) =>
            item.branch_id.toString()
          )
        : Array.isArray(initialData?.branch_id)
          ? initialData.branch_id.map(String)
          : initialData?.branch_id
            ? [initialData.branch_id.toString()]
            : [],

    department_id: initialData?.department_id?.toString() || "",
    division_id: initialData?.division_id?.toString() || "",
    unit_id: initialData?.unit_id?.toString() || "",
    positions_id: initialData?.positions_id?.toString() || "",
    position_name: initialData?.positions?.position_name || "",

    salary_mode:
      initialData?.salary_note === "เงินเดือนตามตกลง"
        ? "negotiable"
        : "range",

    salary_min: initialData?.salary_min?.toString() || "",
    salary_max: initialData?.salary_max?.toString() || "",
    salary_note: initialData?.salary_note || "",

    type_of_work: initialData?.type_of_work || "monthly",
    workplace: initialData?.workplace || "",

    description: normalizeLocalizedObject(
      initialData?.description,
      languages,
      "description_text"
    ),

    requirements: normalizeLocalizedRows(
      initialData?.requirements,
      languages,
      "requirement_text"
    ),

    responsibilities: normalizeLocalizedRows(
      initialData?.responsibilities,
      languages,
      "responsibility_text"
    ),

    benefits: normalizeLocalizedRows(
      initialData?.benefits,
      languages,
      "benefit_text"
    ),

    workday: initialData?.workday || "",
    dayoff: initialData?.dayoff || "",
    remark: initialData?.remark || "",
  };
};

// Helper: ensure ของที่ถูก select อยู่ใน list เสมอ
function ensureSelected(list, selectedId, allItems) {
  if (!selectedId) return list;
  const inList = list.some((i) => i.id?.toString() === selectedId.toString());
  if (inList) return list;
  const found = allItems.find((i) => i.id?.toString() === selectedId.toString());
  return found ? [found, ...list] : list;
}

export default function JobDescriptionForm({
  mode = "create",
  branches = [],
  departments = [],
  branchDepartments = [],
  divisions = [],
  units = [],
  positions = [],
  unitPositions = [],
  languages = [],
  emptype = [],
  initialData = null,
}) {  
  
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isHelpOpen, setIsHelpOpen] = useState(true);

  const emptyForm = useMemo(() => createEmptyForm(languages), [languages]);
  const [form, setForm] = useState(() => emptyForm); 

  // ── Benefit center (recruit_benefit_center) ────────────────────────────────
  const [benefitBranchGroups, setBenefitBranchGroups] = useState([]); // [{branch_id, branch_name, items}]
  const [benefitLoading, setBenefitLoading] = useState(false);
  const [showBenefitPicker, setShowBenefitPicker] = useState(false);

  const languageKey = useMemo(
    () => languages.map((lang) => lang.language_slug).join("|"),
    [languages]
  );

  const formSyncKey = useMemo(
    () => JSON.stringify({ id: initialData?.id ?? null, languageKey }),
    [initialData?.id, languageKey]
  );

  const previousSyncKey = useRef(null);

  useEffect(() => {
    if (previousSyncKey.current === formSyncKey) return;
    previousSyncKey.current = formSyncKey;
    setForm(initialData ? buildFormData(initialData, languages) : createEmptyForm(languages));
  }, [formSyncKey, initialData, languages]);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handlePositionModeChange(mode) {
    setForm((prev) => ({
      ...prev,
      position_mode: mode,

      // ถ้าเปลี่ยนเป็น special ให้ล้าง hierarchy เดิม
      ...(mode === "special"
        ? {
            department_id: "",
            division_id: "",
            unit_id: "",
            positions_id: "",
            position_name: "",
          }
        : {
            special_position_name: "",
          }),
    }));

    setErrorMessage("");
  }

  // Update a single localized field that is stored as one object (not a list of rows)
  function updateLocalizedField(name, langSlug, value) {
    setForm((prev) => ({
      ...prev,
      [name]: { ...prev[name], [langSlug]: value },
    }));
  }

  // Fetch recruit_benefit_center rows for the given branch ids.
  async function fetchBenefitCenter(branchIds) {
    if (!branchIds || branchIds.length === 0) return [];
    setBenefitLoading(true);
    try {
      const qs = branchIds.map((id) => `branch_id=${encodeURIComponent(id)}`).join("&");
      const res = await fetch(`/recruitment/api/benefit?${qs}`);
      if (!res.ok) throw new Error("โหลดข้อมูลสวัสดิการไม่สำเร็จ");
      const data = await res.json();
      return Array.isArray(data) ? data : data?.benefits ?? [];
    } catch (err) {
      console.error(err);
      return [];
    } finally {
      setBenefitLoading(false);
    }
  }

  // Apply the chosen branch's benefit_center group into form.benefits
  function applyBenefitGroup(branchId) {
    const group = benefitBranchGroups.find((g) => g.branch_id === branchId);
    if (!group) return;
    setForm((prev) => ({
      ...prev,
      benefits: buildBenefitFromRecords(group.items, languages),
    }));
    setShowBenefitPicker(false);
  }

  async function handleBranchChange(values) {
    setForm((prev) => {
      if (mode === "edit" && values.length > 1) {
        return {
          ...prev,
          branch_id: values,
        };
      }
      return {
        ...prev,
        branch_id: values,
        department_id: "",
        division_id: "",
        unit_id: "",
        positions_id: "",
        position_name: "",
      };
    });

    if (!values || values.length === 0) {
      setBenefitBranchGroups([]);
      setShowBenefitPicker(false);
      // เคลียร์ข้อมูลสวัสดิการ
      setForm((prev) => ({
        ...prev,
        benefits: [buildSectionRow(languages)],
      }));

      return;
    }

    // ดึงข้อมูล recruit_benefit_center ตาม branch_id ที่เลือก
    const records = await fetchBenefitCenter(values);   

    const groupsMap = {};
    records.forEach((r) => {
      const bId = (r.branches_id ?? r.branch_id)?.toString();
      if (!bId) return;
      if (!groupsMap[bId]) groupsMap[bId] = [];
      groupsMap[bId].push(r);
    });

    const groups = Object.entries(groupsMap).map(([branchId, items]) => ({
      branch_id: branchId,
      branch_name:
        branches.find((b) => b.id?.toString() === branchId)?.branch_name || branchId,
      items,
    }));  

    setBenefitBranchGroups(groups);

    if (values.length === 1) {
      // เลือก branch เดียว -> เติม benefit ให้อัตโนมัติ
      setShowBenefitPicker(false);
      if (groups.length > 0) {
        setForm((prev) => ({
          ...prev,
          benefits: buildBenefitFromRecords(groups[0].items, languages),
        }));
      }
    } else {
      setForm((prev) => ({
        ...prev,
        benefits: [buildSectionRow(languages)],
      }));

      // เลือกหลาย branch -> ให้ผู้ใช้เลือก 1 รายการ เพื่อนำไปบันทึก
      setShowBenefitPicker(groups.length > 0);
    }
  }

  function handleDepartmentChange(value) {
    setForm((prev) => ({
      ...prev,
      department_id: value,
      division_id: "",
      unit_id: "",
      positions_id: "",
      position_name: "",
    }));
  }

  function handleDivisionChange(value) {
    setForm((prev) => ({
      ...prev,
      division_id: value,
      unit_id: "",
      positions_id: "",
      position_name: "",
    }));
  }

  function handleUnitChange(value) {  
    setForm((prev) => ({
      ...prev,
      unit_id: value,
      positions_id: "",
      position_name: "",
    }));
  }

  function handleSalaryModeChange(mode) {
    setForm((prev) => {
      if (mode === "negotiable") {
        return {
          ...prev,
          salary_mode: mode,
          salary_min: "",
          salary_max: "",
          salary_note: prev.salary_note || "เงินเดือนตามตกลง",
        };
      }

      return {
        ...prev,
        salary_mode: mode,
        salary_note: "",
      };
    });
  }


  function updateSection(section, index, key, value) {
  setForm((prev) => {
    const next = [...prev[section]];

    if (key === "sort_order" || key === "showpage") {
      next[index] = {
        ...next[index],
        [key]: value,
      };
    } else {
      next[index] = {
        ...next[index],
        text: {
          ...next[index].text,
          [key]: value,
        },
      };
    }

    return {
      ...prev,
      [section]: next,
    };
  });
}

  function addRow(section) {
    setForm((prev) => ({
      ...prev,
      [section]: [...prev[section], buildSectionRow(languages)],
    }));
  }

  function removeRow(section, index) {
    setForm((prev) => {
      const next = prev[section].filter((_, i) => i !== index);
      return {
        ...prev,
        [section]: next.length > 0 ? next : [buildSectionRow(languages)],
      };
    });
  }

  function handleReset() {
    setErrorMessage("");
    setLoading(false);
    setBenefitBranchGroups([]);
    setShowBenefitPicker(false);
    setForm(mode === "edit" && initialData ? buildFormData(initialData, languages) : createEmptyForm(languages));
  }

  // ── Filtered lists ──────────────────────────────────────────────────────────
  // แต่ละ memo กรองตาม parent แล้ว inject item ที่ถูก select ไว้เสมอ
  // เพื่อให้ <select value={...}> เจอ <option> ตรงกันแม้ filter จะพลาด
  const filteredDepartments = useMemo(() => {
    if (form.branch_id.length === 0) return [];

    const ids = branchDepartments
      .filter((item) =>
        form.branch_id.includes(item.branch_id?.toString())
      )
      .map((item) => item.department_id?.toString());

    const departmentsByBranch = departments.filter((item) =>
      ids.includes(item.id?.toString())
    );

    return ensureSelected(
      departmentsByBranch,
      form.department_id,
      departments
    );
  }, [
    form.branch_id,
    form.department_id,
    branchDepartments,
    departments,
  ]);

  const filteredDivisions = useMemo(() => {
    const byDept = form.department_id
      ? divisions.filter((i) => i.department_id?.toString() === form.department_id.toString())
      : [];
    return ensureSelected(byDept, form.division_id, divisions);
  }, [form.department_id, form.division_id, divisions]);

  const filteredUnits = useMemo(() => {
    const byDiv = form.division_id
      ? units.filter((i) => i.division_id?.toString() === form.division_id.toString())
      : [];      
    return ensureSelected(byDiv, form.unit_id, units);
  }, [form.division_id, form.unit_id, units]);

  const positionOptions = useMemo(() => {
    const search = form.position_name.trim().toLocaleLowerCase();
    const matches = positions
      .filter((item) => {
        if (!search) return true;
        return item.position_name?.toLocaleLowerCase().includes(search);
      })
      .map((item) => ({
        value: item.position_name,
        label: item.position_name,
        positionId: item.id?.toString(),
      }));

    const hasExactMatch = positions.some(
      (item) => item.position_name?.trim().toLocaleLowerCase() === search,
    );

    if (search && !hasExactMatch) {
      matches.push({
        value: form.position_name.trim(),
        label: `เพิ่มตำแหน่ง "${form.position_name.trim()}"`,
        isNew: true,
      });
    }

    return matches;
  }, [form.position_name, positions]);

  // ── Disabled conditions ────────────────────────────────────────────────────
  // disabled ก็ต่อเมื่อ parent ว่าง AND ตัวเองก็ยังไม่มีค่า
  // (กรณี edit ที่โหลดมาแล้วมีค่าครบ จะไม่ถูก disabled)
  const deptDisabled = form.branch_id.length === 0 && !form.department_id;
  const divDisabled = !form.department_id && !form.division_id;
  const unitDisabled = !form.division_id && !form.unit_id;
  const posDisabled = !form.unit_id;
  
  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");

    // ============================
    // Validate Position
    // ============================
    if (!form.branch_id || form.branch_id.length === 0) {
      setErrorMessage("กรุณาเลือก Branch");
      setLoading(false);
      return;
    }

    if (form.position_mode === "existing") {
      if (
        !form.department_id ||
        !form.division_id ||
        !form.unit_id ||
        !form.position_name?.trim()
      ) {
        setErrorMessage("กรุณาเลือกตำแหน่งงานให้ครบ");
        setLoading(false);
        return;
      }
    }

    if (form.position_mode === "special") {
      if (!form.special_position_name?.trim()) {
        setErrorMessage("กรุณากรอกชื่อตำแหน่งใหม่พิเศษ");
        setLoading(false);
        return;
      }
    }

    // ============================
    // Payload
    // ============================
    const keepSpecialPositionId =
      mode === "edit" &&
      form.position_mode === "special" &&
      form.special_position_name.trim() === initialData?.positions?.position_name?.trim();

    const payload = {
      position_mode: form.position_mode,
      branch_id: form.branch_id || null,
      department_id: form.position_mode === "existing"? form.department_id || null: null,
      division_id: form.position_mode === "existing" ? form.division_id || null : null,
      unit_id: form.position_mode === "existing" ? form.unit_id || null : null,
      positions_id: form.position_mode === "existing" || keepSpecialPositionId ? form.positions_id || null : null,
      position_name: form.position_mode === "existing" ? form.position_name.trim() : null,
      special_position_name: form.position_mode === "special" ? form.special_position_name.trim() : null,
      salary_min: form.salary_min,
      salary_max: form.salary_max,
      salary_note: form.salary_note || null,
      workplace: form.workplace,
      type_of_work: form.type_of_work,
      description: form.description,
      requirements: form.requirements,
      responsibilities: form.responsibilities,
      benefits: form.benefits,
      workday: form.workday,
      dayoff: form.dayoff,
      remark: form.remark,
    };

    const isEdit = mode === "edit";

    const url = isEdit
      ? `/recruitment/api/job_description/${initialData.id}`
      : "/recruitment/api/job_description";

    const method = isEdit ? "PUT" : "POST";

    try {
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(
          result.message || "บันทึกไม่สำเร็จ"
        );
      }

      router.push("/recruitment/setting/job_description");
      router.refresh();
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <ConfigProvider theme={formTheme}>
      <main className="@container mx-auto max-w-7xl lg:w-[calc(100%_-_3rem)] text-sm bg-slate-50/70 text-slate-800 accent-emerald-700 [&_button]:cursor-pointer [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-emerald-700">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-950 via-emerald-800 to-teal-700 px-5 py-5 text-white shadow-lg shadow-emerald-950/10 sm:px-7">
          <h1 className="text-2xl font-bold">
            {mode === "edit" ? "แก้ไขรายละเอียดงาน" : "สร้างรายละเอียดงาน"}
          </h1>
          <p className="rounded-full bg-white px-3 py-1 text-emerald-900">
            <Required /> จำเป็นต้องกรอก
          </p>
        </header>
        <div className="grid items-start gap-4 @4xl:grid-cols-[12rem_minmax(0,1fr)] @4xl:gap-6">
          <nav
            aria-label="ไปยังส่วนของแบบฟอร์ม"
            className="flex flex-wrap gap-1 @4xl:sticky @4xl:top-20 @4xl:flex-col"
          >
            {sections.map(([id, title, Icon]) => (
              <a
                key={id}
                href={`#jd-${id}`}
                className="flex min-h-10 items-center gap-2 rounded-lg px-2 font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-emerald-700 @4xl:px-3"
              >
                <Icon className="text-emerald-700" size={17} aria-hidden="true" />
                {title}
              </a>
            ))}
          </nav>
          <form onSubmit={handleSubmit} className="min-w-0 rounded-xl border border-slate-200 bg-white">
            <FormSection id="position">
              <Choice
                name="position_mode"
                legend="ประเภทตำแหน่ง"
                value={form.position_mode}
                onChange={handlePositionModeChange}
                options={[
                  ["existing", "ตำแหน่งตามโครงสร้าง"],
                  ["special", "ตำแหน่งใหม่พิเศษ"],
                ]}
              />
              {mode === "create" && (
                <div className="mt-2 text-sm">
                  <button
                    type="button"
                    onClick={() => setIsHelpOpen(!isHelpOpen)}
                    aria-expanded={isHelpOpen}
                    aria-controls="position-help"
                    className="flex min-h-9 items-center gap-2 font-medium text-emerald-700 hover:underline"
                  >
                    <CircleHelp size={16} /> วิธีเลือกตำแหน่ง
                    <ChevronDown size={16} className={isHelpOpen ? "rotate-180" : ""} />
                  </button>
                  <p id="position-help" hidden={!isHelpOpen} className="leading-6 text-slate-600">
                    {form.position_mode === "special"
                      ? "เลือกสาขาแล้วกรอกชื่อตำแหน่งพิเศษได้เลย"
                      : "เลือกสาขา ฝ่าย แผนก และหน่วยงานตามลำดับ จากนั้นค้นหาตำแหน่งหรือพิมพ์ชื่อใหม่"}
                  </p>
                </div>
              )}
              <div className={grid}>
                <div className="min-w-0">
                  <label htmlFor="branch_id" className={label}>
                    สาขา (Branch) <Required />
                  </label>
                  <Select
                    id="branch_id"
                    size="large"
                    aria-required="true"
                    className="w-full [&_.ant-select-placeholder]:text-slate-500! [&_.ant-select-selection-placeholder]:text-slate-500!"
                    mode="multiple"
                    value={form.branch_id}
                    placeholder="เลือกหนึ่งสาขาหรือหลายสาขา"
                    onChange={handleBranchChange}
                    options={branches.map((item) => ({
                      value: item.id.toString(),
                      label: item.branch_name,
                    }))}
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    filterOption={(input, option) =>
                      (option?.label ?? "").toString().toLowerCase().includes(input.toLowerCase())
                    }
                  />
                </div>
                {form.position_mode === "special" ? (
                  <label>
                    <span className={label}>
                      ชื่อตำแหน่งใหม่พิเศษ <Required />
                    </span>
                    <input
                      required
                      className={control}
                      value={form.special_position_name}
                      onChange={(e) => updateField("special_position_name", e.target.value)}
                      placeholder="กรอกชื่อตำแหน่งใหม่พิเศษ"
                    />
                  </label>
                ) : (
                  <>
                    <SelectField
                      title="ฝ่าย (Department)"
                      options={filteredDepartments}
                      field="department_name"
                      value={form.department_id}
                      disabled={deptDisabled}
                      onChange={handleDepartmentChange}
                    />
                    <SelectField
                      title="แผนก (Division)"
                      options={filteredDivisions}
                      field="division_name"
                      value={form.division_id}
                      disabled={divDisabled}
                      onChange={handleDivisionChange}
                    />
                    <SelectField
                      title="หน่วยงาน (Unit)"
                      options={filteredUnits}
                      field="unit_name"
                      value={form.unit_id}
                      disabled={unitDisabled}
                      onChange={handleUnitChange}
                    />
                    <div className="min-w-0 @2xl:col-span-2">
                      <label htmlFor="position_name" className={label}>
                        ตำแหน่งงาน <Required />
                      </label>
                      <AutoComplete
                        id="position_name"
                        size="large"
                        className="[&_.ant-select-placeholder]:text-slate-500! [&_.ant-select-selection-placeholder]:text-slate-500! [&_input]:placeholder:text-slate-500!"
                        aria-required="true"
                        value={form.position_name}
                        options={positionOptions}
                        disabled={posDisabled}
                        placeholder="พิมพ์ค้นหาหรือเพิ่มตำแหน่ง"
                        filterOption={false}
                        onChange={(value) => {
                          const nextName = value ?? "";
                          const matchedPosition = positions.find(
                            (item) =>
                              item.position_name?.trim().toLocaleLowerCase() ===
                              nextName.trim().toLocaleLowerCase(),
                          );
                          setForm((prev) => ({
                            ...prev,
                            position_name: nextName,
                            positions_id: matchedPosition?.id?.toString() || "",
                          }));
                        }}
                        onSelect={(value, option) => {
                          setForm((prev) => ({
                            ...prev,
                            position_name: option.isNew ? value : option.label,
                            positions_id: option.isNew ? "" : option.positionId,
                          }));
                        }}
                        onClear={() =>
                          setForm((prev) => ({
                            ...prev,
                            position_name: "",
                            positions_id: "",
                          }))
                        }
                        allowClear
                        style={{ width: "100%" }}
                      />
                    </div>
                  </>
                )}
              </div>
            </FormSection>

            <FormSection id="employment">
              <div className={grid}>
                <SelectField
                  title="รูปแบบการจ้างงาน"
                  options={emptype}
                  field="type_name"
                  value={form.type_of_work}
                  onChange={(value) => updateField("type_of_work", value)}
                />
                {[
                  ["workplace", "สถานที่ปฏิบัติงาน", "เช่น สำนักงานใหญ่ กรุงเทพฯ"],
                  ["workday", "วันทำงาน", "เช่น จันทร์ถึงศุกร์"],
                  ["dayoff", "วันหยุด", "เช่น เสาร์และอาทิตย์"],
                ].map(([key, title, hint]) => (
                  <label key={key}>
                    <span className={label}>{title}</span>
                    <input
                      className={control}
                      value={form[key]}
                      placeholder={hint}
                      onChange={(e) => updateField(key, e.target.value)}
                    />
                  </label>
                ))}
              </div>
              <div className="mt-5">
                <Choice
                  name="salary_mode"
                  legend="การแสดงเงินเดือน"
                  value={form.salary_mode}
                  onChange={handleSalaryModeChange}
                  options={[
                    ["range", "ระบุช่วงเงินเดือน"],
                    ["negotiable", "แสดงข้อความแทน"],
                  ]}
                />
              </div>
              {form.salary_mode === "range" && (
                <div className={grid}>
                  {[
                    ["salary_min", "เงินเดือนต่ำสุด"],
                    ["salary_max", "เงินเดือนสูงสุด"],
                  ].map(([key, title]) => (
                    <label key={key}>
                      <span className={label}>{title}</span>
                      <input
                        className={control}
                        type="number"
                        value={form[key]}
                        onChange={(e) => updateField(key, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
              )}
              {form.salary_mode === "negotiable" && (
                <label className="mt-4 block">
                  <span className={label}>ข้อความแทนเงินเดือน</span>
                  <input
                    className={control}
                    value={form.salary_note}
                    placeholder="เงินเดือนตามตกลง"
                    onChange={(e) => updateField("salary_note", e.target.value)}
                  />
                </label>
              )}
            </FormSection>

            <FormSection id="description">
              {[
                ["remark", "หมายเหตุสำหรับหน้าแรก"],
                ["description", "รายละเอียดงาน"],
              ].map(([key, title]) => (
                <fieldset key={key} className="mt-5 min-w-0">
                  <legend className="font-semibold">{title}</legend>
                  <div className={languageGrid}>
                    {languages.map(({ language_slug: slug, language_name: name }) => (
                      <label key={slug}>
                        <span className={label}>{name || slug}</span>
                        <textarea
                          className={control}
                          rows={key === "remark" ? 2 : 4}
                          placeholder={`กรอก${title}`}
                          value={form[key][slug] ?? ""}
                          onChange={(e) => updateLocalizedField(key, slug, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </FormSection>

            {["requirements", "responsibilities", "benefits"].map((key) => (
              <FormSection key={key} id={key}>
                {key === "benefits" && benefitLoading && <p role="status">กำลังโหลดสวัสดิการ…</p>}
                {key === "benefits" && showBenefitPicker && (
                  <div className="rounded-lg bg-emerald-50 p-4 text-emerald-950">
                    <p className="mb-3 font-medium">เลือกสาขาที่ต้องการใช้ชุดสวัสดิการ</p>
                    <div className="flex flex-wrap gap-2">
                      {benefitBranchGroups.map((g) => (
                        <button
                          key={g.branch_id}
                          type="button"
                          onClick={() => applyBenefitGroup(g.branch_id)}
                          className="rounded-lg border border-emerald-300 bg-white px-4 py-2 text-emerald-800 hover:bg-emerald-100"
                        >
                          {g.branch_name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <SectionList
                  sectionKey={key}
                  items={form[key]}
                  languages={languages}
                  onAdd={() => addRow(key)}
                  onRemove={(index) => removeRow(key, index)}
                  onChange={(index, field, value) => updateSection(key, index, field, value)}
                />
              </FormSection>
            ))}

            <footer className="sticky bottom-0 z-10 rounded-b-xl border-t border-slate-200 bg-white px-3 py-3 @2xl:px-7">
              {errorMessage && (
                <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-red-800 break-words">
                  {errorMessage}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 font-medium">
                <button
                  type="button"
                  onClick={() => router.push("/recruitment/setting/job_description")}
                  className="mr-auto flex min-h-10 items-center gap-1 rounded-lg px-1 text-slate-700 hover:bg-slate-100"
                >
                  <ArrowLeft size={16} /> ย้อนกลับ
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-10 rounded-lg px-2 text-slate-600 hover:bg-slate-100"
                >
                  {mode === "edit" ? "คืนค่าเดิม" : "ล้างค่า"}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  <Save size={16} /> {loading ? "กำลังบันทึก…" : "บันทึก"}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </main>
    </ConfigProvider>
  );
}

const sections = [
  ["position", "ตำแหน่งงาน", BriefcaseBusiness],
  ["employment", "การจ้างงานและเงินเดือน", Wallet],
  ["description", "เนื้อหาประกาศ", FileText],
  ["requirements", "คุณสมบัติ", ListChecks],
  ["responsibilities", "หน้าที่ความรับผิดชอบ", ClipboardList],
  ["benefits", "สวัสดิการ", HeartHandshake],
];

const grid = "mt-4 grid gap-4 @2xl:grid-cols-2";
const languageGrid = "mt-2 grid gap-3 @2xl:grid-cols-2 [&>label:only-child]:col-span-full";
const label = "mb-1.5 block font-medium text-slate-700";
const control =
  "block min-h-10 w-full min-w-0 scroll-my-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-500 focus:border-emerald-600 focus:outline-2 focus:outline-emerald-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600 @2xl:text-sm";

function Required() {
  return (
    <span aria-hidden="true" className="text-red-700">
      *
    </span>
  );
}

function FormSection({ id, children }) {
  const [, title] = sections.find(([key]) => key === id);
  return (
    <section
      id={`jd-${id}`}
      tabIndex={-1}
      aria-labelledby={`heading-${id}`}
      className="scroll-mt-20 border-b border-slate-200 p-4 focus:outline-none target:[&_h2]:text-emerald-700 @2xl:p-7 last-of-type:border-0"
    >
      <h2 id={`heading-${id}`} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Choice({ legend, name, value, options, onChange }) {
  return (
    <fieldset>
      <legend className={label}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([key, title]) => (
          <label
            key={key}
            className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 font-medium hover:bg-slate-50 has-checked:border-emerald-600 has-checked:bg-emerald-50 has-checked:text-emerald-900"
          >
            <input
              type="radio"
              name={name}
              value={key}
              checked={value === key}
              onChange={(e) => onChange(e.target.value)}
              className="size-4"
            />
            {title}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SelectField({ title, value, options, field, disabled, onChange }) {
  return (
    <label className="min-w-0">
      <span className={label}>
        {title} <Required />
      </span>
      <select
        required
        disabled={disabled}
        value={value}
        className={control}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">เลือก{title.split(" (")[0]}</option>
        {options.map((item) => (
          <option key={item.id} value={item.id?.toString()}>
            {item[field]}
          </option>
        ))}
      </select>
    </label>
  );
}

function SectionList({ sectionKey, items, languages, onAdd, onRemove, onChange }) {
  const [, title] = sections.find(([key]) => key === sectionKey);
  return (
    <>
      <ol className="divide-y divide-slate-200">
        {items.map((item, index) => (
          <li key={index} className="pb-5 pt-4 first:pt-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold">รายการที่ {index + 1}</span>
              <label className="flex items-center gap-2 text-slate-700">
                ลำดับแสดงผล
                <input
                  type="number"
                  min="0"
                  className={`${control} max-w-20`}
                  value={item.sort_order ?? index + 1}
                  onChange={(e) => onChange(index, "sort_order", Number(e.target.value))}
                />
              </label>
              {sectionKey === "requirements" && (
                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={item.showpage ?? false}
                    onChange={(e) => onChange(index, "showpage", e.target.checked)}
                  />
                  แสดงในหน้าแรก
                </label>
              )}
              <button
                type="button"
                aria-label={`ลบ${title}รายการที่ ${index + 1}`}
                onClick={() => onRemove(index)}
                className="ml-auto flex min-h-10 items-center gap-1 rounded-lg px-2 text-red-700 hover:bg-red-50"
              >
                <Trash2 size={16} /> ลบ
              </button>
            </div>
            <div className={languageGrid}>
              {languages.map(({ language_slug: slug, language_name: name }) => (
                <label key={slug} className="min-w-0">
                  <span className={label}>{name || slug}</span>
                  <input
                    className={control}
                    placeholder={`กรอก${title}`}
                    value={item.text?.[slug] ?? ""}
                    onChange={(e) => onChange(index, slug, e.target.value)}
                  />
                </label>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onAdd}
        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-200 px-3 font-medium text-emerald-700 hover:bg-emerald-50"
      >
        <Plus size={17} /> เพิ่ม{title}
      </button>
    </>
  );
}

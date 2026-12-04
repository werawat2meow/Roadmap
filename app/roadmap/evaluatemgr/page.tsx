"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import EmployeeInfoCard from "@/app/roadmap/evaluate/components/EmployeeInfoCard";
import EvaluationForm, {
  EvaluationFormData,
  defaultDisciplineData,
  defaultSummaryData,
} from "@/app/roadmap/evaluate/components/EvaluationForm";
import SummarySidebar from "@/app/roadmap/evaluate/components/SummarySidebar";
import ReportPreviewModal from "@/app/roadmap/evaluate/components/ReportPreviewModal";
import SelectionModal from "@/app/roadmap/evaluatemgr/components/SelectionModal";
import { Employee } from "@/app/roadmap/types";
import { useSearchParams } from "next/navigation";
import EvaluationHistoryModal from "@/app/roadmap/evaluate/components/EvaluationHistoryModal";
import EmployeeEvaluationCompareModal from "@/app/roadmap/evaluate/components/EmployeeEvaluationCompareModal";
import { getEvaluationCycleInfo } from "@/lib/roadmap/cycleHelper";
import NominateEmployeeModal from "./components/NominateEmployeeModal";
import CycleNotificationBanner from "@/app/roadmap/components/CycleNotificationBanner";
import { useRoadmapCycleSettings } from "@/lib/roadmap/useCycleSettings";
import { useRoadmapPageLog } from "@/lib/roadmap/useRoadmapPageLog";
import EmployeeDocumentsButton from "@/app/roadmap/components/EmployeeDocumentsButton";

type SettingsCategory = {
  id: string;
  title: string;
  type: "Company Common Graound" | "Department Common Ground" | string;
  level: string;
  department_id?: string | null;
  division_id?: string | null;
  unit_id?: string | null;
  items: { id: string; topic: string; weight: number }[];
};

type ManagerUser = {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  role: string;
  menus: string[];
};

type EvaluatemgrRecord = {
  id: string;
  employee_id: string;
  status: string;
  created_at: string;
  rejection_note?: string | null;
  totalScore: number | null;
  companyScore: number | null;
  departmentScore: number | null;
  expectationScore: number | null;
  examScore: number | null;
  examMaxScore: number | null;
  maxScore: number | null;
  managerComment: string | null;
  evaluationType?: string | null;
  extra_data?: any;
  rm_evaluation_scores?: Array<{
    category_item_id: string;
    score: number | null;
    remark: string | null;
    is_included: boolean;
  }>;
  rm_evaluation_reviewers?: {
    id?: string;
    manager_id: string;
    status?: string;
  }[];
  employee?: {
    id: string;
    first_name_th: string;
    last_name_th: string;
    employee_code?: string;
  };
};

const initialFormData: EvaluationFormData = {
  companyRows: [
    {
      rowId: "company-1",
      itemId: "",
      topic: "",
      maxScore: 0,
      score: 0,
      note: "",
    },
  ],
  departmentRows: [
    {
      rowId: "department-1",
      itemId: "",
      topic: "",
      maxScore: 0,
      score: 0,
      note: "",
    },
  ],
  expectationRows: [
    {
      rowId: "expectation-1",
      itemId: "",
      topic: "",
      maxScore: 0,
      score: 0,
      note: "",
    },
  ],
  companyScore: 0,
  departmentScore: 0,
  expectationScore: 0,
  totalScore: 0,
  currentSalary: 0,
  newSalary: 0,
  managerComment: "",
  examScore: 0,
  examMaxScore: 100,
  maxScore: 100,
  summaryData: defaultSummaryData,
  disciplineData: defaultDisciplineData,
  evaluationType: "Probation",
  evaluationPeriod: "",
  evaluationPeriodContinued: "",
  newDesignation: "",
  newLevel: "",
  specialCompensation: 0,
};

const normalizeEvaluationType = (
  value?: string | null,
): "Probation" | "Performance" | "Promote" | "Progression" | "Annual evaluation" =>
  value === "Performance" || value === "Promote" || value === "Progression" || value === "Annual evaluation"
    ? value
    : "Probation";

export default function EvaluateMgrPage() {
  const { user } = useAuth();
  const reviewerId = user?.employee_id;
  const { settings: cycleSettings } = useRoadmapCycleSettings();
  const cycleInfo = getEvaluationCycleInfo(undefined, cycleSettings);
  const [isNominateOpen, setIsNominateOpen] = useState(false);
  const [hasLateSubmissionAccess, setHasLateSubmissionAccess] =
    useState(false);

  const [pendingEvaluations, setPendingEvaluations] = useState<
    EvaluatemgrRecord[]
  >([]);
  const [selectedEvaluation, setSelectedEvaluation] =
    useState<EvaluatemgrRecord | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [settingsCategories, setSettingsCategories] = useState<
    SettingsCategory[]
  >([]);
  const [managers, setManagers] = useState<ManagerUser[]>([]);
  const [formData, setFormData] = useState<EvaluationFormData>(initialFormData);
  const [selectedManagerIds, setSelectedManagerIds] = useState<string[]>([]);
  const [editingEvaluationId, setEditingEvaluationId] = useState<string | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotification, setSaveNotification] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareYear, setCompareYear] = useState(
    String(new Date().getFullYear()),
  );
  const [compareRecords, setCompareRecords] = useState<EvaluatemgrRecord[]>([]);
  useRoadmapPageLog("Evaluate MGR");

  useEffect(() => {
    if (!reviewerId) return;

    let cancelled = false;
    fetch(
      `/roadmap/api/settings/cycle/exceptions?managerId=${encodeURIComponent(
        reviewerId,
      )}`,
    )
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) {
          setHasLateSubmissionAccess(data?.success === true && data.hasAccess === true);
        }
      })
      .catch(() => {
        if (!cancelled) setHasLateSubmissionAccess(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reviewerId]);

  const fetchPendingEvaluations = useCallback(async () => {
    if (!reviewerId) return;
    const res = await fetch(
      `/roadmap/api/evaluatemgr?reviewerId=${encodeURIComponent(
        reviewerId,
      )}&status=Draft,Returned`,
    );
    const data = await res.json();
    if (res.ok && data?.success) {
      setPendingEvaluations(data.data || []);
    } else {
      console.error("load evaluatemgr list failed", data);
    }
  }, [reviewerId]);
  const fetchCompareRecords = useCallback(async () => {
    if (!selectedEvaluation) return [];

    const response = await fetch(
      `/roadmap/api/evaluations?employeeId=${encodeURIComponent(
        selectedEvaluation.employee_id,
      )}&year=${compareYear}`,
    );
    const data = await response.json();

    if (!response.ok || !data?.success) {
      console.error("Failed to load comparison data", data);
      return [];
    }

    return data.data || [];
  }, [selectedEvaluation, compareYear]);

  const fetchEmployee = useCallback(async (employeeId: string) => {
    const res = await fetch(`/roadmap/api/employees/${employeeId}`);
    const data = await res.json();
    if (res.ok && data?.success) {
      setEmployee(data.data);
    } else {
      console.error("load employee failed", data);
      setEmployee(null);
    }
  }, []);

  const mapRecordToFormData = useCallback(
    (record: EvaluatemgrRecord): EvaluationFormData => {
      const extra = record.extra_data ?? {};
      return {
        companyRows: extra.companyRows ?? initialFormData.companyRows,
        departmentRows: extra.departmentRows ?? initialFormData.departmentRows,
        expectationRows:
          extra.expectationRows ?? initialFormData.expectationRows,
        companyScore: record.companyScore ?? 0,
        departmentScore: record.departmentScore ?? 0,
        expectationScore: record.expectationScore ?? 0,
        totalScore: record.totalScore ?? 0,
        currentSalary: (record as any).currentSalary ?? 0,
        newSalary: (record as any).newSalary ?? 0,
        managerComment: record.managerComment ?? "",
        examScore: record.examScore ?? 0,
        examMaxScore: record.examMaxScore ?? 100,
        maxScore: record.maxScore ?? 100,
        summaryData: extra.summaryData ?? defaultSummaryData,
        disciplineData: extra.disciplineData ?? defaultDisciplineData,
        evaluationType: normalizeEvaluationType(record.evaluationType),
        evaluationPeriod: (record as any).evaluation_period ?? "",
        evaluationPeriodContinued:
          (record as any).evaluation_period_continued ?? "",
        newDesignation: (record as any).new_designation ?? "",
        newLevel: (record as any).new_level ?? "",
        specialCompensation: (record as any).special_compensation ?? 0,
      };
    },
    [],
  );

  const handleSelectEvaluation = useCallback(
    async (record: EvaluatemgrRecord) => {
      setSelectedEvaluation(record);
      setEditingEvaluationId(record.id);
      setSelectedManagerIds(
        record.rm_evaluation_reviewers?.map((rev) => rev.manager_id) ?? [],
      );
      setFormData(mapRecordToFormData(record));
      await fetchEmployee(record.employee_id);
      setIsSelectOpen(false);
    },
    [fetchEmployee, mapRecordToFormData],
  );

  useEffect(() => {
    if (!reviewerId) return;
    let canceled = false;

    async function loadPendingEvaluations() {
      const res = await fetch(
        `/roadmap/api/evaluatemgr?reviewerId=${encodeURIComponent(
          reviewerId,
        )}&status=Draft,Returned`,
      );
      const data = await res.json();
      if (canceled) return;
      if (res.ok && data?.success) {
        setPendingEvaluations(data.data || []);
      } else {
        console.error("load evaluatemgr list failed", data);
      }
    }

    loadPendingEvaluations();
    return () => {
      canceled = true;
    };
  }, [reviewerId]);

  useEffect(() => {
    async function loadSettings() {
      const res = await fetch("/roadmap/api/settings");
      const data = await res.json();
      if (res.ok && data?.success) {
        setSettingsCategories(data.data || []);
      }
    }
    loadSettings();
  }, []);

  useEffect(() => {
    let canceled = false;

    async function loadManagers() {
      try {
        const res = await fetch("/roadmap/api/user-access");
        const data = await res.json();

        if (canceled) return;

        if (!res.ok || !data?.success) {
          console.error("load managers failed", data);
          return;
        }

        const managerUsers = (data.data || []).filter(
          (user: ManagerUser) => user.role === "Manager",
        );

        setManagers(managerUsers);
      } catch (error) {
        if (!canceled) {
          console.error("load managers failed", error);
        }
      }
    }

    loadManagers();

    return () => {
      canceled = true;
    };
  }, []);

  const companyGround = useMemo(() => {
    if (!employee) return [];
    return settingsCategories.filter(
      (cat) =>
        cat.type === "Company Common Ground" && cat.level === employee.level,
    );
  }, [employee, settingsCategories]);

  const departmentGround = useMemo(() => {
    if (!employee) return [];
    return settingsCategories.filter((cat) => {
      if (cat.type !== "Department Common Ground") return false;
      if (cat.level !== employee.level) return false;
      if (cat.unit_id && employee.unitId)
        return cat.unit_id === employee.unitId;
      if (cat.division_id && employee.divisionId)
        return cat.division_id === employee.divisionId;
      if (cat.department_id && employee.departmentId)
        return cat.department_id === employee.departmentId;
      return false;
    });
  }, [employee, settingsCategories]);

  const handleFormChange = useCallback((next: Partial<EvaluationFormData>) => {
    setFormData((prev) => ({ ...prev, ...next }));
  }, []);

  const selectedFormType = normalizeEvaluationType(
    selectedEvaluation?.evaluationType,
  );

  const isCycleEvaluation = selectedFormType !== "Probation";
  const isLateSubmissionEligible = [
    "Performance",
    "Promote",
    "Progression",
  ].includes(selectedFormType);
  const isFormLocked =
    isCycleEvaluation &&
    cycleInfo.isManagerLocked &&
    !(isLateSubmissionEligible && hasLateSubmissionAccess);

  const sendEvaluationPayload = async (status: "Draft" | "Submitted") => {
    if (!reviewerId || !selectedEvaluation) return;

    setIsSaving(true);
    setError(null);

    const payload = {
      evaluationId: selectedEvaluation.id,
      employeeId: selectedEvaluation.employee_id,
      evaluatorId: reviewerId,
      evaluationType: selectedFormType,
      status,
      ...formData,
      managerIds: selectedManagerIds,
      scores: [
        ...formData.companyRows.map((row) => ({
          categoryItemId: row.itemId,
          score: row.score,
          remark: row.note || null,
          isIncluded: true,
        })),
        ...formData.departmentRows.map((row) => ({
          categoryItemId: row.itemId,
          score: row.score,
          remark: row.note || null,
          isIncluded: true,
        })),
      ],
      extra_data: {
        companyRows: formData.companyRows,
        departmentRows: formData.departmentRows,
        expectationRows: formData.expectationRows,
        summaryData: formData.summaryData,
        disciplineData: formData.disciplineData,
        evaluationPeriod: formData.evaluationPeriod,
        evaluationPeriodContinued: formData.evaluationPeriodContinued,
        newDesignation: formData.newDesignation,
        newLevel: formData.newLevel,
        specialCompensation: formData.specialCompensation,
        currentSalary: formData.currentSalary,
        newSalary: formData.newSalary,
      },
    };

    const res = await fetch("/roadmap/api/evaluations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    setIsSaving(false);

    if (!res.ok || !data?.success) {
      setError(data?.error || "Save failed");
      return;
    }

    if (status === "Submitted") {
      if (data.isFullyCompleted) {
        setSaveNotification(
          "ประเมินครบทุกคนแล้ว! ระบบรวมคะแนนเฉลี่ยและส่งผลไปยัง Management เรียบร้อยแล้ว",
        );
      } else {
        setSaveNotification(
          data.message ||
            `บันทึกคะแนนของคุณเรียบร้อยแล้ว (รอผู้ประเมินท่านอื่น ${data.submittedCount}/${data.totalReviewers})`,
        );
      }
    } else {
      setSaveNotification("Save Draft เรียบร้อยแล้ว");
    }

    setTimeout(() => setSaveNotification(null), 3500);
    await fetchPendingEvaluations();
  };

  const handleSaveDraft = async () => sendEvaluationPayload("Draft");
  const handleSubmit = async () => sendEvaluationPayload("Submitted");

  const handlePreview = async () => {
    if (!selectedEvaluation) return;
    setIsLoadingPreview(true);
    const res = await fetch(
      `/roadmap/api/reports/evaluation-preview?id=${encodeURIComponent(
        selectedEvaluation.id,
      )}`,
    );
    const json = await res.json();
    if (res.ok && json?.success) {
      setPreviewData(json.data);
      setIsPreviewOpen(true);
    }
    setIsLoadingPreview(false);
  };

  const searchParams = useSearchParams();
  const urlEvaluationId = searchParams.get("evaluationId");
  const isReadOnly = searchParams.get("readonly") === "true";

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyRecords, setHistoryRecords] = useState<EvaluatemgrRecord[]>([]);

  const fetchHistory = useCallback(async () => {
    if (!reviewerId) return;
    const res = await fetch(
      `/roadmap/api/evaluatemgr?reviewerId=${encodeURIComponent(
        reviewerId,
      )}&status=Draft,Returned`,
    );
    const data = await res.json();
    if (res.ok && data?.success) setHistoryRecords(data.data || []);
  }, [reviewerId]);

  const handleDeleteEvaluation = useCallback(
    async (record: EvaluatemgrRecord) => {
      if (!window.confirm("ต้องการลบบันทึกนี้?")) return;
      await fetch(`/roadmap/api/evaluations?id=${record.id}`, {
        method: "DELETE",
      });
      await fetchHistory();
    },
    [fetchHistory],
  );

  useEffect(() => {
    if (!urlEvaluationId) return;

    async function loadPreview() {
      const res = await fetch(
        `/roadmap/api/reports/evaluation-preview?id=${encodeURIComponent(urlEvaluationId!)}`,
      );
      const json = await res.json();
      if (!res.ok || !json.success) return;

      const d = json.data;

      // map companyItems → RowState[]
      const toRows = (items: any[], prefix: string) =>
        (items ?? [])
          .filter((item: any) => item.topic || item.id)
          .map((item: any, i: number) => ({
            rowId: `${prefix}-${i}`,
            itemId: item.id || "",
            topic: item.topic || "",
            maxScore: Number(item.weight) || 0,
            score: Number(item.score) || 0,
            note: item.remark || "",
          }));

      const mapped: EvaluationFormData = {
        companyRows: toRows(d.companyItems, "company"),
        departmentRows: toRows(d.departmentItems, "department"),
        expectationRows: toRows(d.expectationItems, "expectation"),
        companyScore: d.companyScore ?? 0,
        departmentScore: d.departmentScore ?? 0,
        expectationScore: d.expectationScore ?? 0,
        totalScore: d.totalScore ?? 0,
        currentSalary: Number(d.currentSalary) || 0,
        newSalary: Number(d.newSalary) || 0,
        managerComment: d.managerComment || "",
        examScore: d.examScore ?? 0,
        examMaxScore: 100,
        maxScore: d.maxScore ?? 100,
        summaryData: d.summaryData || defaultSummaryData,
        disciplineData: d.disciplineData || defaultDisciplineData,
        evaluationType: normalizeEvaluationType(d.evaluationType),
        evaluationPeriod: d.evaluationPeriod || "",
        evaluationPeriodContinued: d.evaluationPeriodContinued || "",
        newDesignation: d.newDesignation || "",
        newLevel: d.newLevel || "",
        specialCompensation: Number(d.specialCompensation) || 0,
      };

      setFormData(mapped);
      setEditingEvaluationId(urlEvaluationId);

      setSelectedEvaluation({
        id: urlEvaluationId!,
        employee_id: d.employeeId,
        status: d.status,
        created_at: "",
        totalScore: d.totalScore,
        companyScore: d.companyScore,
        departmentScore: d.departmentScore,
        expectationScore: d.expectationScore,
        examScore: d.examScore,
        examMaxScore: null,
        maxScore: d.maxScore,
        managerComment: d.managerComment,
        evaluationType: d.evaluationType,
      });

      setEmployee({
        id: d.employeeId,
        employeeCode: d.employeeCode || "",
        name: d.employeeName || "",
        department: d.department || "",
        branch: d.company || "",
        division: d.division || "",
        unit: d.unit || "",
        role: d.position || "",
        level: d.level || "",
        hireDate: d.startDate || "",
        avatar: "",
        status: "Active",
      });
    }

    loadPreview();
  }, [urlEvaluationId]);

  const renderForm = () => (
    <EvaluationForm
      formType={selectedFormType}
      readOnly={isReadOnly}
      employeeLevel={employee?.level}
      companyGround={companyGround}
      departmentGround={departmentGround}
      formData={formData}
      onFormChange={handleFormChange}
    />
  );

  return (
    <div className="p-4 md:p-8 bg-gray-100 min-h-screen">
      <div className="mb-4">
        <CycleNotificationBanner />
      </div>
      {saveNotification && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-5 text-center text-white shadow-xl">
            <p className="text-base font-semibold">{saveNotification}</p>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Evaluate MGR</h1>
          <p className="text-sm text-slate-500">
            เลือกพนักงานที่มี Draft จาก HR แล้วทำการประเมินต่อ
          </p>
        </div>
        <div className="flex gap-3">
          <button
            data-nominate-btn
            disabled={!cycleInfo.isNominationPeriod}
            title={
              cycleInfo.isNominationPeriod
                ? `ช่วงวันที่ ${cycleSettings.nominationStartDay}-${cycleSettings.nominationEndDay}: เสนอรายชื่อพนักงานเข้าแผนประเมิน`
                : `ปุ่มนี้จะกดได้เฉพาะวันที่ ${cycleSettings.nominationStartDay}-${cycleSettings.nominationEndDay}`
            }
            onClick={() => {
              if (!cycleInfo.isNominationPeriod) {
                window.alert(
                  `ระบบเปิดรับเสนอรายชื่อเฉพาะวันที่ ${cycleSettings.nominationStartDay}-${cycleSettings.nominationEndDay}`,
                );
                return;
              }
              setIsNominateOpen(true);
            }}
            className={`flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold shadow-md transition-all active:scale-95 ${
              cycleInfo.isNominationPeriod
                ? "cursor-pointer bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600 shadow-emerald-200/50 animate-pulse"
                : "cursor-not-allowed bg-slate-100 text-slate-400 border-none opacity-60"
            }`}
          >
            + เสนอชื่อพนักงาน
          </button>
          {!isReadOnly && (
            <button
              onClick={async () => {
                await fetchHistory();
                setIsHistoryOpen(true);
              }}
              className="flex items-center gap-2 rounded-3xl bg-gradient-to-r from-amber-400 to-yellow-500 px-5 py-3 text-sm font-bold text-slate-800 shadow-md hover:from-amber-500 hover:to-yellow-600 transition-all duration-150 active:scale-95 cursor-pointer"
            >
              ประวัติ
            </button>
          )}
          {!isReadOnly && (
            <button
              onClick={async () => {
                if (!selectedEvaluation) {
                  window.alert("กรุณาเลือกพนักงานก่อน");
                  return;
                }

                const records = await fetchCompareRecords();
                setCompareRecords(records as any[]);
                setIsCompareOpen(true);
              }}
              className="flex items-center gap-2 rounded-3xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md hover:from-cyan-600 hover:to-blue-700 transition-all duration-150 active:scale-95 cursor-pointer"
            >
              เปรียบเทียบ
            </button>
          )}
          {!isReadOnly && (
            <button
              data-select-evaluation-btn
              onClick={() => setIsSelectOpen(true)}
              className="flex items-center gap-2 rounded-3xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md hover:from-blue-700 hover:to-indigo-700 transition-all duration-150 active:scale-95 cursor-pointer"
            >
              เลือกพนักงาน
            </button>
          )}
        </div>
      </div>

      {isSelectOpen && (
        <SelectionModal
          records={pendingEvaluations}
          onSelect={handleSelectEvaluation}
          onClose={() => setIsSelectOpen(false)}
        />
      )}

      {selectedEvaluation ? (
        <>
          <EmployeeInfoCard
            employee={
              employee ?? {
                id: selectedEvaluation.employee_id,
                name: selectedEvaluation.employee_id,
                employeeCode: selectedEvaluation.employee_id,
                department: "",
                branch: "",
                division: "",
                unit: "",
                role: "",
                hireDate: "",
                level: "",
                avatar: "",
                status: "Active",
              }
            }
            evaluationType={selectedFormType}
            historyCount={0}
            onHistoryClick={() => setIsSelectOpen(true)}
            showChangeEmployee={false}
            showHistoryButton={false}
          />

          <div className="mb-4 flex justify-end">
            <EmployeeDocumentsButton
              employeeId={employee?.id || selectedEvaluation.employee_id}
            />
          </div>

          {selectedEvaluation?.status === "Returned" &&
            selectedEvaluation.rejection_note && (
              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                <p className="font-semibold">รายการนี้ถูกตีกลับเพื่อแก้ไข</p>
                <p className="mt-1">{selectedEvaluation.rejection_note}</p>
              </div>
            )}

          {/* Nominate Employee Button */}
          {isFormLocked && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 font-semibold flex items-center justify-between">
              <span>
                ⚠️ ขณะนี้ระบบปิดรับผลการประเมินประจำรอบแล้ว (สิ้นสุดกำหนดวันที่{" "}
                {cycleSettings.managerLockDay})
                จึงไม่สามารถบันทึกหรือส่งผลประเมินได้
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">{renderForm()}</div>

            <div>
              <SummarySidebar
                allFormData={formData}
                managers={managers}
                selectedManagerIds={selectedManagerIds}
                isEditing={Boolean(editingEvaluationId)}
                isSaving={isSaving}
                onManagerCommentChange={(value) =>
                  handleFormChange({ managerComment: value })
                }
                onCurrentSalaryChange={(value) =>
                  handleFormChange({ currentSalary: value })
                }
                onNewSalaryChange={(value) =>
                  handleFormChange({ newSalary: value })
                }
                onExamScoreChange={(value) =>
                  handleFormChange({ examScore: value })
                }
                onExamMaxScoreChange={(value) =>
                  handleFormChange({ examMaxScore: value })
                }
                onMaxScoreChange={(value) =>
                  handleFormChange({ maxScore: value })
                }
                onSubmit={
                  isFormLocked
                    ? () =>
                        window.alert(
                          `ระบบปิดรับผลการประเมินประจำรอบแล้ว (สิ้นสุดกำหนดวันที่ ${cycleSettings.managerLockDay})`,
                        )
                    : isReadOnly
                      ? undefined
                      : handleSubmit
                }
                showSaveDraft={false}
              />
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          กดปุ่ม “เลือกพนักงาน” เพื่อเปิด modal
          แล้วเลือกรายชื่อพนักงานที่ต้องประเมิน
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      <ReportPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        data={previewData}
      />
      <EvaluationHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        records={historyRecords.map((record) => ({
          ...record,
          employeeName: record.employee
            ? `${record.employee.first_name_th} ${record.employee.last_name_th}`.trim()
            : "",
        }))}
        onEdit={(record) => {
          setIsHistoryOpen(false);
          handleSelectEvaluation(record as EvaluatemgrRecord);
        }}
        onDelete={(record) =>
          handleDeleteEvaluation(record as EvaluatemgrRecord)
        }
      />
      <EmployeeEvaluationCompareModal
        open={isCompareOpen}
        onClose={() => setIsCompareOpen(false)}
        records={compareRecords as any[]}
      />
      <NominateEmployeeModal
        isOpen={isNominateOpen}
        onClose={() => setIsNominateOpen(false)}
        reviewerId={reviewerId || ""}
        onSuccess={() => {
          fetchHistory();
        }}
      />
    </div>
  );
}

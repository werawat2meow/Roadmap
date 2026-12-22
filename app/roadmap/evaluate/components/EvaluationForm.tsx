import { Building, Users, Target, ClipboardList } from "lucide-react";
import EvaluationSection from "./EvaluationSection";
import EvaluationSummaryPanel, {
  SummaryPanelData,
  defaultSummaryData,
} from "./EvaluationSummaryPanel";
import DisciplineSummaryPanel, {
  DisciplinePanelData,
  defaultDisciplineData,
} from "./DisciplineSummaryPanel";

export type { SummaryPanelData, DisciplinePanelData };
export { defaultSummaryData, defaultDisciplineData };

type CategoryItem = {
  id: string;
  topic: string;
  weight: number;
};

type CategoryData = {
  id: string;
  title: string;
  type: string;
  level: string;
  items: CategoryItem[];
};

type ManagerUser = {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  role: string;
  menus: string[];
};

export type RowState = {
  rowId: string;
  itemId: string; // UUID for Company/Department dropdown
  topic: string; // free text for Expectations
  maxScore: number;
  score: number;
  note: string;
};

export type EvaluationFormData = {
  companyRows: RowState[];
  departmentRows: RowState[];
  expectationRows: RowState[];
  companyScore: number;
  departmentScore: number;
  expectationScore: number;
  totalScore: number;
  currentSalary: number;
  newSalary: number;
  managerComment: string;
  examScore: number;
  examMaxScore: number;
  maxScore: number;
  evaluationType: string;
  summaryData: SummaryPanelData;
  disciplineData: DisciplinePanelData;
  evaluationPeriod: string;
  evaluationPeriodContinued: string;
  newDesignation: string;
  newLevel: string;
  specialCompensation: number;
};

type EvaluationFormProps = {
  formType: "Probation" | "Performance" | "Promote" | "Progression" | "Annual evaluation";
  companyGround?: CategoryData[];
  departmentGround?: CategoryData[];
  employeeLevel?: string;
  readOnly?: boolean;
  managers?: ManagerUser[];
  formData?: EvaluationFormData;
  onFormChange?: (next: Partial<EvaluationFormData>) => void;
  showDepartmentWarning?: boolean;
  departmentWarningText?: React.ReactNode
};

const makeRow = (prefix: string): RowState => ({
  rowId: `${prefix}-1`,
  itemId: "",
  topic: "",
  maxScore: 0,
  score: 0,
  note: "",
});

const calcScore = (rows: RowState[]) =>
  rows.reduce(
    (sum, row) => sum + (Number.isFinite(row.score) ? row.score : 0),
    0,
  );
const calcMaxScore = (rows: RowState[]) =>
  rows.reduce(
    (sum, row) => sum + (Number.isFinite(row.maxScore) ? row.maxScore : 0),
    0,
  );

export default function EvaluationForm({
  formType,
  companyGround = [],
  departmentGround = [],
  employeeLevel,
  readOnly = false,
  formData,
  onFormChange,
  showDepartmentWarning,
departmentWarningText,
}: EvaluationFormProps) {
  const selectedLevel =
    employeeLevel ||
    companyGround[0]?.level ||
    departmentGround[0]?.level ||
    "P4";

  const companyOptions = companyGround[0]?.items ?? [];
  const departmentOptions = departmentGround[0]?.items ?? [];

  // Fall back to a single empty row when parent hasn't initialized yet
  const companyRows =
    formData?.companyRows?.length > 0
      ? formData.companyRows
      : [makeRow("company")];
  const departmentRows =
    formData?.departmentRows?.length > 0
      ? formData.departmentRows
      : [makeRow("department")];
  const expectationRows =
    formData?.expectationRows?.length > 0
      ? formData.expectationRows
      : [makeRow("expectation")];
  const summaryData = formData?.summaryData ?? defaultSummaryData;
  const disciplineData = formData?.disciplineData ?? defaultDisciplineData;

  // Single notify helper — always recomputes scores from the latest rows
  const notify = (updates: Partial<EvaluationFormData>) => {
    const nextCompany = updates.companyRows ?? companyRows;
    const nextDept = updates.departmentRows ?? departmentRows;
    const nextExp = updates.expectationRows ?? expectationRows;
    const cs = calcScore(nextCompany);
    const ds = calcScore(nextDept);
    const es = calcScore(nextExp);
    const max =
      calcMaxScore(nextCompany) +
      calcMaxScore(nextDept) +
      calcMaxScore(nextExp);

    onFormChange?.({
      ...updates,
      companyScore: cs,
      departmentScore: ds,
      expectationScore: es,
      totalScore: cs + ds + es,
      maxScore: max,
    });
  };

  // ─── Company row handlers ───────────────────────────────────────────────
  const updateCompanyRow = (rowId: string, next: Partial<RowState>) =>
    notify({
      companyRows: companyRows.map((r) =>
        r.rowId === rowId ? { ...r, ...next } : r,
      ),
    });
  const addCompanyRow = () =>
    notify({
      companyRows: [
        ...companyRows,
        {
          rowId: `${Date.now()}`,
          itemId: "",
          topic: "",
          maxScore: 0,
          score: 0,
          note: "",
        },
      ],
    });
  const removeCompanyRow = (rowId: string) =>
    notify({ companyRows: companyRows.filter((r) => r.rowId !== rowId) });

  // ─── Department row handlers ────────────────────────────────────────────
  const updateDepartmentRow = (rowId: string, next: Partial<RowState>) =>
    notify({
      departmentRows: departmentRows.map((r) =>
        r.rowId === rowId ? { ...r, ...next } : r,
      ),
    });
  const addDepartmentRow = () =>
    notify({
      departmentRows: [
        ...departmentRows,
        {
          rowId: `${Date.now()}`,
          itemId: "",
          topic: "",
          maxScore: 0,
          score: 0,
          note: "",
        },
      ],
    });
  const removeDepartmentRow = (rowId: string) =>
    notify({ departmentRows: departmentRows.filter((r) => r.rowId !== rowId) });

  // ─── Expectation row handlers ───────────────────────────────────────────
  const updateExpectationRow = (rowId: string, next: Partial<RowState>) =>
    notify({
      expectationRows: expectationRows.map((r) =>
        r.rowId === rowId ? { ...r, ...next } : r,
      ),
    });
  const addExpectationRow = () =>
    notify({
      expectationRows: [
        ...expectationRows,
        {
          rowId: `${Date.now()}`,
          itemId: "",
          topic: "",
          maxScore: 0,
          score: 0,
          note: "",
        },
      ],
    });
  const removeExpectationRow = (rowId: string) =>
    notify({
      expectationRows: expectationRows.filter((r) => r.rowId !== rowId),
    });

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 rounded-lg border border-gray-200 mb-6">
        <div className="flex justify-between items-center bg-blue-600 text-white -m-4 mb-0 p-3 rounded-t-lg">
          <div className="flex items-center gap-2">
            <ClipboardList size={20} />
            <h3 className="font-bold">Data</h3>
          </div>
        </div>

        <div className="mt-4 grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-2">
            <span className="text-sm font-medium text-gray-500">
              ระยะเวลาในการประเมินปกติ
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="date"
                value={(formData?.evaluationPeriod ?? "").split(" - ")[0] ?? ""}
                onChange={(event) => {
                  const end =
                    (formData?.evaluationPeriod ?? "").split(" - ")[1] ?? "";
                  onFormChange?.({
                    evaluationPeriod: `${event.target.value}${
                      end ? ` - ${end}` : ""
                    }`,
                  });
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-500 placeholder-slate-400"
              />
              <input
                type="date"
                value={(formData?.evaluationPeriod ?? "").split(" - ")[1] ?? ""}
                onChange={(event) => {
                  const start =
                    (formData?.evaluationPeriod ?? "").split(" - ")[0] ?? "";
                  onFormChange?.({
                    evaluationPeriod: `${start ? `${start} - ` : ""}${
                      event.target.value
                    }`,
                  });
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-500 placeholder-slate-400"
              />
            </div>
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium text-gray-500">
              ตำแหน่งใหม่
            </span>
            <input
              type="text"
              value={formData?.newDesignation ?? ""}
              onChange={(event) =>
                onFormChange?.({ newDesignation: event.target.value })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-500 placeholder-slate-400"
            />
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium text-gray-500">ระดับใหม่</span>
            <input
              type="text"
              value={formData?.newLevel ?? ""}
              onChange={(event) =>
                onFormChange?.({ newLevel: event.target.value })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-500 placeholder-slate-400"
            />
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium text-gray-500">
              ระยะเวลาในการประเมิน ( ต่อ )
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="date"
                value={
                  (formData?.evaluationPeriodContinued ?? "").split(" - ")[0] ??
                  ""
                }
                onChange={(event) => {
                  const end =
                    (formData?.evaluationPeriodContinued ?? "").split(
                      " - ",
                    )[1] ?? "";
                  onFormChange?.({
                    evaluationPeriodContinued: `${event.target.value}${
                      end ? ` - ${end}` : ""
                    }`,
                  });
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-500 placeholder-slate-400"
              />
              <input
                type="date"
                value={
                  (formData?.evaluationPeriodContinued ?? "").split(" - ")[1] ??
                  ""
                }
                onChange={(event) => {
                  const start =
                    (formData?.evaluationPeriodContinued ?? "").split(
                      " - ",
                    )[0] ?? "";
                  onFormChange?.({
                    evaluationPeriodContinued: `${start ? `${start} - ` : ""}${
                      event.target.value
                    }`,
                  });
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-500 placeholder-slate-400"
              />
            </div>
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium text-gray-500">
              ค่าตอบแทนพิเศษ
            </span>
            <input
              type="number"
              value={formData?.specialCompensation ?? 0}
              onChange={(event) =>
                onFormChange?.({
                  specialCompensation: Number(event.target.value),
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-500 placeholder-slate-400"
            />
          </label>
        </div>
      </div>
      <EvaluationSection
        title="Company Common Ground"
        icon={<Building size={20} />}
        level={selectedLevel}
        rows={companyRows}
        options={companyOptions}
        readOnly={readOnly}
        onChangeRow={updateCompanyRow}
        onAddRow={addCompanyRow}
        onRemoveRow={removeCompanyRow}
      />

      <EvaluationSection
        title="Department Common Ground"
        icon={<Users size={20} />}
        level={selectedLevel}
        rows={departmentRows}
        options={departmentOptions}
        readOnly={readOnly}
        onChangeRow={updateDepartmentRow}
        onAddRow={addDepartmentRow}
        onRemoveRow={removeDepartmentRow}
        footerWarning={
          showDepartmentWarning ? (departmentWarningText ?? null) : null
        }
      />

      <EvaluationSection
        title="Expectations"
        icon={<Target size={20} />}
        level={selectedLevel}
        rows={expectationRows}
        options={[]}
        readOnly={readOnly}
        onChangeRow={updateExpectationRow}
        onAddRow={addExpectationRow}
        onRemoveRow={removeExpectationRow}
      />

      <EvaluationSummaryPanel
        totalScore={formData?.totalScore ?? 0}
        maxScore={formData?.maxScore ?? 100}
        summaryData={summaryData}
        onSummaryChange={(updates) =>
          onFormChange?.({ summaryData: { ...summaryData, ...updates } })
        }
      />

      <DisciplineSummaryPanel
        disciplineData={disciplineData}
        onDisciplineChange={(updates) =>
          onFormChange?.({ disciplineData: { ...disciplineData, ...updates } })
        }
      />
    </div>
  );
}

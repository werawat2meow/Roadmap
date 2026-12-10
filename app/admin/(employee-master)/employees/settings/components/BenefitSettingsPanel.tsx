"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";

type Level = { id: string; level_code: string; level_name: string; sort_order: number; status?: string | null };
type BenefitRule = {
  id: string;
  position_level: string;
  quota_amount: number | null;
  quota_unit: string | null;
  quota_frequency: string | null;
  min_service_months: number | null;
  max_service_months: number | null;
  min_age: number | null;
  max_age: number | null;
  probation_required: boolean;
  is_unlimited: boolean;
  priority: number;
  is_active: boolean;
  scope_text: string | null;
  condition_text: string | null;
};
type Benefit = { id: string; category_id: string; benefit_code: string; benefit_name: string; description?: string | null; benefit_type?: string | null; rules: BenefitRule[] };
type Category = { id: string; category_code: string; category_name: string; benefits: Benefit[] };

const request = async (options?: RequestInit) => {
  const response = await fetch("/api/admin/benefit-settings", { ...options, cache: "no-store" });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || "ไม่สามารถดำเนินการได้");
  return result;
};

export default function BenefitSettingsPanel() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [selectedLevelIds, setSelectedLevelIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categoryCode, setCategoryCode] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [benefitDraft, setBenefitDraft] = useState<Record<string, string>>({});
  const [categoryTarget, setCategoryTarget] = useState<Category | null>(null);
  const [bulkCategoryTarget, setBulkCategoryTarget] = useState<Category | null>(null);
  const [bulkBenefitId, setBulkBenefitId] = useState("");
  const [bulkSelectedLevelIds, setBulkSelectedLevelIds] = useState<string[]>([]);
  const [categorySelectedLevelIds, setCategorySelectedLevelIds] = useState<string[]>([]);
  const [editingRule, setEditingRule] = useState<{ benefit: Benefit; level: Level; rule?: BenefitRule } | null>(null);
  const [ruleForm, setRuleForm] = useState({ isActive: true, quotaAmount: "", quotaUnit: "", scopeText: "", conditionText: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await request();
      setCategories(result.data || []);
      const nextLevels = result.levels || [];
      setLevels(nextLevels);
      setSelectedLevelIds(nextLevels.filter((level: Level) => !level.status || level.status === "active").map((level: Level) => level.id));
    } catch (loadError: any) {
      setError(loadError?.message || "โหลดข้อมูลสิทธิประโยชน์ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const orderedLevels = useMemo(() => [...levels].sort((a, b) => a.sort_order - b.sort_order), [levels]);
  const selectedLevels = useMemo(() => orderedLevels.filter((level) => selectedLevelIds.includes(level.id)), [orderedLevels, selectedLevelIds]);
  const saveLevels = async () => {
    setSaving(true);
    try {
      await Promise.all(orderedLevels.map((level) => request({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource: "level", id: level.id, status: selectedLevelIds.includes(level.id) ? "active" : "inactive" }) })));
      await load();
    } catch (saveError: any) { setError(saveError?.message || "บันทึก Level ไม่สำเร็จ"); }
    finally { setSaving(false); }
  };

  const createCategory = async () => {
    if (!categoryCode.trim() || !categoryName.trim()) return;
    setSaving(true);
    try {
      await request({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource: "category", categoryCode, categoryName }) });
      setCategoryCode(""); setCategoryName(""); await load();
    } catch (saveError: any) { setError(saveError?.message || "เพิ่มหมวดไม่สำเร็จ"); }
    finally { setSaving(false); }
  };

  const createBenefit = async (categoryId: string) => {
    const value = benefitDraft[categoryId]?.trim();
    if (!value) return;
    setSaving(true);
    try {
      await request({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource: "benefit", categoryId, benefitName: value }) });
      setBenefitDraft((current) => ({ ...current, [categoryId]: "" })); await load();
    } catch (saveError: any) { setError(saveError?.message || "เพิ่มหัวข้อสิทธิประโยชน์ไม่สำเร็จ"); }
    finally { setSaving(false); }
  };

  const remove = async (resource: "category" | "benefit" | "rule", id: string) => {
    if (!window.confirm("ยืนยันการลบรายการนี้หรือไม่?")) return;
    setSaving(true);
    try {
      await request({ method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource, id }) });
      await load();
    } catch (deleteError: any) { setError(deleteError?.message || "ลบข้อมูลไม่สำเร็จ"); }
    finally { setSaving(false); }
  };
  const openCategoryEditor = (category: Category) => {
    setCategoryTarget(category);
    setCategorySelectedLevelIds(orderedLevels.filter((level) => category.benefits.length > 0 && category.benefits.every((benefit) => benefit.rules.some((rule) => rule.position_level === level.level_code && rule.is_active))).map((level) => level.id));
  };
  const bulkBenefits = bulkCategoryTarget?.benefits || [];

  const selectBulkBenefit = (benefitId: string) => {
    const benefit = bulkBenefits.find((item) => item.id === benefitId);
    setBulkBenefitId(benefitId);
    setBulkSelectedLevelIds(benefit ? orderedLevels.filter((level) => benefit.rules.some((rule) => rule.position_level === level.level_code && rule.is_active)).map((level) => level.id) : []);
  };

  const openBenefitBulkEditor = (category: Category) => {
    const firstBenefit = category.benefits[0];
    if (!firstBenefit) return;
    setBulkCategoryTarget(category);
    setBulkBenefitId(firstBenefit.id);
    setBulkSelectedLevelIds(orderedLevels.filter((level) => firstBenefit.rules.some((rule) => rule.position_level === level.level_code && rule.is_active)).map((level) => level.id));
  };

  const saveBulkBenefitPermissions = async () => {
    const benefit = bulkBenefits.find((item) => item.id === bulkBenefitId);
    if (!benefit) return;
    setSaving(true);
    try {
      await Promise.all(orderedLevels.map(async (level) => {
        const existing = benefit.rules.find((rule) => rule.position_level === level.level_code);
        const isActive = bulkSelectedLevelIds.includes(level.id);
        if (existing) return request({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource: "rule", id: existing.id, is_active: isActive }) });
        return request({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource: "rule", benefitId: benefit.id, positionLevel: level.level_code, isActive }) });
      }));
      setBulkCategoryTarget(null); setBulkBenefitId(""); setBulkSelectedLevelIds([]); await load();
    } catch (saveError: any) { setError(saveError?.message || "บันทึกสิทธิ์หลายรายการไม่สำเร็จ"); }
    finally { setSaving(false); }
  };
  const saveCategoryLevels = async () => {
    if (!categoryTarget) return;
    setSaving(true);
    try {
      await Promise.all(categoryTarget.benefits.flatMap((benefit) => orderedLevels.map(async (level) => {
        const existing = benefit.rules.find((rule) => rule.position_level === level.level_code);
        const isActive = categorySelectedLevelIds.includes(level.id);
        if (existing) return request({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource: "rule", id: existing.id, is_active: isActive }) });
        return request({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resource: "rule", benefitId: benefit.id, positionLevel: level.level_code, isActive }) });
      })));
      setCategoryTarget(null); setCategorySelectedLevelIds([]); await load();
    } catch (saveError: any) { setError(saveError?.message || "บันทึกสิทธิ์ของหมวดไม่สำเร็จ"); }
    finally { setSaving(false); }
  };

  const openRuleEditor = (benefit: Benefit, level: Level) => {
    const existing = benefit.rules.find((rule) => rule.position_level === level.level_code);
    setEditingRule({ benefit, level, rule: existing });
    setRuleForm({
      isActive: existing?.is_active ?? false,
      quotaAmount: existing?.quota_amount == null ? "" : String(existing.quota_amount),
      quotaUnit: existing?.quota_unit && existing.quota_unit !== "amount" ? existing.quota_unit : "",
      scopeText: existing?.scope_text || "",
      conditionText: existing?.condition_text || "",
    });
  };

  const saveRule = async () => {
    if (!editingRule) return;
    setSaving(true);
    try {
      const ruleFields = {
        is_active: ruleForm.isActive,
        quota_amount: ruleForm.quotaAmount.trim() ? Number(ruleForm.quotaAmount) : null,
        quota_unit: ruleForm.quotaUnit.trim() || null,
      };

      if (editingRule.rule) {
        await request({
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resource: "rule", id: editingRule.rule.id, ...ruleFields }),
        });
      } else {
        await request({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resource: "rule",
            benefitId: editingRule.benefit.id,
            positionLevel: editingRule.level.level_code,
            isActive: ruleForm.isActive,
            quotaAmount: ruleForm.quotaAmount.trim() ? Number(ruleForm.quotaAmount) : null,
            quotaUnit: ruleForm.quotaUnit.trim() || null,
          }),
        });
      }

      setEditingRule(null);
      await load();
    } catch (saveError: any) { setError(saveError?.message || "บันทึกสิทธิ์ไม่สำเร็จ"); }
    finally { setSaving(false); }
  };

  return <div className="benefit-settings-panel max-h-[calc(100vh-220px)] space-y-5 overflow-y-auto pr-3">
    <style>{`.benefit-settings-panel table tbody tr > td:first-child > div:nth-child(2) { display: none; }`}</style>
    {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}
    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900">Level ที่ใช้งาน</h3><p className="mt-1 text-xs text-slate-600">เลือกเฉพาะ Level ที่องค์กรใช้งาน ตารางด้านล่างจะแสดงตามที่เลือก</p></div><div className="flex gap-2"><button type="button" onClick={() => setSelectedLevelIds(orderedLevels.map((level) => level.id))} className="rounded-lg bg-gradient-to-r from-blue-500 to-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:from-blue-600 hover:to-indigo-700">เลือกทั้งหมด</button><button type="button" onClick={() => setSelectedLevelIds([])} className="rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 px-3 py-2 text-xs font-semibold text-amber-950 shadow-sm transition hover:from-amber-500 hover:to-yellow-600">ล้างทั้งหมด</button><button type="button" onClick={() => void saveLevels()} disabled={saving} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{saving ? "กำลังบันทึก..." : "บันทึก Level ที่ใช้งาน"}</button></div></div><div className="flex flex-wrap gap-2">{orderedLevels.map((level) => { const selected = selectedLevelIds.includes(level.id); return <button key={level.id} type="button" onClick={() => setSelectedLevelIds((current) => selected ? current.filter((id) => id !== level.id) : [...current, level.id])} className={`rounded-xl border px-4 py-2 text-sm font-bold ${selected ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-500"}`}>{selected ? "✓ " : ""}{level.level_code}</button>; })}</div></div>
    <div className="flex flex-wrap gap-2"><input value={categoryCode} onChange={(event) => setCategoryCode(event.target.value)} placeholder="รหัสหมวด เช่น HEALTH" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" /><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="ชื่อหมวดสิทธิประโยชน์" className="min-w-64 rounded-xl border border-slate-200 px-3 py-2 text-sm" /><button type="button" onClick={() => void createCategory()} disabled={saving || !categoryCode.trim() || !categoryName.trim()} className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-emerald-500 to-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={16} />เพิ่มหมวด</button></div>
    {loading ? <div className="flex justify-center p-10 text-slate-500"><Loader2 className="animate-spin" /></div> : categories.length === 0 ? <p className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">ยังไม่มีหมวดสิทธิประโยชน์ กรุณาเพิ่มหมวดแรก</p> : <div className="space-y-5">{categories.map((category) => <div key={category.id} className="overflow-hidden rounded-2xl border border-slate-200"><div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 px-4 py-3"><div><div className="font-bold text-slate-900">{category.category_code} · {category.category_name}</div><div className="text-xs text-slate-500">{category.benefits.length} หัวข้อย่อย</div></div><div className="flex gap-2"><button type="button" onClick={() => openBenefitBulkEditor(category)} disabled={saving || category.benefits.length === 0} className="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50">กำหนดสิทธิ์หลายรายการในหมวดนี้</button><button type="button" onClick={() => openCategoryEditor(category)} disabled={saving || category.benefits.length === 0} className="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">กำหนดสิทธิ์ของหมวด</button><button type="button" onClick={() => void remove("category", category.id)} className="text-red-500" title="ลบหมวด"><Trash2 size={16} /></button></div></div><div className="overflow-x-auto"><table className="min-w-[1000px] w-full text-sm"><thead className="bg-white text-left text-xs text-slate-500"><tr><th className="w-72 px-4 py-3">หัวข้อสิทธิประโยชน์</th>{selectedLevels.map((level) => <th key={level.id} className="px-3 py-3 text-center">{level.level_code}</th>)}<th className="px-4 py-3">จัดการ</th></tr></thead><tbody>{category.benefits.map((benefit) => <tr key={benefit.id} className="border-t border-slate-100"><td className="px-4 py-3"><div className="font-semibold">{benefit.benefit_name}</div><div className="text-xs text-slate-400">{benefit.benefit_code}</div></td>{selectedLevels.map((level) => { const rule = benefit.rules.find((item) => item.position_level === level.level_code); return <td key={level.id} className="px-3 py-3 text-center"><button type="button" onClick={() => openRuleEditor(benefit, level)} disabled={saving} className={`min-h-9 min-w-20 rounded-md border px-2 text-xs font-bold ${rule?.is_active ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-slate-300 bg-white text-slate-400"}`}>{rule?.is_active ? "✓ มีสิทธิ์" : "ไม่มีสิทธิ์"}{rule?.quota_amount != null && !rule.is_unlimited ? <span className="block font-normal">{Number(rule.quota_amount).toLocaleString()} {rule.quota_unit || ""}</span> : null}</button></td>; })}<td className="px-4 py-3"><button type="button" onClick={() => void remove("benefit", benefit.id)} className="text-red-500" title="ลบหัวข้อ"><Trash2 size={16} /></button></td></tr>)}</tbody><tfoot><tr className="border-t border-slate-100"><td colSpan={selectedLevels.length + 2} className="px-4 py-3"><div className="flex gap-2"><input value={benefitDraft[category.id] || ""} onChange={(event) => setBenefitDraft((current) => ({ ...current, [category.id]: event.target.value }))} placeholder="เพิ่มหัวข้อย่อยในหมวดนี้" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" /><button type="button" onClick={() => void createBenefit(category.id)} disabled={saving || !benefitDraft[category.id]?.trim()} className="rounded-lg bg-gradient-to-r from-emerald-500 to-green-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Plus size={15} /></button></div></td></tr></tfoot></table></div></div>)}</div>}
    {categoryTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"><h3 className="text-lg font-bold">กำหนดสิทธิ์ของหมวด</h3><p className="mt-1 text-sm text-slate-500">{categoryTarget.category_code} · {categoryTarget.category_name}</p><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">{orderedLevels.map((level) => { const selected = categorySelectedLevelIds.includes(level.id); return <button key={level.id} type="button" onClick={() => setCategorySelectedLevelIds((current) => selected ? current.filter((id) => id !== level.id) : [...current, level.id])} className={`cursor-pointer rounded-xl border px-3 py-3 text-sm font-bold transition ${selected ? "border-indigo-600 bg-indigo-600 text-white shadow-md" : "border-slate-200 bg-white text-slate-500 hover:border-indigo-300 hover:bg-indigo-50"}`}>{selected ? "✓ " : ""}{level.level_code}</button>; })}</div><div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-5"><button type="button" onClick={() => setCategoryTarget(null)} className="cursor-pointer rounded-xl bg-gradient-to-r from-red-500 to-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-red-600 hover:to-rose-800 disabled:cursor-not-allowed disabled:opacity-50">ยกเลิก</button><button type="button" onClick={() => void saveCategoryLevels()} disabled={saving} className="cursor-pointer rounded-xl bg-gradient-to-r from-indigo-500 to-violet-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:from-indigo-600 hover:to-violet-800 disabled:cursor-not-allowed disabled:opacity-50">บันทึกสิทธิ์หมวด</button></div></div></div>}
    {editingRule && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setEditingRule(null); }}><div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="benefit-rule-title"><h3 id="benefit-rule-title" className="text-lg font-bold">กำหนดสิทธิ์ {editingRule.benefit.benefit_name} · {editingRule.level.level_code}</h3><div className="mt-4 space-y-3"><label className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-semibold"><input type="checkbox" checked={ruleForm.isActive} onChange={(event) => setRuleForm((current) => ({ ...current, isActive: event.target.checked }))} className="h-4 w-4 accent-emerald-600" /> Level นี้ได้รับสิทธิประโยชน์</label><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">วงเงิน<input type="number" value={ruleForm.quotaAmount} onChange={(event) => setRuleForm((current) => ({ ...current, quotaAmount: event.target.value }))} placeholder="เช่น 30000" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">หน่วยวงเงิน<input value={ruleForm.quotaUnit} onChange={(event) => setRuleForm((current) => ({ ...current, quotaUnit: event.target.value }))} placeholder="บาท / รายการ" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label></div><label className="block text-sm font-semibold">ขอบเขต<textarea value={ruleForm.scopeText} onChange={(event) => setRuleForm((current) => ({ ...current, scopeText: event.target.value }))} placeholder="เช่น เฉพาะสังกัด, ภายในแผนก, P7-P10" rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label><label className="block text-sm font-semibold">เงื่อนไข<textarea value={ruleForm.conditionText} onChange={(event) => setRuleForm((current) => ({ ...current, conditionText: event.target.value }))} placeholder="เช่น ต้องอนุมัติ Director ก่อน" rows={2} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-normal" /></label></div><div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-5"><button type="button" onClick={() => setEditingRule(null)} disabled={saving} className="cursor-pointer rounded-lg bg-gradient-to-r from-red-500 to-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-red-600 hover:to-rose-800 disabled:cursor-not-allowed disabled:opacity-50">ยกเลิก</button><button type="button" onClick={() => void saveRule()} disabled={saving} className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "กำลังบันทึก..." : "บันทึกสิทธิ์"}</button></div></div></div>}
    {bulkBenefitId && bulkCategoryTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl"><h3 className="text-lg font-bold">กำหนดสิทธิ์หลาย Level</h3><p className="mt-1 text-sm text-slate-500">เลือกหัวข้อสิทธิประโยชน์และกำหนด Level ที่มีสิทธิ์พร้อมกัน</p><select value={bulkBenefitId} onChange={(event) => selectBulkBenefit(event.target.value)} className="mt-3 w-full cursor-pointer rounded-xl border border-slate-200 px-3 py-2 text-sm">{bulkBenefits.map((benefit) => <option key={benefit.id} value={benefit.id}>{benefit.benefit_name}</option>)}</select><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">{orderedLevels.map((level) => { const selected = bulkSelectedLevelIds.includes(level.id); return <button key={level.id} type="button" onClick={() => setBulkSelectedLevelIds((current) => selected ? current.filter((id) => id !== level.id) : [...current, level.id])} className={`cursor-pointer rounded-xl border px-3 py-3 text-sm font-bold ${selected ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-slate-500"}`}>{selected ? "✓ " : ""}{level.level_code}</button>; })}</div><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => { setBulkCategoryTarget(null); setBulkBenefitId(""); setBulkSelectedLevelIds([]); }} disabled={saving} className="cursor-pointer rounded-xl bg-gradient-to-r from-red-500 to-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-red-600 hover:to-rose-800 disabled:cursor-not-allowed disabled:opacity-50">ยกเลิก</button><button type="button" onClick={() => void saveBulkBenefitPermissions()} disabled={saving} className="cursor-pointer rounded-xl bg-gradient-to-r from-emerald-500 to-green-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-emerald-600 hover:to-green-800 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "กำลังบันทึก..." : "บันทึกสิทธิ์"}</button></div></div></div>}
  </div>;
}

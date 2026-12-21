"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { Alert, Button, Checkbox, Input, Modal, Select, Spin, message } from "antd";
import { parseAttachmentOptions } from "@/app/recruitment/lib/contracts/attachmentOptions";

import type { ContractSigner } from "@/app/recruitment/lib/contracts";
import { EMPLOYMENT_ATTACHMENT_REGISTRY } from "@/components/employment_contract_attachments/registry";
import type { EmploymentAttachmentKey } from "@/components/employment_contract_attachments/types";
import {
  DEFAULT_EMPLOYER_SIGNATURE_TYPE,
  EMPLOYER_SIGNATURE_TYPE_LABELS,
  type EmployerSignatureType,
} from "./types";

interface SelectContractSignerModalProps {
  contractId: string;
  contractIds?: string[];
  autoExport?: boolean;
  saveOnly?: boolean;
  onSaved?: (signerId: string, signatureType: EmployerSignatureType) => void;
  signerId?: string | null;
  employerSignatureType?: EmployerSignatureType | null;
  open: boolean;
  onClose: () => void;
}

interface SignerState {
  applicationId: string;
  employeeId?: string | null;
  employeeName: string;
  signers: ContractSigner[];
  signerId?: string;
  employerSignatureType: EmployerSignatureType;
}

interface ApiErrorBody {
  message?: string;
  results?: { application_id: string; success: boolean; message?: string }[];
}

const signatureOptions = Object.entries(EMPLOYER_SIGNATURE_TYPE_LABELS).map(
  ([value, label]) => ({ value: value as EmployerSignatureType, label }),
);

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return Boolean(value) && typeof value === "object" && "message" in value;
}

async function getApiErrorMessage(response: Response, fallback: string) {
  try {
    const body: unknown = await response.json();
    if (isApiErrorBody(body) && typeof body.message === "string") {
      const failed = body.results
        ?.filter((item) => !item.success)
        .map((item) => `${item.application_id}: ${item.message || "ไม่สำเร็จ"}`)
        .join("\n");
      return failed ? `${body.message}\n${failed}` : body.message;
    }
  } catch {
    // Use the fallback for non-JSON errors.
  }
  return fallback;
}

function signerLabel(signer: ContractSigner) {
  const name = signer.nameTH || signer.nameEN || signer.id;
  const position = signer.positionTH || signer.positionEN;
  return position ? `${name} — ${position}` : name;
}

function filenameFromResponse(response: Response, fallback: string) {
  const disposition = response.headers.get("Content-Disposition") || "";
  const encoded = disposition.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
  const plain = disposition.match(/filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
  const raw = encoded ? decodeURIComponent(encoded.trim()) : plain?.[1] || plain?.[2];
  return (raw || fallback).split(/[\\/]/).pop() || fallback;
}

async function readSignerState(applicationId: string): Promise<SignerState> {
  const response = await fetch(
    `/recruitment/api/contracts/${encodeURIComponent(applicationId)}/signers`,
    { cache: "no-store" },
  );
  if (!response.ok) {
    throw new Error(await getApiErrorMessage(response, "ไม่สามารถโหลดรายชื่อผู้ลงนามได้"));
  }
  const body = (await response.json()) as {
    data?: ContractSigner[];
    currentSignerId?: string | null;
    currentEmployerSignatureType?: EmployerSignatureType | null;
    employeeName?: string;
    employeeId?: string | null;
  };
  const signers = Array.isArray(body.data) ? body.data : [];
  return {
    applicationId,
    employeeName: body.employeeName || applicationId,
    employeeId: body.employeeId,
    signers,
    signerId: body.currentSignerId || undefined,
    employerSignatureType:
      body.currentEmployerSignatureType || DEFAULT_EMPLOYER_SIGNATURE_TYPE,
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

const todayInBangkok = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
type Person = { value: string; label: string; manual?: boolean };

function PersonSelect({ label, rows, value, exclude, disabled, onChange }: {
  label: string;
  rows: SignerState[];
  value?: Person;
  exclude?: string;
  disabled: boolean;
  onChange: (person?: Person) => void;
}) {
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const applicationId = value?.manual ? undefined : rows[0]?.applicationId;
  useEffect(() => {
    if (!applicationId) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setFailed(false);
      try {
        const res = await fetch(`/recruitment/api/contracts/${encodeURIComponent(applicationId)}/attachment-people?q=${encodeURIComponent(query)}`,
          { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error();
        const result = await res.json();
        if (!controller.signal.aborted) setPeople(result);
      } catch {
        if (!controller.signal.aborted) {
          setPeople([]);
          setFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [applicationId, query]);
  return (
    <div className="min-w-0">
      <div className="mb-1 flex justify-between gap-2">
        <span>{label} *</span>
        <button type="button" disabled={disabled} className="text-indigo-700" onClick={() => {
          setQuery("");
          onChange(value?.manual ? undefined : { manual: true, value: "", label: "" });
        }}>{value?.manual ? "เลือกจากรายชื่อ" : "พิมพ์ชื่อเอง"}</button>
      </div>
      {value?.manual ? <Input aria-label={label} required maxLength={120} disabled={disabled}
        placeholder="กรอกชื่อ-นามสกุล" value={value.label}
        onChange={event => onChange({ manual: true, value: "", label: event.target.value })} /> :
      <Select<Person> className="w-full" aria-label={label} showSearch allowClear labelInValue
        disabled={disabled} loading={loading} value={value} filterOption={false}
        placeholder="ค้นหาชื่อหรือรหัสพนักงาน" onSearch={setQuery}
        options={people.filter(p => p.value !== exclude && !rows.some(row => row.employeeId === p.value))}
        onChange={person => { onChange(person); setQuery(""); }}
        notFoundContent={loading ? "กำลังค้นหา…" : failed ? "ค้นหาไม่สำเร็จ กรุณาลองใหม่" : "ไม่พบพนักงาน"} />}
    </div>
  );
}

export function SelectContractSignerModal({
  contractId,
  contractIds,
  autoExport = false,
  saveOnly = false,
  onSaved,
  signerId,
  employerSignatureType,
  open,
  onClose,
}: SelectContractSignerModalProps) {
  const ids = useMemo(
    () => (contractIds?.length ? contractIds : [contractId]),
    [contractId, contractIds],
  );
  const isBatch = ids.length > 1;
  const [rows, setRows] = useState<SignerState[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string>();
  const [report, setReport] = useState<string>();
  const [bulkSignerId, setBulkSignerId] = useState<string>();
  const [bulkSignatureType, setBulkSignatureType] =
    useState<EmployerSignatureType>(DEFAULT_EMPLOYER_SIGNATURE_TYPE);
  const [attachmentKeys, setAttachmentKeys] = useState<EmploymentAttachmentKey[]>([]);
  const [orientationDate, setOrientationDate] = useState(todayInBangkok);
  const [orientationLocation, setOrientationLocation] = useState("");
  const [businessRate, setBusinessRate] = useState("");
  const [briefedBy, setBriefedBy] = useState<Person>();
  const [one, setOne] = useState<Person>();
  const [two, setTwo] = useState<Person>();
  const driving = attachmentKeys.includes("driving_accident");
  const tip = attachmentKeys.includes("restaurant_staff_trip");
  const details = parseAttachmentOptions(attachmentKeys, {
    orientationDate, orientationLocation, businessRate,
    briefedById: briefedBy?.value, briefedByName: briefedBy?.manual ? briefedBy.label : undefined,
    witnessOneId: one?.value, witnessOneName: one?.manual ? one.label : undefined,
    witnessTwoId: two?.value, witnessTwoName: two?.manual ? two.label : undefined,
  });
  const lock = useRef(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all(ids.map(readSignerState))
      .then((loaded) => {
        if (cancelled) return;
        setError(undefined);
        setReport(undefined);
        setAttachmentKeys([]);
        setOrientationDate(todayInBangkok());
        setOrientationLocation("");
        setBusinessRate("");
        setBriefedBy(undefined);
        setOne(undefined);
        setTwo(undefined);
        const next = loaded.map((row, index) => ({
          ...row,
          signerId:
            index === 0 && signerId && row.signers.some((item) => item.id === signerId)
              ? signerId
              : row.signerId,
          employerSignatureType:
            index === 0 && employerSignatureType
              ? employerSignatureType
              : row.employerSignatureType,
        }));
        setRows(next);
        setBulkSignerId(next.length === 1 ? next[0]?.signerId : undefined);
        setBulkSignatureType(next[0]?.employerSignatureType || DEFAULT_EMPLOYER_SIGNATURE_TYPE);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "โหลดข้อมูลไม่สำเร็จ");
          setLoading(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [employerSignatureType, ids, open, signerId]);

  const updateRow = useCallback(
    (applicationId: string, patch: Partial<SignerState>) => {
      setRows((current) =>
        current.map((row) =>
          row.applicationId === applicationId ? { ...row, ...patch } : row,
        ),
      );
    },
    [],
  );

  const availableSigners = rows[0]?.signers || [];

  const applyToAll = () => {
    if (!bulkSignerId) return;
    setRows((current) =>
      current.map((row) => ({
        ...row,
        signerId: row.signers.some((item) => item.id === bulkSignerId)
          ? bulkSignerId
          : row.signerId,
        employerSignatureType: bulkSignatureType,
      })),
    );
  };

  const close = () => {
    onClose();
  };

  const exportFiles = async () => {
    if (lock.current || rows.some((row) => !row.signerId)) return;
    if (details.error) {
      message.warning(details.error);
      return;
    }
    lock.current = true;
    setExporting(true);
    setReport(undefined);
    try {
      const assignments = rows.map((row) => ({
        applicationId: row.applicationId,
        signerId: row.signerId,
        employerSignatureType: row.employerSignatureType,
      }));
      const response = await fetch(
        isBatch
          ? "/recruitment/api/contracts/export"
          : `/recruitment/api/contracts/${encodeURIComponent(contractId)}/export`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isBatch
              ? { applicationIds: ids, assignments, attachmentKeys, attachmentOptions: details.options }
              : {
                  signerId: assignments[0]?.signerId,
                  employerSignatureType: assignments[0]?.employerSignatureType,
                  attachmentKeys,
                  attachmentOptions: details.options,
                },
          ),
        },
      );
      if (!response.ok) {
        throw new Error(await getApiErrorMessage(response, "ไม่สามารถ Export สัญญาจ้างได้"));
      }
      const blob = await response.blob();
      let partialReport: string | undefined;
      if (response.headers.get("Content-Type")?.includes("application/zip")) {
        const archive = await JSZip.loadAsync(await blob.arrayBuffer());
        const manifest = archive.file("export-results.json");
        if (manifest) {
          const result = JSON.parse(await manifest.async("string")) as {
            succeeded: number;
            failed: number;
            results: { application_id: string; success: boolean; message?: string }[];
          };
          if (result.failed) {
            partialReport =
              `สำเร็จ ${result.succeeded} คน / ไม่สำเร็จ ${result.failed} คน\n` +
              result.results
                .filter((item) => !item.success)
                .map((item) => `${item.application_id}: ${item.message || "ไม่สำเร็จ"}`)
                .join("\n");
          }
        }
      }
      triggerDownload(blob, filenameFromResponse(response, `employment-contract-${contractId}.pdf`));
      if (partialReport) {
        setReport(partialReport);
        message.warning("ดาวน์โหลดแล้ว แต่มีบางรายการไม่สำเร็จ");
      } else {
        if (!isBatch && assignments[0]?.signerId) {
          onSaved?.(assignments[0].signerId, assignments[0].employerSignatureType);
        }
        message.success("Export สัญญาจ้างสำเร็จ");
        close();
      }
    } catch (reason: unknown) {
      const text = reason instanceof Error ? reason.message : "ไม่สามารถ Export สัญญาจ้างได้";
      setReport(text);
      message.error(text);
    } finally {
      setExporting(false);
      lock.current = false;
    }
  };

  const saveSigner = async () => {
    const row = rows[0];
    if (!row?.signerId || lock.current) return;
    lock.current = true;
    setExporting(true);
    try {
      const response = await fetch(`/recruitment/api/contracts/${encodeURIComponent(contractId)}/signers`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signerId: row.signerId, employerSignatureType: row.employerSignatureType }),
      });
      if (!response.ok) throw new Error(await getApiErrorMessage(response, "บันทึกผู้ลงนามไม่สำเร็จ"));
      onSaved?.(row.signerId, row.employerSignatureType);
      message.success("อัปเดตผู้ลงนามเรียบร้อยแล้ว");
      close();
    } catch (reason: unknown) {
      const text = reason instanceof Error ? reason.message : "บันทึกผู้ลงนามไม่สำเร็จ";
      setReport(text);
      message.error(text);
    } finally {
      setExporting(false);
      lock.current = false;
    }
  };

  // Kept for compatibility with existing callers. Export now waits for modal confirmation.
  void autoExport;

  return (
    <Modal
      title={saveOnly ? "อัปเดตผู้ลงนาม" : `Export สัญญาจ้าง (${ids.length} คน)`}
      open={open}
      onCancel={close}
      closable={!exporting}
      mask={{ closable: !exporting }}
      keyboard={!exporting}
      destroyOnHidden
      width={760}
      footer={
        saveOnly
          ? [
              <Button key="cancel" onClick={close} disabled={exporting}>ยกเลิก</Button>,
              <Button key="save" type="primary" loading={exporting} onClick={() => void saveSigner()}>บันทึกผู้ลงนาม</Button>,
            ]
          : [
              <Button key="cancel" onClick={close} disabled={exporting}>ยกเลิก</Button>,
              <Button
                key="export"
                type="primary"
                loading={exporting}
                disabled={loading || exporting || rows.length === 0 || rows.some((row) => !row.signerId)}
                onClick={() => void exportFiles()}
              >
                ยืนยันการ Export
              </Button>,
            ]
      }
    >
      {loading ? <div className="flex justify-center py-8"><Spin tip="กำลังโหลดข้อมูลผู้ลงนาม..." /></div> : null}
      {error ? <Alert type="error" showIcon title={error} /> : null}
      {report ? <Alert className="mb-4" type="warning" showIcon title="ผลการส่งออก" description={<div style={{ whiteSpace: "pre-wrap" }}>{report}</div>} /> : null}

      {!loading && !error && rows.length > 0 ? (
        <>
          <div className="mb-4 max-h-64 overflow-auto rounded border border-slate-200">
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 text-left"><th className="p-2">พนักงาน</th><th className="p-2">ผู้ลงนาม</th><th className="p-2">ประเภท</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.applicationId} className="border-t border-slate-200 align-top">
                    <td className="p-2 font-medium">{row.employeeName}</td>
                    <td className="p-2 min-w-64">
                      <Select
                        className="w-full"
                        value={row.signerId}
                        placeholder="เลือกผู้ลงนาม"
                        options={row.signers.map((item) => ({ value: item.id, label: signerLabel(item) }))}
                        onChange={(value) => updateRow(row.applicationId, { signerId: value })}
                        disabled={exporting}
                      />
                    </td>
                    <td className="p-2 min-w-48">
                      <Select
                        className="w-full"
                        value={row.employerSignatureType}
                        options={signatureOptions}
                        onChange={(value) => updateRow(row.applicationId, { employerSignatureType: value })}
                        disabled={exporting}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isBatch && !saveOnly ? (
            <div className="mb-4 flex flex-wrap items-end gap-2 rounded border border-slate-200 bg-slate-50 p-3">
              <div className="min-w-64 flex-1"><div className="mb-1 text-xs text-slate-500">เปลี่ยนผู้ลงนามทุกคน</div><Select className="w-full" value={bulkSignerId} options={availableSigners.map((item) => ({ value: item.id, label: signerLabel(item) }))} onChange={setBulkSignerId} placeholder="เลือกผู้ลงนาม" /></div>
              <div className="min-w-48 flex-1"><div className="mb-1 text-xs text-slate-500">เปลี่ยนประเภททุกคน</div><Select className="w-full" value={bulkSignatureType} options={signatureOptions} onChange={setBulkSignatureType} /></div>
              <Button onClick={applyToAll} disabled={!bulkSignerId || exporting}>ใช้กับทุกคน</Button>
            </div>
          ) : null}

          {!saveOnly && isBatch && (driving || tip || attachmentKeys.includes("orientation_acknowledgement") || attachmentKeys.includes("business_agreement_letter")) && (
            <div className="text-sm text-slate-600">ข้อมูลเอกสารแนบที่กรอกจะใช้กับพนักงานทั้ง {ids.length} คนในรอบนี้</div>
          )}
          {!saveOnly && [
            { title: "เอกสารแนบท้ายสัญญา", additional: false },
            { title: "เอกสารแนบท้ายอื่นๆ", additional: true },
          ].map(({ title, additional }) => (
            <div key={title} className="mt-4">
              <div className="mb-2 font-semibold">{title}</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {EMPLOYMENT_ATTACHMENT_REGISTRY.filter((item) => Boolean(item.additional) === additional).map((definition) => (
                  <Checkbox
                    key={definition.key}
                    checked={attachmentKeys.includes(definition.key)}
                    disabled={!definition.available || exporting}
                    onChange={(event) => {
                      if (!event.target.checked && definition.key === "driving_accident") setBriefedBy(undefined);
                      if (!event.target.checked && definition.key === "restaurant_staff_trip") {
                        setOne(undefined);
                        setTwo(undefined);
                      }
                      setAttachmentKeys((current) => event.target.checked
                        ? [...current, definition.key]
                        : current.filter((key) => key !== definition.key));
                    }}
                  >
                    <span>{definition.labelTh}</span>
                    {!definition.available ? <span className="ml-1 text-xs text-slate-400">(ยังไม่มี template)</span> : null}
                  </Checkbox>
                ))}
              </div>
              {!additional && attachmentKeys.includes("business_agreement_letter") && (
                <div className="mt-3 rounded border border-slate-200 bg-slate-50 p-3">
                  <label htmlFor="contract-rate" className="mb-1 block">อัตราค่าตอบแทนตามข้อตกลงทางธุรกิจ (บาท/เดือน) *</label>
                  <Input id="contract-rate" required inputMode="decimal" placeholder="เช่น 2,000.00"
                    value={businessRate} disabled={exporting} onChange={e => setBusinessRate(e.target.value)} />
                </div>
              )}
              {additional && driving && (
                <div className="mt-3 rounded border border-slate-200 bg-slate-50 p-3">
                  <PersonSelect label="หัวหน้าแผนก / ผู้ชี้แจง (เอกสารขับรถ)" rows={rows}
                    value={briefedBy} disabled={exporting} onChange={setBriefedBy} />
                </div>
              )}
              {additional && tip && (
                <div className="mt-3 grid gap-3 rounded border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                  <PersonSelect label="พยานคนที่ 1 (เงินทิป)" rows={rows} value={one}
                    exclude={two?.value} disabled={exporting} onChange={setOne} />
                  <PersonSelect label="พยานคนที่ 2 (เงินทิป)" rows={rows} value={two}
                    exclude={one?.value} disabled={exporting} onChange={setTwo} />
                </div>
              )}
              {additional && attachmentKeys.includes("orientation_acknowledgement") && (
                <div className="mt-3 grid gap-3 rounded border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_2fr]">
                  <div>
                    <label htmlFor="orientation-date" className="mb-1 block">วันที่ปฐมนิเทศ *</label>
                    <Input id="orientation-date" type="date" required value={orientationDate}
                      disabled={exporting} onChange={e => setOrientationDate(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="orientation-location" className="mb-1 block">สถานที่ปฐมนิเทศ *</label>
                    <Input id="orientation-location" required maxLength={120} placeholder="ระบุสถานที่ปฐมนิเทศ"
                      value={orientationLocation} disabled={exporting} onChange={e => setOrientationLocation(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          ))}
        </>
      ) : null}
    </Modal>
  );
}

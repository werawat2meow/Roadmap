"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, FileSearch, PenLine, X, Eye } from "lucide-react";
import styles from "./DocumentEditor.module.css";
import IncomeCertificateForm from "@/components/employment_contract_attachments/income_certificate/IncomeCertificateForm";
import ResignationForm from "@/components/employment_contract_attachments/resignation_form/ResignationForm";
import { BusinessForm, InternalAuthorityForm } from "../../components/EmployeeFormModal";

export default function DocumentEditor({ kind, title, employeeId, employeeLabel }) {
  const [preview, setPreview] = useState("");
  const [showResult, setShowResult] = useState(false);
  const previewHeading = useRef(null);
  const editHeading = useRef(null);

  useEffect(() => {
    if (!preview) return;
    if (window.matchMedia("(max-width: 1023px)").matches) previewHeading.current?.focus();
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function showPreview(pdf) {
    setPreview(pdf ? URL.createObjectURL(pdf) : "");
    setShowResult(Boolean(pdf));
  }

  function closeAfterDownload() {
    // Give the browser time to start the blob download before closing its owner.
    window.setTimeout(() => window.close(), 1000);
  }

  return (
    <div className={styles.editor}>
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-bold sm:text-2xl">{title}</h1>
        <button type="button" onClick={() => window.close()}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50">
          <X size={18} aria-hidden="true" />
          ยกเลิก
        </button>
      </header>
      <div className={styles.workspace}>
        <section aria-labelledby="edit-title" className={`${styles.pane} ${preview && showResult ? styles.inactive : ""}`}>
          <div className={styles.bar}>
            <h2 id="edit-title" ref={editHeading} tabIndex={-1}><PenLine size={18} /> ข้อมูลแบบฟอร์ม</h2>
            {preview && <button type="button" className="min-h-11 text-sm font-semibold text-teal-800 lg:hidden"
              onClick={() => { setShowResult(true); requestAnimationFrame(() => previewHeading.current?.focus()); }}>
              ดูตัวอย่าง
            </button>}
          </div>
          <div className={styles.fields} onChangeCapture={() => showPreview(null)}>
          {kind === "internal_management_authority" && (
            <>
              <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm">{employeeLabel}</p>
              <InternalAuthorityForm employee={{ id: employeeId }} onPreview={showPreview} />
            </>
          )}
          {kind === "resignation" && (
            <ResignationForm fixedEmployeeId={employeeId} allowManualManager
              apiBase="/api/admin/employee-forms/render" onPreview={showPreview} />
          )}
          {kind === "income_certificate" && (
            <IncomeCertificateForm fixedEmployeeId={employeeId}
              apiBase="/api/admin/employee-forms/income-certificate" onPreview={showPreview} />
          )}
          {kind === "business_agreement_letter" && (
            <BusinessForm employee={{ id: employeeId }} onPreview={showPreview} />
          )}
          </div>
        </section>
        <section aria-labelledby="preview-title" className={`${styles.pane} ${!preview || !showResult ? styles.inactive : ""}`}>
          <div className={styles.bar}>
            <h2 id="preview-title" className="max-lg:sr-only">
              <Eye size={19} /> ตัวอย่าง PDF
            </h2>
            <button type="button" ref={previewHeading} className="flex min-h-11 items-center gap-1 text-sm font-semibold lg:hidden"
              onClick={() => { setShowResult(false); requestAnimationFrame(() => editHeading.current?.focus()); }}>
              <ArrowLeft size={16} /> แก้ไขข้อมูล
            </button>
            {preview && (
              <a href={preview} download={title + ".pdf"} onClick={closeAfterDownload}
                title="ดาวน์โหลดแล้วปิดแท็บนี้" className="flex min-h-11 items-center gap-2 rounded-lg bg-teal-700 px-3 text-sm font-bold text-white hover:bg-teal-800">
                <Download size={16} /> ดาวน์โหลด PDF
              </a>
            )}
          </div>
          {preview ? (
            <iframe title={"ตัวอย่าง" + title} src={preview + "#toolbar=0&navpanes=0&zoom=page-width"}
              className="min-h-0 w-full flex-1 border-0" />
          ) : (
            <div role="status" className={styles.empty}>
              <FileSearch aria-hidden="true" size={54} strokeWidth={1.35} />
              <p className="mt-5 text-lg font-semibold text-slate-800">ตัวอย่างจะแสดงที่นี่</p>
              <p className="mt-1">กรอกข้อมูลแล้วกด “สร้าง PDF”<br />เพื่อตรวจเอกสารก่อนดาวน์โหลด</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

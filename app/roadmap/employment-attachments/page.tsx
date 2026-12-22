"use client";

import { useState } from "react";
import IncomeCertificateForm from "@/components/employment_contract_attachments/income_certificate/IncomeCertificateForm";
import ResignationForm from "@/components/employment_contract_attachments/resignation_form/ResignationForm";

export default function EmploymentAttachmentsPage() {
  const [tab, setTab] = useState<"income" | "resignation">("income");
  return <main className="min-h-screen bg-slate-100 p-4 md:p-8"><div className="mx-auto max-w-6xl"><h1 className="mb-2 text-3xl font-black text-slate-900">Employment Contract Attachments</h1><p className="mb-6 text-sm text-slate-500">สร้างเอกสารแนบจากข้อมูลพนักงานและข้อมูลที่ HR กรอกเพิ่มเติม</p><div className="mb-4 flex gap-2"><button type="button" onClick={() => setTab("income")} className={`rounded-lg px-4 py-2 font-bold ${tab === "income" ? "bg-blue-600 text-white" : "bg-white text-slate-700"}`}>Income Certificate</button><button type="button" onClick={() => setTab("resignation")} className={`rounded-lg px-4 py-2 font-bold ${tab === "resignation" ? "bg-rose-600 text-white" : "bg-white text-slate-700"}`}>Resignation Form</button></div><section className="rounded-2xl bg-white p-5 shadow-sm">{tab === "income" ? <IncomeCertificateForm /> : <ResignationForm />}</section></div></main>;
}


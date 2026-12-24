import { FileText, LoaderCircle } from "lucide-react";

type Props = {
  busy: boolean;
  disabled?: boolean;
  message?: string;
  hint?: string;
  onGenerate?: () => void;
};

export default function PdfPreviewActions({ busy, disabled, message, hint, onGenerate }: Props) {
  return (
    <footer data-pdf-actions>
      {message && <p role="alert" className="mb-2 text-sm font-medium text-red-700">{message}</p>}
      {hint && !message && !busy && <p className="mb-2 text-sm text-slate-600">{hint}</p>}
      <button type={onGenerate ? "button" : "submit"} onClick={onGenerate}
        disabled={busy || disabled} aria-busy={busy}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800 disabled:bg-teal-50 disabled:text-teal-800">
        {busy ? <LoaderCircle size={18} className="motion-safe:animate-spin" /> : <FileText size={18} />}
        {busy ? "กำลังสร้าง PDF…" : "สร้าง PDF"}
      </button>
    </footer>
  );
}

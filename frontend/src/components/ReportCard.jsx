import { useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { QRCodeSVG } from "qrcode.react";
import { Download, Loader2 } from "lucide-react";
import { createWaterRipple } from "../uiEffects.js";

export default function ReportCard({ report, showDownload = true }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const completed = new Set(
    (report.completedQuestions || []).map((item) => item.questionNumber)
  );
  const verificationUrl = `${window.location.origin}/verify/${report.uniqueVerificationId}`;

  async function downloadPdf() {
    setError("");
    setDownloading(true);
    try {
      await document.fonts.ready;
      const element = document.getElementById(`report-card-${report.uniqueVerificationId}`);
      if (!element) throw new Error("Report card is not available.");

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
      });
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });
      const pageWidth = 190;
      const pageHeight = 277;
      const imageHeight = (canvas.height * pageWidth) / canvas.width;
      const scale = Math.min(1, pageHeight / imageHeight);
      const renderedWidth = pageWidth * scale;
      const renderedHeight = imageHeight * scale;
      pdf.addImage(
        canvas.toDataURL("image/png"),
        "PNG",
        (210 - renderedWidth) / 2,
        10,
        renderedWidth,
        renderedHeight,
        undefined,
        "FAST"
      );
      pdf.save(`CodeVerify-${report.uniqueVerificationId}.pdf`);
    } catch (err) {
      setError(err.message || "Could not create the PDF.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div
        id={`report-card-${report.uniqueVerificationId}`}
        className="report-card bg-white p-5 text-slate-900 sm:p-7"
      >
        <div className="report-card-header border-b border-slate-300 pb-5">
          <div className="report-card-title">
            <p className="report-card-kicker">
              CodeVerify · Official Transcript
            </p>
            <h2 className="report-card-heading">
              Assignment Verification Report
            </h2>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
            <span className={`subject-logo ${subjectClass(report.subject)} !h-7 !w-7 !flex-none !text-[9px]`}>
              {subjectLogo(report.subject)}
            </span>
            {report.subject}
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <DataCell label="Student" value={report.studentName} />
          <DataCell label="Roll number" value={report.rollNo} />
          <DataCell label="Subject" value={report.subject} />
          <DataCell label="Assignment" value={report.assignmentTitle} />
        </dl>

        <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-wide text-slate-500">
              Progress
            </p>
            <p className="mt-1 text-lg font-semibold">
              {completed.size} / {report.totalQuestions} questions verified
            </p>
            <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
              {Array.from({ length: report.totalQuestions }, (_, index) => index + 1).map(
                (number) => (
                  <span
                    key={number}
                    className={`flex h-8 items-center justify-center border text-xs ${
                      completed.has(number)
                        ? "border-emerald-700 bg-emerald-600 text-white"
                        : "border-slate-300 bg-slate-100 text-slate-500"
                    }`}
                  >
                    {completed.has(number) ? "✓" : number}
                  </span>
                )
              )}
            </div>
          </div>
          <div className="shrink-0 text-center">
            <QRCodeSVG value={verificationUrl} size={112} level="M" />
            <p className="mt-2 text-[10px] text-slate-500">Scan to verify</p>
          </div>
        </div>

        <div className="mt-6 border-t border-slate-300 pt-4">
          <p className="text-xs uppercase tracking-wide text-slate-500">
            Verification ID
          </p>
          <p className="mt-1 break-all font-semibold text-slate-950">
            {report.uniqueVerificationId}
          </p>
          <p className="mt-4 text-xs uppercase tracking-wide text-slate-500">
            Security hash
          </p>
          <p className="mt-1 break-all text-xs text-slate-700">
            {report.securityHash}
          </p>
        </div>
      </div>

      {showDownload ? (
        <div>
          <div className="action-row full-row">
            <button
              type="button"
              className={`action-button report-action ${downloading ? "loading" : ""}`}
              disabled={downloading}
              onClick={downloadPdf}
              onPointerDown={createWaterRipple}
            >
              {downloading ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
              {downloading ? "Creating PDF..." : "Download Report Card (PDF)"}
            </button>
          </div>
          {error ? <p className="mt-2 text-sm text-rose-300">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function DataCell({ label, value }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words font-semibold text-slate-950">{value}</dd>
    </div>
  );
}

function subjectLogo(subject) {
  if (subject === "HTML & CSS") return "</>";
  if (subject === "JavaScript") return "JS";
  return "C";
}

function subjectClass(subject) {
  if (subject === "HTML & CSS") return "html";
  if (subject === "JavaScript") return "js";
  return "c";
}

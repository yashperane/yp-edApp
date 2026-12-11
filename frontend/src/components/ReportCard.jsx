import { useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { QRCodeSVG } from "qrcode.react";
import { Download, Loader2 } from "lucide-react";
import { createWaterRipple } from "../uiEffects.js";

function getItemViolations(item) {
  const violations = item?.violations || {};
  return {
    tabSwitches: Number(violations.tabSwitches ?? violations.tabSwitchAttempts) || 0,
    copyPasteAttempts: Number(violations.copyPasteAttempts) || 0,
    screenshotAttempts: Number(violations.screenshotAttempts) || 0,
  };
}

function formatIntegrityLog(item) {
  const violations = getItemViolations(item);
  const parts = [];
  if (violations.tabSwitches > 0) {
    parts.push(`${violations.tabSwitches} Tab Switch${violations.tabSwitches === 1 ? "" : "es"}`);
  }
  if (violations.copyPasteAttempts > 0) {
    parts.push(`${violations.copyPasteAttempts} Copy-Paste Attempt${violations.copyPasteAttempts === 1 ? "" : "s"}`);
  }
  if (violations.screenshotAttempts > 0) {
    parts.push(`${violations.screenshotAttempts} Screenshot Tr${violations.screenshotAttempts === 1 ? "y" : "ies"}`);
  }
  return parts.length ? parts.join(", ") : "Clean (0 Alerts)";
}

function getVivaScore(item) {
  if (item?.vivaScore) return item.vivaScore;
  if (typeof item?.score === "number") return `${item.score}/5`;
  return "—";
}

export default function ReportCard({ report, showDownload = true }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const attemptedQuestions = [...(report.completedQuestions || [])].sort(
    (a, b) => a.questionNumber - b.questionNumber
  );
  const completed = new Set(attemptedQuestions.map((item) => item.questionNumber));
  const overallViolations = attemptedQuestions.reduce(
    (totals, item) => {
      const violations = getItemViolations(item);
      return {
        tabSwitches: totals.tabSwitches + violations.tabSwitches,
        copyPasteAttempts: totals.copyPasteAttempts + violations.copyPasteAttempts,
        screenshotAttempts: totals.screenshotAttempts + violations.screenshotAttempts,
      };
    },
    { tabSwitches: 0, copyPasteAttempts: 0, screenshotAttempts: 0 }
  );
  const legacyIntegrityLog = report.integrityLog || {};
  const integrityLog = {
    tabSwitchAttempts: overallViolations.tabSwitches || Number(legacyIntegrityLog.tabSwitchAttempts) || 0,
    copyPasteAttempts: overallViolations.copyPasteAttempts || Number(legacyIntegrityLog.copyPasteAttempts) || 0,
    screenshotAttempts: overallViolations.screenshotAttempts || Number(legacyIntegrityLog.screenshotAttempts) || 0,
  };
  const integrityTotal =
    integrityLog.tabSwitchAttempts + integrityLog.copyPasteAttempts + integrityLog.screenshotAttempts;
  const verificationUrl = `${window.location.origin}/verify/${report.uniqueVerificationId}`;
  const page1Id = `report-card-page1-${report.uniqueVerificationId}`;
  const page2Id = `report-card-page2-${report.uniqueVerificationId}`;

  async function capturePageAsImage(element) {
    return html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
    });
  }

  function addPageImageToPdf(pdf, canvas, isFirstPage) {
    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 10;
    const printableWidth = pageWidth - margin * 2;
    const printableHeight = pageHeight - margin * 2;
    const imageHeight = (canvas.height * printableWidth) / canvas.width;
    const scale = Math.min(1, printableHeight / imageHeight);
    const renderedWidth = printableWidth * scale;
    const renderedHeight = imageHeight * scale;
    if (!isFirstPage) pdf.addPage();
    pdf.addImage(
      canvas.toDataURL("image/png"),
      "PNG",
      (pageWidth - renderedWidth) / 2,
      margin,
      renderedWidth,
      renderedHeight,
      undefined,
      "FAST"
    );
  }

  async function downloadPdf() {
    setError("");
    setDownloading(true);
    try {
      await document.fonts.ready;
      const page1 = document.getElementById(page1Id);
      const page2 = document.getElementById(page2Id);
      if (!page1 || !page2) throw new Error("Report card is not available.");
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      addPageImageToPdf(pdf, await capturePageAsImage(page1), true);
      addPageImageToPdf(pdf, await capturePageAsImage(page2), false);
      pdf.save(`CodeVerify-${report.uniqueVerificationId}.pdf`);
    } catch (err) {
      setError(err.message || "Could not create the PDF.");
    } finally {
      setDownloading(false);
    }
  }


  return (
    <div className="space-y-3">
      <div className="space-y-4">
        <div
          id={page1Id}
          className="report-card bg-white p-5 text-zinc-900 sm:p-7"
          style={{ pageBreakAfter: "always", breakAfter: "page" }}
        >
          <div className="report-card-header border-b border-zinc-300 pb-5">
            <div className="report-card-title">
              <p className="report-card-kicker">CodeVerify · Official Transcript</p>
              <h2 className="report-card-heading">Assignment Verification Report</h2>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700">
              <span className={`subject-logo ${subjectClass(report.subject)} !h-7 !w-7 !flex-none !text-[9px]`}>
                {subjectLogo(report.subject)}
              </span>
              {report.subject}
            </span>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <DataCell label="Student" value={report.studentName} />
            <DataCell label="Roll number" value={report.rollNo} />
            <DataCell label="Subject" value={report.subject} />
            <DataCell label="Assignment" value={report.assignmentTitle} />
          </dl>

          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wide text-zinc-600">Progress</p>
              <p className="mt-1 text-lg font-semibold">Completed: {completed.size}/{report.totalQuestions}</p>
              <div className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                {Array.from({ length: report.totalQuestions }, (_, index) => index + 1).map((number) => (
                  <span
                    key={number}
                    className={`flex h-7 items-center justify-center border text-xs ${
                      completed.has(number)
                        ? "border-emerald-700 bg-emerald-600 text-white"
                        : "border-zinc-300 bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {completed.has(number) ? "✓" : number}
                  </span>
                ))}
              </div>
            </div>
            <div className="shrink-0 text-center">
              <QRCodeSVG value={verificationUrl} size={104} level="M" />
              <p className="mt-1.5 text-[10px] text-zinc-600">Scan to verify</p>
            </div>
          </div>


          <div className="mt-5 border-t border-zinc-300 pt-3">
            <p className="text-xs uppercase tracking-wide text-zinc-600">Exam Integrity Log</p>
            {integrityTotal === 0 ? (
              <span className="mt-2 inline-flex items-center gap-2 rounded-full border border-emerald-600 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                ✓ Integrity: Clean (0 Violations)
              </span>
            ) : (
              <span className="mt-2 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-amber-600 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
                ⚠ Proctoring Alerts:
                {integrityLog.tabSwitchAttempts > 0 ? (
                  <span>{integrityLog.tabSwitchAttempts} Tab Switch Attempt{integrityLog.tabSwitchAttempts === 1 ? "" : "s"}</span>
                ) : null}
                {integrityLog.copyPasteAttempts > 0 ? (
                  <span>{integrityLog.copyPasteAttempts} Copy-Paste Attempt{integrityLog.copyPasteAttempts === 1 ? "" : "s"}</span>
                ) : null}
                {integrityLog.screenshotAttempts > 0 ? (
                  <span>{integrityLog.screenshotAttempts} Screenshot Attempt{integrityLog.screenshotAttempts === 1 ? "" : "s"}</span>
                ) : null}
              </span>
            )}
          </div>

          <div className="mt-4 border-t border-zinc-300 pt-3">
            <p className="text-xs uppercase tracking-wide text-zinc-600">Verification ID</p>
            <p className="mt-1 break-all font-semibold text-zinc-900">{report.uniqueVerificationId}</p>
            <p className="mt-3 text-xs uppercase tracking-wide text-zinc-600">Security hash</p>
            <p className="mt-1 break-all text-xs text-zinc-700">{report.securityHash}</p>
          </div>
        </div>

        <div id={page2Id} className="report-card bg-white p-5 text-zinc-900 sm:p-7">
          <div className="border-b border-zinc-300 pb-3">
            <p className="text-xs uppercase tracking-wide text-zinc-600">CodeVerify · Official Transcript</p>
            <h3 className="mt-1 text-base font-bold">Question-by-Question Audit</h3>
            <p className="mt-1 text-xs text-zinc-600">{report.studentName} · {report.rollNo} · {report.assignmentTitle}</p>
          </div>


          <div className="mt-3 overflow-hidden border border-zinc-300">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-zinc-100 text-zinc-700">
                  <th className="px-2 py-1.5 font-semibold">Q#</th>
                  <th className="px-2 py-1.5 font-semibold">Question Statement</th>
                  <th className="px-2 py-1.5 font-semibold">Marks</th>
                  <th className="px-2 py-1.5 font-semibold">Status</th>
                  <th className="px-2 py-1.5 font-semibold">Proctoring / Integrity Log</th>
                </tr>
              </thead>
              <tbody>
                {attemptedQuestions.map((item) => {
                  const violations = getItemViolations(item);
                  const hasViolations =
                    violations.tabSwitches + violations.copyPasteAttempts + violations.screenshotAttempts > 0;
                  return (
                    <tr key={item.questionNumber} className="border-t border-zinc-200 align-top">
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold">Q{item.questionNumber}</td>
                      <td className="px-2 py-1.5">{item.questionStatement}</td>
                      <td className="whitespace-nowrap px-2 py-1.5">{getVivaScore(item)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-emerald-700">{item.status || "Passed"}</td>
                      <td className={`px-2 py-1.5 font-semibold ${hasViolations ? "text-amber-700" : "text-emerald-700"}`}>
                        {formatIntegrityLog(item)}
                      </td>
                    </tr>
                  );
                })}
                {attemptedQuestions.length === 0 ? (
                  <tr className="border-t border-zinc-200">
                    <td colSpan="5" className="px-2 py-1.5 text-zinc-600">No attempted questions recorded.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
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
          {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function DataCell({ label, value }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-zinc-600">{label}</dt>
      <dd className="mt-1 break-words font-semibold text-zinc-900">{value}</dd>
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

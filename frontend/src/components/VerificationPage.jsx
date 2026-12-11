import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2, ShieldCheck } from "lucide-react";
import { fetchVerification } from "../api.js";
import ReportCard from "./ReportCard.jsx";
import { ReportSkeleton } from "./Skeleton.jsx";

export default function VerificationPage() {
  const { verificationId } = useParams();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchVerification(verificationId)
      .then((data) => {
        if (active) setReport(data.report);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [verificationId]);

  if (loading) {
    return (
      <div className="card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-2 text-zinc-600">
          <Loader2 className="animate-spin" size={18} /> Verifying report card...
        </div>
        <ReportSkeleton />
      </div>
    );
  }
  if (error) {
    return <div className="card p-6 text-red-700">{error}</div>;
  }

  return (
    <section className="space-y-6">
      <div className="card p-5 sm:p-6">
        <p className="flex items-center gap-2 text-emerald-700">
          <ShieldCheck size={18} /> Integrity verified
        </p>
        <p className="mt-2 text-sm text-zinc-600">
          This public page confirms the server-side security hash and displays the exact
          submitted code for every verified question.
        </p>
      </div>
      <ReportCard report={report} />
      <div className="card p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold text-zinc-900">Verified code evidence</h2>
        <div className="space-y-4">
          {report.completedQuestions.map((item) => (
            <article key={item.questionNumber} className="glass-panel rounded-2xl p-4">
              <p className="text-sm font-semibold text-zinc-900">
                Question {item.questionNumber} · Score {item.score}/5
              </p>
              <p className="mt-1 text-sm text-zinc-600">{item.questionStatement}</p>
              <pre className="code-shell mt-3 overflow-auto p-4 text-xs leading-6">
                {item.submittedCode}
              </pre>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

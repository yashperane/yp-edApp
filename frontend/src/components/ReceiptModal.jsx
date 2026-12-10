import { Printer, ShieldCheck, X } from "lucide-react";

export default function ReceiptModal({ receipt, onClose }) {
  if (!receipt) return null;

  const stamped = new Date(receipt.verifiedAt).toLocaleString();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="card w-full max-w-xl overflow-hidden bg-white text-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 print:hidden">
          <p className="font-semibold">Verified Logic Badge</p>
          <div className="flex gap-2">
            <button className="btn-secondary text-slate-900" onClick={() => window.print()}>
              <Printer size={16} /> Print / Screenshot
            </button>
            <button className="btn-secondary text-slate-900" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div id="receipt-print" className="bg-white p-6 text-slate-900">
          <div className="rounded-2xl border-2 border-emerald-600 p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-emerald-700">CodeVerify Lab Receipt</p>
                <h3 className="text-2xl font-bold">Logic Verified · 3/3</h3>
              </div>
              <ShieldCheck className="text-emerald-600" size={40} />
            </div>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-slate-500">Student</dt>
                <dd className="font-semibold">{receipt.studentName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Roll No</dt>
                <dd className="font-semibold">{receipt.rollNo}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-500">Assignment</dt>
                <dd className="font-semibold">{receipt.problemTitle}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Score</dt>
                <dd className="font-semibold">{receipt.score}/3</dd>
              </div>
              <div>
                <dt className="text-slate-500">Verified at</dt>
                <dd className="font-semibold">{stamped}</dd>
              </div>
            </dl>
            <div className="mt-6 rounded-xl bg-emerald-50 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-emerald-800">Unique Verification ID</p>
              <p className="font-mono text-2xl font-bold tracking-wider text-emerald-900">
                {receipt.uniqueVerificationId}
              </p>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Show this badge to your professor during lab hours. CodeVerify confirms that this student answered
              3 code-specific viva questions about their own submission. Answer keys were never sent to the browser.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

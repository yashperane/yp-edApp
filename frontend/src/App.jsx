import { useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { GraduationCap, ShieldCheck } from "lucide-react";
import HintTutor from "./components/HintTutor.jsx";
import VivaChecker from "./components/VivaChecker.jsx";
import AdminDashboard from "./components/AdminDashboard.jsx";
import VerificationPage from "./components/VerificationPage.jsx";

function StudentHome() {
  const [activeTab, setActiveTab] = useState("hints");

  return (
    <section className="space-y-6">
      <div className="tab-switcher">
        <button
          type="button"
          className={`tab-button ${activeTab === "hints" ? "active" : ""}`}
          onClick={() => setActiveTab("hints")}
        >
          Need Logic Help? (Hint Tutor)
        </button>
        <button
          type="button"
          className={`tab-button ${activeTab === "viva" ? "active" : ""}`}
          onClick={() => setActiveTab("viva")}
        >
          Verify My Code (Viva & Certificate)
        </button>
      </div>
      {activeTab === "hints" ? <HintTutor /> : <VivaChecker />}
    </section>
  );
}

export default function App() {
  return (
    <div className="app-shell mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 lg:px-10">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="brand-copy">
          <p className="section-kicker">
            <GraduationCap size={16} /> Multi-Subject Lab
          </p>
          <div className="brand-lockup mt-2">
            <span className="brand-mark" aria-hidden="true">CV</span>
            <div>
              <h1 className="brand-name text-3xl font-bold tracking-tight sm:text-4xl">CodeVerify</h1>
              <p className="mt-1 text-sm text-slate-600">
                Trustable viva verification and assignment transcript
              </p>
            </div>
          </div>
        </div>
        <nav className="flex flex-wrap gap-2">
          <NavLink className={navClass} to="/" end>
            Student Lab
          </NavLink>
          <NavLink
            className={({ isActive }) => `${navClass({ isActive })} admin-access`}
            to="/admin"
          >
            <ShieldCheck size={14} /> Admin
          </NavLink>
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<StudentHome />} />
        <Route path="/verify/:verificationId" element={<VerificationPage />} />
        <Route path="/admin" element={<AdminDashboard />} />
      </Routes>
    </div>
  );
}

function navClass({ isActive }) {
  return `btn-secondary ${isActive ? "active-nav" : ""}`;
}

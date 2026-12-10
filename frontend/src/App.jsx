import { NavLink, Route, Routes } from "react-router-dom";
import { GraduationCap, ShieldCheck } from "lucide-react";
import HintTutor from "./components/HintTutor.jsx";
import VivaChecker from "./components/VivaChecker.jsx";
import AdminDashboard from "./components/AdminDashboard.jsx";

function StudentHome() {
  return (
    <div className="space-y-8">
      <HintTutor />
      <VivaChecker />
    </div>
  );
}

export default function App() {
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-6">
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm uppercase tracking-[0.2em] text-cyan-300">
            <GraduationCap size={16} /> BCA First Year Lab
          </p>
          <h1 className="text-3xl font-bold text-white">CodeVerify</h1>
          <p className="text-sm text-slate-400">Socratic C-Programming Tutor & Viva Checker</p>
        </div>
        <nav className="flex gap-2">
          <NavLink className={navClass} to="/" end>
            Student Lab
          </NavLink>
          <NavLink className={navClass} to="/admin">
            <ShieldCheck size={14} /> Admin
          </NavLink>
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<StudentHome />} />
        <Route path="/admin" element={<AdminDashboard />} />
      </Routes>
    </div>
  );
}

function navClass({ isActive }) {
  return `btn-secondary ${isActive ? "bg-white/15" : ""}`;
}

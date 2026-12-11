import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, FileCheck2, Home, Info, Lightbulb, LogIn, Menu, MessageSquareWarning, MonitorPlay, PanelLeftClose, PanelLeftOpen, ShieldCheck, Users, X } from "lucide-react";
import HintTutor from "./components/HintTutor.jsx";
import VivaChecker from "./components/VivaChecker.jsx";
import StudentExamRoom from "./components/StudentExamRoom.jsx";
import AdminDashboard from "./components/AdminDashboard.jsx";
import VerificationPage from "./components/VerificationPage.jsx";
import AuthPage from "./components/AuthPage.jsx";
import AccountModal, { getInitials } from "./components/AccountModal.jsx";
import AboutUs from "./components/AboutUs.jsx";
import FeedbackPage from "./components/FeedbackPage.jsx";
import { fetchCurrentUser } from "./api.js";
import { clearAuthSession, getStoredToken, getStoredUser, isGuestMode, saveAuthSession } from "./authStore.js";

const SIDEBAR_COLLAPSED_KEY = "codeverify_sidebar_collapsed";

function greetingForHour(hour) {
  if (hour >= 5 && hour < 12) return "Good Morning";
  if (hour >= 12 && hour < 17) return "Good Afternoon";
  if (hour >= 17 && hour < 21) return "Good Evening";
  return "Good Night";
}

const STUDENT_TOOLS = [
  {
    to: "/?tab=hints",
    icon: Lightbulb,
    title: "Hint Tutor",
    description: "Step-by-step coding logic without spoilers — think it through before you write a line.",
  },
  {
    to: "/?tab=viva",
    icon: FileCheck2,
    title: "Verify My Code",
    description: "5-question AI Viva after you submit code, with a downloadable 2-page PDF Report Card.",
  },
  {
    to: "/?tab=exam",
    icon: Users,
    title: "Join Exam Room",
    description: "Live proctored coding test with per-question timers and a sandboxed preview.",
  },
];

const TEACHER_TOOLS = [
  {
    to: "/admin?tab=exams",
    icon: MonitorPlay,
    title: "Exam Rooms & Live Proctor",
    description: "Create timed rooms, shuffle questions, and monitor students live as they code.",
  },
  {
    to: "/admin?tab=lab",
    icon: ClipboardList,
    title: "Lab Assignment Verifications",
    description: "Inspect verified student submissions, scores, and integrity audit logs.",
  },
];

// Personalized Home overview — default landing view after login for both roles.
function HomeOverview({ currentUser }) {
  const isTeacher = currentUser?.role === "teacher";
  const firstName = currentUser?.name?.trim().split(/\s+/)[0] || "User";
  const [greeting, setGreeting] = useState(() => greetingForHour(new Date().getHours()));

  // Re-check the local hour every minute so the greeting rolls over live
  // (e.g. Afternoon → Evening) without a page reload.
  useEffect(() => {
    const timer = setInterval(() => {
      setGreeting(greetingForHour(new Date().getHours()));
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  const tools = isTeacher ? TEACHER_TOOLS : STUDENT_TOOLS;

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">
          {greeting}, {firstName}
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          {isTeacher
            ? "Create exam rooms, proctor live, and review lab verifications from here."
            : "Pick a tool below to keep building, verify your code, or join a live exam."}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map((tool) => (
          <NavLink
            key={tool.to}
            to={tool.to}
            className="group block rounded-xl border border-zinc-200 bg-white p-6 transition-all hover:border-zinc-900"
          >
            <tool.icon size={22} className="text-zinc-900" aria-hidden="true" />
            <h2 className="mt-4 font-semibold text-zinc-900">{tool.title}</h2>
            <p className="mt-1 text-sm leading-6 text-zinc-600">{tool.description}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-zinc-900 transition-transform group-hover:translate-x-0.5">
              Open Tool <span aria-hidden="true">→</span>
            </span>
          </NavLink>
        ))}
      </div>
    </section>
  );
}

function StudentHome({ currentUser }) {
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  // Home is the default landing view; ?tab=… from sidebar/cards picks a tool.
  const activeTab =
    requestedTab === "hints" || requestedTab === "viva" || requestedTab === "exam" ? requestedTab : "home";
  const isStudent = currentUser?.role === "student";

  if (activeTab === "hints") return <HintTutor />;
  // Exam route always renders StudentExamRoom: logged-in students get the
  // room-join form, while guests/logged-out visitors get the login gate card.
  if (activeTab === "exam") return <StudentExamRoom user={currentUser} />;
  if (activeTab === "viva") return <VivaChecker />;
  return <HomeOverview currentUser={currentUser} />;
}

function TeacherHome({ currentUser }) {
  const [searchParams] = useSearchParams();
  // Teachers land on the Home overview; /admin?tab=… remains the tool portal.
  if (searchParams.get("tab")) return <Navigate to="/admin" replace />;
  return <HomeOverview currentUser={currentUser} />;
}

function SidebarNavContent({ currentUser, isGuest = false, collapsed = false, onToggleCollapsed, showToggle = false, onOpenAccount, onNavigate }) {
  const isStudent = currentUser?.role === "student";
  const isTeacher = currentUser?.role === "teacher";
  const initials = getInitials(currentUser?.name);
  const { pathname, search } = useLocation();

  // Manual active state so ?tab= links highlight correctly (NavLink's own
  // isActive only compares the pathname; the tab lives in the query string).
  function linkClass(to) {
    const active = `${pathname}${search}` === to;
    const base = `flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${collapsed ? "justify-center px-0" : ""}`;
    return active
      ? `${base} bg-zinc-900 text-white font-medium shadow-sm`
      : `${base} bg-transparent border-0 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900`;
  }

  const navItems = isTeacher
    ? [
        { to: "/admin?tab=exams", label: "Exam Rooms & Live Proctor", icon: MonitorPlay },
        { to: "/admin?tab=lab", label: "Lab Verifications", icon: ClipboardList },
      ]
    : [
        { to: "/?tab=hints", label: "Hint Tutor", icon: Lightbulb },
        { to: "/?tab=viva", label: "Verify My Code", icon: FileCheck2 },
        // Guests/logged-out visitors also see the entry — it opens the
        // "Authentication Required" gate instead of the room-join form.
        ...(isStudent || isGuest || !currentUser ? [{ to: "/?tab=exam", label: "Join Exam Room", icon: Users }] : []),
      ];

  return (
    <div className="flex h-full flex-col">
      <div className={`border-b border-zinc-200 ${collapsed ? "px-2 py-5" : "px-5 py-5"}`}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-3">
            <span className="brand-mark" aria-hidden="true">CV</span>
            {showToggle ? (
              <button
                type="button"
                onClick={onToggleCollapsed}
                className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white p-1.5 text-zinc-800 transition hover:bg-zinc-100"
                aria-label="Expand sidebar"
                aria-expanded={!collapsed}
                title="Expand sidebar"
              >
                <PanelLeftOpen size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="brand-lockup">
                <span className="brand-mark" aria-hidden="true">CV</span>
                <span className="brand-name text-lg font-bold tracking-tight">CodeVerify</span>
              </div>
              <p className="mt-2 text-xs leading-5 text-zinc-500">
                AI Coding Tutor, Viva Verification &amp; Proctored Exam Platform
              </p>
            </div>
            {showToggle ? (
              <button
                type="button"
                onClick={onToggleCollapsed}
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white p-1.5 text-zinc-800 transition hover:bg-zinc-100"
                aria-label="Collapse sidebar"
                aria-expanded={!collapsed}
                title="Collapse sidebar"
              >
                <PanelLeftClose size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        )}
      </div>

      <nav className={`flex-1 space-y-1 overflow-y-auto py-4 ${collapsed ? "px-2" : "px-3"}`} aria-label="Primary">
        <NavLink
          to="/"
          className={linkClass("/")}
          onClick={onNavigate}
          title={collapsed ? "Home" : undefined}
          aria-label={collapsed ? "Home" : undefined}
        >
          <Home size={16} className="shrink-0" aria-hidden="true" />
          {!collapsed ? <span>Home</span> : null}
        </NavLink>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={linkClass(item.to)}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
          >
            <item.icon size={16} className="shrink-0" aria-hidden="true" />
            {!collapsed ? <span>{item.label}</span> : null}
          </NavLink>
        ))}

        <div className="mt-3 space-y-1 border-t border-zinc-200 pt-3">
          <NavLink
            to="/about"
            className={linkClass("/about")}
            onClick={onNavigate}
            title={collapsed ? "About Us" : undefined}
            aria-label={collapsed ? "About Us" : undefined}
          >
            <Info size={16} className="shrink-0" aria-hidden="true" />
            {!collapsed ? <span>About Us</span> : null}
          </NavLink>
          <NavLink
            to="/feedback"
            className={linkClass("/feedback")}
            onClick={onNavigate}
            title={collapsed ? "Feedback & Bug Report" : undefined}
            aria-label={collapsed ? "Feedback & Bug Report" : undefined}
          >
            <MessageSquareWarning size={16} className="shrink-0" aria-hidden="true" />
            {!collapsed ? <span>Feedback &amp; Bug Report</span> : null}
          </NavLink>
        </div>
      </nav>

      <div className={`border-t border-zinc-200 ${collapsed ? "px-2 py-3" : "px-3 py-3"}`}>
        {currentUser ? (
          collapsed ? (
            <button
              type="button"
              onClick={() => onOpenAccount?.()}
              className="flex w-full items-center justify-center rounded-lg p-1 transition hover:bg-zinc-100"
              aria-label="Open account settings"
              title={currentUser.name}
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white" aria-hidden="true">
                {initials}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAccount?.()}
              className="sidebar-profile-pill"
              aria-label="Open account settings"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white" aria-hidden="true">
                {initials}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900">{currentUser.name}</span>
            </button>
          )
        ) : collapsed ? (
          <div className="space-y-2">
            <NavLink
              to="/auth"
              className={linkClass("/auth")}
              onClick={onNavigate}
              title="Sign In / Create Account"
              aria-label="Sign In / Create Account"
            >
              <LogIn size={16} className="shrink-0" aria-hidden="true" />
            </NavLink>
            <NavLink
              to="/admin"
              className={linkClass("/admin")}
              onClick={onNavigate}
              title="System Admin"
              aria-label="System Admin"
            >
              <ShieldCheck size={16} className="shrink-0" aria-hidden="true" />
            </NavLink>
          </div>
        ) : (
          <div className="space-y-2">
            <NavLink
              to="/auth"
              className="sidebar-link justify-center border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100"
              onClick={onNavigate}
            >
              <LogIn size={15} aria-hidden="true" /> Sign In / Create Account
            </NavLink>
            <NavLink
              to="/admin"
              className="block text-center text-[11px] text-zinc-500 transition hover:text-zinc-900"
              aria-label="System Admin"
              onClick={onNavigate}
            >
              System Admin
            </NavLink>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());
  const [isGuest, setIsGuest] = useState(() => isGuestMode());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? "1" : "0");
    } catch {
      // Storage unavailable — collapse state simply won't persist.
    }
  }, [sidebarCollapsed]);

  // Auto-collapse the sidebar while a student is inside an active exam room
  // (max coding width), then restore the pre-exam state when the exam ends.
  // StudentExamRoom dispatches "codeverify-exam-sidebar" { collapsed } events;
  // manual toggling via the sidebar button still works at any time.
  const sidebarCollapsedRef = useRef(sidebarCollapsed);
  const preExamCollapsedRef = useRef(null);
  useEffect(() => { sidebarCollapsedRef.current = sidebarCollapsed; }, [sidebarCollapsed]);
  useEffect(() => {
    function onExamSidebar(event) {
      const wantCollapsed = event.detail?.collapsed;
      if (typeof wantCollapsed !== "boolean") return;
      if (wantCollapsed) {
        if (preExamCollapsedRef.current === null) {
          preExamCollapsedRef.current = sidebarCollapsedRef.current;
        }
        setSidebarCollapsed(true);
      } else {
        const previous = preExamCollapsedRef.current;
        preExamCollapsedRef.current = null;
        if (previous !== null) setSidebarCollapsed(previous);
      }
    }
    window.addEventListener("codeverify-exam-sidebar", onExamSidebar);
    return () => window.removeEventListener("codeverify-exam-sidebar", onExamSidebar);
  }, []);

  useEffect(() => { setMobileNavOpen(false); }, [location.pathname, location.search]);

  const refreshCurrentUser = useCallback(async () => {
    if (!getStoredToken()) {
      setCurrentUser(null);
      return;
    }
    try {
      const data = await fetchCurrentUser();
      saveAuthSession({ user: data.user });
      setCurrentUser(data.user);
    } catch {
      // Token expired/invalid � fall back to the locally stored profile so
      // the session is NOT dropped on transient errors; only an explicit
      // Logout clears it.
      setCurrentUser(getStoredUser());
    }
  }, []);

  useEffect(() => {
    refreshCurrentUser();
    function onAuthChange() {
      setCurrentUser(getStoredUser());
      setIsGuest(isGuestMode());
    }
    window.addEventListener("codeverify-auth-change", onAuthChange);
    return () => window.removeEventListener("codeverify-auth-change", onAuthChange);
  }, [refreshCurrentUser]);

  function handleLogout() {
    clearAuthSession();
    setCurrentUser(null);
    setIsGuest(false);
    setAccountModalOpen(false);
    setMobileNavOpen(false);
    navigate("/");
  }

  function handleProfileUpdated(updatedUser) {
    if (!updatedUser) return;
    saveAuthSession({ user: updatedUser });
    setCurrentUser(updatedUser);
  }

  function handleOpenAccount() {
    setMobileNavOpen(false);
    setAccountModalOpen(true);
  }

  return (
    <div className="app-shell min-h-screen bg-zinc-50">
      {/* Left sidebar — desktop (collapsible w-64 ↔ w-16) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden border-r border-zinc-200 bg-white transition-[width] duration-200 lg:block ${sidebarCollapsed ? "w-16" : "w-64"}`}
        aria-label="Sidebar"
      >
        <SidebarNavContent
          currentUser={currentUser}
          isGuest={isGuest}
          collapsed={sidebarCollapsed}
          showToggle
          onToggleCollapsed={() => setSidebarCollapsed((prev) => !prev)}
          onOpenAccount={handleOpenAccount}
        />
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white lg:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white p-2 text-zinc-800 transition hover:bg-zinc-100"
            aria-label="Open navigation menu"
            aria-expanded={mobileNavOpen}
          >
            <Menu size={18} aria-hidden="true" />
          </button>
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">CV</span>
            <span className="brand-name text-lg font-bold tracking-tight">CodeVerify</span>
          </div>
        </div>
      </header>

      {/* Mobile slide-over navigation */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button
            type="button"
            className="absolute inset-0 bg-zinc-950/50"
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-64 border-r border-zinc-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white p-1.5 text-zinc-800 transition hover:bg-zinc-100"
              aria-label="Close navigation menu"
            >
              <X size={16} aria-hidden="true" />
            </button>
            <SidebarNavContent currentUser={currentUser} isGuest={isGuest} onOpenAccount={handleOpenAccount} onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className={sidebarCollapsed ? "lg:pl-16" : "lg:pl-64"}>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {accountModalOpen && currentUser ? (
            <AccountModal
              user={currentUser}
              onClose={() => setAccountModalOpen(false)}
              onSignOut={handleLogout}
              onProfileUpdated={handleProfileUpdated}
            />
          ) : null}
          <Routes>
            <Route
              path="/"
              element={currentUser?.role === "teacher" ? <TeacherHome currentUser={currentUser} /> : <StudentHome currentUser={currentUser} />}
            />
            <Route path="/about" element={<AboutUs />} />
            <Route path="/feedback" element={<FeedbackPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/verify/:verificationId" element={<VerificationPage />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

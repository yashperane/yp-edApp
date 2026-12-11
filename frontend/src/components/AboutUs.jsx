import { Bot, Eye, FileCheck2, Layers, MonitorPlay, ShieldCheck, Sparkles } from "lucide-react";

const STACK_CARDS = [
  {
    icon: Layers,
    title: "Full-Stack MERN Architecture",
    description:
      "A production-grade React, Node.js, Express and MongoDB stack with persistent accounts, role-based access, and a clean REST API layer.",
  },
  {
    icon: Bot,
    title: "Multi-Provider AI Evaluation Engine",
    description:
      "A resilient AI pipeline that grades code and vivas across multiple providers with automatic failover, so verification never goes down.",
  },
  {
    icon: Eye,
    title: "Sandboxed Live Web Preview",
    description:
      "HTML, CSS and JavaScript answers render instantly in an isolated sandbox — students see their page exactly as a browser would, safely.",
  },
  {
    icon: ShieldCheck,
    title: "Anti-Cheat Proctoring & Cryptographic PDF Transcripts",
    description:
      "Tab-switch, copy-paste and screenshot detection with per-question integrity logs, sealed into signed, tamper-proof PDF report cards.",
  },
];

const WHY_TOOLS = [
  {
    icon: Sparkles,
    title: "Logic first, no spoilers",
    description:
      "The Hint Tutor walks students through step-by-step thinking without revealing complete code — building real coding logic instead of a copy-paste dependency.",
  },
  {
    icon: FileCheck2,
    title: "Instant AI Viva verification",
    description:
      "Submit code and answer a 5-question viva in seconds. Results become tamper-proof QR transcripts that any educator can verify publicly.",
  },
  {
    icon: MonitorPlay,
    title: "Live proctored coding labs",
    description:
      "Teachers create timed exam rooms with shuffled questions and per-question limits, then monitor every student's integrity live.",
  },
];

export default function AboutUs() {
  return (
    <section className="space-y-8">
      <div>
        <p className="section-kicker">About CodeVerify</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">
          Real coding logic. Verified honestly.
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-zinc-600">
          CodeVerify is an AI-powered coding practice and examination platform for students and
          educators. Students build genuine problem-solving skill with a Socratic hint tutor,
          prove their understanding through instant AI viva verification with cryptographic,
          tamper-proof transcripts, and sit live proctored coding exams — all in one clean,
          distraction-free workspace.
        </p>
      </div>

      <div className="rounded-xl bg-zinc-900 p-5 text-white shadow-sm">
        <p className="text-base font-semibold leading-6">
          Independently architected &amp; engineered by a Solo Full-Stack Developer.
        </p>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-zinc-900">Why students &amp; educators use it</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {WHY_TOOLS.map((tool) => (
            <article key={tool.title} className="rounded-xl border border-zinc-200 bg-white p-5">
              <tool.icon size={20} className="text-zinc-900" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-zinc-900">{tool.title}</h3>
              <p className="mt-1 text-sm leading-6 text-zinc-600">{tool.description}</p>
            </article>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-zinc-900">Core Architecture &amp; Tech Stack</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {STACK_CARDS.map((card) => (
            <article key={card.title} className="rounded-xl border border-zinc-200 bg-white p-5">
              <card.icon size={20} className="text-zinc-900" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-zinc-900">{card.title}</h3>
              <p className="mt-1 text-sm leading-6 text-zinc-600">{card.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

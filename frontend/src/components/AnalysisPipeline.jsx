import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  CheckCircle2,
  Loader2,
  Scan,
  Sparkles,
  Upload,
} from "lucide-react";

export const PIPELINE_STEPS = [
  { id: "upload" },
  { id: "models" },
  { id: "extract" },
  { id: "detect" },
  { id: "predict" },
  { id: "done" },
];

const USER_STEPS = [
  { id: "prep", label: "Préparation", icon: Upload, serverPhases: ["upload", "models"] },
  { id: "scan", label: "Analyse IA", icon: Scan, serverPhases: ["extract", "detect", "predict"] },
  { id: "finish", label: "Verdict", icon: Sparkles, serverPhases: ["done"] },
];

const FRIENDLY_STATUS = {
  upload: "Envoi de votre vidéo…",
  models: "Préparation de l'analyse…",
  extract: "Examen de la vidéo…",
  detect: "Analyse des portraits…",
  predict: "Contrôle d'authenticité…",
  done: "Finalisation du résultat…",
};

function getActiveServerPhase(stepsState) {
  const running = PIPELINE_STEPS.find((s) => stepsState[s.id]?.status === "running");
  if (running) return running.id;
  const lastDone = [...PIPELINE_STEPS].reverse().find((s) => stepsState[s.id]?.status === "completed");
  return lastDone?.id || "upload";
}

function getUserStepStatus(userStep, stepsState, activeServerPhase) {
  const phases = userStep.serverPhases;
  const statuses = phases.map((p) => stepsState[p]?.status || "pending");
  if (statuses.every((s) => s === "completed")) return "completed";
  if (phases.includes(activeServerPhase)) return "running";
  const activeIdx = PIPELINE_STEPS.findIndex((s) => s.id === activeServerPhase);
  const lastPhaseIdx = PIPELINE_STEPS.findIndex((s) => s.id === phases[phases.length - 1]);
  if (activeIdx > lastPhaseIdx) return "completed";
  return "pending";
}

function formatElapsed(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m} min ${s} s` : `${s} s`;
}

export function friendlyStatusFromPhase(phase) {
  return FRIENDLY_STATUS[phase] || "Analyse en cours…";
}

export default function AnalysisPipeline({
  stepsState,
  overallProgress,
  elapsedSeconds = 0,
}) {
  const activePhase = getActiveServerPhase(stepsState);
  const statusLine = friendlyStatusFromPhase(activePhase);
  const pct = Math.min(100, Math.max(0, Math.round(overallProgress)));
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPulse((p) => (p + 1) % 360), 50);
    return () => clearInterval(id);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="overflow-hidden rounded-2xl border border-white/10 bg-cyber-surface/60 shadow-xl"
    >
      <div className="border-b border-white/5 bg-gradient-to-r from-cyber-cyan/5 via-transparent to-cyber-purple/5 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyber-cyan opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-cyber-cyan" />
            </span>
            <span className="font-display text-sm font-semibold tracking-wide text-white">
              Analyse en cours
            </span>
          </div>
          <span className="flex items-center gap-1.5 rounded-lg bg-black/30 px-3 py-1.5 text-xs text-white/50">
            <Activity className="h-3.5 w-3.5 text-cyber-cyan" />
            {formatElapsed(elapsedSeconds)}
          </span>
        </div>
      </div>

      <div className="px-6 py-8">
        <div className="mx-auto flex max-w-sm flex-col items-center">
          <div className="relative h-36 w-36">
            <svg className="h-full w-full -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
              <motion.circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="url(#pipeGrad)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={326.7}
                animate={{ strokeDashoffset: 326.7 - (pct / 100) * 326.7 }}
                transition={{ type: "spring", stiffness: 80, damping: 20 }}
              />
              <defs>
                <linearGradient id="pipeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#00f0ff" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-4xl font-bold tabular-nums text-white">
                {pct}
                <span className="text-lg font-normal text-white/40">%</span>
              </span>
            </div>
            <motion.div
              className="pointer-events-none absolute inset-2 rounded-full border border-cyber-cyan/15"
              style={{ rotate: pulse }}
            />
          </div>

          <motion.p
            key={statusLine}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-5 text-center text-sm font-medium text-white/90"
          >
            {statusLine}
          </motion.p>
          <p className="mt-1 text-center text-xs text-white/35">
            Ne fermez pas cette page pendant l&apos;analyse
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-md">
          <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-white/5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-cyber-cyan to-cyber-purple"
              animate={{ width: `${pct}%` }}
              transition={{ type: "spring", stiffness: 100, damping: 22 }}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            {USER_STEPS.map((step) => {
              const status = getUserStepStatus(step, stepsState, activePhase);
              const Icon = step.icon;
              const isRunning = status === "running";
              const isDone = status === "completed";
              return (
                <div
                  key={step.id}
                  className={`rounded-xl border px-2 py-3 text-center transition-all ${
                    isRunning
                      ? "border-cyber-cyan/40 bg-cyber-cyan/8"
                      : isDone
                        ? "border-cyber-green/25 bg-cyber-green/5"
                        : "border-white/5 bg-white/[0.02]"
                  }`}
                >
                  <div className="mx-auto mb-1.5 flex h-7 w-7 items-center justify-center">
                    {isRunning ? (
                      <Loader2 className="h-4 w-4 animate-spin text-cyber-cyan" />
                    ) : isDone ? (
                      <CheckCircle2 className="h-4 w-4 text-cyber-green" />
                    ) : (
                      <Icon className="h-4 w-4 text-white/25" />
                    )}
                  </div>
                  <p
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      isRunning
                        ? "text-cyber-cyan"
                        : isDone
                          ? "text-white/60"
                          : "text-white/25"
                    }`}
                  >
                    {step.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function createInitialPipelineState() {
  return Object.fromEntries(
    PIPELINE_STEPS.map((s) => [
      s.id,
      { status: "pending", phaseProgress: 0, message: "", detail: "", current: 0, total: 0 },
    ])
  );
}

export function applyProgressEvent(prev, event) {
  const next = { ...prev };
  const phase = event.phase;
  if (!phase || !next[phase]) return next;

  const status =
    event.status === "completed"
      ? "completed"
      : event.status === "error"
        ? "error"
        : "running";

  next[phase] = {
    status,
    phaseProgress: event.phaseProgress ?? next[phase].phaseProgress,
    message: event.message || next[phase].message,
    detail: event.detail || next[phase].detail,
    current: event.current ?? next[phase].current,
    total: event.total ?? next[phase].total,
  };

  const phaseIndex = PIPELINE_STEPS.findIndex((s) => s.id === phase);
  PIPELINE_STEPS.forEach((step, i) => {
    if (i < phaseIndex && next[step.id].status !== "completed") {
      next[step.id] = { ...next[step.id], status: "completed", phaseProgress: 100 };
    }
  });

  return next;
}

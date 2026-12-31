"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarPlus, Check, ChevronDown, ChevronUp, Dumbbell, History, Minus, MoreVertical, NotebookPen, Pause, Play, Plus, RotateCcw, Timer, Trash2, TrendingUp, X } from "lucide-react";
import { burst } from "../motion";
import { fmt, getDay, update as updateDay, uid, type Tone } from "../store";
import {
  GYM_GROUPS,
  GYM_MOVES,
  GYM_PRESETS,
  SET_TYPE_LABEL,
  activeWorkout,
  applyProgression,
  dayOffset,
  deleteResult,
  fmtDate,
  gymStore,
  gymSummary,
  isSetDone,
  isTimed,
  lastLabel,
  lastResult,
  lastSession,
  minutesOn,
  mmss,
  moveById,
  nextPlan,
  planFor,
  planLabel,
  planOf,
  planRange,
  pruneSupersets,
  resultsOn,
  saveActive,
  setTypeOf,
  stepPlan,
  todayISO,
  updateFlow,
  volumeBetween,
  volumeOf,
  workoutMinutes,
  type ActiveWorkout,
  type ExercisePlan,
  type GymState,
  type SetResult,
  type SetType,
} from "../data/gym";
import { EQUIPMENT_LABEL, LEVEL_LABEL, MUSCLE_LABEL, exerciseForMove, type EquipmentId, type ExerciseLevel } from "../data/exerciseDb";
import type { Muscle } from "../data/health";
import { GYM_BANNER_HTML } from "./gymBanner";

type SessionSummary = { date: string; min: number; sets: number; kg: number; items: { id: string; sets: SetResult[] }[] };

const volumeText = (v: { sets: number; kg: number }) => `${v.sets} ${v.sets === 1 ? "set" : "sets"}${v.kg > 0 ? ` · ${v.kg} kg lifted` : ""}`;

/* ── Small stepper used by the plan editor ───────────────────────────────── */

/** One small stepper: − value +. `glass` is the white-on-purple style for the Hero; `name` is for the button labels. */
function Stepper({
  tone = "light",
  name,
  label,
  value,
  unit,
  onLess,
  onMore,
  canLess,
  canMore,
}: {
  tone?: "light" | "glass";
  name: string;
  label: string;
  value: React.ReactNode;
  unit?: string;
  onLess: () => void;
  onMore: () => void;
  canLess: boolean;
  canMore: boolean;
}) {
  const glass = tone === "glass";
  const btn = `flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:opacity-35 ${glass ? "bg-white/20 hover:bg-white/30" : "bg-[var(--dl-raised)]"}`;
  return (
    <div className={`min-w-0 rounded-[18px] px-1.5 py-1.5 ${glass ? "bg-white/15" : "bg-[var(--dl-surface-2)]"}`}>
      <p className={`px-1.5 text-[11px] font-semibold tracking-wide uppercase ${glass ? "text-white/80" : "text-[var(--dl-ink-2)]"}`}>{label}</p>
      <div className="mt-1 flex items-center justify-between gap-1">
        <button type="button" onClick={onLess} disabled={!canLess} aria-label={`Less ${label.toLowerCase()} for ${name}`} className={btn}>
          <Minus className="h-3.5 w-3.5" />
        </button>
        <b className="min-w-0 flex-1 px-1 text-center text-[14px] tabular-nums whitespace-nowrap">
          {value}
          {unit && <span className={`text-[11.5px] font-medium ${glass ? "text-white/75" : "text-[var(--dl-ink-2)]"}`}> {unit}</span>}
        </b>
        <button type="button" onClick={onMore} disabled={!canMore} aria-label={`More ${label.toLowerCase()} for ${name}`} className={btn}>
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}


const BREATHE_BG = "linear-gradient(160deg, #2f86dc, #1b57ad)";
const VIOLET_BG = "linear-gradient(150deg, #9a7dff 0%, #6a4ae8 100%)";

/* ── Header ──────────────────────────────────────────────────────────────── */

function GymHeader({ gym, elapsedSec, onOpenNotes }: { gym: GymState; elapsedSec: number; onOpenNotes?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const liveMin = elapsedSec > 0 ? Math.max(1, Math.ceil(elapsedSec / 60)) : workoutMinutes(gym);
  return (
    <header className="relative overflow-hidden rounded-[28px]">
      <div className="absolute inset-0" dangerouslySetInnerHTML={{ __html: GYM_BANNER_HTML }} />
      <div className="relative flex min-h-[190px] flex-col justify-between gap-4 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-4 text-[44px] leading-none text-white sm:text-[60px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              Training
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-[15px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
              {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums backdrop-blur-md" title="Workout time so far">
                {mmss(elapsedSec)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div ref={ref} className="relative">
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-label="Change your page"
                className="flex h-11 items-center justify-center gap-2 rounded-full bg-[#0b1030]/35 px-4 pr-3.5 text-[14px] font-semibold whitespace-nowrap text-white backdrop-blur-md"
              >
                Gym
                <ChevronDown className={`h-[18px] w-[18px] shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
              </button>
              <AnimatePresence>
                {open && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
                    className="absolute top-12 right-0 z-30 w-44 rounded-[18px] bg-[var(--dl-surface)] p-1.5 text-[var(--dl-ink)] shadow-[0_24px_50px_-16px_rgba(10,16,48,.55)] ring-1 ring-[var(--dl-line)]"
                  >
                    <button type="button" onClick={() => setOpen(false)} className="flex min-h-11 w-full items-center justify-between gap-4 rounded-[14px] px-3.5 text-left text-[14.5px] font-semibold hover:bg-[var(--dl-surface-2)]">
                      Gym
                      <Check className="h-4 w-4" strokeWidth={2.6} />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button
              type="button"
              onClick={onOpenNotes}
              className="flex h-11 items-center gap-2 rounded-full bg-[#0b1030]/35 px-4 text-[14px] font-semibold text-white backdrop-blur-md"
            >
              <NotebookPen className="h-4 w-4" /> Notes
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PutOnDay title={`Gym, ${liveMin} min`} len={liveMin} tone="violet" steps={gym.flow.map((id) => moveById(id).name)} />
        </div>
      </div>
    </header>
  );
}

function MoveThumb({ id, className = "" }: { id: string; className?: string }) {
  const m = moveById(id);
  if (m.source) {
    return (
      <span aria-hidden className={`flex items-center justify-center text-[var(--dl-tone-violet)] ${className}`}>
        <Dumbbell className="h-1/2 w-1/2" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/gym/${id}.svg`} alt="" loading="lazy" className={`object-contain ${className}`} draggable={false} />
  );
}

function findSlot(blocks: { start: number; end: number }[], len: number, from: number, until: number) {
  const sorted = [...blocks].sort((a, b) => a.start - b.start);
  let t = Math.ceil(Math.max(from, 5 * 60) / 5) * 5;
  for (const b of sorted) {
    if (b.end <= t) continue;
    if (t + len <= b.start) break;
    t = Math.ceil(b.end / 5) * 5;
  }
  return t + len <= until ? t : null;
}

/** A Gym block, whatever length its title says: "Gym" or "Gym, 16 min". */
const isGym = (title: string) => title === "Gym" || title.startsWith("Gym, ");

type PutResult = { text: string; onDay?: boolean; undo?: () => void };

function putWorkoutOnDay(item: { title: string; len: number; tone: Tone; steps: string[] }): PutResult {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const day = getDay();
  // One open Gym block at a time: a different length must not add a second one.
  const already = day.blocks.find((b) => isGym(b.title) && !b.done && b.end > nowMin);
  if (already) return { text: `Already on your day at ${fmt(already.start)}`, onDay: true };
  // The block is as long as the workout really takes: sets, reps and rest included.
  const len = Math.max(1, Math.round(item.len));
  const start = findSlot(day.blocks, len, nowMin, 24 * 60);
  if (start == null) return { text: "No free time left today. Try a shorter workout." };
  const id = uid();
  updateDay((s) => ({
    ...s,
    blocks: [...s.blocks, { id, title: item.title, start, end: start + len, tone: item.tone, steps: item.steps.map((text) => ({ id: uid(), text, done: false })) }].sort((a, b) => a.start - b.start),
  }));
  return {
    text: `On your day at ${fmt(start)}`,
    onDay: true,
    undo: () => updateDay((s) => ({ ...s, blocks: s.blocks.filter((b) => b.id !== id) })),
  };
}

function PutOnDay({ title, len, tone, steps }: { title: string; len: number; tone: Tone; steps: string[] }) {
  const [saved, setSaved] = useState<({ key: string } & PutResult) | null>(null);
  if (saved?.key === title) {
    return (
      <p role="status" className="flex min-h-11 flex-wrap items-center gap-x-3 text-[14px] font-semibold text-white">
        <span className="flex items-center gap-2">
          <Check className="h-4 w-4" strokeWidth={3} /> {saved.text}
        </span>
        {saved.onDay && (
          <button type="button" onClick={() => (window.location.hash = "today")} className="h-11 underline underline-offset-4">
            See it
          </button>
        )}
        {saved.undo && (
          <button
            type="button"
            onClick={() => {
              saved.undo?.();
              setSaved(null);
            }}
            className="h-11 opacity-80 hover:opacity-100"
          >
            Undo
          </button>
        )}
      </p>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        const res = putWorkoutOnDay({ title, len, tone, steps });
        setSaved({ key: title, ...res });
        if (res.undo) burst(e.clientX, e.clientY, { count: 12 });
      }}
      className="dl-btn !h-11 shrink-0 !px-5 !text-[14px] !font-semibold bg-white text-[#0e1530]"
    >
      <CalendarPlus className="h-4 w-4" /> Put it on my day
    </button>
  );
}

/* ── Sheet: a right-hand drawer with focus trap and Escape to close ──────── */

function Sheet({ open, label, width = 640, onClose, children }: { open: boolean; label: string; width?: number; onClose: () => void; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>("button:not(:disabled),input,select,a[href]")];
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey ? active === first || active === panel.current : active === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex justify-end bg-[#0e1530]/45 p-2 backdrop-blur-[3px] sm:p-3"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            initial={{ x: 70, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 50, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="dl-scroll relative h-full w-full overflow-y-auto rounded-[26px] bg-[var(--dl-surface)] text-[var(--dl-ink)] shadow-2xl outline-none"
            style={{ maxWidth: width }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="absolute top-5 right-5 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--dl-surface-2)] sm:top-7 sm:right-7"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
            <div className="@container px-5 pt-7 pb-10 sm:px-9 sm:pt-9">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function SheetHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-7">
      <h2 className="dl-display pr-14 text-[38px] leading-[1.02]">{title}</h2>
      {(sub || right) && (
        <div className="mt-2 flex min-h-10 flex-wrap items-center justify-between gap-3">
          <p className="text-[14.5px] text-[var(--dl-ink-2)]">{sub}</p>
          {right}
        </div>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3 text-[15.5px]" style={{ fontFamily: "inherit", fontWeight: 600 }}>
      {children}
    </h3>
  );
}

function StepButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--dl-surface-2)]">
      {children}
    </button>
  );
}

/* ── Your workout: edit the order, the presets and each exercise's plan ───── */

const PLAN_STEPS: Record<keyof ExercisePlan, number> = { sets: 1, reps: 1, weight: 2.5, rest: 15 };

function PlanEditor({ id }: { id: string }) {
  const g = gymStore.use();
  if (!g) return null;
  const m = moveById(id);
  const p = planOf(g, id);
  const d = planFor(m);
  const custom = p.sets !== d.sets || p.reps !== d.reps || p.weight !== d.weight || p.rest !== d.rest;
  const timed = isTimed(m);
  const step = (name: keyof ExercisePlan, dir: 1 | -1) => {
    const delta = dir * (name === "reps" && timed ? 5 : PLAN_STEPS[name]);
    gymStore.update((s) => stepPlan(s, id, name, delta));
  };
  const field = (name: keyof ExercisePlan, label: string, value: React.ReactNode, unit?: string) => {
    const [min, max] = planRange(m, name);
    return (
      <Stepper
        name={m.name}
        label={label}
        value={value}
        unit={unit}
        onLess={() => step(name, -1)}
        onMore={() => step(name, 1)}
        canLess={p[name] > min}
        canMore={p[name] < max}
      />
    );
  };
  const reset = () =>
    gymStore.update((s) => {
      const plans = { ...s.plans };
      delete plans[id];
      return { ...s, plans };
    });
  return (
    <div>
      <div className={`grid grid-cols-2 gap-2 ${timed ? "@md:grid-cols-3" : "@md:grid-cols-4"}`}>
        {field("sets", "Sets", p.sets)}
        {field("reps", timed ? "Seconds" : "Reps", p.reps, timed ? "sec" : undefined)}
        {!timed && field("weight", "Weight", p.weight, "kg")}
        {field("rest", "Rest", mmss(p.rest))}
      </div>
      {custom && (
        <button
          type="button"
          onClick={reset}
          aria-label={`Reset plan for ${m.name}`}
          className="mt-2 ml-auto flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-[var(--dl-ink-2)] hover:bg-[var(--dl-surface-2)]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset to default
        </button>
      )}
    </div>
  );
}

function PlanDialog({ id }: { id: string }) {
  const g = gymStore.use();
  if (!g) return null;
  const m = moveById(id);
  const p = planOf(g, id);
  const last = lastResult(g, id);
  const next = nextPlan(m, p, last);
  const info = exerciseForMove(id);
  const muscles = info ? [...info.primary, ...info.secondary] : [];
  return (
    <>
      <SheetHead title={m.name} sub={planLabel(m, p)} />
      {last && (
        <p className="mb-4 text-[13px] text-[var(--dl-ink-2)]">
          Last time: {lastLabel(m, last)} · {fmtDate(last.date, { day: "numeric", month: "short" })}
        </p>
      )}
      {info && (
        <div className="mb-4 rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="dl-chip dl-chip-grey">{EQUIPMENT_LABEL[info.equipment]}</span>
            <span className="dl-chip dl-chip-grey">{LEVEL_LABEL[info.level]}</span>
            {muscles.map((mu) => (
              <span key={mu} className="dl-chip" style={{ background: "var(--dl-surface)", color: "var(--dl-ink-2)" }}>
                {MUSCLE_LABEL[mu]}
              </span>
            ))}
          </div>
          {info.instructions.length > 0 && (
            <>
              <p className="dl-eyebrow mt-3 mb-1.5">How to</p>
              <ol className="list-decimal space-y-1.5 pl-4 text-[13px] leading-relaxed text-[var(--dl-ink-2)]">
                {info.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </>
          )}
        </div>
      )}
      <PlanEditor id={id} />
      {next && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-semibold text-[var(--dl-tone-violet)]">Next: {planLabel(m, next)}</span>
          <button
            type="button"
            onClick={() => gymStore.update((s) => ({ ...s, plans: { ...s.plans, [id]: next } }))}
            aria-label={`Use next plan for ${m.name}`}
            className="h-8 rounded-full px-3 text-[12px] font-semibold"
            style={{ background: "var(--dl-primary-soft)", color: "var(--dl-primary-2)" }}
          >
            Use
          </button>
        </div>
      )}
    </>
  );
}

function WorkoutDialog() {
  const g = gymStore.use();
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<Muscle | "all">("all");
  const [equipment, setEquipment] = useState<EquipmentId | "all">("all");
  const [level, setLevel] = useState<ExerciseLevel | "all">("all");
  const [limit, setLimit] = useState(48);
  const [hist, setHist] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  if (!g) return null;
  const { flow } = g;
  const totalMin = workoutMinutes(g);
  const toggle = (id: string) =>
    gymStore.update((s) => {
      if (s.flow.includes(id)) return s.flow.length > 1 ? updateFlow(s, s.flow.filter((x) => x !== id)) : s;
      return updateFlow(s, [...s.flow, id]);
    });
  const q = query.trim().toLowerCase();
  const hasFilter = group !== "all" || !!q || muscle !== "all" || equipment !== "all" || level !== "all";
  const clearFilters = () => {
    setGroup("all");
    setQuery("");
    setMuscle("all");
    setEquipment("all");
    setLevel("all");
    setLimit(48);
  };
  const visible = GYM_MOVES.filter((m) => {
    if (m.legacy && !flow.includes(m.id)) return false;
    if (group !== "all" && m.group !== group) return false;
    const info = exerciseForMove(m.id);
    const muscles = info ? [...info.primary, ...info.secondary] : [];
    if (muscle !== "all" && !muscles.includes(muscle)) return false;
    if (equipment !== "all" && info?.equipment !== equipment) return false;
    if (level !== "all" && info?.level !== level) return false;
    if (q) {
      const hay = [m.name, m.cue, info ? EQUIPMENT_LABEL[info.equipment] : "", info ? LEVEL_LABEL[info.level] : "", ...muscles.map((mu) => MUSCLE_LABEL[mu])]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  return (
    <>
      <SheetHead title="Your workout" sub={`${flow.length} ${flow.length === 1 ? "exercise" : "exercises"}, about ${totalMin} min with sets and rest`} />
      <div className="flex flex-wrap gap-2">
        {GYM_PRESETS.map((p) => {
          const on = p.flow.join() === flow.join();
          return (
            <motion.button
              key={p.name}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => gymStore.update((s) => updateFlow(s, p.flow))}
              aria-pressed={on}
              className="h-10 rounded-full px-4 text-[14px] font-semibold"
              style={on ? { background: "var(--dl-primary-soft)", color: "var(--dl-primary-2)" } : { background: "var(--dl-surface-2)", color: "var(--dl-ink-2)" }}
            >
              {p.name}
            </motion.button>
          );
        })}
      </div>
      <section className="mt-9">
        <SectionTitle>Sets, reps, weight and rest</SectionTitle>
        <p className="mb-3 text-[13.5px] text-[var(--dl-ink-2)]">Change each exercise in your flow. Saved on this device.</p>
        <ol className="space-y-2.5">
          {flow.map((id, i) => {
            const m = moveById(id);
            const p = planOf(g, id);
            const last = lastResult(g, id);
            const next = nextPlan(m, p, last);
            const list = g.results?.[id] ?? [];
            return (
              <li key={`${id}-${i}`} className="rounded-[24px] p-3 ring-1 ring-[var(--dl-line)]">
                <div className="mb-2.5 flex items-center gap-2.5">
                  <span className="dl-pose block h-11 w-11 shrink-0">
                    <MoveThumb id={id} className="h-full w-full" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">
                      {i + 1}. {m.name}
                    </span>
                    <span className="block truncate text-[12.5px] text-[var(--dl-ink-2)]">{planLabel(m, p)}</span>
                    {last && (
                      <span className="block truncate text-[12px] text-[var(--dl-ink-2)] opacity-75" title={`${lastLabel(m, last)}, ${fmtDate(last.date)}`}>
                        Last time: {lastLabel(m, last)} · {fmtDate(last.date, { day: "numeric", month: "short" })}
                      </span>
                    )}
                    {next && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-semibold text-[var(--dl-tone-violet)]">Next: {planLabel(m, next)}</span>
                        <button
                          type="button"
                          onClick={() => gymStore.update((s) => ({ ...s, plans: { ...s.plans, [id]: next } }))}
                          aria-label={`Use next plan for ${m.name}`}
                          className="h-8 rounded-full px-3 text-[12px] font-semibold"
                          style={{ background: "var(--dl-primary-soft)", color: "var(--dl-primary-2)" }}
                        >
                          Use
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggle(id)}
                    disabled={flow.length === 1}
                    aria-label={`Remove ${m.name} from your workout`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--dl-surface-2)] disabled:opacity-35"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(id)}
                    aria-label={`Edit plan for ${m.name}`}
                    className="flex h-9 items-center gap-1.5 rounded-full bg-[var(--dl-surface-2)] px-3.5 text-[13px] font-semibold"
                  >
                    Edit plan
                  </button>
                  {list.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setHist(hist === id ? null : id)}
                      aria-expanded={hist === id}
                      aria-label={`History for ${m.name}`}
                      className="flex h-9 items-center gap-1.5 rounded-full bg-[var(--dl-surface-2)] px-3.5 text-[13px] font-semibold"
                    >
                      <History className="h-3.5 w-3.5" /> History ({list.length})
                    </button>
                  )}
                </div>
                {hist === id && list.length > 0 && (
                  <ul className="mt-2 space-y-0.5 rounded-[16px] bg-[var(--dl-surface-2)] p-1.5">
                    {list
                      .map((r, j) => ({ r, j }))
                      .reverse()
                      .map(({ r, j }) => (
                        <li key={`${r.date}-${j}`} className="flex items-center gap-2 py-0.5 pr-1 pl-2.5 text-[12.5px]">
                          <span className="min-w-0 flex-1 truncate">
                            <b className="font-semibold">{fmtDate(r.date, { day: "numeric", month: "short" })}</b>
                            <span className="text-[var(--dl-ink-2)]"> · {lastLabel(m, r)}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => gymStore.update((s) => deleteResult(s, id, j))}
                            aria-label={`Delete result for ${m.name} on ${fmtDate(r.date)}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dl-ink-2)] hover:bg-[var(--dl-raised)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      <section className="mt-9">
        <SectionTitle>Tap exercises in the order you want them</SectionTitle>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {[{ id: "all", name: "All" }, ...GYM_GROUPS].map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                setGroup(x.id);
                setLimit(48);
              }}
              aria-pressed={group === x.id}
              className="h-9 rounded-full px-3.5 text-[13px] font-semibold"
              style={group === x.id ? { background: "var(--dl-raised)", color: "var(--dl-ink)", boxShadow: "var(--dl-shadow)" } : { background: "var(--dl-surface-2)", color: "var(--dl-ink-2)" }}
            >
              {x.name}
            </button>
          ))}
        </div>
        <div className="mb-4 space-y-2">
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(48);
            }}
            placeholder="Search exercises"
            aria-label="Search exercises"
            className="h-10 w-full rounded-full bg-[var(--dl-surface-2)] px-4 text-[13.5px] text-[var(--dl-ink)] outline-none placeholder:text-[var(--dl-ink-3)] focus:ring-2 focus:ring-[var(--dl-tone-violet)]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={muscle}
              onChange={(e) => {
                setMuscle(e.target.value as Muscle | "all");
                setLimit(48);
              }}
              aria-label="Filter by muscle"
              className="h-10 rounded-full bg-[var(--dl-surface-2)] px-3 text-[13px] font-semibold text-[var(--dl-ink)]"
            >
              <option value="all">All muscles</option>
              {(Object.keys(MUSCLE_LABEL) as Muscle[]).map((mu) => (
                <option key={mu} value={mu}>
                  {MUSCLE_LABEL[mu]}
                </option>
              ))}
            </select>
            <select
              value={equipment}
              onChange={(e) => {
                setEquipment(e.target.value as EquipmentId | "all");
                setLimit(48);
              }}
              aria-label="Filter by equipment"
              className="h-10 rounded-full bg-[var(--dl-surface-2)] px-3 text-[13px] font-semibold text-[var(--dl-ink)]"
            >
              <option value="all">All equipment</option>
              {(Object.keys(EQUIPMENT_LABEL) as EquipmentId[]).map((eq) => (
                <option key={eq} value={eq}>
                  {EQUIPMENT_LABEL[eq]}
                </option>
              ))}
            </select>
            <select
              value={level}
              onChange={(e) => {
                setLevel(e.target.value as ExerciseLevel | "all");
                setLimit(48);
              }}
              aria-label="Filter by level"
              className="h-10 rounded-full bg-[var(--dl-surface-2)] px-3 text-[13px] font-semibold text-[var(--dl-ink)]"
            >
              <option value="all">All levels</option>
              {(Object.keys(LEVEL_LABEL) as ExerciseLevel[]).map((lv) => (
                <option key={lv} value={lv}>
                  {LEVEL_LABEL[lv]}
                </option>
              ))}
            </select>
            {hasFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-10 rounded-full px-3.5 text-[13px] font-semibold text-[var(--dl-ink-2)] hover:bg-[var(--dl-surface-2)]"
              >
                Clear filters
              </button>
            )}
          </div>
          <p className="text-[12px] text-[var(--dl-ink-3)]" aria-live="polite">
            {visible.length} {visible.length === 1 ? "exercise" : "exercises"}
          </p>
        </div>
        {visible.length === 0 ? (
          <p className="rounded-[20px] bg-[var(--dl-surface-2)] p-5 text-center text-[13px] text-[var(--dl-ink-2)]">No exercises match these filters.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 @lg:grid-cols-4">
            {visible.slice(0, limit).map((m) => {
              const at = flow.indexOf(m.id);
              const on = at >= 0;
              return (
                <motion.button
                  key={m.id}
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => toggle(m.id)}
                  aria-pressed={on}
                  className="relative overflow-hidden rounded-[20px] pt-4 pb-3 text-[13px] font-semibold"
                  style={{
                    background: on ? "var(--dl-soft-violet)" : "var(--dl-surface-2)",
                    boxShadow: on ? "inset 0 0 0 2px var(--dl-tone-violet)" : undefined,
                  }}
                >
                  <span className="dl-pose mx-2 block">
                    <MoveThumb id={m.id} className="mx-auto h-[84px] w-full" />
                  </span>
                  <span className="mt-2 block truncate px-1.5" title={m.name}>
                    {m.name}
                  </span>
                  {on && (
                    <motion.span
                      initial={{ scale: 0.4 }}
                      animate={{ scale: 1 }}
                      className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold text-white"
                      style={{ background: VIOLET_BG }}
                    >
                      {at + 1}
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
          </div>
        )}
        {visible.length > limit && (
          <button
            type="button"
            onClick={() => setLimit((v) => v + 48)}
            className="mt-4 flex h-10 w-full items-center justify-center rounded-full bg-[var(--dl-surface-2)] text-[13px] font-semibold text-[var(--dl-ink-2)]"
          >
            Show more ({visible.length - limit} left)
          </button>
        )}
      </section>
      <Sheet open={!!editing} label="Edit plan" onClose={() => setEditing(null)}>
        {editing && <PlanDialog id={editing} />}
      </Sheet>
    </>
  );
}

const BREATHE_MODES = [
  { name: "Calm", use: "Slows you down", steps: [["Breathe in", 4], ["Breathe out", 6]] as [string, number][] },
  { name: "Focus", use: "Clears your head", steps: [["Breathe in", 4], ["Hold", 4], ["Breathe out", 4], ["Hold", 4]] as [string, number][] },
  { name: "Sleep", use: "Before bed", steps: [["Breathe in", 4], ["Hold", 7], ["Breathe out", 8]] as [string, number][] },
];

function BreatheDialog() {
  const [mode, setMode] = useState(0);
  const [tick, setTick] = useState(-1);
  const steps = BREATHE_MODES[mode].steps;
  const cycle = steps.reduce((n, s) => n + s[1], 0);
  const on = tick >= 0;
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [on]);
  let pos = on ? tick % cycle : 0;
  let k = 0;
  while (pos >= steps[k][1]) {
    pos -= steps[k][1];
    k++;
  }
  const [label, secs] = steps[k];
  const inhale = on && (label === "Breathe in" || (label === "Hold" && steps[k - 1]?.[0] === "Breathe in"));
  const sub = `${BREATHE_MODES[mode].use}. ${steps
    .map((s) => `${s[0].replace("Breathe ", "").toLowerCase()} ${s[1]}`)
    .join(", ")
    .replace(/^./, (c) => c.toUpperCase())}.`;
  return (
    <>
      <SheetHead title="Breathe" sub={sub} />
      <button
        type="button"
        onClick={() => setTick(on ? -1 : 0)}
        aria-label={on ? "Stop breathing" : "Start breathing"}
        className="relative flex h-[min(56vh,440px)] w-full items-center justify-center overflow-hidden rounded-[28px] text-white"
        style={{ background: BREATHE_BG }}
      >
        <span className="relative flex h-[290px] w-[290px] items-center justify-center">
          {[1, 0.8, 0.6].map((base, i) => (
            <span
              key={base}
              className="absolute inset-0 rounded-full"
              style={{
                background: "#fff",
                opacity: 0.12 + 0.05 * i,
                transform: `scale(${base * (inhale ? 1 : on ? 0.6 : 0.8)})`,
                transition: `transform ${on ? secs : 0.6}s cubic-bezier(.4,0,.4,1)`,
              }}
            />
          ))}
          <span className="relative text-center">
            <span className="block text-[17px] font-semibold">{on ? label : "Start"}</span>
            {on && <span className="dl-display block text-[52px] leading-none tabular-nums">{secs - pos}</span>}
          </span>
        </span>
        {on && <span className="absolute bottom-5 text-[14px] font-medium">Tap to stop</span>}
      </button>
      <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-full bg-[var(--dl-surface-2)] p-1">
        {BREATHE_MODES.map((m, i) => (
          <button
            key={m.name}
            type="button"
            onClick={() => {
              setMode(i);
              if (on) setTick(0);
            }}
            aria-pressed={mode === i}
            className="h-11 rounded-full text-[14px] font-semibold"
            style={mode === i ? { background: "var(--dl-raised)", boxShadow: "var(--dl-shadow)" } : { color: "var(--dl-ink-2)" }}
          >
            {m.name}
          </button>
        ))}
      </div>
    </>
  );
}

function SessionDialog({ summary, onUndo }: { summary: SessionSummary; onUndo: () => void }) {
  return (
    <>
      <SheetHead title="Session saved" sub={`${summary.min} ${summary.min === 1 ? "minute" : "minutes"} added to your day · ${volumeText(summary)}`} />
      <ul className="space-y-2">
        {summary.items.map((it) => {
          const m = moveById(it.id);
          return (
            <li key={it.id} className="flex items-center gap-2.5 rounded-[20px] bg-[var(--dl-surface-2)] p-2.5 pr-4">
              <span className="dl-pose block h-11 w-11 shrink-0">
                <MoveThumb id={it.id} className="h-full w-full" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{m.name}</span>
                <span className="block truncate text-[12.5px] text-[var(--dl-ink-2)]">{lastLabel(m, { date: summary.date, sets: it.sets })}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onUndo}
        className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--dl-surface-2)] text-[14px] font-semibold"
      >
        <RotateCcw className="h-4 w-4" /> Undo this workout
      </button>
    </>
  );
}
/* ── Sticky summary bar ──────────────────────────────────────────────────── */

const SECTIONS = [
  ["Workout", "gym-workout"],
  ["Progress", "gym-progress"],
  ["History", "gym-history"],
  ["Routines", "gym-routines"],
] as const;

function StickySummary({ time, sets, kg, canFinish, onJump, onFinish }: { time: string; sets: number; kg: number; canFinish: boolean; onJump: (id: string) => void; onFinish: () => void }) {
  return (
    <div
      className="sticky top-0 z-20 -mx-3 mt-3 flex min-h-16 items-center gap-2 overflow-x-auto border-b px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6"
      style={{ background: "color-mix(in srgb, var(--dl-surface) 88%, transparent)", borderColor: "var(--dl-line)" }}
    >
      <span className="dl-chip dl-chip-grey shrink-0 tabular-nums" title="Workout time so far">{time}</span>
      <span className="dl-chip dl-chip-grey shrink-0 tabular-nums">{sets} sets</span>
      <span className="dl-chip dl-chip-grey shrink-0 tabular-nums">{kg.toLocaleString()} kg</span>
      <span className="mx-1 h-6 w-px shrink-0" style={{ background: "var(--dl-line)" }} />
      {SECTIONS.map(([label, id]) => (
        <button key={id} type="button" onClick={() => onJump(id)} className="h-11 shrink-0 rounded-full px-3 text-[13px] font-semibold text-[var(--dl-ink-2)] hover:bg-[var(--dl-surface-2)]">
          {label}
        </button>
      ))}
      <button
        type="button"
        onClick={onFinish}
        disabled={!canFinish}
        className="ml-auto h-11 shrink-0 rounded-full px-5 text-[13.5px] font-semibold text-white disabled:opacity-40"
        style={{ background: VIOLET_BG }}
      >
        Finish
      </button>
    </div>
  );
}

/* ── Exercise card with the per-set table ────────────────────────────────── */

const TYPE_STYLE: Record<SetType, { bg: string; color: string }> = {
  warmup: { bg: "#fef3c7", color: "#b45309" },
  normal: { bg: "var(--dl-surface-2)", color: "var(--dl-ink-2)" },
  drop: { bg: "#ede9fe", color: "#6d28d9" },
  failure: { bg: "#fee2e2", color: "#b91c1c" },
};

const shortType: Record<SetType, string> = { warmup: "W", normal: "", drop: "D", failure: "F" };

const prevSetText = (r: SetResult | undefined, timed: boolean) => {
  if (!r) return "—";
  if (timed) return `${r.reps}s`;
  return r.weight > 0 ? `${r.reps}×${r.weight}` : `${r.reps}`;
};

const cardGrid = (timed: boolean) =>
  timed
    ? "grid-cols-[40px_minmax(0,1fr)_minmax(104px,1.3fr)_44px] sm:grid-cols-[44px_minmax(0,1fr)_140px_44px]"
    : "grid-cols-[40px_minmax(0,1fr)_60px_56px_44px] sm:grid-cols-[44px_minmax(0,1fr)_72px_72px_44px]";

function ExerciseCard({
  gym,
  id,
  index,
  expanded,
  rows,
  superset,
  menuOpen,
  typeMenu,
  timeRun,
  onExpand,
  onMenu,
  onSet,
  onDone,
  onAddSet,
  onTypeMenu,
  onType,
  onTimeToggle,
  onSuperset,
  onReplace,
  onMove,
  onRemove,
}: {
  gym: GymState;
  id: string;
  index: number;
  expanded: boolean;
  rows: SetResult[];
  superset: string | null;
  menuOpen: boolean;
  typeMenu: number | null;
  timeRun: { index: number; sec: number } | null;
  onExpand: () => void;
  onMenu: (v: boolean) => void;
  onSet: (index: number, patch: Partial<SetResult>) => void;
  onDone: (index: number, ev: React.MouseEvent) => void;
  onAddSet: () => void;
  onTypeMenu: (index: number | null) => void;
  onType: (index: number, type: SetType) => void;
  onTimeToggle: (index: number) => void;
  onSuperset: () => void;
  onReplace: () => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
}) {
  const m = moveById(id);
  const p = planOf(gym, id);
  const timed = isTimed(m);
  const last = lastResult(gym, id);
  const done = rows.filter(isSetDone).length;
  const info = exerciseForMove(id);
  if (!expanded) {
    return (
      <article id={`gym-card-${id}`} className="scroll-mt-24 rounded-[24px] p-3 ring-1 ring-[var(--dl-line)]" style={{ background: "var(--dl-surface)" }}>
        <button type="button" onClick={onExpand} aria-expanded={false} className="flex min-h-11 w-full items-center gap-3 text-left">
          <span className="dl-pose block h-12 w-12 shrink-0">
            <MoveThumb id={id} className="h-full w-full" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 block text-[15px] font-semibold break-words">{m.name}</span>
            <span className="block truncate text-[12.5px] text-[var(--dl-ink-2)]">
              {done}/{rows.length} sets · {planLabel(m, p)}
              {last ? ` · Last ${lastLabel(m, last)}` : ""}
            </span>
          </span>
          {superset && <span className="dl-chip shrink-0" style={{ background: "#ede9fe", color: "#6d28d9" }}>Superset</span>}
          {done >= rows.length && rows.length > 0 && <Check className="h-5 w-5 shrink-0 text-emerald-500" strokeWidth={2.6} />}
          <ChevronDown className="h-5 w-5 shrink-0 text-[var(--dl-ink-3)]" />
        </button>
      </article>
    );
  }
  return (
    <article id={`gym-card-${id}`} className="scroll-mt-24 rounded-[24px] p-4 ring-1 ring-[var(--dl-line)] sm:p-6" style={{ background: "var(--dl-surface)" }}>
      <div className="relative grid grid-cols-[64px_minmax(0,1fr)_44px] items-center gap-3 sm:grid-cols-[96px_minmax(0,1fr)_44px] sm:gap-4">
        <span className="dl-pose block h-16 w-16 sm:h-24 sm:w-24">
          <MoveThumb id={id} className="h-full w-full" />
        </span>
        <div className="min-w-0">
          <h3 className="text-[18px] leading-tight font-semibold break-words sm:text-[22px]" title={m.name}>{m.name}</h3>
          <p className="mt-1 line-clamp-2 text-[13px] text-[var(--dl-ink-2)]">{m.cue}</p>
          <p className="mt-1 text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            {planLabel(m, p)}
            {p.rest > 0 ? ` · ${p.rest} s rest` : ""}
            {info ? ` · ${EQUIPMENT_LABEL[info.equipment]} · ${LEVEL_LABEL[info.level]}` : ""}
          </p>
          {superset && (
            <p className="mt-1 text-[12px] font-semibold" style={{ color: "#6d28d9" }}>
              Superset with {moveById(superset).name}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onMenu(!menuOpen)}
          aria-label={`Options for ${m.name}`}
          aria-expanded={menuOpen}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--dl-surface-2)]"
        >
          <MoreVertical className="h-5 w-5" />
        </button>
        {menuOpen && (
          <div className="absolute top-11 right-0 z-30 w-52 rounded-[18px] p-1.5 shadow-xl ring-1 ring-[var(--dl-line)]" style={{ background: "var(--dl-surface)" }}>
            <button type="button" onClick={onSuperset} disabled={!superset && index === gym.flow.length - 1} className="flex h-11 w-full items-center rounded-[14px] px-3 text-left text-[13px] font-medium hover:bg-[var(--dl-surface-2)] disabled:opacity-40">
              {superset ? "Remove superset" : "Superset with next"}
            </button>
            <button type="button" onClick={onReplace} className="flex h-11 w-full items-center rounded-[14px] px-3 text-left text-[13px] font-medium hover:bg-[var(--dl-surface-2)]">
              Replace exercise
            </button>
            <button type="button" onClick={() => onMove(-1)} disabled={index === 0} className="flex h-11 w-full items-center rounded-[14px] px-3 text-left text-[13px] font-medium hover:bg-[var(--dl-surface-2)] disabled:opacity-40">
              Move up
            </button>
            <button type="button" onClick={() => onMove(1)} disabled={index === gym.flow.length - 1} className="flex h-11 w-full items-center rounded-[14px] px-3 text-left text-[13px] font-medium hover:bg-[var(--dl-surface-2)] disabled:opacity-40">
              Move down
            </button>
            <button type="button" onClick={onRemove} disabled={gym.flow.length === 1} className="flex h-11 w-full items-center rounded-[14px] px-3 text-left text-[13px] font-medium text-red-600 hover:bg-[var(--dl-surface-2)] disabled:opacity-40">
              Remove
            </button>
          </div>
        )}
      </div>

      <div className="mt-4">
        <div className={`grid items-center gap-1.5 px-1 pb-1 text-[11px] font-semibold tracking-wide text-[var(--dl-ink-3)] uppercase ${cardGrid(timed)}`}>
          <span>Set</span>
          <span>Previous</span>
          {timed ? <span>Time</span> : (<><span className="text-center">KG</span><span className="text-center">Reps</span></>)}
          <span className="text-center">Done</span>
        </div>
        <div className="flex flex-col gap-1.5">
          {rows.map((row, i) => {
            const doneSet = isSetDone(row);
            const type = setTypeOf(row);
            const style = TYPE_STYLE[type];
            const running = timeRun?.index === i;
            const prev = last?.sets[i];
            return (
              <div key={i} className={`grid items-center gap-1.5 rounded-[16px] px-1 py-1.5 ${doneSet ? "bg-emerald-500/15" : ""} ${cardGrid(timed)}`}>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onTypeMenu(typeMenu === i ? null : i)}
                    aria-label={`Set ${i + 1} type: ${SET_TYPE_LABEL[type]}`}
                    aria-expanded={typeMenu === i}
                    title={`${SET_TYPE_LABEL[type]} set`}
                    className="flex h-11 w-full items-center justify-center rounded-[14px] text-[13px] font-bold"
                    style={{ background: style.bg, color: style.color }}
                  >
                    {shortType[type] || i + 1}
                  </button>
                  {typeMenu === i && (
                    <div className="absolute top-12 left-0 z-30 w-32 rounded-[16px] p-1 shadow-xl ring-1 ring-[var(--dl-line)]" style={{ background: "var(--dl-surface)" }}>
                      {(Object.keys(SET_TYPE_LABEL) as SetType[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onType(i, t)}
                          aria-pressed={type === t}
                          className="flex h-10 w-full items-center gap-2 rounded-[12px] px-2.5 text-left text-[12.5px] font-semibold hover:bg-[var(--dl-surface-2)]"
                        >
                          <span className="h-3 w-3 rounded-full" style={{ background: TYPE_STYLE[t].color }} />
                          {SET_TYPE_LABEL[t]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className="truncate text-center text-[13px] tabular-nums text-[var(--dl-ink-2)]">{prevSetText(prev, timed)}</span>
                {timed ? (
                  <span className="flex min-w-0 items-center gap-1">
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label={`${m.name} set ${i + 1} time in seconds`}
                      value={running ? timeRun.sec : row.reps}
                      onChange={(e) => onSet(i, { reps: Math.max(0, Number(e.target.value) || 0) })}
                      className="h-11 min-w-0 flex-1 rounded-[14px] border-0 bg-[var(--dl-surface-2)] text-center text-[16px] tabular-nums outline-none focus:ring-2 focus:ring-[var(--dl-tone-violet)]"
                    />
                    <button
                      type="button"
                      onClick={() => onTimeToggle(i)}
                      aria-label={running ? `Stop timer for ${m.name} set ${i + 1}` : `Start timer for ${m.name} set ${i + 1}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
                      style={{ background: running ? "var(--dl-primary)" : "var(--dl-surface-2)", color: running ? "#fff" : "var(--dl-ink-2)" }}
                    >
                      {running ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="ml-0.5 h-4 w-4" fill="currentColor" />}
                    </button>
                  </span>
                ) : (
                  <>
                    <input
                      type="number"
                      inputMode="decimal"
                      aria-label={`${m.name} set ${i + 1} weight in kg`}
                      value={row.weight}
                      onChange={(e) => onSet(i, { weight: Math.max(0, Number(e.target.value) || 0) })}
                      className="h-11 w-full rounded-[14px] border-0 bg-[var(--dl-surface-2)] text-center text-[16px] tabular-nums outline-none focus:ring-2 focus:ring-[var(--dl-tone-violet)]"
                    />
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label={`${m.name} set ${i + 1} reps`}
                      value={row.reps}
                      onChange={(e) => onSet(i, { reps: Math.max(0, Number(e.target.value) || 0) })}
                      className="h-11 w-full rounded-[14px] border-0 bg-[var(--dl-surface-2)] text-center text-[16px] tabular-nums outline-none focus:ring-2 focus:ring-[var(--dl-tone-violet)]"
                    />
                  </>
                )}
                <button
                  type="button"
                  onClick={(ev) => onDone(i, ev)}
                  aria-label={`${m.name} set ${i + 1} ${doneSet ? "not done" : "done"}`}
                  aria-pressed={doneSet}
                  className="flex h-11 w-11 items-center justify-center rounded-full border-2"
                  style={{ borderColor: doneSet ? "#22c55e" : "var(--dl-line-2)", background: doneSet ? "#22c55e" : "transparent", color: doneSet ? "#fff" : "var(--dl-ink-3)" }}
                >
                  <Check className="h-4 w-4" strokeWidth={3} />
                </button>
              </div>
            );
          })}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onAddSet} className="flex h-11 items-center gap-1.5 rounded-full bg-[var(--dl-surface-2)] px-4 text-[13px] font-semibold">
            <Plus className="h-4 w-4" /> Set
          </button>
          <button type="button" onClick={onExpand} aria-label={`Collapse ${m.name}`} className="ml-auto flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[var(--dl-ink-2)]">
            <ChevronUp className="h-4 w-4" /> Collapse
          </button>
        </div>
      </div>
    </article>
  );
}

/* ── Progress: tiles, last 7 days, per-exercise chart ────────────────────── */

function recordsToday(gym: GymState, active: ActiveWorkout) {
  let count = 0;
  for (const [id, rows] of Object.entries(active.sets)) {
    const doneRows = rows.filter(isSetDone);
    if (!doneRows.length) continue;
    const timed = isTimed(moveById(id));
    const best = (sets: SetResult[]) => Math.max(0, ...sets.map((r) => (timed || r.weight <= 0 ? r.reps : r.weight)));
    const prior = (gym.results?.[id] ?? []).filter((r) => r.date !== active.date).flatMap((r) => r.sets);
    if (best(doneRows) > best(prior)) count += 1;
  }
  return count;
}

function ExerciseChart({ gym }: { gym: GymState }) {
  const [pick, setPick] = useState("");
  const [metric, setMetric] = useState<"weight" | "oneRm" | "volume">("weight");
  const id = pick && gym.flow.includes(pick) ? pick : (gym.flow[0] ?? "");
  const m = moveById(id);
  const timed = isTimed(m);
  const points = (() => {
    if (!id) return [];
    const byDate = new Map<string, SetResult[]>();
    for (const r of gym.results?.[id] ?? []) byDate.set(r.date, [...(byDate.get(r.date) ?? []), ...r.sets]);
    return [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, sets]) => {
        let value = 0;
        if (metric === "volume") value = sets.reduce((n, r) => n + (timed ? r.reps : r.reps * r.weight), 0);
        else if (metric === "oneRm") value = Math.max(0, ...sets.map((r) => (timed ? r.reps : r.weight > 0 ? r.weight * (1 + r.reps / 30) : 0)));
        else value = Math.max(0, ...sets.map((r) => (timed ? r.reps : r.weight)));
        return { date, value: Math.round(value * 10) / 10 };
      });
  })();
  const max = Math.max(1, ...points.map((p) => p.value));
  const unit = timed ? "s" : "kg";
  const label = timed ? (metric === "volume" ? "Total time" : "Best time") : metric === "oneRm" ? "Est. 1RM" : metric === "volume" ? "Volume" : "Best weight";
  return (
    <div className="rounded-[24px] p-4 ring-1 ring-[var(--dl-line)] sm:p-5" style={{ background: "var(--dl-surface)" }}>
      <select aria-label="Exercise for chart" value={id} onChange={(e) => setPick(e.target.value)} className="h-11 w-full rounded-full bg-[var(--dl-surface-2)] px-3 text-[13px] font-semibold">
        {gym.flow.map((x) => (
          <option key={x} value={x}>{moveById(x).name}</option>
        ))}
      </select>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {([[ "weight", timed ? "Best time" : "Best weight" ], [ "oneRm", timed ? "Longest hold" : "Est. 1RM" ], [ "volume", timed ? "Total time" : "Volume" ]] as const).map(([k, text]) => (
          <button key={k} type="button" onClick={() => setMetric(k)} aria-pressed={metric === k} className="h-10 rounded-full px-3 text-[12.5px] font-semibold" style={metric === k ? { background: "var(--dl-primary-soft)", color: "var(--dl-primary-2)" } : { background: "var(--dl-surface-2)", color: "var(--dl-ink-2)" }}>
            {text}
          </button>
        ))}
      </div>
      {points.length === 0 ? (
        <p className="mt-4 text-[13px] text-[var(--dl-ink-2)]">No history for this exercise yet.</p>
      ) : (
        <>
          <p className="mt-3 text-[12.5px] text-[var(--dl-ink-2)]">
            {label} · last {points.length} {points.length === 1 ? "session" : "sessions"}
          </p>
          <div className="mt-2 flex h-40 items-end gap-1.5 overflow-hidden">
            {points.slice(-10).map((p) => (
              <div key={p.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${fmtDate(p.date)}: ${p.value} ${unit}`}>
                <span className="w-full rounded-t-[8px]" style={{ height: `${Math.max(3, (p.value / max) * 100)}%`, background: VIOLET_BG }} />
                <span className="text-[10px] text-[var(--dl-ink-3)] tabular-nums">{p.value}</span>
                <span className="truncate text-[10px] text-[var(--dl-ink-3)]">{p.date.slice(8)}/{p.date.slice(5, 7)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ProgressSection({ gym, active }: { gym: GymState; active: ActiveWorkout }) {
  const log = gym.log ?? [];
  const week = gymSummary(gym);
  const doneToday = Object.values(active.sets).flat().filter(isSetDone);
  const todayVol = volumeOf([{ id: "", sets: doneToday.map((r) => ({ reps: r.reps, weight: r.weight })) }]);
  const bars = Array.from({ length: 7 }, (_, i) => dayOffset(i - 6));
  const maxMin = Math.max(1, ...bars.map((d) => minutesOn(log, d)));
  const records = recordsToday(gym, active);
  const tiles = [
    { label: "Time", value: `${week.weekMinutes} min`, sub: "Last 7 days" },
    { label: "Sets", value: `${week.weekSets}`, sub: `${doneToday.length} today` },
    { label: "Volume", value: `${Math.round(week.weekKg).toLocaleString()} kg`, sub: `${Math.round(todayVol.kg)} kg today` },
    { label: "Records", value: `${records}`, sub: records === 1 ? "personal best today" : "personal bests today" },
  ];
  return (
    <section id="gym-progress" className="scroll-mt-24">
      <h2 className="dl-display mb-3 text-[30px]">Progress</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-[24px] p-4 ring-1 ring-[var(--dl-line)]" style={{ background: "var(--dl-surface)" }}>
            <p className="dl-eyebrow">{t.label}</p>
            <p className="dl-display mt-2 text-[28px] leading-none tabular-nums sm:text-[32px]">{t.value}</p>
            <p className="mt-1.5 text-[12px] text-[var(--dl-ink-2)]">{t.sub}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-[24px] p-4 ring-1 ring-[var(--dl-line)] sm:p-5" style={{ background: "var(--dl-surface)" }}>
          <p className="text-[15px] font-semibold">Last 7 days</p>
          <p className="mt-1 text-[12.5px] text-[var(--dl-ink-2)]">{week.weekMinutes} min · {week.weekSets} sets · {Math.round(week.weekKg).toLocaleString()} kg lifted</p>
          <div className="mt-4 flex h-40 items-end gap-2">
            {bars.map((date) => {
              const min = minutesOn(log, date);
              const today = date === todayISO();
              return (
                <div key={date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="flex h-full w-full items-end justify-center">
                    <span className="w-full max-w-[42px] rounded-[10px]" style={{ height: `${Math.max(6, (min / maxMin) * 100)}%`, background: min ? VIOLET_BG : "var(--dl-track)" }} />
                  </span>
                  <span className="text-[11px] text-[var(--dl-ink-2)]">{today ? "Today" : fmtDate(date, { weekday: "short" })}</span>
                </div>
              );
            })}
          </div>
        </div>
        <ExerciseChart gym={gym} />
      </div>
    </section>
  );
}

/* ── History: calendar and past sessions ─────────────────────────────────── */

function HistorySection({ gym }: { gym: GymState }) {
  const [selected, setSelected] = useState(todayISO());
  const today = todayISO();
  const dow = (new Date().getDay() + 6) % 7;
  const days = Array.from({ length: 28 }, (_, i) => dayOffset(i - 21 - dow));
  const log = gym.log ?? [];
  const minOn = (date: string) => minutesOn(log, date);
  const logged = days.filter((d) => minOn(d));
  const total = logged.reduce((n, d) => n + minOn(d), 0);
  const monthVolume = volumeBetween(gym, days[0], days[days.length - 1]);
  const dayVolume = volumeBetween(gym, selected, selected);
  const dayResults = resultsOn(gym, selected);
  const sessionDates = Array.from(
    new Set([
      ...(gym.sessions ?? []).map((x) => x.date),
      ...log.filter((l) => l.min > 0).map((l) => l.date),
      ...Object.values(gym.results ?? {}).flat().map((r) => r.date),
    ]),
  )
    .sort()
    .reverse();
  const bump = (delta: number) =>
    gymStore.update((s) => {
      const prev = s.log ?? [];
      const next = Math.max(0, Math.min(180, minutesOn(prev, selected) + delta));
      return { ...s, log: [...prev.filter((l) => l.date !== selected), ...(next > 0 ? [{ date: selected, min: next }] : [])] };
    });
  return (
    <section id="gym-history" className="scroll-mt-24">
      <h2 className="dl-display mb-3 text-[30px]">History</h2>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-[24px] p-4 ring-1 ring-[var(--dl-line)] sm:p-5" style={{ background: "var(--dl-surface)" }}>
          <p className="text-[15px] font-semibold">Workout days</p>
          <p className="mt-1 mb-3 text-[12.5px] text-[var(--dl-ink-2)]">{logged.length} workouts and {total} min in four weeks · {volumeText(monthVolume)}</p>
          <div className="grid grid-cols-7 gap-1.5">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <span key={d} className="pb-1 text-center text-[12px] font-medium text-[var(--dl-ink-2)]">{d}</span>
            ))}
            {days.map((date) => {
              const min = minOn(date);
              const future = date > today;
              return (
                <button
                  key={date}
                  type="button"
                  disabled={future}
                  onClick={() => setSelected(date)}
                  aria-pressed={selected === date}
                  aria-label={`${fmtDate(date)}, ${min} minutes`}
                  className="flex aspect-square min-h-11 flex-col items-center justify-center rounded-[14px] text-[14px] font-semibold tabular-nums disabled:opacity-35"
                  style={{
                    background: min ? `linear-gradient(160deg, rgba(214,64,140,${0.72 + 0.28 * Math.min(1, min / 40)}), rgba(168,38,104,1))` : "var(--dl-surface-2)",
                    color: min ? "#fff" : "var(--dl-ink-2)",
                    boxShadow: selected === date ? "0 0 0 2px var(--dl-surface), 0 0 0 4px var(--dl-primary)" : undefined,
                  }}
                >
                  {+date.slice(8)}
                </button>
              );
            })}
          </div>
          <div className="mt-4 rounded-[20px] bg-[var(--dl-surface-2)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">{selected === today ? "Today" : fmtDate(selected)}</p>
                <p className="mt-0.5 text-[12.5px] text-[var(--dl-ink-2)]">{dayVolume.sets ? volumeText(dayVolume) : "No sets logged"}</p>
              </div>
              <span className="flex shrink-0 items-center gap-1 [&>button]:bg-[var(--dl-raised)]">
                <StepButton label="5 minutes less" onClick={() => bump(-5)}><Minus className="h-4 w-4" /></StepButton>
                <b className="w-[62px] text-center text-[14px] tabular-nums">{minOn(selected)} min</b>
                <StepButton label="5 minutes more" onClick={() => bump(5)}><Plus className="h-4 w-4" /></StepButton>
              </span>
            </div>
            {dayResults.length > 0 && (
              <ul className="mt-2 space-y-1">
                {dayResults.map(({ id, index, result }) => {
                  const m = moveById(id);
                  return (
                    <li key={`${id}-${index}`} className="flex items-center gap-2 text-[12.5px]">
                      <span className="min-w-0 flex-1 truncate">
                        <b className="font-semibold">{m.name}</b>
                        <span className="text-[var(--dl-ink-2)]"> · {lastLabel(m, result)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => gymStore.update((s) => ({ ...deleteResult(s, id, index), ...(result.date === today ? { active: undefined } : {}) }))}
                        aria-label={`Delete result for ${m.name} on ${fmtDate(result.date)}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dl-ink-2)] hover:bg-[var(--dl-raised)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
        <div className="rounded-[24px] p-4 ring-1 ring-[var(--dl-line)] sm:p-5" style={{ background: "var(--dl-surface)" }}>
          <p className="text-[15px] font-semibold">Past sessions</p>
          {sessionDates.length === 0 ? (
            <p className="mt-3 text-[13px] text-[var(--dl-ink-2)]">No saved sessions yet. Finish a workout to see it here.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-1">
              {sessionDates.slice(0, 12).map((date) => {
                const vol = volumeBetween(gym, date, date);
                return (
                  <li key={date}>
                    <button
                      type="button"
                      onClick={() => setSelected(date)}
                      className="flex min-h-12 w-full items-center gap-2 rounded-[14px] px-1 py-2 text-left hover:bg-[var(--dl-surface-2)]"
                      aria-pressed={selected === date}
                    >
                      <History className="h-4 w-4 shrink-0 text-[var(--dl-ink-3)]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold">{date === today ? "Today" : fmtDate(date)}</span>
                        <span className="block truncate text-[12px] text-[var(--dl-ink-2)]">{minOn(date)} min · {vol.sets ? volumeText(vol) : "No sets logged"}</span>
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 -rotate-90 text-[var(--dl-ink-3)]" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/* ── Routines: presets, repeat last, progress plan ───────────────────────── */

function RoutinesSection({
  gym,
  onFlow,
  onEditFlow,
  progressEdits,
  progressNote,
  progressConfirm,
  askProgress,
  applyProgress,
  cancelProgress,
}: {
  gym: GymState;
  onFlow: (flow: string[]) => void;
  onEditFlow: () => void;
  progressEdits: { id: string; m: ReturnType<typeof moveById>; from: { sets: number; reps: number; weight: number; rest: number }; to: { sets: number; reps: number; weight: number; rest: number }; name: string }[];
  progressNote: string | null;
  progressConfirm: boolean;
  askProgress: () => void;
  applyProgress: () => void;
  cancelProgress: () => void;
}) {
  const lastS = lastSession(gym);
  const cards = [
    ...GYM_PRESETS.map((p) => ({ title: p.name, sub: p.flow.map((id) => moveById(id).name).join(", "), flow: p.flow })),
    ...(lastS ? [{ title: "Repeat last workout", sub: `${fmtDate(lastS.date)} · ${lastS.flow.length} exercises`, flow: lastS.flow }] : []),
  ];
  return (
    <section id="gym-routines" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="dl-display text-[30px]">Routines</h2>
        <button type="button" onClick={onEditFlow} className="flex h-11 items-center rounded-full bg-[var(--dl-surface-2)] px-4 text-[13px] font-semibold">
          Change your workout
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const on = c.flow.join() === gym.flow.join();
          return (
            <button
              key={c.title}
              type="button"
              onClick={() => onFlow(c.flow)}
              aria-pressed={on}
              className="min-h-[92px] rounded-[24px] p-4 text-left ring-1 ring-[var(--dl-line)] transition-transform hover:-translate-y-0.5"
              style={{ background: on ? "var(--dl-soft-violet)" : "var(--dl-surface)", boxShadow: on ? "inset 0 0 0 2px var(--dl-tone-violet)" : undefined }}
            >
              <span className="block text-[15px] font-semibold">{c.title}</span>
              <span className="mt-1 line-clamp-2 block text-[12.5px] text-[var(--dl-ink-2)]">{c.sub}</span>
              {on && <span className="mt-1.5 block text-[12px] font-semibold text-[var(--dl-tone-violet)]">Current routine</span>}
            </button>
          );
        })}
        <button
          type="button"
          onClick={askProgress}
          className="min-h-[92px] rounded-[24px] p-4 text-left ring-1 ring-[var(--dl-line)] transition-transform hover:-translate-y-0.5"
          style={{ background: "var(--dl-surface)" }}
        >
          <span className="flex items-center gap-2 text-[15px] font-semibold"><TrendingUp className="h-4 w-4" /> Progress plan</span>
          <span className="mt-1 block text-[12.5px] text-[var(--dl-ink-2)]">Raise sets, reps or weight from your last results</span>
        </button>
      </div>
      {progressNote && <p className="mt-2 text-[12.5px] text-[var(--dl-ink-3)]">{progressNote}</p>}
      {progressConfirm && (
        <div className="mt-3 rounded-2xl bg-[var(--dl-surface-2)] p-3 text-[13px]">
          <p className="font-semibold">Apply progression to {progressEdits.length} {progressEdits.length === 1 ? "exercise" : "exercises"}?</p>
          <ul className="mt-1 space-y-0.5 text-[var(--dl-ink-2)]">
            {progressEdits.map((c) => (
              <li key={c.id}>• {c.name}: {planLabel(c.m, c.from)} → {planLabel(c.m, c.to)}</li>
            ))}
          </ul>
          <p className="mt-1 text-[12.5px] text-[var(--dl-ink-2)]">Current sets, reps and weights for these moves will be replaced. Saved sessions stay the same.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={applyProgress} className="h-11 rounded-full bg-[var(--dl-primary)] px-4 text-[13px] font-semibold text-white">Yes, apply</button>
            <button type="button" onClick={cancelProgress} className="h-11 rounded-full bg-[var(--dl-surface)] px-4 text-[13px] font-semibold">Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ── Replace exercise picker ─────────────────────────────────────────────── */

function ReplaceDialog({ current, onPick }: { current: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const list = GYM_MOVES.filter((m) => m.id !== current && !m.legacy && (!query || m.name.toLowerCase().includes(query))).slice(0, 40);
  return (
    <>
      <SheetHead title="Replace exercise" sub={`Swap ${moveById(current).name} for another move`} />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search exercises"
        aria-label="Search replacement exercises"
        className="mb-3 h-11 w-full rounded-full bg-[var(--dl-surface-2)] px-4 text-[14px] outline-none focus:ring-2 focus:ring-[var(--dl-tone-violet)]"
      />
      {list.length === 0 ? (
        <p className="rounded-[20px] bg-[var(--dl-surface-2)] p-4 text-center text-[13px] text-[var(--dl-ink-2)]">No exercises match.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {list.map((m) => (
            <button key={m.id} type="button" onClick={() => onPick(m.id)} className="flex min-h-12 items-center gap-3 rounded-[16px] bg-[var(--dl-surface-2)] px-3 py-2 text-left hover:bg-[var(--dl-raised)]">
              <span className="dl-pose block h-10 w-10 shrink-0"><MoveThumb id={m.id} className="h-full w-full" /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{m.name}</span>
                <span className="block truncate text-[12px] text-[var(--dl-ink-2)]">{m.cue}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/* ── The Gym page ────────────────────────────────────────────────────────── */

type Dialog = "flow" | "breathe" | "replace" | null;

export default function GymPage({ onOpenNotes }: { onOpenNotes?: () => void }) {
  const s = gymStore.use();
  const [activeId, setActiveId] = useState<string | null>(() => {
    const st = gymStore.get();
    const aw = activeWorkout(st);
    return st.flow.find((id) => (aw.sets[id] ?? []).some((r) => !isSetDone(r))) ?? st.flow[0] ?? null;
  });
  const [rest, setRest] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [typeMenu, setTypeMenu] = useState<{ id: string; index: number } | null>(null);
  const [timeRun, setTimeRun] = useState<{ id: string; index: number; sec: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [progressConfirm, setProgressConfirm] = useState(false);
  const [progressNote, setProgressNote] = useState<string | null>(null);

  useEffect(() => {
    if (rest === null) return;
    const id = setTimeout(() => setRest((r) => (r === null ? null : r <= 1 ? null : r - 1)), 1000);
    return () => clearTimeout(id);
  }, [rest]);

  useEffect(() => {
    if (!timeRun) return;
    const id = setTimeout(() => setTimeRun((r) => (r ? { ...r, sec: r.sec + 1 } : null)), 1000);
    return () => clearTimeout(id);
  }, [timeRun]);

  const startedAt = s?.active?.date === todayISO() ? (s.active.startedAt ?? null) : null;
  useEffect(() => {
    if (!startedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  if (!s) return null;
  const active = activeWorkout(s);
  const currentId = activeId && s.flow.includes(activeId) ? activeId : activeId === null ? null : (s.flow[0] ?? null);
  const doneSetsTotal = s.flow.reduce((n, id) => n + (active.sets[id] ?? []).filter(isSetDone).length, 0);
  const todayItems = s.flow.map((id) => ({ id, sets: (active.sets[id] ?? []).filter(isSetDone) })).filter((it) => it.sets.length > 0);
  const todayVol = volumeOf(todayItems);
  const elapsedSec = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  const supersets = pruneSupersets(s.supersets, s.flow);

  const mutateSets = (fn: (sets: Record<string, SetResult[]>) => Record<string, SetResult[]>) => {
    gymStore.update((st) => {
      const aw = activeWorkout(st);
      return saveActive(st, { ...aw, startedAt: aw.startedAt ?? Date.now(), sets: fn(aw.sets) });
    });
  };
  const updateSet = (id: string, index: number, patch: Partial<SetResult>) =>
    mutateSets((sets) => ({ ...sets, [id]: (sets[id] ?? []).map((r, i) => (i === index ? { ...r, ...patch } : r)) }));
  const addSet = (id: string) =>
    mutateSets((sets) => {
      const rows = sets[id] ?? [];
      const last = rows[rows.length - 1] ?? { reps: planOf(s, id).reps, weight: planOf(s, id).weight, type: "normal" as SetType };
      return { ...sets, [id]: [...rows, { reps: last.reps, weight: last.weight, type: "normal", done: false }] };
    });
  const toggleDone = (id: string, exIndex: number, setIndex: number, ev: React.MouseEvent) => {
    const rows = active.sets[id] ?? [];
    const row = rows[setIndex];
    if (!row) return;
    const nextDone = !isSetDone(row);
    gymStore.update((st) => {
      const aw = activeWorkout(st);
      const cur = aw.sets[id] ?? [];
      const nextRows = cur.map((r, i) => (i === setIndex ? { ...r, done: nextDone } : r));
      return saveActive(st, { ...aw, startedAt: aw.startedAt ?? Date.now(), sets: { ...aw.sets, [id]: nextRows } });
    });
    if (!nextDone) return;
    const p = planOf(s, id);
    if (p.rest > 0) setRest(p.rest);
    // Keep the active card above the fixed rest bar so it does not cover the set buttons.
    window.setTimeout(() => {
      const el = document.getElementById(`gym-card-${id}`);
      const main = el?.closest("main");
      if (!el || !main) return;
      const top = main.scrollTop + el.getBoundingClientRect().top - main.getBoundingClientRect().top - 88;
      main.scrollTo({ top, behavior: "smooth" });
    }, 40);
    if (timeRun?.id === id && timeRun.index === setIndex) {
      updateSet(id, setIndex, { reps: timeRun.sec });
      setTimeRun(null);
    }
    const after = rows.map((r, i) => (i === setIndex ? { ...r, done: true } : r));
    const allDone = after.length > 0 && after.every(isSetDone);
    const setsNow = { ...active.sets, [id]: after };
    const nextId = [...s.flow.slice(exIndex + 1), ...s.flow.slice(0, exIndex)].find((x) => x !== id && (setsNow[x] ?? []).some((r) => !isSetDone(r)));
    if (allDone) setActiveId(nextId ?? null);
    const allWorkoutDone = s.flow.every((x) => (setsNow[x] ?? []).length > 0 && (setsNow[x] ?? []).every(isSetDone));
    if (allWorkoutDone) burst(ev.clientX, ev.clientY, { count: 24, word: "Workout complete!" });
  };

  const changeFlow = (flow: string[], focus: string | null = flow[0] ?? null) => {
    if (flow.length === 0) return;
    gymStore.update((st) => updateFlow(st, flow));
    setActiveId(focus);
  };
  const moveMove = (index: number, delta: number) => {
    const j = index + delta;
    if (j < 0 || j >= s.flow.length) return;
    const flow = [...s.flow];
    [flow[index], flow[j]] = [flow[j], flow[index]];
    gymStore.update((st) => updateFlow(st, flow));
    setMenuOpen(null);
  };
  const removeMove = (id: string) => {
    if (s.flow.length <= 1) return;
    changeFlow(s.flow.filter((x) => x !== id));
    setMenuOpen(null);
  };
  const toggleSuperset = (id: string) => {
    gymStore.update((st) => {
      const pairs = pruneSupersets(st.supersets, st.flow);
      const idx = st.flow.indexOf(id);
      const prev = idx > 0 ? st.flow[idx - 1] : null;
      const next = idx >= 0 ? st.flow[idx + 1] : null;
      const linked = Boolean((prev && pairs[prev] === id) || (next && pairs[id] === next));
      if (linked) {
        for (const [a, b] of Object.entries(pairs)) {
          if (a === id || b === id) delete pairs[a];
        }
      } else if (next) {
        for (const [a, b] of Object.entries(pairs)) {
          if (a === id || b === id || a === next || b === next) delete pairs[a];
        }
        pairs[id] = next;
      }
      return { ...st, supersets: Object.keys(pairs).length ? pairs : undefined };
    });
    setMenuOpen(null);
  };
  const toggleTime = (id: string, index: number) => {
    if (timeRun?.id === id && timeRun.index === index) {
      updateSet(id, index, { reps: timeRun.sec });
      setTimeRun(null);
      return;
    }
    if (timeRun) updateSet(timeRun.id, timeRun.index, { reps: timeRun.sec });
    setTimeRun({ id, index, sec: 0 });
  };

  const progressEdits = s.flow.flatMap((id) => {
    const m = moveById(id);
    const p = planOf(s, id);
    const next = nextPlan(m, p, lastResult(s, id));
    return next ? [{ id, m, from: p, to: next, name: m.name }] : [];
  });
  const askProgress = () => {
    if (progressEdits.length === 0) {
      setProgressNote("No progression yet. Finish every set at the plan target first.");
      window.setTimeout(() => setProgressNote(null), 3000);
      return;
    }
    setProgressNote(null);
    setProgressConfirm(true);
  };
  const applyProgress = () => {
    gymStore.update((st) => applyProgression(st));
    setProgressConfirm(false);
  };
  const finish = () => {
    if (!todayItems.length || startedAt === null) return;
    const min = Math.max(1, Math.round(elapsedSec / 60));
    const sm: SessionSummary = { date: todayISO(), min, ...todayVol, items: todayItems };
    let saved = false;
    gymStore.update((st) => {
      const aw = activeWorkout(st);
      // A second click in the same render must not save the same session twice.
      if (aw.startedAt !== startedAt) return st;
      saved = true;
      const log = st.log ?? [];
      return {
        ...st,
        active: { ...aw, startedAt: null },
        sessions: [...(st.sessions ?? []), { date: sm.date, flow: [...st.flow] }],
        log: [...log.filter((l) => l.date !== sm.date), { date: sm.date, min: (log.find((l) => l.date === sm.date)?.min ?? 0) + min }],
      };
    });
    if (!saved) return;
    setSummary(sm);
    setSummaryOpen(true);
  };
  const undoSession = (sm: SessionSummary) => {
    gymStore.update((st) => {
      const results = { ...st.results };
      for (const it of sm.items) {
        const list = results[it.id] ?? [];
        const j = list.map((r) => r.date).lastIndexOf(sm.date);
        if (j >= 0) results[it.id] = list.filter((_, k) => k !== j);
      }
      const sessions = st.sessions ?? [];
      const log = st.log ?? [];
      const min = Math.max(0, (log.find((l) => l.date === sm.date)?.min ?? 0) - sm.min);
      return {
        ...st,
        results,
        sessions: sessions.slice(0, -1),
        log: [...log.filter((l) => l.date !== sm.date), ...(min > 0 ? [{ date: sm.date, min }] : [])],
        active: undefined,
      };
    });
    setSummaryOpen(false);
    setSummary(null);
  };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const close = () => {
    setDialog(null);
    setReplaceId(null);
  };

  return (
    <div className="@container relative">
      <GymHeader gym={s} elapsedSec={elapsedSec} onOpenNotes={onOpenNotes} />
      <StickySummary time={mmss(elapsedSec)} sets={doneSetsTotal} kg={Math.round(todayVol.kg)} canFinish={todayItems.length > 0 && startedAt !== null} onJump={jump} onFinish={finish} />

      <div className="flex flex-col gap-10 pt-5 pb-44">
        <section id="gym-workout" className="scroll-mt-24">
          <h2 className="dl-display mb-3 text-[30px]">Workout</h2>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="flex min-w-0 flex-col gap-4">
              {s.flow.map((id, i) => {
                const rows = active.sets[id] ?? [];
                const superset = supersets[id] ?? Object.keys(supersets).find((a) => supersets[a] === id) ?? null;
                return (
                  <ExerciseCard
                    key={id}
                    gym={s}
                    id={id}
                    index={i}
                    expanded={currentId === id}
                    rows={rows}
                    superset={superset}
                    menuOpen={menuOpen === id}
                    typeMenu={typeMenu?.id === id ? typeMenu.index : null}
                    timeRun={timeRun?.id === id ? { index: timeRun.index, sec: timeRun.sec } : null}
                    onExpand={() => setActiveId(currentId === id ? null : id)}
                    onMenu={(v) => setMenuOpen(v ? id : null)}
                    onSet={(index, patch) => updateSet(id, index, patch)}
                    onDone={(index, ev) => toggleDone(id, i, index, ev)}
                    onAddSet={() => addSet(id)}
                    onTypeMenu={(index) => setTypeMenu(index === null ? null : { id, index })}
                    onType={(index, type) => {
                      updateSet(id, index, { type });
                      setTypeMenu(null);
                    }}
                    onTimeToggle={(index) => toggleTime(id, index)}
                    onSuperset={() => toggleSuperset(id)}
                    onReplace={() => {
                      setReplaceId(id);
                      setDialog("replace");
                      setMenuOpen(null);
                    }}
                    onMove={(delta) => moveMove(i, delta)}
                    onRemove={() => removeMove(id)}
                  />
                );
              })}
            </div>
            <aside className="sticky top-20 hidden max-h-[calc(100dvh-110px)] overflow-y-auto rounded-[24px] p-3 ring-1 ring-[var(--dl-line)] lg:block" style={{ background: "var(--dl-surface)" }}>
              <p className="dl-eyebrow px-1 pb-2">Queue</p>
              <ol className="flex flex-col gap-1">
                {s.flow.map((id, i) => {
                  const m = moveById(id);
                  const rows = active.sets[id] ?? [];
                  const d = rows.filter(isSetDone).length;
                  const on = currentId === id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveId(id);
                          window.setTimeout(() => jump(`gym-card-${id}`), 60);
                        }}
                        aria-current={on}
                        className="flex min-h-12 w-full items-center gap-2 rounded-[14px] px-2 py-1.5 text-left text-[13px]"
                        style={{ background: on ? "var(--dl-primary-soft)" : undefined, color: on ? "var(--dl-primary-2)" : undefined }}
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--dl-surface-2)] text-[11px] font-bold">{i + 1}</span>
                        <span className="line-clamp-2 min-w-0 flex-1 font-semibold break-words">{m.name}</span>
                        <span className="shrink-0 text-[11.5px] tabular-nums text-[var(--dl-ink-2)]">{d}/{rows.length}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </aside>
          </div>
        </section>

        <ProgressSection gym={s} active={active} />
        <HistorySection gym={s} />

        <RoutinesSection
          gym={s}
          onFlow={changeFlow}
          onEditFlow={() => setDialog("flow")}
          progressEdits={progressEdits}
          progressNote={progressNote}
          progressConfirm={progressConfirm}
          askProgress={askProgress}
          applyProgress={applyProgress}
          cancelProgress={() => setProgressConfirm(false)}
        />

        <section id="gym-cooldown" className="scroll-mt-24">
          <h2 className="dl-display mb-3 text-[30px]">Cooldown</h2>
          <button
            type="button"
            onClick={() => setDialog("breathe")}
            aria-label="Open breathing"
            className="relative block w-full max-w-[420px] overflow-hidden rounded-[26px] p-6 text-left text-white"
            style={{ background: BREATHE_BG }}
          >
            {[190, 130, 80].map((size) => (
              <span key={size} aria-hidden className="absolute top-1/2 right-[-10px] rounded-full bg-white/15" style={{ width: size, height: size, marginTop: -size / 2 }} />
            ))}
            <span className="relative block">
              <span className="block text-[13px] font-semibold text-white/85">Breathe</span>
              <span className="dl-display mt-1 block text-[34px] leading-none">One quiet minute</span>
              <span className="mt-2 block text-[13.5px]">Calm, focus or sleep</span>
            </span>
          </button>
        </section>
      </div>

      {rest !== null && (
        <div role="status" className="fixed bottom-20 left-1/2 z-40 flex w-[min(480px,calc(100%-16px))] -translate-x-1/2 items-center gap-2 rounded-full px-3 py-2 shadow-xl md:bottom-5" style={{ background: "var(--dl-solid)", color: "#fff" }}>
          <Timer className="ml-1 h-5 w-5 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold tabular-nums">Rest {mmss(rest)}</span>
          <button type="button" onClick={() => setRest((r) => (r === null || r <= 15 ? null : r - 15))} className="h-11 rounded-full px-3 text-[13px] font-semibold hover:bg-white/15">−15s</button>
          <button type="button" onClick={() => setRest((r) => (r === null ? null : r + 15))} className="h-11 rounded-full px-3 text-[13px] font-semibold hover:bg-white/15">+15s</button>
          <button type="button" onClick={() => setRest(null)} className="h-11 rounded-full px-3 text-[13px] font-semibold hover:bg-white/15">Skip</button>
        </div>
      )}

      <Sheet open={dialog === "flow"} label="Your workout" onClose={close}>
        <WorkoutDialog />
      </Sheet>
      <Sheet open={dialog === "replace" && !!replaceId} label="Replace exercise" onClose={close}>
        {replaceId && (
          <ReplaceDialog
            current={replaceId}
            onPick={(next) => {
              const flow = s.flow.map((x) => (x === replaceId ? next : x));
              changeFlow(flow, next);
              close();
            }}
          />
        )}
      </Sheet>
      <Sheet open={dialog === "breathe"} label="Breathe" onClose={close}>
        <BreatheDialog />
      </Sheet>
      <Sheet open={summaryOpen} label="Session saved" onClose={() => setSummaryOpen(false)}>
        {summary && <SessionDialog summary={summary} onUndo={() => undoSession(summary)} />}
      </Sheet>
    </div>
  );
}

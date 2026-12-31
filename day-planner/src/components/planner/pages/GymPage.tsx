"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CalendarPlus, Check, ChevronDown, Dumbbell, History, Minus, Pause, Play, Plus, RotateCcw, SkipForward, Trash2, TrendingUp, X } from "lucide-react";
import { burst } from "../motion";
import { fmt, getDay, update as updateDay, uid, type Tone } from "../store";
import {
  GYM_GROUPS,
  GYM_MOVES,
  GYM_PRESETS,
  applyProgression,
  buildSegments,
  clampPlan,
  dayOffset,
  deleteResult,
  fmtDate,
  gymStore,
  gymSummary,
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
  resultsOn,
  setLabel,
  stepPlan,
  todayISO,
  volumeBetween,
  volumeOf,
  workoutMinutes,
  type ExercisePlan,
  type GymState,
  type SetResult,
} from "../data/gym";
import { EQUIPMENT_LABEL, LEVEL_LABEL, MUSCLE_LABEL, exerciseForMove, type EquipmentId, type ExerciseLevel } from "../data/exerciseDb";
import type { Muscle } from "../data/health";
import { GYM_BANNER_HTML } from "./gymBanner";

const BREATHE_BG = "linear-gradient(160deg, #2f86dc, #1b57ad)";
const PINK_BG = "linear-gradient(150deg, #ff9ccf 0%, #e0559b 100%)";
const VIOLET_BG = "linear-gradient(150deg, #9a7dff 0%, #6a4ae8 100%)";

/* ── Header: the calm landscape banner, the title, the date and the page pill ── */

function GymHeader() {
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
  return (
    <header className="relative z-20 mb-5">
      <div className="absolute inset-0" dangerouslySetInnerHTML={{ __html: GYM_BANNER_HTML }} />
      <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
            Training
          </h1>
          <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>
        <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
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
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 w-full items-center justify-between gap-4 rounded-[14px] px-3.5 text-left text-[14.5px] font-semibold hover:bg-[var(--dl-surface-2)]"
                  >
                    Gym
                    <Check className="h-4 w-4" strokeWidth={2.6} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}

/* ── "Put it on my day": find the next free slot today and add a block ───── */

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

/* ── Hero: one exercise at a time, a ring timer, the workout's progress ───── */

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

type SessionSummary = { date: string; min: number; sets: number; kg: number; items: { id: string; sets: SetResult[] }[] };

function Hero({ gym, onSaved }: { gym: GymState; onSaved: (s: SessionSummary) => void }) {
  const { flow } = gym;
  // The flow as work sets and rest steps; the timer walks through them in order.
  const segs = buildSegments(gym);
  const starts: number[] = [];
  let total = 0;
  for (const sg of segs) {
    starts.push(total);
    total += sg.sec;
  }
  const exSec = flow.map((_, i) => segs.reduce((n, sg) => (sg.index === i ? n + sg.sec : n), 0));
  const exStart: number[] = [];
  let acc = 0;
  for (const sec of exSec) {
    exStart.push(acc);
    acc += sec;
  }
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(false);
  const elapsedRef = useRef(0);
  const anchor = useRef({ at: 0, base: 0 });
  const jump = (v: number) => {
    elapsedRef.current = v;
    setElapsed(v);
    anchor.current = { at: Date.now(), base: v };
  };
  // What was actually done in each work segment, by segment index; empty = the plan values.
  const [actuals, setActuals] = useState<Record<number, SetResult>>({});
  const done = elapsed >= total;
  let curK = segs.length - 1;
  for (let k = 0; k < segs.length; k++) {
    if (elapsed < starts[k] + segs[k].sec) {
      curK = k;
      break;
    }
  }
  const cur = segs[curK];
  const current = cur.index;
  const remaining = done ? 0 : cur.sec - (elapsed - starts[curK]);
  const move = moveById(flow[current]);
  const plan = planOf(gym, move.id);
  const timed = isTimed(move);
  const last = lastResult(gym, move.id);
  const running = playing && !done;
  const prevK = useRef(curK);
  const wasDone = useRef(false);
  const totalMin = workoutMinutes(gym);
  const [repsMin, repsMax] = planRange(move, "reps");
  const [weightMin, weightMax] = planRange(move, "weight");
  const actual = actuals[curK] ?? { reps: plan.reps, weight: plan.weight };
  const changeActual = (field: "reps" | "weight", delta: number) =>
    setActuals((a) => {
      const base = a[curK] ?? { reps: plan.reps, weight: plan.weight };
      return { ...a, [curK]: { ...base, [field]: clampPlan(move, field, base[field] + delta) } };
    });

  // The clock runs on wall time, so the timer stays true when the tab sleeps or is hidden.
  useEffect(() => {
    if (!playing) return;
    anchor.current = { at: Date.now(), base: elapsedRef.current };
    const id = setInterval(() => {
      const t = Math.min(total, anchor.current.base + Math.floor((Date.now() - anchor.current.at) / 1000));
      elapsedRef.current = t;
      setElapsed(t);
    }, 250);
    return () => clearInterval(id);
  }, [playing, total]);

  // A short buzz when the phase changes (set ↔ rest) and a longer one at the end.
  useEffect(() => {
    if (prevK.current !== curK && running) navigator.vibrate?.(cur.rest ? [80, 60, 80] : [140]);
    prevK.current = curK;
  }, [curK, running, cur.rest]);
  useEffect(() => {
    if (done && playing && !wasDone.current) navigator.vibrate?.([200, 100, 200]);
    wasDone.current = done;
  }, [done, playing]);

  const save = (x: number, y: number) => {
    setPlaying(false);
    jump(0);
    const today = todayISO();
    // One result per exercise in the flow: the reps and weight done in each work set.
    const doneSets: Record<string, SetResult[]> = {};
    segs.forEach((sg, k) => {
      if (sg.rest) return;
      const id = flow[sg.index];
      const p = planOf(gym, id);
      const r = actuals[k] ?? { reps: p.reps, weight: p.weight };
      doneSets[id] = [...(doneSets[id] ?? []), { reps: r.reps, weight: r.weight }];
    });
    const items = Object.keys(doneSets).map((id) => ({ id, sets: doneSets[id] }));
    const summary: SessionSummary = { date: today, min: totalMin, ...volumeOf(items), items };
    gymStore.update((s) => {
      const results = { ...s.results };
      for (const it of items) results[it.id] = [...(results[it.id] ?? []), { date: today, sets: it.sets }];
      return {
        ...s,
        results,
        sessions: [...(s.sessions ?? []), { date: today, flow: [...flow] }],
        log: [...s.log.filter((l) => l.date !== today), { date: today, min: (s.log.find((l) => l.date === today)?.min ?? 0) + totalMin }],
      };
    });
    setActuals({});
    burst(x, y, { count: 22, word: "Strong work!" });
    onSaved(summary);
  };

  return (
    <section
      className="dl-light relative overflow-hidden rounded-[28px] !text-white"
      style={{ background: "radial-gradient(120% 90% at 72% 12%, #ffb7d5 0%, #a98bff 38%, #5a48d8 74%, #37309c 100%)" }}
    >
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="relative z-10 flex flex-col p-6 sm:p-9">
          <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold text-white/90">
            Exercise {current + 1} of {flow.length}
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[12px]">{done ? "Done" : cur.rest ? "Rest" : `Set ${cur.set} of ${plan.sets}`}</span>
          </p>
          <AnimatePresence mode="wait">
            <motion.div key={move.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.18 }}>
              <h2 className="dl-display mt-1 text-[52px] leading-[0.98] sm:text-[72px]">{move.name}</h2>
              <p className="mt-3 max-w-[340px] text-[16px] text-white/90">{move.cue}</p>
              <p className="mt-2 text-[13.5px] font-semibold text-white/85">{planLabel(move, plan)}</p>
              {last && (
                <p className="mt-0.5 text-[13px] text-white/75">
                  Last time: {lastLabel(move, last)}
                </p>
              )}
            </motion.div>
          </AnimatePresence>
          {!done && !cur.rest && (
            <div className="mt-4 flex flex-wrap items-start gap-2">
              <Stepper
                tone="glass"
                name={move.name}
                label={timed ? "Seconds done" : "Reps done"}
                value={actual.reps}
                unit={timed ? "sec" : undefined}
                onLess={() => changeActual("reps", timed ? -5 : -1)}
                onMore={() => changeActual("reps", timed ? 5 : 1)}
                canLess={actual.reps > repsMin}
                canMore={actual.reps < repsMax}
              />
              {!timed && (
                <Stepper
                  tone="glass"
                  name={move.name}
                  label="Weight"
                  unit="kg"
                  value={actual.weight}
                  onLess={() => changeActual("weight", -2.5)}
                  onMore={() => changeActual("weight", 2.5)}
                  canLess={actual.weight > weightMin}
                  canMore={actual.weight < weightMax}
                />
              )}
            </div>
          )}
          <div className="mt-7 flex items-center gap-4">
            <button
              type="button"
              onClick={(e) => {
                if (done) {
                  save(e.clientX, e.clientY);
                  return;
                }
                if (playing) {
                  jump(elapsedRef.current);
                  setPlaying(false);
                } else {
                  setPlaying(true);
                }
              }}
              aria-label={done ? "Save this workout" : running ? "Pause" : "Start the workout"}
              className="relative flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-full bg-white/15"
            >
              <svg viewBox="0 0 92 92" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="46" cy="46" r="43" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="5" />
                <circle
                  cx="46"
                  cy="46"
                  r="43"
                  fill="none"
                  stroke="#fff"
                  strokeOpacity={cur.rest && !done ? ".6" : "1"}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray="270"
                  strokeDashoffset={(remaining / cur.sec) * 270}
                  style={{ transition: running ? "stroke-dashoffset 1s linear" : undefined }}
                />
              </svg>
              <span
                className="flex h-[66px] w-[66px] items-center justify-center rounded-full text-[#4a3cc4]"
                style={{ background: cur.rest && !done ? "rgba(255,255,255,.82)" : "#fff" }}
              >
                {done ? <Check className="h-6 w-6" strokeWidth={2.6} /> : running ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="ml-1 h-6 w-6" fill="currentColor" />}
              </span>
            </button>
            <div>
              <p className="dl-display text-[46px] leading-none tabular-nums">{mmss(remaining)}</p>
              <p className="mt-1 text-[14px] font-semibold text-white/90">
                {done ? "Workout complete" : cur.rest ? `Rest, then set ${cur.set} of ${plan.sets}` : `Set ${cur.set} of ${plan.sets}, ${setLabel(move, plan)}`}
              </p>
              <p className="mt-0.5 text-[13px] text-white/75">{mmss(total - elapsed)} left in the workout</p>
            </div>
            <button
              type="button"
              onClick={() => jump(done ? total : curK + 1 < segs.length ? starts[curK + 1] : total)}
              disabled={done}
              aria-label={cur.rest ? "Skip rest" : "Next set"}
              className="ml-1 flex h-11 w-11 items-center justify-center rounded-full bg-white/20 hover:bg-white/30 disabled:opacity-40"
            >
              <SkipForward className="h-[18px] w-[18px]" />
            </button>
          </div>
          <div className="mt-7">
            <PutOnDay title={`Gym, ${totalMin} min`} len={totalMin} tone="violet" steps={flow.map((id) => moveById(id).name)} />
          </div>
        </div>
        <div className="relative h-[300px] sm:h-[400px] lg:h-auto lg:min-h-[430px]">
          <motion.span
            className="absolute top-1/2 left-1/2 h-[340px] w-[340px] rounded-full bg-white/20"
            style={{ x: "-50%", y: "-50%" }}
            animate={{ scale: running ? [1, 1.16, 1] : [1, 1.05, 1] }}
            transition={{ duration: cur.rest ? 6 : 8, repeat: Infinity, ease: "easeInOut" }}
          />
          <span className="absolute bottom-[7%] left-1/2 h-5 w-[62%] -translate-x-1/2 rounded-[50%] bg-[#1d1660]/35 blur-md" />
          <AnimatePresence>
            <motion.img
              key={move.id}
              src={`/gym/${move.id}.svg`}
              alt={`${move.name} illustration`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55 }}
              className="absolute inset-0 m-auto h-[86%] w-[88%] object-contain object-bottom"
              draggable={false}
            />
          </AnimatePresence>
        </div>
      </div>
      <div className="relative z-10 flex gap-1.5 px-6 pb-6 sm:px-9">
        {flow.map((id, i) => {
          const m = moveById(id);
          const past = i < current || done;
          const width = past ? 100 : elapsed <= exStart[i] ? 0 : elapsed >= exStart[i] + exSec[i] ? 100 : ((elapsed - exStart[i]) / exSec[i]) * 100;
          return (
            <button key={`${id}-${i}`} type="button"               onClick={() => jump(exStart[i])} aria-label={`Go to ${m.name}`} title={m.name} className="group flex h-11 flex-1 items-center">
              <span className="h-2 w-full overflow-hidden rounded-full bg-white/30 transition-[height] group-hover:h-3">
                <span className="block h-full rounded-full bg-white" style={{ width: `${width}%`, transition: running ? "width 1s linear" : undefined }} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/* ── Summary cards (same lift and tap target as the other pages) ─────────── */

function Summary({
  title,
  open,
  onOpen,
  i = 0,
  className = "",
  style,
  children,
}: {
  title: string;
  open: string;
  onOpen: () => void;
  i?: number;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -40px" }}
      transition={{ type: "spring", stiffness: 130, damping: 20, delay: 0.07 * i }}
      className={`dl-sum group relative min-w-0 ${className}`}
    >
      <div className="dl-sum-in dl-card relative flex h-full flex-col overflow-hidden rounded-[28px] p-6" style={style}>
        <button type="button" onClick={onOpen} aria-label={open} className="absolute inset-0 z-[1] rounded-[28px]" />
        <div className="flex items-center justify-between text-[14.5px] font-semibold">
          <h3 style={{ fontFamily: "inherit", fontWeight: 600 }}>{title}</h3>
          <ArrowUpRight className="h-[18px] w-[18px] opacity-55 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
        </div>
        {children}
      </div>
    </motion.section>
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

/** "12 sets · 1,280 kg lifted" (kg only when a weight was used). */
const volumeText = (v: { sets: number; kg: number }) => `${v.sets} ${v.sets === 1 ? "set" : "sets"}${v.kg > 0 ? ` · ${v.kg} kg lifted` : ""}`;

function WeekBars({ minutesOn }: { minutesOn: (date: string) => number }) {
  return (
    <div className="mt-auto flex h-[150px] items-end gap-2 pt-4">
      {Array.from({ length: 7 }, (_, i) => dayOffset(i - 6)).map((date, i) => {
        const min = minutesOn(date);
        const today = i === 6;
        return (
          <div key={date} className="flex h-full flex-1 flex-col items-center justify-end gap-2 text-[13px]">
            <motion.span
              initial={{ height: 0 }}
              whileInView={{ height: min ? 22 + 92 * Math.min(1, min / 40) : 10 }}
              viewport={{ once: true }}
              transition={{ type: "spring", stiffness: 120, damping: 17, delay: 0.15 + 0.05 * i }}
              className="w-full max-w-[44px] rounded-[12px]"
              style={{ background: min ? PINK_BG : "var(--dl-track)" }}
            />
            <span style={{ fontWeight: today ? 700 : 500, color: today ? "var(--dl-tone-pink)" : "var(--dl-ink-2)" }}>{today ? "Today" : fmtDate(date, { weekday: "short" })}</span>
          </div>
        );
      })}
    </div>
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
      if (s.flow.includes(id)) return s.flow.length > 1 ? { ...s, flow: s.flow.filter((x) => x !== id) } : s;
      return { ...s, flow: [...s.flow, id] };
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
              onClick={() => gymStore.update((s) => ({ ...s, flow: p.flow }))}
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

/* ── Breathe: a circle that grows and shrinks with the count ──────────────── */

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

/* ── Your workouts: four weeks of minutes on a calendar ───────────────────── */

function HistoryDialog() {
  const g = gymStore.use();
  const [selected, setSelected] = useState(todayISO());
  if (!g) return null;
  const today = todayISO();
  const dow = (new Date().getDay() + 6) % 7;
  const days = Array.from({ length: 28 }, (_, i) => dayOffset(i - 21 - dow));
  const minOn = (date: string) => minutesOn(g.log, date);
  const logged = days.filter((d) => minOn(d));
  const total = logged.reduce((n, d) => n + minOn(d), 0);
  const monthVolume = volumeBetween(g, days[0], days[days.length - 1]);
  const dayVolume = volumeBetween(g, selected, selected);
  const dayResults = resultsOn(g, selected);
  const bump = (delta: number) =>
    gymStore.update((s) => {
      const next = Math.max(0, Math.min(180, minutesOn(s.log, selected) + delta));
      return { ...s, log: [...s.log.filter((l) => l.date !== selected), ...(next > 0 ? [{ date: selected, min: next }] : [])] };
    });
  return (
    <>
      <SheetHead title="Your workouts" sub={`${logged.length} workouts and ${total} minutes in four weeks · ${volumeText(monthVolume)}`} />
      <div className="grid grid-cols-7 gap-1.5 @lg:gap-2">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d} className="pb-1 text-center text-[13px] font-medium text-[var(--dl-ink-2)]">
            {d}
          </span>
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
              className="flex aspect-square flex-col items-center justify-center rounded-[16px] text-[15px] font-semibold tabular-nums disabled:opacity-35"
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
      <div className="mt-7 flex items-center justify-between gap-3 rounded-[22px] bg-[var(--dl-surface-2)] py-3 pr-3 pl-5">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold">{selected === today ? "Today" : fmtDate(selected)}</p>
          <p className="mt-0.5 text-[13px] text-[var(--dl-ink-2)]">{dayVolume.sets ? volumeText(dayVolume) : "No sets logged"}</p>
          {dayResults.length > 0 && (
            <ul className="mt-2 space-y-0.5">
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
                      onClick={() => gymStore.update((s) => deleteResult(s, id, index))}
                      aria-label={`Delete result for ${m.name} on ${fmtDate(result.date)}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dl-ink-2)] hover:bg-[var(--dl-raised)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <span className="flex shrink-0 items-center gap-1 [&>button]:bg-[var(--dl-raised)]">
          <StepButton label="5 minutes less" onClick={() => bump(-5)}>
            <Minus className="h-4 w-4" />
          </StepButton>
          <b className="w-[68px] text-center text-[15px] tabular-nums">{minOn(selected)} min</b>
          <StepButton label="5 minutes more" onClick={() => bump(5)}>
            <Plus className="h-4 w-4" />
          </StepButton>
        </span>
      </div>
    </>
  );
}

/* ── Session summary: what was just saved ──────────────────────────────────── */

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

/* ── The Gym page ─────────────────────────────────────────────────────────── */

type Dialog = "flow" | "breathe" | "history" | null;

export default function GymPage() {
  const s = gymStore.use();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [progressConfirm, setProgressConfirm] = useState(false);
  const [progressNote, setProgressNote] = useState<string | null>(null);
  if (!s) return null;
  const sum = gymSummary(s);
  const close = () => setDialog(null);
  const lastS = lastSession(s);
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
  const undoSession = (sm: SessionSummary) => {
    gymStore.update((st) => {
      const results = { ...st.results };
      for (const it of sm.items) {
        const list = results[it.id] ?? [];
        const j = list.map((r) => r.date).lastIndexOf(sm.date);
        if (j >= 0) results[it.id] = list.filter((_, k) => k !== j);
      }
      const sessions = st.sessions ?? [];
      const min = Math.max(0, (st.log.find((l) => l.date === sm.date)?.min ?? 0) - sm.min);
      return {
        ...st,
        results,
        sessions: sessions.slice(0, -1),
        log: [...st.log.filter((l) => l.date !== sm.date), ...(min > 0 ? [{ date: sm.date, min }] : [])],
      };
    });
    setSummaryOpen(false);
    setSummary(null);
  };
  return (
    <div className="@container space-y-5 pb-6 max-md:pb-28">
      <GymHeader />
      <Hero
        key={`${s.flow.join(",")}|${s.flow.map((id) => JSON.stringify(planOf(s, id))).join("|")}`}
        gym={s}
        onSaved={(sm) => {
          setSummary(sm);
          setSummaryOpen(true);
        }}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 @3xl:grid-cols-2">
        <Summary title="Your workout" open="Change your workout" onOpen={() => setDialog("flow")} className="@3xl:col-span-2">
          <p className="dl-display mt-3 text-[34px] leading-none">
            {s.flow.length} {s.flow.length === 1 ? "exercise" : "exercises"} in about {workoutMinutes(s)} minutes
          </p>
          <ol className="mt-6 grid grid-cols-4 gap-x-2 gap-y-5 @3xl:auto-cols-fr @3xl:grid-flow-col @3xl:grid-cols-none">
            {s.flow.map((id, i) => {
              const m = moveById(id);
              const p = planOf(s, id);
              const last = lastResult(s, id);
              return (
                <motion.li
                  key={id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.1 + 0.05 * i }}
                  className="min-w-0 text-center"
                >
                  <span className="dl-pose block">
                    <MoveThumb id={id} className="mx-auto h-[84px] w-full" />
                  </span>
                  <span className="mt-2.5 block truncate text-[13px] font-medium text-[var(--dl-ink-2)]">{m.name}</span>
                  <span className="block truncate text-[12px] text-[var(--dl-ink-2)] opacity-75">
                    {planLabel(m, p)}
                    {p.sets > 1 ? ` · ${p.rest} sec rest` : ""}
                  </span>
                  {last && (
                    <span className="block truncate text-[12px] font-semibold text-[var(--dl-tone-violet)]">
                      Last: {lastLabel(m, last)}
                    </span>
                  )}
                </motion.li>
              );
            })}
          </ol>
          <div className="relative z-[2] mt-6 flex flex-wrap items-center gap-2">
            {lastS && (
              <button
                type="button"
                onClick={() => gymStore.update((st) => ({ ...st, flow: [...lastS.flow] }))}
                className="flex h-11 w-fit items-center gap-2 rounded-full bg-[var(--dl-surface-2)] px-4 text-[13.5px] font-semibold"
              >
                <RotateCcw className="h-4 w-4" /> Repeat last workout
                <span className="font-medium text-[var(--dl-ink-2)]">· {fmtDate(lastS.date)}</span>
              </button>
            )}
            <button
              type="button"
              onClick={askProgress}
              className="flex h-11 w-fit items-center gap-2 rounded-full bg-[var(--dl-surface-2)] px-4 text-[13.5px] font-semibold"
            >
              <TrendingUp className="h-4 w-4" /> Progress plan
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
                <button type="button" onClick={applyProgress} className="h-9 rounded-full bg-[var(--dl-primary)] px-4 text-[13px] font-semibold text-white">
                  Yes, apply
                </button>
                <button type="button" onClick={() => setProgressConfirm(false)} className="h-9 rounded-full bg-[var(--dl-surface)] px-4 text-[13px] font-semibold">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </Summary>

        <Summary title="Breathe" open="Open breathing" onOpen={() => setDialog("breathe")} i={1} className="min-h-[290px]" style={{ background: BREATHE_BG, color: "#fff" }}>
          {[230, 170, 110].map((size, i) => (
            <motion.span
              key={size}
              aria-hidden
              className="absolute top-1/2 right-[-14px] rounded-full bg-white/15"
              style={{ width: size, height: size, marginTop: -size / 2, marginRight: (230 - size) / 2 }}
              animate={{ scale: [0.72, 1, 0.72] }}
              transition={{ duration: 10, times: [0, 0.4, 1], repeat: Infinity, ease: "easeInOut", delay: 0.12 * i }}
            />
          ))}
          <div className="relative mt-auto">
            <p className="dl-display text-[44px] leading-[0.98]">
              One quiet
              <br />
              minute
            </p>
            <p className="mt-3 text-[14.5px]">Calm, focus or sleep</p>
          </div>
        </Summary>

        <Summary title="Last 7 days" open="Open your workouts" onOpen={() => setDialog("history")} i={2} className="min-h-[290px]">
          <p className="dl-display mt-3 text-[44px] leading-none tabular-nums">{sum.weekMinutes} min</p>
          <p className="mt-1.5 text-[13.5px] text-[var(--dl-ink-2)]">{volumeText({ sets: sum.weekSets, kg: sum.weekKg })}</p>
          <WeekBars minutesOn={sum.minutesOn} />
        </Summary>
      </div>

      <Sheet open={dialog === "flow"} label="Your workout" onClose={close}>
        <WorkoutDialog />
      </Sheet>
      <Sheet open={dialog === "breathe"} label="Breathe" onClose={close}>
        <BreatheDialog />
      </Sheet>
      <Sheet open={dialog === "history"} label="Your workouts" onClose={close}>
        <HistoryDialog />
      </Sheet>
      <Sheet open={summaryOpen} label="Session saved" onClose={() => setSummaryOpen(false)}>
        {summary && <SessionDialog summary={summary} onUndo={() => undoSession(summary)} />}
      </Sheet>
    </div>
  );
}

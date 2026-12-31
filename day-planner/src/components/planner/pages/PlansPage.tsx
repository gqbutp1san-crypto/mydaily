"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import {
  CalendarClock,
  CalendarDays,
  ChartColumnIncreasing,
  Check,
  ClipboardCheck,
  Flag,
  GripVertical,
  Link2,
  Maximize2,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";
import DayScene from "../DayScene";
import { CountUp, Tilt, burst, cheer } from "../motion";
import { Meter, Panel, PanelHead, Select } from "../ui";
import { GOAL_DUE, GOAL_HABITS, daysUntil, goalPct, plansStore, plansSummary, type Goal, type PlansState, type Trip } from "../data/plans";
import { CURRENCY, moneyStore } from "../data/money";
import { reviewStore, weekNo } from "../data/review";
import { TONE, uid, update as updateDay, useDay, type Tone } from "../store";
import { weeklyReview } from "../WeeklyReview";
import { toneInk } from "./parts";

/* ── Plans: goals on a mountain, trips as postcards, the week board, reviews ─ */

const GOAL_YEAR = "2027";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEK_TONES: Tone[] = ["blue", "violet", "coral", "green", "sky", "sun", "pink"];

type Tab = "goals" | "trips" | "week" | "review";
const TABS: { id: Tab; label: string }[] = [
  { id: "goals", label: "Goals" },
  { id: "trips", label: "Trips" },
  { id: "week", label: "This week" },
  { id: "review", label: "Review" },
];

function patchGoal(id: string, fn: (g: Goal) => Goal) {
  plansStore.update((s) => ({ ...s, goals: s.goals.map((g) => (g.id === id ? fn(g) : g)) }));
}

/** Tick a milestone: confetti, the goal, and this month's count in the chart. */
function tickMilestone(goalId: string, milestoneId: string, x: number, y: number) {
  const g = plansStore.get().goals.find((z) => z.id === goalId);
  const m = g?.milestones.find((z) => z.id === milestoneId);
  if (!g || !m) return;
  if (!m.done) burst(x, y, { word: g.milestones.filter((z) => z.done).length + 1 === g.milestones.length ? "Summit!" : cheer() });
  const delta = m.done ? -1 : 1;
  plansStore.update((st) => ({
    ...st,
    goals: st.goals.map((z) => (z.id === goalId ? { ...z, milestones: z.milestones.map((y2) => (y2.id === milestoneId ? { ...y2, done: !y2.done } : y2)) } : z)),
    monthly: st.monthly.map((v, i) => (i === new Date().getMonth() ? Math.max(0, v + delta) : v)),
  }));
}

/* ── Goals: the mountain ─────────────────────────────────────────────────── */

const TRAIL = "M70 420 C 180 410, 230 380, 300 360 S 420 350, 450 300 S 520 250, 560 230 S 640 190, 650 150 S 700 100, 735 78";
const FLAG_POS = [0.2, 0.42, 0.62, 0.8];

function PlanCloud({ y, s, dur, delay }: { y: number; s: number; dur: number; delay: number }) {
  return (
    <g className="dl-pc-drift" style={{ animationDuration: `${dur}s`, animationDelay: `${delay}s` }}>
      <g transform={`translate(0 ${y}) scale(${s})`} fill="#fff" opacity="0.9">
        <ellipse cx="0" cy="22" rx="70" ry="20" />
        <circle cx="-28" cy="10" r="26" />
        <circle cx="10" cy="0" r="34" />
        <circle cx="42" cy="14" r="22" />
      </g>
    </g>
  );
}

function Climber() {
  return (
    <g className="dl-pc-climber">
      <path d="M-2 -14 L-6 -2 M2 -14 L6 -2" stroke="#0e1530" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="-9" y="-30" width="9" height="13" rx="3" fill="#ffc53d" />
      <path d="M0 -30 L0 -14" stroke="#e5486a" strokeWidth="8" strokeLinecap="round" />
      <path d="M2 -26 L11 -18 L12 -4" stroke="#3b4466" strokeWidth="2" strokeLinecap="round" fill="none" />
      <circle cx="1" cy="-37" r="6" fill="#f3c7a6" />
      <path d="M-5 -39 C -4 -47, 7 -47, 7 -39 Z" fill="#3451e8" />
    </g>
  );
}

function GoalsMountain({ s, selected, onSelect }: { s: PlansState; selected: string; onSelect: (id: string) => void }) {
  const trailRef = useRef<SVGPathElement>(null);
  const [pos, setPos] = useState<{ flags: [number, number][]; climber: [number, number] } | null>(null);
  const all = s.goals.flatMap((g) => g.milestones);
  const pct = all.filter((x) => x.done).length / Math.max(1, all.length);
  const goal = s.goals.find((g) => g.id === selected) ?? s.goals[0];

  useLayoutEffect(() => {
    const p = trailRef.current;
    if (!p) return;
    const measure = () => {
      const len = p.getTotalLength();
      const at = (t: number): [number, number] => {
        const q = p.getPointAtLength(Math.max(0, Math.min(1, t)) * len);
        return [q.x, q.y];
      };
      setPos({ flags: s.goals.map((_, i) => at(FLAG_POS[i % FLAG_POS.length])), climber: at(0.02 + 0.96 * pct) });
    };
    measure();
  }, [pct, s.goals]);

  const addGoal = () => {
    const id = uid();
    plansStore.update((st) => ({
      ...st,
      goals: [...st.goals, { id, name: "New goal", short: "New goal", tone: "blue", why: "", milestones: [{ id: uid(), title: "First small step", done: false }], habits: [] }],
    }));
    onSelect(id);
    openGoalSheet(id);
  };

  return (
    <Panel pad={false} className="overflow-hidden">
      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className="relative lg:h-full">
          <svg viewBox="70 0 770 460" preserveAspectRatio="xMidYMax slice" className="block h-auto w-full sm:h-[380px] lg:h-full lg:min-h-[420px]" aria-label="Goals mountain">
            <defs>
              <linearGradient id="plSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7db4e3" />
                <stop offset="60%" stopColor="#b8d8f0" />
                <stop offset="100%" stopColor="#eaf4fb" />
              </linearGradient>
              <linearGradient id="plRock" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#8fa6c9" />
                <stop offset="100%" stopColor="#5d6f99" />
              </linearGradient>
              <radialGradient id="plGlow">
                <stop offset="0%" stopColor="#fff4c2" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#fff4c2" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="1000" height="460" fill="url(#plSky)" />
            <circle cx="880" cy="90" r="150" fill="url(#plGlow)" />
            <circle cx="880" cy="90" r="40" fill="#ffe08a" />
            <PlanCloud y={70} s={0.8} dur={90} delay={-20} />
            <PlanCloud y={150} s={0.6} dur={120} delay={-70} />
            <path d="M0 330 L120 250 L210 300 L330 210 L430 290 L520 240 L600 300 L1000 280 L1000 460 L0 460 Z" fill="#a9c6d6" />
            <path d="M40 460 L330 300 L480 210 L600 140 L735 62 L820 140 L900 220 L1000 280 L1000 460 Z" fill="url(#plRock)" />
            <path d="M735 62 L690 110 L712 104 L726 122 L746 100 L770 116 L780 98 Z" fill="#ffffff" />
            <path d="M600 140 L735 62 L700 140 L640 200 Z" fill="#ffffff" opacity="0.12" />
            <path d="M0 400 C 160 360, 280 380, 420 400 S 760 380, 1000 410 L1000 460 L0 460 Z" fill="#7fb07d" />
            <path d="M0 430 C 200 410, 420 440, 640 430 S 900 420, 1000 440 L1000 460 L0 460 Z" fill="#6aa36d" />
            {(
              [
                [40, 420, 40],
                [880, 418, 44],
                [930, 424, 34],
                [960, 416, 50],
              ] as const
            ).map(([x, y, h], i) => (
              <g key={i} className="dl-sway" style={{ animationDelay: `${0.4 * i}s` }}>
                <rect x={x - 2} y={y - 6} width="4" height="10" fill="#3b4466" />
                <path d={`M${x} ${y - h} L${x + 0.4 * h} ${y} L${x - 0.4 * h} ${y} Z`} fill={i % 2 ? "#4e8a5a" : "#5d9a64"} />
              </g>
            ))}
            <g>
              <rect x="92" y="392" width="40" height="30" rx="1.5" fill="#fff" />
              <path d="M88 392 L112 374 L136 392 Z" fill="#e5486a" />
              <rect x="106" y="404" width="10" height="18" fill="#5869c9" />
            </g>
            <path d={TRAIL} fill="none" stroke="#e6ebf7" strokeWidth="9" strokeLinecap="round" opacity="0.8" />
            <path ref={trailRef} d={TRAIL} fill="none" stroke="#ffffff" strokeWidth="2" strokeDasharray="6 8" strokeLinecap="round" />
            <g>
              <path d="M735 62 L735 22" stroke="#3b4466" strokeWidth="2.5" />
              <path className="dl-pc-cloth" d="M735 22 L768 30 L735 38 Z" fill="#ffc53d" />
              <text x="727" y="34" textAnchor="end" className="max-sm:hidden" fontSize="13" fontWeight="700" fill="#0e1530" style={{ fontFamily: "var(--font-dl)" }}>
                {GOAL_YEAR}
              </text>
            </g>
            {pos?.flags.map(([cx, cy], i) => {
              const g = s.goals[i];
              if (!g) return null;
              const on = g.id === goal?.id;
              const c = toneInk(g.tone);
              const p = goalPct(g);
              return (
                <motion.g
                  key={g.id}
                  className={`dl-pc-flag ${on ? "dl-pc-flagOn" : ""}`}
                  onClick={() => onSelect(g.id)}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: on ? -4 : 0 }}
                  whileHover={{ y: -8 }}
                  transition={{ type: "spring", stiffness: 360, damping: 20, delay: 0.1 * i }}
                  role="button"
                  aria-label={`${g.name}, ${Math.round(100 * p)}% done`}
                >
                  <circle cx={cx} cy={cy} r={on ? 9 : 6} fill="#fff" stroke={c} strokeWidth="3" />
                  <path d={`M${cx} ${cy - 6} L${cx} ${cy - 52}`} stroke="#3b4466" strokeWidth="2.5" />
                  <path className="dl-pc-cloth" d={`M${cx} ${cy - 52} L${cx + 38} ${cy - 43} L${cx} ${cy - 34} Z`} fill={c} />
                  <g transform={`translate(${cx + 12} ${cy - 76})`} className="max-sm:hidden">
                    <rect x="-14" y="-14" width={6.6 * `${Math.round(100 * p)}% · ${g.short ?? g.name}`.length + 22} height="24" rx="12" fill="#ffffff" opacity={on ? 1 : 0.9} />
                    <text x="-4" y="2.5" fontSize="12" fontWeight="600" fill="#0e1530" style={{ fontFamily: "var(--font-dl)" }}>
                      {Math.round(100 * p)}% · {g.short ?? g.name}
                    </text>
                  </g>
                </motion.g>
              );
            })}
            {pos && (
              <g style={{ transform: `translate(${pos.climber[0]}px, ${pos.climber[1] - 2}px)`, transition: "transform 1.1s cubic-bezier(0.34,1.4,0.64,1)" }}>
                <Climber />
              </g>
            )}
          </svg>
          <div className="pointer-events-none absolute top-0 left-0 p-5 sm:p-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold backdrop-blur">
              <Flag className="h-3.5 w-3.5" /> {Math.round(100 * pct)}% of the way up
            </span>
          </div>
        </div>

        <div className="flex flex-col border-t p-5 sm:p-6 lg:border-t-0 lg:border-l" style={{ borderColor: "var(--dl-line)" }}>
          <PanelHead icon={Flag} tone="green" title={`Goals ${GOAL_YEAR}`} sub={`${s.goals.length} goals · tap a flag or a name`} className="mb-4" />
          <div className="flex flex-wrap gap-1.5">
            {s.goals.map((g) => {
              const on = g.id === goal?.id;
              return (
                <motion.button
                  key={g.id}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => onSelect(g.id)}
                  className="dl-chip h-7 px-3"
                  style={{ background: on ? "var(--dl-solid)" : "var(--dl-surface-2)", color: on ? "#fff" : "var(--dl-ink-2)", border: "1px solid var(--dl-line)" }}
                >
                  {g.short ?? g.name}
                </motion.button>
              );
            })}
            <motion.button
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.95 }}
              className="dl-chip h-7 gap-1 px-3"
              style={{ background: "var(--dl-surface)", color: "var(--dl-primary)", border: "1px dashed var(--dl-primary)" }}
              onClick={addGoal}
            >
              <Plus className="h-3 w-3" /> New goal
            </motion.button>
          </div>

          <AnimatePresence mode="wait">
            {goal && (
              <motion.div key={goal.id} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.3 }}>
                <div className="mt-5 flex items-start justify-between gap-3">
                  <p className="dl-display text-[26px] leading-tight">{goal.name}</p>
                  <button className="dl-btn dl-btn-ghost h-8 shrink-0 px-3 text-[12.5px]" onClick={() => openGoalSheet(goal.id)}>
                    <Maximize2 className="h-3.5 w-3.5" /> Open
                  </button>
                </div>
                <p className="mt-0.5 text-[13px] text-[var(--dl-ink-3)]">{goal.why}</p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--dl-track)" }}>
                  <motion.div className="h-full rounded-full" style={{ background: TONE[goal.tone].ink }} initial={{ width: 0 }} animate={{ width: `${100 * goalPct(goal)}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
                </div>
                <div className="relative mt-4 pl-1">
                  <span className="absolute top-3 bottom-3 left-[11px] w-[2px]" style={{ background: "var(--dl-line)" }} />
                  {goal.milestones.map((m, i) => (
                    <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className="dl-row relative flex items-center gap-3 py-1.5">
                      <button
                        className="dl-check relative z-[1] rounded-full"
                        data-on={m.done}
                        aria-label={m.done ? "Mark not done" : "Mark done"}
                        onClick={(e) => tickMilestone(goal.id, m.id, e.clientX, e.clientY)}
                      >
                        {m.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </button>
                      <span className={`text-[14px] font-medium ${m.done ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{m.title}</span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Panel>
  );
}

/* ── Goal sheet: edit one goal in a side panel ───────────────────────────── */

let sheetId: string | null = null;
const sheetSubs = new Set<() => void>();
export function openGoalSheet(id: string) {
  sheetId = id;
  sheetSubs.forEach((f) => f());
}
function closeGoalSheet() {
  sheetId = null;
  sheetSubs.forEach((f) => f());
}
function useSheetId() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    sheetSubs.add(f);
    return () => {
      sheetSubs.delete(f);
    };
  }, []);
  return sheetId;
}

/** A goal's milestones spread across the months up to today, cumulative. */
function goalSeries(g: Goal) {
  const done = g.milestones.filter((m) => m.done).length;
  const cur = new Date().getMonth();
  const seed = g.id.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const per = Array<number>(12).fill(0);
  for (let i = 0; i < done; i++) per[Math.max(0, cur - ((seed + 5 * i) % (cur + 1)))]++;
  let run = 0;
  return per.map((v, i) => (i <= cur ? (run += v) : null));
}

function GoalChart({ g }: { g: Goal }) {
  const series = goalSeries(g);
  const total = Math.max(1, g.milestones.length);
  const pts = series.map((v, i) => (v == null ? null : ([16 + (328 * i) / 11, 102 - (v / total) * 84] as [number, number]))).filter(Boolean) as [number, number][];
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  const cur = new Date().getMonth();
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]} 102 L16 102 Z` : `M16 102 L${16 + (328 * cur) / 11} 102 Z`;
  const c = toneInk(g.tone);
  return (
    <svg viewBox="0 0 360 120" className="h-[120px] w-full" aria-label="Milestones over the year">
      {[0, 0.5, 1].map((a) => (
        <line key={a} x1="16" x2="344" y1={102 - 84 * a} y2={102 - 84 * a} stroke="var(--dl-track)" strokeDasharray={a ? "3 4" : undefined} />
      ))}
      <motion.path d={area} fill={TONE[g.tone].soft} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} />
      {pts.length > 0 && (
        <motion.path d={line} fill="none" stroke={c} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
      )}
      {pts.map(([x, y], i) => (
        <motion.circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 4.5 : 2.5} fill={i === pts.length - 1 ? c : "var(--dl-surface)"} stroke={c} strokeWidth="2" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 + 0.06 * i }} />
      ))}
      {MONTH_INITIALS.map((m, i) => (
        <text key={i} x={16 + (328 * i) / 11} y="118" textAnchor="middle" fontSize="10" fill="#8a93b0">
          {m}
        </text>
      ))}
    </svg>
  );
}

function GoalHeaderRing({ g }: { g: Goal }) {
  const pct = goalPct(g);
  const d = 2 * Math.PI * 34;
  return (
    <div className="relative mr-8 shrink-0">
      <svg width="84" height="84" className="-rotate-90" aria-hidden>
        <circle cx="42" cy="42" r="34" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="7" />
        <motion.circle cx="42" cy="42" r="34" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeDasharray={d} initial={{ strokeDashoffset: d }} animate={{ strokeDashoffset: d * (1 - pct) }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <span className="dl-display absolute inset-0 flex items-center justify-center text-[22px]">{Math.round(100 * pct)}%</span>
    </div>
  );
}

function GoalJar({ jarId }: { jarId: string }) {
  const money = moneyStore.use() ?? moneyStore.get();
  const jar = money.jars.find((j) => j.id === jarId);
  if (!jar) return null;
  return (
    <a href="#money" onClick={() => closeGoalSheet()} className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[12px] font-semibold text-white backdrop-blur hover:bg-white/30">
      {CURRENCY}
      {jar.saved.toLocaleString()} of {CURRENCY}
      {jar.goal.toLocaleString()} saved · from the {jar.name} jar in Money ↗
    </a>
  );
}

function GoalSheet({ goal }: { goal: Goal | null }) {
  const day = useDay();
  const [step, setStep] = useState("");
  useEffect(() => {
    if (!goal) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeGoalSheet();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [goal]);
  if (typeof document === "undefined") return null;
  const g = goal;
  const linked = g ? (g.habits ?? GOAL_HABITS[g.id] ?? []) : [];
  const habits = day?.habits ?? [];
  const today = (new Date().getDay() + 6) % 7;
  const due = g ? (g.due ?? GOAL_DUE[g.id] ?? "") : "";
  const left = due ? daysUntil(due) : null;
  const nextSteps = g ? g.milestones.filter((m) => !m.done) : [];
  const pace = g && left != null && nextSteps.length ? Math.round(left / nextSteps.length) : null;

  return createPortal(
    <AnimatePresence>
      {g && (
        <motion.div className="fixed inset-0 z-[60] flex justify-end bg-[#0e1530]/40 p-2 backdrop-blur-[2px] sm:p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => closeGoalSheet()}>
          <motion.aside
            role="dialog"
            aria-label={g.name}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="dl-scroll flex h-full w-full max-w-[480px] flex-col overflow-y-auto rounded-[26px] bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="relative shrink-0 overflow-hidden px-6 pt-6 pb-6 text-white" style={{ background: TONE[g.tone].bg }}>
              <span className="pointer-events-none absolute -top-12 -left-10 h-40 w-40 rounded-full bg-white/10" />
              <button onClick={() => closeGoalSheet()} aria-label="Close" className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/20 hover:bg-white/30">
                <X className="h-4 w-4" />
              </button>
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold tracking-[0.14em] text-white/80 uppercase">
                <Flag className="h-3.5 w-3.5" /> Goal
              </p>
              <div className="mt-2 flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <input value={g.name} onChange={(e) => patchGoal(g.id, (x) => ({ ...x, name: e.target.value }))} aria-label="Goal name" className="dl-display w-full bg-transparent text-[30px] leading-tight text-white outline-none" />
                  <input value={g.why} onChange={(e) => patchGoal(g.id, (x) => ({ ...x, why: e.target.value }))} aria-label="Why" placeholder="Why it matters" className="mt-0.5 w-full bg-transparent text-[14px] text-white/85 outline-none placeholder:text-white/60" />
                  {g.jar && <GoalJar jarId={g.jar} />}
                </div>
                <GoalHeaderRing g={g} />
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-6 p-6">
              {/* Next step, target, pace */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-[var(--dl-surface-2)] p-3">
                  <p className="text-[11.5px] font-semibold text-[var(--dl-ink-3)]">Next step</p>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-snug font-semibold">{nextSteps[0]?.title ?? "All done 🎉"}</p>
                </div>
                <label className="rounded-2xl bg-[var(--dl-surface-2)] p-3">
                  <span className="flex items-center gap-1 text-[11.5px] font-semibold text-[var(--dl-ink-3)]">
                    <CalendarClock className="h-3 w-3" /> Target
                  </span>
                  <input type="date" value={due} onChange={(e) => patchGoal(g.id, (x) => ({ ...x, due: e.target.value }))} className="mt-1 w-full bg-transparent text-[13px] font-semibold outline-none" aria-label="Target date" />
                  {left != null && <span className="block text-[11.5px] text-[var(--dl-ink-3)]">{left >= 0 ? `${left} days left` : "Past due"}</span>}
                </label>
                <div className="rounded-2xl bg-[var(--dl-surface-2)] p-3">
                  <p className="text-[11.5px] font-semibold text-[var(--dl-ink-3)]">Pace</p>
                  <p className="dl-display mt-1 text-[22px] leading-none">{pace != null ? `${pace}d` : "—"}</p>
                  <p className="text-[11.5px] text-[var(--dl-ink-3)]">per milestone</p>
                </div>
              </div>

              {/* Milestones */}
              <section>
                <div className="flex items-center justify-between">
                  <p className="dl-eyebrow">Milestones</p>
                  <span className="text-[12px] text-[var(--dl-ink-3)]">drag to reorder</span>
                </div>
                <div className="relative mt-2">
                  <span className="absolute top-4 bottom-4 left-[19px] w-[2px] bg-[var(--dl-line)]" />
                  <motion.span className="absolute top-4 left-[19px] w-[2px] origin-top" style={{ background: toneInk(g.tone) }} initial={{ height: 0 }} animate={{ height: `calc(${(g.milestones.filter((m) => m.done).length / Math.max(1, g.milestones.length)) * 100}% - 16px)` }} transition={{ duration: 0.7 }} />
                  {g.milestones.map((m) => (
                    <MilestoneRow key={m.id} g={g} m={m} />
                  ))}
                </div>
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!step.trim()) return;
                    patchGoal(g.id, (x) => ({ ...x, milestones: [...x.milestones, { id: uid(), title: step.trim(), done: false }] }));
                    setStep("");
                  }}
                >
                  <input className="dl-input h-9 min-w-0 flex-1" placeholder="Add a milestone…" value={step} onChange={(e) => setStep(e.target.value)} aria-label="New milestone" />
                  <button className="dl-btn dl-btn-ghost h-9 px-3" disabled={!step.trim()}>
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
              </section>

              {/* Progress chart */}
              <section>
                <p className="dl-eyebrow">Progress this year</p>
                <div className="mt-2 rounded-2xl border p-2" style={{ borderColor: "var(--dl-line)" }}>
                  <GoalChart g={g} />
                </div>
              </section>

              {/* Habits */}
              <section>
                <div className="flex items-center justify-between">
                  <p className="dl-eyebrow">Habits that feed it</p>
                  <span className="flex items-center gap-1 text-[12px] text-[var(--dl-ink-3)]">
                    <Link2 className="h-3 w-3" /> tap to link
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {habits.map((h) => {
                    const on = linked.includes(h.id);
                    return (
                      <button
                        key={h.id}
                        aria-pressed={on}
                        onClick={() => patchGoal(g.id, (x) => ({ ...x, habits: on ? linked.filter((id) => id !== h.id) : [...linked, h.id] }))}
                        className="h-8 rounded-full border px-3 text-[12.5px] font-semibold transition-colors"
                        style={{ borderColor: on ? "transparent" : "var(--dl-line)", background: on ? TONE[h.tone].soft : "var(--dl-surface)", color: on ? toneInk(h.tone) : "var(--dl-ink-3)" }}
                      >
                        {h.name}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 divide-y divide-[var(--dl-line)]">
                  {habits
                    .filter((h) => linked.includes(h.id))
                    .map((h) => (
                      <div key={h.id} className="flex items-center gap-3 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-semibold">{h.name}</span>
                          <span className="block text-[12px] text-[var(--dl-ink-3)]">
                            {h.streak ? `${h.streak}-day streak` : "No streak yet"} · {h.goal}
                          </span>
                        </span>
                        <span className="flex gap-1">
                          {h.week.map((d, di) => (
                            <button
                              key={di}
                              disabled={di !== today}
                              aria-label={di === today ? `Tick ${h.name} today` : undefined}
                              onClick={(e) => {
                                if (!d) burst(e.clientX, e.clientY, { count: 8 });
                                updateDay((st) => ({
                                  ...st,
                                  habits: st.habits.map((x) =>
                                    x.id === h.id
                                      ? { ...x, week: x.week.map((v, i) => (i === di ? !v : v)), streak: d ? Math.max(0, x.streak - 1) : x.streak + 1 }
                                      : x,
                                  ),
                                }));
                              }}
                              className="h-5 w-5 rounded-[6px] text-[9px] font-bold"
                              style={{
                                background: d ? toneInk(h.tone) : "var(--dl-track)",
                                color: d ? "var(--dl-on-tone)" : "var(--dl-ink-3)",
                                outline: di === today ? `1.5px solid ${toneInk(h.tone)}` : undefined,
                                outlineOffset: 1,
                                cursor: di === today ? "pointer" : "default",
                              }}
                            >
                              {"MTWTFSS"[di]}
                            </button>
                          ))}
                        </span>
                      </div>
                    ))}
                  {!linked.length && <p className="py-2 text-[13px] text-[var(--dl-ink-3)]">Link a habit to see how your days move this goal.</p>}
                </div>
              </section>

              {/* Notes */}
              <label className="block">
                <span className="dl-eyebrow">Notes</span>
                <textarea
                  className="dl-input mt-2 min-h-[84px] w-full resize-none py-2.5"
                  placeholder="Why it matters, what's in the way, what helps…"
                  value={g.notes ?? ""}
                  onChange={(e) => patchGoal(g.id, (x) => ({ ...x, notes: e.target.value }))}
                />
              </label>

              <button
                className="dl-btn dl-btn-ghost mt-auto self-start text-[var(--dl-ink-3)] hover:text-[var(--dl-coral)]"
                onClick={() => {
                  plansStore.update((st) => ({ ...st, goals: st.goals.filter((x) => x.id !== g.id) }));
                  closeGoalSheet();
                }}
              >
                <Trash2 className="h-4 w-4" /> Delete goal
              </button>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function MilestoneRow({ g, m }: { g: Goal; m: Goal["milestones"][number] }) {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<string | null>(null);
  return (
    <motion.div
      layout
      draggable
      onDragStart={() => {
        dragRef.current = m.id;
        setDragging(true);
      }}
      onDragEnd={() => {
        dragRef.current = null;
        setDragging(false);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        const fromId = dragRef.current;
        if (!fromId || fromId === m.id) return;
        patchGoal(g.id, (x) => {
          const ms = [...x.milestones];
          const from = ms.findIndex((z) => z.id === fromId);
          const to = ms.findIndex((z) => z.id === m.id);
          if (from < 0 || to < 0) return x;
          const [moved] = ms.splice(from, 1);
          ms.splice(to, 0, moved);
          return { ...x, milestones: ms };
        });
      }}
      className="group relative flex items-center gap-3 rounded-xl py-1.5 pr-1 pl-2"
      style={{ opacity: dragging ? 0.5 : 1 }}
    >
      <button className="dl-check relative z-[1] rounded-full bg-white" data-on={m.done} aria-label={m.done ? "Mark not done" : "Mark done"} onClick={(e) => tickMilestone(g.id, m.id, e.clientX, e.clientY)}>
        {m.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </button>
      <input
        value={m.title}
        onChange={(e) =>
          patchGoal(g.id, (x) => ({
            ...x,
            milestones: x.milestones.map((z) => (z.id === m.id ? { ...z, title: e.target.value } : z)),
          }))
        }
        aria-label="Milestone"
        className={`min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 text-[14px] font-medium outline-none focus:bg-[var(--dl-surface-2)] ${m.done ? "text-[var(--dl-ink-3)] line-through" : ""}`}
      />
      <GripVertical className="h-4 w-4 cursor-grab text-[var(--dl-ink-3)] opacity-0 group-hover:opacity-100" aria-hidden />
      <button aria-label="Remove milestone" className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => patchGoal(g.id, (x) => ({ ...x, milestones: x.milestones.filter((z) => z.id !== m.id) }))}>
        <X className="h-3.5 w-3.5 text-[var(--dl-ink-3)]" />
      </button>
    </motion.div>
  );
}

/* ── Goals: at a glance + milestones chart ───────────────────────────────── */

function AtAGlance({ s }: { s: PlansState }) {
  return (
    <Panel>
      <PanelHead icon={Target} tone="green" title="At a glance" sub="Every goal, one line each · tap to open" />
      <div className="flex flex-1 flex-col divide-y" style={{ borderColor: "var(--dl-line)" }}>
        {s.goals.map((g, i) => {
          const pct = goalPct(g);
          const d = 2 * Math.PI * 19;
          const c = TONE[g.tone].ink;
          return (
            <motion.button key={g.id} whileHover={{ x: 3 }} onClick={() => openGoalSheet(g.id)} aria-label={`Open ${g.name}`} className="flex flex-1 items-center gap-3 py-3 text-left first:pt-0 last:pb-0" style={{ borderColor: "var(--dl-line)" }}>
              <div className="relative shrink-0">
                <svg width="48" height="48" className="-rotate-90" aria-hidden>
                  <circle cx="24" cy="24" r="19" fill="none" stroke="var(--dl-track)" strokeWidth="5" />
                  <motion.circle cx="24" cy="24" r="19" fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" strokeDasharray={d} initial={{ strokeDashoffset: d }} animate={{ strokeDashoffset: d * (1 - pct) }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.1 * i }} />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[11.5px] font-bold tabular-nums">{Math.round(100 * pct)}%</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">{g.name}</p>
                <p className="text-[12px] text-[var(--dl-ink-3)]">
                  {g.milestones.filter((m) => m.done).length} of {g.milestones.length} milestones
                </p>
              </div>
              <Meter pct={pct} tone={g.tone} className="hidden w-16 sm:block" />
            </motion.button>
          );
        })}
        {!s.goals.length && <p className="py-2 text-[13px] text-[var(--dl-ink-3)]">No goals yet. Tap New goal on the mountain.</p>}
      </div>
    </Panel>
  );
}

function YearChart({ s }: { s: PlansState }) {
  const [active, setActive] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  const nowMonth = new Date().getMonth();
  const counts = s.monthly;
  const top = Math.max(6, ...counts);
  const cum = counts.reduce<number[]>((acc, v) => [...acc, (acc[acc.length - 1] ?? 0) + v], []);
  const maxCum = Math.max(...cum, 1);
  const M = 284;
  const step = 598 / counts.length;
  const barW = 0.56 * step;
  const px = (i: number) => 30 + i * step + step / 2;
  const py = (v: number) => 18 + M - (v / maxCum) * M;
  const line = cum.map((v, i) => `${i ? "L" : "M"}${px(i)} ${py(v)}`).join(" ");
  const area = `${line} L${px(counts.length - 1)} ${18 + M} L${px(0)} ${18 + M} Z`;
  const total = cum[cum.length - 1];

  return (
    <Panel>
      <PanelHead
        icon={ChartColumnIncreasing}
        tone="violet"
        title="Milestones this year"
        sub="Bars: ticked each month · line: running total"
        right={
          <p className="dl-display text-[30px] leading-none">
            <CountUp value={total} />
            <span className="ml-1 text-[13px] text-[var(--dl-ink-3)]">steps</span>
          </p>
        }
      />
      <div ref={ref} className="relative mt-auto pt-2" onMouseLeave={() => setActive(null)}>
        <svg viewBox="0 0 640 330" className="block h-auto w-full overflow-visible" role="img" aria-label="Milestones ticked per month">
          <defs>
            <linearGradient id="mcBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9a7dff" />
              <stop offset="100%" stopColor="#6a4ae8" />
            </linearGradient>
            <linearGradient id="mcNow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff8fa6" />
              <stop offset="100%" stopColor="#e5486a" />
            </linearGradient>
            <linearGradient id="mcArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3451e8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#3451e8" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((a) => (
            <g key={a}>
              <line x1={30} x2={628} y1={18 + M * (1 - a)} y2={18 + M * (1 - a)} stroke="var(--dl-track)" />
              <text x={22} y={18 + M * (1 - a) + 4} fontSize="10" textAnchor="end" fill="var(--dl-ink-3)">
                {Math.round(top * a)}
              </text>
            </g>
          ))}
          <motion.path d={area} fill="url(#mcArea)" initial={{ opacity: 0 }} animate={seen ? { opacity: 1 } : { opacity: 0 }} transition={{ duration: 1, delay: 0.6 }} />
          {counts.map((v, i) => {
            const h = seen ? (v / top) * M : 0;
            return (
              <motion.rect
                key={i}
                x={30 + i * step + 0.22 * step}
                width={barW}
                rx={6}
                fill={i === nowMonth ? "url(#mcNow)" : i > nowMonth ? "var(--dl-line)" : "url(#mcBar)"}
                initial={{ y: 18 + M, height: 0 }}
                animate={{ y: 18 + M - h, height: h, opacity: active === null || active === i ? 1 : 0.45 }}
                transition={{ type: "spring", stiffness: 140, damping: 18, delay: 0.04 * i }}
              />
            );
          })}
          <motion.path d={line} fill="none" stroke="#3451e8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={seen ? { pathLength: 1 } : { pathLength: 0 }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1], delay: 0.3 }} />
          {cum.map((v, i) => (
            <circle key={i} cx={px(i)} cy={py(v)} r={active === i ? 5.5 : 3} fill="var(--dl-surface)" stroke="#3451e8" strokeWidth="2" style={{ transition: "r 0.2s" }} />
          ))}
          {active !== null && <line x1={px(active)} x2={px(active)} y1={18} y2={18 + M} stroke="var(--dl-ink)" strokeOpacity="0.25" strokeDasharray="3 4" />}
          {MONTHS.map((m, i) => (
            <text key={m} x={px(i)} y={322} fontSize="10.5" textAnchor="middle" fill={i === nowMonth ? "#e5486a" : "var(--dl-ink-3)"} fontWeight={i === nowMonth ? 700 : 500}>
              {m}
            </text>
          ))}
          {counts.map((_, i) => (
            <rect key={i} x={30 + i * step} y={18} width={step} height={M + 20} fill="transparent" onMouseEnter={() => setActive(i)} onTouchStart={() => setActive(i)} />
          ))}
        </svg>
        <AnimatePresence>
          {active !== null && (
            <motion.div
              key="tip"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, left: `${(px(active) / 640) * 100}%` }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
              className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl px-3 py-2 text-[12px] whitespace-nowrap text-white shadow-lg"
              style={{ background: "var(--dl-solid)" }}
            >
              <p className="font-semibold">{MONTHS[active]}</p>
              <p className="text-white/75">
                {counts[active]} ticked · {cum[active]} total
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Panel>
  );
}

/* ── Trips: postcards that flip to the packing list ──────────────────────── */

function TripScene({ kind }: { kind: Trip["scene"] }) {
  if (kind === "beach") {
    return (
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="pcBeach" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffb38a" />
            <stop offset="55%" stopColor="#ffd9b8" />
            <stop offset="100%" stopColor="#ffe9d4" />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="url(#pcBeach)" />
        <circle cx="300" cy="150" r="46" fill="#ffe08a" />
        <g className="dl-pc-waves">
          <rect x="-20" y="168" width="460" height="60" fill="#5ec8ff" />
          <path d="M-20 172 q 20 -8 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 L 440 180 L -20 180 Z" fill="#8fd9ff" />
        </g>
        <path d="M0 220 C 120 200, 260 230, 400 212 L400 300 L0 300 Z" fill="#ffe2a8" />
        <g className="dl-sway">
          <path d="M70 250 C 72 210, 80 170, 96 140" stroke="#8a5a3c" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M96 140 C 70 130, 50 140, 40 160 C 62 146, 80 146, 96 142 Z" fill="#0e9f6e" />
          <path d="M96 140 C 120 122, 140 126, 156 142 C 136 134, 118 136, 98 142 Z" fill="#2fd39a" />
          <path d="M96 140 C 92 112, 104 98, 124 94 C 108 108, 102 124, 98 142 Z" fill="#0e9f6e" />
        </g>
        <path d="M250 200 L278 200 L274 207 L254 207 Z" fill="#fff" />
        <path d="M264 198 L264 172 L280 196 Z" fill="#fff" />
      </svg>
    );
  }
  if (kind === "city") {
    return (
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="pcCity" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff9ccf" />
            <stop offset="60%" stopColor="#ffd0e6" />
            <stop offset="100%" stopColor="#fff0f6" />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="url(#pcCity)" />
        <circle cx="90" cy="90" r="30" fill="#fff4c2" />
        <g fill="#ffffff">
          <rect x="150" y="140" width="190" height="66" />
          <rect x="170" y="112" width="34" height="30" />
          <rect x="280" y="112" width="34" height="30" />
          <path d="M166 112 Q 187 80 208 112 Z" />
          <path d="M276 112 Q 297 80 318 112 Z" />
          <path d="M215 140 Q 245 96 275 140 Z" />
        </g>
        <g fill="#e0559b" opacity="0.8">
          {[160, 184, 208, 232, 256, 280, 304, 322].map((a) => (
            <path key={a} d={`M${a} 206 L${a} 176 Q ${a + 6} 166 ${a + 12} 176 L${a + 12} 206 Z`} />
          ))}
        </g>
        <rect x="0" y="206" width="400" height="94" fill="#7fb6e8" />
        <g opacity="0.45" fill="#ffffff">
          <rect x="150" y="212" width="190" height="4" />
          <rect x="170" y="222" width="150" height="3" />
        </g>
        <g className="dl-pc-waves">
          <path d="M60 250 L120 250 L112 262 L68 262 Z" fill="#fff" />
          <path d="M88 248 L88 226 L104 246 Z" fill="#ffc53d" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="pcRace" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7be3bd" />
          <stop offset="60%" stopColor="#c8f3df" />
          <stop offset="100%" stopColor="#eafaf2" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#pcRace)" />
      <path d="M0 190 C 120 160, 260 180, 400 160 L400 300 L0 300 Z" fill="#6aa36d" />
      <path d="M150 300 C 190 250, 220 220, 250 196 L276 196 C 262 230, 250 260, 250 300 Z" fill="#dfe5f5" />
      <path d="M200 300 C 220 260, 245 228, 262 198" stroke="#fff" strokeWidth="2" strokeDasharray="8 8" fill="none" />
      <path d="M226 200 L226 128 M300 200 L300 128" stroke="#0e1530" strokeWidth="4" />
      <rect x="218" y="116" width="90" height="24" rx="5" fill="#0e9f6e" />
      <text x="263" y="132" fontSize="12" textAnchor="middle" fontWeight="800" fill="#fff" style={{ fontFamily: "var(--font-dl)", letterSpacing: "0.12em" }}>
        FINISH
      </text>
      {[40, 80, 340, 370].map((a, i) => (
        <g key={a} className="dl-sway" style={{ animationDelay: `${0.3 * i}s` }}>
          <path d={`M${a} 196 L${a} 150`} stroke="#3b4466" strokeWidth="2" />
          <path d={`M${a} 150 L${a + 20} 156 L${a} 162 Z`} fill={["#ffc53d", "#e5486a", "#3451e8", "#7c5cff"][i]} />
        </g>
      ))}
    </svg>
  );
}

function TripRing({ pct, color }: { pct: number; color: string }) {
  const d = 2 * Math.PI * 22;
  return (
    <svg width="56" height="56" className="-rotate-90" aria-hidden>
      <circle cx="28" cy="28" r="22" fill="none" stroke="var(--dl-line)" strokeWidth="5" />
      <circle cx="28" cy="28" r="22" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={d} strokeDashoffset={d * (1 - pct)} style={{ transition: "stroke-dashoffset 0.7s cubic-bezier(0.22,1,0.36,1)" }} />
    </svg>
  );
}

function TripPostcard({ t }: { t: Trip }) {
  const [flipped, setFlipped] = useState(false);
  const reduce = useReducedMotion();
  const left = daysUntil(t.date);
  const done = t.list.filter((x) => x.done).length;
  const pct = done / Math.max(1, t.list.length);
  const ink = toneInk(t.tone);
  const date = new Date(t.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const month = date.split(" ")[1].toUpperCase();

  return (
    <Tilt className="h-full rounded-[24px]" max={7}>
      <div style={{ perspective: 1200 }} className="h-[280px]">
        <motion.div
          className="relative h-full w-full cursor-pointer"
          style={{ transformStyle: "preserve-3d" }}
          animate={{ rotateY: 180 * (flipped ? 1 : 0) }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 120, damping: 16 }}
          onClick={() => setFlipped((v) => !v)}
          role="button"
          aria-label={`${t.name}. ${flipped ? "Show the front" : "Show the checklist"}`}
        >
          {/* Front */}
          <div className="dl-pc-face absolute inset-0 overflow-hidden rounded-[24px]" style={{ boxShadow: "var(--dl-shadow)" }}>
            <TripScene kind={t.scene} />
            <div className="absolute inset-x-0 top-0 flex items-start justify-between p-4">
              <span className="rounded-full bg-white/85 px-2.5 py-1 text-[11.5px] font-semibold backdrop-blur">{t.place}</span>
              <span className="flex h-12 w-10 rotate-6 flex-col items-center justify-center rounded-[4px] border-2 border-dashed bg-white/90 text-[9px] font-extrabold tracking-wider" style={{ borderColor: ink, color: ink }}>
                <Flag className="h-3.5 w-3.5" />
                {month}
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/45 via-black/15 to-transparent p-5 pt-14 text-white">
              <p className="dl-display text-[54px] leading-[0.9]">
                {left > 0 ? left : left === 0 ? "Today" : "Done"}
                {left > 0 && <span className="ml-1.5 text-[24px]">{left === 1 ? "day" : "days"}</span>}
              </p>
              <div className="mt-1 flex items-end justify-between gap-2">
                <p className="text-[15px] font-semibold">{t.name}</p>
                <p className="text-[12px] text-white/85">{date}</p>
              </div>
            </div>
          </div>

          {/* Back */}
          <div className="dl-pc-face absolute inset-0 flex flex-col rounded-[24px] bg-white p-5" style={{ transform: "rotateY(180deg)", boxShadow: "var(--dl-shadow)", border: "1px solid var(--dl-line)" }}>
            <div className="flex items-center gap-3">
              <div className="relative">
                <TripRing pct={pct} color={ink} />
                <span className="absolute inset-0 flex items-center justify-center text-[12px] font-bold">{Math.round(100 * pct)}%</span>
              </div>
              <div className="min-w-0">
                <p className="dl-display truncate text-[22px] leading-tight">{t.name}</p>
                <p className="text-[12px] text-[var(--dl-ink-3)]">
                  {done} of {t.list.length} ready · {left > 0 ? `${left} days to go` : "it's here"}
                </p>
              </div>
            </div>
            <div className="dl-scroll mt-3 -mx-1 flex-1 overflow-y-auto">
              {t.list.map((c) => (
                <div key={c.id} className="dl-row flex items-center gap-3 rounded-xl px-1 py-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="dl-check"
                    data-on={c.done}
                    aria-label={c.done ? "Mark not done" : "Mark done"}
                    onClick={(e) => {
                      if (!c.done) burst(e.clientX, e.clientY, { word: done + 1 === t.list.length ? "All packed!" : cheer() });
                      plansStore.update((st) => ({
                        ...st,
                        trips: st.trips.map((x) => (x.id === t.id ? { ...x, list: x.list.map((y) => (y.id === c.id ? { ...y, done: !y.done } : y)) } : x)),
                      }));
                    }}
                  >
                    {c.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </button>
                  <span className={`text-[13.5px] font-medium ${c.done ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{c.text}</span>
                </div>
              ))}
            </div>
            <span className="mt-2 inline-flex items-center gap-1 self-start text-[12px] font-semibold" style={{ color: ink }}>
              <RotateCcw className="h-3 w-3" /> Tap to flip back
            </span>
          </div>
        </motion.div>
      </div>
    </Tilt>
  );
}

function TripsView({ s }: { s: PlansState }) {
  return (
    <Panel>
      <PanelHead icon={Flag} tone="sky" title="Trips & events" sub="Tap a postcard to flip it to the packing list" />
      <motion.div initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.2 }} className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(3,minmax(0,1fr))]">
        {s.trips.map((t, i) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.06 * i, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            <TripPostcard t={t} />
          </motion.div>
        ))}
      </motion.div>
    </Panel>
  );
}

/* ── This week: a seven-day board with draggable chips ───────────────────── */

function ToneCurve({ tones }: { tones: Tone[] }) {
  const d = "M4 30 C 22 30, 26 12, 48 14 S 78 28, 96 10";
  return (
    <svg viewBox="0 0 100 40" className="block h-9 w-full" aria-hidden>
      <path d={d} fill="none" stroke="var(--dl-line)" strokeWidth="7" strokeLinecap="round" />
      <path d={d} fill="none" stroke="var(--dl-surface)" strokeWidth="1.2" strokeDasharray="3 4" />
      {tones.slice(0, 6).map((t, i, arr) => {
        const e = (i + 1) / (arr.length + 1);
        const y = 30 - 18 * Math.sin(e * Math.PI * 1.15) + 2 * e;
        return <motion.circle key={i} cx={4 + 92 * e} cy={y} r="3.6" fill={toneInk(t)} stroke="var(--dl-surface)" strokeWidth="1.5" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18, delay: 0.05 * i }} />;
      })}
    </svg>
  );
}

function WeekView({ s, today }: { s: PlansState; today: number }) {
  const [over, setOver] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(today);
  const dayAt = (x: number, y: number): number | null => {
    const el = document.elementsFromPoint(x, y).find((n) => (n as HTMLElement).dataset?.day !== undefined) as HTMLElement | undefined;
    return el ? Number(el.dataset.day) : null;
  };
  const addPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    plansStore.update((st) => ({ ...st, week: [...st.week, { id: uid(), title: title.trim(), day, tone: WEEK_TONES[st.week.length % WEEK_TONES.length] }] }));
    setTitle("");
  };
  const monday = new Date();
  monday.setDate(monday.getDate() - today);

  const form = (
    <form className="flex w-full min-w-0 items-center gap-2 md:w-auto" onSubmit={addPlan}>
      <input className="dl-input h-9 min-w-0 flex-1 md:w-[180px]" placeholder="Add a plan…" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="New plan" />
      <Select className="w-[84px] shrink-0" value={day} onChange={(e) => setDay(Number(e.target.value))} aria-label="Day">
        {DAYS.map((d, i) => (
          <option key={d} value={i}>
            {d}
          </option>
        ))}
      </Select>
      <button className="dl-btn dl-btn-primary h-9 w-9 shrink-0 px-0" aria-label="Add plan" disabled={!title.trim()}>
        <Plus className="h-4 w-4" />
      </button>
    </form>
  );

  return (
    <Panel>
      <PanelHead
        icon={CalendarDays}
        tone="blue"
        title="This week"
        sub={`${s.week.length} plans · drag a chip to another day`}
        right={<div className="hidden md:block">{form}</div>}
      />
      <div className="mb-4 md:hidden">{form}</div>
      <div className="dl-scroll dl-hscroll -mx-5 overflow-x-auto px-5 pb-2 sm:-mx-6 sm:px-6 lg:overflow-visible">
        <div className="grid min-w-[880px] grid-cols-[repeat(7,minmax(0,1fr))] gap-2 lg:min-w-0">
          {DAYS.map((d, di) => {
            const items = s.week.filter((w) => w.day === di);
            const isToday = di === today;
            const date = new Date(monday);
            date.setDate(monday.getDate() + di);
            const load = Math.min(1, items.length / 4);
            return (
              <motion.div
                key={d}
                data-day={di}
                animate={{ scale: over === di ? 1.02 : 1 }}
                className="flex min-h-[170px] flex-col rounded-[18px] p-2.5 transition-colors"
                style={{
                  background: over === di ? "var(--dl-primary-soft)" : isToday ? "linear-gradient(180deg, #eef1ff, var(--dl-surface-2))" : "var(--dl-surface-2)",
                  boxShadow: isToday ? "inset 0 0 0 1.5px var(--dl-primary)" : over === di ? "inset 0 0 0 1.5px #b9c4f7" : undefined,
                }}
              >
                <div className="flex items-center justify-between px-1">
                  <span className={`text-[12px] font-semibold ${isToday ? "text-[var(--dl-primary)]" : "text-[var(--dl-ink-3)]"}`}>{d}</span>
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11.5px] font-semibold ${isToday ? "bg-[var(--dl-primary)] text-white" : "text-[var(--dl-ink-2)]"}`}>{date.getDate()}</span>
                </div>
                <ToneCurve tones={items.map((w) => w.tone)} />
                <div className="mx-1 mb-2 h-1.5 overflow-hidden rounded-full bg-white">
                  <motion.div className="h-full rounded-full" animate={{ width: `${100 * load}%` }} style={{ background: load > 0.9 ? "var(--dl-coral)" : load > 0.6 ? "#f5a700" : "var(--dl-mint)" }} />
                </div>
                <div className="flex flex-1 flex-col gap-1.5">
                  <AnimatePresence initial={false}>
                    {items.map((w) => (
                      <motion.div
                        key={w.id}
                        layout
                        layoutId={`wk-${w.id}`}
                        drag
                        dragSnapToOrigin
                        dragMomentum={false}
                        whileDrag={{ scale: 1.08, rotate: -3, zIndex: 50, boxShadow: "0 18px 30px -14px rgba(14,21,48,0.55)" }}
                        whileHover={{ y: -2 }}
                        onDrag={(e) => setOver(dayAt((e as PointerEvent).clientX, (e as PointerEvent).clientY))}
                        onDragEnd={(e) => {
                          const ce = e as PointerEvent;
                          const to = dayAt(ce.clientX, ce.clientY);
                          setOver(null);
                          if (to !== null && to !== w.day) {
                            plansStore.update((st) => ({ ...st, week: st.week.map((x) => (x.id === w.id ? { ...x, day: to } : x)) }));
                            burst(ce.clientX, ce.clientY, { count: 8, word: `Moved to ${DAYS[to]}` });
                          }
                        }}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className="group relative flex cursor-grab touch-none items-center gap-1.5 rounded-xl border bg-white py-1.5 pr-1.5 pl-2 text-[12px] leading-tight font-semibold text-[var(--dl-ink)] shadow-[0_1px_2px_rgba(14,21,48,0.06)] active:cursor-grabbing"
                        style={{ borderColor: "var(--dl-line)", position: "relative" }}
                      >
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: toneInk(w.tone) }} />
                        <span className="min-w-0 flex-1 truncate">{w.title}</span>
                        <button
                          className="hidden h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--dl-surface-2)] text-[var(--dl-ink-3)] group-hover:flex"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => plansStore.update((st) => ({ ...st, week: st.week.filter((x) => x.id !== w.id) }))}
                          aria-label={`Remove ${w.title}`}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {items.length === 0 && <p className="px-1 pt-2 text-[11.5px] text-[var(--dl-ink-3)]">Free day. Lovely.</p>}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}

/* ── Review: past weekly reviews + start a new one ───────────────────────── */

function ReviewsView() {
  const store = reviewStore.use() ?? reviewStore.get();
  const list = [...store.reviews].reverse();
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
  const thisWeek = list.find((r) => r.week === key);

  return (
    <Panel>
      <PanelHead
        icon={ClipboardCheck}
        tone="violet"
        title="Weekly reviews"
        sub={thisWeek ? "This week is reviewed. Nice." : `Week ${weekNo(now)} isn't reviewed yet · takes about 3 minutes`}
        right={
          <button className="dl-btn dl-btn-primary h-9 px-4 text-[13px]" onClick={() => weeklyReview.open()}>
            <Sparkles className="h-3.5 w-3.5" /> {thisWeek ? "Review again" : "Start review"}
          </button>
        }
      />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.slice(0, 3).map((r, i) => {
          const d = new Date(`${r.week}T12:00:00`);
          return (
            <motion.div key={r.week} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.08 * i }} whileHover={{ y: -3 }} className="rounded-2xl border p-4" style={{ borderColor: "var(--dl-line)" }}>
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[var(--dl-ink-3)]">
                  Week {weekNo(d)} · {d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </span>
                <span className="dl-chip" style={{ background: "var(--dl-primary-soft)", color: "var(--dl-primary)" }}>
                  {r.word}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[
                  ["Tasks", r.stats.tasks],
                  ["Focus", `${r.stats.focus}h`],
                  ["Habits", `${r.stats.habits}%`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-[var(--dl-surface-2)] py-2">
                    <p className="dl-display text-[19px] leading-none">{v}</p>
                    <p className="mt-0.5 text-[10.5px] font-semibold text-[var(--dl-ink-3)]">{k}</p>
                  </div>
                ))}
              </div>
              {r.wins && <p className="mt-3 line-clamp-2 text-[13px] text-[var(--dl-ink-2)]">“{r.wins}”</p>}
              {r.top.length > 0 && (
                <p className="mt-2 truncate text-[12px] text-[var(--dl-ink-3)]">
                  Three: {r.top.join(" · ")}
                </p>
              )}
            </motion.div>
          );
        })}
        {!list.length && <p className="text-[13px] text-[var(--dl-ink-3)]">No reviews yet. Start one above — it takes about three minutes.</p>}
      </div>
    </Panel>
  );
}

/* ── The page ────────────────────────────────────────────────────────────── */

export default function PlansPage() {
  const plans = plansStore.use();
  const [tab, setTab] = useState<Tab>("goals");
  const [selected, setSelected] = useState("");
  const sheet = useSheetId();
  const goalForSheet = useMemo(() => (plans && sheet ? plans.goals.find((g) => g.id === sheet) ?? null : null), [plans, sheet]);

  if (!plans) return null;
  const summary = plansSummary(plans);
  const today = (new Date().getDay() + 6) % 7;

  return (
    <div className="space-y-5 pb-6">
      {/* Header: the mountain panorama, the title, and the four views */}
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather="clear" className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <span>Plans</span>
            </h1>
            <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
              {summary.nextTrip ? `${summary.nextTrip.name} in ${summary.nextTrip.days} days` : `${plans.goals.length} goals this year`}
            </p>
          </div>
          <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
            <div className="dl-hscroll flex max-w-full overflow-x-auto rounded-full bg-[#0b1030]/35 p-1 backdrop-blur-md" role="tablist" aria-label="View">
              {TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className="relative h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold max-sm:px-3.5" style={{ color: tab === t.id ? "#0e1530" : "#fff" }}>
                  {tab === t.id && <motion.span layoutId="dl-head-plans" className="absolute inset-0 rounded-full" style={{ background: "#fff" }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <span className="relative">{t.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {tab === "goals" && (
        <>
          <GoalsMountain s={plans} selected={selected} onSelect={setSelected} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <AtAGlance s={plans} />
            <YearChart s={plans} />
          </div>
        </>
      )}
      {tab === "trips" && <TripsView s={plans} />}
      {tab === "week" && (
        <>
          <WeekView s={plans} today={today} />
          <a href="#calendar" className="dl-btn dl-btn-ghost h-10" onClick={() => document.querySelector("main")?.scrollTo({ top: 0 })}>
            Open this week in Calendar ↗
          </a>
        </>
      )}
      {tab === "review" && <ReviewsView />}

      <GoalSheet goal={goalForSheet} />
    </div>
  );
}

"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { Check, Droplet, Dumbbell, Footprints, Moon, Plus, ShoppingBasket, Sun, TimerReset, Undo2, Utensils, X } from "lucide-react";
import DayScene from "../DayScene";
import { CountUp, burst, cheer } from "../motion";
import { Panel, PanelHead } from "../ui";
import { healthStore, healthSummary, PLATE_GOAL, sleepHours, type HealthState, type Muscle } from "../data/health";
import { gymStore, isTimed, moveById, planOf, todayISO, type SetResult } from "../data/gym";
import { MUSCLE_LABEL, exerciseForMove } from "../data/exerciseDb";
import { TONE, fmt, type Tone } from "../store";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MUSCLE: Record<Muscle, { name: string; tone: Tone }> = {
  shoulders: { name: MUSCLE_LABEL.shoulders, tone: "sun" },
  chest: { name: MUSCLE_LABEL.chest, tone: "coral" },
  arms: { name: MUSCLE_LABEL.arms, tone: "violet" },
  core: { name: MUSCLE_LABEL.core, tone: "green" },
  back: { name: MUSCLE_LABEL.back, tone: "sky" },
  legs: { name: MUSCLE_LABEL.legs, tone: "blue" },
};

/** Old moves with no free-exercise-db match: muscles for the weekly map. */
const FALLBACK_MUSCLES: Record<string, Muscle[]> = {
  "hollow-hold": ["core"], woodchopper: ["core"], "cat-cow": ["back", "core"], "hip-90-90": ["legs"],
  "thoracic-rotation": ["back"], "squat-hold": ["legs"], "shoulder-pass": ["shoulders", "back"],
  "ankle-stretch": ["legs"], "leg-swings": ["legs"], "bird-dog": ["core", "back"],
  "scapular-pushup": ["shoulders", "back"], "spinal-twist": ["core", "back"], "figure-four": ["legs"],
  "supine-butterfly": ["legs"], breathing: ["core"],
};

/** Muscles a Gym move trains, read from the exercise data (old and new moves). */
const moveMuscles = (id: string): Muscle[] => {
  const info = exerciseForMove(id);
  if (info) {
    const list = [...new Set([...info.primary, ...info.secondary])];
    if (list.length) return list;
  }
  return FALLBACK_MUSCLES[id] ?? ["core"];
};

const localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Sets already logged today for a gym move (the same data the Gym tab shows). */
const setsDoneToday = (results: Record<string, { date: string; sets: SetResult[] }[]> | undefined, id: string, today: string) =>
  (results?.[id] ?? []).filter((r) => r.date === today).reduce((n, r) => n + r.sets.length, 0);

const PLATE: { k: "veg" | "protein" | "grains" | "fruit"; name: string; fill: string; soft: string; start: number }[] = [
  { k: "veg", name: "Vegetables", fill: "#0e9f6e", soft: "var(--dl-soft-green)", start: -90 },
  { k: "protein", name: "Protein", fill: "#e5486a", soft: "var(--dl-soft-coral)", start: 0 },
  { k: "grains", name: "Grains", fill: "#f5a700", soft: "var(--dl-soft-sun)", start: 90 },
  { k: "fruit", name: "Fruit", fill: "#7c5cff", soft: "var(--dl-soft-violet)", start: 180 },
];

const STEPS_AT = [
  { at: 2000, name: "the bakery" },
  { at: 4000, name: "the park" },
  { at: 6000, name: "the lighthouse" },
  { at: 8000, name: "the hilltop" },
];
const STEP_TRAIL = "M24 140 C 110 150, 110 62, 210 70 S 330 158, 420 112 S 530 36, 584 46";

const readMinutes = () => {
  const pin = new URLSearchParams(window.location.search).get("t");
  if (pin && /^\d{1,2}:\d{2}$/.test(pin)) {
    const [h, m] = pin.split(":").map(Number);
    return h * 60 + m;
  }
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

function useMinutes() {
  const [now, setNow] = useState(() => readMinutes());
  useEffect(() => {
    const id = setInterval(() => setNow(readMinutes()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** A small floating label above a chart point. */
function Tip({ show, x, y, children }: { show: boolean; x: number | string; y: number | string; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 6, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4, scale: 0.95 }}
          transition={{ duration: 0.16 }}
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg bg-[var(--dl-solid)] px-2 py-1 text-[11.5px] font-semibold whitespace-nowrap text-white shadow-lg"
          style={{ left: x, top: typeof y === "number" ? y - 8 : `calc(${y} - 8px)` }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── Water: a bottle you tap, with a water level that follows the glasses ── */

function WaterCard({ s, now }: { s: HealthState; now: number }) {
  const controls = useAnimationControls();
  const [tilt, setTilt] = useState(0);
  const { glasses, goal, last } = s.water;
  const pct = Math.min(1, glasses / goal);

  useEffect(() => {
    controls.start({ rotate: 0, transition: { duration: 0 } });
  }, [controls]);

  useEffect(() => {
    if (!("DeviceOrientationEvent" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const on = (e: DeviceOrientationEvent) => {
      if (e.gamma != null) setTilt(Math.max(-22, Math.min(22, -(0.6 * e.gamma))));
    };
    window.addEventListener("deviceorientation", on);
    return () => window.removeEventListener("deviceorientation", on);
  }, []);

  return (
    <Panel>
      <PanelHead
        icon={Droplet}
        tone="sky"
        title="Water"
        sub={`${glasses} of ${goal} glasses`}
        right={
          <button
            className="dl-btn dl-btn-ghost dl-btn-sm"
            onClick={() => healthStore.update((st) => ({ ...st, water: { ...st.water, glasses: Math.max(0, st.water.glasses - 1) } }))}
            disabled={glasses === 0}
            aria-label="Undo last glass"
          >
            <Undo2 className="h-3.5 w-3.5" /> Undo
          </button>
        }
      />
      <div className="relative mx-auto mt-3 flex flex-1 items-center">
        <AnimatePresence>
          {glasses < goal && now - last > 90 && (
            <motion.div
              initial={{ opacity: 0, scale: 0.6, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ type: "spring", stiffness: 380, damping: 18 }}
              className="dl-float absolute top-[4%] -right-6 z-10 rounded-2xl rounded-bl-sm px-3 py-1.5 text-[12px] font-semibold shadow-lg"
              style={{ background: "var(--dl-sky)", color: "var(--dl-on-tone)" }}
            >
              Time for a glass
            </motion.div>
          )}
        </AnimatePresence>
        <motion.button
          onClick={(e) => {
            if (glasses >= goal + 4) return;
            healthStore.update((st) => ({ ...st, water: { ...st.water, glasses: st.water.glasses + 1, last: now } }));
            controls.start({ rotate: [0, -7, 6, -3, 1.5, 0], transition: { duration: 1.1, ease: "easeOut" } });
            const hit = glasses + 1 === goal;
            burst(e.clientX, e.clientY, { count: hit ? 22 : 10, word: hit ? "Goal reached!" : glasses % 2 ? cheer() : undefined });
          }}
          whileHover={{ y: -4, rotate: -2 }}
          whileTap={{ scale: 0.95 }}
          className="block cursor-pointer"
          aria-label={`Drink a glass of water. ${glasses} of ${goal} so far.`}
          title="Tap to drink a glass"
        >
          <motion.svg animate={controls} width="176" height="314" viewBox="0 0 168 300" style={{ originX: "50%", originY: "85%" }} aria-hidden>
            <defs>
              <clipPath id="hl-bottle">
                <path d="M62 34 L106 34 L106 56 Q140 70 140 108 L140 270 Q140 290 120 290 L48 290 Q28 290 28 270 L28 108 Q28 70 62 56 Z" />
              </clipPath>
              <linearGradient id="hl-water" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7cd3ff" />
                <stop offset="100%" stopColor="#1d8fe1" />
              </linearGradient>
            </defs>
            <g clipPath="url(#hl-bottle)">
              <rect width="168" height="300" fill="var(--dl-glass)" />
              <g style={{ transform: `rotate(${tilt}deg)`, transformOrigin: "84px 200px", transition: "transform 0.4s ease-out" }}>
                <g style={{ transform: `translateY(${288 - 216 * pct}px)`, transition: "transform 0.9s cubic-bezier(0.22,1,0.36,1)" }}>
                  <path className="dl-wave" d="M-200 0 q 22.5 -9 45 0 t 45 0 t 45 0 t 45 0 t 45 0 t 45 0 t 45 0 t 45 0 t 45 0 L 250 320 L -200 320 Z" fill="url(#hl-water)" opacity="0.55" />
                  <path className="dl-wave" style={{ animationDuration: "2.3s" }} d="M-180 6 q 22.5 9 45 0 t 45 0 t 45 0 t 45 0 t 45 0 t 45 0 t 45 0 t 45 0 L 250 320 L -180 320 Z" fill="url(#hl-water)" />
                </g>
              </g>
              {[0, 1, 2, 3, 4].map((i) => (
                <circle key={i} className="dl-bubble" cx={50 + 17 * i} cy="284" r={2 + (i % 2)} fill="#fff" opacity="0.7" style={{ animationDelay: `${0.5 * i}s` }} />
              ))}
              {Array.from({ length: Math.max(0, goal - 1) }, (_, i) => {
                const y = 288 - (216 * (i + 1)) / goal;
                return <path key={i} d={`M120 ${y} L134 ${y}`} stroke="#ffffff" strokeWidth="2" opacity="0.8" />;
              })}
            </g>
            <path d="M62 34 L106 34 L106 56 Q140 70 140 108 L140 270 Q140 290 120 290 L48 290 Q28 290 28 270 L28 108 Q28 70 62 56 Z" fill="none" stroke="#c9d3e6" strokeWidth="3" />
            <rect x="56" y="12" width="56" height="26" rx="8" fill="#3451e8" />
            <rect x="56" y="12" width="56" height="8" rx="4" fill="#4f6bff" />
            <path d="M44 110 L44 250" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity="0.75" />
            <text x="84" y="200" textAnchor="middle" fontSize="34" fill={pct > 0.45 ? "#fff" : "var(--dl-ink)"} style={{ fontFamily: "var(--font-dl-display)" }}>
              {Math.round(250 * glasses)} ml
            </text>
          </motion.svg>
        </motion.button>
      </div>
      <div className="mt-3 flex items-center justify-center gap-1.5" aria-label={`${glasses} of ${goal} glasses`}>
        {Array.from({ length: goal }, (_, i) => (
          <motion.svg key={i} width="18" height="22" viewBox="0 0 18 22" initial={false} animate={{ scale: i < glasses ? [1, 1.35, 1] : 1, y: i < glasses ? 0 : 2 }} transition={{ duration: 0.4 }} aria-hidden>
            <path d="M9 1 C 9 1 2 9 2 14 a 7 7 0 0 0 14 0 C 16 9 9 1 9 1 Z" fill={i < glasses ? "#1d8fe1" : "var(--dl-track)"} />
          </motion.svg>
        ))}
      </div>
      <p className="mt-2 text-center text-[12px] text-[var(--dl-ink-3)]">Last glass {fmt(last)} · tap the bottle for another</p>
    </Panel>
  );
}

/* ── Gym: sets, a rest timer, and the muscles trained this week ──────────── */

/* ── Steps: a walk to the lighthouse along a trail, plus the week ────────── */

function TrailMark({ i, x, y, reached }: { i: number; x: number; y: number; reached: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={reached ? 1 : 0.45} style={{ transition: "opacity 0.6s" }}>
      {i === 0 && (
        <g transform="translate(-14 -40)">
          <rect x="0" y="12" width="28" height="22" rx="2" fill="var(--dl-surface)" stroke="#d9deec" />
          <path d="M-3 12 L14 0 L31 12 Z" fill="#ff8a65" />
          <rect x="10" y="22" width="8" height="12" fill="#5869c9" />
          <path d="M0 16 L28 16" stroke="#ffc53d" strokeWidth="3" />
        </g>
      )}
      {i === 1 && (
        <g transform="translate(-16 -44)">
          <circle cx="10" cy="16" r="12" fill="#5d9a64" />
          <circle cx="24" cy="20" r="10" fill="#4e8a5a" />
          <rect x="9" y="26" width="3" height="16" fill="#3b4466" />
          <rect x="23" y="28" width="3" height="14" fill="#3b4466" />
        </g>
      )}
      {i === 2 && (
        <g transform="translate(-9 -58)">
          <path d="M3 56 L6 12 L12 12 L15 56 Z" fill="var(--dl-surface)" stroke="#d9deec" />
          <path d="M4 26 L14 26 M4 40 L14 40" stroke="#e5486a" strokeWidth="5" />
          <rect x="4" y="4" width="10" height="9" fill="#ffd977" />
          <path d="M3 4 L9 -4 L15 4 Z" fill="#3451e8" />
          {reached && <path d="M14 8 L46 0 L46 16 Z" fill="#fff4c2" opacity="0.8" />}
        </g>
      )}
      {i === 3 && (
        <g transform="translate(-2 -40)">
          <path d="M0 0 L0 40" stroke="#3b4466" strokeWidth="2" />
          <path d="M0 0 L20 6 L0 12 Z" fill="#ffc53d" />
        </g>
      )}
    </g>
  );
}

function StepsCard({ s, today }: { s: HealthState; today: number }) {
  const trailRef = useRef<SVGPathElement>(null);
  const [pos, setPos] = useState<{ walker: [number, number]; marks: [number, number][] } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { today: steps, goal } = s.steps;
  const week = s.steps.week.map((v, i) => (i === today ? steps : v));
  const next = STEPS_AT.find((m) => steps < m.at);
  const top = Math.max(1.25 * goal, ...week);

  useLayoutEffect(() => {
    const p = trailRef.current;
    if (!p) return;
    const measure = () => {
      const len = p.getTotalLength();
      const at = (t: number): [number, number] => {
        const q = p.getPointAtLength(Math.max(0, Math.min(1, t)) * len);
        return [q.x, q.y];
      };
      setPos({ walker: at(steps / goal), marks: STEPS_AT.map((m) => at(m.at / goal)) });
    };
    measure();
  }, [steps, goal]);

  return (
    <Panel>
      <PanelHead
        icon={Footprints}
        tone="green"
        title="Steps"
        sub={`${next ? `${(next.at - steps).toLocaleString()} more to ${next.name} · ` : ""}${steps >= goal ? "daily goal reached" : `${(goal - steps).toLocaleString()} to your ${goal.toLocaleString()} goal`}`}
        right={
          <button
            className="dl-btn dl-btn-ghost dl-btn-sm"
            onClick={(e) => {
              const hit = STEPS_AT.find((m) => steps < m.at && steps + 1000 >= m.at);
              healthStore.update((st) => ({ ...st, steps: { ...st.steps, today: st.steps.today + 1000 } }));
              burst(e.clientX, e.clientY, { count: hit ? 18 : 8, word: hit ? `You reached ${hit.name}!` : "+1,000" });
            }}
          >
            <Plus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Log a walk</span>
            <span className="sm:hidden">Walk</span>
          </button>
        }
      />
      <div className="flex items-end gap-2">
        <p className="dl-display text-[44px] leading-none tabular-nums">
          <CountUp value={steps} />
        </p>
        <p className="mb-1.5 text-[13px] text-[var(--dl-ink-3)]">/ {goal.toLocaleString()} steps</p>
      </div>
      <div className="relative mt-2 overflow-hidden rounded-3xl" style={{ background: "linear-gradient(180deg, var(--dl-dawn), var(--dl-soft-green))" }}>
        <svg viewBox="0 0 608 180" className="block w-full" aria-hidden>
          <path d="M0 150 C 150 120, 300 170, 608 130 L608 180 L0 180 Z" fill="var(--dl-hill)" />
          <path ref={trailRef} d={STEP_TRAIL} fill="none" stroke="var(--dl-surface)" strokeWidth="14" strokeLinecap="round" />
          <path d={STEP_TRAIL} fill="none" stroke="var(--dl-line-2)" strokeWidth="2" strokeDasharray="6 8" strokeLinecap="round" />
          <motion.path d={STEP_TRAIL} fill="none" stroke="#0e9f6e" strokeWidth="5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: Math.min(1, steps / goal) }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }} />
          {pos?.marks.map(([x, y], i) => (
            <TrailMark key={i} i={i} x={x} y={y - 8} reached={steps >= STEPS_AT[i].at} />
          ))}
          {pos && (
            <g style={{ transform: `translate(${pos.walker[0]}px, ${pos.walker[1] - 6}px)`, transition: "transform 1.2s cubic-bezier(0.22,1,0.36,1)" }}>
              <g className="dl-bob">
                <circle cx="0" cy="-30" r="6" fill="#f3c7a6" />
                <path d="M-6 -33 C -5 -40, 6 -40, 6 -33 Z" fill="#3451e8" />
                <rect x="-5" y="-24" width="10" height="14" rx="4" fill="#0e9f6e" />
                <path className="dl-pedal" d="M-2 -10 L-6 0 M2 -10 L6 0" stroke="var(--dl-ink)" strokeWidth="3" strokeLinecap="round" style={{ transformOrigin: "0px -10px" }} />
              </g>
            </g>
          )}
        </svg>
      </div>
      <div className="relative mt-6 min-h-[120px] flex-1">
        <div className="absolute inset-x-0 border-t-2 border-dashed" style={{ bottom: `${(goal / top) * 100}%`, borderColor: "#9fd8bf" }}>
          <span className="absolute -top-5 right-0 text-[10.5px] font-semibold text-[var(--dl-mint)]">Goal {goal / 1000}k</span>
        </div>
        <div className="grid h-full grid-cols-7 items-end gap-2">
          {week.map((v, i) => (
            <div key={i} className="relative flex h-full flex-col justify-end" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <motion.div
                initial={{ height: 0 }}
                whileInView={{ height: `${Math.max(3, (v / top) * 100)}%` }}
                viewport={{ once: true }}
                animate={{ height: `${Math.max(3, (v / top) * 100)}%` }}
                whileHover={{ scaleX: 1.08 }}
                transition={{ duration: 0.8, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] }}
                className="w-full cursor-pointer rounded-xl"
                style={{ background: i === today ? "linear-gradient(180deg, #2fd39a, #0e9f6e)" : v >= goal ? "linear-gradient(180deg, #a8ecd0, #5fcfa2)" : v ? "var(--dl-step-low)" : "var(--dl-track)", originY: 1 }}
              />
              <Tip show={hover === i} x="50%" y={`${100 - Math.max(3, (v / top) * 100)}%`}>
                <span className="block">{v ? `${v.toLocaleString()} steps` : "Not yet"}</span>
              </Tip>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-2">
        {DAYS.map((d, i) => (
          <span key={d} className={`text-center text-[11px] font-semibold ${i === today ? "text-[var(--dl-mint)]" : "text-[var(--dl-ink-3)]"}`}>
            {d}
          </span>
        ))}
      </div>
    </Panel>
  );
}

/* ── Sleep: a moon and a sun you drag around the night dial ──────────────── */

const sleepAngle = (t: number) => Math.PI - (Math.min(840, (t - 1200 + 1440) % 1440) / 840) * Math.PI;
const sleepPoint = (t: number): [number, number] => [170 + 136 * Math.cos(sleepAngle(t)), 176 - 136 * Math.sin(sleepAngle(t))];

function SleepCard({ s, today }: { s: HealthState; today: number }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<"bed" | "wake" | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { bed, wake, nights } = s.sleep;
  const hours = sleepHours(bed, wake);
  const [bx, by] = sleepPoint(bed);
  const [wx, wy] = sleepPoint(wake);

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const m = svg.getScreenCTM();
      if (!m) return;
      const p = pt.matrixTransform(m.inverse());
      const ang = Math.PI - Math.max(0, Math.min(Math.PI, Math.atan2(176 - p.y, p.x - 170)));
      const t = (1200 + 15 * Math.round(((ang / Math.PI) * 840) / 15)) % 1440;
      healthStore.update((st) => ({ ...st, sleep: { ...st.sleep, [drag]: t } }));
    };
    const up = (e: PointerEvent) => {
      const cur = healthStore.get().sleep;
      if (sleepHours(cur.bed, cur.wake) >= 7.5) burst(e.clientX, e.clientY, { count: 10, word: "Well rested" });
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [drag]);

  const pts = nights.map((v, i) => [24 + (292 / 6) * i, 102 - ((Math.min(9, Math.max(4, v)) - 4) / 5) * 80] as [number, number]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  const avg = nights.reduce((a, b) => a + b, 0) / nights.length;
  const good = nights.filter((v) => v >= 7).length;

  return (
    <Panel>
      <PanelHead icon={Moon} tone="violet" title="Sleep" sub="Drag the moon and the sun to set tonight's plan" />
      <div className="relative mx-auto mt-2 max-w-[340px]">
        <svg ref={svgRef} viewBox="0 0 340 196" className="block w-full touch-none select-none" aria-label={`Bed at ${fmt(bed)}, wake at ${fmt(wake)}`}>
          <defs>
            <linearGradient id="hl-sleep" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6a4ae8" />
              <stop offset="100%" stopColor="#ffb86b" />
            </linearGradient>
          </defs>
          <path d="M34 176 A 136 136 0 0 1 306 176" fill="none" stroke="var(--dl-line)" strokeWidth="14" strokeLinecap="round" />
          {Array.from({ length: 15 }, (_, c) => {
            const a = sleepAngle(1200 + 60 * c);
            const r = 136 - (c % 2 ? 20 : 24);
            return (
              <g key={c}>
                <path d={`M${170 + 120 * Math.cos(a)} ${176 - 120 * Math.sin(a)} L${170 + r * Math.cos(a)} ${176 - r * Math.sin(a)}`} stroke="var(--dl-line-2)" strokeWidth="1.5" />
                {c % 2 === 0 && (
                  <text x={170 + 100 * Math.cos(a)} y={176 - 100 * Math.sin(a) + 4} textAnchor="middle" fontSize="10" fill="var(--dl-ink-3)" fontWeight="600">
                    {String((20 + c) % 24).padStart(2, "0")}
                  </text>
                )}
              </g>
            );
          })}
          <path d={`M${bx} ${by} A 136 136 0 0 1 ${wx} ${wy}`} fill="none" stroke="url(#hl-sleep)" strokeWidth="14" strokeLinecap="round" />
          {(
            [
              ["bed", bx, by],
              ["wake", wx, wy],
            ] as const
          ).map(([kind, x, y]) => (
            <g key={kind} transform={`translate(${x} ${y})`} onPointerDown={(e) => { e.preventDefault(); setDrag(kind); }} style={{ cursor: drag === kind ? "grabbing" : "grab" }} role="slider" aria-label={kind === "bed" ? "Bedtime" : "Wake time"} aria-valuetext={fmt(kind === "bed" ? bed : wake)}>
              <circle r={drag === kind ? 22 : 18} fill={kind === "bed" ? "#6a4ae8" : "#f5a700"} stroke="var(--dl-surface)" strokeWidth="4" style={{ transition: "r 0.2s" }} />
              {kind === "bed" ? (
                <g fill="#fdf6d8">
                  <circle r="8" />
                  <circle cx="4" cy="-3" r="7" fill="#6a4ae8" />
                </g>
              ) : (
                <g stroke="var(--dl-surface)" strokeWidth="2" strokeLinecap="round">
                  <circle r="5" fill="var(--dl-surface)" stroke="none" />
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                    <path key={a} d={`M${8 * Math.cos((a * Math.PI) / 180)} ${8 * Math.sin((a * Math.PI) / 180)} L${11 * Math.cos((a * Math.PI) / 180)} ${11 * Math.sin((a * Math.PI) / 180)}`} />
                  ))}
                </g>
              )}
            </g>
          ))}
          <text x="170" y="142" textAnchor="middle" fontSize="44" fill="var(--dl-ink)" style={{ fontFamily: "var(--font-dl-display)" }}>
            {Math.floor(hours)}h {String(Math.round((hours % 1) * 60)).padStart(2, "0")}m
          </text>
          <text x="170" y="166" textAnchor="middle" fontSize="12" fill="var(--dl-ink-3)" fontWeight="600">
            {fmt(bed)} → {fmt(wake)}
          </text>
        </svg>
        <div className="mt-1 flex justify-center gap-2">
          <span className="dl-chip" style={{ background: "var(--dl-soft-violet)", color: "var(--dl-tone-violet)" }}>
            <Moon className="h-3 w-3" /> Bed {fmt(bed)}
          </span>
          <span className="dl-chip dl-chip-amber">
            <Sun className="h-3 w-3" /> Wake {fmt(wake)}
          </span>
          <span className={`dl-chip ${hours >= 7 ? "dl-chip-mint" : "dl-chip-coral"}`}>{hours >= 7 ? "On target" : "A bit short"}</span>
        </div>
      </div>

      <div className="relative mt-5 overflow-hidden rounded-3xl" style={{ background: "linear-gradient(180deg, #0f1a38, #2a3a6e)" }}>
        <div className="flex items-center justify-between px-4 pt-3 text-[12px] font-semibold text-white/80">
          <span>Last 7 nights</span>
          <span>
            avg {avg.toFixed(1)}h · {good} good
          </span>
        </div>
        <div className="relative">
          <svg viewBox="0 0 340 120" className="block w-full" aria-hidden>
            {Array.from({ length: 28 }, (_, c) => (
              <circle key={c} className="dl-star" cx={(53 * c) % 340} cy={(29 * c) % 120} r={0.8 + (c % 3) * 0.4} fill="var(--dl-surface)" opacity="0.5" style={{ animationDelay: `${((c % 6) * 0.5).toFixed(1)}s` }} />
            ))}
            <path d="M0 54 L340 54" stroke="var(--dl-surface)" strokeOpacity="0.25" strokeDasharray="4 6" />
            <motion.path d={line} fill="none" stroke="#b9a6ea" strokeWidth="1.5" strokeOpacity="0.8" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, ease: "easeInOut" }} />
            {pts.map(([x, y], i) => {
              const isGood = nights[i] >= 7;
              const f = isGood ? 7 : 4.5;
              return (
                <motion.g key={i} initial={{ scale: 0, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.3 + 0.18 * i, type: "spring", stiffness: 400, damping: 14 }} style={{ transformBox: "fill-box", transformOrigin: "center", cursor: "pointer" }} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                  <circle cx={x} cy={y} r={2.4 * f} fill={isGood ? "#fff4c2" : "#8fa0d8"} opacity={hover === i ? 0.35 : 0.15} />
                  <path className={isGood ? "dl-star" : undefined} d={`M${x} ${y - f} L${x + 0.3 * f} ${y - 0.3 * f} L${x + f} ${y} L${x + 0.3 * f} ${y + 0.3 * f} L${x} ${y + f} L${x - 0.3 * f} ${y + 0.3 * f} L${x - f} ${y} L${x - 0.3 * f} ${y - 0.3 * f} Z`} fill={isGood ? "#ffe9a8" : "#9aa8d6"} style={{ animationDelay: `${0.4 * i}s` }} />
                </motion.g>
              );
            })}
          </svg>
          {hover !== null && (
            <Tip show x={`${(pts[hover][0] / 340) * 100}%`} y={`${(pts[hover][1] / 120) * 100 - 8}%`}>
              {DAYS[(today - 6 + hover + 7) % 7]} night · {nights[hover]}h
            </Tip>
          )}
        </div>
      </div>
    </Panel>
  );
}

/* ── Plate & meals: portions on a plate, the week's meals, the grocery list ── */

function arcPath(r: number, startDeg: number, endDeg: number, gap = 3) {
  const a = ((startDeg + gap) * Math.PI) / 180;
  const b = ((endDeg - gap) * Math.PI) / 180;
  const P = (rad: number, t: number) => `${120 + rad * Math.cos(t)} ${120 + rad * Math.sin(t)}`;
  return `M${P(22, a)} L${P(r, a)} A ${r} ${r} 0 0 1 ${P(r, b)} L${P(22, b)} A 22 22 0 0 0 ${P(22, a)} Z`;
}

function PlateAndMeals({ s, today }: { s: HealthState; today: number }) {
  const [focus, setFocus] = useState<string | null>(null);
  const plate = s.plate;
  const portions = PLATE.reduce((a, p) => a + Math.min(plate[p.k], PLATE_GOAL[p.k]), 0);
  const totalPortions = PLATE.reduce((a, p) => a + PLATE_GOAL[p.k], 0);
  const needed = new Set(s.meals.filter((m) => m.on).flatMap((m) => m.items));
  const items = [...needed].sort();
  const inBasket = items.filter((x) => s.bought.includes(x)).length;

  const addPortion = (k: (typeof PLATE)[number]["k"], e: React.MouseEvent) => {
    const next = plate[k] >= PLATE_GOAL[k] ? 0 : plate[k] + 1;
    healthStore.update((st) => ({ ...st, plate: { ...st.plate, [k]: next } }));
    if (next === PLATE_GOAL[k]) burst(e.clientX, e.clientY, { count: 12, word: cheer() });
  };

  const toggleMeal = (id: string) => healthStore.update((st) => ({ ...st, meals: st.meals.map((m) => (m.id === id ? { ...m, on: !m.on } : m)) }));
  const toggleBought = (text: string, done: boolean, e: React.MouseEvent) => {
    if (!done) burst(e.clientX, e.clientY, { count: 6 });
    healthStore.update((st) => ({ ...st, bought: done ? st.bought.filter((x) => x !== text) : [...st.bought, text] }));
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <Panel>
        <PanelHead icon={Utensils} tone="sun" title="Today's plate" sub={`${portions} of ${totalPortions} portions · tap the plate to add one`} />
        <div className="my-auto flex flex-wrap items-center justify-center gap-5">
          <motion.svg viewBox="0 0 240 240" className="block w-[220px] shrink-0" whileHover={{ rotate: 4 }} transition={{ type: "spring", stiffness: 200, damping: 12 }} aria-label="Plate">
            <circle cx="120" cy="126" r="114" fill="#0e1530" opacity="0.06" />
            <circle cx="120" cy="120" r="114" fill="var(--dl-plate)" stroke="var(--dl-line)" strokeWidth="2" />
            <circle cx="120" cy="120" r="96" fill="var(--dl-surface-2)" />
            {PLATE.map((p) => {
              const count = Math.min(plate[p.k], PLATE_GOAL[p.k]);
              const r = 22 + (count / PLATE_GOAL[p.k]) * 70;
              return (
                <g key={p.k} onClick={(e) => addPortion(p.k, e)} onPointerEnter={() => setFocus(p.k)} onPointerLeave={() => setFocus(null)} style={{ cursor: "pointer" }} role="button" aria-label={`${p.name}: ${count} of ${PLATE_GOAL[p.k]}`}>
                  <path d={arcPath(92, p.start, p.start + 90)} fill={p.soft} stroke={focus === p.k ? p.fill : "transparent"} strokeWidth="2" strokeDasharray="4 4" />
                  <motion.path initial={false} animate={{ d: arcPath(Math.max(23, r), p.start, p.start + 90) }} transition={{ type: "spring", stiffness: 260, damping: 14 }} fill={p.fill} opacity={0.92 * (count ? 1 : 0)} />
                  {Array.from({ length: PLATE_GOAL[p.k] }, (_, i) => {
                    const a = ((p.start + 45) * Math.PI) / 180;
                    const rad = 34 + 20 * i;
                    return <circle key={i} cx={120 + rad * Math.cos(a)} cy={120 + rad * Math.sin(a)} r="3" fill={i < count ? "#fff" : p.fill} opacity={i < count ? 0.9 : 0.35} pointerEvents="none" />;
                  })}
                </g>
              );
            })}
            <circle cx="120" cy="120" r="20" fill="var(--dl-plate)" />
            <text x="120" y="125" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--dl-ink)">
              {Math.round((portions / totalPortions) * 100)}%
            </text>
          </motion.svg>
          <div className="min-w-[150px] flex-1 space-y-2.5">
            {PLATE.map((p) => {
              const count = Math.min(plate[p.k], PLATE_GOAL[p.k]);
              return (
                <button key={p.k} onClick={(e) => addPortion(p.k, e)} onPointerEnter={() => setFocus(p.k)} onPointerLeave={() => setFocus(null)} className="dl-row block w-full text-left">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.fill }} />
                      {p.name}
                    </span>
                    <span className="text-[var(--dl-ink-3)] tabular-nums">
                      {count}/{PLATE_GOAL[p.k]}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: p.soft }}>
                    <motion.div className="h-full rounded-full" style={{ background: p.fill }} animate={{ width: `${(count / PLATE_GOAL[p.k]) * 100}%` }} transition={{ duration: 0.5 }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHead
          icon={ShoppingBasket}
          tone="green"
          title="This week's meals"
          sub="Tap a meal to add it to the list"
          right={
            <span className="dl-chip dl-chip-grey">
              {inBasket}/{items.length} in basket
            </span>
          }
        />
        <div className="dl-hscroll flex gap-2 overflow-x-auto pb-1">
          {s.meals.map((m) => (
            <motion.button
              key={m.id}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => toggleMeal(m.id)}
              className="w-[104px] shrink-0 rounded-2xl border p-2.5 text-left transition-colors"
              style={{ borderColor: m.on ? "transparent" : "var(--dl-line)", background: m.on ? (m.day === today ? "var(--dl-primary-soft)" : "var(--dl-mint-soft)") : "var(--dl-surface)" }}
              aria-pressed={m.on}
              title={m.on ? "In the plan. Tap to drop it." : "Tap to add to the plan"}
            >
              <p className={`text-[11px] font-bold tracking-wider uppercase ${m.day === today ? "text-[var(--dl-primary)]" : "text-[var(--dl-ink-3)]"}`}>{DAYS[m.day]}</p>
              <p className={`mt-0.5 line-clamp-2 text-[12.5px] leading-snug font-semibold ${m.on ? "" : "text-[var(--dl-ink-3)]"}`}>{m.name}</p>
            </motion.button>
          ))}
        </div>
        <p className="dl-eyebrow mt-4 mb-2">Grocery list · made from the plan · shared with Family</p>
        <motion.div layout className="grid grid-cols-2 gap-x-3 gap-y-1">
          <AnimatePresence initial={false}>
            {items.map((text) => {
              const done = s.bought.includes(text);
              return (
                <motion.button
                  key={text}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="dl-row flex min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-[var(--dl-surface-2)]"
                  onClick={(e) => toggleBought(text, done, e)}
                >
                  <span className="dl-check" data-on={done}>
                    {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span className={`truncate text-[13.5px] ${done ? "text-[var(--dl-ink-3)] line-through" : "font-medium"}`}>{text}</span>
                </motion.button>
              );
            })}
          </AnimatePresence>
          {items.length === 0 && <p className="col-span-2 py-2 text-[13px] text-[var(--dl-ink-3)]">Tap a meal to build the list.</p>}
        </motion.div>
      </Panel>
    </div>
  );
}

/* ── Gym: sets, a rest timer, and the muscles trained this week ──────────── */

function RestTimer({ left, onSkip }: { left: number; onSkip: () => void }) {
  const d = 2 * Math.PI * 19;
  return (
    <motion.div initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} className="flex items-center gap-2 rounded-full py-1 pr-1 pl-3" style={{ background: "var(--dl-amber-soft)" }}>
      <span className="text-[12px] font-semibold" style={{ color: "var(--dl-amber)" }}>
        Rest
      </span>
      <div className="relative">
        <svg width="46" height="46" className="-rotate-90" aria-hidden>
          <circle cx="23" cy="23" r="19" fill="var(--dl-surface)" stroke="var(--dl-soft-sun)" strokeWidth="4" />
          <circle cx="23" cy="23" r="19" fill="none" stroke="#f5a700" strokeWidth="4" strokeLinecap="round" strokeDasharray={d} strokeDashoffset={d * (1 - left / 60)} style={{ transition: "stroke-dashoffset 1s linear" }} />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[12.5px] font-bold tabular-nums">{left}</span>
      </div>
      <button onClick={onSkip} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white" aria-label="Skip rest">
        <X className="h-3.5 w-3.5" />
      </button>
    </motion.div>
  );
}

function MuscleMap({ trained }: { trained: Partial<Record<Muscle, string[]>> }) {
  const [hover, setHover] = useState<{ m: Muscle; x: number; y: number } | null>(null);
  const fill = (m: Muscle) => (trained[m]?.length ? TONE[MUSCLE[m].tone].ink : "#e4e7f1");
  const part = (m: Muscle, x: number, y: number, children: React.ReactNode) => (
    <motion.g
      onPointerEnter={() => setHover({ m, x, y })}
      onPointerLeave={() => setHover(null)}
      initial={{ fill: fill(m), opacity: 1 }}
      animate={{ fill: fill(m), opacity: hover && hover.m !== m ? 0.55 : 1 }}
      whileHover={{ scale: 1.04 }}
      transition={{ duration: 0.4 }}
      style={{ cursor: "pointer", transformBox: "fill-box", transformOrigin: "center" }}
    >
      {children}
    </motion.g>
  );
  return (
    <div className="relative mx-auto w-[180px]">
      <svg viewBox="0 0 180 330" className="block w-full" aria-label="Muscles trained this week">
        <g fill="#f3f5fb" stroke="#d9deec" strokeWidth="1.5">
          <circle cx="90" cy="38" r="22" />
          <rect x="80" y="58" width="20" height="14" rx="4" />
          <path d="M50 80 Q90 66 130 80 L128 190 Q90 200 52 190 Z" />
        </g>
        {part(
          "back",
          90,
          70,
          <path d="M70 72 Q90 62 110 72 L104 82 Q90 78 76 82 Z" />,
        )}
        {part(
          "shoulders",
          90,
          84,
          <>
            <circle cx="52" cy="90" r="14" />
            <circle cx="128" cy="90" r="14" />
          </>
        )}
        {part(
          "chest",
          90,
          96,
          <>
            <rect x="62" y="86" width="26" height="32" rx="10" />
            <rect x="92" y="86" width="26" height="32" rx="10" />
          </>
        )}
        {part(
          "arms",
          30,
          130,
          <>
            <rect x="34" y="104" width="15" height="58" rx="7.5" />
            <rect x="131" y="104" width="15" height="58" rx="7.5" />
            <rect x="29" y="166" width="13" height="52" rx="6.5" />
            <rect x="138" y="166" width="13" height="52" rx="6.5" />
          </>
        )}
        {part(
          "core",
          90,
          124,
          <rect x="68" y="122" width="44" height="64" rx="12" />
        )}
        {part(
          "legs",
          90,
          200,
          <>
            <rect x="64" y="196" width="24" height="72" rx="12" />
            <rect x="92" y="196" width="24" height="72" rx="12" />
            <rect x="67" y="274" width="18" height="48" rx="9" />
            <rect x="95" y="274" width="18" height="48" rx="9" />
          </>
        )}
        <g stroke="#ffffff" strokeWidth="1.5" opacity="0.7" pointerEvents="none">
          <path d="M90 126 L90 182 M72 144 L108 144 M72 162 L108 162" />
        </g>
      </svg>
      <Tip show={!!hover} x={hover?.x ?? 0} y={hover?.y ?? 0}>
        {hover && (
          <>
            {MUSCLE[hover.m].name} · {trained[hover.m]?.length ? `trained ${trained[hover.m]!.join(", ")}` : "not yet this week"}
          </>
        )}
      </Tip>
    </div>
  );
}

function GymCard() {
  const g = gymStore.use();
  const [rest, setRest] = useState<number | null>(null);
  const today = todayISO();

  useEffect(() => {
    if (rest === null) return;
    if (rest <= 0) return;
    const id = setTimeout(() => setRest((v) => (v === null ? null : v <= 1 ? null : v - 1)), 1000);
    return () => clearTimeout(id);
  }, [rest]);

  if (!g) return null;

  // The card reads the same gym data as the Gym tab: today's flow, plans and today's logged sets.
  const ex = g.flow.map((id) => {
    const m = moveById(id);
    const p = planOf(g, id);
    return {
      id,
      name: m.name,
      sets: p.sets,
      reps: p.reps,
      weight: p.weight,
      timed: isTimed(m),
      done: Math.min(setsDoneToday(g.results, id, today), p.sets),
      muscles: moveMuscles(id),
    };
  });
  const total = ex.reduce((a, b) => a + b.sets, 0);
  const done = ex.reduce((a, b) => a + b.done, 0);

  // Muscles trained this week (Monday to today), built from the saved gym results.
  const now = new Date();
  const dow = (now.getDay() + 6) % 7;
  const monday = new Date(now);
  monday.setDate(now.getDate() - dow);
  const from = localISO(monday);
  const to = localISO(now);
  const trained: Partial<Record<Muscle, string[]>> = {};
  for (const [id, list] of Object.entries(g.results ?? {})) {
    for (const r of list) {
      if (r.sets.length === 0 || r.date < from || r.date > to) continue;
      const name = DAYS[(new Date(`${r.date}T00:00:00`).getDay() + 6) % 7];
      for (const m of moveMuscles(id)) {
        const days = trained[m] ?? [];
        if (!days.includes(name)) trained[m] = [...days, name];
      }
    }
  }

  const setDone = (exId: string, idx: number, e: React.MouseEvent) => {
    const plan = planOf(g, exId);
    const cur = setsDoneToday(g.results, exId, today);
    const next = idx < cur ? idx : idx + 1;
    gymStore.update((st) => {
      const prev = st.results?.[exId] ?? [];
      let at = -1;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].date === today) {
          at = i;
          break;
        }
      }
      const base = at >= 0 ? prev[at].sets : [];
      let list = [...prev];
      if (next === 0) {
        if (at >= 0) list[at] = { date: today, sets: [] };
      } else {
        const fill: SetResult = { reps: plan.reps, weight: plan.weight };
        const sets = Array.from({ length: next }, (_, i) => base[i] ?? fill);
        if (at >= 0) list[at] = { date: today, sets };
        else list.push({ date: today, sets });
      }
      list = list.filter((r) => r.date !== today || r.sets.length > 0);
      const results = { ...st.results };
      if (list.length) results[exId] = list;
      else delete results[exId];
      return { ...st, results };
    });
    if (next > cur) {
      const item = ex.find((x) => x.id === exId);
      if (!item) return;
      const finishedEx = next === item.sets;
      burst(e.clientX, e.clientY, { count: finishedEx ? 16 : 8, word: finishedEx ? `${item.name} done!` : undefined });
      if (done + 1 === total) burst(e.clientX, e.clientY - 40, { count: 26, word: "Workout complete!" });
      else setRest(60);
    }
  };

  return (
    <Panel>
      <PanelHead
        icon={Dumbbell}
        tone="coral"
        title="Gym"
        sub={`${g.flow.length ? `${moveById(g.flow[0]).name} + ${Math.max(0, g.flow.length - 1)} more` : "No moves yet"} · ${done} of ${total} sets`}
        right={
          <AnimatePresence mode="wait">
            {rest !== null ? (
              <RestTimer key="rest" left={rest} onSkip={() => setRest(null)} />
            ) : (
              <motion.span key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="dl-chip dl-chip-grey">
                <TimerReset className="h-3 w-3" /> <span className="hidden sm:inline">60 s rest after each set</span>
                <span className="sm:hidden">60 s rest</span>
              </motion.span>
            )}
          </AnimatePresence>
        }
      />
      <div className="mb-4 h-2 overflow-hidden rounded-full" style={{ background: "var(--dl-surface-2)" }}>
        <motion.div className="h-full rounded-full" style={{ background: "linear-gradient(90deg, #ff8fa6, #e5486a)" }} initial={{ width: 0 }} animate={{ width: `${(done / Math.max(1, total)) * 100}%` }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[minmax(0,1fr)_180px]">
        <motion.div initial="hidden" whileInView="show" viewport={{ once: true }} variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }} className="divide-y" style={{ borderColor: "var(--dl-line)" }}>
          {ex.map((e, i) => {
            const doneEx = e.done >= e.sets;
            const tone = MUSCLE[e.muscles[0]].tone;
            const repsLabel = e.timed ? `${e.sets} × ${e.reps} sec` : e.weight > 0 ? `${e.sets} × ${e.reps} × ${e.weight} kg` : `${e.sets} × ${e.reps} reps`;
            return (
              <motion.div key={e.id} variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.4 } } }} whileHover={{ x: 3 }} className="flex min-h-[64px] items-center gap-3 py-2.5" style={{ borderColor: "var(--dl-line)" }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-[13px] font-bold" style={{ background: TONE[tone].soft, color: TONE[tone].ink }}>
                  {doneEx ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[14px] font-semibold ${doneEx ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{e.name}</p>
                  <p className="truncate text-[12px] text-[var(--dl-ink-3)]">
                    {repsLabel} · {e.muscles.map((m) => MUSCLE[m].name).join(", ")}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {Array.from({ length: e.sets }, (_, idx) => {
                    const on = idx < e.done;
                    return (
                      <motion.button
                        key={idx}
                        onClick={(ev) => setDone(e.id, idx, ev)}
                        whileHover={{ scale: 1.15 }}
                        whileTap={{ scale: 0.85 }}
                        animate={{ scale: on ? [1, 1.25, 1] : 1 }}
                        className="flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold"
                        style={{ borderColor: on ? TONE[tone].ink : "var(--dl-line-2)", background: on ? TONE[tone].ink : "var(--dl-surface)", color: on ? "var(--dl-on-tone)" : "var(--dl-ink-3)" }}
                        aria-label={`${e.name} set ${idx + 1} ${on ? "done" : "not done"}`}
                      >
                        {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : idx + 1}
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
          {ex.length === 0 && <p className="py-4 text-[13px] text-[var(--dl-ink-3)]">No moves in your gym flow yet. Add moves in the Gym tab.</p>}
        </motion.div>
        <div className="rounded-3xl p-3" style={{ background: "var(--dl-surface-2)" }}>
          <p className="dl-eyebrow mb-1 text-center">This week</p>
          <MuscleMap trained={trained} />
          <div className="mt-2 flex flex-wrap justify-center gap-1">
            {(Object.keys(MUSCLE) as Muscle[]).map((m) => (
              <span key={m} className="dl-chip" style={{ background: trained[m]?.length ? TONE[MUSCLE[m].tone].soft : "var(--dl-surface)", color: trained[m]?.length ? TONE[MUSCLE[m].tone].ink : "var(--dl-ink-3)" }}>
                {MUSCLE[m].name}
              </span>
            ))}
          </div>
          <p className="mt-2 text-center text-[11.5px] text-[var(--dl-ink-3)]">Hover a muscle to see when</p>
        </div>
      </div>
    </Panel>
  );
}

/* ── The page ────────────────────────────────────────────────────────────── */

function HealthView({ s }: { s: HealthState }) {
  const now = useMinutes();
  const today = (new Date().getDay() + 6) % 7;
  const h = healthSummary(s);
  const g = gymStore.use();
  const todayGym = todayISO();
  const gymTotal = g ? g.flow.reduce((n, id) => n + planOf(g, id).sets, 0) : 0;
  const gymDone = g ? g.flow.reduce((n, id) => n + Math.min(setsDoneToday(g.results, id, todayGym), planOf(g, id).sets), 0) : 0;
  const rings = [
    { Icon: Droplet, label: "Water", v: h.glasses / h.glassGoal, text: `${h.glasses}/${h.glassGoal}`, color: "#6fd0ff" },
    { Icon: Footprints, label: "Steps", v: h.steps / h.stepGoal, text: `${Math.round(h.steps / 100) / 10}k`, color: "#5fe3b0" },
    { Icon: Dumbbell, label: "Gym", v: gymTotal ? gymDone / gymTotal : 0, text: `${gymDone}/${gymTotal}`, color: "#ff93a8" },
    { Icon: Moon, label: "Sleep", v: h.sleepHours / 8, text: `${h.sleepHours}h`, color: "#c0adff" },
  ];
  const pct = Math.round((rings.reduce((a, r) => a + Math.min(1, r.v), 0) / rings.length) * 100);

  return (
    <div className="space-y-5 pb-6">
      {/* Header: the day scene, the four rings, and the title */}
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather="clear" className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <span>Health</span>
            </h1>
            <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
              {pct}% of today&apos;s goals
            </p>
          </div>
          <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
            {rings.map(({ Icon, label, v, text, color }, i) => {
              const c = 2 * Math.PI * 22;
              return (
                <div key={label} className="flex w-[58px] flex-col items-center gap-1.5" title={`${label}: ${text}`}>
                  <span className="relative rounded-full bg-[#0b1030]/35 backdrop-blur-md">
                    <svg width="54" height="54" className="-rotate-90" aria-hidden>
                      <circle cx="27" cy="27" r="22" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="5" />
                      <motion.circle cx="27" cy="27" r="22" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(1, v)) }} transition={{ duration: 1, delay: 0.2 + 0.1 * i, ease: [0.22, 1, 0.36, 1] }} />
                    </svg>
                    <Icon className="absolute inset-0 m-auto h-[18px] w-[18px] text-white" />
                  </span>
                  <span className="text-[13px] font-semibold text-white tabular-nums" style={{ textShadow: "0 1px 8px rgba(10,16,48,.7)" }}>
                    {text}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <WaterCard s={s} now={now} />
        <GymCard />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <StepsCard s={s} today={today} />
        <SleepCard s={s} today={today} />
      </div>
      <PlateAndMeals s={s} today={today} />
    </div>
  );
}

export default function HealthPage() {
  const s = healthStore.use();
  if (!s) return null;
  return <HealthView s={s} />;
}

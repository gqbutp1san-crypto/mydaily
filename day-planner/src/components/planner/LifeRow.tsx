"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BookOpen, Cake, Droplet, Footprints, Minus, Plane, Plus, Wallet } from "lucide-react";
import { CountUp, burst, stagger } from "./motion";
import { TONE } from "./store";
import { healthStore, healthSummary } from "./data/health";
import { libraryStore, librarySummary, readPages, hasCover } from "./data/library";
import { CURRENCY, moneyStore, moneySummary } from "./data/money";
import { plansStore, plansSummary } from "./data/plans";
import { familyStore, familySummary } from "./data/family";

type Go = (v: "health" | "library" | "money" | "plans" | "family") => void;

export function sip() {
  const d = new Date();
  healthStore.update((s) => ({ ...s, water: { ...s.water, glasses: Math.min(s.water.goal + 4, s.water.glasses + 1), last: d.getHours() * 60 + d.getMinutes() } }));
}

/** Add a small walk's worth of steps to today and to this week's live bar. */
export function addSteps(n = 500) {
  const idx = (new Date().getDay() + 6) % 7;
  healthStore.update((s) => ({
    ...s,
    steps: { ...s.steps, today: Math.max(0, s.steps.today + n), week: s.steps.week.map((v, i) => (i === idx ? Math.max(0, v + n) : v)) },
  }));
}

const DAY_INITIALS = ["M", "T", "W", "T", "F", "S", "S"];
const dayInitial = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return ["S", "M", "T", "W", "T", "F", "S"][d.getDay()];
};

/** What the back of a flipped tile shows: the headline number, what is left, and a small chart. */
interface TileBack {
  value: React.ReactNode;
  unit?: string;
  sub: React.ReactNode;
  pct: number;
  bars?: { v: number; label: string; on?: boolean }[];
  dots?: { on: boolean }[];
}

/** One quick tile: icon + label, a big number, a short line, a bar. All five share this layout. */
function Tile({
  onOpen,
  label,
  className = "",
  icon,
  tone,
  title,
  value,
  unit,
  sub,
  pct,
  pctLabel,
  onPlus,
  plusLabel,
  onMinus,
  minusLabel,
  back,
}: {
  onOpen: () => void;
  label: string;
  className?: string;
  icon: React.ReactNode;
  tone: keyof typeof TONE;
  title: string;
  value: React.ReactNode;
  unit?: string;
  sub: React.ReactNode;
  pct: number;
  pctLabel?: string;
  onPlus?: (e: React.MouseEvent) => void;
  plusLabel?: string;
  onMinus?: (e: React.MouseEvent) => void;
  minusLabel?: string;
  back: TileBack;
}) {
  const t = TONE[tone];
  const [flipped, setFlipped] = useState(false);
  const reduce = useReducedMotion();
  const bg = `linear-gradient(150deg, ${t.soft} 0%, ${t.soft} 55%, var(--dl-surface) 130%)`;
  const border = `color-mix(in srgb, ${t.ink} 18%, transparent)`;
  const corner = "absolute z-10 rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dl-primary)]";
  const barsMax = back.bars ? Math.max(...back.bars.map((b) => b.v), 1) : 1;

  return (
    <motion.div variants={stagger.child} className={`min-w-0 ${className}`}>
      <div className="h-full" style={{ perspective: 1200 }}>
        <motion.div
          className="relative h-full"
          style={{ transformStyle: "preserve-3d" }}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 170, damping: 18 }}
        >
          {/* Front: body opens the page, the top-right corner adds, the bottom-left corner flips. */}
          <div
            role="button"
            tabIndex={0}
            aria-label={label}
            onClick={(e) => !(e.target as HTMLElement).closest("button") && onOpen()}
            onKeyDown={(e) => e.key === "Enter" && onOpen()}
            className="dl-card dl-pc-face group relative flex h-full cursor-pointer flex-col overflow-hidden p-4 transition-transform duration-300 hover:-translate-y-0.5"
            style={{ background: bg, borderColor: border }}
          >
            {onPlus ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlus(e);
                }}
                aria-label={plusLabel}
                title={plusLabel}
                className={`${corner} -top-10 -right-10 h-28 w-28 group-hover:scale-125`}
                style={{ background: `color-mix(in srgb, ${t.ink} 25%, transparent)` }}
              >
                <span className="absolute top-[52px] left-[32px] flex h-7 w-7 items-center justify-center rounded-full" style={{ background: "var(--dl-surface)", color: t.ink, boxShadow: "var(--dl-pill-shadow)" }}>
                  <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                </span>
              </button>
            ) : (
              <span className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full" style={{ background: `color-mix(in srgb, ${t.ink} 25%, transparent)` }} aria-hidden />
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              aria-label={`Flip ${title} card for details`}
              title="Flip for details"
              className={`${corner} -bottom-12 -left-6 h-24 w-24 bg-[var(--dl-tile-corner)] hover:scale-110`}
            />

            <div className="relative flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[10px] shadow-sm" style={{ background: t.ink, color: "var(--dl-on-tone)" }}>
                {icon}
              </span>
              <p className="min-w-0 flex-1 truncate text-[13px] font-semibold" style={{ color: t.ink }}>{title}</p>
            </div>
            <p className="relative mt-3 flex min-w-0 items-baseline gap-1.5">
              <span className="dl-display text-[30px] leading-none text-[var(--dl-ink)] tabular-nums">{value}</span>
              {unit && <span className="truncate text-[12px] text-[var(--dl-ink-2)]">{unit}</span>}
            </p>
            <p className="relative mt-1 truncate text-[12px] text-[var(--dl-ink-2)]">{sub}</p>
            <div className="relative mt-auto pt-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--dl-tile-track)]">
                <motion.div className="h-full rounded-full" style={{ background: t.ink }} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
              </div>
              {pctLabel && <p className="sr-only">{pctLabel}</p>}
            </div>
          </div>

          {/* Back: details of the same card. Its bottom-left corner flips back; the rest opens the page. */}
          <div
            role="button"
            tabIndex={0}
            aria-label={`${title} details. ${label}`}
            onClick={(e) => !(e.target as HTMLElement).closest("button") && onOpen()}
            onKeyDown={(e) => e.key === "Enter" && onOpen()}
            className="dl-card dl-pc-face absolute inset-0 flex cursor-pointer flex-col overflow-hidden p-4"
            style={{ transform: "rotateY(180deg)", background: bg, borderColor: border }}
          >
            {onMinus ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMinus(e);
                }}
                aria-label={minusLabel}
                title={minusLabel}
                className={`${corner} -top-10 -right-10 h-28 w-28 hover:scale-105`}
                style={{ background: `color-mix(in srgb, ${t.ink} 25%, transparent)` }}
              >
                <span className="absolute top-[52px] left-[32px] flex h-7 w-7 items-center justify-center rounded-full" style={{ background: "var(--dl-surface)", color: t.ink, boxShadow: "var(--dl-pill-shadow)" }}>
                  <Minus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                </span>
              </button>
            ) : (
              <span className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full" style={{ background: `color-mix(in srgb, ${t.ink} 25%, transparent)` }} aria-hidden />
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(false);
              }}
              aria-label={`Flip ${title} card back`}
              title="Flip back"
              className={`${corner} -bottom-12 -left-6 h-24 w-24 bg-[var(--dl-tile-corner)] hover:scale-110`}
            />

            <div className="relative flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-lg shadow-sm" style={{ background: t.ink, color: "var(--dl-on-tone)" }}>
                {icon}
              </span>
              <p className="min-w-0 flex-1 truncate text-[12.5px] font-semibold" style={{ color: t.ink }}>{title}</p>
            </div>
            <p className="relative mt-1 flex min-w-0 items-baseline gap-1.5">
              <span className="dl-display text-[22px] leading-none text-[var(--dl-ink)] tabular-nums">{back.value}</span>
              {back.unit && <span className="truncate text-[11px] text-[var(--dl-ink-2)]">{back.unit}</span>}
            </p>
            <p className="relative mt-0.5 truncate text-[11.5px] text-[var(--dl-ink-2)]">{back.sub}</p>

            {back.bars ? (
              <div className="relative mt-auto flex items-end gap-1 pt-2" aria-hidden>
                {back.bars.map((b, i) => (
                  <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                    <span className="flex h-6 w-full items-end justify-center">
                      <span
                        className="w-full rounded-sm"
                        style={{ height: `${Math.max(3, Math.round((b.v / barsMax) * 24))}px`, background: b.on ? t.ink : `color-mix(in srgb, ${t.ink} 35%, transparent)` }}
                      />
                    </span>
                    <span className="text-[8.5px] leading-none font-semibold" style={{ color: b.on ? t.ink : "var(--dl-ink-3)" }}>{b.label}</span>
                  </div>
                ))}
              </div>
            ) : back.dots ? (
              <div className="relative mt-auto flex flex-wrap items-center gap-1 pt-2" aria-hidden>
                {back.dots.map((d, i) => (
                  <span key={i} className="h-2.5 w-2.5 rounded-full" style={{ background: d.on ? t.ink : `color-mix(in srgb, ${t.ink} 22%, transparent)` }} />
                ))}
              </div>
            ) : (
              <div className="relative mt-auto pt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--dl-tile-track)]">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, back.pct)) * 100}%`, background: t.ink }} />
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

/** Five small tiles that pull today's numbers from the other pages. */
export default function LifeRow({ go }: { go: Go }) {
  const hs = healthStore.use();
  const ls = libraryStore.use();
  const ms = moneyStore.use();
  const ps = plansStore.use();
  const fs = familyStore.use();
  if (!hs || !ls || !ms || !ps || !fs) return null;
  const h = healthSummary(hs);
  const l = librarySummary(ls);
  const m = moneySummary(ms);
  const p = plansSummary(ps);
  const f = familySummary(fs);
  const left = Math.round(m.leftToday);
  const todayIdx = (new Date().getDay() + 6) % 7;
  const pages7 = ls.pagesLog.slice(-7);

  const spent = Math.max(0, m.dailyBudget - m.leftToday);
  const book = l.current;
  const cover = book && hasCover(book.id) ? `https://smartduke.studio/demo/day-planner/covers/${book.id}.webp` : null;

  return (
    <div className="@container"><motion.div variants={stagger.parent} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @xl:gap-5 @4xl:grid-cols-5">
      <Tile
        onOpen={() => go("health")}
        label="Water, open Health"
        icon={<Droplet className="h-4 w-4" />}
        tone="sky"
        title="Water"
        onPlus={(e) => {
          sip();
          burst(e.clientX, e.clientY, { count: 8, word: h.glasses + 1 >= h.glassGoal ? "Hydrated!" : undefined });
        }}
        plusLabel="Drink a glass of water"
        onMinus={() =>
          healthStore.update((s) => ({ ...s, water: { ...s.water, glasses: Math.max(0, s.water.glasses - 1) } }))
        }
        minusLabel="Undo a glass of water"
        value={<CountUp value={h.glasses} />}
        unit={`/ ${h.glassGoal} glasses`}
        sub={h.glasses >= h.glassGoal ? "Goal reached" : `${h.glassGoal - h.glasses} more to go`}
        pct={h.glasses / h.glassGoal}
        back={{
          value: <CountUp value={h.glasses} />,
          unit: `/ ${h.glassGoal} glasses`,
          sub: h.glasses >= h.glassGoal ? "Goal reached" : `${h.glassGoal - h.glasses} more to go`,
          pct: h.glasses / h.glassGoal,
          dots: Array.from({ length: Math.max(1, h.glassGoal) }, (_, i) => ({ on: i < h.glasses })),
        }}
      />

      <Tile
        onOpen={() => go("health")}
        label="Steps, open Health"
        icon={<Footprints className="h-4 w-4" />}
        tone="green"
        title="Steps"
        onPlus={(e) => {
          addSteps();
          burst(e.clientX, e.clientY, { count: 8, word: h.steps + 500 >= h.stepGoal ? "Goal reached!" : undefined });
        }}
        plusLabel="Add 500 steps"
        onMinus={() => addSteps(-500)}
        minusLabel="Remove 500 steps"
        value={<CountUp value={h.steps} />}
        unit={`/ ${(h.stepGoal / 1000).toFixed(0)}k`}
        sub={h.steps >= h.stepGoal ? "Goal reached" : `${(h.stepGoal - h.steps).toLocaleString()} to your ${h.stepGoal.toLocaleString()} goal`}
        pct={h.steps / h.stepGoal}
        back={{
          value: <CountUp value={h.steps} />,
          unit: `/ ${(h.stepGoal / 1000).toFixed(0)}k steps`,
          sub: h.steps >= h.stepGoal ? "Goal reached" : `${Math.max(0, h.stepGoal - h.steps).toLocaleString()} to go`,
          pct: h.steps / h.stepGoal,
          bars: hs.steps.week.map((v, i) => ({ v, label: DAY_INITIALS[i], on: i === todayIdx })),
        }}
      />

      <Tile
        onOpen={() => go("library")}
        label="Reading, open Library"
        icon={
          cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="h-full w-full rounded-[10px] object-cover" draggable={false} />
          ) : (
            <BookOpen className="h-4 w-4" />
          )
        }
        tone="violet"
        title="Reading"
        onPlus={(e) => {
          readPages(10);
          burst(e.clientX, e.clientY, { count: 8 });
        }}
        plusLabel="Log 10 pages"
        onMinus={() => readPages(-10)}
        minusLabel="Undo 10 pages"
        value={book ? <><CountUp value={Math.round((book.page / book.pages) * 100)} />%</> : "—"}
        unit={book ? `p. ${book.page}/${book.pages}` : ""}
        sub={book ? book.title : "Pick your next book"}
        pct={book ? book.page / book.pages : 0}
        back={{
          value: book ? <><CountUp value={Math.round((book.page / book.pages) * 100)} />%</> : "—",
          unit: book ? `p. ${book.page}/${book.pages}` : "",
          sub: book ? `${(book.pages - book.page).toLocaleString()} pages left` : "Pick your next book",
          pct: book ? book.page / book.pages : 0,
          bars: pages7.map((v, i) => ({ v, label: dayInitial(6 - i), on: i === pages7.length - 1 })),
        }}
      />

      <Tile
        onOpen={() => go("money")}
        label="Spending, open Money"
        icon={<Wallet className="h-4 w-4" />}
        tone={left < 0 ? "coral" : "sun"}
        title="Left today"
        value={
          <>
            {left < 0 ? "−" : ""}
            {CURRENCY}
            <CountUp value={Math.abs(left)} />
          </>
        }
        unit={`of ${CURRENCY}${Math.round(m.dailyBudget)}`}
        sub={m.nextBill ? `${m.nextBill.name} due ${m.nextBill.days === 0 ? "today" : `in ${m.nextBill.days}d`}` : "No bills due"}
        pct={spent / Math.max(1, m.dailyBudget)}
        back={{
          value: (
            <>
              {left < 0 ? "−" : ""}
              {CURRENCY}
              <CountUp value={Math.abs(left)} />
            </>
          ),
          unit: `of ${CURRENCY}${Math.round(m.dailyBudget)}`,
          sub: `Spent ${CURRENCY}${spent.toFixed(2)} today`,
          pct: spent / Math.max(1, m.dailyBudget),
        }}
      />

      <Tile
        onOpen={() => go(p.nextTrip ? "plans" : "family")}
        label="Coming up, open Plans"
        className="col-span-2 @xl:col-span-2 @4xl:col-span-1"
        icon={<Plane className="h-4 w-4" />}
        tone="coral"
        title="Coming up"
        value={p.nextTrip ? <><CountUp value={p.nextTrip.days} />d</> : "—"}
        unit={p.nextTrip ? `to ${p.nextTrip.name.replace(/ trip$/i, "")}` : ""}
        sub={f.nextBirthday ? <span className="inline-flex items-center gap-1"><Cake className="h-3 w-3" /> {f.nextBirthday.name} in {f.nextBirthday.days}d</span> : `Goals ${p.goalsPct}%`}
        pct={p.goalsPct / 100}
        pctLabel={`Goals ${p.goalsPct}%`}
        back={{
          value: p.nextTrip ? <><CountUp value={p.nextTrip.days} />d</> : "—",
          unit: p.nextTrip ? `to ${p.nextTrip.name.replace(/ trip$/i, "")}` : "No trip planned",
          sub: f.nextBirthday ? `${f.nextBirthday.name}'s birthday in ${f.nextBirthday.days}d` : `Goals ${p.goalsPct}%`,
          pct: p.goalsPct / 100,
        }}
      />
    </motion.div></div>
  );
}

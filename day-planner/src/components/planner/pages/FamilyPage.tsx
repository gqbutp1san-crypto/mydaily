"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BarChart3, Cake, Check, Disc3, Droplet, ListChecks, Phone, Plus, Trash2, Users } from "lucide-react";
import DayScene from "../DayScene";
import { CountUp, Tilt, burst } from "../motion";
import { Panel, PanelHead } from "../ui";
import { daysUntil, familyStore, familySummary, type Birthday, type FamilyState, type Item, type Person, type Plant, type Rota } from "../data/family";
import { TONE, uid, type Tone } from "../store";
import { Avatar } from "./parts";

const PHOTO_IDS = new Set(["maya", "arjun", "kiki", "rosa"]);
const FAMILY_PHOTO = (id: string) => `https://smartduke.studio/demo/day-planner/family/${id}.webp`;
const TONES: Tone[] = ["blue", "coral", "green", "violet", "sun", "sky", "pink", "ink"];
const PLANT_POTS: Record<Plant["kind"], string> = { monstera: "#e5486a", cactus: "#3451e8", fern: "#ffc53d", snake: "#7c5cff" };

/* ── Avatars ─────────────────────────────────────────────────────────────── */


function Photo({ p, size = 44, ring = false }: { p: Person; size?: number; ring?: boolean }) {
  const style: React.CSSProperties = { width: size, height: size, boxShadow: ring ? `0 0 0 2.5px #fff, 0 0 0 4.5px ${TONE[p.tone].ink}` : undefined };
  const src = p.photo ?? (PHOTO_IDS.has(p.id) ? FAMILY_PHOTO(p.id) : undefined);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={p.name} className="shrink-0 rounded-full object-cover" style={{ ...style, background: TONE[p.tone].soft }} draggable={false} />;
  }
  return <Avatar person={p} size={size} className="shrink-0" />;
}

function personOf(s: FamilyState, id: string) {
  return s.people.find((p) => p.id === id) ?? s.people[0];
}

/* ── The family + whose turn ─────────────────────────────────────────────── */

function RotaIcon({ icon }: { icon: Rota["icon"] }) {
  return (
    <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden>
      {icon === "car" && (
        <g>
          <path d="M5 18 L 8 11 Q 9 9 11 9 L 21 9 Q 23 9 24 11 L 27 18 Z" fill="#3451e8" />
          <rect x="3" y="17" width="26" height="7" rx="3" fill="#3451e8" />
          <rect x="10" y="11" width="5" height="5" rx="1" fill="#cfe6f5" />
          <rect x="17" y="11" width="5" height="5" rx="1" fill="#cfe6f5" />
          <circle cx="9" cy="25" r="3" fill="#2b2b33" />
          <circle cx="23" cy="25" r="3" fill="#2b2b33" />
        </g>
      )}
      {icon === "pan" && (
        <g>
          <ellipse cx="13" cy="18" rx="10" ry="7" fill="#2b2b33" />
          <ellipse cx="13" cy="17" rx="8" ry="5" fill="#ffd25e" />
          <circle cx="13" cy="17" r="2.5" fill="#ff8a65" />
          <rect x="22" y="16" width="9" height="3" rx="1.5" fill="#3a4370" />
        </g>
      )}
      {icon === "dish" && (
        <g>
          <circle cx="16" cy="17" r="11" fill="#e3f1ff" stroke="#1d8fe1" strokeWidth="2" />
          <circle cx="16" cy="17" r="6" fill="none" stroke="#1d8fe1" strokeWidth="1.5" opacity="0.5" />
          <circle cx="24" cy="8" r="3" fill="#ffffff" stroke="#5ec8ff" strokeWidth="1" />
          <circle cx="27" cy="13" r="2" fill="#ffffff" stroke="#5ec8ff" strokeWidth="1" />
        </g>
      )}
      {icon === "bin" && (
        <g>
          <rect x="8" y="10" width="16" height="18" rx="2" fill="#0e9f6e" />
          <rect x="6" y="7" width="20" height="4" rx="2" fill="#2fd39a" />
          <path d="M13 14 L 13 24 M 19 14 L 19 24" stroke="#ffffff" strokeWidth="1.5" opacity="0.6" />
        </g>
      )}
    </svg>
  );
}

function FamilyRota({ s }: { s: FamilyState }) {
  return (
    <Panel>
      <PanelHead icon={Users} tone="coral" title="The family" sub="Whose turn is it? Tap Pass when a job is done." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {s.people.map((p) => {
          const up = s.rota.filter((r) => r.order[r.turn] === p.id).length;
          const todo = s.chores.filter((c) => c.who === p.id && !c.done).length;
          return (
            <Tilt key={p.id} className="h-full rounded-2xl">
              <div className="flex h-full flex-col items-center rounded-2xl px-3 pt-4 pb-3 text-center" style={{ background: TONE[p.tone].soft }}>
                <div className="fm-floaty">
                  <Photo p={p} size={56} ring />
                </div>
                <p className="dl-display mt-3 text-[21px] leading-none">{p.name}</p>
                <p className="mt-1 text-[12px] text-[var(--dl-ink-3)]">{p.role}</p>
                <p className="mt-2.5 text-[11.5px] font-semibold tabular-nums" style={{ color: TONE[p.tone].ink }}>
                  {up} up · {todo} to do
                </p>
              </div>
            </Tilt>
          );
        })}
      </div>

      <p className="mt-6 mb-2 text-[11px] font-semibold tracking-[0.14em] text-[var(--dl-ink-3)] uppercase">Whose turn</p>
      <div className="divide-y divide-[var(--dl-line)]">
        {s.rota.map((r) => {
          const up = personOf(s, r.order[r.turn]);
          const next = personOf(s, r.order[(r.turn + 1) % r.order.length]);
          return (
            <div key={r.id} className="flex min-h-[60px] items-center gap-3 py-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--dl-surface-2)]">
                <RotaIcon icon={r.icon} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold">{r.job}</p>
                <p className="truncate text-[12px] text-[var(--dl-ink-3)]">then {next.name}</p>
              </div>
              <div className="relative h-11 w-12 shrink-0 overflow-hidden sm:w-[100px]">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.div
                    key={up.id}
                    initial={{ x: 60, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: -60, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 380, damping: 28 }}
                    className="absolute inset-0 flex items-center justify-end gap-2 pr-1.5"
                  >
                    <span className="hidden truncate text-[12.5px] font-semibold sm:inline" style={{ color: TONE[up.tone].ink }}>
                      {up.name}
                    </span>
                    <Photo p={up} size={32} ring />
                  </motion.div>
                </AnimatePresence>
              </div>
              <button
                className="dl-btn dl-btn-ghost dl-btn-sm shrink-0"
                onClick={(e) => {
                  burst(e.clientX, e.clientY, { count: 8 });
                  familyStore.update((st) => ({
                    ...st,
                    rota: st.rota.map((x) => (x.id === r.id ? { ...x, turn: (x.turn + 1) % x.order.length } : x)),
                    week: { ...st.week, [up.id]: (st.week[up.id] ?? 0) + 1 },
                  }));
                }}
              >
                Pass <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* ── Birthdays ───────────────────────────────────────────────────────────── */

function CakeArt({ lit, candles = 5, tone }: { lit: number; candles?: number; tone: string }) {
  return (
    <svg viewBox="0 0 120 100" className="h-[92px] w-[110px]" aria-hidden>
      <ellipse cx="60" cy="92" rx="52" ry="6" fill="#0e1530" opacity="0.08" />
      <rect x="14" y="60" width="92" height="30" rx="8" fill="#fff4f7" />
      <path d="M14 66 q 11.5 10 23 0 t 23 0 t 23 0 t 23 0 L 106 60 L 14 60 Z" fill={tone} />
      <rect x="24" y="40" width="72" height="22" rx="7" fill="#ffffff" />
      <path d="M24 46 q 9 8 18 0 t 18 0 t 18 0 t 18 0 L 96 40 L 24 40 Z" fill="#ffd25e" />
      {[20, 38, 56, 74, 92].map((x, i) => (
        <circle key={i} cx={x + 6} cy={78} r="2.4" fill={["#3451e8", "#0e9f6e", "#ffc53d", "#7c5cff", "#1d8fe1"][i]} />
      ))}
      {Array.from({ length: candles }, (_, i) => {
        const x = 34 + (52 / Math.max(1, candles - 1)) * i;
        return (
          <g key={i}>
            <rect x={x - 2.5} y="22" width="5" height="18" rx="2" fill={["#3451e8", "#e5486a", "#0e9f6e", "#7c5cff", "#1d8fe1"][i % 5]} />
            <rect x={x - 2.5} y="26" width="5" height="2" fill="#fff" opacity="0.7" />
            <rect x={x - 2.5} y="32" width="5" height="2" fill="#fff" opacity="0.7" />
            <path d={`M${x} 21 L ${x} 18`} stroke="#3b4466" strokeWidth="1" />
            {i < lit && (
              <g className="fm-flame" style={{ transformOrigin: `${x}px 18px`, animationDelay: `${0.13 * i}s` }}>
                <ellipse cx={x} cy="12" rx="5" ry="8" fill="#ffd977" opacity="0.45" />
                <path d={`M${x} 4 C ${x + 4} 10, ${x + 3.5} 16, ${x} 17 C ${x - 3.5} 16, ${x - 4} 10, ${x} 4 Z`} fill="#ffb02e" />
                <path d={`M${x} 9 C ${x + 2} 12, ${x + 1.8} 15, ${x} 16 C ${x - 1.8} 15, ${x - 2} 12, ${x} 9 Z`} fill="#fff3c4" />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

const GIFT_IDEAS: Record<string, string[]> = {
  Ana: ["Ceramics class voucher", "Book a table at Lumen", "Card from Kiki"],
  Kiki: ["Swim goggles", "Paint set", "Cinema trip"],
  Rosa: ["Photo album", "Garden gloves", "Sunday lunch"],
};

function GiftIdeas({ name, tone, days }: { name: string; tone: Tone; days: number }) {
  const ideas = GIFT_IDEAS[name] ?? ["Card", "Flowers", "Call on the day"];
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <div className="mt-auto pt-5">
      <div className="rounded-2xl p-4" style={{ background: TONE[tone].soft }}>
        <p className="flex items-center justify-between text-[12px] font-semibold" style={{ color: TONE[tone].ink }}>
          <span>Gift ideas for {name}</span>
          <span className="tabular-nums">
            {picked.length}/{ideas.length} · {days}d
          </span>
        </p>
        <div className="mt-2 space-y-1">
          {ideas.map((idea) => {
            const on = picked.includes(idea);
            return (
              <button
                key={idea}
                onClick={(e) => {
                  setPicked(on ? picked.filter((x) => x !== idea) : [...picked, idea]);
                  if (!on) burst(e.clientX, e.clientY, { count: 8 });
                }}
                className="flex w-full items-center gap-2.5 rounded-lg py-1 text-left text-[13px]"
              >
                <span
                  className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px]"
                  style={{ borderColor: on ? TONE[tone].ink : "var(--dl-line-2)", background: on ? TONE[tone].ink : "var(--dl-surface)" }}
                >
                  {on && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                </span>
                <span className={on ? "text-[var(--dl-ink-3)] line-through" : ""}>{idea}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BirthdayRow({ b }: { b: Birthday }) {
  const days = daysUntil(b.date);
  const [lit, setLit] = useState(0);
  const [hover, setHover] = useState(false);
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    if (!hover || reduce) return;
    const id = setInterval(() => setLit((n) => Math.min(5, n + 1)), 160);
    return () => clearInterval(id);
  }, [hover, reduce]);

  useEffect(() => {
    if (hover || lit === 0) return;
    const id = setTimeout(() => setLit(0), 1400);
    return () => clearTimeout(id);
  }, [hover, lit]);

  const [m, d] = b.date.split("-").map(Number);
  const when = new Date(2000, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <motion.button
      whileHover={{ y: -3 }}
      onHoverStart={() => {
        setHover(true);
        if (reduce) setLit(5);
      }}
      onHoverEnd={() => setHover(false)}
      onClick={(e) => {
        setLit(5);
        burst(e.clientX, e.clientY, { count: days === 0 ? 24 : 12, word: days === 0 ? `Happy birthday, ${b.name}!` : `${days} sleeps to go` });
      }}
      className="flex w-full items-center gap-3 py-2.5 text-left"
      aria-label={`${b.name}'s birthday in ${days} days. Light the candles`}
    >
      <CakeArt lit={lit} tone={TONE[b.tone].ink} />
      <div className="min-w-0 flex-1">
        <p className="dl-display text-[21px] leading-none">{b.name}</p>
        <p className="mt-1 text-[12.5px] text-[var(--dl-ink-2)]">
          {when}
          {b.age ? ` · turns ${b.age}` : ""}
        </p>
      </div>
      <div className="text-right">
        <p className="dl-display text-[30px] leading-none" style={{ color: TONE[b.tone].ink }}>
          {days === 0 ? "🎉" : <CountUp value={days} />}
        </p>
        <p className="text-[11px] font-semibold text-[var(--dl-ink-3)]">{days === 0 ? "today" : days === 1 ? "day" : "days"}</p>
      </div>
    </motion.button>
  );
}

function Birthdays({ s }: { s: FamilyState }) {
  const sorted = [...s.birthdays].sort((a, b) => daysUntil(a.date) - daysUntil(b.date));
  return (
    <Panel>
      <PanelHead icon={Cake} tone="pink" title="Birthdays" sub="Hover a cake to light it. Tap to count the sleeps." />
      <div className="divide-y divide-[var(--dl-line)]">
        {sorted.map((b) => (
          <BirthdayRow key={b.id} b={b} />
        ))}
      </div>
      <GiftIdeas name={sorted[0].name} tone={sorted[0].tone} days={daysUntil(sorted[0].date)} />
    </Panel>
  );
}

/* ── Shared lists: chores and groceries on one card with tabs ─────────────── */

function SharedLists({ s }: { s: FamilyState }) {
  const [tab, setTab] = useState<"chores" | "groceries">("chores");
  const [text, setText] = useState("");
  const [who, setWho] = useState(s.people[0].id);
  const list = s[tab];
  const left = list.filter((i) => !i.done).length;
  const patch = (fn: (items: Item[]) => Item[]) => familyStore.update((st) => ({ ...st, [tab]: fn(st[tab]) }));

  return (
    <Panel>
      <PanelHead
        icon={ListChecks}
        tone="sun"
        title="Shared lists"
        sub={left ? `${left} left on the ${tab} list` : "All done. Nice teamwork."}
        right={
          <div className="flex rounded-full border p-1" style={{ borderColor: "var(--dl-line)", background: "var(--dl-surface-2)" }} role="tablist">
            {(["chores", "groceries"] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className="relative h-7 rounded-full px-3 text-[12px] font-semibold capitalize" style={{ color: tab === t ? "#fff" : "var(--dl-ink-2)" }}>
                {tab === t && <motion.span layoutId="dl-fam-tab" className="absolute inset-0 rounded-full" style={{ background: "var(--dl-primary)" }} transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <span className="relative">{t}</span>
              </button>
            ))}
          </div>
        }
      />

      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          patch((items) => [{ id: uid(), text: text.trim(), who, done: false }, ...items]);
          setText("");
        }}
      >
        <button
          type="button"
          onClick={() => setWho(s.people[(s.people.findIndex((p) => p.id === who) + 1) % s.people.length].id)}
          className="shrink-0 rounded-full transition-transform hover:scale-110"
          title={`For ${personOf(s, who).name}. Tap to change`}
          aria-label={`Assigned to ${personOf(s, who).name}. Change person`}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={who} initial={{ rotate: -90, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} exit={{ scale: 0.4, opacity: 0 }} className="block">
              <Photo p={personOf(s, who)} size={38} ring />
            </motion.span>
          </AnimatePresence>
        </button>
        <input className="dl-input min-w-0 flex-1" placeholder={tab === "chores" ? "Add a chore…" : "Add to the shopping list…"} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Add to ${tab}`} />
        <button className="dl-btn dl-btn-primary w-10 px-0" disabled={!text.trim()} aria-label="Add">
          <Plus className="h-4 w-4" />
        </button>
      </form>

      <div className="mt-3 divide-y divide-[var(--dl-line)]">
        <AnimatePresence initial={false}>
          {[...list]
            .sort((a, b) => Number(a.done) - Number(b.done))
            .map((it) => {
              const p = personOf(s, it.who);
              return (
                <motion.div key={it.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="group flex min-h-[52px] items-center gap-3 py-2">
                  <button
                    className="dl-check"
                    data-on={it.done}
                    onClick={(e) => {
                      if (!it.done) {
                        const r = e.currentTarget.getBoundingClientRect();
                        burst(r.left + r.width / 2, r.top + r.height / 2, { word: "Done!" });
                      }
                      familyStore.update((st) => ({
                        ...st,
                        [tab]: st[tab].map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)),
                        week: tab === "chores" ? { ...st.week, [it.who]: Math.max(0, (st.week[it.who] ?? 0) + (it.done ? -1 : 1)) } : st.week,
                      }));
                    }}
                    aria-label={it.done ? "Mark not done" : "Mark done"}
                  >
                    {it.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </button>
                  <p className={`min-w-0 flex-1 truncate text-[14px] font-medium ${it.done ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{it.text}</p>
                  {it.from === "meals" && (
                    <a href="#health" className="dl-chip dl-chip-grey shrink-0 !text-[11px] hover:text-[var(--dl-primary)]" title="Added by the meal plan in Health">
                      Meal plan ↗
                    </a>
                  )}
                  <span className="hidden text-[11.5px] font-semibold sm:inline" style={{ color: TONE[p.tone].ink }}>
                    {p.name}
                  </span>
                  <Photo p={p} size={26} />
                  <button
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--dl-ink-3)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white hover:text-[var(--dl-coral)] focus:opacity-100"
                    onClick={() => patch((items) => items.filter((x) => x.id !== it.id))}
                    aria-label="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              );
            })}
        </AnimatePresence>
      </div>
    </Panel>
  );
}

/* ── Keep in touch: bubbles grow the longer it has been ───────────────────── */

function KeepInTouch({ s }: { s: FamilyState }) {
  const sorted = [...s.friends].sort((a, b) => b.last / b.every - a.last / a.every);
  const overdue = sorted.filter((f) => f.last > f.every).length;
  return (
    <Panel>
      <PanelHead icon={Phone} tone="green" title="Keep in touch" sub={`Bubbles grow the longer it's been. ${overdue ? `${overdue} would love a call.` : "All caught up."}`} />
      <div className="flex flex-1 flex-wrap content-center items-center justify-center gap-3 py-5">
        {sorted.map((f) => {
          const size = Math.round(68 + 30 * Math.min(2.2, f.last / f.every));
          const late = f.last > f.every;
          return (
            <motion.button
              key={f.id}
              layout
              animate={{ width: size, height: size }}
              whileHover={{ scale: 1.08, rotate: -3 }}
              whileTap={{ scale: 0.85 }}
              transition={{ type: "spring", stiffness: 300, damping: 14 }}
              onClick={(e) => {
                if (f.last === 0) return;
                burst(e.clientX, e.clientY, { count: 12, word: `Called ${f.name}` });
                familyStore.update((st) => ({ ...st, friends: st.friends.map((x) => (x.id === f.id ? { ...x, last: 0 } : x)) }));
              }}
              className={`relative flex shrink-0 flex-col items-center justify-center rounded-full text-white ${late ? "fm-pulse" : ""}`}
              style={{ background: TONE[f.tone].bg }}
              title={f.last ? `Tap when you've called ${f.name}` : `Called ${f.name} today`}
              aria-label={`${f.name}, ${f.last} days since a call. Mark as called`}
            >
              <span className="pointer-events-none absolute top-[12%] left-[22%] h-[22%] w-[30%] rounded-full bg-white/30" aria-hidden />
              <span className="relative px-1 text-center text-[12.5px] leading-tight font-semibold">{f.name}</span>
              <span className="relative text-[11px] text-white/85">{f.last === 0 ? "today ✓" : `${f.last} days`}</span>
            </motion.button>
          );
        })}
      </div>
      <button
        className="dl-btn dl-btn-ghost dl-btn-sm self-center"
        onClick={() => familyStore.update((st) => ({ ...st, friends: st.friends.map((f) => ({ ...f, last: f.last + 3 })) }))}
        title="Demo: move time forward three days"
      >
        Skip 3 days ahead
      </button>
    </Panel>
  );
}

/* ── Plants: tap a pot to water it ───────────────────────────────────────── */

function PlantArt({ kind, thirst, watering }: { kind: Plant["kind"]; thirst: number; watering: boolean }) {
  const droop = Math.max(0, Math.min(1, thirst - 0.6));
  const f = droop > 0.5 ? "#8fae6e" : "#4e9a5a";
  const g = droop > 0.5 ? "#a3bd7f" : "#6fb56f";
  return (
    <svg viewBox="0 0 120 140" className="h-[130px] w-[112px]" aria-hidden>
      <ellipse cx="60" cy="134" rx="34" ry="5" fill="#0e1530" opacity="0.08" />
      <g className="fm-leaves" style={{ transformOrigin: "60px 96px", transform: `rotate(${14 * droop}deg) scaleY(${1 - 0.18 * droop})`, filter: `saturate(${1 - 0.5 * droop})` }}>
        {kind === "monstera" && (
          <g>
            <path d="M60 96 C 58 70, 40 56, 26 54" stroke={f} strokeWidth="3" fill="none" />
            <path d="M60 96 C 62 66, 80 50, 96 50" stroke={f} strokeWidth="3" fill="none" />
            <path d="M60 96 C 60 70, 60 50, 58 34" stroke={f} strokeWidth="3" fill="none" />
            <path d="M26 54 C 8 50, 6 30, 22 26 C 34 22, 44 40, 26 54 Z" fill={f} />
            <path d="M96 50 C 112 44, 114 24, 98 22 C 84 20, 78 40, 96 50 Z" fill={g} />
            <path d="M58 34 C 40 30, 42 8, 58 6 C 74 8, 76 30, 58 34 Z" fill={f} />
            <path d="M20 38 L 28 40 M 100 34 L 92 38 M 52 18 L 58 22 M 64 18 L 58 22" stroke="#ffffff" strokeWidth="2" opacity="0.5" />
          </g>
        )}
        {kind === "cactus" && (
          <g>
            <rect x="48" y="34" width="24" height="64" rx="12" fill={f} />
            <path d="M48 64 C 34 64, 32 54, 32 44 C 32 38, 40 38, 40 44 L 40 56 L 48 56" fill={g} />
            <path d="M72 58 C 86 58, 88 48, 88 40 C 88 34, 80 34, 80 40 L 80 50 L 72 50" fill={g} />
            {[40, 52, 64, 76, 88].map((y) => (
              <g key={y} stroke="#ffffff" strokeWidth="1.2" opacity="0.7">
                <path d={`M54 ${y} l -3 -2 M66 ${y + 4} l 3 -2`} />
              </g>
            ))}
            <circle cx="60" cy="32" r="5" fill="#f0607e" />
          </g>
        )}
        {kind === "fern" && (
          <g>
            {[-50, -28, -8, 12, 32, 52].map((a, i) => (
              <g key={i} transform={`rotate(${a} 60 96)`}>
                <path d="M60 96 C 60 70, 62 50, 60 28" stroke={f} strokeWidth="2.5" fill="none" />
                {[0, 1, 2, 3, 4, 5].map((k) => (
                  <ellipse key={k} cx={k % 2 ? 66 : 54} cy={40 + 9 * k} rx="6" ry="3" fill={k % 2 ? g : f} transform={`rotate(${k % 2 ? 25 : -25} ${k % 2 ? 66 : 54} ${40 + 9 * k})`} />
                ))}
              </g>
            ))}
          </g>
        )}
        {kind === "snake" && (
          <g>
            {([[44, 22, -6], [56, 10, -2], [68, 16, 4], [78, 30, 9], [38, 36, -10]] as const).map(([x, top, r], i) => (
              <g key={i} transform={`rotate(${r} ${x} 96)`}>
                <path d={`M${x - 6} 96 C ${x - 8} 70, ${x - 4} ${top + 10}, ${x} ${top} C ${x + 4} ${top + 10}, ${x + 8} 70, ${x + 6} 96 Z`} fill={i % 2 ? g : f} />
                <path d={`M${x} ${top + 14} L ${x} 92`} stroke="#d8e9a8" strokeWidth="1.5" opacity="0.7" />
              </g>
            ))}
          </g>
        )}
      </g>
      <path d="M34 96 L 86 96 L 80 132 Q 79 134 76 134 L 44 134 Q 41 134 40 132 Z" fill={PLANT_POTS[kind]} />
      <rect x="30" y="92" width="60" height="10" rx="4" fill={PLANT_POTS[kind]} />
      <rect x="30" y="92" width="60" height="4" rx="2" fill="#ffffff" opacity="0.25" />
      <path d="M46 108 L 44 126" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.3" />
      <ellipse cx="60" cy="94" rx="27" ry="3" fill={thirst >= 1 ? "#a58a6a" : "#5d4634"} />
      {watering && (
        <g>
          {[44, 54, 64, 74].map((x, i) => (
            <path key={i} className="fm-drop" style={{ animationDelay: `${0.12 * i}s` }} d={`M${x} 0 C ${x + 4} 6, ${x + 4} 10, ${x} 11 C ${x - 4} 10, ${x - 4} 6, ${x} 0 Z`} fill="#5ec8ff" />
          ))}
        </g>
      )}
    </svg>
  );
}

function Plants({ s }: { s: FamilyState }) {
  const [watering, setWatering] = useState<string | null>(null);
  const thirsty = s.plants.filter((p) => p.since >= p.every).length;
  return (
    <Panel>
      <PanelHead
        icon={Disc3}
        tone="green"
        title="Plants"
        sub={thirsty ? `${thirsty} thirsty. Tap a pot to water it.` : "Everyone's had a drink."}
        right={
          <button className="dl-btn dl-btn-ghost dl-btn-sm" onClick={() => familyStore.update((st) => ({ ...st, plants: st.plants.map((p) => ({ ...p, since: p.since + 2 })) }))} title="Demo: two days pass">
            Two days pass
          </button>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {s.plants.map((p) => {
          const ratio = p.since / p.every;
          const left = p.every - p.since;
          const fill = Math.max(0, 1 - ratio);
          const x = s.plants.indexOf(p);
          return (
            <motion.button
              key={p.id}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.96 }}
              onClick={(e) => {
                const px = e.clientX;
                const py = e.clientY;
                setWatering(p.id);
                setTimeout(() => {
                  familyStore.update((st) => ({ ...st, plants: st.plants.map((q) => (q.id === p.id ? { ...q, since: 0 } : q)) }));
                  burst(px, py, { count: 10, word: ratio >= 1 ? `${p.name} says thanks` : "Glug glug" });
                }, 650);
                setTimeout(() => setWatering(null), 1300);
              }}
              className="flex flex-col items-center rounded-[22px] px-2 pt-3 pb-3 text-center transition-colors"
              style={{ background: ratio >= 1 ? "var(--dl-thirsty)" : "var(--dl-surface-2)" }}
              aria-label={`Water ${p.name}`}
            >
              <div className="fm-sway" style={{ animationDelay: `${0.4 * p.id.length}s` }}>
                <PlantArt kind={p.kind} thirst={ratio} watering={watering === p.id} />
              </div>
              <p className="dl-display mt-1 text-[21px] leading-none">{p.name}</p>
              <p className="mt-1 text-[11.5px] font-semibold" style={{ color: ratio >= 1 ? "var(--dl-coral)" : "var(--dl-ink-3)" }}>
                {ratio >= 1 ? "Thirsty!" : left === 1 ? "Water tomorrow" : `Water in ${left} days`}
              </p>
              <div className="mt-2 h-1.5 w-[80%] overflow-hidden rounded-full bg-[var(--dl-line)]">
                <motion.div className="h-full rounded-full" animate={{ width: `${100 * fill}%` }} transition={{ duration: 0.8 }} style={{ background: "linear-gradient(90deg, #5ec8ff, #1d8fe1)" }} />
              </div>
              <span className="mt-1.5 flex items-center gap-1 text-[10.5px] text-[var(--dl-ink-3)]">
                <Droplet className="h-3 w-3" /> every {p.every} days
              </span>
              <span className="sr-only">{x}</span>
            </motion.button>
          );
        })}
      </div>
    </Panel>
  );
}

/* ── Who helped most ─────────────────────────────────────────────────────── */

function WhoHelpedMost({ s }: { s: FamilyState }) {
  const [hover, setHover] = useState<string | null>(null);
  const top = Math.max(8, ...Object.values(s.week));
  const total = Object.values(s.week).reduce((a, b) => a + b, 0);
  const leader = [...s.people].sort((a, b) => (s.week[b.id] ?? 0) - (s.week[a.id] ?? 0))[0];
  return (
    <Panel>
      <PanelHead
        icon={BarChart3}
        tone="blue"
        title="Who helped most"
        sub={
          <>
            <span className="font-semibold" style={{ color: TONE[leader.tone].ink }}>
              {leader.name}
            </span>{" "}
            is leading this week
          </>
        }
        right={
          <span className="text-[12.5px] font-semibold text-[var(--dl-ink-2)] tabular-nums">
            <CountUp value={total} /> jobs
          </span>
        }
      />
      <div className="mt-auto pt-6">
        <div className="relative flex h-[160px] items-end gap-3 sm:gap-4">
          <div className="pointer-events-none absolute right-0 left-0 border-t border-dashed" style={{ bottom: `${(6 / top) * 100}%`, borderColor: "#c9d0e6" }}>
            <span className="absolute -top-2.5 right-0 pl-1 text-[10.5px] font-semibold text-[var(--dl-ink-3)]" style={{ background: "var(--dl-surface)" }}>
              goal 6
            </span>
          </div>
          {s.people.map((p, i) => {
            const n = s.week[p.id] ?? 0;
            const on = hover === p.id;
            return (
              <div key={p.id} className="relative flex h-full min-w-0 flex-1 items-end justify-center" onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}>
                <AnimatePresence>
                  {on && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6 }}
                      className="absolute z-10 rounded-lg px-2 py-1 text-[11.5px] font-semibold whitespace-nowrap text-white"
                      style={{ bottom: `calc(${(n / top) * 100}% + 8px)`, background: "var(--dl-solid)" }}
                    >
                      {p.name} · {n} jobs
                    </motion.div>
                  )}
                </AnimatePresence>
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(4, (n / top) * 100)}%` }}
                  transition={{ duration: 0.9, delay: 0.1 + 0.08 * i, ease: [0.22, 1, 0.36, 1] }}
                  className="relative w-full max-w-[64px] overflow-hidden rounded-t-[16px] rounded-b-[6px]"
                  style={{ background: TONE[p.tone].bg, filter: hover && !on ? "saturate(0.4) opacity(0.6)" : undefined, transition: "filter 0.25s" }}
                >
                  <span className="pointer-events-none absolute -top-4 -right-4 h-10 w-10 rounded-full bg-white/20" aria-hidden />
                  <span className="dl-display absolute inset-x-0 top-2 text-center text-[22px] text-white">{n}</span>
                </motion.div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex gap-3 sm:gap-4">
          {s.people.map((p) => (
            <div key={p.id} className="flex min-w-0 flex-1 flex-col items-center gap-1" onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}>
              <motion.div animate={{ scale: hover === p.id ? 1.15 : 1, y: hover === p.id ? -2 : 0 }}>
                <Photo p={p} size={36} ring={hover === p.id} />
              </motion.div>
              <span className="max-w-full truncate text-[11.5px] font-semibold text-[var(--dl-ink-2)]">{p.name}</span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

/* ── Chore wheel ─────────────────────────────────────────────────────────── */

function ChoreWheel({ s }: { s: FamilyState }) {
  const count = s.wheel.length;
  const step = 360 / count;
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ chore: string; who: string } | null>(null);
  const pending = useRef<{ chore: string; who: string } | null>(null);
  const spinningRef = useRef(false);
  const reduce = useReducedMotion();
  const R = 100;
  const pt = (deg: number, r = R) => [110 + r * Math.sin((deg * Math.PI) / 180), 110 - r * Math.cos((deg * Math.PI) / 180)] as const;

  const spin = () => {
    if (spinningRef.current) return;
    const b = Math.floor(Math.random() * count);
    const who = s.people[Math.floor(Math.random() * s.people.length)].id;
    pending.current = { chore: s.wheel[b], who };
    const cur = ((rotation % 360) + 360) % 360;
    setResult(null);
    spinningRef.current = true;
    setSpinning(true);
    setRotation(rotation + 1800 + ((((360 - (b * step + step / 2) + 360) % 360) - cur + 360) % 360));
  };

  return (
    <Panel>
      <PanelHead icon={Disc3} tone="violet" title="Chore wheel" sub="Nobody wants the bathroom. Let the wheel decide." />
      <div className="relative mx-auto mt-4 w-full max-w-[240px]">
        <svg viewBox="0 0 30 26" className="absolute top-[-6px] left-1/2 z-10 h-[24px] w-[28px] -translate-x-1/2 drop-shadow" aria-hidden>
          <path d="M3 2 L 27 2 L 15 24 Z" fill="var(--dl-ink)" />
        </svg>
        <motion.svg
          viewBox="0 0 220 220"
          className="block w-full"
          animate={{ rotate: rotation }}
          transition={reduce ? { duration: 0 } : { duration: 3.4, ease: [0.12, 0.85, 0.2, 1] }}
          onAnimationComplete={() => {
            if (!spinningRef.current) return;
            spinningRef.current = false;
            setSpinning(false);
            setResult(pending.current);
            const hub = document.getElementById("dl-wheel-hub")?.getBoundingClientRect();
            if (hub) burst(hub.left + hub.width / 2, hub.top, { count: 16 });
          }}
          aria-hidden
        >
          <circle cx="110" cy="110" r="108" fill="var(--dl-surface)" stroke="var(--dl-line)" strokeWidth="2" />
          {s.wheel.map((label, i) => {
            const [x1, y1] = pt(i * step);
            const [x2, y2] = pt((i + 1) * step);
            const [tx, ty] = pt(i * step + step / 2, 64);
            return (
              <g key={label}>
                <path d={`M110 110 L ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2} Z`} fill={TONE[TONES[i % 8]].ink} opacity={i % 2 ? 0.88 : 1} />
                <text
                  x={tx}
                  y={ty}
                  fill="var(--dl-surface)"
                  fontSize="10"
                  fontWeight="700"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${i * step + step / 2} ${tx} ${ty})`}
                  style={{ fontFamily: "var(--font-dl)" }}
                >
                  {label}
                </text>
              </g>
            );
          })}
          {Array.from({ length: count }, (_, i) => {
            const [cx, cy] = pt(i * step, 103);
            return <circle key={i} cx={cx} cy={cy} r="3" fill="var(--dl-surface)" />;
          })}
        </motion.svg>
        <button
          id="dl-wheel-hub"
          onClick={spin}
          disabled={spinning}
          className="absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[13px] font-bold text-white shadow-lg transition-transform hover:scale-110 active:scale-95"
          style={{ background: "var(--dl-ai)" }}
        >
          {spinning ? "…" : "Spin"}
        </button>
      </div>
      <div className="mt-4 min-h-[64px]">
        <AnimatePresence mode="wait">
          {result ? (
            <motion.div
              key={result.chore + result.who}
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-3 rounded-2xl p-3"
              style={{ background: "var(--dl-primary-soft)" }}
            >
              <Photo p={personOf(s, result.who)} size={36} />
              <p className="min-w-0 flex-1 text-[13.5px] leading-snug">
                <span className="font-semibold">{result.chore}</span> goes to <span className="font-semibold">{personOf(s, result.who).name}</span>
              </p>
              <button
                className="dl-btn dl-btn-primary dl-btn-sm"
                onClick={(e) => {
                  burst(e.clientX, e.clientY, { word: "Added!" });
                  familyStore.update((st) => ({ ...st, chores: [{ id: uid(), text: result.chore, who: result.who, done: false }, ...st.chores] }));
                  setResult(null);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </motion.div>
          ) : (
            <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pt-3 text-center text-[12.5px] text-[var(--dl-ink-3)]">
              {spinning ? "Round and round it goes…" : `${count} chores on the wheel`}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </Panel>
  );
}

/* ── The page ────────────────────────────────────────────────────────────── */

function FamilyView({ s }: { s: FamilyState }) {
  const next = familySummary(s).nextBirthday;
  return (
    <div className="space-y-5 pb-6">
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather="clear" className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="dl-display flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <span>Family</span>
            </h1>
            {next && (
              <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
                {next.name}&apos;s birthday is {next.days === 0 ? "today" : next.days === 1 ? "tomorrow" : `in ${next.days} days`}
              </p>
            )}
          </div>
          <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
            <div className="flex -space-x-3">
              {s.people.map((p) => (
                <motion.div key={p.id} whileHover={{ y: -6, zIndex: 5 }} className="relative">
                  <Photo p={p} size={50} ring />
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <FamilyRota s={s} />
        <Birthdays s={s} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <SharedLists s={s} />
        <KeepInTouch s={s} />
      </div>
      <Plants s={s} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <WhoHelpedMost s={s} />
        <ChoreWheel s={s} />
      </div>
    </div>
  );
}

export default function FamilyPage() {
  const s = familyStore.use();
  if (!s) return null;
  return <FamilyView s={s} />;
}


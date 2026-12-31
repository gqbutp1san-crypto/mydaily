"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ChartLine, ChevronLeft, ChevronRight, Flame, Flower2, Grid3x3, Heart, PenLine, Plus, Search, Trash2 } from "lucide-react";
import DayScene from "../DayScene";
import { CountUp, burst, cheer } from "../motion";
import { Panel, PanelHead } from "../ui";
import { MOOD_COLOR, MOOD_SOFT, MOOD_WORDS, iso, journalStore, journalSummary, type JournalState } from "../data/journal";
import { update, uid, useDay } from "../store";

const HEAD_PILL = "flex h-11 items-center justify-center gap-2 rounded-full bg-[#0b1030]/35 px-4 text-[14px] font-semibold whitespace-nowrap text-white backdrop-blur-md";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FLOWER_COLORS = ["#ff8fa6", "#9a7dff", "#ffd25e", "#5ec8ff", "#ff9ccf", "#2fd39a", "#ff8a65"];
const PAPER = "jr-paper";
const MARGIN = "jr-margin";

/** "Monday 28 December" for a YYYY-MM-DD key. */
const longDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
/** "28 Nov" for a YYYY-MM-DD key. */
const shortDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const addDays = (key: string, days: number) => {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + days);
  return iso(d);
};

/** Letters fade in one by one after a gratitude line is saved. */
function TypedText({ text, delay }: { text: string; delay: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <>{text}</>;
  return (
    <>
      {text.split("").map((ch, i) => (
        <motion.span key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delay + 0.018 * i, duration: 0.2 }}>
          {ch}
        </motion.span>
      ))}
    </>
  );
}

/* ── Three good things: a little paper note with three lines ──────────────── */

function GoodThings({ j, date, setDate, todayKey, mood }: { j: JournalState; date: string; setDate: (d: string) => void; todayKey: string; mood: number | null }) {
  const isToday = date === todayKey;
  const log = j.days[date];
  const [draft, setDraft] = useState(["", "", ""]);
  const [editing, setEditing] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [dir, setDir] = useState(1);
  const lines = log?.grat.filter((l) => l.trim()) ?? [];
  const showForm = isToday && (editing || lines.length === 0);
  const dayMood = log?.mood ?? (isToday ? mood : null);

  const go = (step: number) => {
    const next = addDays(date, step);
    if (next > todayKey) return;
    setDir(step);
    setEditing(false);
    setDate(next);
  };

  return (
    <Panel>
      <PanelHead
        icon={Heart}
        tone="coral"
        title="Three good things"
        sub="A small daily habit that adds up"
        right={
          <div className="flex items-center gap-1">
            <button className="dl-btn dl-btn-ghost h-8 w-8 px-0" onClick={() => go(-1)} aria-label="Previous day">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button className="dl-btn dl-btn-ghost dl-btn-sm h-8 rounded-full" onClick={() => { setDir(1); setDate(todayKey); }} disabled={isToday}>
              Today
            </button>
            <button className="dl-btn dl-btn-ghost h-8 w-8 px-0" onClick={() => go(1)} disabled={isToday} aria-label="Next day">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        }
      />
      <div className="relative flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          <motion.div
            key={date}
            custom={dir}
            initial={{ x: 60 * dir, opacity: 0, rotate: 1.5 * dir }}
            animate={{ x: 0, opacity: 1, rotate: 0 }}
            exit={{ x: -60 * dir, opacity: 0, rotate: -1.5 * dir }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="relative rounded-[20px] border bg-white px-4 pt-3 pb-4 shadow-[0_10px_30px_-24px_rgba(14,21,48,0.5)]"
            style={{ borderColor: "var(--dl-line)" }}
          >
            <span className={MARGIN} aria-hidden />
            <div className="flex items-center justify-between gap-2 pl-8">
              <p className="dl-display text-[22px] leading-tight">{isToday ? "Today" : longDate(date)}</p>
              {dayMood ? (
                <span className="dl-chip" style={{ background: MOOD_SOFT[dayMood - 1], color: MOOD_COLOR[dayMood - 1] }}>
                  {MOOD_WORDS[dayMood - 1]}
                </span>
              ) : null}
            </div>
            {isToday && <p className="pl-8 text-[12px] text-[var(--dl-ink-3)]">{longDate(date)}</p>}

            {showForm ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const kept = draft.map((l) => l.trim()).filter(Boolean);
                  if (!kept.length) return;
                  journalStore.update((s) => ({
                    ...s,
                    days: { ...s.days, [date]: { mood: mood ?? s.days[date]?.mood ?? 3, grat: kept } },
                  }));
                  setEditing(false);
                  setFresh(`${date}:${kept.join("|")}`);
                  const r = e.currentTarget.getBoundingClientRect();
                  burst(r.left + r.width / 2, r.top + 40, { count: 16, word: cheer() });
                }}
                className={`${PAPER} mt-2 pl-8`}
              >
                {draft.map((v, i) => (
                  <div key={i} className="flex h-10 items-center gap-2">
                    <span className="dl-display w-4 text-[18px] text-[var(--dl-coral)]">{i + 1}</span>
                    <input
                      className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--dl-ink-3)]"
                      placeholder={["Something that made you smile…", "Someone you're glad for…", "A small win…"][i]}
                      value={v}
                      onChange={(e) => setDraft(draft.map((x, k) => (k === i ? e.target.value : x)))}
                      aria-label={`Good thing ${i + 1}`}
                    />
                  </div>
                ))}
                <div className="mt-3 flex justify-end gap-2">
                  {editing && (
                    <button type="button" className="dl-btn dl-btn-ghost dl-btn-sm" onClick={() => setEditing(false)}>
                      Cancel
                    </button>
                  )}
                  <button className="dl-btn dl-btn-primary" disabled={!draft.some((l) => l.trim())} style={{ background: "var(--dl-coral)", color: "var(--dl-on-tone)" }}>
                    <Heart className="h-4 w-4" /> Keep these
                  </button>
                </div>
              </form>
            ) : lines.length ? (
              <div className={`${PAPER} mt-2 pl-8`}>
                {lines.map((l, i) => (
                  <p key={i} className="flex h-10 items-center gap-2 text-[15px]">
                    <span className="dl-display w-4 text-[18px] text-[var(--dl-coral)]">{i + 1}</span>
                    <span className="min-w-0 truncate">
                      {fresh === `${date}:${lines.join("|")}` ? <TypedText text={l} delay={0.35 * i} /> : l}
                    </span>
                  </p>
                ))}
                {isToday && (
                  <div className="mt-3 flex justify-end">
                    <button
                      className="dl-btn dl-btn-ghost dl-btn-sm"
                      onClick={() => {
                        setDraft([0, 1, 2].map((i) => lines[i] ?? ""));
                        setEditing(true);
                      }}
                    >
                      <PenLine className="h-3.5 w-3.5" /> Edit
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className={`${PAPER} mt-2 flex h-[128px] items-center pl-8 text-[14px] text-[var(--dl-ink-3)]`}>Nothing written this day. That&apos;s allowed.</div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </Panel>
  );
}

/* ── Mood, last 30 days: one line with a dot for every day ────────────────── */

function MoodChart({ j, todayKey, mood, onPick }: { j: JournalState; todayKey: string; mood: number | null; onPick: (key: string) => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const days = useMemo(
    () =>
      Array.from({ length: 30 }, (_, i) => {
        const k = addDays(todayKey, i - 29);
        const v = k === todayKey ? (mood ?? j.days[k]?.mood ?? null) : (j.days[k]?.mood ?? null);
        return { k, v };
      }),
    [j.days, todayKey, mood],
  );
  const x = (i: number) => 8 + (i / 29) * 584;
  const y = (v: number) => 14 + ((5 - v) / 4) * 150;
  const pts = days.map((d, i) => (d.v ? ([x(i), y(d.v)] as const) : null)).filter((p): p is readonly [number, number] => p !== null);

  const line = (() => {
    if (pts.length < 2) return "";
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] ?? p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  })();
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]} 164 L${pts[0][0]} 164 Z` : "";
  const withMood = days.filter((d) => d.v);
  const avg = withMood.reduce((a, b) => a + (b.v ?? 0), 0) / Math.max(1, withMood.length);
  const good = withMood.filter((d) => (d.v ?? 0) >= 4).length;
  const active = hover !== null ? days[hover] : null;

  return (
    <Panel>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <PanelHead icon={ChartLine} tone="sky" title="Mood, last 30 days" sub="Hover the line. Tap a day to open it." className="mb-0 min-w-0 flex-1" />
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:w-[220px]">
          <div className="rounded-2xl bg-[var(--dl-surface-2)] p-3.5">
            <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--dl-ink-3)]">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--dl-tone-sky)" }} /> Average
            </p>
            <p className="dl-display mt-1 text-[26px] leading-none text-[var(--dl-ink)] tabular-nums">
              <CountUp value={avg} decimals={1} />
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--dl-surface-2)] p-3.5">
            <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--dl-ink-3)]">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--dl-tone-green)" }} /> Good days
            </p>
            <p className="dl-display mt-1 text-[26px] leading-none text-[var(--dl-ink)] tabular-nums">
              <CountUp value={good} />
            </p>
          </div>
        </div>
      </div>

      <div className="relative mt-5">
        <svg
          ref={svgRef}
          viewBox="0 0 600 190"
          className="block h-[190px] w-full cursor-crosshair touch-pan-y"
          preserveAspectRatio="none"
          onPointerMove={(e) => {
            const r = svgRef.current?.getBoundingClientRect();
            if (!r) return;
            const idx = Math.round(((((e.clientX - r.left) / r.width) * 600 - 8) / 584) * 29);
            setHover(Math.max(0, Math.min(29, idx)));
          }}
          onPointerLeave={() => setHover(null)}
          onClick={() => active && onPick(active.k)}
          role="img"
          aria-label={`Mood over the last 30 days, average ${avg.toFixed(1)} of 5`}
        >
          <defs>
            <linearGradient id="jr-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3451e8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#3451e8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="jr-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#3451e8" />
              <stop offset="60%" stopColor="#7c5cff" />
              <stop offset="100%" stopColor="#c55cf5" />
            </linearGradient>
          </defs>
          {[1, 2, 3, 4, 5].map((v) => (
            <line key={v} x1={8} x2={592} y1={y(v)} y2={y(v)} stroke="var(--dl-track)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          <motion.path d={area} fill="url(#jr-area)" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 1, delay: 0.6 }} />
          <motion.path
            d={line}
            fill="none"
            stroke="url(#jr-line)"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            initial={{ pathLength: 0 }}
            whileInView={{ pathLength: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          />
          {active && <line x1={x(hover as number)} x2={x(hover as number)} y1={8} y2={164} stroke="var(--dl-ink)" strokeOpacity="0.25" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
          {[0, 7, 14, 21, 29].map((i) => (
            <text key={i} x={x(i)} y={184} fontSize="11" fill="var(--dl-ink-3)" textAnchor={i === 0 ? "start" : i === 29 ? "end" : "middle"}>
              {i === 29 ? "Today" : shortDate(days[i].k)}
            </text>
          ))}
        </svg>
        {days.map((d, i) =>
          d.v ? (
            <span
              key={d.k}
              className="pointer-events-none absolute rounded-full border-2 border-white transition-transform duration-200"
              style={{
                left: `${(x(i) / 600) * 100}%`,
                top: `${y(d.v)}px`,
                width: 10,
                height: 10,
                marginLeft: -5,
                marginTop: -5,
                background: MOOD_COLOR[d.v - 1],
                transform: hover === i ? "scale(1.7)" : i === 29 ? "scale(1.3)" : "scale(0.85)",
                boxShadow: hover === i ? `0 0 0 4px ${MOOD_SOFT[d.v - 1]}` : undefined,
              }}
            />
          ) : null,
        )}
        <AnimatePresence>
          {active && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute top-0 z-10 rounded-xl bg-[var(--dl-solid)] px-3 py-2 text-[12px] whitespace-nowrap text-white shadow-lg"
              style={{ left: `${(x(hover as number) / 600) * 100}%`, transform: `translateX(${(hover as number) > 20 ? "-105%" : "8%"})` }}
            >
              <p className="font-semibold">{longDate(active.k)}</p>
              <p className="text-white/75">{active.v ? `Felt ${MOOD_WORDS[active.v - 1].toLowerCase()}` : "No check-in"}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Panel>
  );
}

/* ── Entries: write, search, tags ─────────────────────────────────────────── */

function Entries({ j, todayKey }: { j: JournalState; todayKey: string }) {
  const [q, setQ] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [mood, setMood] = useState(4);
  const [tags, setTags] = useState("");
  const [open, setOpen] = useState(false);
  const allTags = Array.from(new Set(j.entries.flatMap((e) => e.tags)));
  const rows = j.entries
    .filter((e) => {
      const needle = q.trim().toLowerCase().replace(/^#/, "");
      return !needle || [e.title, e.text, ...e.tags].some((x) => x.toLowerCase().includes(needle));
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Panel>
      <PanelHead
        icon={PenLine}
        tone="pink"
        title="Entries"
        sub={`${j.entries.length} entries · search by word or #tag`}
        right={
          <button className="dl-btn dl-btn-primary dl-btn-sm" onClick={() => setOpen(!open)}>
            <PenLine className="h-3.5 w-3.5" /> {open ? "Close" : "Write"}
          </button>
        }
      />
      <AnimatePresence initial={false}>
        {open && (
          <motion.form
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim() && !text.trim()) return;
              const entry = {
                id: uid(),
                date: todayKey,
                title: title.trim() || "Untitled",
                text: text.trim(),
                mood,
                tags: tags.split(",").map((t) => t.trim().replace(/^#/, "").toLowerCase()).filter(Boolean),
              };
              journalStore.update((s) => ({ ...s, entries: [entry, ...s.entries] }));
              setTitle("");
              setText("");
              setTags("");
              setOpen(false);
              const r = e.currentTarget.getBoundingClientRect();
              burst(r.left + r.width / 2, r.top + 20, { word: "Saved" });
            }}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-4 space-y-2 rounded-2xl border p-3" style={{ borderColor: "var(--dl-line)", background: "var(--dl-surface-2)" }}>
              <input className="dl-input" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Entry title" />
              <textarea className="dl-input" rows={3} placeholder="What happened, what you felt…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Entry text" />
              <div className="flex flex-wrap items-center gap-1.5">
                {MOOD_WORDS.map((w, i) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setMood(i + 1)}
                    className="dl-chip h-7 cursor-pointer px-2.5"
                    style={mood === i + 1 ? { background: MOOD_COLOR[i], color: "#fff" } : { background: MOOD_SOFT[i], color: MOOD_COLOR[i] }}
                    aria-pressed={mood === i + 1}
                  >
                    {w}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input className="dl-input h-9 text-[13px]" placeholder="Tags, comma separated" value={tags} onChange={(e) => setTags(e.target.value)} aria-label="Tags" />
                <button className="dl-btn dl-btn-primary h-9">Save</button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-[280px] md:shrink-0">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--dl-ink-3)]" />
          <input className="dl-input h-9 pl-9 text-[13.5px]" placeholder="Search entries or #tags" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search entries" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {allTags.map((t) => (
            <button
              key={t}
              className="dl-chip dl-chip-grey cursor-pointer"
              onClick={() => setQ(q === `#${t}` ? "" : `#${t}`)}
              style={q === `#${t}` ? { background: "var(--dl-primary)", color: "#fff" } : undefined}
            >
              #{t}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map((e, i) => (
            <motion.article
              key={e.id}
              layout
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
              whileHover={{ y: -2 }}
              className={`group relative flex gap-3 overflow-hidden rounded-2xl border bg-white p-4 transition-shadow ${i === 0 && rows.length % 2 === 1 ? "md:col-span-2" : ""} hover:shadow-[0_14px_30px_-22px_rgba(14,21,48,0.45)]`}
              style={{ borderColor: "var(--dl-line)" }}
            >
              <span className="w-1.5 shrink-0 rounded-full" style={{ background: MOOD_COLOR[e.mood - 1] }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="dl-display text-[19px] leading-tight">{e.title}</p>
                  <span className="shrink-0 text-[11.5px] font-semibold text-[var(--dl-ink-3)]">{shortDate(e.date)}</span>
                </div>
                {e.text && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[var(--dl-ink-2)]">{e.text}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="text-[12px] font-semibold" style={{ color: MOOD_COLOR[e.mood - 1] }}>
                    {MOOD_WORDS[e.mood - 1]}
                  </span>
                  {e.tags.map((t) => (
                    <span key={t} className="text-[12px] text-[var(--dl-ink-3)]">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
              <button
                className="absolute top-2 right-2 hidden h-7 w-7 items-center justify-center rounded-full bg-white text-[var(--dl-ink-3)] shadow-sm group-hover:flex hover:text-[var(--dl-coral)]"
                onClick={() => journalStore.update((s) => ({ ...s, entries: s.entries.filter((x) => x.id !== e.id) }))}
                aria-label="Delete entry"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </motion.article>
          ))}
        </AnimatePresence>
        {rows.length === 0 && <p className="py-6 text-center text-[13px] text-[var(--dl-ink-3)] md:col-span-2">No entries match “{q}”.</p>}
      </div>
    </Panel>
  );
}

/* ── Year in pixels: one square a day, coloured by mood ───────────────────── */

function YearInPixels({ j, todayKey, mood, onPick }: { j: JournalState; todayKey: string; mood: number | null; onPick: (key: string) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const shown = useInView(boxRef, { once: true, amount: 0.15 });
  const reduce = useReducedMotion();
  const [tip, setTip] = useState<{ k: string; x: number; y: number; pct: number } | null>(null);
  const year = Number(todayKey.slice(0, 4));
  const counts = [0, 0, 0, 0, 0];
  Object.entries(j.days).forEach(([k, d]) => {
    if (k.startsWith(String(year)) && d.mood >= 1 && d.mood <= 5) counts[d.mood - 1]++;
  });
  const logged = counts.reduce((a, b) => a + b, 0);
  const activeData = tip ? j.days[tip.k] : null;
  const value = tip ? (tip.k === todayKey ? (mood ?? activeData?.mood) : activeData?.mood) : undefined;

  return (
    <Panel>
      <PanelHead
        icon={Grid3x3}
        tone="violet"
        title={`${year} in pixels`}
        sub={
          <>
            <CountUp value={logged} /> days logged · one square a day, coloured by mood
          </>
        }
      />
      <div ref={boxRef} className="relative" onPointerLeave={() => setTip(null)}>
        <div className="grid gap-y-[3px]" style={{ gridTemplateColumns: "minmax(0,28px) minmax(0,1fr)" }}>
          {MONTHS.map((name, m) => {
            const len = new Date(year, m + 1, 0).getDate();
            return (
              <div key={name} className="contents">
                <span className="self-center text-[10.5px] font-semibold text-[var(--dl-ink-3)]">{name}</span>
                <div className="grid gap-[3px]" style={{ gridTemplateColumns: "repeat(31, minmax(0,1fr))" }}>
                  {Array.from({ length: 31 }, (_, d) => {
                    if (d >= len) return <span key={d} />;
                    const k = `${year}-${String(m + 1).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`;
                    const future = k > todayKey;
                    const mv = k === todayKey ? (mood ?? j.days[k]?.mood) : j.days[k]?.mood;
                    const delay = reduce ? 0 : (m + d) * 14;
                    return (
                      <button
                        key={d}
                        className="group relative aspect-square min-w-0 rounded-[3px] focus:outline-none sm:rounded-[4px]"
                        disabled={future}
                        style={{
                          opacity: +!!shown,
                          transform: shown ? "scale(1)" : "scale(0.2)",
                          transition: `opacity 0.35s ease ${delay}ms, transform 0.5s cubic-bezier(0.34,1.56,0.64,1) ${delay}ms`,
                        }}
                        onPointerEnter={(e) => {
                          const box = boxRef.current?.getBoundingClientRect();
                          const cell = e.currentTarget.getBoundingClientRect();
                          if (!box) return;
                          setTip({ k, x: cell.left - box.left + cell.width / 2, y: cell.top - box.top, pct: ((cell.left - box.left + cell.width / 2) / box.width) * 100 });
                        }}
                        onClick={() => !future && onPick(k)}
                        aria-label={`${longDate(k)}${mv ? `, ${MOOD_WORDS[mv - 1]}` : ""}`}
                      >
                        <span
                          className="absolute inset-0 rounded-[inherit] transition-transform duration-200 group-hover:z-10 group-hover:scale-[1.6] group-hover:shadow-md"
                          style={{
                            background: mv ? MOOD_COLOR[mv - 1] : future ? "transparent" : "var(--dl-track)",
                            border: future ? "1px dashed var(--dl-line-2)" : undefined,
                            outline: k === todayKey ? "2px solid var(--dl-ink)" : undefined,
                            outlineOffset: 1,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <AnimatePresence>
          {tip && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="pointer-events-none absolute z-20 w-[220px] rounded-2xl bg-[var(--dl-solid)] p-3 text-white shadow-xl"
              style={{ left: `clamp(110px, ${tip.pct}%, calc(100% - 110px))`, top: tip.y - 10, transform: "translate(-50%, -100%)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12.5px] font-semibold">{longDate(tip.k)}</p>
                {value ? <span className="h-3 w-3 rounded-[4px]" style={{ background: MOOD_COLOR[value - 1] }} /> : null}
              </div>
              <p className="mt-0.5 text-[11.5px] text-white/70">{value ? MOOD_WORDS[value - 1] : tip.k > todayKey ? "Still to come" : "No check-in"}</p>
              {activeData?.grat[0] && <p className="mt-1.5 text-[12px] leading-snug text-white/90">“{activeData.grat[0]}”</p>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--dl-line)] pt-4">
        {MOOD_WORDS.map((w, i) => (
          <span key={w} className="flex items-center gap-1.5 text-[12.5px] text-[var(--dl-ink-2)]">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: MOOD_COLOR[i] }} />
            {w}
            <span className="font-semibold text-[var(--dl-ink)] tabular-nums">{counts[i]}</span>
          </span>
        ))}
      </div>
    </Panel>
  );
}

/* ── Focus garden: each focus session plants a flower ────────────────────── */

function Flower({ x, y, h, color, i, today }: { x: number; y: number; h: number; color: string; i: number; today: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.g
      initial={!reduce ? { scaleY: 0, opacity: 0 } : undefined}
      whileInView={{ scaleY: 1, opacity: 1 }}
      viewport={{ once: true }}
      transition={{ type: "spring", stiffness: 160, damping: 12, delay: today ? 0.05 : 0.2 + 0.05 * i }}
      style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
    >
      <g className="jr-flower" style={{ animationDelay: `${-((i % 5) * 0.8)}s` }}>
        <path d={`M${x} ${y} C ${x - 4} ${y - 0.4 * h}, ${x + 4} ${y - 0.7 * h}, ${x} ${y - h}`} stroke="#4e8a5a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d={`M${x} ${y - 0.4 * h} q -10 -2 -12 -10 q 9 0 12 10`} fill="#5d9a64" />
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx={x} cy={y - h - 8} rx="6" ry="9.5" fill={color} transform={`rotate(${a} ${x} ${y - h})`} />
        ))}
        <circle cx={x} cy={y - h} r="5.5" fill="#ffc53d" stroke="var(--dl-surface)" strokeWidth="1.2" />
      </g>
    </motion.g>
  );
}

function FocusGarden({ j, todayIdx }: { j: JournalState; todayIdx: number }) {
  const day = useDay();
  const week = j.focusWeek.map((v, i) => (i === todayIdx ? (day?.focus.done ?? 0) : i < todayIdx ? v : 0));
  const total = week.reduce((a, b) => a + b, 0);
  const step = 520 / 7;
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <Panel>
      <PanelHead
        icon={Flower2}
        tone="green"
        title="Focus garden"
        sub={
          <>
            Each focus session plants a flower · <CountUp value={total} /> this week
          </>
        }
      />
      <div className="relative overflow-hidden rounded-[18px]" style={{ background: "linear-gradient(180deg, #e2f0f8 0%, #f3f9ee 60%)" }}>
        <svg viewBox="0 0 560 300" className="block h-auto w-full" aria-label={`${total} flowers in the garden this week`}>
          <circle cx="500" cy="46" r="26" fill="#ffe08a" />
          <circle cx="500" cy="46" r="48" fill="#fff4c2" opacity="0.5" />
          <path d="M0 170 C 120 140, 240 160, 330 154 S 500 136, 560 150 L560 300 L0 300 Z" fill="#bcd9c0" />
          <path d="M0 230 C 160 216, 400 222, 560 218 L560 300 L0 300 Z" fill="#8fbf8c" />
          <rect x="14" y="252" width="532" height="34" rx="17" fill="#a8775a" />
          <rect x="14" y="252" width="532" height="10" rx="5" fill="#8c5f46" />
          <g className="jr-butterfly">
            <ellipse className="jr-wing" cx="-5" cy="0" rx="6" ry="8" fill="#c55cf5" />
            <ellipse className="jr-wing" cx="-5" cy="0" rx="6" ry="8" fill="#ff9ccf" transform="scale(-1 1)" />
            <rect x="-1" y="-6" width="2" height="12" rx="1" fill="var(--dl-ink)" />
          </g>
          {week.map((n, dayIdx) =>
            Array.from({ length: n }, (_, k) => {
              const fx = 20 + step * dayIdx + step / 2 + (k % 2 ? 1 : -1) * ((k + 1) >> 1) * 13 * (k % 3 === 2 ? 0.6 : 1);
              return <Flower key={`${dayIdx}-${k}`} x={Math.max(26, Math.min(534, fx))} y={258} h={62 + ((7 * dayIdx + 13 * k) % 60)} color={FLOWER_COLORS[(dayIdx + k) % FLOWER_COLORS.length]} i={3 * dayIdx + k} today={dayIdx === todayIdx} />;
            }),
          )}
          {DAYS.map((d, i) => (
            <text key={d} x={20 + step * i + step / 2} y="278" fontSize="11" fontWeight="600" textAnchor="middle" fill={i === todayIdx ? "#fff" : "#f3e4da"}>
              {d}
            </text>
          ))}
        </svg>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
        <div className="flex gap-1.5">
          {week.map((n, i) => (
            <span
              key={i}
              className="flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-[11.5px] font-bold"
              style={{
                background: i === todayIdx ? "var(--dl-mint)" : n ? "var(--dl-mint-soft)" : "var(--dl-surface-2)",
                color: i === todayIdx ? "var(--dl-on-tone)" : n ? "var(--dl-mint)" : "var(--dl-ink-3)",
              }}
              title={`${DAYS[i]}: ${n}`}
            >
              {n}
            </span>
          ))}
        </div>
        <button
          ref={btnRef}
          className="dl-btn dl-btn-primary"
          style={{ background: "var(--dl-mint)", color: "var(--dl-on-tone)" }}
          onClick={() => {
            update((s) => ({ ...s, focus: { ...s.focus, done: s.focus.done + 1 } }));
            const r = btnRef.current?.getBoundingClientRect();
            if (r) burst(r.left + r.width / 2, r.top, { count: 14, word: "A new flower!" });
          }}
        >
          <Plus className="h-4 w-4" /> Plant a seed
        </button>
      </div>
    </Panel>
  );
}

/* ── The page ────────────────────────────────────────────────────────────── */

function JournalView({ j }: { j: JournalState }) {
  const day = useDay();
  const todayKey = iso(new Date());
  const [date, setDate] = useState(todayKey);
  const cardRef = useRef<HTMLDivElement>(null);
  const { streak } = journalSummary(j, new Date());
  const todayMood = day?.mood ?? null;
  const todayIdx = (new Date().getDay() + 6) % 7;

  const pick = (key: string) => {
    setDate(key);
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="space-y-5 pb-6">
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather="clear" className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="dl-display flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <span>Journal</span>
            </h1>
            <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
              {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>
          {streak > 0 && (
            <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
              <p className={HEAD_PILL}>
                <Flame className="h-[18px] w-[18px] text-[#ffb35c]" />
                <span>
                  <CountUp value={streak} /> {streak === 1 ? "day" : "days"} in a row
                </span>
              </p>
            </div>
          )}
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div ref={cardRef} className="min-w-0">
          <GoodThings j={j} date={date} setDate={setDate} todayKey={todayKey} mood={todayMood} />
        </div>
        <MoodChart j={j} todayKey={todayKey} mood={todayMood} onPick={pick} />
      </div>
      <Entries j={j} todayKey={todayKey} />
      <YearInPixels j={j} todayKey={todayKey} mood={todayMood} onPick={pick} />
      <FocusGarden j={j} todayIdx={todayIdx} />
    </div>
  );
}

export default function JournalPage() {
  const j = journalStore.use();
  if (!j) return null;
  return <JournalView j={j} />;
}


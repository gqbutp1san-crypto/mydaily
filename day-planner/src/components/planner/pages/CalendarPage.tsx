"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Plus, Sparkles, SquareCheckBig, Trash2, X } from "lucide-react";
import { Select } from "../ui";
import { KINDS, KIND_TONE, calendarStore, iso, type CalEvent, type Kind } from "../data/calendar";
import { plansStore } from "../data/plans";
import { familyStore } from "../data/family";
import { CURRENCY, moneyStore } from "../data/money";
import { TONE, fmt, getDay, uid, update as updateDay, useDay, type Tone } from "../store";
import { burst } from "../motion";
import DayScene from "../DayScene";
import { weeklyReview } from "../WeeklyReview";

/* ── Types ─────────────────────────────────────────────────────────────── */

/** One thing shown on the calendar: your events plus what other pages know. */
type CItem = {
  id: string;
  title: string;
  start?: number;
  end?: number;
  kind: Kind;
  tone: Tone;
  where?: string;
  own?: string; // Calendar event id
  task?: boolean;
  done?: boolean;
  block?: string; // Today's block id
  dayTask?: string; // Today's task id
  bill?: { id: string; month: string };
  source: string;
  go?: string;
};

/** A task without a date yet: today's later tasks, or the next step of a goal. */
type Loose = { id: string; title: string; kind: Kind; tone: Tone; task: true; dayTask?: string };

type DragItem = { item: CItem; from: string };
type DragState = DragItem | Loose;
type Mode = "month" | "week";
type SheetKind = "coming" | "loose" | null;
type QuickAt = { date: string; x: number; y: number; start?: number } | null;

/* ── Constants and date helpers ────────────────────────────────────────── */

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HEAD_BTN = "flex h-11 items-center justify-center gap-2 rounded-full bg-[#0b1030]/35 px-4 text-[14px] font-semibold whitespace-nowrap text-white backdrop-blur-md";
const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"] as const;
const TIMES = Array.from({ length: 69 }, (_, i) => 360 + 15 * i);
const TAG_KIND: Record<string, Kind> = { Work: "work", Money: "money", Health: "health", Home: "family", Life: "me" };

const parseDay = (key: string) => new Date(`${key}T12:00:00`);
const addDays = (d: Date, n: number) => {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
};
const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const longDate = (key: string) => parseDay(key).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const toneInk = (tone: Tone) => (TONE[tone].ink === TONE.ink.ink ? "var(--dl-slate)" : TONE[tone].ink);
const snap15 = (m: number) => 15 * Math.round(m / 15);

/** "Today", "Tomorrow", or a short date for anything further away. */
function whenLabel(key: string) {
  const b = Math.round((parseDay(key).getTime() - parseDay(iso(new Date())).getTime()) / 864e5);
  if (b === 0) return "Today";
  if (b === 1) return "Tomorrow";
  return parseDay(key).toLocaleDateString("en-GB", b < 7 && b > 0 ? { weekday: "long" } : { weekday: "short", day: "numeric", month: "short" });
}

/** Days that have something, tomorrow onward, for the Coming up sheets. */
function upcoming(items: (key: string) => CItem[], days: number) {
  const now = new Date();
  return Array.from({ length: days }, (_, i) => iso(addDays(now, i + 1)))
    .map((k) => ({ k, list: items(k) }))
    .filter((d) => d.list.length);
}

/* ── Drag state (HTML5 drag and pointer drag both use it) ──────────────── */

let dragValue: DragState | null = null;
const drag = {
  set(v: DragState | null) {
    dragValue = v;
  },
  get: () => dragValue,
};

function addEvent(ev: Omit<CalEvent, "id">) {
  calendarStore.update((s) => ({ ...s, events: [...s.events, { ...ev, id: uid() }] }));
}

/** Put a task that has no date on a day. Returns an undo function. */
function addLoose(a: Loose, key: string, start?: number): () => void {
  const dayState = getDay();
  const events = calendarStore.get().events;
  const id = uid();
  calendarStore.update((s) => ({
    ...s,
    events: [...s.events, { id, title: a.title, date: key, kind: a.kind, task: true, start, end: start != null ? start + 60 : undefined }],
  }));
  if (a.dayTask) updateDay((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== a.dayTask) }));
  return () => {
    calendarStore.update((s) => ({ ...s, events: events.length ? s.events.filter((e) => e.id !== id) : events }));
    const t = dayState?.tasks.find((x) => x.id === a.dayTask);
    if (t) updateDay((s) => ({ ...s, tasks: [...s.tasks, t] }));
  };
}

/** Move an item to another day, and to a new start time when one is given. */
function moveItem(a: CItem, fromKey: string, toKey: string, start?: number) {
  if (a.own) {
    const shift = Math.round((parseDay(toKey).getTime() - parseDay(fromKey).getTime()) / 864e5);
    calendarStore.update((s) => ({
      ...s,
      events: s.events.map((e) => {
        if (e.id !== a.own) return e;
        const date = iso(addDays(parseDay(e.date), shift));
        if (start == null) return { ...e, date };
        const len = (e.end ?? (e.start ?? start) + 60) - (e.start ?? start);
        return { ...e, date, start, end: start + len };
      }),
    }));
  } else if (a.block && start != null) {
    updateDay((s) => ({ ...s, blocks: s.blocks.map((b) => (b.id === a.block ? { ...b, start, end: start + (b.end - b.start) } : b)) }));
  }
}

function toggleItem(a: CItem) {
  if (a.dayTask) updateDay((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === a.dayTask ? { ...t, done: !t.done } : t)) }));
  if (a.bill) {
    const bill = a.bill;
    moneyStore.update((s) => ({ ...s, bills: s.bills.map((b) => (b.id === bill.id ? { ...b, paidMonth: b.paidMonth === bill.month ? null : bill.month } : b)) }));
  }
  if (a.own) calendarStore.update((s) => ({ ...s, events: s.events.map((e) => (e.id === a.own ? { ...e, done: !e.done } : e)) }));
}

/** Drop whatever is being dragged on a day (and maybe a time). */
function dropOn(key: string, start?: number) {
  const cur = drag.get();
  drag.set(null);
  if (!cur) return false;
  if ("item" in cur) {
    if ((cur.from === key && start == null) || (cur.item.block && cur.from !== key)) return false;
    moveItem(cur.item, cur.from, key, start ?? cur.item.start);
  } else {
    addLoose(cur, key, start);
  }
  return true;
}

/* ── Right-side sheet, shared by the calendar drawers ──────────────────── */

function Sheet({ open, label, width = 640, onClose, children }: { open: boolean; label: string; width?: number; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab" || !ref.current) return;
      const list = [...ref.current.querySelectorAll<HTMLElement>("button:not(:disabled),input,select,a[href]")];
      const first = list[0];
      const last = list[list.length - 1];
      const el = document.activeElement;
      if (e.shiftKey ? el === first || el === ref.current : el === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus({ preventScroll: true });
    };
  }, [open]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex justify-end bg-[#0e1530]/45 p-2 backdrop-blur-[3px] sm:p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.aside
            ref={ref}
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
            <button onClick={onClose} aria-label="Close" className="absolute top-5 right-5 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--dl-surface-2)] sm:top-7 sm:right-7">
              <X className="h-[18px] w-[18px]" />
            </button>
            <div className="@container px-5 pt-7 pb-10 sm:px-9 sm:pt-9">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function SheetHead({ title, sub, right }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) {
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

function SheetSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-9">
      <h3 className="mb-3 text-[15.5px]" style={{ fontFamily: "inherit", fontWeight: 600 }}>{title}</h3>
      {children}
    </section>
  );
}

/** The summary cards under the calendar. */
function SumCard({ title, open, onOpen, i = 0, className = "", style, children }: { title: string; open: string; onOpen: () => void; i?: number; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -40px" }} transition={{ type: "spring", stiffness: 130, damping: 20, delay: 0.07 * i }} className={`dl-sum group relative min-w-0 ${className}`}>
      <div className="dl-sum-in dl-card relative flex h-full flex-col overflow-hidden rounded-[28px] p-6" style={style}>
        <button onClick={onOpen} aria-label={open} className="absolute inset-0 z-[1] rounded-[28px]" />
        <div className="flex items-center justify-between text-[14.5px] font-semibold">
          <h3 style={{ fontFamily: "inherit", fontWeight: 600 }}>{title}</h3>
          <ArrowUpRight className="h-[18px] w-[18px] opacity-55 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
        </div>
        {children}
      </div>
    </motion.section>
  );
}

/* ── Time picker and event rows ────────────────────────────────────────── */

function TimeSelect({ value, onChange, className = "" }: { value?: number; onChange: (v: number | undefined) => void; className?: string }) {
  return (
    <Select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} aria-label="Time" className={className}>
      <option value="">All day</option>
      {value != null && !TIMES.includes(value) && <option value={value}>{fmt(value)}</option>}
      {TIMES.map((t) => (
        <option key={t} value={t}>{fmt(t)}</option>
      ))}
    </Select>
  );
}

/** One item in the day sheet: tick it, change it, remove it. */
function ItemRow({ it, onGone }: { it: CItem; onGone: (ev: CalEvent) => void }) {
  const [edit, setEdit] = useState(false);
  const own = it.own ? calendarStore.get().events.find((e) => e.id === it.own) : undefined;
  const patch = (p: Partial<CalEvent>) => calendarStore.update((s) => ({ ...s, events: s.events.map((e) => (e.id === it.own ? { ...e, ...p } : e)) }));
  const extra = [it.where, it.source === "Every week" && "every week"].filter(Boolean).join(", ");
  return (
    <motion.li layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-[18px] bg-[var(--dl-surface-2)]">
      <div className="flex min-h-[60px] items-center gap-3.5 px-4 py-2.5">
        {it.task ? (
          <button
            className="dl-check !h-6 !w-6 shrink-0"
            data-on={!!it.done}
            aria-label={`${it.done ? "Not done" : "Done"}: ${it.title}`}
            onClick={(b) => {
              if (!it.done) burst(b.clientX, b.clientY, { count: 8 });
              toggleItem(it);
            }}
          >
            {it.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
          </button>
        ) : (
          <i className="h-9 w-1 shrink-0 rounded-full" style={{ background: TONE[it.tone].bg }} />
        )}
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[15px] font-semibold ${it.done ? "text-[var(--dl-ink-2)] line-through" : ""}`}>{it.title}</span>
          {extra && <span className="block truncate text-[13px] text-[var(--dl-ink-2)]">{extra}</span>}
        </span>
        {it.start != null && (
          <span className="shrink-0 text-[14px] font-medium text-[var(--dl-ink-2)] tabular-nums">
            {fmt(it.start)}
            {it.end ? `–${fmt(it.end)}` : ""}
          </span>
        )}
        {own && (
          <button onClick={() => setEdit(!edit)} aria-expanded={edit} aria-label={`Change ${it.title}`} className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[var(--dl-surface)]">
            <ChevronDown className={`h-[18px] w-[18px] transition-transform ${edit ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>
      {edit && own && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
          <input type="date" aria-label="Date" value={own.date} onChange={(e) => e.target.value && patch({ date: e.target.value })} className="dl-input h-11 min-w-[150px] flex-1" />
          <TimeSelect
            value={own.start}
            onChange={(v) => patch({ start: v, end: v == null ? undefined : v + ((own.end ?? 60) - (own.start ?? 0) || 60) })}
            className="w-[112px]"
          />
          <button
            onClick={() => {
              calendarStore.update((s) => ({ ...s, events: s.events.filter((e) => e.id !== own.id) }));
              onGone(own);
            }}
            className="flex h-11 items-center gap-2 rounded-full px-3 text-[14px] font-semibold text-[var(--dl-coral)]"
          >
            <Trash2 className="h-4 w-4" /> Remove
          </button>
        </div>
      )}
    </motion.li>
  );
}

/** The big add form at the top of a day sheet. */
function DayAddForm({ date }: { date: string }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind>("me");
  const [start, setStart] = useState<number | undefined>(undefined);
  const [task, setTask] = useState(false);
  return (
    <form
      className="mb-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        addEvent({ title: title.trim(), date, kind, task, start, end: start != null ? start + 60 : undefined });
        const r = e.currentTarget.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + 20, { count: 10 });
        setTitle("");
        setStart(undefined);
      }}
    >
      <div className="flex gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="What to add" placeholder="Add something" className="dl-input !h-[52px] min-w-0 flex-1 !rounded-full !px-5 !text-[16px]" />
        <button aria-label="Add" disabled={!title.trim()} className="dl-btn dl-btn-primary !h-[52px] !w-[52px] shrink-0 !p-0">
          <Plus className="h-5 w-5" />
        </button>
      </div>
      {title && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex flex-wrap items-center gap-2">
          <TimeSelect value={start} onChange={setStart} className="w-[112px]" />
          {KINDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)} className="flex h-11 items-center gap-2 rounded-full px-3.5 text-[14px] font-semibold" style={{ background: kind === k.id ? TONE[k.tone].soft : "var(--dl-surface-2)" }}>
              <i className="h-2 w-2 rounded-full" style={{ background: toneInk(k.tone) }} />
              {k.label}
            </button>
          ))}
          <label className="flex h-11 cursor-pointer items-center gap-2 px-2 text-[14px] font-semibold">
            <input type="checkbox" checked={task} onChange={(e) => setTask(e.target.checked)} className="h-[18px] w-[18px] accent-[var(--dl-primary)]" />
            It&apos;s a task
          </label>
        </motion.div>
      )}
    </form>
  );
}

/* ── Day sheet ─────────────────────────────────────────────────────────── */

type Status = { text: string; undo: () => void } | null;

function DaySheet({ day, items, loose, onClose }: { day: string | null; items: (key: string) => CItem[]; loose: Loose[]; onClose: () => void }) {
  const [status, setStatus] = useState<Status>(null);
  const todayKey = iso(new Date());
  const list = day ? items(day) : [];
  const todos = list.filter((a) => a.task && a.start == null);
  const rest = list.filter((a) => !(a.task && a.start == null));
  const close = () => {
    setStatus(null);
    onClose();
  };
  const gone = (ev: CalEvent) =>
    setStatus({
      text: `${ev.title} removed.`,
      undo: () => calendarStore.update((s) => ({ ...s, events: [...s.events, ev] })),
    });
  return (
    <Sheet open={!!day} label="Day" width={580} onClose={close}>
      {day && (
        <>
          <SheetHead
            title={day === todayKey ? "Today" : parseDay(day).toLocaleDateString("en-GB", { weekday: "long" })}
            sub={parseDay(day).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
            right={
              day === todayKey && (
                <a href="#today" onClick={close} className="flex h-10 items-center gap-1.5 text-[14px] font-semibold text-[var(--dl-primary)]">
                  Open your day <ArrowUpRight className="h-4 w-4" />
                </a>
              )
            }
          />
          <DayAddForm key={day} date={day} />
          {status && (
            <p role="status" className="mb-5 flex min-h-12 items-center justify-between gap-3 rounded-[18px] bg-[var(--dl-primary-soft)] pr-2 pl-4 text-[14px] font-semibold">
              {status.text}
              <button
                onClick={() => {
                  status.undo();
                  setStatus(null);
                }}
                className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[var(--dl-primary)]"
              >
                <ArrowUpRight className="h-4 w-4" /> Undo
              </button>
            </p>
          )}
          {!list.length && <p className="py-4 text-[15px] text-[var(--dl-ink-2)]">Nothing planned. Keep it free, or add something.</p>}
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {rest.map((a) => (
                <ItemRow key={a.id} it={a} onGone={gone} />
              ))}
            </AnimatePresence>
          </ul>
          {!!todos.length && (
            <SheetSection title="To do">
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {todos.map((a) => (
                    <ItemRow key={a.id} it={a} onGone={gone} />
                  ))}
                </AnimatePresence>
              </ul>
            </SheetSection>
          )}
          {day > todayKey && !!loose.length && (
            <SheetSection title="Do one of these too?">
              <div className="flex flex-wrap gap-2">
                {loose.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      const undo = addLoose(c, day);
                      setStatus({ text: `${c.title} added.`, undo });
                    }}
                    className="flex min-h-11 items-center gap-2 rounded-full bg-[var(--dl-surface-2)] px-4 text-[14px] font-medium"
                  >
                    <Plus className="h-4 w-4 text-[var(--dl-primary)]" />
                    {c.title}
                  </button>
                ))}
              </div>
            </SheetSection>
          )}
        </>
      )}
    </Sheet>
  );
}

/* ── Coming up sheet ───────────────────────────────────────────────────── */

function ComingUpSheet({ open, items, onDay, onClose }: { open: boolean; items: (key: string) => CItem[]; onDay: (key: string) => void; onClose: () => void }) {
  return (
    <Sheet open={open} label="Coming up" width={580} onClose={onClose}>
      <SheetHead title="Coming up" sub="The next 30 days" />
      {open &&
        upcoming(items, 30).map(({ k, list }) => (
          <button key={k} onClick={() => onDay(k)} className="mb-2 flex w-full gap-5 rounded-[20px] bg-[var(--dl-surface-2)] px-5 py-4 text-left transition-transform hover:-translate-y-0.5">
            <span className="w-[108px] shrink-0 text-[15px] font-semibold">{whenLabel(k)}</span>
            <span className="min-w-0 flex-1 space-y-2">
              {list.map((it) => (
                <span key={it.id} className="flex items-center gap-2.5 text-[14.5px]">
                  <i className="h-4 w-[3px] shrink-0 rounded-full" style={{ background: TONE[it.tone].bg }} />
                  <span className={`min-w-0 flex-1 truncate ${it.done ? "line-through opacity-70" : ""}`}>{it.title}</span>
                  {it.start != null && <span className="text-[var(--dl-ink-2)] tabular-nums">{fmt(it.start)}</span>}
                </span>
              ))}
            </span>
          </button>
        ))}
    </Sheet>
  );
}

/* ── Needs a date sheet ────────────────────────────────────────────────── */

function LooseSheet({ open, loose, onClose }: { open: boolean; loose: Loose[]; onClose: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const now = new Date();
  const todayKey = iso(now);
  const wd = (now.getDay() + 6) % 7;
  const quick: [string, number][] = [
    ["Tomorrow", 1],
    ["Saturday", 5 - wd > 1 ? 5 - wd : 12 - wd],
    ["Next Monday", 7 - wd],
  ];
  const pick = (item: Loose, key: string) => {
    const undo = addLoose(item, key);
    setPicked(null);
    setStatus({ text: `${item.title}: ${whenLabel(key)}.`, undo });
  };
  const row = (item: Loose) => (
    <li key={item.id} className="rounded-[18px] bg-[var(--dl-surface-2)]">
      <button onClick={() => setPicked(picked === item.id ? null : item.id)} aria-expanded={picked === item.id} className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-[15px] font-semibold">
        <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TONE[item.tone].bg }} />
        <span className="min-w-0 flex-1">{item.title}</span>
        <span className="text-[14px] text-[var(--dl-primary)]">Pick a day</span>
      </button>
      {picked === item.id && (
        <div className="flex flex-wrap gap-2 px-4 pb-4">
          {quick
            .filter(([, off], i) => quick.findIndex(([, x]) => x === off) === i)
            .map(([label, off]) => (
              <button
                key={label}
                onClick={(e) => {
                  burst(e.clientX, e.clientY, { count: 8 });
                  pick(item, iso(addDays(now, off)));
                }}
                className="h-11 rounded-full bg-[var(--dl-surface)] px-4 text-[14px] font-semibold"
              >
                {label}
              </button>
            ))}
          <input type="date" aria-label="Another date" min={todayKey} onChange={(e) => e.target.value.startsWith("2") && pick(item, e.target.value)} className="dl-input h-11 min-w-[150px] flex-1" />
        </div>
      )}
    </li>
  );
  const dayTasks = loose.filter((a) => a.dayTask);
  const steps = loose.filter((a) => !a.dayTask);
  return (
    <Sheet
      open={open}
      label="Needs a date"
      width={580}
      onClose={() => {
        setStatus(null);
        onClose();
      }}
    >
      <SheetHead title="Needs a date" sub="Pick a day and it moves to your calendar" />
      {status && (
        <p role="status" className="mb-5 flex min-h-12 items-center justify-between gap-3 rounded-[18px] bg-[var(--dl-primary-soft)] pr-2 pl-4 text-[14px] font-semibold">
          {status.text}
          <button
            onClick={() => {
              status.undo();
              setStatus(null);
            }}
            className="flex h-10 items-center gap-1.5 rounded-full px-3 text-[var(--dl-primary)]"
          >
            <ArrowUpRight className="h-4 w-4" /> Undo
          </button>
        </p>
      )}
      {!loose.length && <p className="text-[15px] text-[var(--dl-ink-2)]">Everything has a date.</p>}
      {!!dayTasks.length && <ul className="space-y-2">{dayTasks.map(row)}</ul>}
      {!!steps.length && (
        <SheetSection title="Next steps for your goals">
          <ul className="space-y-2">{steps.map(row)}</ul>
        </SheetSection>
      )}
    </Sheet>
  );
}

/* ── Month view ────────────────────────────────────────────────────────── */

function MonthGrid({ month, sel, onOpen, items, show, dir, onQuick }: { month: Date; sel: string | null; onOpen: (key: string) => void; items: (key: string) => CItem[]; show: (it: CItem) => boolean; dir: number; onQuick: (key: string, x: number, y: number) => void }) {
  const todayKey = iso(new Date());
  const [hover, setHover] = useState<string | null>(null);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = startOfWeek(first);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const total = 7 * Math.ceil((((first.getDay() + 6) % 7) + daysInMonth) / 7);
  const cells = Array.from({ length: total }, (_, i) => addDays(start, i));
  const thisMonth = iso(first).slice(0, 7);

  return (
    <div className="overflow-hidden px-2 pb-2 sm:px-4 sm:pb-3">
      <div className="grid grid-cols-7 pt-4 pb-2">
        {DAYS.map((d) => (
          <p key={d} className="text-center text-[13px] font-medium text-[var(--dl-ink-2)] sm:px-2.5 sm:text-left">
            <span className="sm:hidden">{d[0]}</span>
            <span className="max-sm:hidden">{d}</span>
          </p>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={thisMonth} initial={{ opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 * dir }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} className="grid grid-cols-7">
          {cells.map((c) => {
            const key = iso(c);
            const isToday = key === todayKey;
            const inMonth = c.getMonth() === month.getMonth();
            const list = items(key).filter(show);
            const visible = isToday ? list.filter((a) => !a.block && !a.dayTask) : list;
            const plans = isToday ? list.filter((a) => a.block).length : 0;
            const limit = plans ? 1 : visible.length > 3 ? 2 : 3;
            const past = key < todayKey;
            return (
              <div
                key={key}
                role="button"
                tabIndex={0}
                data-day={key}
                onClick={() => onOpen(key)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onOpen(key);
                  }
                }}
                onDragOver={(e) => {
                  if (!drag.get()) return;
                  e.preventDefault();
                  if (hover !== key) setHover(key);
                }}
                onDragLeave={() => hover === key && setHover(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setHover(null);
                  if (dropOn(key)) burst(e.clientX, e.clientY, { count: 8 });
                }}
                aria-label={`${longDate(key)}, ${list.length} ${list.length === 1 ? "thing" : "things"}`}
                className={`group relative flex min-h-[62px] min-w-0 cursor-pointer flex-col items-center border-[var(--dl-line)] py-1.5 transition-colors outline-offset-[-3px] hover:bg-[var(--dl-surface-2)] sm:min-h-[112px] sm:items-stretch sm:px-2.5 sm:py-2.5 ${dir >= 7 ? "border-t" : ""}`}
                style={{ background: hover === key || sel === key ? "var(--dl-primary-soft)" : undefined, opacity: inMonth ? 1 : 0.4 }}
              >
                <span className="flex h-8 items-center justify-between">
                  <span className={`flex items-center justify-center text-[15px] font-semibold tabular-nums ${isToday ? "h-8 w-8 rounded-full bg-[var(--dl-primary)] text-white" : past ? "text-[var(--dl-ink-2)]" : ""}`}>{c.getDate()}</span>
                  <button
                    aria-label={`Add to ${longDate(key)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuick(key, e.clientX, e.clientY);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dl-primary)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--dl-primary-soft)] focus:opacity-100 max-sm:hidden"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </span>
                <span className="mt-1.5 flex gap-1 sm:hidden">
                  {visible.slice(0, 3).map((a) => (
                    <i key={a.id} className="h-1.5 w-1.5 rounded-full" style={{ background: toneInk(a.tone) }} />
                  ))}
                </span>
                <span className="mt-1.5 flex min-w-0 flex-col gap-1.5 max-sm:hidden">
                  {plans > 0 && <span className="text-[13px] font-semibold text-[var(--dl-primary)]">{plans} plans</span>}
                  {visible.slice(0, limit).map((a) => (
                    <span
                      key={a.id}
                      draggable={!!a.own}
                      data-ev={a.title}
                      onDragStart={(e) => {
                        e.stopPropagation();
                        e.dataTransfer.setData("text/plain", a.title);
                        e.dataTransfer.effectAllowed = "move";
                        drag.set({ item: a, from: key });
                      }}
                      onDragEnd={() => {
                        drag.set(null);
                        setHover(null);
                      }}
                      title={a.title}
                      className={`flex min-w-0 items-start gap-1.5 text-[12.5px] leading-[1.25] font-medium ${a.own ? "cursor-grab active:cursor-grabbing" : ""} ${a.done || past ? "text-[var(--dl-ink-2)]" : ""}`}
                    >
                      <i className="h-auto min-h-3.5 w-[3px] shrink-0 self-stretch rounded-full" style={{ background: TONE[a.tone].bg }} />
                      <span className={`min-w-0 ${visible.length + +(plans > 0 ? 1 : 0) < 3 ? "line-clamp-2" : "truncate"} ${a.done ? "line-through" : ""}`}>{a.title.split(" · ")[0]}</span>
                    </span>
                  ))}
                  {visible.length > limit && <span className="text-[12.5px] font-medium text-[var(--dl-ink-2)]">{visible.length - limit} more</span>}
                </span>
              </div>
            );
          })}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ── Quick add popover (week view, or "+" in month view) ───────────────── */

function QuickAdd({ at, onClose }: { at: NonNullable<QuickAt>; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [task, setTask] = useState(false);
  const [kind, setKind] = useState<Kind>("me");
  const [timeStr, setTimeStr] = useState(at.start != null ? fmt(at.start) : "");
  const ref = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const id = setTimeout(() => ref.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(id);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  if (typeof document === "undefined") return null;
  const x = Math.max(12, Math.min(at.x - 160, window.innerWidth - 320 - 12));
  const y = at.y + 340 > window.innerHeight ? Math.max(12, at.y - 330) : at.y + 12;
  return createPortal(
    <>
          <motion.div className="fixed inset-0 z-[58]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
          <motion.form
            role="dialog"
            aria-label="Quick add"
            initial={{ opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className="fixed z-[59] rounded-[22px] border bg-white p-4 shadow-[0_24px_60px_-20px_rgba(14,21,48,0.45)]"
            style={{ left: x, top: y, width: 320, borderColor: "var(--dl-line)" }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              const [h, m] = timeStr ? timeStr.split(":").map(Number) : [NaN, NaN];
              const start = Number.isFinite(h) ? 60 * h + m : undefined;
              addEvent({ title: title.trim(), date: at.date, kind, task, start, end: start != null ? start + 60 : undefined });
              const r = e.currentTarget.getBoundingClientRect();
              burst(r.left + r.width / 2, r.top + 20, { count: 10, word: task ? "Task added" : "Added" });
              onClose();
            }}
          >
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-semibold text-[var(--dl-ink-3)]">{longDate(at.date)}</p>
              <button type="button" onClick={onClose} aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[var(--dl-surface-2)]">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-[var(--dl-surface-2)] p-1">
              {[
                { v: false, l: "Event", I: CalendarPlus },
                { v: true, l: "Task", I: SquareCheckBig },
              ].map((t) => (
                <button key={t.l} type="button" onClick={() => setTask(t.v)} className="relative flex h-8 items-center justify-center gap-1.5 rounded-full text-[12.5px] font-semibold" style={{ color: task === t.v ? "var(--dl-ink)" : "var(--dl-ink-3)" }}>
                  {task === t.v && <motion.span layoutId="dl-qa-type" className="absolute inset-0 rounded-full bg-white shadow-sm" />}
                  <t.I className="relative h-3.5 w-3.5" />
                  <span className="relative">{t.l}</span>
                </button>
              ))}
            </div>
            <input ref={ref} className="dl-input mt-3 h-10 w-full" placeholder={task ? "What needs doing?" : "What's happening?"} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {KINDS.map((k) => (
                <button key={k.id} type="button" onClick={() => setKind(k.id)} aria-pressed={kind === k.id} className="flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold" style={{ borderColor: kind === k.id ? "transparent" : "var(--dl-line)", background: kind === k.id ? TONE[k.tone].soft : "var(--dl-surface)", color: kind === k.id ? toneInk(k.tone) : "var(--dl-ink-3)" }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: toneInk(k.tone) }} />
                  {k.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Select value={timeStr} onChange={(e) => setTimeStr(e.target.value)} aria-label="Time" className="w-[110px] shrink-0">
                <option value="">All day</option>
                {TIMES.map((t) => (
                  <option key={t} value={fmt(t)}>{fmt(t)}</option>
                ))}
              </Select>
              <button className="dl-btn dl-btn-primary h-9 flex-1" disabled={!title.trim()}>
                Add {task ? "task" : "event"}
              </button>
            </div>
          </motion.form>
    </>,
    document.body,
  );
}

/* ── Week view ─────────────────────────────────────────────────────────── */

type WeekDrag = { item: CItem; from: string; mode: "move" | "size"; x0: number; y0: number; dx: number; dy: number };

function WeekGrid({ sel, onOpen, items, show, minutes, onQuick }: { sel: string; onOpen: (key: string) => void; items: (key: string) => CItem[]; show: (it: CItem) => boolean; minutes: number; onQuick: (key: string, x: number, y: number, start?: number) => void }) {
  const todayKey = iso(new Date());
  const weekStart = startOfWeek(parseDay(sel));
  const keys = Array.from({ length: 7 }, (_, i) => iso(addDays(weekStart, i)));
  const [dragState, setDragState] = useState<WeekDrag | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const colW = () => {
    const col = gridRef.current?.children[1] as HTMLElement | undefined;
    return col ? col.getBoundingClientRect().width + 6 : 100;
  };
  const minutesAt = (clientY: number, col: HTMLElement) => Math.max(420, Math.min(1350, 420 + 30 * Math.floor(((clientY - col.getBoundingClientRect().top) / 46) * 2)));

  const finish = () => {
    if (!dragState) return;
    const d = dragState;
    const dt = snap15((d.dy / 46) * 60);
    const dd = d.item.block ? 0 : Math.round(d.dx / colW());
    if (d.mode === "move" && (dt || dd)) {
      const toKey = iso(addDays(parseDay(d.from), dd));
      const toStart = Math.max(420, Math.min(1380 - ((d.item.end ?? (d.item.start ?? 420) + 60) - (d.item.start ?? 420)), (d.item.start ?? 420) + dt));
      moveItem(d.item, d.from, toKey, toStart);
    } else if (d.mode === "size" && dt) {
      const end = Math.max((d.item.start ?? 420) + 15, (d.item.end ?? (d.item.start ?? 420) + 60) + dt);
      if (d.item.own) calendarStore.update((s) => ({ ...s, events: s.events.map((e) => (e.id === d.item.own ? { ...e, end } : e)) }));
      else if (d.item.block) updateDay((s) => ({ ...s, blocks: s.blocks.map((b) => (b.id === d.item.block ? { ...b, end } : b)) }));
    } else if (d.mode === "move") {
      onOpen(d.from);
    }
    setDragState(null);
  };

  return (
    <div className="dl-scroll dl-hscroll overflow-x-auto px-3 pt-3 pb-4 sm:px-5">
      <div className="min-w-[700px]">
        <div className="grid grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-1.5">
          <span />
          {keys.map((k, i) => {
            const d = parseDay(k);
            const isToday = k === todayKey;
            return (
              <button key={k} onClick={() => onOpen(k)} className="flex flex-col items-center rounded-xl py-1.5 hover:bg-[var(--dl-surface-2)]">
                <span className="text-[13px] font-medium text-[var(--dl-ink-2)]">{DAYS[i]}</span>
                <span className="mt-1 flex h-9 w-9 items-center justify-center rounded-full text-[17px] font-semibold" style={{ background: isToday ? "var(--dl-primary)" : undefined, color: isToday ? "#fff" : "var(--dl-ink)" }}>
                  {d.getDate()}
                </span>
              </button>
            );
          })}
          <span className="pt-2 text-[12px] text-[var(--dl-ink-2)]">All day</span>
          {keys.map((k) => (
            <div
              key={k}
              className="flex min-h-[30px] flex-col gap-[3px] rounded-lg p-1 transition-colors"
              style={{ background: hover === `all-${k}` ? "var(--dl-primary-soft)" : "var(--dl-surface-2)" }}
              onDragOver={(e) => {
                if (!drag.get()) return;
                e.preventDefault();
                setHover(`all-${k}`);
              }}
              onDragLeave={() => setHover(null)}
              onDrop={(e) => {
                e.preventDefault();
                setHover(null);
                if (dropOn(k)) burst(e.clientX, e.clientY, { count: 8 });
              }}
            >
              {items(k)
                .filter((a) => a.start == null && !a.dayTask && show(a))
                .map((c) => (
                  <span
                    key={c.id}
                    draggable={!!c.own}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", c.title);
                      drag.set({ item: c, from: k });
                    }}
                    onDragEnd={() => drag.set(null)}
                    className={`flex items-center gap-1 truncate rounded-[6px] px-1.5 py-1 text-[12px] font-medium ${c.own ? "cursor-grab" : ""}`}
                    style={{ background: TONE[c.tone].soft }}
                  >
                    {c.task && (
                      <button
                        aria-label={c.done ? "Mark not done" : "Mark done"}
                        onClick={() => toggleItem(c)}
                        className="flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border"
                        style={{ borderColor: toneInk(c.tone), background: c.done ? toneInk(c.tone) : "var(--dl-surface)" }}
                      >
                        {c.done && <Check className="h-2 w-2 text-white" strokeWidth={4} />}
                      </button>
                    )}
                    <span className={`truncate ${c.done ? "line-through opacity-60" : ""}`}>{c.title}</span>
                  </span>
                ))}
            </div>
          ))}
        </div>

        <div
          ref={gridRef}
          className="relative mt-2 grid grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-1.5 select-none"
          style={{ height: 736 }}
          onPointerMove={(e) => dragState && setDragState({ ...dragState, dx: e.clientX - dragState.x0, dy: e.clientY - dragState.y0 })}
          onPointerUp={finish}
          onPointerLeave={() => dragState && finish()}
        >
          <div className="relative">
            {Array.from({ length: 16 }, (_, i) => (
              <span key={i} className="absolute right-1 -translate-y-1/2 text-[12px] text-[var(--dl-ink-2)] tabular-nums" style={{ top: 46 * i }}>
                {String(7 + i).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {keys.map((k) => {
            const timed = items(k).filter((a) => a.start != null && show(a));
            // Lay overlapping items next to each other.
            const laid: { it: CItem; lane: number; of: number }[] = [...timed].sort((a, b) => (a.start ?? 0) - (b.start ?? 0)).map((it) => ({ it, lane: 0, of: 1 }));
            const endOf = (a: CItem) => a.end ?? (a.start ?? 0) + 60;
            for (let i = 0; i < laid.length; ) {
              let j = i;
              let maxEnd = 0;
              const lanes: number[] = [];
              for (; j < laid.length && (j === i || (laid[j].it.start ?? 0) < maxEnd); j++) {
                const free = lanes.findIndex((e) => e <= (laid[j].it.start ?? 0));
                const lane = free < 0 ? lanes.length : free;
                lanes[lane] = endOf(laid[j].it);
                laid[j].lane = lane;
                maxEnd = Math.max(maxEnd, endOf(laid[j].it));
              }
              for (; i < j; i++) laid[i].of = lanes.length;
            }
            return (
              <div
                key={k}
                className="relative cursor-copy rounded-lg transition-colors"
                style={{ background: hover === k ? "var(--dl-primary-soft)" : k === todayKey ? "var(--dl-surface-2)" : undefined }}
                onClick={(e) => {
                  if (e.target !== e.currentTarget) return;
                  onQuick(k, e.clientX, e.clientY, minutesAt(e.clientY, e.currentTarget));
                }}
                onDragOver={(e) => {
                  if (!drag.get()) return;
                  e.preventDefault();
                  setHover(k);
                }}
                onDragLeave={() => setHover(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setHover(null);
                  if (dropOn(k, minutesAt(e.clientY, e.currentTarget))) burst(e.clientX, e.clientY, { count: 8 });
                }}
                title="Click to add"
              >
                {Array.from({ length: 16 }, (_, i) => (
                  <span key={i} className="pointer-events-none absolute inset-x-0 border-t" style={{ top: 46 * i, borderColor: "var(--dl-track)" }} />
                ))}
                {laid.map(({ it: c, lane, of }, idx) => {
                  const active = dragState && dragState.item.id === c.id ? dragState : null;
                  const dt = active ? snap15((active.dy / 46) * 60) : 0;
                  const dd = active && active.mode === "move" && !c.block ? Math.round(active.dx / colW()) : 0;
                  const start = Math.max(c.start ?? 420, 420);
                  const end = Math.min(c.end ?? (c.start ?? 420) + 60, 1380);
                  if (end <= 420 || start >= 1380) return null;
                  const newStart = active && active.mode === "move" ? start + dt : start;
                  const newEnd = active && active.mode === "size" ? Math.max(start + 15, end + dt) : active ? end + dt : end;
                  const height = Math.max(20, ((newEnd - newStart) / 60) * 46 - 2);
                  const movable = !!c.own || !!c.block;
                  return (
                    <motion.div
                      key={c.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: active ? 0 : 0.03 * idx }}
                      onPointerDown={(e) => {
                        if (!movable) return;
                        e.preventDefault();
                        setDragState({ item: c, from: k, mode: (e.target as HTMLElement).dataset.handle ? "size" : "move", x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
                      }}
                      className={`absolute overflow-hidden rounded-[12px] px-2 py-1.5 text-[12px] leading-tight ${movable ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
                      style={{
                        top: ((newStart - 420) / 60) * 46,
                        height,
                        left: `calc(${(lane / of) * 100}% + 2px)`,
                        width: `calc(${100 / of}% - 4px)`,
                        background: TONE[c.tone].bg,
                        color: c.tone === "sun" ? "#3a2500" : "#fff",
                        zIndex: active ? 6 : 1,
                        transform: dd ? `translateX(${dd * colW()}px)` : undefined,
                        boxShadow: active ? "0 14px 30px -12px rgba(14,21,48,0.45)" : undefined,
                      }}
                      title={`${c.title} · ${fmt(c.start ?? 0)}${c.end ? `–${fmt(c.end)}` : ""}${movable ? " · drag to move" : ""}`}
                    >
                      <p className={`font-semibold ${height > 50 ? "line-clamp-2" : "truncate"} ${c.done ? "line-through opacity-80" : ""}`}>{c.title}</p>
                      {height > 42 && <p className="truncate tabular-nums">{active ? `${fmt(newStart)}–${fmt(newEnd)}` : fmt(c.start ?? 0)}</p>}
                      {movable && <span data-handle="1" className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" aria-hidden />}
                    </motion.div>
                  );
                })}
                {k === todayKey && minutes >= 420 && minutes <= 1380 && (
                  <span className="pointer-events-none absolute inset-x-0 z-[4] h-[2px] bg-[var(--dl-coral)]" style={{ top: ((minutes - 420) / 60) * 46 }}>
                    <span className="absolute -top-[4px] -left-[4px] h-2.5 w-2.5 rounded-full bg-[var(--dl-coral)]" />
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── The Calendar page ─────────────────────────────────────────────────── */

export default function CalendarPage() {
  const cal = calendarStore.use() ?? calendarStore.get();
  const plans = plansStore.use() ?? plansStore.get();
  const family = familyStore.use() ?? familyStore.get();
  const money = moneyStore.use() ?? moneyStore.get();
  const dayState = useDay();
  const todayKey = iso(new Date());

  /** Everything that belongs on one day, with its source. */
  const itemsFor = useMemo(() => {
    return (key: string): CItem[] => {
      const d = parseDay(key);
      const list: CItem[] = [];
      for (const e of cal.events) {
        if (e.date === key || (e.weekly && key >= e.date && parseDay(e.date).getDay() === d.getDay())) {
          list.push({
            id: `${e.id}-${key}`,
            title: e.title,
            start: e.start,
            end: e.end,
            kind: e.kind,
            tone: KIND_TONE[e.kind],
            where: e.where,
            own: e.id,
            task: e.task,
            done: e.done,
            source: e.task ? "Task" : e.weekly ? "Every week" : "Your event",
          });
        }
      }
      if (key === todayKey && dayState) {
        for (const b of dayState.blocks) {
          list.push({ id: `blk-${b.id}`, title: b.title, start: b.start, end: b.end, kind: "me", tone: b.tone, where: b.where, block: b.id, done: b.done, source: "Today's plan", go: "today" });
        }
        for (const t of dayState.tasks) {
          list.push({
            id: `dt-${t.id}`,
            title: t.title,
            kind: TAG_KIND[t.tag ?? ""] ?? "me",
            tone: t.tone,
            task: true,
            done: t.done,
            dayTask: t.id,
            source: t.top ? "Today's top three" : "Today's list",
            go: "today",
          });
        }
      }
      for (const t of plans.trips) {
        if (t.date === key) list.push({ id: `trip-${t.id}`, title: t.name, kind: "trip", tone: "coral", where: t.place, source: "Trip · Plans", go: "plans" });
      }
      for (const b of family.birthdays) {
        if (b.date === key.slice(5)) list.push({ id: `bd-${b.id}`, title: `${b.name}'s birthday${b.age ? ` · ${b.age}` : ""}`, kind: "family", tone: "pink", source: "Birthday · Family", go: "family" });
      }
      for (const b of money.bills) {
        if (b.day === d.getDate()) {
          const month = key.slice(0, 7);
          list.push({
            id: `bill-${b.id}`,
            title: `${b.name} · ${CURRENCY}${b.amount}`,
            kind: "money",
            tone: "sun",
            task: true,
            done: b.paidMonth === month,
            bill: { id: b.id, month },
            source: `${b.kind === "sub" ? "Subscription" : "Bill"} · Money`,
            go: "money",
          });
        }
      }
      list.sort((a, b) => (a.start ?? -1) - (b.start ?? -1));
      return list;
    };
  }, [cal, plans, family, money, dayState, todayKey]);

  /** Tasks with no date yet: today's later tasks and the next step of each goal. */
  const loose: Loose[] = useMemo(() => {
    const titles = new Set(cal.events.map((e) => e.title));
    return [
      ...(dayState?.tasks ?? [])
        .filter((t) => !t.done && !t.top)
        .map((t) => ({ id: `t-${t.id}`, title: t.title, kind: TAG_KIND[t.tag ?? ""] ?? ("me" as Kind), tone: t.tone, task: true as const, dayTask: t.id })),
      ...plans.goals.flatMap((g) =>
        g.milestones
          .filter((m) => !m.done)
          .slice(0, 1)
          .map((m) => ({ id: `g-${m.id}`, title: m.title, kind: "me" as Kind, tone: g.tone, task: true as const })),
      ),
    ].filter((x) => !titles.has(x.title));
  }, [cal, dayState, plans]);

  const now = new Date();
  const today = iso(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const [anchor, setAnchor] = useState(today);
  const [dir, setDir] = useState(1);
  const [mode, setMode] = useState<Mode>("month");
  const [hidden, setHidden] = useState<Set<Kind>>(new Set());
  const [quick, setQuick] = useState<QuickAt>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [panel, setPanel] = useState<SheetKind>(null);

  const show = (it: CItem) => !hidden.has(it.kind);
  const focus = parseDay(anchor);
  const monthStart = new Date(focus.getFullYear(), focus.getMonth(), 1);
  const weekFrom = startOfWeek(focus);
  const weekTo = addDays(weekFrom, 6);
  const step = (n: number) => {
    setDir(n);
    setAnchor(iso(mode === "month" ? new Date(focus.getFullYear(), focus.getMonth() + n, 1) : addDays(focus, 7 * n)));
  };
  const offPeriod = mode === "month" ? anchor.slice(0, 7) !== today.slice(0, 7) : iso(weekFrom) !== iso(startOfWeek(now));
  const title =
    mode === "month"
      ? monthStart.toLocaleDateString("en-GB", { month: "long" })
      : `${weekFrom.getDate()}${weekFrom.getMonth() === weekTo.getMonth() ? "" : ` ${weekFrom.toLocaleDateString("en-GB", { month: "short" })}`} – ${weekTo.getDate()} ${weekTo.toLocaleDateString("en-GB", { month: weekFrom.getMonth() === weekTo.getMonth() ? "long" : "short" })}`;
  const season = SEASONS[(mode === "month" ? monthStart : focus).getMonth()];
  const flat = upcoming(itemsFor, 30).flatMap(({ k, list }) => list.map((it) => ({ k, it })));
  const nextUp = flat.find((a) => !a.it.task);

  return (
    <div className="space-y-5 pb-6">
      {/* Header: the season as a painted banner, the month or week, and the controls */}
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather={season === "winter" ? "snow" : "clear"} className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={title} initial={{ opacity: 0, y: 16 * dir }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 * dir }} transition={{ duration: 0.18 }}>
                  {title}
                </motion.span>
              </AnimatePresence>
              {mode === "month" && <span className="text-[28px] sm:text-[34px]">{monthStart.getFullYear()}</span>}
            </h1>
            {nextUp && (
              <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
                {nextUp.it.title}, {whenLabel(nextUp.k).replace("Tomorrow", "tomorrow")}
                {nextUp.it.start != null ? ` at ${fmt(nextUp.it.start)}` : ""}
              </p>
            )}
          </div>
          <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
            <div className="dl-hscroll flex max-w-full overflow-x-auto rounded-full bg-[#0b1030]/35 p-1 backdrop-blur-md" role="radiogroup" aria-label="View">
              {(
                [
                  { id: "month", label: "Month" },
                  { id: "week", label: "Week" },
                ] as const
              ).map((t) => (
                <button key={t.id} role="radio" aria-checked={mode === t.id} onClick={() => setMode(t.id)} className="relative h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold max-sm:px-3.5" style={{ color: mode === t.id ? "#0e1530" : "#fff" }}>
                  {mode === t.id && <motion.span layoutId="dl-head-calendar" className="absolute inset-0 rounded-full" style={{ background: "#fff" }} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                  <span className="relative">{t.label}</span>
                </button>
              ))}
            </div>
            <button onClick={() => step(-1)} aria-label={`Previous ${mode}`} className={`${HEAD_BTN} w-11 !px-0`}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button onClick={() => step(1)} aria-label={`Next ${mode}`} className={`${HEAD_BTN} w-11 !px-0`}>
              <ChevronRight className="h-5 w-5" />
            </button>
            {offPeriod && (
              <button
                onClick={() => {
                  setDir(anchor < today ? 1 : -1);
                  setAnchor(today);
                }}
                className={HEAD_BTN}
              >
                Today
              </button>
            )}
          </div>
        </div>
      </header>

      {/* The calendar itself, with the kind filter along the bottom */}
      <section className="dl-card overflow-hidden rounded-[28px] pt-2">
        {mode === "month" ? (
          <MonthGrid month={monthStart} sel={openDay} onOpen={setOpenDay} items={itemsFor} show={show} dir={dir} onQuick={(date, x, y) => setQuick({ date, x, y })} />
        ) : (
          <WeekGrid sel={anchor} onOpen={setOpenDay} items={itemsFor} show={show} minutes={minutes} onQuick={(date, x, y, start) => setQuick({ date, x, y, start })} />
        )}
        <div className="flex flex-wrap gap-x-1 border-t border-[var(--dl-line)] px-3 py-2 sm:px-4" role="group" aria-label="Show or hide">
          {KINDS.map((k) => {
            const on = !hidden.has(k.id);
            return (
              <button
                key={k.id}
                aria-pressed={on}
                onClick={() =>
                  setHidden((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(k.id)) next.add(k.id);
                    return next;
                  })
                }
                className={`flex h-11 items-center gap-2 rounded-full px-3 text-[13.5px] font-medium hover:bg-[var(--dl-surface-2)] ${on ? "" : "text-[var(--dl-ink-2)] line-through"}`}
              >
                <i className="h-2.5 w-2.5 rounded-full" style={{ background: on ? TONE[k.tone].bg : "var(--dl-line-2)" }} />
                {k.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Three summary cards */}
      <div className="@container">
        <div className="grid gap-5 @2xl:grid-cols-2 @4xl:grid-cols-[1.15fr_1.15fr_.8fr]">
          <SumCard title="Coming up" open="Open what's coming up" onOpen={() => setPanel("coming")}>
            <ul className="mt-5 space-y-4">
              {flat.slice(0, 4).map(({ k, it }) => (
                <li key={it.id} className="flex items-center gap-3 text-[14.5px]">
                  <i className="h-9 w-1 shrink-0 rounded-full" style={{ background: TONE[it.tone].bg }} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{it.title}</span>
                    <span className="block text-[13px] text-[var(--dl-ink-2)]">
                      {whenLabel(k)}
                      {it.start != null ? `, ${fmt(it.start)}` : ""}
                    </span>
                  </span>
                </li>
              ))}
              {flat.length === 0 && <li className="text-[14px] text-[var(--dl-ink-2)]">Nothing in the next 30 days. Enjoy the quiet.</li>}
            </ul>
          </SumCard>

          <SumCard title="Needs a date" open="Open tasks that need a date" onOpen={() => setPanel("loose")} i={1}>
            <p className="dl-display mt-3 text-[34px] leading-none">{loose.length ? `${loose.length} ${loose.length === 1 ? "task" : "tasks"}` : "All sorted"}</p>
            <ul className="mt-5 space-y-2">
              {loose.slice(0, 3).map((a) => (
                <li
                  key={a.id}
                  draggable
                  onClick={() => setPanel("loose")}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", a.title);
                    e.dataTransfer.effectAllowed = "copyMove";
                    drag.set(a);
                  }}
                  onDragEnd={() => drag.set(null)}
                  data-loose={a.title}
                  title="Drag it onto a day"
                  className="tap relative z-[2] flex h-11 cursor-grab items-center gap-2.5 rounded-full bg-[var(--dl-surface-2)] px-4 text-[14px] font-medium active:cursor-grabbing"
                >
                  <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: TONE[a.tone].bg }} />
                  <span className="truncate">{a.title}</span>
                </li>
              ))}
            </ul>
          </SumCard>

          <SumCard title="Weekly review" open="Start your weekly review" onOpen={() => weeklyReview.open()} i={2} className="dl-light @2xl:col-span-2 @4xl:col-span-1" style={{ background: "linear-gradient(155deg,#5b6bff,#5a35c8)", color: "#fff", borderColor: "transparent" }}>
            <Sparkles className="mt-6 h-8 w-8" />
            <p className="dl-display mt-auto pt-6 text-[32px] leading-[1.05]" style={{ color: "#fff" }}>
              Look back, then plan ahead
            </p>
          </SumCard>
        </div>
      </div>

      <DaySheet day={openDay} items={itemsFor} loose={loose} onClose={() => setOpenDay(null)} />
      <ComingUpSheet
        open={panel === "coming"}
        items={itemsFor}
        onDay={(k) => {
          setPanel(null);
          setOpenDay(k);
        }}
        onClose={() => setPanel(null)}
      />
      <LooseSheet open={panel === "loose"} loose={loose} onClose={() => setPanel(null)} />
      {quick && <QuickAdd key={`${quick.date}-${quick.x}-${quick.y}-${quick.start ?? ""}`} at={quick} onClose={() => setQuick(null)} />}
    </div>
  );
}

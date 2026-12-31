"use client";

/**
 * The day planner: puts tasks on the clock, moves blocks around fixed ones,
 * shifts the day when you are running late, and turns a typed or spoken line
 * ("Gym at 5, buy milk") into blocks and tasks.
 *
 * Everything here reads and writes the day store (store.ts) and, for fixed
 * appointments, the calendar store (data/calendar.ts).
 */
import { KIND_TONE, calendarStore, iso, type CalEvent, type Kind } from "./data/calendar";
import { route, type Plan } from "./capture";
import { fmt, getDay, uid, update, type Block, type DayState, type Task, type Tone } from "./store";

/** Planning window: 08:00–21:00, same as the demo. */
export const WINDOW = { from: 8 * 60, until: 21 * 60 };
const DAY_END = 23 * 60;

const q = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m} min`);
const next15 = (m: number) => 15 * Math.ceil(m / 15);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/* ── Notice: what the planner just did, with Undo / Move to tomorrow ────── */

export interface PlanNote {
  text: string;
  undo?: () => void;
  action?: { label: string; run: () => void };
}
let notice: PlanNote | null = null;
let planning = false;
const subs = new Set<() => void>();
const emit = (n: PlanNote | null) => {
  notice = n;
  subs.forEach((f) => f());
};
export const dismissPlan = () => emit(null);
export const planStore = {
  subscribe: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
  get: () => notice,
  isPlanning: () => planning,
};

/** Snapshot the day and the calendar so a plan step can be undone. */
function snapshot() {
  const day = getDay();
  const cal = calendarStore.get();
  return () => {
    update(() => day);
    calendarStore.update(() => cal);
    emit(null);
  };
}

/* ── Blocks the board shows: your own plus today's calendar appointments ── */

export function eventsForToday(events: CalEvent[], now: Date): Block[] {
  const key = iso(now);
  const wd = now.getDay();
  return events
    .filter((e) => e.start != null && !e.done && (e.date === key || (e.weekly && e.date <= key && new Date(`${e.date}T12:00:00`).getDay() === wd)))
    .map((e) => ({
      id: `cal-${e.id}`,
      title: e.title,
      start: e.start!,
      end: e.end ?? e.start! + 60,
      tone: KIND_TONE[e.kind],
      where: e.where,
      locked: true,
    }));
}
export const todayEvents = () => eventsForToday(calendarStore.get().events, new Date());

/** Undone tasks that are not yet planned into a block. */
export function tasksToPlan(s: DayState): Task[] {
  const planned = new Set(s.blocks.flatMap((b) => b.tasks ?? []));
  return s.tasks.filter((t) => !t.done && !planned.has(t.id));
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && a.end > b.start;

/** First gap of `len` minutes at or after `from` that fits before `until`. */
export function nextFree(all: { start: number; end: number }[], len: number, from: number, until: number): number | null {
  let e = next15(from);
  for (const c of [...all].sort((a, b) => a.start - b.start)) {
    if (c.end <= e) continue;
    if (c.start - e >= len) break;
    e = Math.max(e, next15(c.end));
  }
  return e + len <= until ? e : null;
}

interface Group {
  title: string;
  len: number;
  tone: Tone;
  tasks: Task[];
}

/** Pack tasks into plan groups: quick jobs share one block, the rest go top-first. */
function pack(tasks: Task[]): Group[] {
  const quick = tasks.filter((t) => (t.mins ?? 30) <= 15);
  const grouped = quick.length > 1 ? quick : [];
  const rest: Group[] = tasks
    .filter((t) => !grouped.includes(t))
    .sort((a, b) => Number(b.top) - Number(a.top) || (b.mins ?? 30) - (a.mins ?? 30))
    .map((t) => ({ title: t.title, len: Math.max(30, next15(t.mins ?? 30)), tone: t.tone, tasks: [t] }));
  if (grouped.length) {
    rest.push({
      title: `${grouped.length} quick jobs`,
      len: Math.max(30, next15(grouped.reduce((n, t) => n + (t.mins ?? 15), 0))),
      tone: "violet",
      tasks: grouped,
    });
  }
  return rest;
}

function makeBlock(g: Group, start: number): Block {
  return {
    id: uid(),
    title: g.title,
    start,
    end: start + g.len,
    tone: g.tone,
    tasks: g.tasks.map((t) => t.id),
    notes: g.tasks.length === 1 ? g.tasks[0].notes : undefined,
    steps: g.tasks.length > 1 ? g.tasks.map((t) => ({ id: t.id, text: t.title, done: t.done })) : undefined,
  };
}

/**
 * Re-flow the day: fixed blocks (locked, done or already started), calendar
 * appointments and an optional extra block stay put; flexible blocks after
 * `now` slide around them in order. Blocks that no longer fit before 23:00
 * come back in `out` so they can move to tomorrow.
 */
function resolve(blocks: Block[], now: number, cal: Block[], movedId?: string, extra?: Block) {
  const fixed = (b: Block) => !!b.locked || !!b.done || b.start <= now || b.id.startsWith("cal-");
  const out = blocks.map((b) => ({ ...b }));
  const taken: { start: number; end: number }[] = [...cal, ...(extra ? [extra] : []), ...out.filter((b) => b.id !== movedId && fixed(b))];
  const dropped: Block[] = [];
  const moved: Block[] = [];
  const lead = out.find((b) => b.id === movedId);
  const rest = out.filter((b) => b.id !== movedId && !fixed(b)).sort((a, b) => a.start - b.start);
  for (const b of lead ? [lead, ...rest] : rest) {
    const len = b.end - b.start;
    const was = b.start;
    for (let hit = taken.find((t) => overlaps(t, b)); hit; hit = taken.find((t) => overlaps(t, b))) {
      b.start = next15(hit.end);
      b.end = b.start + len;
    }
    if (b.end > DAY_END) {
      b.start = was;
      b.end = was + len;
      dropped.push(b);
      continue;
    }
    if (b.start !== was) moved.push(b);
    taken.push(b);
  }
  return { blocks: out.filter((b) => !dropped.includes(b)).sort((a, b) => a.start - b.start), moved, out: dropped };
}

const kindOf = (tone: Tone): Kind => (Object.entries(KIND_TONE).find(([, v]) => v === tone)?.[0] as Kind | undefined) ?? "me";

/** Move blocks (and loose tasks) that don't fit to tomorrow, as calendar items. */
function toTomorrow(blocks: Block[], loose: Task[]) {
  if (!blocks.length && !loose.length) return;
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const tomorrow = iso(d);
  const day = getDay();
  const events: CalEvent[] = [
    ...blocks
      .filter((b) => !b.tasks?.length)
      .map((b) => ({ id: uid(), title: b.title, date: tomorrow, start: b.start, end: b.end, kind: kindOf(b.tone), where: b.where })),
    ...[...loose, ...day.tasks.filter((t) => !t.done && blocks.some((b) => b.tasks?.includes(t.id)))].map((t) => ({
      id: uid(),
      title: t.title,
      date: tomorrow,
      kind: kindOf(t.tone),
      task: true,
    })),
  ];
  const gone = new Set([...loose.map((t) => t.id), ...blocks.flatMap((b) => b.tasks ?? [])]);
  calendarStore.update((c) => ({ ...c, events: [...c.events, ...events] }));
  update((s) => ({ ...s, tasks: s.tasks.filter((t) => t.done || !gone.has(t.id)) }));
}

function movedText(moved: Block[], out: Block[]): string {
  return [
    moved.length === 1 ? `${moved[0].title} moved to ${fmt(moved[0].start)}.` : moved.length ? `${moved.length} blocks moved.` : "",
    out.length === 1 ? `${out[0].title} goes to tomorrow.` : out.length ? `${out.length} blocks go to tomorrow.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/* ── Moving a block or dropping a task chip at a time ───────────────────── */

export function moveBlock(id: string, start: number, now: number) {
  const day = getDay();
  const task = day.tasks.find((t) => t.id === id);
  const added = task ? makeBlock(pack([task])[0], start) : null;
  const res = resolve(
    added ? [...day.blocks, added] : day.blocks.map((b) => (b.id === id ? { ...b, start, end: start + (b.end - b.start) } : b)),
    now,
    todayEvents(),
    added ? added.id : id,
  );
  update((s) => ({ ...s, blocks: res.blocks }));
  toTomorrow(res.out, []);
  const text = movedText(res.moved, res.out);
  if (text) emit({ text, undo: snapshot() });
  else emit(null);
}

/* ── Tap a task chip: put it in the next free slot ──────────────────────── */

export function planTask(taskId: string, now: number) {
  const day = getDay();
  const task = day.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const group = pack([task])[0];
  const undo = snapshot();
  const at = nextFree([...day.blocks, ...todayEvents()], group.len, now, WINDOW.until);
  if (at == null) {
    emit({
      text: `No free ${q(group.len)} left today.`,
      action: {
        label: "Move to tomorrow",
        run: () => {
          toTomorrow([], [task]);
          emit({ text: `${task.title} moved to tomorrow.`, undo });
        },
      },
    });
    return;
  }
  update((s) => ({ ...s, blocks: [...s.blocks, makeBlock(group, at)] }));
  emit({ text: `${task.title} at ${fmt(at)}.`, undo });
}

/* ── Running late: shift what can move, keep fixed times ────────────────── */

export function runningLate(late: number, now: number) {
  const day = getDay();
  const undo = snapshot();
  const cal = todayEvents();
  const cur = day.blocks.find((b) => b.start <= now && b.end > now && !b.done);
  let blocks = day.blocks;
  let extra: Block | undefined;
  let cut = "";
  if (cur) {
    const nextFixed = [...cal, ...day.blocks.filter((b) => b.locked)].filter((b) => b.id !== cur.id && b.start >= cur.end).sort((a, b) => a.start - b.start)[0];
    const end = Math.min(cur.end + late, nextFixed?.start ?? 1440, 1440);
    if (end === cur.end && nextFixed) {
      emit({ text: `${nextFixed.title} can't move. It starts at ${fmt(nextFixed.start)}.` });
      return;
    }
    if (end < cur.end + late && nextFixed) cut = `You have until ${fmt(end)}, ${nextFixed.title} can't move.`;
    blocks = day.blocks.map((b) => (b.id === cur.id ? { ...b, end } : b));
  } else {
    extra = { id: "late", title: "Late start", start: now, end: now + late, tone: "sun" };
  }
  const res = resolve(blocks, now, cal, undefined, extra);
  if (!cur && !res.moved.length && !res.out.length) {
    emit({ text: "You have a gap there, so nothing needs to move." });
    return;
  }
  update((s) => ({ ...s, blocks: res.blocks }));
  toTomorrow(res.out, []);
  emit({
    text: [cut || (cur ? `${cur.title} now ends at ${fmt(res.blocks.find((b) => b.id === cur.id)!.end)}.` : ""), movedText(res.moved, res.out)].filter(Boolean).join(" "),
    undo,
  });
}

/* ── Plan my day: give every loose task a slot, in order ────────────────── */

export async function planMyDay(now: number) {
  if (planning) return;
  const undo = snapshot();
  const groups = pack(tasksToPlan(getDay()));
  planning = true;
  emit(null);
  subs.forEach((f) => f());
  let planned = 0;
  for (const g of groups) {
    const at = nextFree([...getDay().blocks, ...todayEvents()], g.len, Math.max(now, WINDOW.from), WINDOW.until);
    if (at != null) {
      update((s) => ({ ...s, blocks: [...s.blocks, makeBlock(g, at)].sort((a, b) => a.start - b.start) }));
      planned += g.tasks.length;
      await sleep(230);
    }
  }
  await sleep(650);
  planning = false;
  const left = tasksToPlan(getDay());
  emit({
    text: left.length
      ? planned
        ? `${planned} planned. No room left for ${left.length}.`
        : `Today is full. ${left.length} ${left.length === 1 ? "task" : "tasks"} still to place.`
      : `Done. ${planned} ${planned === 1 ? "task has" : "tasks have"} a time today.`,
    undo: planned ? undo : undefined,
    action: left.length
      ? {
          label: "Move to tomorrow",
          run: () => {
            const back = snapshot();
            toTomorrow([], left);
            emit({ text: `${left.length} moved to tomorrow.`, undo: back });
          },
        }
      : undefined,
  });
}

/* ── Say it: one line becomes blocks and tasks ──────────────────────────── */

export interface SaidItem {
  id: string;
  title: string;
  tone: Tone;
  len: number;
  task?: boolean;
  start?: number;
  soft?: boolean;
  label: string;
  plan?: Plan;
}

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const SPLIT =
  /\s*(?:[,;]|\bthen\b|\band then\b)\s*(?:and\s+)?|\s+and\s+(?=(?:call|buy|book|pay|send|gym|run|yoga|meet|meeting|lunch|dinner|email|write|read|pick|clean|walk|order|finish|water|coffee|text|wrap|fix|plan|study|doctor|dentist)\b)/i;

/** Parse "Gym at 5, buy milk" or "Call mum after lunch for 20 minutes" into items. */
export function parseSay(raw: string, s: DayState, now: number): SaidItem[] {
  const text = raw
    .replace(/\b([ap])\.\s?m\.?/gi, "$1m")
    .replace(/\bat noon\b/gi, "at 12pm")
    .replace(new RegExp(`\\bat (${NUMBERS.join("|")})\\b`, "gi"), (_m, n: string) => `at ${NUMBERS.indexOf(n.toLowerCase()) + 1}`);
  const when = new Date();
  when.setHours(Math.floor(now / 60), now % 60, 0, 0);
  const out: SaidItem[] = [];
  text.split(SPLIT).forEach((chunk, i) => {
    let mins: number | undefined;
    const part = (chunk ?? "")
      .replace(/^\s*(?:and|i need to|i have to|i want to|remind me to)\s+/i, "")
      .trim();
    if (part.length < 2) return;
    const clean = part
      .replace(/\b(?:for\s+)?(\d+(?:\.\d+)?|an?|half an)\s*(minutes?|mins?|hours?|hrs?)\b/i, (_m, n: string, unit: string) => {
        mins = /half/i.test(n) ? 30 : Math.round((/^an?$/i.test(n) ? 1 : Number(n)) * (/^h/i.test(unit) ? 60 : 1));
        return " ";
      })
      .trim();
    const id = `say${i}`;
    const rel = clean.match(/^(.+?)\s+(after|before)\s+(?:the\s+|my\s+)?(.+)$/i);
    if (rel) {
      const words = rel[3].toLowerCase().split(/\W+/).filter((w) => w.length > 2);
      const anchor = [
        ...out.filter((x) => x.start != null).map((x) => ({ title: x.title, start: x.start!, end: x.start! + x.len })),
        ...s.blocks,
      ].find((b) => words.some((w) => b.title.toLowerCase().includes(w)));
      const plan = route(rel[1], "auto", when);
      if (anchor && plan) {
        const len = Math.max(15, next15(mins ?? 30));
        const after = /after/i.test(rel[2]);
        const at = Math.max(now, after ? anchor.end : anchor.start - len);
        out.push({ id, title: plan.title, tone: plan.tone, len, start: next15(at), soft: after, label: `${rel[2].toLowerCase()} ${anchor.title}` });
        return;
      }
    }
    const plan = route(clean, "auto", when, mins);
    if (!plan) return;
    const time = plan.page === "today" && (plan.type === "event" || plan.type === "health") ? plan.dest.match(/(\d\d):(\d\d)$/) : null;
    if (time) {
      const at = 60 * Number(time[1]) + Number(time[2]);
      out.push({ id, title: plan.title, tone: plan.tone, len: Math.max(15, next15(mins ?? 60)), start: at, label: fmt(at) });
    } else if (plan.type === "task" && plan.page === "today") {
      out.push({ id, title: plan.title, tone: plan.tone, len: mins ?? 30, task: true, label: "to your list" });
    } else {
      out.push({ id, title: plan.title, tone: plan.tone, len: 0, plan, label: plan.dest });
    }
  });
  return out;
}

/** Commit parsed items one by one, sliding anything they collide with. */
export async function commitSay(items: SaidItem[], now: number) {
  const undo = snapshot();
  const notes: string[] = [];
  let count = 0;
  for (const it of items) {
    const id = uid();
    if (it.plan) it.plan.commit();
    else if (it.task || it.start == null) {
      update((s) => ({
        ...s,
        tasks: [...s.tasks, { id, title: it.title, done: false, top: false, tag: "Inbox", tone: it.tone, mins: it.len }],
      }));
    } else {
      const day = getDay();
      const cal = todayEvents();
      const at = it.soft ? (nextFree([...day.blocks, ...cal], it.len, it.start!, DAY_END) ?? it.start) : it.start;
      const res = resolve([...day.blocks, { id, title: it.title, start: at, end: at + it.len, tone: it.tone, locked: !it.soft }], now, cal, id);
      update((s) => ({ ...s, blocks: res.blocks }));
      toTomorrow(res.out, []);
      const placed = res.blocks.find((b) => b.id === id);
      if (placed && !it.soft && placed.start !== it.start) notes.push(`${it.title} is at ${fmt(placed.start)}, ${fmt(it.start)} was taken.`);
      const moved = movedText(res.moved.filter((b) => b.id !== id), res.out);
      if (moved) notes.push(moved);
    }
    count++;
    await sleep(260);
  }
  emit({ text: [`${count} added.`, ...notes].join(" "), undo });
}

export { q as dur, toTomorrow, kindOf };

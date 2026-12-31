"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlarmClock, CheckCheck, ListChecks, Lock, Moon, RotateCcw, Sparkles, Sun, Sunrise } from "lucide-react";
import BlockSheet from "./BlockSheet";
import { Panel } from "./ui";
import { burst } from "./motion";
import { TONE, fmt, type Block, type DayState } from "./store";
import { calendarStore } from "./data/calendar";
import { dur, dismissPlan, eventsForToday, moveBlock, planMyDay, planStore, planTask, runningLate, tasksToPlan, type PlanNote } from "./plan";

/**
 * "Your day": the waking day (06:00–24:00) folded into zoomed bands so every
 * block is wide enough to read. Tasks wait as chips above; tap a chip to take
 * the next free slot, or drag it (or a block) onto a time. Fixed times and
 * calendar appointments stay put while flexible blocks slide around them.
 */

const T0 = 6 * 60;
const SPAN = 18 * 60; // 06:00 → 24:00

const PARTS = [
  { name: "Morning", Icon: Sunrise, tone: "sun" as const },
  { name: "Afternoon", Icon: Sun, tone: "sky" as const },
  { name: "Evening", Icon: Moon, tone: "violet" as const },
];

const CHIP_LIMIT = 1380;

interface DragState {
  id: string;
  title: string;
  len: number;
  start: number | null;
  chip: boolean;
}

interface Row {
  a: number;
  z: number;
  top: number;
  height: number;
  map: Map<string, number>;
  free: number;
  part: (typeof PARTS)[number];
}

function lanes(list: { id: string; start: number; end: number }[]) {
  const ends: number[] = [];
  const map = new Map<string, number>();
  [...list].sort((x, y) => x.start - y.start).forEach((b) => {
    let lane = ends.findIndex((e) => e <= b.start);
    if (lane < 0) lane = ends.push(0) - 1;
    ends[lane] = b.end;
    map.set(b.id, lane);
  });
  return { map, count: Math.max(1, ends.length) };
}

export default function DayBoard({ s, minutes }: { s: DayState; minutes: number }) {
  const cal = calendarStore.use();
  const notice = useSyncExternalStore(planStore.subscribe, planStore.get, () => null) as PlanNote | null;
  const planning = useSyncExternalStore(planStore.subscribe, planStore.isPlanning, () => false);

  const wrap = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ d: DragState; grab: number; x: number; y: number; on: boolean } | null>(null);
  const movedRef = useRef(false);
  const nowRef = useRef(minutes);

  const [k, setK] = useState(0);
  const [animateWidth, setAnimateWidth] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [lateOpen, setLateOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [allChips, setAllChips] = useState(false);

  useEffect(() => {
    nowRef.current = minutes;
  }, [minutes]);

  // Measure the card so bands fit the width.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    let last = 0;
    let timer = 0;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w === last) return;
      if (last) {
        setAnimateWidth(true);
        clearTimeout(timer);
        timer = window.setTimeout(() => setAnimateWidth(false), 200);
      }
      last = w;
      setK(w);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      clearTimeout(timer);
    };
  }, []);

  // A notice without an action fades after a while.
  useEffect(() => {
    if (!notice || notice.action) return;
    const t = setTimeout(() => {
      if (planStore.get() === notice) dismissPlan();
    }, 9000);
    return () => clearTimeout(t);
  }, [notice]);

  const narrow = k < 664;
  const B = Math.max(0, k - 104 * (narrow ? 0 : 1));
  const C = narrow ? 180 : 360;
  const D = B / C; // px per minute
  const pct = (m: number) => `${(m / C) * 100}%`;

  const calEvents = eventsForToday(cal?.events ?? [], new Date());
  const blocks: Block[] = [...s.blocks, ...calEvents].map((b) => (drag && !drag.chip && drag.id === b.id && drag.start != null ? { ...b, start: drag.start, end: drag.start + drag.len } : b));
  if (drag?.chip && drag.start != null) blocks.push({ id: drag.id, title: drag.title, start: drag.start, end: drag.start + drag.len, tone: "blue" });

  // Lay the day out in bands.
  let top = 0;
  const rows: Row[] = Array.from({ length: SPAN / C }, (_, i) => {
    const a = T0 + i * C;
    const z = a + C;
    const inRow = blocks.filter((b) => b.id !== drag?.id && b.start < z && b.end > a);
    const l = lanes(inRow);
    const startTop = top;
    const height = 28 + 60 * l.count + 6;
    top += height + 10;
    let free = 0;
    for (let t = Math.max(a, minutes); t < z; t += 15) if (!blocks.some((b) => b.start < t + 15 && b.end > t)) free += 15;
    return { a, z, top: startTop, height, map: l.map, free, part: PARTS[Math.floor((a - T0) / 360)] };
  });
  const totalH = top - 10;

  const toPlan = tasksToPlan(s);
  let shown = 0;
  let room = narrow ? B - 90 : B - 230;
  for (; shown < toPlan.length && (room -= Math.min(narrow ? B : 260, 7.2 * toPlan[shown].title.length + 54)) > 0; ) shown++;
  shown = Math.max(narrow ? 2 : 1, shown);

  const planned = s.blocks.reduce((n, b) => n + (b.end - b.start), 0);
  const live = blocks.find((b) => b.start <= minutes && b.end > minutes);
  const opened = s.blocks.find((b) => b.id === openId) ?? null;

  function startDrag(e: React.PointerEvent, d: DragState, grab: number) {
    if (e.pointerType === "touch" || e.button || planning) return;
    e.preventDefault();
    dragRef.current = { d, grab, x: e.clientX, y: e.clientY, on: false };
  }

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const st = dragRef.current;
      if (!st) return;
      if (!st.on) {
        if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 5) return;
        st.on = true;
        dismissPlan();
      }
      if (ghost.current) ghost.current.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 14}px)`;
      const el = grid.current;
      let at: number | null = null;
      if (el) {
        const r = el.getBoundingClientRect();
        const y = e.clientY - r.top;
        if (e.clientX >= r.left - 30 && e.clientX <= r.right + 30 && y >= -24 && y <= r.height + 24) {
          const row = rows.find((q) => y < q.top + q.height + 10) ?? rows[rows.length - 1];
          const raw = row.a + Math.max(0, Math.min(row.z - row.a, (e.clientX - r.left) / D));
          at = Math.max(T0, Math.min(CHIP_LIMIT - st.d.len, 15 * Math.round((raw - st.grab) / 15)));
        }
      }
      if (st.d.start !== at) {
        st.d = { ...st.d, start: at };
        setDrag(st.d);
      }
    };
    const up = (e: PointerEvent) => {
      const st = dragRef.current;
      dragRef.current = null;
      if (!st?.on) return;
      movedRef.current = true;
      setTimeout(() => {
        movedRef.current = false;
      }, 0);
      setDrag(null);
      if (st.d.start != null) {
        moveBlock(st.d.id, st.d.start, nowRef.current);
        burst(e.clientX, e.clientY, { count: 8 });
      }
    };
    const cancel = () => {
      dragRef.current = null;
      setDrag(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancel();
        setLateOpen(false);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
    };
    // rows recompute each render; handlers read the latest closure only when re-bound
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.map((r) => `${r.a}:${r.top}:${r.height}`).join(), D, planning]);

  return (
    <div id="dl-board" className="scroll-mt-4">
      <Panel>
        {/* Head */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="dl-display text-[38px] leading-none">Your day</h2>
            <p className="mt-2 truncate text-[14.5px] text-[var(--dl-ink-2)]">
              {dur(planned)} planned
              {live && !narrow ? (
                <>
                  , now <span className="font-semibold text-[var(--dl-ink)]">{live.title}</span>
                </>
              ) : null}
            </p>
          </div>
          <span className="relative">
            <button className="dl-btn dl-btn-ghost !h-11 !px-5 !text-[14px]" onClick={() => setLateOpen((v) => !v)} aria-expanded={lateOpen} disabled={planning}>
              <AlarmClock className="h-4 w-4" /> Running late
            </button>
            <AnimatePresence>
              {lateOpen && (
                <motion.span initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="absolute top-12 right-0 z-30 block w-[236px] rounded-[20px] border bg-white p-3 shadow-2xl" style={{ borderColor: "var(--dl-line)" }}>
                  <span className="mb-2 block text-[13.5px] font-semibold text-[var(--dl-ink)]">How late are you?</span>
                  <span className="grid grid-cols-4 gap-1.5">
                    {[15, 30, 45, 60].map((m) => (
                      <button
                        key={m}
                        onClick={() => {
                          setLateOpen(false);
                          runningLate(m, minutes);
                        }}
                        aria-label={`${m} minutes late`}
                        className="h-10 rounded-xl bg-[var(--dl-surface-2)] text-[13.5px] font-semibold text-[var(--dl-ink)] transition-colors hover:bg-[var(--dl-primary)] hover:text-white"
                      >
                        {m === 60 ? "1h" : `${m}m`}
                      </button>
                    ))}
                  </span>
                  <span className="mt-2 flex items-center gap-1.5 text-[12px] text-[var(--dl-ink-2)]">
                    <Lock className="h-3 w-3 shrink-0" /> Fixed times stay where they are.
                  </span>
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </div>

        {/* Tasks to plan + Plan my day */}
        <div className="my-6">
          {toPlan.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <span className="flex h-10 items-center self-start text-[14.5px] font-semibold">{toPlan.length} to plan</span>
              <div className={`flex min-w-0 flex-1 flex-wrap items-center gap-2 ${narrow ? "order-3 basis-full" : ""}`}>
                <AnimatePresence initial={false}>
                  {(allChips ? toPlan : toPlan.slice(0, shown)).map((t) => (
                    <motion.button
                      key={t.id}
                      layout
                      layoutDependency={`${allChips}|${toPlan.map((x) => x.id).join()}`}
                      transition={animateWidth ? { duration: 0 } : undefined}
                      initial={false}
                      animate={{ opacity: drag?.id === t.id ? 0.35 : 1, scale: 1 }}
                      whileHover={{ y: -2 }}
                      data-chip={t.id}
                      data-title={t.title}
                      data-bg={TONE[t.tone].bg}
                      onPointerDown={(e) =>
                        startDrag(
                          e,
                          { id: t.id, title: t.title, len: Math.max(30, 15 * Math.ceil((t.mins ?? 30) / 15)), start: null, chip: true },
                          15,
                        )
                      }
                      onClick={() => !movedRef.current && !planning && planTask(t.id, minutes)}
                      title="Drag it onto your day, or tap to use the next free time"
                      className="flex h-10 max-w-full cursor-grab items-center gap-2 rounded-full bg-[var(--dl-surface-2)] px-3.5 text-[13.5px] font-medium text-[var(--dl-ink)] select-none"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TONE[t.tone].bg }} />
                      <span className="truncate">{t.title}</span>
                    </motion.button>
                  ))}
                </AnimatePresence>
                {toPlan.length > shown && (
                  <button onClick={() => setAllChips((v) => !v)} aria-expanded={allChips} className="h-10 px-2 text-[13.5px] font-semibold whitespace-nowrap text-[var(--dl-primary)]">
                    {allChips ? "Show less" : `${toPlan.length - shown} more`}
                  </button>
                )}
              </div>
              <button className={`dl-btn dl-btn-ai !h-11 !px-5 !text-[14px] ${narrow ? "ml-auto" : "self-start"}`} onClick={() => planMyDay(minutes)} disabled={planning}>
                <Sparkles className={`h-4 w-4 ${planning ? "animate-spin" : ""}`} /> {planning ? "Planning…" : "Plan my day"}
              </button>
            </div>
          )}
          {toPlan.length === 0 && !notice && (
            <p className="flex h-10 items-center gap-2 text-[14.5px] font-semibold text-[var(--dl-ink)]">
              <CheckCheck className="h-[18px] w-[18px] text-[var(--dl-mint)]" /> Everything on your list has a time.
            </p>
          )}
          <div aria-live="polite">
            {notice && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[18px] bg-[var(--dl-surface-2)] py-2.5 pr-2.5 pl-4 ${toPlan.length ? "mt-3" : ""}`}>
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--dl-primary)]" />
                <span className="min-w-[180px] flex-1 text-[13.5px] font-semibold text-[var(--dl-ink)]">{notice.text}</span>
                {notice.action && (
                  <button onClick={notice.action.run} className="dl-btn dl-btn-primary h-9 px-3.5 text-[13px]">
                    {notice.action.label}
                  </button>
                )}
                {notice.undo && (
                  <button onClick={notice.undo} className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--dl-line)] bg-white px-3 text-[13px] font-semibold text-[var(--dl-ink)]">
                    <RotateCcw className="h-3.5 w-3.5" /> Undo
                  </button>
                )}
              </motion.div>
            )}
          </div>
        </div>

        {/* Bands */}
        <div ref={wrap} className="flex gap-3">
          {!narrow && (
            <div className="relative w-[92px] shrink-0" style={{ height: totalH }}>
              {rows.map((r) => (
                <div key={r.a} className={`absolute inset-x-0 flex flex-col justify-center ${animateWidth ? "" : "transition-[top,height] duration-300"}`} style={{ top: r.top, height: r.height }}>
                  <r.part.Icon className="h-[18px] w-[18px]" style={{ color: TONE[r.part.tone].ink }} />
                  <span className="mt-1.5 text-[14.5px] font-semibold">{r.part.name}</span>
                  <span className="text-[13px] text-[var(--dl-ink-2)]">{r.z <= minutes ? "done" : r.free ? `${dur(r.free)} free` : "full"}</span>
                </div>
              ))}
            </div>
          )}
          <div ref={grid} className="relative min-w-0 flex-1" style={{ height: totalH }}>
            {B > 0 &&
              rows.map((r) => (
                <div key={r.a} className={`absolute inset-x-0 overflow-hidden rounded-[18px] ${animateWidth ? "" : "transition-[top,height] duration-300"}`} style={{ top: r.top, height: r.height, background: "var(--dl-surface-2)" }}>
                  {Array.from({ length: C / 60 }, (_, i) => (
                    <span key={i} className="absolute inset-y-0 border-l border-[var(--dl-ink)]/[0.06]" style={{ left: pct(60 * i), borderLeftWidth: Number(!!i) }}>
                      <span className="absolute top-1.5 left-2.5 text-[12px] font-medium text-[var(--dl-ink-2)] tabular-nums">{fmt(r.a + 60 * i)}</span>
                    </span>
                  ))}
                  {minutes > r.a && <span className="absolute inset-y-0 left-0 bg-[var(--dl-surface)]/60" style={{ width: pct(Math.min(C, minutes - r.a)) }} />}
                </div>
              ))}

            {B > 0 &&
              blocks.flatMap((b) => {
                let n = 0;
                return rows
                  .filter((r) => b.start < r.z && b.end > r.a)
                  .map((r) => {
                    const f = Math.max(b.start, r.a);
                    const g = Math.min(b.end, r.z);
                    const w = (g - f) * D - 4;
                    const idx = n++;
                    const dragging = drag?.id === b.id;
                    const own = !b.id.startsWith("cal-");
                    const clipLeft = idx > 0;
                    const clipRight = g < b.end;
                    const cur = b.start <= minutes && b.end > minutes;
                    const past = b.end <= minutes;
                    return (
                      <motion.button
                        key={`${b.id}-${r.a}`}
                        layout={!dragging && !animateWidth}
                        layoutDependency={`${f}|${g}|${r.top}|${r.map.get(b.id)}`}
                        initial={false}
                        animate={{ opacity: past ? 0.75 : 1, scale: dragging ? 1.03 : 1 }}
                        transition={animateWidth ? { duration: 0 } : { type: "spring", stiffness: 340, damping: 32 }}
                        data-block={b.id}
                        data-tasks={b.tasks?.join(" ")}
                        data-title={b.title}
                        data-bg={TONE[b.tone].bg}
                        onPointerDown={(e) => {
                          if (own && !b.done)
                            startDrag(
                              e,
                              { id: b.id, title: b.title, len: b.end - b.start, start: b.start, chip: false },
                              f - b.start + (e.clientX - e.currentTarget.getBoundingClientRect().left) / D,
                            );
                        }}
                        onClick={() => {
                          if (movedRef.current) return;
                          if (own) setOpenId(b.id);
                          else window.location.hash = "calendar";
                        }}
                        aria-label={`${b.title}, ${fmt(b.start)} to ${fmt(b.end)}${b.locked ? ", fixed time" : ""}`}
                        title={`${b.title} · ${fmt(b.start)}–${fmt(b.end)}`}
                        className={`absolute overflow-hidden text-left select-none ${clipLeft ? "rounded-l-[4px]!" : "rounded-l-[14px]!"} ${clipRight ? "rounded-r-[4px]!" : "rounded-r-[14px]!"} ${own ? "cursor-grab active:cursor-grabbing" : ""}`}
                        style={{
                          left: `calc(${pct(f - r.a)} + 2px)`,
                          top: r.top + 28 + (r.map.get(b.id) ?? 0) * 60,
                          width: `calc(${pct(g - f)} - 4px)`,
                          height: 56,
                          background: TONE[b.tone].bg,
                          zIndex: dragging ? 6 : 1,
                          color: b.tone === "sun" ? "#3a2500" : "#fff",
                          boxShadow: dragging ? "0 18px 30px -14px rgba(14,21,48,.6)" : cur ? `0 0 0 2px var(--dl-surface), 0 0 0 4px ${TONE[b.tone].ink}` : undefined,
                        }}
                      >
                        {cur && minutes > f && minutes < g && <span className="absolute inset-y-0 left-0 bg-white/20" style={{ width: `${((minutes - f) / (g - f)) * 100}%` }} />}
                        <span className={`relative flex h-full flex-col justify-center ${w < 90 ? "px-1.5" : "px-2.5"} ${clipLeft && w < 60 ? "invisible" : ""}`}>
                          <span className={`font-semibold ${w < 100 ? "line-clamp-3 text-[11.5px] leading-[1.15]" : "truncate text-[13px] leading-tight"} ${b.done ? "line-through opacity-80" : ""} ${b.locked && w >= 100 ? "pr-4" : ""}`}>{b.title}</span>
                          {w >= 100 && (
                            <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] opacity-90 tabular-nums">
                              {fmt(b.start)}–{fmt(b.end)}
                              {!!b.steps?.length && w > 150 && (
                                <span className="flex items-center gap-1">
                                  <ListChecks className="h-3 w-3" />
                                  {b.steps.filter((x) => x.done).length}/{b.steps.length}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                        {b.locked && w >= 60 && <Lock className={`absolute right-1.5 h-3 w-3 opacity-85 ${w < 100 ? "bottom-1.5" : "top-1.5"}`} aria-hidden />}
                      </motion.button>
                    );
                  });
              })}

            {B > 0 &&
              rows
                .filter((r) => minutes >= r.a && minutes < r.z)
                .map((r) => (
                  <div key={`now-${r.a}`} className="pointer-events-none absolute" style={{ left: pct(minutes - r.a), top: r.top, height: r.height }}>
                    <span className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-[var(--dl-coral)]" />
                    <span className="absolute top-0.5 -translate-x-1/2 rounded-full bg-[var(--dl-coral)] px-1.5 text-[11px] leading-[18px] font-bold text-white tabular-nums">{fmt(minutes)}</span>
                  </div>
                ))}
          </div>
        </div>
      </Panel>

      {/* Chip dragged onto the day: ghost under the pointer */}
      {drag?.chip && (
        <div ref={ghost} className="pointer-events-none fixed top-0 left-0 z-[80] flex h-9 max-w-[220px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-white shadow-xl" style={{ background: TONE.blue.bg }}>
          {drag.start != null ? `${fmt(drag.start)} ` : ""}
          {drag.title}
        </div>
      )}
      <BlockSheet block={opened} minutes={minutes} onClose={() => setOpenId(null)} />
    </div>
  );
}

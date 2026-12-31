"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, BookOpen, CalendarDays, ChevronDown, Menu, Cloud, CloudRain, CloudSnow, Dumbbell, HeartPulse, House, Mic, Moon, MoonStar, Mountain, NotebookPen, PenLine, Plus, RotateCcw, Search, Sparkles, Square, Sun, Sunrise, Sunset, Users, Wallet, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import LiveFeed from "./LiveFeed";
import DayDial from "./DayDial";
import DayBoard from "./DayBoard";
import CommandBar, { type Command } from "./CommandBar";
import LifeRow, { sip } from "./LifeRow";
import { healthStore, healthSummary } from "./data/health";
import { libraryStore, readPages } from "./data/library";
import { CURRENCY, moneyStore, spentToday } from "./data/money";
import { journalStore, journalSummary } from "./data/journal";
import CloseDay, { type DayStat } from "./CloseDay";
import { RiseText, Ticker, burst, trail } from "./motion";
import { TONE, fmt, resetDay, useDay, type DayState } from "./store";
import { RESETTERS } from "./kv";
import { toggleTheme, useTheme } from "./theme";
import WeeklyReview, { weeklyReview } from "./WeeklyReview";
import DayScene, { PHASE_HOUR, phaseFor, type Phase, type Weather } from "./DayScene";
import NotesPanel from "./NotesPanel";
import NeedsAttention from "./NeedsAttention";
import QuickCapture, { quickCapture } from "./QuickCapture";
import { startLinks } from "./links";
import { getLiveWeather, liveWeatherFresh, refreshLiveWeather, subscribeWeather, type LiveWeather } from "./data/weather";
import { commitSay, parseSay } from "./plan";
import CalendarPage from "./pages/CalendarPage";
import GymPage from "./pages/GymPage";
import PlansPage from "./pages/PlansPage";
import HealthPage from "./pages/HealthPage";
import MoneyPage from "./pages/MoneyPage";
import FamilyPage from "./pages/FamilyPage";
import LibraryPage from "./pages/LibraryPage";
import JournalPage from "./pages/JournalPage";
import AccountPage, { UserAvatar } from "./pages/AccountPage";
import { FocusCard, HabitBoard, MoodCard, TasksCard, WeekCard } from "./widgets";

export type View = "today" | "calendar" | "gym" | "plans" | "health" | "money" | "family" | "library" | "journal" | "account";

const NAV: { id: View; label: string; Icon: typeof House }[] = [
  { id: "today", label: "Today", Icon: House },
  { id: "calendar", label: "Calendar", Icon: CalendarDays },
  { id: "gym", label: "Gym", Icon: Dumbbell },
  { id: "plans", label: "Plans", Icon: Mountain },
  { id: "health", label: "Health", Icon: HeartPulse },
  { id: "money", label: "Money", Icon: Wallet },
  { id: "family", label: "Family", Icon: Users },
  { id: "library", label: "Library", Icon: BookOpen },
  { id: "journal", label: "Journal", Icon: PenLine },
];

const PHASES: { id: Phase; Icon: LucideIcon; label: string }[] = [
  { id: "dawn", Icon: Sunrise, label: "Dawn" },
  { id: "day", Icon: Sun, label: "Day" },
  { id: "dusk", Icon: Sunset, label: "Dusk" },
  { id: "night", Icon: Moon, label: "Night" },
];

const WEATHER: { id: Weather; label: string; temp: number; Icon: LucideIcon }[] = [
  { id: "clear", label: "Clear", temp: 14, Icon: Sun },
  { id: "cloudy", label: "Cloudy", temp: 11, Icon: Cloud },
  { id: "rain", label: "Rain", temp: 9, Icon: CloudRain },
  { id: "snow", label: "Snow", temp: -1, Icon: CloudSnow },
];

/** Live clock; ?t=14:30 in the URL pins the time for demos and screenshots. */
function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const pin = new URLSearchParams(window.location.search).get("t");
    const make = () => {
      const d = new Date();
      if (pin && /^\d{1,2}:\d{2}$/.test(pin)) {
        const [hh, mm] = pin.split(":").map(Number);
        d.setHours(hh, mm, 0, 0);
      }
      return d;
    };
    // Set the first value on the next tick so the effect body stays free of a sync setState.
    const first = window.setTimeout(() => setNow(make()), 0);
    const id = window.setInterval(() => setNow(make()), 30_000);
    return () => {
      window.clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return now;
}

/** HH:MM:SS that ticks every second. */
function LiveClock({ baseMin, className = "" }: { baseMin: number; className?: string }) {
  const [sec, setSec] = useState(() => new Date().getSeconds());
  useEffect(() => {
    const id = setInterval(() => setSec(new Date().getSeconds()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className={`tabular-nums ${className}`}>
      {fmt(baseMin)}
      <span className="opacity-60">:{String(sec).padStart(2, "0")}</span>
    </span>
  );
}

/* ── Sky picker: time of day, weather, and (on phones) light or dark ─────── */

function Seg<T extends string>({ name, list, on, pick }: { name: string; list: { id: T; label: string; Icon: LucideIcon }[]; on: T; pick: (id: T) => void }) {
  return (
    <div role="group" aria-label={name}>
      <p className="mb-1.5 text-[13px] font-semibold text-[var(--dl-ink-2)]">{name}</p>
      <div className="flex gap-1 rounded-[14px] bg-[var(--dl-surface-2)] p-1">
        {list.map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => pick(id)}
            aria-label={label}
            title={label}
            aria-pressed={on === id}
            className={`flex h-10 flex-1 items-center justify-center rounded-[10px] transition-colors ${on === id ? "bg-white text-[var(--dl-primary)] shadow-sm" : "text-[var(--dl-ink-3)] hover:text-[var(--dl-ink)]"}`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </button>
        ))}
      </div>
    </div>
  );
}

function SkyPicker({
  time,
  setTime,
  sky,
  setSky,
  live,
  liveOn,
  onLive,
  children,
}: {
  time: Phase;
  setTime: (p: Phase) => void;
  sky: Weather;
  setSky: (w: Weather) => void;
  live?: LiveWeather | null;
  liveOn?: boolean;
  onLive?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const dark = theme === "dark";
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        ref.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={ref} data-sky className="relative z-20">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Change the sky"
        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 pr-3 pl-3.5 text-[13px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25"
      >
        {children}
        <ChevronDown className={`h-3.5 w-3.5 opacity-80 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            className="absolute top-12 right-0 flex w-[236px] cursor-default flex-col gap-3 rounded-[20px] bg-white p-3.5 text-left shadow-[0_24px_50px_-16px_rgba(10,16,48,.55)] sm:right-auto sm:left-0"
          >
            <Seg name="Time of day" list={PHASES} on={time} pick={setTime} />
            <Seg name="Weather" list={WEATHER} on={sky} pick={setSky} />
            {live && (
              <div className="flex items-center justify-between gap-2 rounded-[12px] bg-[var(--dl-surface-2)] px-3 py-2">
                <span className="min-w-0 truncate text-[12px] text-[var(--dl-ink-2)]">
                  <span className="font-semibold text-[var(--dl-ink)]">{live.place}</span> · live {live.temp}°
                </span>
                {liveOn ? (
                  <span className="shrink-0 text-[11.5px] font-semibold" style={{ color: "#0e9f6e" }}>Live</span>
                ) : (
                  <button type="button" onClick={onLive} className="shrink-0 text-[11.5px] font-semibold text-[var(--dl-primary)] hover:underline">Use live</button>
                )}
              </div>
            )}
            <div className="md:hidden">
              <Seg
                name="Theme"
                list={[
                  { id: "light", label: "Light", Icon: Sun },
                  { id: "dark", label: "Dark", Icon: Moon },
                ]}
                on={dark ? "dark" : "light"}
                pick={(id) => {
                  if ((id === "dark") !== dark) toggleTheme();
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Say it: the pill on the hero that turns one line into blocks/tasks ─── */

interface SpeechResult {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface SpeechRec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (e: SpeechResult) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
}
type SpeechCtor = new () => SpeechRec;

function useVoice(onText: (t: string) => void, onDone: () => void) {
  const [on, setOn] = useState(false);
  const [help, setHelp] = useState("");
  const rec = useRef<SpeechRec | null>(null);
  useEffect(() => () => rec.current?.abort(), []);
  const toggle = () => {
    if (on) {
      rec.current?.abort();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setHelp("Voice doesn't work in this browser. Type it instead.");
      onDone();
      return;
    }
    const r = new Ctor();
    rec.current = r;
    r.lang = navigator.language || "en-GB";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(" "));
    r.onerror = (e) =>
      setHelp(e.error === "not-allowed" ? "Allow the microphone, or type it instead." : e.error === "no-speech" ? "I didn't hear anything. Try again." : "Voice isn't available right now. Type it instead.");
    r.onend = () => {
      setOn(false);
      onDone();
    };
    setHelp("");
    onText("");
    try {
      r.start();
      setOn(true);
    } catch {
      setHelp("Voice isn't available right now. Type it instead.");
    }
  };
  return { on, help, setHelp, toggle, stop: () => rec.current?.abort() };
}

const PLACEHOLDERS = ["Gym at 5, buy milk", "Call mum after lunch", "Coffee $4.50", "Dentist on Friday at 9"];

function SayBar({ s, minutes, children }: { s: DayState; minutes: number; children: React.ReactNode }) {
  const [text, setText] = useState("");
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const { on, help, setHelp, toggle, stop } = useVoice(setText, () => input.current?.focus());
  const items = parseSay(text, s, minutes);

  useEffect(() => {
    const id = setInterval(() => setI((v) => (v + 1) % PLACEHOLDERS.length), 4200);
    return () => clearInterval(id);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!items.length) return;
    stop();
    const board = document.getElementById("dl-board");
    const main = document.querySelector("main");
    if (board && main) {
      const r = board.getBoundingClientRect();
      const below = r.bottom - window.innerHeight;
      if (below > 0) main.scrollBy({ top: Math.min(below + 16, r.top - 150), behavior: "smooth" });
    }
    setText("");
    await commitSay(items, minutes);
  }

  return (
    <div className="w-full">
      <div className="flex gap-2.5">
        <form onSubmit={submit} className="flex h-[60px] min-w-0 flex-1 items-center rounded-full bg-white pr-2 pl-6 shadow-[0_18px_40px_-18px_rgba(10,16,48,.7)]">
          <div className="relative h-full min-w-0 flex-1">
            {!text && (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={on ? "on" : i}
                  aria-hidden
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.35 }}
                  className="pointer-events-none absolute inset-0 flex items-center truncate text-[16px] text-[var(--dl-ink-2)]"
                >
                  {on ? "Listening…" : PLACEHOLDERS[i]}
                </motion.span>
              </AnimatePresence>
            )}
            <input
              ref={input}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setHelp("");
              }}
              aria-label="Say or type what you need to do"
              className="relative h-full w-full bg-transparent text-[16px] font-medium text-[var(--dl-ink)] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={toggle}
            aria-label={on ? "Stop listening" : "Say it"}
            aria-pressed={on}
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${on ? "bg-[var(--dl-coral)] text-white" : "text-[var(--dl-ink-2)] hover:bg-[var(--dl-surface-2)]"}`}
          >
            {on && <span className="absolute inset-0 animate-ping rounded-full bg-[var(--dl-coral)] opacity-40" />}
            {on ? <Square className="relative h-4 w-4" fill="currentColor" /> : <Mic className="h-5 w-5" />}
          </button>
          <AnimatePresence initial={false}>
            {items.length > 0 && (
              <motion.button
                aria-label="Add to my day"
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.1 } }}
                className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--dl-primary)] text-white"
              >
                <ArrowUp className="h-5 w-5" />
              </motion.button>
            )}
          </AnimatePresence>
        </form>
        {children}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 [&:not(:empty)]:mt-3">
        <AnimatePresence mode="popLayout">
          {items.map((it) => (
            <motion.span
              key={it.id}
              layout
              initial={{ opacity: 0, y: -8, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              className="flex h-[34px] max-w-full items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-white"
              style={{ background: TONE[it.tone].bg }}
            >
              <span className="truncate">{it.title}</span>
              <span className="truncate font-medium text-white/90">{it.label}</span>
            </motion.span>
          ))}
        </AnimatePresence>
        {!items.length && help && (
          <p className="text-[14px] font-semibold text-white" role="status">
            {help}
          </p>
        )}
      </div>
    </div>
  );
}

/* ── Today ──────────────────────────────────────────────────────────────── */

function Today({ s, now, onCloseDay, go }: { s: DayState; now: Date; onCloseDay: () => void; go: (v: View) => void }) {
  const live = useSyncExternalStore(subscribeWeather, getLiveWeather, () => null);
  const [manualSky, setManualSky] = useState<Weather | null>(null);
  const weather = (() => {
    const base = WEATHER.find((w) => w.id === (manualSky ?? live?.id ?? "clear")) ?? WEATHER[0];
    return live && !manualSky ? { ...base, temp: live.temp } : base;
  })();
  // Pull real weather on first load (cached for 30 minutes).
  useEffect(() => {
    if (liveWeatherFresh(getLiveWeather())) return;
    void refreshLiveWeather();
  }, []);
  const realMin = now.getHours() * 60 + now.getMinutes();
  const [pinned, setPinned] = useState<Phase | null>(null);
  const [hop, setHop] = useState(0);
  const phase = pinned ?? phaseFor(realMin);
  const sceneMin = pinned ? PHASE_HOUR[pinned] : realMin;
  const day = (now.getDay() + 6) % 7; // Monday = 0
  const nightSky = weather.id === "clear" && phase === "night";
  const SkyIcon = nightSky ? Moon : weather.Icon;

  const hello = realMin < 300 ? "Good evening" : realMin < 720 ? "Good morning" : realMin < 1080 ? "Good afternoon" : "Good evening";
  const ahead = s.blocks.filter((b) => b.start >= realMin).length;
  const topLeft = s.tasks.filter((t) => t.top && !t.done).length;
  const evening = realMin >= 18 * 60;
  const reflect = (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
      <MoodCard s={s} />
      <WeekCard s={s} day={day} date={now} />
    </div>
  );

  return (
    <div className="space-y-5 pb-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="dl-light cursor-pointer"
        onMouseMove={(e) => trail(e.clientX, e.clientY)}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button, input, form, [data-sky]")) return;
          burst(e.clientX, e.clientY, { count: 12, word: hop % 3 === 2 ? "Ring ring!" : undefined });
          setHop((h) => h + 1);
        }}
        title="Tap the scene"
      >
        <DayScene phase={phase} minutes={sceneMin} hop={hop} weather={weather.id} className="sm:min-h-[440px]">
          <div className="@container h-full">
            <div className="flex h-full flex-col gap-6 p-5 sm:min-h-[440px] sm:p-7">
              <div className="flex flex-1 flex-col gap-6 sm:flex-row sm:justify-between">
                {/* Greeting, sky, and the day ahead */}
                <div className="min-w-0 flex-1 sm:pt-1 sm:pl-2">
                  <div className="flex items-center gap-3 sm:gap-4">
                    <button type="button" onClick={() => go("account")} aria-label="Open your account" title="Your account" className="cursor-pointer rounded-full ring-2 ring-white/70 transition-transform hover:scale-105 md:hidden">
                      <UserAvatar size={40} />
                    </button>
                    <p className="text-[15px] font-semibold whitespace-nowrap text-white max-sm:mr-auto">
                      <span className="sm:hidden">{now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</span>
                      <span className="max-sm:hidden">{now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</span>
                    </p>
                    <SkyPicker
                      time={phase}
                      setTime={(p) => setPinned(p === phaseFor(realMin) ? null : p)}
                      sky={weather.id}
                      setSky={(id) => setManualSky(id)}
                      live={live}
                      liveOn={!manualSky}
                      onLive={() => setManualSky(null)}
                    >
                      <SkyIcon className="h-3.5 w-3.5" />
                      <LiveClock baseMin={realMin} />
                      <span className="max-sm:hidden">{weather.temp}°</span>
                    </SkyPicker>
                  </div>
                  <h1 className="mt-6 text-[50px] leading-[0.98] text-white sm:text-[clamp(44px,calc((100cqw-376px)/7.9),68px)]" style={{ textShadow: "0 2px 30px rgba(10,16,48,0.3)" }}>
                    <RiseText text={`${hello}, `} delay={0.1} /> <span className="italic"><RiseText text={`${s.name}.`} delay={0.3} /></span>
                  </h1>
                  <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-4 max-w-[440px] text-[17px] leading-snug font-medium text-white">
                    <Ticker
                      lines={[
                        ahead ? `${ahead} ${ahead === 1 ? "thing" : "things"} still ahead today.` : "The plan is done. Anything else is a bonus.",
                        topLeft ? `${topLeft} of your top three to go. You've got this.` : "Top three done. Nicely handled.",
                      ]}
                    />
                  </motion.p>
                </div>

                {/* The day on a dial */}
                <div className="shrink-0 self-center">
                  <DayDial blocks={s.blocks} minutes={sceneMin} size={276} />
                </div>
              </div>

              {/* Say it, or close the day */}
              <SayBar s={s} minutes={realMin}>
                <button
                  onClick={onCloseDay}
                  aria-label="Close the day"
                  className="inline-flex h-[60px] w-[60px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#0b1030]/45 text-[15px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-[#0b1030]/65 sm:w-auto sm:px-6"
                >
                  <MoonStar className="h-[18px] w-[18px]" />
                  <span className="max-sm:hidden">Close the day</span>
                </button>
              </SayBar>
            </div>
          </div>
        </DayScene>
      </motion.div>

      {/* Today at a glance: water, steps, reading, money, trips (each tile opens its page) */}
      <LifeRow go={go} />

      {/* Your day: tasks to plan, then the day in zoomed bands */}
      <DayBoard s={s} minutes={realMin} />

      {/* Evening: look back first (unfinished tasks, mood), then the rest */}
      {evening && reflect}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <TasksCard s={s} />
        <FocusCard s={s} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <NeedsAttention now={now} />
        <HabitBoard s={s} day={day} half />
      </div>

      {!evening && reflect}
    </div>
  );
}

export default function Planner() {
  const dark = useTheme() === "dark";
  const s = useDay();
  const now = useClock();
  const [view, setViewState] = useState<View>("today");

  // The page lives in the URL hash so refresh and back work.
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1) as View;
      setViewState(NAV.some((n) => n.id === h) || h === "account" ? h : "today");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const setView = (v: View) => {
    if (window.location.hash.slice(1) !== v) window.history.pushState(null, "", `#${v}`);
    setViewState(v);
    document.querySelector("main")?.scrollTo({ top: 0 });
  };
  useEffect(() => startLinks(), []);
  const [notesOpen, setNotesOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  // The notes column on wide screens can be hidden; the choice is remembered.
  const [notesShown, setNotesShown] = useState(true);
  useEffect(() => {
    if (localStorage.getItem("planner_notes_shown") !== "0") return;
    const id = window.setTimeout(() => setNotesShown(false), 0);
    return () => window.clearTimeout(id);
  }, []);
  const showNotes = (v: boolean) => {
    setNotesShown(v);
    localStorage.setItem("planner_notes_shown", v ? "1" : "0");
  };
  const [closeOpen, setCloseOpen] = useState(false);

  if (!s || !now) {
    return (
      <div className="flex h-full items-center justify-center gap-1.5">
        <span className="dl-dot" />
        <span className="dl-dot" style={{ animationDelay: "0.15s" }} />
        <span className="dl-dot" style={{ animationDelay: "0.3s" }} />
      </div>
    );
  }

  const minutes = now.getHours() * 60 + now.getMinutes();
  const day = (now.getDay() + 6) % 7;
  const total = s.tasks.length + s.habits.length;
  const ticked = s.tasks.filter((t) => t.done).length + s.habits.filter((h) => h.week[day]).length;
  const ready = Math.round((ticked / Math.max(1, total)) * 100);

  const commands: Command[] = [
    ...NAV.map((n) => ({ id: `go-${n.id}`, label: n.label, group: "Go to" as const, Icon: n.Icon, run: () => setView(n.id) })),
    { id: "do-add", label: "Quick add anything", hint: "N", group: "Do" as const, Icon: Plus, run: () => quickCapture.open() },
    { id: "do-theme", label: dark ? "Light mode" : "Dark mode", prefixes: ["dark mode", "light mode"], group: "Do" as const, Icon: dark ? Sun : Moon, run: toggleTheme },
    { id: "do-review", label: "Start weekly review", group: "Do" as const, Icon: Sparkles, run: () => weeklyReview.open() },
  ];
  commands.push(
    { id: "close", label: "Close the day", group: "Do", Icon: MoonStar, run: () => setCloseOpen(true) },
    { id: "sip", label: "Drink a glass of water", hint: "water", group: "Log", Icon: Sparkles, prefixes: ["water", "drink", "sip"], run: () => (sip(), "Glass logged. Stay fresh.") },
    {
      id: "pages",
      label: "Log pages read",
      hint: "log 20 pages",
      group: "Log",
      Icon: BookOpen,
      prefixes: ["log", "read"],
      run: (t) => {
        const n = Number(t.match(/\d+/)?.[0] ?? 10);
        readPages(n);
        return `${n} pages logged`;
      },
    },
    {
      id: "spend",
      label: "Add a spend",
      hint: "spent 12 coffee",
      group: "Log",
      Icon: Wallet,
      prefixes: ["spent", "spend", "paid"],
      run: (t) => {
        const amount = Number(t.match(/\d+(\.\d+)?/)?.[0] ?? 0);
        if (!amount) return "Add an amount, like “spent 12 coffee”";
        const label = t.replace(/^(spent|spend|paid)\s*/i, "").replace(/[$₹€£]?\d+(\.\d+)?/, "").trim() || "Spend";
        const d = new Date();
        moneyStore.update((m) => ({ ...m, spends: [...m.spends, { id: Math.random().toString(36).slice(2, 9), label: label[0].toUpperCase() + label.slice(1), amount, cat: "food", at: fmt(d.getHours() * 60 + d.getMinutes()) }] }));
        return `${CURRENCY}${amount} logged`;
      },
    },
  );
  const hs = healthStore.get();
  const hsum = healthSummary(hs);
  const ls = libraryStore.get();
  const js = journalSummary(journalStore.get());

  const doneBlocks = s.blocks.filter((b) => b.end <= minutes).length;
  const stats: DayStat[] = [
    { label: "Tasks ticked", value: s.tasks.filter((t) => t.done).length, of: s.tasks.length, color: "#7c5cff" },
    { label: "Habits", value: s.habits.filter((h) => h.week[day]).length, of: s.habits.length, color: "#e5486a" },
    { label: "Focus sessions", value: s.focus.done, of: s.focus.goal, color: "#0e9f6e" },
    { label: "Blocks done", value: doneBlocks, of: s.blocks.length, color: "#3451e8" },
    { label: "Water", value: hsum.glasses, of: hsum.glassGoal, unit: "glasses", color: "#1d8fe1" },
    { label: "Steps", value: hsum.steps, of: hsum.stepGoal, color: "#0e9f6e" },
    { label: "Pages read", value: ls.pagesLog?.[ls.pagesLog.length - 1] ?? 0, color: "#7c5cff" },
    { label: `Spent (${CURRENCY})`, value: Math.round(spentToday(moneyStore.get())), color: "#d48a00" },
    { label: "Grateful for", value: js.gratitudeToday, of: 3, color: "#e0559b" },
  ];

  const quickAdd = () => quickCapture.open();

  return (
    <div className="flex h-full">
      {/* Floating icon rail */}
      <aside className="hidden shrink-0 py-4 pl-4 md:flex">
        <div className="flex w-[68px] flex-col items-center gap-1.5 rounded-[26px] py-4" style={{ background: "var(--dl-surface)", boxShadow: "var(--dl-shadow)" }}>
          <button
            onClick={quickAdd}
            title="Quick add (N)"
            aria-label="Quick add"
            className="group/plus mb-3 flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md transition-transform hover:scale-110"
            style={{ background: "var(--dl-primary)" }}
          >
            <Plus className="h-5 w-5 transition-transform duration-300 group-hover/plus:rotate-90" strokeWidth={2.5} />
          </button>
          <button
            onClick={() => setCmdOpen(true)}
            title="Search and commands (⌘K)"
            aria-label="Search and commands"
            className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--dl-ink-3)] transition-colors hover:bg-[var(--dl-surface-2)] hover:text-[var(--dl-primary)]"
          >
            <Search className="dl-hop-icon h-[19px] w-[19px]" />
          </button>
          {NAV.map(({ id, label, Icon }) => {
            const on = view === id;
            return (
              <button
                key={id}
                onClick={() => setView(id)}
                title={label}
                aria-label={label}
                className="group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-colors"
                style={{ color: on ? "var(--dl-primary)" : "var(--dl-ink-3)" }}
              >
                {on && <motion.span layoutId="dl-nav-pill" className="absolute inset-0 rounded-2xl" style={{ background: "var(--dl-primary-soft)" }} transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <Icon className="dl-hop-icon relative h-[19px] w-[19px]" />
                <span className="pointer-events-none absolute left-[54px] z-20 -translate-x-1 rounded-lg bg-[var(--dl-solid)] px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
                  {label}
                </span>
              </button>
            );
          })}
          <div className="flex-1" />
          <button onClick={toggleTheme} title={dark ? "Light mode" : "Dark mode"} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} className="group relative flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--dl-ink-3)] hover:bg-[var(--dl-surface-2)]">
            {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-[54px] z-20 -translate-x-1 -translate-y-1/2 rounded-lg bg-[var(--dl-solid)] px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
              {dark ? "Light mode" : "Dark mode"}
            </span>
          </button>
          <button onClick={() => { resetDay(); RESETTERS.forEach((r) => r()); }} title="Reset demo day" aria-label="Reset demo day" className="group relative flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--dl-ink-3)] hover:bg-[var(--dl-surface-2)]">
            <RotateCcw className="h-[18px] w-[18px]" />
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-[54px] z-20 -translate-x-1 -translate-y-1/2 rounded-lg bg-[var(--dl-solid)] px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
              Reset demo day
            </span>
          </button>
          <button type="button" onClick={() => setView("account")} aria-label={`Your account · ${ready}% of today's list ticked`} title="Your account" className="group relative mt-1 cursor-pointer rounded-full transition-transform hover:scale-105">
            <svg width="44" height="44" className="-rotate-90" aria-hidden>
              <circle cx="22" cy="22" r="20" fill="none" stroke="var(--dl-line)" strokeWidth="3" />
              <circle cx="22" cy="22" r="20" fill="none" stroke="var(--dl-mint)" strokeWidth="3" strokeLinecap="round" strokeDasharray="126" strokeDashoffset={126 * (1 - ready / 100)} style={{ transition: "stroke-dashoffset 0.6s" }} />
            </svg>
            <UserAvatar size={33} className="absolute top-[5.5px] left-[5.5px]" />
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-[54px] z-20 -translate-x-1 -translate-y-1/2 rounded-lg bg-[var(--dl-solid)] px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
              Your account · {ready}% of today&apos;s list ticked
            </span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="dl-scroll relative min-w-0 flex-1 overflow-y-auto pb-24 md:pb-10">
        <div className="mx-auto max-w-[1180px] px-3 pt-3 sm:px-6 sm:pt-4">
          {view === "today" && <Today s={s} now={now} onCloseDay={() => setCloseOpen(true)} go={setView} />}
          {view === "calendar" && <CalendarPage />}
          {view === "gym" && <GymPage onOpenNotes={() => setNotesOpen(true)} />}
          {view === "plans" && <PlansPage />}
          {view === "health" && <HealthPage />}
          {view === "money" && <MoneyPage />}
          {view === "family" && <FamilyPage />}
          {view === "library" && <LibraryPage />}
          {view === "journal" && <JournalPage />}
          {view === "account" && <AccountPage />}
        </div>
      </main>

      <LiveFeed />

      {/* Notes: a column on wide screens (can be hidden), a drawer below that */}
      <AnimatePresence initial={false}>
        {notesShown && view !== "gym" && (
          <motion.aside
            key="notes"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 370, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 32 }}
            className="hidden shrink-0 overflow-hidden xl:flex"
          >
            <div className="flex w-[370px] shrink-0 py-4 pr-4">
              <div className="flex w-full overflow-hidden rounded-[26px]" style={{ background: "var(--dl-surface)", boxShadow: "var(--dl-shadow)" }}>
                <NotesPanel s={s} minutes={minutes} onCollapse={() => showNotes(false)} />
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <button
        onClick={() => (window.matchMedia("(min-width: 1280px)").matches ? showNotes(true) : setNotesOpen(true))}
        className={`dl-btn dl-btn-ai fixed right-4 bottom-20 z-10 h-12 rounded-full px-5 shadow-lg md:bottom-6 ${view === "gym" ? "hidden" : notesShown ? "xl:hidden" : ""}`}
      >
        <NotebookPen className="h-4 w-4" /> Notes
      </button>

      {notesOpen && (
        <div className={`fixed inset-0 z-50 flex justify-end bg-black/30 p-2 sm:p-3 ${view === "gym" ? "" : "xl:hidden"}`} onClick={() => setNotesOpen(false)}>
          <div className="dl-in relative flex h-full w-full max-w-[420px] overflow-hidden rounded-[26px] bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setNotesOpen(false)} aria-label="Close notes" className="absolute top-3.5 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5">
              <X className="h-4 w-4" />
            </button>
            <NotesPanel s={s} minutes={minutes} />
          </div>
        </div>
      )}

      <WeeklyReview />
      <QuickCapture />
      <button onClick={quickAdd} aria-label="Quick add" className={`fixed right-4 bottom-[136px] z-10 h-12 w-12 items-center justify-center rounded-full text-white shadow-lg md:hidden ${view === "gym" ? "hidden" : "flex"}`} style={{ background: "var(--dl-primary)" }}>
        <Plus className="h-5 w-5" strokeWidth={2.5} />
      </button>
      <CommandBar open={cmdOpen} setOpen={setCmdOpen} commands={commands} />
      <CloseDay open={closeOpen} onClose={() => setCloseOpen(false)} name={s.name} startMin={minutes} blocks={s.blocks} stats={stats} />

      {/* Bottom bar on phones: four main items plus More */}
      {moreOpen && (
        <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-x-2 bottom-[72px] rounded-[22px] bg-[var(--dl-surface)] p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-3 gap-1">
              {NAV.slice(4).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    setView(id);
                    setMoreOpen(false);
                  }}
                  className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-[16px] text-[11px] font-semibold"
                  style={{ color: view === id ? "var(--dl-primary)" : "var(--dl-ink-2)", background: view === id ? "var(--dl-primary-soft)" : undefined }}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </button>
              ))}
              <button
                onClick={() => {
                  setView("account");
                  setMoreOpen(false);
                }}
                className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-[16px] text-[11px] font-semibold"
                style={{ color: view === "account" ? "var(--dl-primary)" : "var(--dl-ink-2)", background: view === "account" ? "var(--dl-primary-soft)" : undefined }}
              >
                <Users className="h-5 w-5" />
                Account
              </button>
            </div>
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" style={{ borderColor: "var(--dl-line)" }}>
        {NAV.slice(0, 4).map(({ id, label, Icon }) => {
          const on = view === id;
          return (
            <button key={id} onClick={() => setView(id)} className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[9px] font-semibold tracking-tight" style={{ color: on ? "var(--dl-primary)" : "var(--dl-ink-3)" }}>
              <Icon className="h-5 w-5" />
              {label}
            </button>
          );
        })}
        <button onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} aria-label="More pages" className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[9px] font-semibold tracking-tight" style={{ color: moreOpen || NAV.slice(4).some((n) => n.id === view) ? "var(--dl-primary)" : "var(--dl-ink-3)" }}>
          <Menu className="h-5 w-5" />
          More
        </button>
      </nav>
    </div>
  );
}

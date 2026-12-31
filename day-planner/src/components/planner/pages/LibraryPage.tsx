"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, Reorder, useReducedMotion } from "framer-motion";
import { BookMarked, BookOpen, CalendarDays, Check, Flame, GripVertical, Languages, Layers, Pencil, Play, Plus, RotateCcw, Star, Target, Trash2, X } from "lucide-react";
import DayScene from "../DayScene";
import { CountUp, burst, cheer } from "../motion";
import { Metric, Panel, PanelHead } from "../ui";
import {
  BOOK_TONES,
  addBook,
  bookById,
  booksRead,
  editBook,
  finishCurrent,
  hasCover,
  libraryStore,
  patchBook,
  readPages,
  removeBook,
  setCard,
  setPage,
  setStatus,
  startReading,
  updateLearn,
  type Book,
  type BookStatus,
  type LibraryState,
  type Motif,
} from "../data/library";
import { TONE, type Tone } from "../store";

const COVERS = "https://smartduke.studio/demo/day-planner/covers";
const HEAD_PILL = "flex h-11 items-center justify-center gap-2 rounded-full bg-[#0b1030]/35 px-4 text-[14px] font-semibold whitespace-nowrap text-white backdrop-blur-md";
const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const STATUS_TABS: { id: BookStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "read", label: "Read" },
  { id: "reading", label: "Reading" },
  { id: "want", label: "Want" },
];
const SHELF_TONES: Tone[] = ["blue", "coral", "green", "violet", "sun", "sky"];
const EDIT_INPUT = "mt-1 h-11 w-full rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]";
const EDIT_INPUT_STYLE = { borderColor: "var(--dl-line)" };

/* ── Edit sheets: Your books and What you're learning ───────────────────── */

function EditSheet({ open, label, onClose, children }: { open: boolean; label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex justify-end bg-[#0e1530]/30 p-2 sm:p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={label}
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="dl-scroll relative h-full w-full max-w-[520px] overflow-y-auto rounded-[26px] bg-[var(--dl-surface)] p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" onClick={onClose} aria-label={`Close ${label}`} className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--dl-surface-2)]">
              <X className="h-4 w-4" />
            </button>
            {children}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function TonePicker({ tone, onPick }: { tone: Tone; onPick: (t: Tone) => void }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-2">
      {BOOK_TONES.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onPick(t)}
          aria-label={`Colour ${t}`}
          aria-pressed={tone === t}
          className="flex h-8 w-8 items-center justify-center rounded-full"
          style={{ background: TONE[t].bg, outline: tone === t ? "2px solid var(--dl-ink)" : undefined, outlineOffset: 2 }}
        >
          {tone === t && <Check className="h-3.5 w-3.5 text-white" />}
        </button>
      ))}
    </div>
  );
}

function BooksEditor({ s, open, onClose }: { s: LibraryState; open: boolean; onClose: () => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("200");
  const [tone, setTone] = useState<Tone>("blue");

  const reset = () => setEditing(null);
  const close = () => {
    reset();
    onClose();
  };
  const startNew = () => {
    setEditing("new");
    setTitle("");
    setAuthor("");
    setPages("200");
    setTone(BOOK_TONES[s.books.length % BOOK_TONES.length]);
  };
  const startEdit = (b: Book) => {
    setEditing(b.id);
    setTitle(b.title);
    setAuthor(b.author);
    setPages(String(b.pages));
    setTone(b.tone);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || editing === null) return;
    const input = { title, author, pages: Number(pages) || 1, tone };
    if (editing === "new") addBook(input);
    else editBook(editing, input);
    reset();
  };

  return (
    <EditSheet open={open} label="Your books" onClose={close}>
      <h2 className="dl-display pr-14 text-[38px] leading-[1.02]">Your books</h2>
      <div className="mt-5 mb-4 grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
          Books to read this year
          <input
            type="number"
            min={1}
            max={200}
            value={s.goal}
            onChange={(e) => libraryStore.update((st) => ({ ...st, goal: Math.max(1, Math.min(200, Math.round(Number(e.target.value) || 1))) }))}
            className="h-11 w-full min-w-0 rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]"
            style={EDIT_INPUT_STYLE}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
          Pages you read a day
          <input
            type="number"
            min={0}
            max={1000}
            value={s.pace}
            onChange={(e) => libraryStore.update((st) => ({ ...st, pace: Math.max(0, Math.min(1000, Math.round(Number(e.target.value) || 0))) }))}
            className="h-11 w-full min-w-0 rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]"
            style={EDIT_INPUT_STYLE}
          />
        </label>
      </div>
      <button type="button" onClick={startNew} className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] border border-dashed text-[14.5px] font-semibold text-[var(--dl-primary)]" style={{ borderColor: "var(--dl-primary)" }}>
        <Plus className="h-4 w-4" /> Add book
      </button>
      {editing !== null && (
        <form onSubmit={save} className="mt-4 space-y-3 rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}>
          <p className="text-[13px] font-semibold">{editing === "new" ? "New book" : "Edit book"}</p>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Title
            <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Book title" aria-label="Book title" />
          </label>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Author
            <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author name" aria-label="Book author" />
          </label>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Pages
            <input type="number" min={1} max={5000} className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={pages} onChange={(e) => setPages(e.target.value)} aria-label="Book pages" />
          </label>
          <div>
            <p className="text-[12.5px] font-semibold text-[var(--dl-ink-2)]">Cover colour</p>
            <TonePicker tone={tone} onPick={setTone} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!title.trim()} className="dl-btn dl-btn-primary dl-btn-sm">
              {editing === "new" ? "Add book" : "Save changes"}
            </button>
            <button type="button" onClick={reset} className="dl-btn dl-btn-ghost dl-btn-sm">
              Cancel
            </button>
          </div>
        </form>
      )}
      <ul className="mt-4 space-y-2">
        {s.books.map((b) => (
          <li key={b.id} className="flex items-center gap-1 rounded-[18px] bg-[var(--dl-surface-2)] py-1.5 pr-1.5 pl-4">
            <i className="mr-2 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TONE[b.tone].bg }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14.5px] font-semibold">{b.title}</span>
              <span className="block truncate text-[13px] text-[var(--dl-ink-2)]">{b.author}</span>
            </span>
            <button type="button" onClick={() => startEdit(b)} aria-label={`Edit ${b.title}`} title="Edit" className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--dl-ink-2)] hover:text-[var(--dl-ink)]">
              <Pencil className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => removeBook(b.id)} aria-label={`Remove ${b.title}`} title="Remove" className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--dl-ink-2)] hover:text-[var(--dl-coral)]">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {s.books.length === 0 && <p className="mt-4 text-[13px] text-[var(--dl-ink-3)]">No books yet. Add the first one.</p>}
    </EditSheet>
  );
}

function LearnEditor({ s, open, onClose }: { s: LibraryState; open: boolean; onClose: () => void }) {
  const l = s.learn;
  const [cardIdx, setCardIdx] = useState<number | "new" | null>(null);
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const [hint, setHint] = useState("");

  const reset = () => setCardIdx(null);
  const close = () => {
    reset();
    onClose();
  };
  const startNew = () => {
    setCardIdx("new");
    setQ("");
    setA("");
    setHint("");
  };
  const startEdit = (i: number) => {
    setCardIdx(i);
    setQ(l.cards[i].q);
    setA(l.cards[i].a);
    setHint(l.cards[i].hint);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim() || !a.trim() || cardIdx === null) return;
    setCard(cardIdx === "new" ? -1 : cardIdx, { q: q.trim(), a: a.trim(), hint: hint.trim() });
    reset();
  };

  return (
    <EditSheet open={open} label="What you're learning" onClose={close}>
      <h2 className="dl-display pr-14 text-[38px] leading-[1.02]">What you&apos;re learning</h2>
      <div className="mt-5 mb-4 grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
          Language
          <input value={l.name} onChange={(e) => updateLearn({ name: e.target.value })} className="h-11 w-full min-w-0 rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]" style={EDIT_INPUT_STYLE} aria-label="Language" />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
          Lesson
          <input type="number" min={1} max={999} value={l.lesson} onChange={(e) => updateLearn({ lesson: Math.max(1, Math.min(999, Math.round(Number(e.target.value) || 1))) })} className="h-11 w-full min-w-0 rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]" style={EDIT_INPUT_STYLE} aria-label="Lesson" />
        </label>
      </div>
      <button type="button" onClick={startNew} className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] border border-dashed text-[14.5px] font-semibold text-[var(--dl-primary)]" style={{ borderColor: "var(--dl-primary)" }}>
        <Plus className="h-4 w-4" /> Add card
      </button>
      {cardIdx !== null && (
        <form onSubmit={save} className="mt-4 space-y-3 rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}>
          <p className="text-[13px] font-semibold">{cardIdx === "new" ? "New card" : "Edit card"}</p>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Question (English)
            <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={q} onChange={(e) => setQ(e.target.value)} placeholder="The library is open until nine." aria-label="Card question" />
          </label>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Answer ({l.name || "target language"})
            <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={a} onChange={(e) => setA(e.target.value)} placeholder="La biblioteca está abierta hasta las nueve." aria-label="Card answer" />
          </label>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Hint
            <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={hint} onChange={(e) => setHint(e.target.value)} placeholder="abierta · hasta" aria-label="Card hint" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!q.trim() || !a.trim()} className="dl-btn dl-btn-primary dl-btn-sm">
              {cardIdx === "new" ? "Add card" : "Save changes"}
            </button>
            <button type="button" onClick={reset} className="dl-btn dl-btn-ghost dl-btn-sm">
              Cancel
            </button>
          </div>
        </form>
      )}
      <ul className="mt-4 space-y-2">
        {l.cards.map((c, i) => (
          <li key={i} className="flex items-center gap-1 rounded-[18px] bg-[var(--dl-surface-2)] py-2 pr-1.5 pl-4">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold">{c.q}</span>
              <span className="block truncate text-[12.5px] text-[var(--dl-ink-2)]">{c.a}</span>
            </span>
            <button type="button" onClick={() => startEdit(i)} aria-label={`Edit card ${i + 1}`} title="Edit" className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dl-ink-2)] hover:text-[var(--dl-ink)]">
              <Pencil className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setCard(i, null)} aria-label={`Remove card ${i + 1}`} title="Remove" className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dl-ink-2)] hover:text-[var(--dl-coral)]">
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {l.cards.length === 0 && <p className="mt-4 text-[13px] text-[var(--dl-ink-3)]">No cards yet. Add the first one.</p>}
    </EditSheet>
  );
}

/* ── Covers: the real image when we have one, otherwise a drawn cover ─────── */

function MotifArt({ motif, className = "" }: { motif: Motif; className?: string }) {
  const d = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden>
      {motif === "lantern" && (
        <g {...d}>
          <path d="M40 10 v8 M30 18 h20 l-3 8 h-14 z M28 26 h24 v30 h-24 z M33 56 l-3 8 h20 l-3 -8" />
          <circle cx="40" cy="41" r="6" fill="currentColor" opacity="0.5" />
          <path d="M18 41 h-8 M70 41 h-8 M22 26 l-6 -5 M58 26 l6 -5" />
        </g>
      )}
      {motif === "wave" && (
        <g {...d}>
          <path d="M6 34 q 8 -8 17 0 t 17 0 t 17 0 t 17 0" />
          <path d="M6 46 q 8 -8 17 0 t 17 0 t 17 0 t 17 0" />
          <path d="M6 58 q 8 -8 17 0 t 17 0 t 17 0 t 17 0" />
          <circle cx="58" cy="18" r="6" />
        </g>
      )}
      {motif === "sun" && (
        <g {...d}>
          <circle cx="40" cy="40" r="13" />
          {Array.from({ length: 10 }, (_, c) => {
            const a = (c / 10) * Math.PI * 2;
            return <path key={c} d={`M${40 + 20 * Math.cos(a)} ${40 + 20 * Math.sin(a)} L${40 + 28 * Math.cos(a)} ${40 + 28 * Math.sin(a)}`} />;
          })}
        </g>
      )}
      {motif === "leaf" && (
        <g {...d}>
          <path d="M40 70 C 40 50, 40 30, 40 12" />
          <path d="M40 30 C 26 26, 18 16, 20 8 C 32 10, 40 18, 40 30 Z" />
          <path d="M40 44 C 54 40, 62 30, 60 22 C 48 24, 40 32, 40 44 Z" />
          <path d="M40 58 C 28 56, 20 48, 20 40 C 32 42, 40 48, 40 58 Z" />
        </g>
      )}
      {motif === "moon" && (
        <g {...d}>
          <path d="M50 14 A 26 26 0 1 0 64 52 A 20 20 0 1 1 50 14 Z" />
          <path d="M18 18 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 z" />
          <circle cx="62" cy="24" r="1.6" fill="currentColor" />
        </g>
      )}
      {motif === "mountain" && (
        <g {...d}>
          <path d="M6 64 L28 26 L40 44 L52 30 L74 64 Z" />
          <path d="M22 36 L28 26 L34 36" />
          <circle cx="58" cy="16" r="5" />
        </g>
      )}
      {motif === "bird" && (
        <g {...d}>
          <path d="M12 40 q 12 -14 24 0 q 12 -14 24 0" />
          <path d="M30 22 q 6 -6 12 0 q 6 -6 12 0" />
          <path d="M22 58 q 5 -5 10 0 q 5 -5 10 0" />
        </g>
      )}
      {motif === "bread" && (
        <g {...d}>
          <path d="M14 52 C 10 30, 30 20, 40 20 C 50 20, 70 30, 66 52 Z" />
          <path d="M28 30 l6 10 M40 26 l4 12 M52 30 l2 10" />
          <path d="M10 60 h60" />
        </g>
      )}
    </svg>
  );
}

function Cover({ book, className = "", small = false }: { book: Book; className?: string; small?: boolean }) {
  if (hasCover(book.id)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`${COVERS}/${book.id}.webp`} alt={`${book.title} cover`} className={`aspect-[2/3] w-full rounded-[10px] object-cover ${className}`} draggable={false} />;
  }
  return (
    <div className={`relative aspect-[2/3] w-full overflow-hidden rounded-[10px] text-white ${className}`} style={{ background: TONE[book.tone].bg }} role="img" aria-label={`${book.title} cover`}>
      <span className="pointer-events-none absolute -top-[18%] -right-[22%] aspect-square w-[70%] rounded-full bg-white/15" aria-hidden />
      <span className="pointer-events-none absolute -bottom-[14%] -left-[20%] aspect-square w-[55%] rounded-full bg-black/10" aria-hidden />
      <span className="pointer-events-none absolute inset-[6%] rounded-[6px] border border-white/35" aria-hidden />
      <span className="pointer-events-none absolute inset-y-0 left-0 w-[7%] bg-gradient-to-r from-black/25 to-transparent" aria-hidden />
      {small ? (
        <div className="relative flex h-full items-center justify-center">
          <MotifArt motif={book.motif} className="w-[62%] text-white/90" />
        </div>
      ) : (
        <div className="relative flex h-full flex-col items-center justify-between px-[12%] py-[14%] text-center">
          <p className="text-[9px] font-semibold tracking-[0.18em] text-white/85 uppercase">{book.author}</p>
          <MotifArt motif={book.motif} className="w-[52%] text-white/90" />
          <p className="dl-display text-[22px] leading-[1.02]">{book.title}</p>
        </div>
      )}
    </div>
  );
}

/* ── Reading now: the book, its page, and the ribbon that moves with it ───── */

function ReadingNow({ s }: { s: LibraryState }) {
  const reduce = useReducedMotion();
  const book = bookById(s, s.currentId);
  if (!book) {
    return (
      <Panel className="items-center justify-center text-center">
        <BookOpen className="h-8 w-8 text-[var(--dl-ink-3)]" />
        <p className="dl-display mt-3 text-[22px]">Nothing on the go.</p>
        <p className="mt-1 text-[13.5px] text-[var(--dl-ink-2)]">Pick a book from the pile to start.</p>
      </Panel>
    );
  }
  const e = book.page / book.pages;
  const left = book.pages - book.page;
  const days = Math.max(1, Math.ceil(left / Math.max(1, s.pace)));
  const h = new Date();
  h.setDate(h.getDate() + days);
  const due = h.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const chapter = Math.min(24, Math.floor(book.page / 14) + 1);
  const tone = TONE[book.tone];

  return (
    <Panel>
      <PanelHead icon={BookOpen} tone="blue" title="Reading now" sub={`Chapter ${chapter} · ${left} pages left`} />
      <div className="my-auto grid grid-cols-[minmax(0,130px)_minmax(0,1fr)] items-center gap-5 sm:grid-cols-[minmax(0,170px)_minmax(0,1fr)] sm:gap-7">
        <motion.div className="relative" style={{ perspective: 900 }} initial={reduce ? false : { y: 24, rotate: -10, opacity: 0 }} animate={{ y: 0, rotate: -4, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 14, delay: 0.15 }}>
          <motion.div whileHover={reduce ? undefined : { rotateY: -24, rotateX: 4, scale: 1.04 }} transition={{ type: "spring", stiffness: 260, damping: 18 }} className="relative" style={{ transformStyle: "preserve-3d", transform: "rotateY(-14deg)", filter: "drop-shadow(14px 22px 22px rgba(14,21,48,0.28))" }}>
            <span className="absolute top-[2%] right-[-7px] bottom-[2%] w-[8px] rounded-r-[3px]" style={{ background: "repeating-linear-gradient(90deg, #fff 0 1px, #e8ebf4 1px 2px)" }} aria-hidden />
            <Cover book={book} />
            <motion.span className="absolute w-[12px]" style={{ height: 52, top: "calc(100% - 14px)", background: "linear-gradient(180deg, #c93a5a, #ff8fa6 30%, #e5486a)", clipPath: "polygon(0 0,100% 0,100% 100%,50% 84%,0 100%)", transform: "translateZ(-1px)" }} initial={false} animate={{ left: `${8 + 78 * e}%` }} transition={{ type: "spring", stiffness: 120, damping: 16 }} aria-hidden />
          </motion.div>
        </motion.div>
        <div className="min-w-0">
          <h2 className="dl-display text-[28px] leading-[1.05] sm:text-[34px]">{book.title}</h2>
          <p className="mt-1 text-[13.5px] text-[var(--dl-ink-2)]">{book.author}</p>
          <div className="mt-4 flex items-end justify-between gap-2">
            <p className="text-[13px] text-[var(--dl-ink-2)]">
              Page <span className="font-semibold text-[var(--dl-ink)] tabular-nums"><CountUp value={book.page} /></span> of {book.pages}
            </p>
            <p className="dl-display text-[30px] leading-none tabular-nums">
              <CountUp value={Math.round(100 * e)} />%
            </p>
          </div>
          <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-[var(--dl-surface-2)]">
            <motion.div className="h-full rounded-full" style={{ background: tone.bg }} initial={false} animate={{ width: `${100 * e}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
          </div>
          <input type="range" min={0} max={book.pages} value={book.page} onChange={(ev) => setPage(Number(ev.target.value))} className="dl-range mt-3 w-full" style={{ accentColor: tone.ink }} aria-label="Current page" />
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[12.5px] text-[var(--dl-ink-3)]">
            <CalendarDays className="h-3.5 w-3.5" /> Done by {due} at {s.pace} pages a day
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              className="dl-btn dl-btn-primary"
              onClick={(ev) => {
                const r = ev.currentTarget.getBoundingClientRect();
                if (book.page + 10 >= book.pages) {
                  burst(book.page >= book.pages ? ev.clientX : r.left + r.width / 2, r.top, { count: 26, word: "Book finished!" });
                  finishCurrent();
                } else {
                  burst(r.left + r.width / 2, r.top, { count: 8, word: "+10 pages" });
                  readPages(10);
                }
              }}
            >
              +10 pages
            </button>
            <button
              className="dl-btn dl-btn-ghost"
              onClick={(ev) => {
                burst(ev.clientX, ev.clientY, { count: 26, word: "Book finished!" });
                finishCurrent();
              }}
            >
              <Check className="h-4 w-4" /> I finished it
            </button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

/* ── Reading goal: the ring, the pace, and the last 14 days ──────────────── */

function GoalCard({ s }: { s: LibraryState }) {
  const [tip, setTip] = useState<number | null>(null);
  const read = booksRead(s);
  const frac = Math.min(1, read / s.goal);
  const C = 2 * Math.PI * 46;
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 1).getTime();
  const end = new Date(now.getFullYear() + 1, 0, 1).getTime();
  const ahead = read - Math.round(s.goal * ((now.getTime() - start) / (end - start)));
  const daysLeft = Math.ceil((end - now.getTime()) / 86400000);
  const max = Math.max(...s.pagesLog, 40);
  const total = s.pagesLog.reduce((a, b) => a + b, 0);
  const dayLabel = (i: number) => {
    const d = new Date();
    d.setDate(d.getDate() - (s.pagesLog.length - 1 - i));
    return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });
  };

  return (
    <Panel>
      <PanelHead icon={Target} tone="green" title="Reading goal" sub={`${s.goal} books in ${now.getFullYear()}`} />
      <div className="flex items-center gap-5">
        <div className="group relative shrink-0">
          <svg width="116" height="116" viewBox="0 0 116 116" className="-rotate-90 transition-transform duration-500 group-hover:rotate-[-80deg]" aria-hidden>
            <defs>
              <linearGradient id="ll-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#2fd39a" />
                <stop offset="100%" stopColor="#1d8fe1" />
              </linearGradient>
            </defs>
            <circle cx="58" cy="58" r="46" fill="none" stroke="var(--dl-mint-soft)" strokeWidth="11" />
            <motion.circle cx="58" cy="58" r="46" fill="none" stroke="url(#ll-ring)" strokeWidth="11" strokeLinecap="round" strokeDasharray={C} initial={{ strokeDashoffset: C }} whileInView={{ strokeDashoffset: C * (1 - frac) }} viewport={{ once: true }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="dl-display text-[34px] leading-none tabular-nums">
              <CountUp value={read} />
            </p>
            <p className="text-[11px] font-semibold text-[var(--dl-ink-3)]">of {s.goal} books</p>
          </div>
        </div>
        <div className="min-w-0">
          <p className="dl-display text-[22px] leading-tight">{ahead >= 0 ? (ahead === 0 ? "Right on track." : `${ahead} book${ahead > 1 ? "s" : ""} ahead.`) : `${-ahead} behind. Easy catch-up.`}</p>
          <p className="mt-1 text-[13px] text-[var(--dl-ink-2)]">
            {Math.max(0, s.goal - read)} to go · {daysLeft} days left this year
          </p>
          <div className="mt-2 flex flex-wrap gap-[3px]" aria-hidden>
            {Array.from({ length: s.goal }, (_, c) => (
              <motion.span key={c} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ delay: 0.4 + 0.03 * c }} className="h-4 w-[5px] origin-bottom rounded-[2px]" style={{ background: c < read ? TONE[SHELF_TONES[c % 6]].ink : "var(--dl-line)" }} />
            ))}
          </div>
        </div>
      </div>
      <div className="mt-auto pt-6">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--dl-ink-3)] uppercase">Pages a day · last 14 days</p>
          <span className="text-[12.5px] font-semibold text-[var(--dl-ink-2)] tabular-nums">
            <CountUp value={total} /> pages
          </span>
        </div>
        <div className="relative mt-4 flex h-[110px] items-end gap-[5px]" onMouseLeave={() => setTip(null)}>
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed" style={{ bottom: `${(s.pace / max) * 100}%`, borderColor: "var(--dl-line-2)" }}>
            <span className="absolute -top-[18px] left-0 rounded bg-[var(--dl-surface)]/80 px-1 text-[10.5px] font-semibold text-[var(--dl-ink-3)]">avg {s.pace}</span>
          </div>
          {s.pagesLog.map((v, i) => {
            const today = i === s.pagesLog.length - 1;
            const hPct = Math.max(3, (v / max) * 100);
            return (
              <div key={i} className="relative flex h-full min-w-0 flex-1 items-end" onMouseEnter={() => setTip(i)}>
                <motion.div className="w-full rounded-[6px]" style={{ background: today ? "var(--dl-ai)" : tip === i ? "linear-gradient(180deg,#9a7dff,#6a4ae8)" : "linear-gradient(180deg,#5ec8ff,#1d8fe1)", opacity: tip === null || tip === i ? 1 : 0.55 }} initial={{ height: 0 }} whileInView={{ height: `${hPct}%` }} animate={{ height: `${hPct}%` }} viewport={{ once: true }} transition={{ duration: 0.7, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] }} />
                <AnimatePresence>
                  {tip === i && (
                    <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-lg bg-[var(--dl-solid)] px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-white" style={{ bottom: `calc(${hPct}% + 6px)` }}>
                      {dayLabel(i)} · {v} p
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}

/* ── Spanish: a flip card and the week's streak ──────────────────────────── */

function SpanishCard({ s }: { s: LibraryState }) {
  const [flipped, setFlipped] = useState(false);
  const [editing, setEditing] = useState(false);
  const l = s.learn;
  const card = l.cards[l.idx % l.cards.length];
  const day = (new Date().getDay() + 6) % 7;

  const answer = (got: boolean, e: React.MouseEvent) => {
    const last = l.idx + 1 >= l.cards.length;
    if (got) burst(e.clientX, e.clientY, { count: 8, word: last && !l.doneToday ? `${l.streak + 1}-day streak!` : cheer() });
    setFlipped(false);
    libraryStore.update((st) => {
      const d = st.learn;
      const finishes = last && !d.doneToday;
      return {
        ...st,
        learn: {
          ...d,
          idx: (d.idx + 1) % d.cards.length,
          xp: d.xp + (got ? 10 : 2),
          doneToday: d.doneToday || last,
          streak: finishes ? d.streak + 1 : d.streak,
          lesson: finishes ? d.lesson + 1 : d.lesson,
          week: finishes ? d.week.map((v, i) => (i === day ? true : v)) : d.week,
        },
      };
    });
  };

  return (
    <Panel>
      <PanelHead
        icon={Languages}
        tone="coral"
        title={l.name}
        sub={`Lesson ${l.lesson} · card ${(l.idx % l.cards.length) + 1} of ${l.cards.length} · ${l.xp} xp`}
        right={
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => setEditing(true)} className="dl-btn dl-btn-ghost dl-btn-sm" aria-label="Edit: What you're learning">
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
            <span className="dl-chip dl-chip-coral">
              <motion.span animate={{ scale: [1, 1.25, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} className="inline-flex">
                <Flame className="h-3 w-3" />
              </motion.span>
              {l.streak}d
            </span>
          </div>
        }
      />
      <div className="grid gap-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:items-center">
        <div className="h-[150px]" style={{ perspective: 1000 }}>
          <motion.button className="relative h-full w-full text-left" style={{ transformStyle: "preserve-3d" }} animate={{ rotateY: flipped ? 180 : 0 }} transition={{ type: "spring", stiffness: 200, damping: 20 }} onClick={() => setFlipped((v) => !v)} aria-label={flipped ? "Show the question" : "Show the answer"}>
            <div className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[20px] p-4 text-white" style={{ background: TONE.coral.bg, backfaceVisibility: "hidden" }}>
              <span className="pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full bg-white/15" aria-hidden />
              <span className="text-[11px] font-bold tracking-[0.16em] text-white/80 uppercase">Say it in {l.name}</span>
              <p className="dl-display text-[22px] leading-[1.1]">&ldquo;{card.q}&rdquo;</p>
              <span className="text-[11.5px] text-white/80">Tap to flip · hint: {card.hint}</span>
            </div>
            <div className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[20px] p-4 text-white" style={{ background: TONE.violet.bg, backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
              <span className="pointer-events-none absolute -bottom-8 -left-8 h-24 w-24 rounded-full bg-white/15" aria-hidden />
              <span className="text-[11px] font-bold tracking-[0.16em] text-white/80 uppercase">Answer</span>
              <p className="dl-display text-[22px] leading-[1.1]">{card.a}</p>
              <span className="text-[11.5px] text-white/80">Did you get it?</span>
            </div>
          </motion.button>
        </div>
        <div className="flex flex-col gap-5">
          <div className="flex gap-2">
            <button className="dl-btn dl-btn-ghost flex-1" onClick={(e) => answer(false, e)}>
              <RotateCcw className="h-3.5 w-3.5" /> Again
            </button>
            <button className="dl-btn dl-btn-primary flex-1" style={{ background: "var(--dl-coral)", color: "var(--dl-on-tone)" }} onClick={(e) => answer(true, e)}>
              <Check className="h-3.5 w-3.5" /> Got it
            </button>
          </div>
          <div>
            <p className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-[var(--dl-ink-3)] uppercase">This week</p>
            <div className="flex items-center justify-between">
              {DAY_LETTERS.map((d, c) => (
                <div key={c} className="flex flex-col items-center gap-1">
                  <motion.span animate={{ scale: l.week[c] ? 1 : 0.85 }} className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: l.week[c] ? TONE.coral.bg : "var(--dl-surface-2)", color: l.week[c] ? "#fff" : "var(--dl-ink-3)", outline: c === day ? "2px solid var(--dl-coral)" : undefined, outlineOffset: 2 }}>
                    {l.week[c] ? <Flame className="h-3.5 w-3.5" /> : d}
                  </motion.span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <LearnEditor s={s} open={editing} onClose={() => setEditing(false)} />
    </Panel>
  );
}

/* ── Shelf: books as spines, with a sheet that opens for details ─────────── */

function Shelf({ s }: { s: LibraryState }) {
  const reduce = useReducedMotion();
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<BookStatus | "all">("all");
  const shown = s.books.filter((b) => filter === "all" || b.status === filter);
  const count = (st: BookStatus) => s.books.filter((b) => b.status === st).length;

  return (
    <Panel pad={false} className="overflow-hidden">
      <div className="flex flex-col gap-3 p-5 pb-0 sm:p-6 sm:pb-0 md:flex-row md:items-start">
        <div className="mb-0 min-w-0 flex-1">
          <PanelHead icon={BookMarked} tone="violet" title="Your shelf" sub={`${s.books.length} books · hover to pull one out, tap to open it`} className="mb-0" />
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button type="button" onClick={() => setEditing(true)} className="dl-btn dl-btn-ghost dl-btn-sm" aria-label="Edit: Your books">
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
          <div className="flex flex-wrap gap-1 rounded-full bg-[var(--dl-surface-2)] p-1">
            {STATUS_TABS.map((t) => (
              <button key={t.id} onClick={() => setFilter(t.id)} className="h-7 rounded-full px-3 text-[12px] font-semibold transition-colors" style={filter === t.id ? { background: "var(--dl-surface)", color: "var(--dl-ink)", boxShadow: "0 1px 3px rgba(14,21,48,0.12)" } : { background: "transparent", color: "var(--dl-ink-3)" }}>
                {t.label} {t.id === "all" ? s.books.length : count(t.id)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="relative mt-2" style={{ background: "linear-gradient(180deg, var(--dl-surface) 0%, var(--dl-soft-ink) 100%)" }}>
        <div className="dl-hscroll overflow-x-auto pt-10">
          <div className="w-max min-w-full">
            <div className="flex items-end gap-[3px] px-5 sm:px-6">
              <Plant side="left" />
              <div className="w-3" />
              <AnimatePresence initial={false}>
                {shown.map((b) => (
                  <motion.div key={b.id} layout exit={{ opacity: 0, y: 20 }} className="flex items-end">
                    <Spine book={b} current={b.id === s.currentId} reduce={!!reduce} onOpen={() => setOpenId(b.id)} />
                  </motion.div>
                ))}
              </AnimatePresence>
              <div className="w-3" />
              <Plant side="right" />
            </div>
            <div className="relative h-[18px]" style={{ background: "linear-gradient(180deg, #3a4370 0%, #1c2547 100%)" }}>
              <div className="absolute inset-x-0 top-0 h-[3px] bg-white/20" />
            </div>
            <div className="h-[16px]" style={{ background: "linear-gradient(180deg, rgba(14,21,48,0.16), transparent)" }} />
          </div>
        </div>
      </div>
      <BookSheet s={s} id={openId} onClose={() => setOpenId(null)} />
      <BooksEditor s={s} open={editing} onClose={() => setEditing(false)} />
    </Panel>
  );
}

function Plant({ side }: { side: "left" | "right" }) {
  return side === "left" ? (
    <svg width="64" height="150" viewBox="0 0 64 150" className="dl-float shrink-0 self-end" aria-hidden>
      <path d="M32 96 C 30 70, 12 60, 8 40 C 22 46, 30 62, 32 96" fill="#5d9a64" />
      <path d="M32 96 C 34 64, 50 54, 56 30 C 42 40, 34 60, 32 96" fill="#4e8a5a" />
      <path d="M32 96 C 32 72, 28 50, 32 22 C 38 50, 36 72, 32 96" fill="#7fb07d" />
      <path d="M14 96 h36 l-5 50 h-26 z" fill="#ff8a65" />
      <path d="M12 96 h40 v8 h-40 z" fill="#e5486a" />
    </svg>
  ) : (
    <svg width="50" height="120" viewBox="0 0 50 120" className="shrink-0 self-end" aria-hidden>
      <path d="M6 120 V 40 a 20 20 0 0 1 40 0 V 120 z" fill="#0e1530" />
      <circle cx="26" cy="44" r="8" fill="#ffc53d" />
      <path d="M6 108 h40" stroke="#3a4370" strokeWidth="3" />
    </svg>
  );
}

function Spine({ book, current, reduce, onOpen }: { book: Book; current: boolean; reduce: boolean; onOpen: () => void }) {
  const height = 128 + 92 * book.h;
  const light = book.tone === "ink" || book.tone === "blue" || book.tone === "violet";
  const ink = light ? "#fff" : "rgba(14,21,48,0.86)";
  return (
    <motion.button
      onClick={onOpen}
      title={`${book.title} · ${book.author}`}
      aria-label={`${book.title} by ${book.author}`}
      className="relative shrink-0 origin-bottom overflow-hidden rounded-t-[6px] rounded-b-[3px] text-white"
      style={{ width: book.w, height, background: TONE[book.tone].bg, boxShadow: "inset -6px 0 10px -6px rgba(0,0,0,0.35), inset 4px 0 8px -6px rgba(255,255,255,0.5)" }}
      initial={reduce ? false : { y: 40, opacity: 0 }}
      animate={{ y: current ? -16 : 0, rotate: current ? -3 : 0, opacity: book.status === "want" ? 0.78 : 1 }}
      whileHover={reduce ? undefined : { y: -26, rotate: -5, opacity: 1, transition: { type: "spring", stiffness: 420, damping: 18 } }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 260, damping: 22 }}
    >
      <span className="absolute inset-x-[5px] top-[10px] h-[2px] rounded bg-white/55" aria-hidden />
      <span className="absolute inset-x-[5px] top-[15px] h-[1px] rounded bg-white/40" aria-hidden />
      <span className="absolute inset-x-[5px] bottom-[26px] h-[2px] rounded bg-white/45" aria-hidden />
      <span className="dl-display absolute inset-x-0 top-[24px] bottom-[34px] flex items-center justify-center overflow-hidden px-1 text-[15px] leading-none whitespace-nowrap" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", color: ink }}>
        {book.title}
      </span>
      <span className="absolute inset-x-0 bottom-[8px] text-center text-[8.5px] font-bold tracking-wider" style={{ color: light ? "rgba(255,255,255,0.8)" : "rgba(14,21,48,0.6)" }}>
        {book.author
          .split(" ")
          .map((w) => w[0])
          .join("")}
      </span>
      {current && <span className="absolute -top-px right-[22%] h-[34px] w-[7px] rounded-b-[2px]" style={{ background: "#e5486a", clipPath: "polygon(0 0,100% 0,100% 100%,50% 82%,0 100%)" }} aria-hidden />}
    </motion.button>
  );
}

function BookSheet({ s, id, onClose }: { s: LibraryState; id: string | null; onClose: () => void }) {
  const book = bookById(s, id);
  return (
    <AnimatePresence>
      {book && (
        <motion.div className="fixed inset-0 z-50 flex justify-end bg-[#0e1530]/30 p-2 sm:p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.aside initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 60, opacity: 0 }} transition={{ type: "spring", stiffness: 320, damping: 32 }} className="relative h-full w-full max-w-[420px] overflow-y-auto rounded-[26px] bg-[var(--dl-surface)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={book.title}>
            <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--dl-surface-2)]">
              <X className="h-4 w-4" />
            </button>
            <motion.div initial={{ rotate: -8, y: 20, opacity: 0 }} animate={{ rotate: -3, y: 0, opacity: 1 }} transition={{ delay: 0.1, type: "spring", stiffness: 200, damping: 16 }} className="mx-auto mt-4 w-[170px]" style={{ filter: "drop-shadow(0 24px 30px rgba(14,21,48,0.3))" }}>
              <Cover book={book} />
            </motion.div>
            <h2 className="dl-display mt-6 text-center text-[32px] leading-[1.05]">{book.title}</h2>
            <p className="mt-1 text-center text-[14px] text-[var(--dl-ink-2)]">
              {book.author} · {book.pages} pages
            </p>
            <div className="mt-5 flex justify-center gap-1" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <motion.button
                  key={n}
                  role="radio"
                  aria-checked={book.rating === n}
                  aria-label={`${n} stars`}
                  whileHover={{ scale: 1.25, rotate: -10 }}
                  whileTap={{ scale: 0.85 }}
                  onClick={(e) => {
                    if (n === 5) burst(e.clientX, e.clientY, { count: 12, word: "Loved it" });
                    patchBook(book.id, { rating: n });
                  }}
                >
                  <Star className="h-7 w-7" fill={n <= book.rating ? "#ffc53d" : "none"} color={n <= book.rating ? "#d48a00" : "var(--dl-line-2)"} />
                </motion.button>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-3 gap-1 rounded-full border p-1" style={{ borderColor: "var(--dl-line)", background: "var(--dl-surface-2)" }}>
              {(["read", "reading", "want"] as BookStatus[]).map((st) => {
                const on = book.status === st;
                return (
                  <button key={st} onClick={() => setStatus(book.id, st)} className="relative h-9 rounded-full text-[12.5px] font-semibold" style={{ color: on ? "#fff" : "var(--dl-ink-2)" }}>
                    {on && <motion.span layoutId="ll-lib-status" className="absolute inset-0 rounded-full" style={{ background: TONE[book.tone].bg }} />}
                    <span className="relative">{st === "read" ? "Read" : st === "reading" ? "Reading" : "Want to read"}</span>
                  </button>
                );
              })}
            </div>
            {book.status !== "want" && (
              <div className="mt-5">
                <div className="flex justify-between text-[12.5px] text-[var(--dl-ink-2)]">
                  <span>{book.status === "read" ? `Finished ${book.finished ?? ""}` : `Page ${book.page} of ${book.pages}`}</span>
                  <span className="font-semibold">{Math.round((book.page / book.pages) * 100)}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--dl-surface-2)]">
                  <motion.div className="h-full rounded-full" style={{ background: TONE[book.tone].bg }} initial={{ width: 0 }} animate={{ width: `${(book.page / book.pages) * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
                </div>
              </div>
            )}
            <label className="mt-5 block">
              <span className="dl-eyebrow">Your notes</span>
              <textarea className="dl-input mt-2 min-h-[120px]" placeholder="A line you loved, a thought for later…" value={book.notes} onChange={(e) => patchBook(book.id, { notes: e.target.value })} />
            </label>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ── Next up: the pile, made draggable ───────────────────────────────────── */

function NextUp({ s }: { s: LibraryState }) {
  const books = s.queue.map((id) => bookById(s, id)).filter(Boolean) as Book[];
  const pages = books.reduce((a, b) => a + b.pages, 0);
  return (
    <Panel className="flex flex-col">
      <PanelHead icon={Layers} tone="violet" title="Next up" sub={`${books.length} books in the pile · drag to reorder`} />
      <Reorder.Group axis="y" values={s.queue} onReorder={(q) => libraryStore.update((st) => ({ ...st, queue: q }))} className="-mx-2 divide-y divide-[var(--dl-line)]">
        {books.map((b, i) => (
          <Reorder.Item key={b.id} value={b.id} className="group flex h-[64px] cursor-grab items-center gap-3 rounded-xl bg-[var(--dl-surface)] px-2 transition-colors hover:bg-[var(--dl-surface-2)] active:cursor-grabbing" whileDrag={{ scale: 1.03, boxShadow: "0 20px 34px -18px rgba(14,21,48,0.45)", zIndex: 5 }}>
            <span className="w-4 shrink-0 text-center text-[12px] font-semibold text-[var(--dl-ink-3)] tabular-nums group-hover:hidden">{i + 1}</span>
            <GripVertical className="hidden h-4 w-4 shrink-0 text-[var(--dl-ink-3)] group-hover:block" />
            <div className="w-[32px] shrink-0 transition-transform duration-300 group-hover:-rotate-6">
              <Cover book={b} small />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold">{b.title}</p>
              <p className="truncate text-[12px] text-[var(--dl-ink-3)]">
                {b.author} · {b.pages}p
              </p>
            </div>
            <button
              className="dl-btn dl-btn-ghost dl-btn-sm shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                burst(e.clientX, e.clientY, { count: 10, word: "New chapter!" });
                startReading(b.id);
              }}
              aria-label={`Start reading ${b.title}`}
            >
              <Play className="h-3 w-3" /> <span className="hidden sm:inline">Start</span>
            </button>
          </Reorder.Item>
        ))}
      </Reorder.Group>
      {books.length === 0 && <p className="text-[13px] text-[var(--dl-ink-3)]">The pile is empty. Mark books as &ldquo;Want to read&rdquo; on the shelf.</p>}
      {books.length > 0 && (
        <div className="mt-auto grid grid-cols-2 gap-2 pt-5">
          <Metric tone="violet" label="Pages in the pile" value={<CountUp value={pages} />} />
          <Metric tone="blue" label="At your pace" value={<><CountUp value={Math.ceil(pages / Math.max(1, s.pace))} /> days</>} />
        </div>
      )}
    </Panel>
  );
}

/* ── Last 12 weeks: the heatmap, the run, and the stats ──────────────────── */

function HeatCard({ s }: { s: LibraryState }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = s.heat.length;
  let run = 0;
  for (let i = n - 1; i >= 0 && s.heat[i] > 0; i--) run++;
  const color = (v: number) => (v === 0 ? "var(--dl-track)" : v < 12 ? "#c9ecff" : v < 24 ? "#7cc8f5" : v < 36 ? "#3d9be6" : "#2f45d6");
  const dateOf = (i: number) => {
    const d = new Date();
    d.setDate(d.getDate() - (n - 1 - i));
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };

  return (
    <Panel className="flex flex-col">
      <PanelHead
        icon={CalendarDays}
        tone="sky"
        title="Last 12 weeks"
        sub="One square a day, darker means more pages"
        right={
          <span className="dl-chip dl-chip-sky">
            <Flame className="h-3 w-3" /> {run}-day run
          </span>
        }
      />
      <div className="grid grid-flow-col grid-rows-7 gap-[4px]" onMouseLeave={() => setHover(null)}>
        {s.heat.map((v, c) => (
          <motion.span key={c} initial={{ scale: 0, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.006 * c, type: "spring", stiffness: 500, damping: 26 }} whileHover={{ scale: 1.5 }} onMouseEnter={() => setHover(c)} className="aspect-square rounded-[4px]" style={{ background: color(v), outline: c === n - 1 ? "2px solid var(--dl-primary)" : undefined, outlineOffset: 1 }} title={`${dateOf(c)} · ${v} pages`} />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-[11.5px] text-[var(--dl-ink-3)]">
        <span className="min-h-[16px] font-medium text-[var(--dl-ink-2)]">{hover !== null ? `${dateOf(hover)}: ${s.heat[hover]} pages` : "Hover a day"}</span>
        <span className="flex shrink-0 items-center gap-1">
          Less
          {[0, 8, 20, 30, 40].map((v) => (
            <span key={v} className="h-[10px] w-[10px] rounded-[3px]" style={{ background: color(v) }} />
          ))}
          More
        </span>
      </div>
      <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
        <Metric tone="sky" label="Best day" value={<CountUp value={Math.max(...s.heat)} />} sub="pages" />
        <Metric tone="blue" label="Days read" value={<CountUp value={s.heat.filter((v) => v > 0).length} />} sub={`of ${n}`} />
        <Metric tone="violet" label="Average" value={<CountUp value={Math.round(s.heat.reduce((a, b) => a + b, 0) / n)} />} sub="pages a day" />
      </div>
    </Panel>
  );
}

/* ── The page ────────────────────────────────────────────────────────────── */

function LibraryView({ s }: { s: LibraryState }) {
  const read = booksRead(s);
  return (
    <div className="space-y-5 pb-6">
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather="clear" className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="dl-display flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <span>Library</span>
            </h1>
            <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
              {read} of {s.goal} books this year
            </p>
          </div>
          <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
            <p className={HEAD_PILL}>
              <Flame className="h-[18px] w-[18px] text-[#ffb35c]" />
              <span>
                <CountUp value={s.learn.streak} /> days of {s.learn.name}
              </span>
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <ReadingNow s={s} />
        <GoalCard s={s} />
      </div>
      <SpanishCard s={s} />
      <Shelf s={s} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <NextUp s={s} />
        <HeatCard s={s} />
      </div>
    </div>
  );
}

export default function LibraryPage() {
  const s = libraryStore.use();
  if (!s) return null;
  return <LibraryView s={s} />;
}

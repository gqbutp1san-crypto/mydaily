"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Coffee, Flame, Leaf, Moon, Mountain, Sparkles, Sun, Wind, type LucideIcon } from "lucide-react";
import { hasCover, type Book, type Motif } from "../data/library";
import type { Person } from "../data/family";
import { TONE, type Tone } from "../store";

/** Shared building blocks for the seven pages besides Today. */

const ASSETS = "https://smartduke.studio/demo/day-planner";

/** Ink colour for a tone, with the navy tone softened for text on light cards. */
export const toneInk = (tone: Tone) => (TONE[tone].ink === TONE.ink.ink ? "var(--dl-slate)" : TONE[tone].ink);

export function PageTitle({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 pt-2 sm:pt-3">
      <div className="min-w-0">
        <h1 className="dl-display text-[38px] leading-none text-[var(--dl-ink)] sm:text-[46px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-[620px] text-[14px] text-[var(--dl-ink-2)]">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

/** A drawn avatar from a person's look (no photo needed). */
export function Avatar({ person, size = 44, className = "" }: { person: Person; size?: number; className?: string }) {
  const { skin, hair, hairStyle, shirt } = person.look;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 rounded-full ${className}`} style={{ background: TONE[person.tone].soft }} aria-hidden>
      <path d="M10 64c0-12 9-19 22-19s22 7 22 19Z" fill={shirt} />
      <rect x="27" y="34" width="10" height="12" rx="5" fill={skin} />
      <circle cx="32" cy="26" r="14" fill={skin} />
      {hairStyle === "bun" && (
        <>
          <circle cx="32" cy="7" r="6" fill={hair} />
          <path d="M17 26c0-10 7-16 15-16s15 6 15 16c-4-5-8-7-15-7s-11 2-15 7Z" fill={hair} />
        </>
      )}
      {hairStyle === "short" && <path d="M17.5 25c0-9 6.5-15 14.5-15s14.5 6 14.5 15c-3-4-8-6-14.5-6s-11.5 2-14.5 6Z" fill={hair} />}
      {hairStyle === "curly" && (
        <g fill={hair}>
          <circle cx="20" cy="18" r="6" />
          <circle cx="27" cy="12" r="6" />
          <circle cx="36" cy="12" r="6" />
          <circle cx="44" cy="18" r="6" />
          <circle cx="19" cy="27" r="4.5" />
          <circle cx="45" cy="27" r="4.5" />
          <path d="M20 22c2-6 7-9 12-9s10 3 12 9c-4-3-8-4-12-4s-8 1-12 4Z" />
        </g>
      )}
      {hairStyle === "grey" && <path d="M17 26c0-10 7-16 15-16s15 6 15 16c-4-5-8-7-15-7s-11 2-15 7Z" fill={hair} />}
      <circle cx="26.5" cy="26" r="1.5" fill="#1c1a24" />
      <circle cx="37.5" cy="26" r="1.5" fill="#1c1a24" />
      <path d="M27 31c3 2.5 7 2.5 10 0" stroke="#1c1a24" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

const MOTIF: Record<Motif, LucideIcon> = {
  lantern: Flame,
  wave: Wind,
  sun: Sun,
  leaf: Leaf,
  moon: Moon,
  mountain: Mountain,
  bird: Sparkles,
  bread: Coffee,
};

/** A book cover: the real cover image when there is one, else a drawn jacket. */
export function BookCover({ book, className = "" }: { book: Book; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = hasCover(book.id) ? `${ASSETS}/covers/${book.id}.webp` : null;
  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${book.title} cover`} className={`shrink-0 rounded-lg object-cover shadow-md ${className}`} onError={() => setFailed(true)} draggable={false} />;
  }
  const Icon = MOTIF[book.motif];
  return (
    <div className={`flex shrink-0 flex-col justify-between rounded-lg p-2 shadow-md ${className}`} style={{ background: TONE[book.tone].bg, color: "var(--dl-on-tone)" }} aria-hidden>
      <Icon className="h-4 w-4 opacity-90" />
      <span className="line-clamp-2 text-[9px] leading-tight font-semibold">{book.title}</span>
    </div>
  );
}

export interface Bar {
  label: string;
  value: number;
  color?: string;
  muted?: boolean;
}

/** A small animated bar chart with labels under each bar. */
export function Bars({ data, max, height = 140, format }: { data: Bar[]; max?: number; height?: number; format?: (v: number) => string }) {
  const top = Math.max(1, max ?? Math.max(...data.map((d) => d.value)));
  return (
    <div className="flex items-end gap-1.5" style={{ height }} role="img" aria-label="Bar chart">
      {data.map((d, i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${format ? format(d.value) : d.value}`}>
          <motion.span
            className="w-full rounded-lg"
            style={{ background: d.color ?? "var(--dl-primary)", opacity: d.muted ? 0.35 : 1 }}
            initial={{ height: 0 }}
            whileInView={{ height: `${Math.max(2, (d.value / top) * 100)}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: i * 0.03, ease: [0.22, 1, 0.36, 1] }}
          />
          <span className="w-full truncate text-center text-[10px] text-[var(--dl-ink-3)]">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

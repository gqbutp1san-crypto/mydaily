"use client";

import { useRef, useState } from "react";
import { Camera, Clock3, Download, Eye, EyeOff, HardDrive, KeyRound, LogOut, Moon, ShieldAlert, Sun, Upload, UserRound } from "lucide-react";
import DayScene from "../DayScene";
import { Panel, PanelHead } from "../ui";
import {
  accountStore,
  deleteAccount,
  downloadBackup,
  isEmail,
  photoToDataUrl,
  readBackup,
  restoreBackup,
  type AccountState,
} from "../data/account";
import { update as updateDay } from "../store";
import { toggleTheme, useTheme } from "../theme";

const HEAD_PILL = "flex h-11 items-center justify-center gap-2 rounded-full bg-[#0b1030]/35 px-4 text-[14px] font-semibold whitespace-nowrap text-white backdrop-blur-md";

/* ── Avatar: your photo, or your initials on the app gradient ────────────── */

export function Avatar({ name, photo, size, className = "" }: { name: string; photo: string | null; size: number; className?: string }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" draggable={false} style={{ width: size, height: size }} className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  const initials = name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden style={{ width: size, height: size, background: "var(--dl-ai)", fontSize: 0.36 * size }} className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className}`}>
      {initials}
    </span>
  );
}

/** The signed-in user's avatar, for the sidebar and Today. */
export function UserAvatar({ size, className = "" }: { size: number; className?: string }) {
  const u = accountStore.use();
  return <Avatar name={u?.name ?? "Maya Rao"} photo={u?.photo ?? null} size={size} className={className} />;
}

/* ── Small shared pieces ─────────────────────────────────────────────────── */

function Good({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="text-[13.5px] font-semibold text-[var(--dl-mint)]">
      {children}
    </p>
  );
}

function Bad({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-[13.5px] font-semibold text-[var(--dl-coral)]">
      {children}
    </p>
  );
}

function Field({
  label,
  error,
  type = "text",
  value,
  onChange,
  autoComplete,
  rightSlot,
}: {
  label: string;
  error?: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[13.5px]">
        <label className="font-semibold">{label}</label>
      </div>
      <div className="relative">
        <input
          type={type}
          autoComplete={autoComplete}
          aria-invalid={!!error}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`dl-input h-12 w-full rounded-[14px] text-[16px] ${rightSlot ? "pr-12" : ""}`}
          style={error ? { borderColor: "var(--dl-coral)", boxShadow: "0 0 0 3px var(--dl-coral-soft)" } : undefined}
        />
        {rightSlot}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-[12.5px] font-medium text-[var(--dl-coral)]">
          {error}
        </p>
      )}
    </div>
  );
}

/* ── You: name, email, photo ─────────────────────────────────────────────── */

function YouCard({ account }: { account: AccountState }) {
  const [draft, setDraft] = useState<AccountState>(account);
  const [errors, setErrors] = useState<{ name?: string; email?: string; photo?: string }>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = draft.name !== account.name || draft.email !== account.email || draft.photo !== account.photo;
  const change = (patch: Partial<AccountState>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setSaved(false);
    setErrors({});
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      change({ photo: await photoToDataUrl(file) });
    } catch {
      setErrors({ photo: "That file isn't a photo we can open." });
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!draft.name.trim()) errs.name = "Enter your name.";
    if (!isEmail(draft.email)) errs.email = "Enter your email, like maya@example.com.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const next: AccountState = { ...account, name: draft.name.trim(), email: draft.email.trim(), photo: draft.photo };
    accountStore.update(() => next);
    updateDay((st) => ({ ...st, name: next.name.split(/\s+/)[0] }));
    setDraft(next);
    setBusy(false);
    setSaved(true);
  };

  return (
    <Panel>
      <PanelHead icon={UserRound} tone="blue" title="You" sub="Your name is used in the greeting" />
      <div className="mb-5 flex items-center gap-4">
        <Avatar name={draft.name} photo={draft.photo} size={84} />
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept="image/*" hidden aria-label="Choose a photo" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pickPhoto(f); }} />
          <button type="button" onClick={() => fileRef.current?.click()} className="dl-btn dl-btn-ghost h-11">
            <Camera className="h-4 w-4" /> Change photo
          </button>
          {draft.photo && (
            <button type="button" onClick={() => change({ photo: null })} className="h-11 px-3 text-[13.5px] font-semibold text-[var(--dl-ink-2)]">
              Remove
            </button>
          )}
        </div>
      </div>
      {errors.photo && (
        <div className="mb-3">
          <Bad>{errors.photo}</Bad>
        </div>
      )}
      <form noValidate className="flex flex-1 flex-col gap-4" onSubmit={save}>
        <Field label="Name" autoComplete="name" value={draft.name} onChange={(v) => change({ name: v })} error={errors.name} />
        <Field label="Email" type="email" autoComplete="email" value={draft.email} onChange={(v) => change({ email: v })} error={errors.email} />
        <div className="mt-auto flex items-center gap-4 pt-1">
          <button type="submit" disabled={!dirty || busy} className={`dl-btn dl-btn-primary h-12 w-auto px-6 text-[15px] font-semibold ${dirty ? "" : "opacity-50"}`}>
            Save changes
          </button>
          {saved && !dirty && <Good>Saved</Good>}
        </div>
      </form>
    </Panel>
  );
}

/* ── Planning: the hours that “Plan my day” may use, and the look ─────────── */

function PlanningCard({ account }: { account: AccountState }) {
  const dark = useTheme() === "dark";
  const { planStart: start, planEnd: end } = account;
  const left = ((start - 300) / 1140) * 100;
  const right = 100 - ((end - 300) / 1140) * 100;
  const hours = Math.round((end - start) / 60);
  const set = (patch: Partial<AccountState>) => accountStore.update((s) => ({ ...s, ...patch }));

  return (
    <Panel>
      <PanelHead icon={Clock3} tone="violet" title="Planning" sub="“Plan my day” only uses these hours" />
      <div>
        <div className="flex items-end justify-between gap-3">
          <p>
            <span className="block text-[13px] text-[var(--dl-ink-2)]">Start planning at</span>
            <span className="dl-display text-[34px] leading-tight tabular-nums">{fmtMin(start)}</span>
          </p>
          <p className="text-right">
            <span className="block text-[13px] text-[var(--dl-ink-2)]">Stop planning at</span>
            <span className="dl-display text-[34px] leading-tight tabular-nums">{fmtMin(end)}</span>
          </p>
        </div>
        <div className="dl-hours relative mt-3 h-[58px] rounded-[18px]" style={{ background: "linear-gradient(90deg, var(--dl-soft-sun), var(--dl-soft-sky) 45%, var(--dl-soft-violet))" }}>
          <span className="absolute inset-y-0 rounded-[18px]" style={{ left: `${left}%`, right: `${right}%`, background: "var(--dl-ai)" }} />
          <span className="pointer-events-none absolute inset-y-0 flex items-center justify-center text-[13px] font-semibold text-white" style={{ left: `${left}%`, right: `${right}%` }}>
            {hours} {hours === 1 ? "hour" : "hours"}
          </span>
          <input
            type="range"
            min={300}
            max={1440}
            step={30}
            value={start}
            aria-label="Start planning at"
            aria-valuetext={fmtMin(start)}
            onChange={(e) => set({ planStart: Math.min(Number(e.target.value), end - 30) })}
          />
          <input
            type="range"
            min={300}
            max={1440}
            step={30}
            value={end}
            aria-label="Stop planning at"
            aria-valuetext={fmtMin(end)}
            onChange={(e) => set({ planEnd: Math.max(Number(e.target.value), start + 30) })}
          />
        </div>
      </div>
      <div className="mt-auto pt-6">
        <p className="mb-2 text-[13.5px] font-semibold">Look</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Look">
          {[
            { d: false, label: "Light", Icon: Sun },
            { d: true, label: "Dark", Icon: Moon },
          ].map(({ d, label, Icon }) => {
            const on = d === dark;
            return (
              <button
                key={label}
                type="button"
                onClick={() => d !== dark && toggleTheme()}
                aria-pressed={on}
                className="flex h-14 items-center justify-center gap-2 rounded-[16px] border-2 text-[14px] font-semibold"
                style={{ borderColor: on ? "var(--dl-primary)" : "var(--dl-line)", background: on ? "var(--dl-primary-soft)" : undefined }}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}

const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/* ── Password: checked here, never kept by this demo ─────────────────────── */

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [showC, setShowC] = useState(false);
  const [showN, setShowN] = useState(false);
  const [errors, setErrors] = useState<{ current?: string; password?: string }>({});
  const [done, setDone] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setDone(false);
    const errs: typeof errors = {};
    if (!current) errs.current = "Enter your current password.";
    if (next.length < 8) errs.password = "Use at least 8 characters.";
    else if (next === current) errs.password = "Choose a different password.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setCurrent("");
    setNext("");
    setDone(true);
  };

  const eye = (show: boolean, toggle: () => void) => (
    <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={toggle} className="absolute top-0.5 right-0.5 flex h-11 w-11 items-center justify-center text-[var(--dl-ink-2)]">
      {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
    </button>
  );

  return (
    <Panel>
      <PanelHead icon={KeyRound} tone="green" title="Password" sub="At least 8 characters" />
      <form className="flex flex-1 flex-col gap-4" noValidate onSubmit={submit}>
        <Field label="Current password" type={showC ? "text" : "password"} autoComplete="current-password" value={current} onChange={(v) => { setCurrent(v); setDone(false); setErrors((x) => ({ ...x, current: undefined })); }} error={errors.current} rightSlot={eye(showC, () => setShowC((v) => !v))} />
        <Field label="New password" type={showN ? "text" : "password"} autoComplete="new-password" value={next} onChange={(v) => { setNext(v); setDone(false); setErrors((x) => ({ ...x, password: undefined })); }} error={errors.password} rightSlot={eye(showN, () => setShowN((v) => !v))} />
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <button type="submit" className="dl-btn dl-btn-primary h-12 w-auto px-6 text-[15px] font-semibold">
            Change password
          </button>
          {done && <Good>Works. The demo doesn&apos;t keep passwords.</Good>}
        </div>
      </form>
    </Panel>
  );
}

/* ── Your data: download a backup, or put one back ───────────────────────── */

function DataCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState("");
  const row = "flex min-h-[76px] items-center gap-3 rounded-[18px] bg-[var(--dl-surface-2)] px-4 py-3";

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      setPending(await readBackup(file));
    } catch (e) {
      setPending(null);
      setError(e instanceof Error ? e.message : "That file isn't a planner backup.");
    }
  };

  return (
    <Panel delay={0.05}>
      <PanelHead icon={HardDrive} tone="sun" title="Your data" sub="One file with everything in your planner" />
      <div className="space-y-3">
        <div className={row}>
          <p className="flex-1 text-[14px] font-semibold">
            Download a backup
            <span className="block text-[13px] font-normal text-[var(--dl-ink-2)]">Keep a copy, or move to another computer.</span>
          </p>
          <button type="button" onClick={downloadBackup} className="dl-btn dl-btn-ghost h-11 shrink-0">
            <Download className="h-4 w-4" /> Download
          </button>
        </div>
        <div className={row}>
          <p className="flex-1 text-[14px] font-semibold">
            {pending ? "Replace your planner with this backup?" : "Restore a backup"}
            <span className="block text-[13px] font-normal text-[var(--dl-ink-2)]">{pending ? "What you have now will be overwritten." : "Pick a file you downloaded before."}</span>
          </p>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Choose a backup file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pick(f); }} />
          {pending ? (
            <span className="flex shrink-0 flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setPending(null)} className="dl-btn dl-btn-ghost h-11">
                Cancel
              </button>
              <button type="button" onClick={() => restoreBackup(pending)} className="dl-btn dl-btn-primary h-11">
                Replace
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => fileRef.current?.click()} className="dl-btn dl-btn-ghost h-11 shrink-0">
              <Upload className="h-4 w-4" /> Choose file
            </button>
          )}
        </div>
        {error && <Bad>{error}</Bad>}
      </div>
    </Panel>
  );
}

/* ── The page ────────────────────────────────────────────────────────────── */

export default function AccountPage() {
  const account = accountStore.use();
  const [confirm, setConfirm] = useState(false);
  if (!account) return null;

  return (
    <div className="pb-6">
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather="clear" className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <span>Account</span>
            </h1>
            <p className="mt-3 text-[16px] font-medium break-all text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
              {account.email}
            </p>
          </div>
          <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
            <button
              type="button"
              onClick={() => {
                window.location.hash = "today";
              }}
              className={HEAD_PILL}
            >
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <YouCard account={account} />
        <PlanningCard account={account} />
        <PasswordCard />
        <DataCard />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-4 rounded-[22px] border px-5 py-4" style={{ borderColor: confirm ? "var(--dl-coral)" : "var(--dl-line)" }}>
        <ShieldAlert className="h-5 w-5 shrink-0 text-[var(--dl-coral)]" />
        <p className="min-w-[200px] flex-1 text-[14px] font-semibold">
          {confirm ? "Delete everything?" : "Delete account"}
          <span className="block text-[13px] font-normal text-[var(--dl-ink-2)]">{confirm ? "Your plans, notes and lists go too. This can't be undone." : "Removes your account and everything in your planner."}</span>
        </p>
        {confirm ? (
          <span className="flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="dl-btn dl-btn-ghost h-11">
              Keep it
            </button>
            <button type="button" onClick={deleteAccount} className="dl-btn h-11 bg-[#c92f52] text-white">
              Yes, delete
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="dl-btn dl-btn-ghost h-11 text-[var(--dl-coral)]">
            Delete account
          </button>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BellRing, Check, Pencil, PieChart, PiggyBank, Plus, Receipt, Repeat, Trash2, TrendingDown, X } from "lucide-react";
import DayScene from "../DayScene";
import { CountUp, burst, cheer } from "../motion";
import { Eyebrow, Meter, Metric, Panel, PanelHead } from "../ui";
import {
  CATS,
  CURRENCY,
  addBill,
  addJar,
  addSpend,
  daysUntil,
  editBill,
  editJar,
  editSpend,
  isPaid,
  money,
  moneyStore,
  moneySummary,
  monthByCat,
  monthKey,
  nextDue,
  removeBill,
  removeJar,
  removeSpend,
  spentToday,
  type Bill,
  type Cat,
  type Jar,
  type MoneyState,
  type Spend,
} from "../data/money";
import { plansStore } from "../data/plans";
import { TONE, uid, type Tone } from "../store";
import { openGoalSheet } from "./PlansPage";

const HEAD_PILL = "flex h-11 items-center justify-center gap-2 rounded-full bg-[#0b1030]/35 px-4 text-[14px] font-semibold whitespace-nowrap text-white backdrop-blur-md";
const CAT_KEYS = Object.keys(CATS) as Cat[];
const JAR_COLORS: Record<string, [string, string, string]> = {
  sky: ["#bfe6ff", "#5ec8ff", "#1d8fe1"],
  violet: ["#ddd2ff", "#9a7dff", "#6a4ae8"],
  green: ["#c3f2dc", "#2fd39a", "#0e9f6e"],
  coral: ["#ffd3dc", "#ff8fa6", "#e5486a"],
  sun: ["#ffecb3", "#ffd25e", "#f5a700"],
  pink: ["#ffd6eb", "#ff9ccf", "#e0559b"],
  blue: ["#d3dcff", "#4f6bff", "#2f45d6"],
  ink: ["#d6dbec", "#3a4370", "#0e1530"],
};

/* ── Edit sheets: Your budget, Bills and subscriptions, Savings goals ────── */

const EDIT_INPUT = "mt-1 h-11 w-full rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]";
const EDIT_INPUT_STYLE = { borderColor: "var(--dl-line)" };
const EDIT_TONES: Tone[] = ["blue", "coral", "green", "violet", "sun", "sky", "pink", "ink"];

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
      {EDIT_TONES.map((t) => (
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

const AddButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] border border-dashed text-[14.5px] font-semibold text-[var(--dl-primary)]" style={{ borderColor: "var(--dl-primary)" }}>
    <Plus className="h-4 w-4" /> {label}
  </button>
);

const RowButton = ({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" onClick={onClick} aria-label={label} title={danger ? "Remove" : "Edit"} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dl-ink-2)] ${danger ? "hover:text-[var(--dl-coral)]" : "hover:text-[var(--dl-ink)]"}`}>
    {children}
  </button>
);

function BudgetEditor({ s, open, onClose }: { s: MoneyState; open: boolean; onClose: () => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState<Cat>("food");

  const reset = () => setEditing(null);
  const close = () => {
    reset();
    onClose();
  };
  const startNew = () => {
    setEditing("new");
    setLabel("");
    setAmount("");
    setCat("food");
  };
  const startEdit = (r: Spend) => {
    setEditing(r.id);
    setLabel(r.label);
    setAmount(String(r.amount));
    setCat(r.cat);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (editing === null) return;
    const n = Number(amount.replace(/[^\d.]/g, ""));
    if (!n) return;
    const input = { label, amount: n, cat };
    if (editing === "new") addSpend(input);
    else editSpend(editing, input);
    reset();
  };

  return (
    <EditSheet open={open} label="Your budget" onClose={close}>
      <h2 className="dl-display pr-14 text-[38px] leading-[1.02]">Your budget</h2>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
          Daily budget ({CURRENCY})
          <input type="number" min={0} max={100000} value={s.dailyBudget} onChange={(e) => moneyStore.update((st) => ({ ...st, dailyBudget: Math.max(0, Math.min(100000, Math.round((Number(e.target.value) || 0) * 100) / 100)) }))} className="h-11 w-full min-w-0 rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]" style={EDIT_INPUT_STYLE} aria-label="Daily budget" />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
          Monthly budget ({CURRENCY})
          <input type="number" min={0} max={1000000} value={s.monthBudget} onChange={(e) => moneyStore.update((st) => ({ ...st, monthBudget: Math.max(0, Math.min(1000000, Math.round(Number(e.target.value) || 0))) }))} className="h-11 w-full min-w-0 rounded-[13px] border bg-[var(--dl-raised)] px-3 text-[14px] font-medium text-[var(--dl-ink)] outline-none focus:border-[var(--dl-primary)]" style={EDIT_INPUT_STYLE} aria-label="Monthly budget" />
        </label>
      </div>
      <p className="dl-eyebrow mt-6 mb-2">Today&apos;s receipts</p>
      <AddButton label="Add receipt" onClick={startNew} />
      {editing !== null && (
        <form onSubmit={save} className="mt-4 space-y-3 rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}>
          <p className="text-[13px] font-semibold">{editing === "new" ? "New receipt" : "Edit receipt"}</p>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Label
            <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Flat white" aria-label="Receipt label" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Amount ({CURRENCY})
              <input type="number" min={0} step="0.01" className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Receipt amount" />
            </label>
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Category
              <select className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={cat} onChange={(e) => setCat(e.target.value as Cat)} aria-label="Receipt category">
                {CAT_KEYS.map((k) => (
                  <option key={k} value={k}>{CATS[k].label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!Number(amount)} className="dl-btn dl-btn-primary dl-btn-sm">{editing === "new" ? "Add receipt" : "Save changes"}</button>
            <button type="button" onClick={reset} className="dl-btn dl-btn-ghost dl-btn-sm">Cancel</button>
          </div>
        </form>
      )}
      <ul className="mt-4 space-y-2">
        {s.spends.map((r) => (
          <li key={r.id} className="flex items-center gap-1 rounded-[18px] bg-[var(--dl-surface-2)] py-1.5 pr-1.5 pl-4">
            <i className="mr-2 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CATS[r.cat].color }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{r.label}</span>
              <span className="block truncate text-[12.5px] text-[var(--dl-ink-2)]">{CATS[r.cat].label} · {r.at}</span>
            </span>
            <span className="shrink-0 text-[13px] font-semibold tabular-nums">{money(r.amount, r.amount % 1 ? 2 : 0)}</span>
            <RowButton label={`Edit ${r.label}`} onClick={() => startEdit(r)}><Pencil className="h-4 w-4" /></RowButton>
            <RowButton label={`Remove ${r.label}`} danger onClick={() => removeSpend(r.id)}><Trash2 className="h-4 w-4" /></RowButton>
          </li>
        ))}
      </ul>
      {s.spends.length === 0 && <p className="mt-4 text-[13px] text-[var(--dl-ink-3)]">No receipts today. Add the first one.</p>}
    </EditSheet>
  );
}

function BillsEditor({ s, open, onClose }: { s: MoneyState; open: boolean; onClose: () => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState("1");
  const [kind, setKind] = useState<"bill" | "sub">("bill");
  const [tone, setTone] = useState<Tone>("blue");

  const reset = () => setEditing(null);
  const close = () => {
    reset();
    onClose();
  };
  const startNew = () => {
    setEditing("new");
    setName("");
    setAmount("");
    setDay("1");
    setKind("bill");
    setTone(EDIT_TONES[s.bills.length % EDIT_TONES.length]);
  };
  const startEdit = (b: Bill) => {
    setEditing(b.id);
    setName(b.name);
    setAmount(String(b.amount));
    setDay(String(b.day));
    setKind(b.kind);
    setTone(b.tone);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || editing === null) return;
    const input = { name, amount: Number(amount) || 0, day: Number(day) || 1, kind, tone };
    if (editing === "new") addBill(input);
    else editBill(editing, input);
    reset();
  };

  return (
    <EditSheet open={open} label="Bills and subscriptions" onClose={close}>
      <h2 className="dl-display pr-14 text-[38px] leading-[1.02]">Bills &amp; subscriptions</h2>
      <div className="mt-5">
        <AddButton label="Add bill" onClick={startNew} />
      </div>
      {editing !== null && (
        <form onSubmit={save} className="mt-4 space-y-3 rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}>
          <p className="text-[13px] font-semibold">{editing === "new" ? "New bill" : "Edit bill"}</p>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Name
            <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={name} onChange={(e) => setName(e.target.value)} placeholder="Rent" aria-label="Bill name" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Amount ({CURRENCY})
              <input type="number" min={0} step="0.01" className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Bill amount" />
            </label>
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Due day of month
              <input type="number" min={1} max={31} className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={day} onChange={(e) => setDay(e.target.value)} aria-label="Bill due day" />
            </label>
          </div>
          <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
            Type
            <select className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={kind} onChange={(e) => setKind(e.target.value as "bill" | "sub")} aria-label="Bill type">
              <option value="bill">Bill</option>
              <option value="sub">Subscription</option>
            </select>
          </label>
          <div>
            <p className="text-[12.5px] font-semibold text-[var(--dl-ink-2)]">Colour</p>
            <TonePicker tone={tone} onPick={setTone} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!name.trim()} className="dl-btn dl-btn-primary dl-btn-sm">{editing === "new" ? "Add bill" : "Save changes"}</button>
            <button type="button" onClick={reset} className="dl-btn dl-btn-ghost dl-btn-sm">Cancel</button>
          </div>
        </form>
      )}
      <ul className="mt-4 space-y-2">
        {s.bills.map((b) => (
          <li key={b.id} className="flex items-center gap-1 rounded-[18px] bg-[var(--dl-surface-2)] py-1.5 pr-1.5 pl-4">
            <i className="mr-2 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: TONE[b.tone].bg }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{b.name}</span>
              <span className="block truncate text-[12.5px] text-[var(--dl-ink-2)]">{money(b.amount)} · day {b.day} · {b.kind === "sub" ? "Subscription" : "Bill"}</span>
            </span>
            <RowButton label={`Edit ${b.name}`} onClick={() => startEdit(b)}><Pencil className="h-4 w-4" /></RowButton>
            <RowButton label={`Remove ${b.name}`} danger onClick={() => removeBill(b.id)}><Trash2 className="h-4 w-4" /></RowButton>
          </li>
        ))}
      </ul>
      {s.bills.length === 0 && <p className="mt-4 text-[13px] text-[var(--dl-ink-3)]">No bills yet. Add the first one.</p>}
    </EditSheet>
  );
}

function JarsEditor({ s, open, onClose }: { s: MoneyState; open: boolean; onClose: () => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("1000");
  const [saved, setSaved] = useState("0");
  const [monthly, setMonthly] = useState("50");
  const [emoji, setEmoji] = useState("🎯");
  const [tone, setTone] = useState<Tone>("sky");

  const reset = () => setEditing(null);
  const close = () => {
    reset();
    onClose();
  };
  const startNew = () => {
    setEditing("new");
    setName("");
    setGoal("1000");
    setSaved("0");
    setMonthly("50");
    setEmoji("🎯");
    setTone(EDIT_TONES[s.jars.length % EDIT_TONES.length]);
  };
  const startEdit = (j: Jar) => {
    setEditing(j.id);
    setName(j.name);
    setGoal(String(j.goal));
    setSaved(String(j.saved));
    setMonthly(String(j.monthly));
    setEmoji(j.emoji);
    setTone(j.tone);
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || editing === null) return;
    const input = { name, goal: Number(goal) || 1, saved: Number(saved) || 0, monthly: Number(monthly) || 0, tone, emoji };
    if (editing === "new") addJar(input);
    else editJar(editing, input);
    reset();
  };

  return (
    <EditSheet open={open} label="Savings goals" onClose={close}>
      <h2 className="dl-display pr-14 text-[38px] leading-[1.02]">Savings goals</h2>
      <div className="mt-5">
        <AddButton label="Add savings goal" onClick={startNew} />
      </div>
      {editing !== null && (
        <form onSubmit={save} className="mt-4 space-y-3 rounded-2xl p-3" style={{ background: "var(--dl-surface-2)" }}>
          <p className="text-[13px] font-semibold">{editing === "new" ? "New savings goal" : "Edit savings goal"}</p>
          <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-3">
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Name
              <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={name} onChange={(e) => setName(e.target.value)} placeholder="Bali trip" aria-label="Goal name" />
            </label>
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Emoji
              <input className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} aria-label="Goal emoji" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Goal ({CURRENCY})
              <input type="number" min={1} className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={goal} onChange={(e) => setGoal(e.target.value)} aria-label="Goal target" />
            </label>
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Saved ({CURRENCY})
              <input type="number" min={0} className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={saved} onChange={(e) => setSaved(e.target.value)} aria-label="Goal saved" />
            </label>
            <label className="block text-[12.5px] font-semibold text-[var(--dl-ink-2)]">
              Monthly ({CURRENCY})
              <input type="number" min={0} className={EDIT_INPUT} style={EDIT_INPUT_STYLE} value={monthly} onChange={(e) => setMonthly(e.target.value)} aria-label="Goal monthly" />
            </label>
          </div>
          <div>
            <p className="text-[12.5px] font-semibold text-[var(--dl-ink-2)]">Colour</p>
            <TonePicker tone={tone} onPick={setTone} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!name.trim()} className="dl-btn dl-btn-primary dl-btn-sm">{editing === "new" ? "Add goal" : "Save changes"}</button>
            <button type="button" onClick={reset} className="dl-btn dl-btn-ghost dl-btn-sm">Cancel</button>
          </div>
        </form>
      )}
      <ul className="mt-4 space-y-2">
        {s.jars.map((j) => (
          <li key={j.id} className="flex items-center gap-1 rounded-[18px] bg-[var(--dl-surface-2)] py-1.5 pr-1.5 pl-4">
            <span className="mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[15px]" style={{ background: TONE[j.tone].soft }} aria-hidden>{j.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{j.name}</span>
              <span className="block truncate text-[12.5px] text-[var(--dl-ink-2)]">{money(j.saved)} of {money(j.goal)} · {money(j.monthly)}/mo</span>
            </span>
            <RowButton label={`Edit ${j.name}`} onClick={() => startEdit(j)}><Pencil className="h-4 w-4" /></RowButton>
            <RowButton label={`Remove ${j.name}`} danger onClick={() => removeJar(j.id)}><Trash2 className="h-4 w-4" /></RowButton>
          </li>
        ))}
      </ul>
      {s.jars.length === 0 && <p className="mt-4 text-[13px] text-[var(--dl-ink-3)]">No savings goals yet. Add the first one.</p>}
    </EditSheet>
  );
}

/* ── Today's spend: what is left, a quick log, and the receipts ──────────── */

function TodayCard({ s }: { s: MoneyState }) {
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [cat, setCat] = useState<Cat>("food");
  const [editing, setEditing] = useState(false);
  const spent = spentToday(s);
  const left = s.dailyBudget - spent;
  const over = left < 0;

  const log = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount.replace(/[^\d.]/g, ""));
    if (!n) return;
    const at = new Date();
    moneyStore.update((st) => ({
      ...st,
      spends: [
        {
          id: uid(),
          label: label.trim() || CATS[cat].label,
          amount: n,
          cat,
          at: `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`,
        },
        ...st.spends,
      ],
    }));
    setAmount("");
    setLabel("");
    const pill = document.getElementById("dl-left-pill")?.getBoundingClientRect();
    if (pill) burst(pill.left + pill.width / 2, pill.top + pill.height / 2, { count: 10, word: `-${money(n, n % 1 ? 2 : 0)}` });
  };

  const remove = (id: string, x: number, y: number) => {
    burst(x, y, { count: 5 });
    moneyStore.update((st) => ({ ...st, spends: st.spends.filter((r) => r.id !== id) }));
  };

  return (
    <Panel>
      <PanelHead
        icon={Receipt}
        tone="coral"
        title="Today's spend"
        sub={`${money(spent, spent % 1 ? 2 : 0)} spent of ${money(s.dailyBudget)} a day`}
        right={
          <button type="button" onClick={() => setEditing(true)} className="dl-btn dl-btn-ghost dl-btn-sm" aria-label="Edit: Your budget">
            <Pencil className="h-3.5 w-3.5" /> Edit
          </button>
        }
      />
      <BudgetEditor s={s} open={editing} onClose={() => setEditing(false)} />
      <motion.div id="dl-left-pill" layout className="rounded-2xl p-4" style={{ background: over ? "var(--dl-coral-soft)" : "var(--dl-mint-soft)" }}>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold" style={{ color: over ? "var(--dl-coral)" : "var(--dl-mint)" }}>
              {over ? "Over today's budget by" : "Left to spend today"}
            </p>
            <p className="dl-display mt-1 text-[44px] leading-none text-[var(--dl-ink)] tabular-nums">
              {CURRENCY}
              <CountUp value={Math.abs(left)} decimals={left % 1 ? 2 : 0} />
            </p>
          </div>
          <p className="pb-1 text-right text-[12px] text-[var(--dl-ink-2)]">
            {Math.round(100 * Math.min(1, spent / s.dailyBudget))}%
            <span className="block text-[var(--dl-ink-3)]">used</span>
          </p>
        </div>
        <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white">
          {s.spends.map((r) => (
            <motion.span key={r.id} initial={{ width: 0 }} animate={{ width: `${Math.min(100, (r.amount / s.dailyBudget) * 100)}%` }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="h-full border-r-2 border-white" style={{ background: CATS[r.cat].color }} title={`${r.label} · ${money(r.amount, 2)}`} />
          ))}
        </div>
      </motion.div>

      <form onSubmit={log} className="mt-4">
        <div className="flex gap-2">
          <input className="dl-input w-[96px] shrink-0" inputMode="decimal" placeholder={`${CURRENCY}0.00`} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
          <input className="dl-input min-w-0 flex-1" placeholder="What was it?" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="What was it" />
          <button className="dl-btn dl-btn-primary h-10 shrink-0" disabled={!amount}>
            Log
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
          {CAT_KEYS.map((k) => {
            const on = k === cat;
            return (
              <motion.button key={k} type="button" role="radio" aria-checked={on} whileTap={{ scale: 0.9 }} onClick={() => setCat(k)} className="dl-chip h-7 cursor-pointer px-2.5 text-[12px]" style={{ background: on ? CATS[k].color : "var(--dl-surface-2)", color: on ? "#fff" : "var(--dl-ink-2)", border: `1px solid ${on ? CATS[k].color : "var(--dl-line)"}` }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: on ? "var(--dl-surface)" : CATS[k].color }} />
                {CATS[k].label}
              </motion.button>
            );
          })}
        </div>
      </form>

      <Eyebrow className="mt-5" right={<span className="text-[11.5px] text-[var(--dl-ink-3)]">{s.spends.length} today</span>}>
        Receipts
      </Eyebrow>
      <div className="divide-y divide-[var(--dl-line)]">
        <AnimatePresence initial={false}>
          {s.spends.map((r) => (
            <motion.div key={r.id} layout initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30, height: 0 }} className="group flex min-h-[52px] items-center gap-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold" style={{ background: TONE[CATS[r.cat].tone].soft, color: CATS[r.cat].color }}>
                {CATS[r.cat].label[0]}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-medium">{r.label}</p>
                <p className="text-[11.5px] text-[var(--dl-ink-3)]">
                  {r.at} · {CATS[r.cat].label}
                </p>
              </div>
              <span className="text-[13.5px] font-semibold tabular-nums">-{money(r.amount, 2)}</span>
              <button className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--dl-ink-3)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--dl-coral-soft)] hover:text-[var(--dl-coral)] focus:opacity-100 max-sm:opacity-100" onClick={(e) => remove(r.id, e.clientX, e.clientY)} aria-label={`Delete ${r.label}`}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {s.spends.length === 0 && <p className="py-3 text-[13px] text-[var(--dl-ink-3)]">No spending yet today. Nice.</p>}
      </div>
    </Panel>
  );
}

/* ── Donut: where this month's money went, by category ───────────────────── */

function arcAt(a: number, b: number, r = 78) {
  const p = (t: number) => [100 + r * Math.cos(t), 100 + r * Math.sin(t)];
  const [x1, y1] = p(a);
  const [x2, y2] = p(b);
  return `M${x1} ${y1} A${r} ${r} 0 ${+(b - a > Math.PI)} 1 ${x2} ${y2}`;
}

function DonutCard({ s }: { s: MoneyState }) {
  const [active, setActive] = useState<Cat | null>(null);
  const by = monthByCat(s);
  const total = Object.values(by).reduce((a, b) => a + b, 0);
  const keys = (Object.keys(by) as Cat[]).sort((a, b) => by[b] - by[a]);
  const month = new Date().toLocaleDateString("en-GB", { month: "long" });
  const slices = keys.map((k, i) => {
    const start = -Math.PI / 2 + keys.slice(0, i).reduce((a, x) => a + (by[x] / total) * Math.PI * 2, 0);
    const sweep = (by[k] / total) * Math.PI * 2;
    return { c: k, a0: start + 0.0225, a1: start + sweep - 0.0225, mid: start + sweep / 2 };
  });
  const shown = active ? by[active] : total;

  return (
    <Panel className="flex flex-col">
      <PanelHead icon={PieChart} tone="violet" title={`Where ${month} went`} sub={`${money(Math.round(total))} of ${money(s.monthBudget)} budget · hover a slice`} />
      <div className="flex flex-1 flex-col items-center justify-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
        <div className="relative w-[220px] shrink-0">
          <svg viewBox="0 0 200 200" className="block w-full" onMouseLeave={() => setActive(null)} aria-label={`${month} spending by category`}>
            <circle cx="100" cy="100" r="78" fill="none" stroke="var(--dl-surface-2)" strokeWidth="26" />
            {slices.map((sl, i) => {
              const on = active === sl.c;
              const dx = on ? 6 * Math.cos(sl.mid) : 0;
              const dy = on ? 6 * Math.sin(sl.mid) : 0;
              return (
                <motion.path
                  key={sl.c}
                  d={arcAt(sl.a0, sl.a1)}
                  fill="none"
                  stroke={CATS[sl.c].color}
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: active && !on ? 0.35 : 1, x: dx, y: dy, strokeWidth: on ? 34 : 26 }}
                  transition={{ pathLength: { duration: 0.9, delay: 0.2 + 0.12 * i, ease: [0.22, 1, 0.36, 1] }, default: { type: "spring", stiffness: 380, damping: 22 } }}
                  onMouseEnter={() => setActive(sl.c)}
                  onClick={() => setActive(on ? null : sl.c)}
                  className="cursor-pointer"
                />
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <AnimatePresence mode="wait">
              <motion.div key={active ?? "all"} initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
                <p className="text-[11.5px] font-semibold" style={{ color: active ? CATS[active].color : "var(--dl-ink-3)" }}>
                  {active ? CATS[active].label : "This month"}
                </p>
                <p className="dl-display text-[30px] leading-none tabular-nums">{money(Math.round(shown))}</p>
                <p className="mt-0.5 text-[11px] text-[var(--dl-ink-3)]">{active ? `${Math.round((by[active] / total) * 100)}% of spend` : `${money(s.monthBudget)} budget`}</p>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <div className="grid w-full grid-cols-2 gap-1.5 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-1">
          {keys.map((k) => (
            <button key={k} onMouseEnter={() => setActive(k)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(k)} onBlur={() => setActive(null)} className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors" style={{ background: active === k ? "var(--dl-surface-2)" : "transparent" }}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CATS[k].color }} />
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{CATS[k].label}</span>
              <span className="text-[12.5px] text-[var(--dl-ink-2)] tabular-nums">{money(Math.round(by[k]))}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-auto grid grid-cols-3 gap-2 pt-5">
        <Metric label="Biggest" tone={CATS[keys[0]].tone} value={`${Math.round((by[keys[0]] / total) * 100)}%`} sub={CATS[keys[0]].label} />
        <Metric label="Left" tone="green" value={money(Math.max(0, s.monthBudget - total))} sub="this month" />
        <Metric label="Per day" tone="blue" value={money(Math.round(total / new Date().getDate()))} sub="on average" />
      </div>
    </Panel>
  );
}

/* ── Bills: 30 days from today and the list, paid in one tap ─────────────── */

function BillsCard({ s }: { s: MoneyState }) {
  const [active, setActive] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const now = new Date();
  const days = Array.from({ length: 30 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
  const rows = s.bills
    .map((b) => ({ b, in: daysUntil(b.day, now), paid: isPaid(b, now) }))
    .sort((a, b) => Number(a.paid) - Number(b.paid) || a.in - b.in);
  const total = s.bills.reduce((a, b) => a + b.amount, 0);
  const subs = s.bills.filter((b) => b.kind === "sub").reduce((a, b) => a + b.amount, 0);
  const tall = Math.max(1, ...days.map((_, i) => s.bills.filter((b) => daysUntil(b.day, now) === i).length));
  const soon = rows.filter((r) => !r.paid && r.in <= 3);

  const pay = (b: (typeof s.bills)[number], e: React.MouseEvent) => {
    const was = isPaid(b, now);
    moneyStore.update((st) => ({ ...st, bills: st.bills.map((x) => (x.id === b.id ? { ...x, paidMonth: was ? null : monthKey(nextDue(x.day, now)) } : x)) }));
    if (!was) burst(e.clientX, e.clientY, { count: 12, word: cheer() });
  };

  return (
    <Panel>
      <PanelHead
        icon={BellRing}
        tone="sun"
        title="Bills & subscriptions"
        sub={`${money(total)} a month · subscriptions ${money(subs)}`}
        right={
          <div className="flex shrink-0 items-center gap-1.5">
            {soon.length > 0 && (
              <span className="dl-chip dl-chip-coral h-7 px-3 text-[12px] max-sm:hidden">
                <span className="dl-live" /> {soon.length} due in 3 days
              </span>
            )}
            <button type="button" onClick={() => setEditing(true)} className="dl-btn dl-btn-ghost dl-btn-sm" aria-label="Edit: Bills and subscriptions">
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
          </div>
        }
      />
      <BillsEditor s={s} open={editing} onClose={() => setEditing(false)} />
      <div className="dl-hscroll -mx-5 overflow-x-auto px-5 pb-2 sm:-mx-6 sm:px-6">
        <div className="flex min-w-max gap-1.5">
          {days.map((d, i) => {
            const on = s.bills.filter((b) => daysUntil(b.day, now) === i);
            const weekend = d.getDay() === 0 || d.getDay() === 6;
            const today = i === 0;
            return (
              <div key={i} className="flex w-[46px] flex-col items-center">
                <div className="flex flex-col-reverse items-center gap-1 pb-1.5" style={{ height: 32 * tall + 6 }}>
                  {on.map((b, j) => {
                    const paid = isPaid(b, now);
                    return (
                      <motion.span key={b.id} initial={{ y: -16, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: paid ? 0.4 : 1, scale: active === b.id ? 1.25 : 1 }} transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.25 + 0.015 * i + 0.05 * j }} onMouseEnter={() => setActive(b.id)} onMouseLeave={() => setActive(null)} title={`${b.name} · ${money(b.amount)}`} className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm" style={{ background: TONE[b.tone].bg }}>
                        {paid ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : b.name[0]}
                      </motion.span>
                    );
                  })}
                </div>
                <div className="flex w-full flex-col items-center rounded-2xl py-1.5" style={{ background: today ? "var(--dl-primary)" : on.length ? "var(--dl-amber-soft)" : weekend ? "var(--dl-surface-2)" : "transparent", color: today ? "#fff" : "var(--dl-ink)", border: today ? "none" : "1px solid var(--dl-line)" }}>
                  <span className={`text-[10px] font-semibold ${today ? "text-white/80" : "text-[var(--dl-ink-3)]"}`}>{d.toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 2)}</span>
                  <span className="text-[14px] font-semibold tabular-nums">{d.getDate()}</span>
                </div>
                {d.getDate() === 1 && <span className="mt-1 text-[9.5px] font-bold tracking-wider text-[var(--dl-ink-3)] uppercase">{d.toLocaleDateString("en-GB", { month: "short" })}</span>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-6 border-t border-[var(--dl-line)] sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(3,minmax(0,1fr))]">
        {rows.map(({ b, in: daysAway, paid }) => {
          const urgent = !paid && daysAway <= 3;
          return (
            <motion.div key={b.id} layout onMouseEnter={() => setActive(b.id)} onMouseLeave={() => setActive(null)} className="relative flex min-h-[60px] items-center gap-3 border-b border-[var(--dl-line)] py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]" style={{ background: TONE[b.tone].soft, color: TONE[b.tone].ink === TONE.ink.ink ? "var(--dl-slate)" : TONE[b.tone].ink }}>
                {b.kind === "sub" ? <Repeat className="h-4 w-4" /> : <span className="text-[13px] font-bold">{b.name[0]}</span>}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-[13.5px] font-semibold ${paid ? "text-[var(--dl-ink-3)] line-through" : ""}`}>{b.name}</p>
                <p className="text-[12px]" style={{ color: urgent ? "var(--dl-coral)" : "var(--dl-ink-3)" }}>
                  {paid ? "Paid for this cycle" : daysAway === 0 ? "Due today" : daysAway === 1 ? "Due tomorrow" : `Due in ${daysAway} days`} · {money(b.amount)}
                </p>
              </div>
              <button
                onClick={(e) => pay(b, e)}
                className="dl-btn dl-btn-sm shrink-0"
                style={paid ? { background: "var(--dl-mint-soft)", color: "var(--dl-mint)" } : { background: "var(--dl-surface)", border: "1px solid var(--dl-line)", color: "var(--dl-ink)" }}
                aria-pressed={paid}
              >
                {paid && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                {paid ? "Paid" : "Mark as paid"}
              </button>
              <AnimatePresence>
                {paid && (
                  <motion.span initial={{ scale: 2.4, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 0.9, rotate: -16 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ type: "spring", stiffness: 320, damping: 14 }} className="pointer-events-none absolute top-1 right-[70px] rounded-md border-2 bg-white/70 px-2 py-0.5 text-[11px] font-extrabold tracking-[0.2em] uppercase" style={{ borderColor: "var(--dl-mint)", color: "var(--dl-mint)" }} aria-hidden>
                    Paid
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </Panel>
  );
}

/* ── Savings jars: tap the jar or a chip to drop coins in ────────────────── */

function JarCard({ jar }: { jar: Jar }) {
  const [coins, setCoins] = useState<number[]>([]);
  const nextId = useRef(0);
  const goal = plansStore.use()?.goals.find((g) => g.jar === jar.id);
  const frac = Math.min(1, jar.saved / jar.goal);
  const funded = jar.saved >= jar.goal;
  const [light, mid, dark] = JAR_COLORS[jar.tone] ?? JAR_COLORS.sky;
  const level = 76 + (1 - frac) * 146;
  const clip = `dl-jar-${jar.id}`;
  const fillId = `dl-jar-fill-${jar.id}`;
  const toneInk = TONE[jar.tone].ink;

  const monthsLeft = (j: Jar) => {
    const left = j.goal - j.saved;
    if (left <= 0) return "Goal reached";
    const n = Math.ceil(left / Math.max(1, j.monthly));
    const d = new Date();
    d.setMonth(d.getMonth() + n);
    return `${n} mo to go · ${d.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`;
  };

  const drop = (n: number, e: React.MouseEvent<HTMLElement>) => {
    const wasDone = jar.saved < jar.goal && jar.saved + n >= jar.goal;
    moneyStore.update((st) => ({ ...st, jars: st.jars.map((j) => (j.id === jar.id ? { ...j, saved: j.saved + n } : j)) }));
    const id = ++nextId.current;
    setCoins((c) => [...c.slice(-3), id]);
    setTimeout(() => setCoins((c) => c.filter((x) => x !== id)), 950);
    const r = e.currentTarget.getBoundingClientRect();
    if (wasDone) {
      burst(r.left + r.width / 2, r.top - 120, { count: 34, word: `${jar.name} funded!` });
      setTimeout(() => burst(r.left + r.width / 2 - 60, r.top - 160, { count: 20 }), 220);
    } else {
      burst(r.left + r.width / 2, r.top, { count: 8 });
    }
  };

  return (
    <Panel className="relative flex h-full min-w-0 flex-col overflow-hidden">
      <PanelHead
        icon={PiggyBank}
        tone={jar.tone}
        title={jar.name}
        sub={
          <>
            {monthsLeft(jar)}
            {goal && (
              <button
                className="ml-1.5 font-semibold text-[var(--dl-primary)] hover:underline"
                onClick={() => {
                  window.location.hash = "plans";
                  setTimeout(() => openGoalSheet(goal.id), 120);
                }}
              >
                · Goal in Plans ↗
              </button>
            )}
          </>
        }
        right={
          <span className="text-[13px] font-semibold tabular-nums" style={{ color: toneInk }}>
            <CountUp value={Math.round(100 * frac)} />%
          </span>
        }
        className="!mb-3"
      />
      <div className="relative -mx-1 rounded-2xl" style={{ background: `linear-gradient(180deg, transparent 0%, ${TONE[jar.tone].soft} 100%)` }}>
        <motion.div whileHover={{ rotate: [0, -5, 5, -3, 2, 0], transition: { duration: 0.7 } }} whileTap={{ scale: 0.95 }} className="relative mx-auto w-[160px] cursor-pointer" onClick={(e) => drop(10, e)} title={`Tap to add ${money(10)}`} role="button" aria-label={`Tap to add ${money(10)} to ${jar.name}`}>
          {coins.map((id, i) => (
            <span key={id} className="dl-coin absolute top-6 left-1/2 z-10 -ml-3 h-6 w-6 rounded-full border-2 border-[#d48a00] bg-[#ffc53d] text-center text-[11px] leading-[20px] font-bold text-[#8a5a00]" style={{ animationDelay: `${(i % 2) * 0.08}s` }} aria-hidden>
              {CURRENCY}
            </span>
          ))}
          <svg viewBox="0 0 180 240" className="block h-[190px] w-full" aria-hidden>
            <defs>
              <clipPath id={clip}>
                <path d="M40 54 Q30 64 30 94 L30 205 Q30 228 55 228 L125 228 Q150 228 150 205 L150 94 Q150 64 140 54 Z" />
              </clipPath>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={mid} />
                <stop offset="100%" stopColor={dark} />
              </linearGradient>
            </defs>
            <g clipPath={`url(#${clip})`}>
              <rect x="0" y="0" width="180" height="240" fill="#ffffff" opacity="0.6" />
              <g style={{ transform: `translateY(${level}px)`, transition: "transform 1s cubic-bezier(0.34,1.56,0.64,1)" }}>
                <rect x="0" y="0" width="180" height="240" fill={`url(#${fillId})`} />
                <path className="dl-wave" d="M-90 0 Q-67 -8 -45 0 T0 0 T45 0 T90 0 T135 0 T180 0 T225 0 L225 6 L-90 6 Z" fill={light} />
              </g>
              {Array.from({ length: Math.round(12 * frac) }, (_, c) => (
                <ellipse key={c} cx={(50 + ((37 * c) % 82))} cy={222 - 9 * Math.floor(c / 3)} rx="13" ry="4.5" fill="#ffc53d" stroke="#d48a00" strokeWidth="1.2" opacity="0.9" />
              ))}
            </g>
            <path d="M40 54 Q30 64 30 94 L30 205 Q30 228 55 228 L125 228 Q150 228 150 205 L150 94 Q150 64 140 54 Z" fill="none" stroke="#c9d3e6" strokeWidth="3" />
            <path d="M44 92 L44 190" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" opacity="0.75" />
            <rect x="34" y="34" width="112" height="22" rx="6" fill={dark} opacity="0.85" />
            <rect x="34" y="34" width="112" height="7" rx="3" fill="#ffffff" opacity="0.35" />
            <g transform="rotate(-4 90 150)">
              <rect x="58" y="128" width="64" height="34" rx="5" fill="#ffffff" opacity="0.92" />
              <text x="90" y="143" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0e1530">
                {money(jar.saved)}
              </text>
              <text x="90" y="155" textAnchor="middle" fontSize="8.5" fill="#8a91ab">
                of {money(jar.goal)}
              </text>
            </g>
          </svg>
          <AnimatePresence>
            {funded && (
              <motion.span initial={{ scale: 2.2, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: -14 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }} className="absolute top-[86px] left-1/2 -ml-[52px] rounded-full border-[3px] border-dashed bg-white/80 px-3 py-1 text-[13px] font-extrabold tracking-[0.18em] uppercase backdrop-blur" style={{ borderColor: "var(--dl-mint)", color: "var(--dl-mint)" }}>
                Funded
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      <div className="mt-3">
        <Meter pct={frac} tone={jar.tone} />
        <p className="mt-2 flex justify-between text-[12px] text-[var(--dl-ink-3)]">
          <span>
            <b className="font-semibold text-[var(--dl-ink)]">{money(jar.saved)}</b> of {money(jar.goal)}
          </span>
          <span>{money(jar.monthly)} / month</span>
        </p>
      </div>
      <div className="mt-auto flex gap-2 pt-4">
        {[25, 100].map((n) => (
          <button key={n} className="dl-btn dl-btn-ghost h-9 flex-1 px-0" onClick={(e) => drop(n, e)}>
            +{money(n)}
          </button>
        ))}
        <button className="dl-btn h-9 flex-[1.4] px-0" style={{ background: toneInk, color: "var(--dl-on-tone)" }} onClick={(e) => drop(jar.monthly, e)} title="Add this month's saving">
          <Plus className="dl-hop-icon h-4 w-4" /> {money(jar.monthly)}
        </button>
      </div>
    </Panel>
  );
}

/* ── Six months: a smooth line, a dashed budget, a dot per month ─────────── */

function monthsPath(points: [number, number][]) {
  return points.reduce((d, p, i) => {
    if (i === 0) return `M${p[0]} ${p[1]}`;
    const prev = points[i - 1];
    const prev2 = points[i - 2] ?? prev;
    const next = points[i + 1] ?? p;
    const c1 = [prev[0] + (p[0] - prev2[0]) / 6, prev[1] + (p[1] - prev2[1]) / 6];
    const c2 = [p[0] - (next[0] - prev[0]) / 6, p[1] - (next[1] - prev[1]) / 6];
    return `${d} C${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p[0]} ${p[1]}`;
  }, "");
}

function MonthsCard({ s }: { s: MoneyState }) {
  const [active, setActive] = useState<number | null>(null);
  const g = s.months;
  const top = 1.12 * Math.max(s.monthBudget, ...g.map((m) => m.spent));
  const X = (i: number) => 44 + (i / (g.length - 1)) * 578;
  const Y = (v: number) => 18 + (1 - v / top) * 148;
  const pts = g.map((m, i) => [X(i), Y(m.spent)] as [number, number]);
  const D = monthsPath(pts);
  const area = `${D} L${X(g.length - 1)} 166 L${X(0)} 166 Z`;
  const by = Y(s.monthBudget);
  const avg = g.reduce((a, b) => a + b.spent, 0) / g.length;
  const last = g[g.length - 1];
  const under = Math.round(((s.monthBudget - last.spent) / s.monthBudget) * 100);
  const tick = (v: number) => (v >= 1000 ? `${money(v / 1000, 1)}k` : money(v));

  return (
    <Panel>
      <PanelHead
        icon={TrendingDown}
        tone="sky"
        title="Six months of spending"
        sub={
          <>
            Averaging {money(Math.round(avg))} a month · {last.m} is <b className="text-[var(--dl-mint)]">{under}% under</b> budget
          </>
        }
        right={
          <div className="hidden items-center gap-3 text-[12px] text-[var(--dl-ink-2)] sm:flex">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-4 rounded-full" style={{ background: "var(--dl-ai)" }} /> Spent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: "var(--dl-coral)" }} /> Budget
            </span>
          </div>
        }
      />
      <div className="dl-hscroll -mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <div className="relative min-w-[560px]">
          <svg viewBox="0 0 640 200" className="block w-full" onMouseLeave={() => setActive(null)}>
            <defs>
              <linearGradient id="dl-trend-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7c5cff" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#3451e8" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="dl-trend-line" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#3451e8" />
                <stop offset="60%" stopColor="#7c5cff" />
                <stop offset="100%" stopColor="#c55cf5" />
              </linearGradient>
            </defs>
            {Array.from({ length: Math.floor(top / 500) + 1 }, (_, i) => 500 * i).map((v) => (
              <g key={v}>
                <line x1="44" x2="622" y1={Y(v)} y2={Y(v)} stroke="var(--dl-track)" />
                <text x="36" y={Y(v) + 4} textAnchor="end" fontSize="10.5" fill="var(--dl-ink-3)">
                  {tick(v)}
                </text>
              </g>
            ))}
            <motion.path d={area} fill="url(#dl-trend-area)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.6 }} />
            <motion.path d={D} fill="none" stroke="url(#dl-trend-line)" strokeWidth="3.5" strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }} />
            <line x1="44" x2="622" y1={by} y2={by} stroke="#e5486a" strokeWidth="1.5" strokeDasharray="6 6" />
            <text x="622" y={by - 6} textAnchor="end" fontSize="10.5" fontWeight="600" fill="#e5486a">
              Budget {money(s.monthBudget)}
            </text>
            {active !== null && <line x1={X(active)} x2={X(active)} y1="18" y2="166" stroke="#3451e8" strokeWidth="1.5" strokeDasharray="3 4" />}
            {pts.map(([x, y], i) => (
              <g key={g[i].m}>
                <motion.circle cx={x} cy={y} fill="var(--dl-surface)" stroke={g[i].spent > s.monthBudget ? "#e5486a" : "#7c5cff"} strokeWidth="3" initial={{ r: 0 }} animate={{ r: active === i ? 8 : 5 }} transition={{ r: { type: "spring", stiffness: 400, damping: 16, delay: active === null ? 0.9 + 0.08 * i : 0 } }} />
                <text x={x} y="190" textAnchor="middle" fontSize="11.5" fontWeight={active === i ? 700 : 500} fill={active === i ? "var(--dl-ink)" : "var(--dl-ink-3)"}>
                  {g[i].m}
                </text>
                <rect x={x - 578 / (g.length - 1) / 2} y="0" width={578 / (g.length - 1)} height="200" fill="transparent" className="cursor-crosshair" onMouseEnter={() => setActive(i)} onClick={() => setActive(i)} />
              </g>
            ))}
          </svg>
          <AnimatePresence>
            {active !== null && (
              <motion.div initial={{ opacity: 0, y: 6, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1, left: `${(X(active) / 640) * 100}%`, top: `${(pts[active][1] / 200) * 100}%` }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 32 }} className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl px-3 py-2 text-white shadow-lg" style={{ background: "var(--dl-solid)" }}>
                <p className="text-[11px] text-white/70">{g[active].m}</p>
                <p className="text-[15px] font-semibold tabular-nums">{money(g[active].spent)}</p>
                <p className="text-[11px]" style={{ color: g[active].spent > s.monthBudget ? "#ff8fa6" : "#7be3bd" }}>
                  {g[active].spent > s.monthBudget ? `${money(g[active].spent - s.monthBudget)} over` : `${money(s.monthBudget - g[active].spent)} under`}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Panel>
  );
}

/* ── The page ────────────────────────────────────────────────────────────── */

function MoneyView({ s }: { s: MoneyState }) {
  const [jarsEditing, setJarsEditing] = useState(false);
  const sum = moneySummary(s);
  const nb = sum.nextBill;
  const when = nb ? `${nb.name} is due ${nb.days === 0 ? "today" : nb.days === 1 ? "tomorrow" : `in ${nb.days} days`}` : "Every bill is paid";

  return (
    <div className="space-y-5 pb-6">
      <header className="relative z-20 mb-5">
        <div className="absolute inset-0">
          <DayScene phase="day" minutes={720} weather="clear" className="h-full !rounded-[28px]" />
        </div>
        <div className="pointer-events-none relative flex min-h-[236px] flex-col gap-5 p-5 pb-16 max-sm:justify-between sm:min-h-[230px] sm:flex-row sm:justify-between sm:p-8">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-4 text-[54px] leading-none text-white sm:text-[68px]" style={{ textShadow: "0 2px 30px rgba(10,16,48,.35)" }}>
              <span>Money</span>
            </h1>
            <p className="mt-3 text-[16px] font-medium text-white" style={{ textShadow: "0 1px 12px rgba(10,16,48,.5)" }}>
              {when}
            </p>
          </div>
          <div className="pointer-events-auto flex max-w-full shrink-0 items-start gap-2 self-start">
            <p className={HEAD_PILL}>
              <PiggyBank className="h-[18px] w-[18px]" />
              <span>
                <CountUp value={sum.savedPct} />% of your goals saved
              </span>
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
        <DonutCard s={s} />
        <TodayCard s={s} />
      </div>
      <BillsCard s={s} />
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="dl-eyebrow">Savings goals</p>
          <button type="button" onClick={() => setJarsEditing(true)} className="dl-btn dl-btn-ghost dl-btn-sm" aria-label="Edit: Savings goals">
            <Pencil className="h-3.5 w-3.5" /> Edit savings
          </button>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-[repeat(3,minmax(0,1fr))]">
          {s.jars.map((j) => (
            <JarCard key={j.id} jar={j} />
          ))}
        </div>
        {s.jars.length === 0 && <p className="text-[13px] text-[var(--dl-ink-3)]">No savings goals yet. Add the first one.</p>}
        <JarsEditor s={s} open={jarsEditing} onClose={() => setJarsEditing(false)} />
      </div>
      <MonthsCard s={s} />
    </div>
  );
}

export default function MoneyPage() {
  const s = moneyStore.use();
  if (!s) return null;
  return <MoneyView s={s} />;
}

"use client";

import { registerStore } from "../kv";

export interface AccountState {
  v: 1;
  name: string;
  email: string;
  photo: string | null; // data URL or image URL; null shows your initials
  planStart: number; // minutes from midnight
  planEnd: number;
}

/** Change this to your own default avatar. */
export const DEFAULT_PHOTO = "https://smartduke.studio/demo/day-planner/family/maya.webp";

export const SEED: AccountState = {
  v: 1,
  name: "Maya Rao",
  email: "maya@example.com",
  photo: DEFAULT_PHOTO,
  planStart: 8 * 60,
  planEnd: 21 * 60,
};

export const accountStore = registerStore<AccountState>("planner_account_v1", SEED);

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Square-crop a photo to 256 px and return it as a small JPEG data URL. */
export async function photoToDataUrl(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  c.getContext("2d")?.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
  return c.toDataURL("image/jpeg", 0.86);
}

/* ── Your data: one file with every planner store ────────────────────────── */

const PREFIX = "planner_";

function plannerKeys() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(PREFIX) && k !== "planner_notes_shown") keys.push(k);
  }
  return keys;
}

export interface Backup {
  app: "day-planner";
  version: 1;
  exportedAt: string;
  data: Record<string, string>;
}

export function downloadBackup() {
  const data: Record<string, string> = {};
  plannerKeys().forEach((k) => {
    const v = localStorage.getItem(k);
    if (v != null) data[k] = v;
  });
  const payload: Backup = { app: "day-planner", version: 1, exportedAt: new Date().toISOString(), data };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `day-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Read a backup file and return what it holds. Throws a friendly message on a bad file. */
export async function readBackup(file: File): Promise<Record<string, string>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("That file isn't a planner backup.");
  }
  const data = (parsed as Partial<Backup> | null)?.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("That file isn't a planner backup.");
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!k.startsWith(PREFIX)) throw new Error("That file isn't a planner backup.");
    if (typeof v !== "string") throw new Error("That file isn't a planner backup.");
    out[k] = v;
  }
  if (Object.keys(out).length === 0) throw new Error("That backup is empty.");
  return out;
}

/** Replace everything the planner keeps with the backup, then reload. */
export function restoreBackup(data: Record<string, string>) {
  plannerKeys().forEach((k) => localStorage.removeItem(k));
  Object.entries(data).forEach(([k, v]) => localStorage.setItem(k, v));
  window.location.hash = "today";
  window.location.reload();
}

/** Delete every planner store on this device and start fresh. */
export function deleteAccount() {
  plannerKeys().forEach((k) => localStorage.removeItem(k));
  try {
    localStorage.removeItem("planner_notes_shown");
  } catch {
    /* storage blocked */
  }
  window.location.hash = "today";
  window.location.reload();
}

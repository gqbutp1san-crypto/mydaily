"use client";

import type { Weather } from "../DayScene";

/**
 * Real weather for the sky on the Today page.
 *
 * Location comes from a free IP lookup (no permission prompt, city-level).
 * Weather comes from Open-Meteo (free, no key). Result is cached for 30
 * minutes in localStorage. If either call fails, the page keeps its demo sky.
 */

export interface LiveWeather {
  id: Weather;
  temp: number; // °C, rounded
  place: string;
  at: number; // ms timestamp of the fetch
}

const KEY = "planner_weather_live_v1";
const MAX_AGE = 30 * 60 * 1000;
const FALLBACK = { lat: 51.5072, lon: -0.1276, place: "London" };

/** WMO weather code → one of the four skies the scene draws. */
function skyFromCode(code: number): Weather {
  if (code === 0 || code === 1) return "clear";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) return "rain";
  return "cloudy";
}

async function getJson(url: string, ms: number): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

let cached: LiveWeather | null | undefined;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Last live weather, if it is still fresh. Same object every call (safe for useSyncExternalStore). */
export function getLiveWeather(): LiveWeather | null {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const w = JSON.parse(raw) as LiveWeather;
      if (w && typeof w.temp === "number" && typeof w.id === "string" && Date.now() - w.at < MAX_AGE) cached = w;
    }
  } catch {
    /* ignore */
  }
  return cached;
}

export function subscribeWeather(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}

function saveLiveWeather(w: LiveWeather) {
  cached = w;
  try {
    localStorage.setItem(KEY, JSON.stringify(w));
  } catch {
    /* storage blocked: still works for this visit */
  }
  emit();
}

/** Fetch location (IP) and current weather. Returns null if anything fails. */
export async function refreshLiveWeather(): Promise<LiveWeather | null> {
  let loc = FALLBACK;
  try {
    const ip = (await getJson("https://ipwho.is/", 4500)) as { success?: boolean; latitude?: number; longitude?: number; city?: string; region?: string; country?: string };
    if (ip?.success && typeof ip.latitude === "number" && typeof ip.longitude === "number") {
      loc = { lat: ip.latitude, lon: ip.longitude, place: ip.city || ip.region || ip.country || "Here" };
    }
  } catch {
    /* keep the fallback city */
  }
  try {
    const j = (await getJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code&timezone=auto`,
      7000,
    )) as { current?: { temperature_2m?: number; weather_code?: number } };
    const temp = j?.current?.temperature_2m;
    const code = j?.current?.weather_code;
    if (typeof temp !== "number" || typeof code !== "number") return null;
    const live: LiveWeather = { id: skyFromCode(code), temp: Math.round(temp), place: loc.place, at: Date.now() };
    saveLiveWeather(live);
    return live;
  } catch {
    return null;
  }
}

/** True when live weather was fetched within the last 30 minutes. */
export const liveWeatherFresh = (w: LiveWeather | null) => !!w && Date.now() - w.at < MAX_AGE;

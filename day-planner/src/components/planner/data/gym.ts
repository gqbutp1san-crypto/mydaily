"use client";

import { registerStore } from "../kv";
import { EXERCISE_DB, LEGACY_MOVE_MATCH } from "./exerciseDb";

/**
 * Gym: the day's workout flow (a list of exercises with time each), plus the
 * minutes logged for each day. Edit SEED to change the demo a new visitor sees.
 */
export type GroupId = "strength" | "hypertrophy" | "cardio" | "core" | "mobility" | "warmup" | "recovery";

export interface Move {
  id: string;
  name: string;
  cue: string;
  group: GroupId;
  legacy?: boolean; // starter move, hidden from the picker unless it is in the flow
  timed?: boolean; // hold or move for time: reps are seconds per set
  bw?: boolean; // bodyweight move: the default weight is 0 kg
  source?: boolean; // added from free-exercise-db (new move, shown in the picker)
}

export const GYM_GROUPS: { id: GroupId; name: string }[] = [
  { id: "strength", name: "Strength" },
  { id: "hypertrophy", name: "Hypertrophy" },
  { id: "cardio", name: "Cardio & endurance" },
  { id: "core", name: "Core" },
  { id: "mobility", name: "Mobility & flexibility" },
  { id: "warmup", name: "Warm-up & activation" },
  { id: "recovery", name: "Recovery & cooldown" },
];

export interface WorkoutLog {
  date: string; // YYYY-MM-DD
  min: number;
}

/** What one exercise asks for: sets, reps (or seconds if the move is timed), weight in kg, rest in seconds. */
export interface ExercisePlan {
  sets: number;
  reps: number;
  weight: number; // kg, 0 = bodyweight
  rest: number; // seconds between sets
}

export type SetType = "warmup" | "normal" | "drop" | "failure";

export const SET_TYPE_LABEL: Record<SetType, string> = {
  warmup: "Warmup",
  normal: "Normal",
  drop: "Drop",
  failure: "Failure",
};

/** What one set actually was: reps done (or seconds for timed moves) and the weight used. */
export interface SetResult {
  reps: number;
  weight: number; // kg, 0 = bodyweight
  type?: SetType; // missing = "normal" (old data)
  done?: boolean; // missing = true for saved results (old data)
}

/** Today's workout table: every row, including sets not done yet. */
export interface ActiveWorkout {
  date: string; // YYYY-MM-DD
  sets: Record<string, SetResult[]>; // per exercise id
  startedAt?: number | null; // epoch ms of the first action today; null = not started
}

/** One finished exercise in a saved workout. */
export interface MoveResult {
  date: string; // YYYY-MM-DD
  sets: SetResult[];
}

/** One saved workout: the date and the exercises done, in order. */
export interface GymSession {
  date: string; // YYYY-MM-DD
  flow: string[]; // exercise ids, in order
}

export interface GymState {
  v: 1;
  flow: string[]; // exercise ids, in order
  minutes: number; // kept from v1 data; the timer now adds up the plans
  plans: Record<string, ExercisePlan>; // per exercise id; a missing entry uses the move's default
  results: Record<string, MoveResult[]>; // per exercise id, oldest first; the last entry is "last time"
  sessions: GymSession[]; // saved workouts, oldest first
  log: WorkoutLog[];
  active?: ActiveWorkout; // working sets for today; missing on old data and rebuilt on read
  supersets?: Record<string, string>; // exercise id -> next exercise id in the same superset
}

const BASE_MOVES: Move[] = [
  // The eight starter moves (used by the presets and the seed)
  { id: "squat", name: "Squat", cue: "Chest up. Sit back.", group: "strength", legacy: true, bw: true },
  { id: "pushup", name: "Push-up", cue: "Straight line. Lower with control.", group: "strength", legacy: true, bw: true },
  { id: "lunge", name: "Lunge", cue: "Step long. Both knees bent.", group: "strength", legacy: true, bw: true },
  { id: "plank", name: "Plank", cue: "Brace your core. Squeeze your glutes.", group: "core", legacy: true, timed: true },
  { id: "row", name: "Bent-over row", cue: "Pull to your ribs. Squeeze your back.", group: "strength", legacy: true, bw: true },
  { id: "press", name: "Shoulder press", cue: "Press up. Ribs down.", group: "strength", legacy: true, bw: true },
  { id: "bridge", name: "Glute bridge", cue: "Push through your heels.", group: "warmup", legacy: true },
  { id: "stretch", name: "Hamstring stretch", cue: "Hinge forward. Keep your back long.", group: "recovery", legacy: true },

  // 1. Strength Training
  { id: "bench-press", name: "Barbell Bench Press", cue: "Lower to your chest. Press up.", group: "strength" },
  { id: "barbell-squat", name: "Barbell Squat", cue: "Brace. Sit back and drive up.", group: "strength" },
  { id: "deadlift", name: "Conventional Deadlift", cue: "Hinge. Push the floor away.", group: "strength" },
  { id: "overhead-press", name: "Overhead Press", cue: "Press up. Ribs down.", group: "strength" },
  { id: "barbell-row", name: "Barbell Bent-Over Row", cue: "Pull to your ribs. Squeeze your back.", group: "strength" },
  { id: "pullup", name: "Weighted Pull-Up", cue: "Pull your chest to the bar.", group: "strength" },
  { id: "incline-press", name: "Incline Barbell Press", cue: "Press up and back over your shoulders.", group: "strength" },
  { id: "hip-thrust", name: "Barbell Hip Thrust", cue: "Drive your hips up. Squeeze your glutes.", group: "strength" },
  { id: "rdl", name: "Romanian Deadlift", cue: "Hinge back. Keep the bar close.", group: "strength" },
  { id: "dips", name: "Weighted Dips", cue: "Lower with control. Press up.", group: "strength" },

  // 2. Hypertrophy Training
  { id: "bicep-curl", name: "Dumbbell Bicep Curl", cue: "Curl up. Elbows stay still.", group: "hypertrophy" },
  { id: "lateral-raise", name: "Dumbbell Lateral Raise", cue: "Lift to your shoulders. Soft elbows.", group: "hypertrophy" },
  { id: "chest-fly", name: "Cable Chest Fly", cue: "Bring your hands together.", group: "hypertrophy" },
  { id: "leg-extension", name: "Leg Extension", cue: "Straighten your knees. Squeeze your quads.", group: "hypertrophy" },
  { id: "leg-curl", name: "Seated Leg Curl", cue: "Curl your heels back.", group: "hypertrophy" },
  { id: "triceps-pushdown", name: "Cable Triceps Pushdown", cue: "Push down. Elbows stay at your sides.", group: "hypertrophy" },
  { id: "incline-curl", name: "Incline Dumbbell Curl", cue: "Curl up. Keep your back on the bench.", group: "hypertrophy" },
  { id: "pec-deck", name: "Pec Deck Fly", cue: "Bring your elbows together.", group: "hypertrophy" },
  { id: "db-chest-press", name: "Dumbbell Chest Press", cue: "Press up. Lower with control.", group: "hypertrophy" },
  { id: "calf-raise", name: "Standing Calf Raise", cue: "Rise on your toes. Hold, then lower.", group: "hypertrophy" },

  // 3. Cardio & Endurance
  { id: "treadmill", name: "Treadmill Running", cue: "Run tall. Land under your hips.", group: "cardio" },
  { id: "cycling", name: "Stationary Cycling", cue: "Keep a steady pace.", group: "cardio" },
  { id: "rowing-machine", name: "Rowing Machine", cue: "Push with your legs, then pull.", group: "cardio" },
  { id: "elliptical", name: "Elliptical Training", cue: "Push and pull in a smooth stride.", group: "cardio" },
  { id: "jump-rope", name: "Jump Rope", cue: "Small hops. Quick wrists.", group: "cardio" },
  { id: "stair-climber", name: "Stair Climber", cue: "Step up. Stand tall.", group: "cardio" },
  { id: "high-knees", name: "High Knees", cue: "Drive your knees up.", group: "cardio" },
  { id: "mountain-climbers", name: "Mountain Climbers", cue: "Drive your knees in. Hips stay low.", group: "cardio" },
  { id: "burpees", name: "Burpees", cue: "Squat, kick back, hop up.", group: "cardio" },
  { id: "jumping-jacks", name: "Jumping Jacks", cue: "Jump your feet wide. Arms up.", group: "cardio" },

  // 4. Core Training
  { id: "forearm-plank", name: "Forearm Plank", cue: "Brace your core. Squeeze your glutes.", group: "core", timed: true },
  { id: "russian-twist", name: "Russian Twist", cue: "Rotate side to side.", group: "core" },
  { id: "hanging-leg-raise", name: "Hanging Leg Raise", cue: "Lift your legs. No swinging.", group: "core" },
  { id: "bicycle-crunch", name: "Bicycle Crunch", cue: "Elbow to knee. Slow and steady.", group: "core" },
  { id: "dead-bug", name: "Dead Bug", cue: "Reach long. Keep your back flat.", group: "core" },
  { id: "ab-wheel", name: "Ab Wheel Rollout", cue: "Roll out slow. Pull back with your core.", group: "core" },
  { id: "reverse-crunch", name: "Reverse Crunch", cue: "Curl your hips up.", group: "core" },
  { id: "side-plank", name: "Side Plank", cue: "Stack your hips. Hold tall.", group: "core", timed: true },
  { id: "hollow-hold", name: "Hollow Body Hold", cue: "Press your back down. Reach long.", group: "core", timed: true },
  { id: "woodchopper", name: "Cable Woodchopper", cue: "Rotate across your body.", group: "core" },

  // 5. Mobility & Flexibility
  { id: "cat-cow", name: "Cat-Cow", cue: "Round and arch your back.", group: "mobility" },
  { id: "worlds-greatest-stretch", name: "World's Greatest Stretch", cue: "Lunge low. Rotate open.", group: "mobility" },
  { id: "hip-90-90", name: "90/90 Hip Stretch", cue: "Sit tall. Switch sides.", group: "mobility" },
  { id: "thoracic-rotation", name: "Thoracic Rotation", cue: "Turn your chest. Follow your hand.", group: "mobility" },
  { id: "squat-hold", name: "Deep Squat Hold", cue: "Sink low. Chest up.", group: "mobility" },
  { id: "shoulder-pass", name: "Shoulder Pass-Through", cue: "Move the stick back, then up.", group: "mobility" },
  { id: "hip-flexor-stretch", name: "Kneeling Hip Flexor Stretch", cue: "Tuck your hips. Lean forward.", group: "mobility" },
  { id: "ankle-stretch", name: "Ankle Dorsiflexion Stretch", cue: "Push your knee over your toes.", group: "mobility" },
  { id: "seated-hamstring", name: "Seated Hamstring Stretch", cue: "Hinge forward. Keep your back long.", group: "mobility" },
  { id: "childs-pose", name: "Child's Pose", cue: "Reach long. Let your hips sink.", group: "mobility" },

  // 6. Warm-up & Activation
  { id: "arm-circles", name: "Arm Circles", cue: "Small circles. Then big.", group: "warmup" },
  { id: "leg-swings", name: "Leg Swings", cue: "Swing with control.", group: "warmup" },
  { id: "glute-bridge", name: "Glute Bridge", cue: "Push through your heels. Squeeze your glutes.", group: "warmup" },
  { id: "bodyweight-squat", name: "Bodyweight Squat", cue: "Chest up. Sit back.", group: "warmup" },
  { id: "bird-dog", name: "Bird Dog", cue: "Reach opposite arm and leg.", group: "warmup" },
  { id: "walking-lunges", name: "Walking Lunges", cue: "Step long. Both knees bent.", group: "warmup" },
  { id: "band-pull-apart", name: "Band Pull-Apart", cue: "Pull the band to your chest.", group: "warmup" },
  { id: "inchworm", name: "Inchworm", cue: "Walk your hands out. Fold forward.", group: "warmup" },
  { id: "scapular-pushup", name: "Scapular Push-Up", cue: "Push the floor away.", group: "warmup" },
  { id: "torso-rotation", name: "Standing Torso Rotation", cue: "Rotate side to side.", group: "warmup" },

  // 7. Recovery & Cooldown
  { id: "spinal-twist", name: "Supine Spinal Twist", cue: "Let your knees fall to one side.", group: "recovery" },
  { id: "lying-hamstring", name: "Lying Hamstring Stretch", cue: "Lift one leg. Keep it long.", group: "recovery" },
  { id: "figure-four", name: "Figure Four Stretch", cue: "Cross your ankle. Pull your knee in.", group: "recovery" },
  { id: "quad-stretch", name: "Standing Quadriceps Stretch", cue: "Pull your heel to your glutes.", group: "recovery" },
  { id: "shoulder-stretch", name: "Cross-Body Shoulder Stretch", cue: "Pull your arm across.", group: "recovery" },
  { id: "calf-stretch", name: "Wall Calf Stretch", cue: "Press your heel down.", group: "recovery" },
  { id: "knees-to-chest", name: "Knees-to-Chest Stretch", cue: "Hug your knees.", group: "recovery" },
  { id: "supine-butterfly", name: "Supine Butterfly Stretch", cue: "Let your knees fall open.", group: "recovery" },
  { id: "neck-stretch", name: "Neck Side Stretch", cue: "Tilt your ear to your shoulder.", group: "recovery" },
  { id: "breathing", name: "Diaphragmatic Breathing", cue: "Breathe in through your nose. Fill your belly.", group: "recovery" },
];

const cueFrom = (name: string, steps: string[]) => {
  const first = (steps[0] ?? "").replace(/\s+/g, " ").trim();
  if (!first) return name;
  if (first.length <= 110) return first;
  return `${first.slice(0, 107).replace(/\s+\S*$/, "")}…`;
};

/** Source exercises that have no old move linked to them, added as new moves. */
const linkedSourceIds = new Set(Object.values(LEGACY_MOVE_MATCH).filter(Boolean));
const SOURCE_MOVES: Move[] = EXERCISE_DB.filter((e) => !linkedSourceIds.has(e.id)).map((e) => ({
  id: e.id,
  name: e.name,
  cue: cueFrom(e.name, e.instructions),
  group: e.group,
  source: true,
  ...(e.equipment === "bodyweight" ? { bw: true } : {}),
}));

/** Old moves first (ids unchanged), then the new moves from free-exercise-db. */
export const GYM_MOVES: Move[] = [...BASE_MOVES, ...SOURCE_MOVES];

export const GYM_PRESETS: { name: string; flow: string[] }[] = [
  { name: "Warm up", flow: ["squat", "lunge", "plank", "stretch"] },
  { name: "Full body", flow: ["squat", "pushup", "lunge", "plank", "row", "press", "bridge", "stretch"] },
  { name: "Core & arms", flow: ["pushup", "plank", "row", "press", "bridge"] },
];

export const moveById = (id: string) => GYM_MOVES.find((m) => m.id === id) ?? GYM_MOVES[0];

/* ── Plans: sets, reps, weight and rest ──────────────────────────────────── */

const TIMED_GROUPS: GroupId[] = ["cardio", "mobility", "recovery"];

/** A move is timed if it says so, or if it belongs to a group done for time. */
export const isTimed = (m: Move) => m.timed ?? TIMED_GROUPS.includes(m.group);

const PLAN_DEFAULT: Record<GroupId, ExercisePlan> = {
  strength: { sets: 4, reps: 8, weight: 40, rest: 90 },
  hypertrophy: { sets: 3, reps: 12, weight: 14, rest: 60 },
  cardio: { sets: 3, reps: 60, weight: 0, rest: 45 },
  core: { sets: 3, reps: 12, weight: 0, rest: 45 },
  mobility: { sets: 2, reps: 30, weight: 0, rest: 15 },
  warmup: { sets: 2, reps: 10, weight: 0, rest: 20 },
  recovery: { sets: 1, reps: 30, weight: 0, rest: 15 },
};

/** The default plan for a move: from its group; timed moves count reps as seconds, bodyweight moves weigh 0. */
export const planFor = (m: Move): ExercisePlan => {
  const d = PLAN_DEFAULT[m.group];
  const timedHold = isTimed(m) && !TIMED_GROUPS.includes(m.group);
  return { ...d, reps: timedHold ? 30 : d.reps, weight: m.bw ? 0 : d.weight };
};

/** The plan saved for an exercise, or the move's default (also covers old data without plans). */
export const planOf = (s: GymState, id: string): ExercisePlan => s.plans?.[id] ?? planFor(moveById(id));

/** Seconds one work set takes: reps × 4 for rep moves, or the held seconds for timed moves. */
export const workSeconds = (m: Move, p: ExercisePlan) => (isTimed(m) ? Math.max(5, Math.round(p.reps)) : Math.max(15, Math.round(p.reps * 4)));

/** One step of the timer: a work set or the rest before the next set. */
export interface Segment {
  index: number; // which exercise in the flow
  set: number; // 1-based set number (for rest: the set that comes next)
  rest: boolean;
  sec: number;
}

/** The whole flow as work and rest steps, in order. */
export function buildSegments(s: GymState): Segment[] {
  const out: Segment[] = [];
  s.flow.forEach((id, index) => {
    const m = moveById(id);
    const p = planOf(s, id);
    const sets = Math.max(1, Math.round(p.sets));
    for (let set = 1; set <= sets; set++) {
      out.push({ index, set, rest: false, sec: workSeconds(m, p) });
      if (set < sets && p.rest > 0) out.push({ index, set: set + 1, rest: true, sec: Math.round(p.rest) });
    }
  });
  return out;
}

/** Total seconds of the flow, sets and rest included. */
export const workoutSeconds = (s: GymState) => buildSegments(s).reduce((n, sg) => n + sg.sec, 0);

/** Whole minutes for the flow, at least 1. */
export const workoutMinutes = (s: GymState) => Math.max(1, Math.round(workoutSeconds(s) / 60));

/** Smallest and largest value for each plan field; timed moves count reps as seconds. */
export function planRange(m: Move, field: keyof ExercisePlan): [number, number] {
  if (field === "sets") return [1, 10];
  if (field === "reps") return isTimed(m) ? [5, 600] : [1, 100];
  if (field === "weight") return [0, 300];
  return [0, 600];
}

/** Keep a plan value inside its range: whole steps, and weight in whole and half kilos. */
export function clampPlan(m: Move, field: keyof ExercisePlan, raw: number): number {
  const [min, max] = planRange(m, field);
  const v = Math.max(min, Math.min(max, raw));
  return field === "weight" ? Math.round(v * 2) / 2 : Math.round(v);
}

/** Change one plan field of a move by delta; the plan is saved under the move id. */
export function stepPlan(s: GymState, id: string, field: keyof ExercisePlan, delta: number): GymState {
  const m = moveById(id);
  const p = planOf(s, id);
  return { ...s, plans: { ...s.plans, [id]: { ...p, [field]: clampPlan(m, field, p[field] + delta) } } };
}

/**
 * The plan to suggest next time, from the last saved result: add weight when every set hit the
 * plan reps and weight. If not, or when the move is bodyweight or timed, add reps or seconds.
 * Returns null when there is no reason to change the plan.
 */
export function nextPlan(m: Move, p: ExercisePlan, last: MoveResult | undefined): ExercisePlan | null {
  if (!last?.sets.length || !last.sets.every((x) => x.reps >= p.reps)) return null;
  if (isTimed(m)) {
    const reps = clampPlan(m, "reps", p.reps + 5);
    return reps > p.reps ? { ...p, reps } : null;
  }
  // Weighted moves add 2.5 kg, and only after the plan weight was done. Bodyweight moves add a rep.
  const weighted = p.weight > 0;
  if (!last.sets.every((x) => (weighted ? x.weight >= p.weight : x.weight === 0))) return null;
  const field = weighted ? "weight" : "reps";
  const next = { ...p };
  next[field] = clampPlan(m, field, p[field] + (weighted ? 2.5 : 1));
  return next[field] > p[field] ? next : null;
}

/** "3 × 12 · 14 kg" or "3 × 30 sec". */
export const planLabel = (m: Move, p: ExercisePlan) => (isTimed(m) ? `${p.sets} × ${p.reps} sec` : `${p.sets} × ${p.reps}${p.weight > 0 ? ` · ${p.weight} kg` : ""}`);

/** What one work set asks for: "12 reps · 14 kg" or "30 sec". */
export const setLabel = (m: Move, p: ExercisePlan) => (isTimed(m) ? `${p.reps} sec` : `${p.reps} reps${p.weight > 0 ? ` · ${p.weight} kg` : ""}`);

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** The date `n` days from today (local time), as YYYY-MM-DD. */
export function dayOffset(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
}

export const todayISO = () => iso(new Date());

export const fmtDate = (date: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", opts);

/** Seed: the last four weeks look like the demo — 10 workouts and 154 minutes. */
const SEED_LOG: [number, number][] = [
  [-18, 14],
  [-15, 16],
  [-12, 16],
  [-11, 16],
  [-9, 16],
  [-8, 16],
  [-5, 10],
  [-4, 16],
  [-2, 24],
  [-1, 10],
];

const SEED_FLOW = ["squat", "pushup", "lunge", "plank", "row", "press", "bridge", "stretch"];

/** Weights used in the demo results for two moves that can be done with dumbbells. */
const SEED_WEIGHT: Record<string, number> = { row: 12, press: 10 };

/** Demo results: each seed workout left a result for every move in the seed flow. */
const SEED_RESULTS: Record<string, MoveResult[]> = (() => {
  const out: Record<string, MoveResult[]> = {};
  SEED_LOG.forEach(([offset], i) => {
    const date = dayOffset(offset);
    const last = i === SEED_LOG.length - 1;
    const early = i < 3;
    for (const id of SEED_FLOW) {
      const m = moveById(id);
      const p = planFor(m);
      const sets = Array.from({ length: p.sets }, (_, k) => {
        const missed = id === "lunge" && last && k === p.sets - 1;
        const reps = Math.max(1, p.reps - (early ? 2 : 0) - (missed ? 1 : 0));
        return { reps, weight: SEED_WEIGHT[id] ?? p.weight };
      });
      out[id] = [...(out[id] ?? []), { date, sets }];
    }
  });
  return out;
})();

export const SEED: GymState = {
  v: 1,
  flow: SEED_FLOW,
  minutes: 16,
  plans: {},
  results: SEED_RESULTS,
  sessions: SEED_LOG.map(([offset]) => ({ date: dayOffset(offset), flow: SEED_FLOW })),
  log: SEED_LOG.map(([offset, min]) => ({ date: dayOffset(offset), min })),
};

export const gymStore = registerStore<GymState>("planner_gym_v1", SEED);

export const minutesOn = (log: WorkoutLog[], date: string) => log.find((l) => l.date === date)?.min ?? 0;

/** The latest saved result for a move, if any (old data without results gives undefined). */
export const lastResult = (s: GymState, id: string): MoveResult | undefined => {
  const list = s.results?.[id];
  return list?.length ? list[list.length - 1] : undefined;
};

/** "4 × 10 / 10 / 9 / 8 reps · 14 kg" or "2 × 30 / 25 sec". */
export const lastLabel = (m: Move, r: MoveResult) => {
  const reps = r.sets.map((x) => x.reps).join("/");
  if (isTimed(m)) return `${r.sets.length} × ${reps} sec`;
  const ws = r.sets.map((x) => x.weight);
  const same = ws.every((w) => w === ws[0]);
  return `${r.sets.length} × ${reps} reps${ws[0] > 0 ? ` · ${same ? ws[0] : ws.join("/")} kg` : ""}`;
};

/** Sets done and kilos lifted (reps × weight, rep moves only) for a list of exercise sets. */
export const volumeOf = (items: { id: string; sets: SetResult[] }[]) => {
  let sets = 0;
  let kg = 0;
  for (const it of items) {
    sets += it.sets.length;
    if (isTimed(moveById(it.id))) continue;
    for (const x of it.sets) kg += x.reps * x.weight;
  }
  return { sets, kg: Math.round(kg) };
};

/** Sets done and kilos lifted from saved results between two dates, both included. */
export const volumeBetween = (s: GymState, from: string, to: string) => {
  const results = s.results ?? {};
  const items: { id: string; sets: SetResult[] }[] = [];
  for (const id of Object.keys(results)) {
    for (const r of results[id]) {
      if (r.date >= from && r.date <= to) items.push({ id, sets: r.sets });
    }
  }
  return volumeOf(items);
};

/** Saved results for one day, with the index of each entry in its move's list. */
export function resultsOn(s: GymState, date: string): { id: string; index: number; result: MoveResult }[] {
  const out: { id: string; index: number; result: MoveResult }[] = [];
  const results = s.results ?? {};
  for (const id of Object.keys(results)) {
    results[id].forEach((result, index) => {
      if (result.date === date) out.push({ id, index, result });
    });
  }
  return out;
}

/** Remove one saved result of a move. */
export function deleteResult(s: GymState, id: string, index: number): GymState {
  const list = s.results?.[id] ?? [];
  return { ...s, results: { ...s.results, [id]: list.filter((_, j) => j !== index) } };
}

export const setTypeOf = (r: SetResult): SetType => r.type ?? "normal";
export const isSetDone = (r: SetResult) => r.done !== false;

const blankRows = (p: ExercisePlan): SetResult[] =>
  Array.from({ length: p.sets }, () => ({ reps: p.reps, weight: p.weight, type: "normal", done: false }));

/**
 * Today's per-set table. Old data has no `active` field: it is built from the
 * plan and from today's saved results, which count as done normal sets.
 */
export function activeWorkout(s: GymState): ActiveWorkout {
  const today = todayISO();
  const prev = s.active?.date === today ? (s.active.sets ?? {}) : {};
  const sets: Record<string, SetResult[]> = {};
  for (const id of s.flow) {
    const stored = prev[id];
    if (stored) {
      sets[id] = stored;
      continue;
    }
    const rows = blankRows(planOf(s, id));
    const saved = (s.results?.[id] ?? []).filter((r) => r.date === today).flatMap((r) => r.sets);
    saved.forEach((r, i) => {
      const set: SetResult = { ...r, type: setTypeOf(r), done: true };
      if (i < rows.length) rows[i] = { ...rows[i], ...set };
      else rows.push(set);
    });
    sets[id] = rows;
  }
  return { date: today, sets, startedAt: s.active?.date === today ? (s.active.startedAt ?? null) : null };
}

/** Save the active table and mirror its done sets into today's results (history and charts). */
export function saveActive(s: GymState, active: ActiveWorkout): GymState {
  const results = { ...s.results };
  for (const [id, rows] of Object.entries(active.sets)) {
    const list = results[id] ?? [];
    const at = list.findIndex((r) => r.date === active.date);
    const doneSets: SetResult[] = rows.filter(isSetDone).map((r) => ({
      reps: r.reps,
      weight: r.weight,
      ...(r.type && r.type !== "normal" ? { type: r.type } : {}),
    }));
    let next = list;
    if (at >= 0) {
      next = doneSets.length ? list.map((r, i) => (i === at ? { date: active.date, sets: doneSets } : r)) : list.filter((_, i) => i !== at);
    } else if (doneSets.length) {
      next = [...list, { date: active.date, sets: doneSets }];
    }
    if (next.length) results[id] = next;
    else delete results[id];
  }
  return { ...s, active, results };
}

/** Superset links that are still valid: neighbours in the flow, one partner per exercise. */
export function pruneSupersets(pairs: GymState["supersets"], flow: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!pairs) return out;
  const used = new Set<string>();
  for (let i = 0; i < flow.length - 1; i++) {
    const a = flow[i];
    const b = flow[i + 1];
    if (pairs[a] === b && !used.has(a) && !used.has(b)) {
      out[a] = b;
      used.add(a);
      used.add(b);
    }
  }
  return out;
}

/** Change the exercise order without losing today's timer or the sets of exercises that stay. */
export function updateFlow(s: GymState, flow: string[]): GymState {
  if (flow.length === 0) return s;
  const today = todayISO();
  const active =
    s.active?.date === today
      ? { ...s.active, sets: Object.fromEntries(Object.entries(s.active.sets ?? {}).filter(([id]) => flow.includes(id))) }
      : s.active;
  const supersets = pruneSupersets(s.supersets, flow);
  return { ...s, flow, active, supersets: Object.keys(supersets).length ? supersets : undefined };
}

export function applyProgression(s: GymState): GymState {
  const plans = { ...s.plans };
  let changed = false;
  for (const id of s.flow) {
    const m = moveById(id);
    const p = planOf(s, id);
    const last = lastResult(s, id);
    const next = nextPlan(m, p, last);
    if (next) {
      plans[id] = next;
      changed = true;
    }
  }
  if (!changed) return s;
  const next = { ...s, plans };
  return { ...next, minutes: workoutMinutes(next) };
}

/** The last saved workout, if any (old data without sessions gives undefined). */
export const lastSession = (s: GymState): GymSession | undefined => {
  const list = s.sessions;
  return list?.length ? list[list.length - 1] : undefined;
};

export const gymSummary = (s: GymState) => {
  const from = dayOffset(-6);
  const volume = volumeBetween(s, dayOffset(-5), todayISO());
  const log = s.log ?? [];
  return {
    weekMinutes: log.filter((l) => l.date > from).reduce((n, l) => n + l.min, 0),
    weekSets: volume.sets,
    weekKg: volume.kg,
    minutesOn: (date: string) => minutesOn(log, date),
  };
};

/** Seconds as m:ss. */
export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

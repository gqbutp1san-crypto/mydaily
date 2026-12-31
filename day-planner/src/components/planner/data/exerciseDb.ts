"use client";

import type { GroupId } from "./gym";
import type { Muscle } from "./health";
import { EXERCISE_DB_DATA } from "./exerciseDbData";

/**
 * Exercise data adapted from github.com/yuhonas/free-exercise-db (Unlicense).
 * The 897 source exercises are stored with our 6 muscle names and our
 * equipment ids, so the Gym tab can use them later. Old move ids in
 * GYM_MOVES are kept as they are; LEGACY_MOVE_MATCH links them to a source
 * exercise when one exists (null = no close match in the source data).
 */

export type EquipmentId = "bodyweight" | "dumbbell" | "barbell" | "kettlebell" | "machine" | "cable" | "bands" | "ball" | "other";
export type ExerciseLevel = "beginner" | "intermediate" | "expert";

export interface ExerciseDbEntry {
  id: string;
  name: string;
  group: GroupId;
  equipment: EquipmentId;
  level: ExerciseLevel;
  primary: Muscle[];
  secondary: Muscle[];
  instructions: string[];
}

export const MUSCLE_LABEL: Record<Muscle, string> = {
  shoulders: "Shoulders",
  chest: "Chest",
  arms: "Arms",
  core: "Core",
  back: "Upper back",
  legs: "Legs",
};

export const LEVEL_LABEL: Record<ExerciseLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  expert: "Expert",
};

export const EQUIPMENT_LABEL: Record<EquipmentId, string> = {
  bodyweight: "Bodyweight",
  dumbbell: "Dumbbell",
  barbell: "Barbell",
  kettlebell: "Kettlebell",
  machine: "Machine",
  cable: "Cable",
  bands: "Bands",
  ball: "Ball",
  other: "Other",
};

/** Source muscle name (17 groups) -> our 6 Muscle ids. */
export const MUSCLE_MAP: Record<string, Muscle> = {
  abdominals: "core",
  abductors: "legs",
  adductors: "legs",
  biceps: "arms",
  calves: "legs",
  chest: "chest",
  forearms: "arms",
  glutes: "legs",
  hamstrings: "legs",
  lats: "back",
  "lower back": "back",
  "middle back": "back",
  neck: "back",
  quadriceps: "legs",
  shoulders: "shoulders",
  traps: "back",
  triceps: "arms",
};

/** Source equipment name -> our EquipmentId. */
export const EQUIPMENT_MAP: Record<string, EquipmentId> = {
  "body only": "bodyweight",
  dumbbell: "dumbbell",
  barbell: "barbell",
  "e-z curl bar": "barbell",
  kettlebells: "kettlebell",
  cable: "cable",
  machine: "machine",
  bands: "bands",
  "exercise ball": "ball",
  "medicine ball": "ball",
  "foam roll": "other",
  other: "other",
};

/** Source category -> our Gym group. */
export const CATEGORY_MAP: Record<string, GroupId> = {
  strength: "strength",
  powerlifting: "strength",
  "olympic weightlifting": "strength",
  strongman: "strength",
  plyometrics: "cardio",
  cardio: "cardio",
  stretching: "mobility",
};

/** Old GYM_MOVES ids -> matching free-exercise-db id, or null when none fits. */
export const LEGACY_MOVE_MATCH: Record<string, string | null> = {
  squat: "Bodyweight_Squat",
  pushup: "Pushups",
  lunge: "Dumbbell_Lunges",
  plank: "Plank",
  row: "Bent_Over_Barbell_Row",
  press: "Dumbbell_Shoulder_Press",
  bridge: "Butt_Lift_Bridge",
  stretch: "Hamstring_Stretch",
  "bench-press": "Barbell_Bench_Press_-_Medium_Grip",
  "barbell-squat": "Barbell_Squat",
  deadlift: "Barbell_Deadlift",
  "overhead-press": "Barbell_Shoulder_Press",
  "barbell-row": "Bent_Over_Barbell_Row",
  pullup: "Weighted_Pull_Ups",
  "incline-press": "Barbell_Incline_Bench_Press_-_Medium_Grip",
  "hip-thrust": "Barbell_Hip_Thrust",
  rdl: "Romanian_Deadlift",
  dips: "Parallel_Bar_Dip",
  "bicep-curl": "Dumbbell_Bicep_Curl",
  "lateral-raise": "Side_Lateral_Raise",
  "chest-fly": "Flat_Bench_Cable_Flyes",
  "leg-extension": "Leg_Extensions",
  "leg-curl": "Seated_Leg_Curl",
  "triceps-pushdown": "Triceps_Pushdown",
  "incline-curl": "Incline_Dumbbell_Curl",
  "pec-deck": "Butterfly",
  "db-chest-press": "Dumbbell_Bench_Press",
  "calf-raise": "Standing_Barbell_Calf_Raise",
  treadmill: "Running_Treadmill",
  cycling: "Bicycling_Stationary",
  "rowing-machine": "Rowing_Stationary",
  elliptical: "Elliptical_Trainer",
  "jump-rope": "Rope_Jumping",
  "stair-climber": "Stairmaster",
  "high-knees": "High_Knees",
  "mountain-climbers": "Mountain_Climbers",
  burpees: "Burpees",
  "jumping-jacks": "Jumping_Jacks",
  "forearm-plank": "Plank",
  "russian-twist": "Russian_Twist",
  "hanging-leg-raise": "Hanging_Leg_Raise",
  "bicycle-crunch": "Air_Bike",
  "dead-bug": "Dead_Bug",
  "ab-wheel": "Ab_Roller",
  "reverse-crunch": "Reverse_Crunch",
  "side-plank": "Side_Bridge",
  "hollow-hold": null,
  woodchopper: null,
  "cat-cow": null,
  "worlds-greatest-stretch": "Worlds_Greatest_Stretch",
  "hip-90-90": null,
  "thoracic-rotation": null,
  "squat-hold": null,
  "shoulder-pass": null,
  "hip-flexor-stretch": "Kneeling_Hip_Flexor",
  "ankle-stretch": null,
  "seated-hamstring": "Seated_Floor_Hamstring_Stretch",
  "childs-pose": "Childs_Pose",
  "arm-circles": "Arm_Circles",
  "leg-swings": null,
  "glute-bridge": "Butt_Lift_Bridge",
  "bodyweight-squat": "Bodyweight_Squat",
  "bird-dog": null,
  "walking-lunges": "Bodyweight_Walking_Lunge",
  "band-pull-apart": "Band_Pull_Apart",
  inchworm: "Inchworm",
  "scapular-pushup": null,
  "torso-rotation": "Torso_Rotation",
  "spinal-twist": null,
  "lying-hamstring": "Lying_Hamstring",
  "figure-four": null,
  "quad-stretch": "Quad_Stretch",
  "shoulder-stretch": "Shoulder_Stretch",
  "calf-stretch": "Calf_Stretch_Hands_Against_Wall",
  "knees-to-chest": "Hug_Knees_To_Chest",
  "supine-butterfly": null,
  "neck-stretch": "Side_Neck_Stretch",
  breathing: null,
};

export const EXERCISE_DB: ExerciseDbEntry[] = EXERCISE_DB_DATA;

const BY_ID = new Map(EXERCISE_DB.map((e) => [e.id, e]));

export const exerciseById = (id: string) => BY_ID.get(id);

/**
 * The source exercise for a Gym move id: old moves go through
 * LEGACY_MOVE_MATCH, new moves use their own source id.
 */
export const exerciseForMove = (moveId: string) => {
  if (moveId in LEGACY_MOVE_MATCH) {
    const match = LEGACY_MOVE_MATCH[moveId];
    return match ? exerciseById(match) : undefined;
  }
  return exerciseById(moveId);
};

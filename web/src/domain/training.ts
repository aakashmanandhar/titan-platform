import type { Exercise } from "../lib/data";
import type { Goal } from "./energyBalance";

// Rules-based training program: the goal sets volume, rep range and rest; the wger library fills each slot.
// Prefers well-known lifts (named patterns) with muscles recorded; equipment follows the profile.

export interface Scheme { days: 3 | 4; sets: number; reps: string; restSec: number; cardio: string }
export const SCHEME: Record<Goal, Omit<Scheme, "days">> = {
  fat_loss: { sets: 3, reps: "8-12", restSec: 75, cardio: "2 × 25 min brisk walk or bike" },
  recomposition: { sets: 4, reps: "6-10", restSec: 90, cardio: "1 × 20 min easy cardio" },
  muscle_gain: { sets: 4, reps: "6-12", restSec: 120, cardio: "Optional light cardio" },
  maintenance: { sets: 3, reps: "8-12", restSec: 75, cardio: "2 × 30 min of anything you enjoy" },
};

const SPLITS: Record<3 | 4, { name: string; focus: string; slots: string[] }[]> = {
  // weekly volume lands near 9-18 working sets per major muscle group, the range most people grow on
  3: [
    { name: "Full body A", focus: "Squat, push, pull", slots: ["Legs", "Chest", "Back", "Legs", "Shoulders", "Arms"] },
    { name: "Full body B", focus: "Hinge, press, row", slots: ["Legs", "Back", "Chest", "Legs", "Shoulders", "Abs"] },
    { name: "Full body C", focus: "Single leg, push, pull", slots: ["Legs", "Chest", "Back", "Back", "Arms", "Calves"] },
  ],
  4: [
    { name: "Upper A", focus: "Chest and back", slots: ["Chest", "Back", "Chest", "Back", "Shoulders", "Arms"] },
    { name: "Lower A", focus: "Squat focus", slots: ["Legs", "Legs", "Legs", "Calves", "Abs"] },
    { name: "Upper B", focus: "Back and shoulders", slots: ["Back", "Chest", "Back", "Shoulders", "Arms", "Arms"] },
    { name: "Lower B", focus: "Hinge focus", slots: ["Legs", "Legs", "Legs", "Calves", "Abs"] },
  ],
};
/** Which weekdays (0 = Monday) are training days. */
export const SCHEDULE: Record<3 | 4, number[]> = { 3: [0, 2, 4], 4: [0, 1, 3, 4] };

const KNOWN = /squat|deadlift|bench press|press|row|pull[- ]?up|chin[- ]?up|lunge|curl|plank|push[- ]?up|dip|raise|fly|crunch|bridge|hip thrust|calf|lat pulldown|extension|step[- ]?up|split squat/i;
const HOME_EQUIP = /none|dumbbell|resistance band|gym mat|kettlebell|bench|pull-up bar/i;

export interface PlannedExercise extends Exercise { sets: number; reps: string; restSec: number }
export interface TrainingDay { index: number; name: string; focus: string; weekday: number; exercises: PlannedExercise[] }

function score(e: Exercise) {
  let s = 0;
  if (KNOWN.test(e.exercise_name)) s += 10;
  if (e.primary_muscles) s += 4;
  if (/^[A-Z][a-z]/.test(e.exercise_name)) s += 1;
  s -= e.exercise_name.length / 20;
  return s;
}

export function buildTraining(goal: Goal, days: 3 | 4, equipment: "gym" | "home", library: Exercise[]): TrainingDay[] {
  const scheme = SCHEME[goal];
  const pool = library
    .filter((e) => !e.is_cardio && e.primary_muscles !== undefined)
    .filter((e) => equipment === "gym" || HOME_EQUIP.test(e.equipment) || e.is_bodyweight)
    .sort((a, b) => score(b) - score(a));
  const used = new Set<number>();
  const byCat = (cat: string) => pool.filter((e) => e.category === cat && !used.has(e.exercise_id));
  return SPLITS[days].map((d, di) => ({
    index: di,
    name: d.name,
    focus: d.focus,
    weekday: SCHEDULE[days][di],
    exercises: d.slots
      .map((cat, si) => {
        const options = byCat(cat).slice(0, 12);
        const e = options[(di + si) % Math.max(options.length, 1)];
        if (!e) return null;
        used.add(e.exercise_id);
        const isCore = cat === "Abs" || cat === "Calves";
        return { ...e, sets: isCore ? 3 : scheme.sets, reps: isCore ? "12-15" : scheme.reps, restSec: isCore ? 45 : scheme.restSec };
      })
      .filter((e): e is PlannedExercise => !!e),
  }));
}

export const trainingDayFor = (plan: TrainingDay[], weekday: number) => plan.find((d) => d.weekday === weekday) ?? null;

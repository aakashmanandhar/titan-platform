import { useSyncExternalStore } from "react";
import type { Activity, Goal, Sex } from "../domain/energyBalance";
import { localDate } from "../domain/analytics";
import { clearAll, getAll, put } from "./idb";

// Everything personal lives in IndexedDB on this device. Values are loaded once before the first render
// (main.tsx awaits hydrate()), so screens never flash defaults, then kept in memory and written through.

export type Diet = "any" | "vegetarian" | "vegan";
export type Pace = "gentle" | "steady" | "brisk";

export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  waistCm: number;
  bodyFatPct?: number;
  bodyFatLow?: number;
  bodyFatHigh?: number;
  bodyFatMethod?: string;
  activity: Activity;
  goal: Goal;
  pace: Pace;
  diet: Diet;
  trainingDays: 3 | 4;
  equipment: "gym" | "home";
  programStart: string; // YYYY-MM-DD
  goalWeightKg?: number;
  /** measured maintenance (kcal) the user chose to use instead of the formula */
  tdeeOverride?: number;
  setupDone: boolean;
}

export interface WeightEntry { date: string; kg: number }
export interface SetLog { exerciseId: number; name: string; reps: number; kg: number | null }
export interface Session { id: string; date: string; day: string; durationSec: number; sets: SetLog[] }
export interface ChatMessage { id: string; role: "user" | "coach"; text: string; citations?: { n: number; title: string; section: string; source_url: string }[]; flags?: string[]; at: string }
export interface Settings { sidebarCollapsed: boolean; installDismissed: boolean; range: "7d" | "30d" | "90d" | "1y"; coachConsent: boolean; sample: boolean }

/** Today in the user's own time zone (not UTC), so late-night and early-morning logs land on the right day. */
export const today = () => localDate();

export const DEFAULTS = {
  profile: {
    sex: "female", age: 32, heightCm: 168, weightKg: 70, waistCm: 80, activity: "light", goal: "fat_loss",
    pace: "steady", diet: "any", trainingDays: 3, equipment: "gym", programStart: today(), setupDone: false,
  } as Profile,
  weights: [] as WeightEntry[],
  meals: {} as Record<string, string[]>, // date -> eaten meal slot ids
  sessions: [] as Session[],
  chat: [] as ChatMessage[],
  settings: { sidebarCollapsed: false, installDismissed: false, range: "30d", coachConsent: false, sample: false } as Settings,
};

type Keys = typeof DEFAULTS;
type Key = keyof Keys;

const state: { [K in Key]: Keys[K] } = { ...DEFAULTS };
const listeners = new Map<Key, Set<() => void>>();

export async function hydrate() {
  const saved = await getAll();
  for (const k of Object.keys(DEFAULTS) as Key[]) {
    if (saved[k] !== undefined) {
      const d = DEFAULTS[k];
      (state as Record<Key, unknown>)[k] = d && typeof d === "object" && !Array.isArray(d) ? { ...d, ...(saved[k] as object) } : saved[k];
    }
  }
  // one-time migration from the first version, which kept the profile in localStorage
  try {
    const legacy = localStorage.getItem("titan.profile.v1");
    if (legacy && saved.profile === undefined) {
      const p = JSON.parse(legacy);
      set("profile", { ...state.profile, ...p, setupDone: Boolean(p.saved) });
    }
    localStorage.removeItem("titan.profile.v1");
  } catch {
    /* ignore */
  }
}

export function get<K extends Key>(key: K): Keys[K] {
  return state[key];
}

export function set<K extends Key>(key: K, value: Keys[K]) {
  state[key] = value;
  void put(key, value);
  listeners.get(key)?.forEach((l) => l());
}

export function update<K extends Key>(key: K, patch: Partial<Keys[K]>) {
  set(key, { ...(state[key] as object), ...(patch as object) } as Keys[K]);
}

export function useStore<K extends Key>(key: K): Keys[K] {
  return useSyncExternalStore(
    (cb) => {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(cb);
      return () => listeners.get(key)!.delete(cb);
    },
    () => state[key],
  );
}

/** Log or replace today's weight and keep the profile weight in step. */
export function logWeight(kg: number, date = today()) {
  const rest = state.weights.filter((w) => w.date !== date);
  set("weights", [...rest, { date, kg }].sort((a, b) => a.date.localeCompare(b.date)));
  update("profile", { weightKg: kg });
}

export function toggleMeal(slot: string, date = today()) {
  const eaten = new Set(state.meals[date] ?? []);
  if (eaten.has(slot)) eaten.delete(slot);
  else eaten.add(slot);
  set("meals", { ...state.meals, [date]: [...eaten] });
}

export function exportData() {
  return JSON.stringify({ app: "titan", version: 1, exported_at: new Date().toISOString(), data: state }, null, 2);
}

export function importData(json: string) {
  const parsed = JSON.parse(json);
  if (parsed?.app !== "titan" || typeof parsed.data !== "object") throw new Error("This file is not a Titan export.");
  for (const k of Object.keys(DEFAULTS) as Key[]) if (parsed.data[k] !== undefined) set(k, parsed.data[k]);
}

/** Sample mode: your own data is set aside (on this device) and restored when you leave sample mode. */
export async function loadSample(data: { profile: Profile; weights: WeightEntry[]; meals: Record<string, string[]>; sessions: Session[] }) {
  if (!state.settings.sample) await put("backup", { profile: state.profile, weights: state.weights, meals: state.meals, sessions: state.sessions, chat: state.chat });
  set("profile", data.profile);
  set("weights", data.weights);
  set("meals", data.meals);
  set("sessions", data.sessions);
  set("chat", []);
  update("settings", { sample: true });
}

export async function leaveSample() {
  const all = await getAll();
  const b = all.backup as Partial<Keys> | undefined;
  set("profile", b?.profile ?? structuredClone(DEFAULTS.profile));
  set("weights", b?.weights ?? []);
  set("meals", b?.meals ?? {});
  set("sessions", b?.sessions ?? []);
  set("chat", b?.chat ?? []);
  await put("backup", null);
  update("settings", { sample: false });
}

export async function deleteAll() {
  await clearAll();
  // reset memory without writing anything back: the device is left with no Titan data at all
  for (const k of Object.keys(DEFAULTS) as Key[]) {
    (state as Record<Key, unknown>)[k] = structuredClone(DEFAULTS[k]);
    listeners.get(k)?.forEach((l) => l());
  }
  try {
    localStorage.removeItem("titan.theme");
  } catch {
    /* ignore */
  }
}

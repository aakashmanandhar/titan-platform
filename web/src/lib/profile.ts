import { useCallback, useEffect, useState } from "react";
import type { Activity, Goal, Sex } from "./energyBalance";

// Personal data lives ONLY in this browser (localStorage). Nothing here is ever sent to a server
// unless the user runs an estimate or asks the coach, and even then only the numbers needed.
export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  waistCm: number;
  bodyFatPct?: number;
  bodyFatLow?: number;
  bodyFatHigh?: number;
  activity: Activity;
  goal: Goal;
  diet: "any" | "vegetarian" | "vegan";
  coachEnabled: boolean;
  saved: boolean;
}

export const DEFAULT_PROFILE: Profile = {
  sex: "female", age: 32, heightCm: 168, weightKg: 70, waistCm: 80, activity: "light", goal: "fat_loss",
  diet: "any", coachEnabled: false, saved: false,
};

const KEY = "titan.profile.v1";
const listeners = new Set<(p: Profile) => void>();

function read(): Profile {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : DEFAULT_PROFILE;
  } catch {
    return DEFAULT_PROFILE;
  }
}

let current = typeof window === "undefined" ? DEFAULT_PROFILE : read();

export function useProfile() {
  const [profile, setLocal] = useState<Profile>(current);
  useEffect(() => {
    listeners.add(setLocal);
    return () => void listeners.delete(setLocal);
  }, []);
  const update = useCallback((patch: Partial<Profile>) => {
    current = { ...current, ...patch };
    try {
      window.localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      /* storage unavailable (private mode): keep in memory only */
    }
    listeners.forEach((l) => l(current));
  }, []);
  const clear = useCallback(() => {
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    current = DEFAULT_PROFILE;
    listeners.forEach((l) => l(current));
  }, []);
  return { profile, update, clear };
}

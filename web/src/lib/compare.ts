import { useSyncExternalStore } from "react";

// Up to three products picked for side-by-side comparison. Kept for the browser session only.
const KEY = "titan.compare";
const MAX = 3;
let codes: string[] = (() => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
})();
const listeners = new Set<() => void>();
const emit = () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(codes));
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
};

export const COMPARE_MAX = MAX;
export function toggleCompare(code: string): "added" | "removed" | "full" {
  if (codes.includes(code)) {
    codes = codes.filter((c) => c !== code);
    emit();
    return "removed";
  }
  if (codes.length >= MAX) return "full";
  codes = [...codes, code];
  emit();
  return "added";
}
export function clearCompare() {
  codes = [];
  emit();
}
export function useCompare() {
  return useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), () => codes);
}

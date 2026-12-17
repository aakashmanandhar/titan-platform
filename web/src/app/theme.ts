import { useSyncExternalStore } from "react";

// Theme preference is not personal data, so it lives in localStorage: that lets index.html apply it before
// the first paint. "system" follows prefers-color-scheme live; an explicit choice is remembered.
export type ThemePref = "system" | "light" | "dark";
const KEY = "titan.theme";
const listeners = new Set<() => void>();
const media = window.matchMedia("(prefers-color-scheme: light)");

export function getPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export const resolved = (pref = getPref()): "light" | "dark" =>
  pref === "system" ? (media.matches ? "light" : "dark") : pref;

function apply() {
  const t = resolved();
  document.documentElement.dataset.theme = t;
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bg));
  listeners.forEach((l) => l());
}

export function setPref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    /* private mode: applies for this visit only */
  }
  apply();
}

export const toggleTheme = () => setPref(resolved() === "dark" ? "light" : "dark");

export function initTheme() {
  apply();
  media.addEventListener("change", () => getPref() === "system" && apply());
}

export function useTheme() {
  const theme = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => resolved(),
  );
  return { theme, pref: getPref() };
}

import { useSyncExternalStore } from "react";

// mobile < 768 px (bottom tabs, sheets, wizards), tablet 768-1023 (icon rail), desktop >= 1024 (sidebar).
export type Platform = "mobile" | "tablet" | "desktop";

const mqMobile = window.matchMedia("(max-width: 767.98px)");
const mqTablet = window.matchMedia("(max-width: 1023.98px)");

const read = (): Platform => (mqMobile.matches ? "mobile" : mqTablet.matches ? "tablet" : "desktop");

export function usePlatform(): Platform {
  return useSyncExternalStore(
    (cb) => {
      mqMobile.addEventListener("change", cb);
      mqTablet.addEventListener("change", cb);
      return () => {
        mqMobile.removeEventListener("change", cb);
        mqTablet.removeEventListener("change", cb);
      };
    },
    read,
  );
}

export const isMobile = () => mqMobile.matches;

export function useMedia(query: string) {
  const mq = window.matchMedia(query);
  return useSyncExternalStore(
    (cb) => {
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => mq.matches,
  );
}

/** Light haptic on completions, where the device supports it and motion is not reduced. */
export function haptic(ms = 12) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* unsupported */
  }
}

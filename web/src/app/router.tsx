import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

// A small History-API router: real URLs under /titan/, back/forward, deep links, and View Transitions
// (with a push/pop direction the mobile shell turns into a native-style slide).

export const BASE = import.meta.env.BASE_URL.replace(/\/$/, ""); // "/titan"

type Dir = "push" | "pop" | "none";
interface Location { path: string; search: string; dir: Dir; key: number }

const listeners = new Set<() => void>();
let depth = Number(history.state?.depth ?? 0);

function read(dir: Dir): Location {
  const raw = window.location.pathname;
  const path = (raw.startsWith(BASE) ? raw.slice(BASE.length) : raw) || "/";
  return { path: path.length > 1 ? path.replace(/\/$/, "") : path, search: window.location.search, dir, key: Date.now() };
}

let current = read("none");

function commit(next: Location) {
  current = next;
  document.documentElement.dataset.navDir = next.dir;
  listeners.forEach((l) => l());
}

function transition(update: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (doc.startViewTransition && !reduce) doc.startViewTransition(() => flushSync(update));
  else update();
}

window.addEventListener("popstate", (e) => {
  const nextDepth = Number(e.state?.depth ?? 0);
  const dir: Dir = nextDepth < depth ? "pop" : "push";
  depth = nextDepth;
  transition(() => commit(read(dir)));
});

export function navigate(to: string, opts: { replace?: boolean; dir?: Dir } = {}) {
  const url = BASE + (to.startsWith("/") ? to : `/${to}`);
  if (url === window.location.pathname + window.location.search) return;
  if (opts.replace) history.replaceState({ depth }, "", url);
  else {
    depth += 1;
    history.pushState({ depth }, "", url);
  }
  transition(() => commit(read(opts.dir ?? (opts.replace ? "none" : "push"))));
  window.scrollTo({ top: 0 });
}

/** Back within the app if there is history; otherwise to a sensible parent. */
export function goBack(fallback = "/") {
  if (depth > 0) history.back();
  else navigate(fallback, { replace: true, dir: "pop" });
}

export function useLocation(): Location {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

export function useQuery() {
  const { search } = useLocation();
  return new URLSearchParams(search);
}

export function setQuery(params: Record<string, string | null>) {
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(params)) {
    if (v == null || v === "") q.delete(k);
    else q.set(k, v);
  }
  const s = q.toString();
  history.replaceState(history.state, "", window.location.pathname + (s ? `?${s}` : ""));
  commit({ ...current, search: s ? `?${s}` : "", dir: "none" });
}

export function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split("/").filter(Boolean);
  const b = path.split("/").filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; replace?: boolean; children: ReactNode };

/** An <a> with a real href (open in new tab still works) that navigates in-app on a plain click. */
export function Link({ to, replace, onClick, children, ...rest }: LinkProps) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to, { replace });
  };
  return (
    <a href={BASE + to} onClick={handle} {...rest}>
      {children}
    </a>
  );
}

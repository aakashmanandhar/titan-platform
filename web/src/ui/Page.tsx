import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePlatform } from "../app/platform";

// A screen declares its title, subtitle and actions once; each shell renders them its own way:
// the web top bar shows the title, the mobile shell a large title that collapses into the nav bar.

interface Meta { title: string; actions?: ReactNode; back?: string | null }
let meta: Meta = { title: "" };
const listeners = new Set<() => void>();

export function usePageMeta() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => meta,
  );
}

export function Page({ title, subtitle, actions, back, children, wide }: {
  title: string; subtitle?: ReactNode; actions?: ReactNode; back?: string | null; children: ReactNode; wide?: boolean;
}) {
  const platform = usePlatform();
  useLayoutEffect(() => {
    meta = { title, actions, back };
    listeners.forEach((l) => l());
    document.title = `${title} · Titan`;
  }, [title, actions, back]);

  // mobile: the compact nav-bar title fades in once the large title has scrolled away
  const sentinel = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (platform !== "mobile" || !sentinel.current) return undefined;
    const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting), { rootMargin: "-56px 0px 0px 0px" });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [platform]);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-title-collapsed", collapsed);
    return () => document.documentElement.removeAttribute("data-title-collapsed");
  }, [collapsed]);

  return (
    <div className={`page${wide ? " page-wide" : ""}`}>
      {platform === "mobile" ? (
        <header className="m-large">
          <h1 className="display">{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
          <div ref={sentinel} className="m-large-sentinel" aria-hidden="true" />
        </header>
      ) : (
        (subtitle || actions) && (
          <header className="page-head">
            {subtitle && <p className="muted measure">{subtitle}</p>}
            {actions && <div className="page-actions">{actions}</div>}
          </header>
        )
      )}
      {children}
    </div>
  );
}

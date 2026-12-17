import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePlatform } from "../app/platform";
import { Ic } from "./core";

/**
 * Mobile: a bottom sheet with a drag handle and snap points (fractions of the viewport height); a flick down closes it.
 * Web/tablet: a centred dialog ("dialog") or a right-hand side panel ("panel").
 * Both trap focus, close on Esc, lock page scroll and give focus back to what opened them.
 */
export function Sheet({ open, onClose, title, children, footer, webAs = "dialog", snaps = [0.6, 0.94], labelledBy }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode;
  webAs?: "dialog" | "panel"; snaps?: number[]; labelledBy?: string;
}) {
  const platform = usePlatform();
  const mobile = platform === "mobile";
  const [mounted, setMounted] = useState(open);
  const [leaving, setLeaving] = useState(false);
  const [snap, setSnap] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef({ y: 0, t: 0 });
  const titleId = useId();

  // mount / animate out
  useEffect(() => {
    if (open) {
      setMounted(true);
      setLeaving(false);
      setSnap(0);
      return undefined;
    }
    if (!mounted) return undefined;
    setLeaving(true);
    const t = setTimeout(() => setMounted(false), 280);
    return () => clearTimeout(t);
  }, [open, mounted]);

  // focus trap, Esc, scroll lock, focus return
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    const focusables = () =>
      Array.from(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? []);
    requestAnimationFrame(() => (focusables()[0] ?? panel.current)?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      root.style.overflow = prev;
      opener?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!mounted) return null;

  const heightFrac = snaps[snaps.length - 1];
  const restOffset = (1 - snaps[snap] / heightFrac) * 100; // % of panel height hidden below the screen

  const onDown = (e: PointerEvent) => {
    if (!mobile) return;
    start.current = { y: e.clientY, t: performance.now() };
    setDrag(0);
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (drag === null) return;
    setDrag(Math.max(-window.innerHeight * 0.4, e.clientY - start.current.y));
  };
  const onUp = (e: PointerEvent) => {
    if (drag === null) return;
    const dy = e.clientY - start.current.y;
    const v = dy / Math.max(1, performance.now() - start.current.t); // px per ms
    setDrag(null);
    const h = window.innerHeight * heightFrac;
    const pos = ((restOffset / 100) * h + dy) / h; // 0 = fully open, 1 = closed
    if (v > 0.6 || pos > 1 - snaps[0] / heightFrac + 0.18) return onClose();
    // nearest snap
    let best = 0;
    snaps.forEach((s, i) => {
      if (Math.abs(1 - s / heightFrac - pos) < Math.abs(1 - snaps[best] / heightFrac - pos)) best = i;
    });
    if (v < -0.5) best = snaps.length - 1;
    setSnap(best);
  };

  const style = mobile
    ? ({ height: `${heightFrac * 100}dvh`, transform: `translateY(calc(${restOffset}% + ${drag ?? 0}px))`, transition: drag !== null ? "none" : undefined } as CSSProperties)
    : undefined;

  return createPortal(
    <div className={`overlay ${mobile ? "is-sheet" : `is-${webAs}`}${leaving ? " is-leaving" : ""}`}>
      <div className="overlay-scrim" onClick={onClose} aria-hidden="true" />
      <div ref={panel} className="overlay-panel" role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? titleId} tabIndex={-1} style={style}>
        <header className="overlay-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {mobile && <span className="sheet-handle" aria-hidden="true" />}
          <h2 id={titleId} className="title">{title}</h2>
          <button type="button" className="btn btn-ghost btn-icon btn-md overlay-x" onClick={onClose} aria-label="Close">
            <Ic icon={X} />
          </button>
        </header>
        <div className="overlay-body">{children}</div>
        {footer && <footer className="overlay-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

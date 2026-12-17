import { CornerDownLeft, Moon, Search, Scale, Sun, Dumbbell, Bot, FlaskConical } from "lucide-react";
import { startSample } from "../domain/sample";
import { get, leaveSample } from "../store/store";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ROUTES } from "../app/routes";
import { navigate } from "../app/router";
import { toggleTheme, useTheme } from "../app/theme";
import { Ic } from "../ui/core";

interface Item { id: string; label: string; hint?: string; icon: typeof Search; run: () => void; keys?: string; group: string }

/** Ctrl/⌘ K: jump to any screen or run an action. Arrow keys move, Enter runs, Esc closes. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { theme } = useTheme();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const items: Item[] = useMemo(() => {
    const go = ROUTES.filter((r) => r.nav).map((r) => ({
      id: r.id, label: r.title, hint: r.hint, icon: r.icon, group: "Go to", keys: r.key ? `g ${r.key}` : undefined, run: () => navigate(r.path),
    }));
    const actions: Item[] = [
      { id: "weigh", label: "Log today's weight", icon: Scale, group: "Actions", run: () => navigate("/today?log=weight") },
      { id: "workout", label: "Start today's workout", icon: Dumbbell, group: "Actions", run: () => navigate("/train") },
      { id: "ask", label: "Ask the coach", icon: Bot, group: "Actions", run: () => navigate("/coach") },
      get("settings").sample
        ? { id: "sample", label: "Leave sample mode", icon: FlaskConical, group: "Actions", run: () => void leaveSample() }
        : { id: "sample", label: "Explore with sample data", icon: FlaskConical, group: "Actions", run: () => void startSample().then(() => navigate("/insights")) },
      { id: "theme", label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode", icon: theme === "dark" ? Sun : Moon, group: "Actions", run: toggleTheme },
    ];
    const all = [...go, ...actions];
    const s = q.trim().toLowerCase();
    const found = s ? all.filter((i) => `${i.label} ${i.hint ?? ""}`.toLowerCase().includes(s)) : all;
    if (s) found.push({ id: "search-proteins", label: `Search proteins for “${q.trim()}”`, icon: Search, group: "Search", run: () => navigate(`/proteins?q=${encodeURIComponent(q.trim())}`) });
    return found;
  }, [q, theme]);

  useEffect(() => {
    if (!open) return undefined;
    setQ("");
    setActive(0);
    const prev = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => input.current?.focus());
    return () => prev?.focus?.();
  }, [open]);
  useEffect(() => setActive(0), [q]);

  if (!open) return null;
  const run = (i: Item | undefined) => {
    if (!i) return;
    onClose();
    i.run();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); run(items[active]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };
  let lastGroup = "";

  return createPortal(
    <div className="palette-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="palette-search">
          <Ic icon={Search} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Go to a screen or run an action…"
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={items[active] ? `pi-${items[active].id}` : undefined} />
          <kbd>Esc</kbd>
        </div>
        <ul id="palette-list" role="listbox" className="palette-list">
          {items.map((i, idx) => {
            const head = i.group !== lastGroup ? i.group : null;
            lastGroup = i.group;
            return (
              <li key={i.id} role="presentation">
                {head && <div className="palette-group">{head}</div>}
                <div id={`pi-${i.id}`} role="option" aria-selected={idx === active} className={`palette-item${idx === active ? " on" : ""}`}
                  onMouseMove={() => setActive(idx)} onClick={() => run(i)}>
                  <Ic icon={i.icon} size={18} />
                  <span className="grow">{i.label}{i.hint && <span className="muted small"> · {i.hint}</span>}</span>
                  {i.keys && <kbd>{i.keys}</kbd>}
                  {idx === active && <Ic icon={CornerDownLeft} size={16} />}
                </div>
              </li>
            );
          })}
          {!items.length && <li className="palette-empty">No matches.</li>}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

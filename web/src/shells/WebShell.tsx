import { ChevronsLeft, ChevronsRight, HardDrive, Keyboard, Moon, Search, Sun } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePlatform } from "../app/platform";
import { navigate, Link } from "../app/router";
import { ROUTES, type Route } from "../app/routes";
import { toggleTheme, useTheme } from "../app/theme";
import { update, useStore } from "../store/store";
import { TitanMark } from "../ui/art";
import { SampleBanner } from "../ui/SampleBanner";
import { Ic, Segmented } from "../ui/core";
import { usePageMeta } from "../ui/Page";
import { Sheet } from "../ui/Sheet";
import { CommandPalette } from "./CommandPalette";

const GROUPS: { id: Route["nav"]; label: string }[] = [
  { id: "main", label: "Daily" },
  { id: "insight", label: "Insights" },
  { id: "system", label: "System" },
];
const RANGE_PAGES = new Set(["today"]);

export function WebShell({ route, children }: { route: Route; children: ReactNode }) {
  const platform = usePlatform();
  const settings = useStore("settings");
  const { theme } = useTheme();
  const meta = usePageMeta();
  const rail = platform === "tablet" || settings.sidebarCollapsed;
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const pendingG = useRef(0);

  // keyboard: ⌘/Ctrl K palette, g + letter per section, ? for help
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea, select, [contenteditable]");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "?") { setHelp(true); return; }
      if (e.key === "g") { pendingG.current = Date.now(); return; }
      if (Date.now() - pendingG.current < 900) {
        const r = ROUTES.find((x) => x.key === e.key.toLowerCase());
        if (r) { e.preventDefault(); navigate(r.path); }
        pendingG.current = 0;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const active = (r: Route) => r.id === route.id || (!route.nav && route.parent && r.path === route.parent) || false;

  // focus mode (workout): no sidebar or top bar
  if (route.fullscreen) return <main id="main" className="m-full">{children}</main>;

  return (
    <div className={`web${rail ? " is-rail" : ""}`}>
      <aside className="sidebar chrome" aria-label="Sections">
        <Link to="/" className="brand" aria-label="Titan home">
          <TitanMark size={30} />
          <span className="brand-name">Titan</span>
        </Link>
        <nav className="side-nav">
          {GROUPS.map((g) => (
            <div key={g.id} className="side-group">
              <div className="side-label">{g.label}</div>
              {ROUTES.filter((r) => r.nav === g.id).map((r) => (
                <Link key={r.id} to={r.path} className={`side-item${active(r) ? " on" : ""}`} aria-current={active(r) ? "page" : undefined} title={rail ? r.title : undefined}>
                  <Ic icon={r.icon} />
                  <span className="side-text">{r.title}</span>
                  {r.key && <kbd className="side-key">g {r.key}</kbd>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        {platform === "desktop" && (
          <button type="button" className="side-collapse" onClick={() => update("settings", { sidebarCollapsed: !settings.sidebarCollapsed })}
            aria-label={rail ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={rail}>
            <Ic icon={rail ? ChevronsRight : ChevronsLeft} />
            <span className="side-text">Collapse</span>
          </button>
        )}
      </aside>

      <div className="web-main">
        <header className="topbar chrome">
          <h1 className="topbar-title">{meta.title || route.title}</h1>
          <div className="topbar-tools">
            {RANGE_PAGES.has(route.id) && (
              <Segmented label="Date range" value={settings.range} onChange={(v) => update("settings", { range: v })}
                options={[{ value: "7d", label: "7D" }, { value: "30d", label: "30D" }, { value: "90d", label: "90D" }, { value: "1y", label: "1Y" }]} />
            )}
            <span className="local-badge" title="Your profile, logs and chats are stored in this browser only.">
              <Ic icon={HardDrive} size={16} /> Data stays on this device
            </span>
            <button type="button" className="search-btn" onClick={() => setPalette(true)} aria-label="Search ⌘K, also Ctrl K">
              <Ic icon={Search} size={18} />
              <span>Search</span>
              <kbd>⌘K</kbd>
            </button>
            <button type="button" className="btn btn-ghost btn-icon btn-md" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
              <Ic icon={theme === "dark" ? Sun : Moon} />
            </button>
            <button type="button" className="btn btn-ghost btn-icon btn-md" onClick={() => setHelp(true)} aria-label="Keyboard shortcuts">
              <Ic icon={Keyboard} />
            </button>
          </div>
        </header>
        <SampleBanner />
        <main id="main" className="web-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <Sheet open={help} onClose={() => setHelp(false)} title="Keyboard shortcuts">
        <dl className="shortcuts">
          <div><dt><kbd>⌘</kbd> / <kbd>Ctrl</kbd> <kbd>K</kbd></dt><dd>Search and commands</dd></div>
          {ROUTES.filter((r) => r.key).map((r) => (
            <div key={r.id}><dt><kbd>g</kbd> <kbd>{r.key}</kbd></dt><dd>{r.title}</dd></div>
          ))}
          <div><dt><kbd>/</kbd></dt><dd>Search the protein list</dd></div>
          <div><dt><kbd>?</kbd></dt><dd>This list</dd></div>
        </dl>
      </Sheet>
    </div>
  );
}


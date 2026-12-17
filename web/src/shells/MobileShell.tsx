import { ChevronLeft, UserRound } from "lucide-react";
import { type CSSProperties, type ReactNode } from "react";
import { haptic } from "../app/platform";
import { goBack, Link, navigate } from "../app/router";
import { isTabRoot, TABS, type Route } from "../app/routes";
import { TitanMark } from "../ui/art";
import { SampleBanner } from "../ui/SampleBanner";
import { Ic } from "../ui/core";
import { usePageMeta } from "../ui/Page";

/**
 * Native-style mobile shell: compact nav bar (back button on pushed screens, title fades in once the large
 * title scrolls away), content, and a bottom tab bar with a sliding active indicator. Workout mode hides the
 * chrome. Safe areas come from env(safe-area-inset-*), heights use dvh.
 */
export function MobileShell({ route, children }: { route: Route; children: ReactNode }) {
  const meta = usePageMeta();
  const root = isTabRoot(route);
  const tabIndex = TABS.findIndex((t) => t.tab === route.tab);

  if (route.fullscreen) {
    return <main id="main" className="m-full">{children}</main>;
  }

  return (
    <div className="mobile">
      <header className="m-nav chrome">
        <div className="m-nav-side">
          {root ? (
            <Link to="/" className="m-brand" aria-label="Titan home"><TitanMark size={26} tile={false} />Titan</Link>
          ) : (
            <button type="button" className="m-back" onClick={() => goBack(route.parent ?? "/more")} aria-label="Back">
              <Ic icon={ChevronLeft} size={24} />
              <span>Back</span>
            </button>
          )}
        </div>
        <span className="m-nav-title" aria-hidden="true">{meta.title}</span>
        <div className="m-nav-side m-nav-actions">
          {meta.actions}
          {root && route.id !== "more" && (
            <Link to="/more" className="m-icon-btn" aria-label="More: proteins, calculator, projection, settings">
              <Ic icon={UserRound} size={22} />
            </Link>
          )}
        </div>
      </header>

      <SampleBanner />
      <main id="main" className="m-content">{children}</main>

      <nav className="tabbar chrome" aria-label="Main" style={{ "--i": Math.max(tabIndex, 0), "--show": tabIndex >= 0 ? 1 : 0 } as CSSProperties}>
        <span className="tab-indicator" aria-hidden="true" />
        {TABS.map((t) => {
          const on = t.tab === route.tab;
          return (
            <a key={t.tab} href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}${t.path}`} className={`tab${on ? " on" : ""}`} aria-current={on ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                haptic(8);
                if (on && route.path === t.path) window.scrollTo({ top: 0, behavior: "smooth" });
                else navigate(t.path, { replace: !isTabRoot(route) ? false : true, dir: "none" });
              }}>
              <Ic icon={t.icon} size={22} />
              <span>{t.label}</span>
            </a>
          );
        })}
      </nav>
    </div>
  );
}

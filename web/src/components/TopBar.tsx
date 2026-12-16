import { Info } from "lucide-react";
import type { ReactNode } from "react";
import type { Route } from "../App";

export interface ScreenProps {
  go: (r: Route) => void;
}

export default function TopBar({ title, go, action }: { title: string; go?: (r: Route) => void; action?: ReactNode }) {
  return (
    <header className="topbar">
      <h1>{title}</h1>
      <div style={{ display: "flex", gap: 8 }}>
        {action}
        {go && (
          <button className="icon-btn about-btn" onClick={() => go("about")} aria-label="How Titan works">
            <Info size={20} />
          </button>
        )}
      </div>
    </header>
  );
}

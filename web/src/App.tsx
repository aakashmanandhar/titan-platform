import { Activity, House, MessageCircle, ScanLine, ShieldCheck } from "lucide-react";
import { useEffect, useState, type ComponentType } from "react";
import About from "./screens/About";
import Body from "./screens/Body";
import Coach from "./screens/Coach";
import Home from "./screens/Home";
import Plan from "./screens/Plan";
import Powders from "./screens/Powders";

export type Route = "home" | "body" | "plan" | "powders" | "coach" | "about";

const TABS: { id: Route; label: string; icon: ComponentType<{ size?: number }> }[] = [
  { id: "home", label: "Today", icon: House },
  { id: "body", label: "Body", icon: ScanLine },
  { id: "plan", label: "Plan", icon: Activity },
  { id: "powders", label: "Powders", icon: ShieldCheck },
  { id: "coach", label: "Coach", icon: MessageCircle },
];

const ROUTES: Route[] = ["home", "body", "plan", "powders", "coach", "about"];
const fromHash = (): Route => {
  const h = window.location.hash.replace("#/", "") as Route;
  return ROUTES.includes(h) ? h : "home";
};

export default function App() {
  const [route, setRoute] = useState<Route>(fromHash);
  useEffect(() => {
    const onHash = () => setRoute(fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const go = (r: Route) => {
    if (r !== route) {
      window.location.hash = `/${r}`;
      window.scrollTo({ top: 0 });
    }
  };

  const Screen = { home: Home, body: Body, plan: Plan, powders: Powders, coach: Coach, about: About }[route];

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <div className="brand"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" />Titan</div>
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} className="rail-link" aria-current={route === id ? "page" : undefined} onClick={() => go(id)}>
            <Icon size={21} />{label}
          </button>
        ))}
        <button className="rail-link" aria-current={route === "about" ? "page" : undefined} onClick={() => go("about")}>
          <span style={{ width: 21, textAlign: "center", fontWeight: 700 }}>i</span>How it works
        </button>
        <p className="rail-foot">Your measurements stay in this browser.<br />Designed and developed by Aakash Manandhar.</p>
      </nav>

      <main className="main" id="main">
        <Screen go={go} />
      </main>

      <nav className="tabbar" aria-label="Main">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} className="tab" aria-current={route === id ? "page" : undefined} onClick={() => go(id)}>
            <Icon size={23} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

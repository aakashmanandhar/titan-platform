import {
  Activity, Bot, Calculator, Cpu, Dumbbell, LayoutGrid, MoreHorizontal, Salad, ScanLine, Settings, ShieldCheck, Target,
  Home,
  ChartSpline,
  type LucideIcon,
} from "lucide-react";
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { match } from "./router";

// One route table drives both shells, the command palette and keyboard shortcuts.
// tab: which mobile tab owns the route ("more" routes live under the More screen).
export type Tab = "today" | "plan" | "food" | "train" | "coach" | "more";

export interface Route {
  id: string;
  path: string;
  title: string;
  short?: string;
  icon: LucideIcon;
  tab: Tab;
  key?: string; // shortcut: g + key
  nav?: "main" | "insight" | "system";
  hint?: string;
  fullscreen?: boolean; // mobile: hide the tab bar (workout mode)
  parent?: string;
  screen: LazyExoticComponent<ComponentType<{ params: Record<string, string> }>>;
}

// the home page is the front door: start fetching it while the app boots when it is the first screen
const loadWelcome = () => import("../screens/Welcome");
if (typeof window !== "undefined" && /\/titan\/?$/.test(window.location.pathname)) void loadWelcome();

const S = {
  Today: lazy(() => import("../screens/Today")),
  Calculator: lazy(() => import("../screens/Calculator")),
  Programs: lazy(() => import("../screens/Programs")),
  Projection: lazy(() => import("../screens/Projection")),
  Diet: lazy(() => import("../screens/Diet")),
  Train: lazy(() => import("../screens/Train")),
  Workout: lazy(() => import("../screens/Workout")),
  Proteins: lazy(() => import("../screens/Proteins")),
  ProteinDetail: lazy(() => import("../screens/ProteinDetail")),
  Compare: lazy(() => import("../screens/Compare")),
  Coach: lazy(() => import("../screens/Coach")),
  Hood: lazy(() => import("../screens/UnderTheHood")),
  Settings: lazy(() => import("../screens/Settings")),
  More: lazy(() => import("../screens/More")),
  Welcome: lazy(loadWelcome),
  Insights: lazy(() => import("../screens/Insights")),
};

export const ROUTES: Route[] = [
  { id: "home", path: "/", title: "Home", icon: Home, tab: "more", key: "h", nav: "system", hint: "What Titan is and where to start", fullscreen: true, screen: S.Welcome },
  { id: "today", path: "/today", title: "Today", icon: LayoutGrid, tab: "today", key: "t", nav: "main", hint: "Rings, trend, meals and workout", screen: S.Today },
  { id: "programs", path: "/programs", title: "Programs", short: "Plan", icon: Target, tab: "plan", key: "p", nav: "main", hint: "Your fat-loss or muscle program", screen: S.Programs },
  { id: "diet", path: "/diet", title: "Diet", short: "Food", icon: Salad, tab: "food", key: "d", nav: "main", hint: "Meals, macros and foods", screen: S.Diet },
  { id: "train", path: "/train", title: "Train", icon: Dumbbell, tab: "train", key: "w", nav: "main", hint: "Workouts and exercise library", screen: S.Train },
  { id: "coach", path: "/coach", title: "Coach", icon: Bot, tab: "coach", key: "a", nav: "main", hint: "Ask questions, with sources", screen: S.Coach },
  { id: "insights", path: "/insights", title: "Insights", icon: ChartSpline, tab: "today", key: "i", nav: "insight", hint: "Trend, forecast, measured burn and consistency", parent: "/today", screen: S.Insights },
  { id: "proteins", path: "/proteins", title: "Protein rankings", short: "Proteins", icon: ShieldCheck, tab: "more", key: "r", nav: "insight", hint: "Powders scored and certified", screen: S.Proteins },
  { id: "compare", path: "/proteins/compare", title: "Compare proteins", icon: ShieldCheck, tab: "more", parent: "/proteins", screen: S.Compare },
  { id: "protein", path: "/proteins/:code", title: "Protein", icon: ShieldCheck, tab: "more", parent: "/proteins", screen: S.ProteinDetail },
  { id: "projection", path: "/projection", title: "Body projection", short: "Projection", icon: ScanLine, tab: "plan", key: "b", nav: "insight", hint: "See where a plan could take you", parent: "/programs", screen: S.Projection },
  { id: "calculator", path: "/calculator", title: "Calculator", icon: Calculator, tab: "more", key: "c", nav: "insight", hint: "BMI, BMR, TDEE and body fat", screen: S.Calculator },
  { id: "hood", path: "/under-the-hood", title: "Under the hood", short: "Pipeline", icon: Cpu, tab: "more", key: "u", nav: "system", hint: "Pipeline, data quality and models", screen: S.Hood },
  { id: "settings", path: "/settings", title: "Settings", icon: Settings, tab: "more", key: "s", nav: "system", hint: "Theme, install, export or delete data", screen: S.Settings },
  { id: "workout", path: "/train/workout/:day", title: "Workout", icon: Activity, tab: "train", fullscreen: true, parent: "/train", screen: S.Workout },
  { id: "more", path: "/more", title: "More", icon: MoreHorizontal, tab: "more", screen: S.More },
];

export const TABS: { tab: Tab; label: string; icon: LucideIcon; path: string }[] = [
  { tab: "today", label: "Today", icon: LayoutGrid, path: "/today" },
  { tab: "plan", label: "Plan", icon: Target, path: "/programs" },
  { tab: "food", label: "Food", icon: Salad, path: "/diet" },
  { tab: "train", label: "Train", icon: Dumbbell, path: "/train" },
  { tab: "coach", label: "Coach", icon: Bot, path: "/coach" },
];

export function resolve(path: string): { route: Route; params: Record<string, string> } | null {
  for (const r of ROUTES) {
    const params = match(r.path, path);
    if (params) return { route: r, params };
  }
  return null;
}

export const isTabRoot = (r: Route) => TABS.some((t) => t.path === r.path) || r.id === "more";

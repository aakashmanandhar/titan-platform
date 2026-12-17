import type { JSX } from "react";

// Titan's one illustration style: line art on a 24 px grid (scaled), 1.75 stroke, round caps,
// tinted with tokens. Used for food groups, the muscle map and empty states.

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export type FoodGroup = "meat" | "poultry" | "fish_seafood" | "dairy" | "egg" | "legume_soy" | "nut_seed" | "grain" | "vegetable" | "fruit" | "prepared_or_other";

export const FOOD_GROUP_LABEL: Record<FoodGroup, string> = {
  meat: "Meat", poultry: "Poultry", fish_seafood: "Fish & seafood", dairy: "Dairy", egg: "Eggs", legume_soy: "Legumes & soy",
  nut_seed: "Nuts & seeds", grain: "Grains", vegetable: "Vegetables", fruit: "Fruit", prepared_or_other: "Prepared & other",
};

const FOOD_PATHS: Record<FoodGroup, JSX.Element> = {
  meat: <><path d="M5 9c0-3 3-5 7-5s8 2 8 6-3 9-8 9-7-3-7-6z" /><path d="M9 11c1-1 3-1 4 0" /><circle cx="15" cy="9" r="1.2" /></>,
  poultry: <><path d="M14 4c3 0 6 3 6 6s-3 5-6 5l-4 4" /><path d="M10 19l-2 1-1-1 1-2" /><path d="M14 4c-3 0-5 2-5 5 0 2 1 4 3 5" /></>,
  fish_seafood: <><path d="M3 12c3-4 7-6 11-6s6 3 7 6c-1 3-3 6-7 6s-8-2-11-6z" /><path d="M3 12l-1-3M3 12l-1 3" /><circle cx="16" cy="11" r="1" /></>,
  dairy: <><path d="M8 3h8v3l2 3v12H6V9l2-3z" /><path d="M6 13h12" /><path d="M8 6h8" /></>,
  egg: <><path d="M12 3c4 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3-11 7-11z" /><path d="M9 14a3 3 0 0 0 3 3" /></>,
  legume_soy: <><path d="M4 16c3-7 9-11 16-12-1 7-5 13-12 16" /><circle cx="9" cy="14" r="1.6" /><circle cx="12.5" cy="10.5" r="1.6" /><circle cx="16" cy="7.5" r="1.4" /></>,
  nut_seed: <><path d="M12 3c4 2 6 6 6 10s-3 8-6 8-6-4-6-8 2-8 6-10z" /><path d="M12 6v12" /></>,
  grain: <><path d="M12 21V7" /><path d="M12 9c-2-1-3-3-3-5 2 0 3 2 3 5zM12 9c2-1 3-3 3-5-2 0-3 2-3 5z" /><path d="M12 14c-2-1-4-3-4-5 2 0 4 2 4 5zM12 14c2-1 4-3 4-5-2 0-4 2-4 5z" /></>,
  vegetable: <><path d="M5 19c0-8 6-14 14-14 0 8-6 14-14 14z" /><path d="M5 19l8-8" /></>,
  fruit: <><path d="M12 7c-4-2-8 0-8 5 0 5 4 9 8 9s8-4 8-9c0-5-4-7-8-5z" /><path d="M12 7c0-2 1-3 3-4" /></>,
  prepared_or_other: <><path d="M3 12h18" /><path d="M5 12c0 4 3 7 7 7s7-3 7-7" /><path d="M9 8c0-1 1-2 0-3M13 8c0-1 1-2 0-3" /></>,
};

export function FoodGlyph({ group, size = 28 }: { group: string; size?: number }) {
  const g = (group in FOOD_PATHS ? group : "prepared_or_other") as FoodGroup;
  return (
    <span className={`food-glyph fg-${g}`} style={{ width: size + 16, height: size + 16 }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size} height={size} {...S}>{FOOD_PATHS[g]}</svg>
    </span>
  );
}

/* ---------- Muscle map: front and back figure, wger muscle names highlighted ---------- */
const MUSCLE_ALIASES: Record<string, string> = {
  "obliquus externus abdominis": "obliques", brachialis: "biceps", soleus: "calves", "serratus anterior": "chest",
  trapezius: "traps", "biceps femoris": "hamstrings", "anterior deltoid": "shoulders", deltoid: "shoulders",
  "gluteus maximus": "glutes", "latissimus dorsi": "lats", "pectoralis major": "chest", "rectus abdominis": "abs",
  quadriceps: "quads", gastrocnemius: "calves",
};
const norm = (m: string) => {
  const k = m.trim().toLowerCase();
  return MUSCLE_ALIASES[k] ?? k;
};
export const parseMuscles = (s: string) => s.split(/[|,]/).map(norm).filter(Boolean);

// regions per view: [muscle, svg element]
const FRONT: [string, JSX.Element][] = [
  ["shoulders", <><ellipse cx="22" cy="31" rx="5" ry="4" /><ellipse cx="46" cy="31" rx="5" ry="4" /></>],
  ["chest", <path d="M26 32h7v8c-3 1-6 0-7-2zM42 32h-7v8c3 1 6 0 7-2z" />],
  ["biceps", <><ellipse cx="19" cy="42" rx="3" ry="6" /><ellipse cx="49" cy="42" rx="3" ry="6" /></>],
  ["abs", <rect x="30" y="42" width="8" height="15" rx="2" />],
  ["obliques", <><path d="M26 43l3 1v12l-3-3z" /><path d="M42 43l-3 1v12l3-3z" /></>],
  ["quads", <><path d="M25 62h8l-1 20h-6z" /><path d="M43 62h-8l1 20h6z" /></>],
  ["calves", <><ellipse cx="29" cy="93" rx="3" ry="6" /><ellipse cx="39" cy="93" rx="3" ry="6" /></>],
];
const BACK: [string, JSX.Element][] = [
  ["traps", <path d="M28 26h12l-2 8h-8z" />],
  ["shoulders", <><ellipse cx="22" cy="31" rx="5" ry="4" /><ellipse cx="46" cy="31" rx="5" ry="4" /></>],
  ["lats", <><path d="M26 35l7 2v12l-6-4z" /><path d="M42 35l-7 2v12l6-4z" /></>],
  ["triceps", <><ellipse cx="19" cy="42" rx="3" ry="6" /><ellipse cx="49" cy="42" rx="3" ry="6" /></>],
  ["glutes", <><ellipse cx="29.5" cy="60" rx="4.5" ry="4" /><ellipse cx="38.5" cy="60" rx="4.5" ry="4" /></>],
  ["hamstrings", <><path d="M25 66h8l-1 16h-6z" /><path d="M43 66h-8l1 16h6z" /></>],
  ["calves", <><ellipse cx="29" cy="93" rx="3" ry="6" /><ellipse cx="39" cy="93" rx="3" ry="6" /></>],
];

function Figure({ regions, primary, secondary, label }: { regions: [string, JSX.Element][]; primary: Set<string>; secondary: Set<string>; label: string }) {
  return (
    <svg viewBox="0 0 68 108" className="muscle-fig" role="img" aria-label={label}>
      <g className="mf-body" {...S} strokeWidth={1.4}>
        <circle cx="34" cy="13" r="7" />
        <path d="M27 21c-1 3-4 5-8 6-4 1-5 4-5 8l1 18c0 3 1 6 2 9M41 21c1 3 4 5 8 6 4 1 5 4 5 8l-1 18c0 3-1 6-2 9" />
        <path d="M24 32c1 8 2 18 0 26M44 32c-1 8-2 18 0 26" />
        <path d="M24 58c0 8 1 20 3 30 1 6 1 11 1 16h4l1-20 1-14 1 14 1 20h4c0-5 0-10 1-16 2-10 3-22 3-30" />
      </g>
      {regions.map(([m, el]) => (
        <g key={m} className={`mf-region${primary.has(m) ? " is-primary" : secondary.has(m) ? " is-secondary" : ""}`}>{el}</g>
      ))}
    </svg>
  );
}

export function MuscleMap({ primary, secondary = "" }: { primary: string; secondary?: string }) {
  const p = new Set(parseMuscles(primary));
  const s = new Set(parseMuscles(secondary));
  const names = [...p].join(", ") || "not specified";
  return (
    <div className="muscle-map">
      <Figure regions={FRONT} primary={p} secondary={s} label={`Front view. Primary muscles: ${names}`} />
      <Figure regions={BACK} primary={p} secondary={s} label="Back view" />
    </div>
  );
}

/* ---------- Empty-state art ---------- */
export function EmptyArt({ kind }: { kind: "weights" | "workouts" | "chat" | "search" | "offline" }) {
  return (
    <svg viewBox="0 0 120 80" width="120" height="80" className="empty-svg" aria-hidden="true" {...S}>
      <rect x="8" y="10" width="104" height="60" rx="10" className="ea-frame" />
      {kind === "weights" && <><path d="M20 52l18-10 14 6 18-16 14 6 16-10" className="ea-accent" /><circle cx="100" cy="28" r="3" className="ea-accent" /></>}
      {kind === "workouts" && <><path d="M34 40h52M40 32v16M80 32v16M46 35v10M74 35v10" className="ea-accent" /></>}
      {kind === "chat" && <><path d="M26 28h44a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H42l-8 6v-6h-8a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6z" className="ea-accent" /><path d="M84 34h12M84 42h8" /></>}
      {kind === "search" && <><circle cx="55" cy="38" r="12" className="ea-accent" /><path d="M64 47l10 10" className="ea-accent" /></>}
      {kind === "offline" && <><path d="M34 46a26 26 0 0 1 52 0M44 46a16 16 0 0 1 32 0" className="ea-accent" /><path d="M36 30l48 28" /></>}
    </svg>
  );
}

/* ---------- Brand mark ---------- */
/** Titan mark: a column whose capital holds up the circle of the sky (Atlas). Sibling of the Odyssey mark:
 *  same 24-unit grid, circle and two-tone fill. `tile` puts it in white on the brand gradient. */
export function TitanMark({ size = 28, tile = true }: { size?: number; tile?: boolean }) {
  const glyph = (
    <>
      <circle cx="12" cy="12" r="9.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path fill="currentColor" d="M5.9 6.4h12.2l-1.2 1.6H7.1z" />
      <path fill="currentColor" opacity=".72" d="M9.7 8.6h1.9v7.4H9.4z" />
      <path fill="currentColor" d="M12.4 8.6h1.9l.3 7.4h-2.2z" />
      <path fill="currentColor" d="M7 16.6h10c-.4 1.2-1.3 1.8-2.6 1.8H9.6c-1.3 0-2.2-.6-2.6-1.8z" />
    </>
  );
  if (!tile) {
    return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="titan-mark">{glyph}</svg>;
  }
  return (
    <span className="titan-mark is-tile" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={Math.round(size * 0.75)} height={Math.round(size * 0.75)}>{glyph}</svg>
    </span>
  );
}

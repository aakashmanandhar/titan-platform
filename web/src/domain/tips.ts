import type { Profile, Session, WeightEntry } from "../store/store";
import type { Targets } from "./targets";

// The Today coach tip is computed on the device from your own logs (no network). Neutral, practical wording.
export interface Tip { title: string; body: string; action?: { label: string; to: string } }

const daysAgo = (date: string) => Math.floor((Date.now() - new Date(`${date}T12:00:00`).getTime()) / 86_400_000);

export function coachTip(p: Profile, t: Targets, weights: WeightEntry[], sessions: Session[], eatenProtein: number): Tip {
  const last = weights[weights.length - 1];
  if (!p.setupDone) return { title: "Start with your numbers", body: "Two minutes in the calculator gives Titan your energy needs and a body-fat estimate, and everything else follows from there.", action: { label: "Open the calculator", to: "/calculator" } };
  if (t.floored) return { title: "Your intake is at the safe floor", body: "A faster pace would push calories below what is safe, so Titan holds them at the floor. A gentler pace usually works better long term.", action: { label: "Adjust your pace", to: "/programs" } };
  if (!last || daysAgo(last.date) > 7) return { title: "Weigh in this week", body: "One or two weigh-ins a week, same time of day, are enough to see your trend through day-to-day water swings.", action: { label: "Log weight", to: "/today?log=weight" } };
  const recent = sessions.filter((s) => daysAgo(s.date) <= 7).length;
  if (recent === 0) return { title: "Protect your muscle", body: "Resistance training two or three times a week is what tells your body to keep muscle while you are in a deficit.", action: { label: "See today's workout", to: "/train" } };
  if (eatenProtein < t.proteinG * 0.5 && new Date().getHours() >= 15) return { title: "Protein is behind today", body: `You are at ${Math.round(eatenProtein)} of ${t.proteinG} g. A protein-rich snack now makes dinner easier.`, action: { label: "See food ideas", to: "/diet" } };
  if (weights.length >= 4) {
    const first = weights[Math.max(0, weights.length - 8)];
    const change = last.kg - first.kg;
    if (p.goal === "fat_loss" && change > 0.3) return { title: "Trend is flat or up", body: "Weight moves with water and salt from day to day. If the 2-week trend stays flat, take about 100 kcal off and keep protein where it is." };
  }
  return { title: "Keep the streak going", body: `${recent} workout${recent === 1 ? "" : "s"} in the last 7 days. Consistency matters more than any single day.` };
}

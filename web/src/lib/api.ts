import { rfm } from "../domain/body";
import type { Sex } from "../domain/energyBalance";

const API = `${import.meta.env.BASE_URL}api`;

export interface BodyFatResult { body_fat_pct: number; low: number; high: number; method: string; offline?: boolean }

export async function estimateBodyFat(input: { sex: Sex; age: number; height_cm: number; weight_kg: number; waist_cm: number }): Promise<BodyFatResult> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(`${API}/v1/body-fat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch {
    const v = rfm(input.sex, input.height_cm, input.waist_cm);
    return { body_fat_pct: +v.toFixed(1), low: +(v - 4).toFixed(1), high: +(v + 4).toFixed(1), method: "RFM formula (offline)", offline: true };
  }
}

export interface CoachReply { answer: string; citations: { n: number; title: string; section: string; source_url: string }[]; mode: string; flags: string[] }

export async function askCoach(question: string, context?: Record<string, unknown>): Promise<CoachReply> {
  const r = await fetch(`${API}/v1/coach`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, context }) });
  if (r.status === 429) throw new Error("You're asking quickly. Wait a minute, then try again.");
  if (!r.ok) throw new Error("The coach is offline right now. Try again later.");
  return r.json();
}

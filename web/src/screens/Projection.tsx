import { Info, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { usePlatform } from "../app/platform";
import { project } from "../domain/energyBalance";
import { GOAL_LABEL, person, targetsFor } from "../domain/targets";
import { useStore } from "../store/store";
import { BodyFigure } from "../ui/BodyFigure";
import { LineChart } from "../ui/Chart";
import { Button, Card, Disclaimer, EmptyState, MetricTile, Slider, Switch } from "../ui/core";
import { Page } from "../ui/Page";

// A what-if view of the current plan: the energy-balance model (Hall/Forbes-style partitioning) run forward
// 16 weeks, drawn as a stylised body-composition silhouette. It shows proportions, not how anyone will look.

const signed = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(d)}`;

export default function Projection() {
  const profile = useStore("profile");
  const platform = usePlatform();
  const t = targetsFor(profile);
  const [training, setTraining] = useState(true);
  const [week, setWeek] = useState(16);
  const [playing, setPlaying] = useState(false);
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const weeks = useMemo(() => {
    try { return t.blocked ? [] : project(person(profile), t.kcal, 16, training, t.proteinPerKg); } catch { return []; }
  }, [profile, t.kcal, t.blocked, t.proteinPerKg, training]);

  // play steps through the weeks; paused automatically when the tab is hidden
  useEffect(() => {
    if (!playing) return undefined;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setWeek((w) => {
        if (w >= 16) { setPlaying(false); return 16; }
        return w + 1;
      });
    }, 320);
    return () => clearInterval(id);
  }, [playing]);

  if (!weeks.length) {
    return (
      <Page title="Body projection" back="/programs">
        <EmptyState title="No projection for this goal" action={<Button to="/programs">Change your goal</Button>}>{t.blocked ?? "Set up your numbers in the calculator to see a projection."}</EmptyState>
      </Page>
    );
  }

  const now = weeks[0];
  const w = weeks[week];
  const fig = (x: typeof now, label: string, ghost?: typeof now) => (
    <BodyFigure sex={profile.sex} heightCm={profile.heightCm} fatKg={x.fatKg} leanKg={x.leanKg} ghost={ghost ? { fatKg: ghost.fatKg, leanKg: ghost.leanKg } : undefined}
      label={`${label}: about ${x.weightKg.toFixed(1)} kg with ${x.bodyFatPct.toFixed(1)}% body fat. Illustration, not a likeness.`} />
  );

  const stats = (
    <div className="stat-list">
      <div><span className="label">Weight</span><span className="metric">{w.weightKg.toFixed(1)}<span className="unit">kg</span></span><span className="small muted num">{signed(w.weightKg - now.weightKg)} kg</span></div>
      <div><span className="label">Body fat</span><span className="metric">{w.bodyFatPct.toFixed(1)}<span className="unit">%</span></span><span className="small muted num">{signed(w.bodyFatPct - now.bodyFatPct)} points</span></div>
      <div><span className="label">Fat mass</span><span className="metric t-energy">{w.fatKg.toFixed(1)}<span className="unit">kg</span></span><span className="small muted num">{signed(w.fatKg - now.fatKg)} kg</span></div>
      <div><span className="label">Lean mass</span><span className="metric">{w.leanKg.toFixed(1)}<span className="unit">kg</span></span><span className="small muted num">{signed(w.leanKg - now.leanKg)} kg</span></div>
    </div>
  );

  const scrub = (
    <div className="scrub">
      <Button icon={playing ? Pause : Play} aria-label={playing ? "Pause" : "Play the 16 weeks"} disabled={reduced}
        onClick={() => { if (!playing && week >= 16) setWeek(0); setPlaying(!playing); }} />
      <Slider label="Week" showLabel={false} value={week} min={0} max={16} onChange={(v) => { setPlaying(false); setWeek(v); }} format={(v) => `Week ${v}`} />
      <span className="num strong" aria-live="polite">Week {week}</span>
    </div>
  );

  const chart = (
    <LineChart label="Projected weight and fat mass over 16 weeks" height={platform === "mobile" ? 180 : 220} xTitle="Week" xFormat={(v) => `W${v}`} yFormat={(v) => v.toFixed(0)}
      series={[
        { label: "Weight", color: "var(--brand)", points: weeks.map((x) => ({ x: x.week, y: x.weightKg })) },
        { label: "Lean mass", color: "var(--body-lean)", dashed: true, points: weeks.map((x) => ({ x: x.week, y: x.leanKg })) },
      ]} />
  );

  return (
    <Page title="Body projection" subtitle={`${GOAL_LABEL[profile.goal]} at ${t.kcal.toLocaleString()} kcal and ${t.proteinG} g protein a day`} back="/programs">
      <div className="proj">
        <Card>
          <div className="stack" style={{ "--gap": "var(--s-5)" } as React.CSSProperties}>
            <div className="row-between">
              <span className="estimate-tag"><Info size={16} aria-hidden="true" />Estimate</span>
              <span className="small muted">Dashed outline: where you start</span>
            </div>
            <div className="proj-stage">
              <figure className="proj-fig is-now">{fig(now, "Now")}<figcaption className="small muted">Now · <span className="num">{now.weightKg.toFixed(1)} kg</span></figcaption></figure>
              <figure className="proj-fig">{fig(w, `Week ${week}`, now)}<figcaption className="small"><span className="strong">Week {week}</span> · <span className="num">{w.weightKg.toFixed(1)} kg</span></figcaption></figure>
            </div>
            <div className="proj-legend"><span><i style={{ background: "var(--body-lean)" }} />Lean mass</span><span><i style={{ background: "var(--body-fat)" }} />Fat layer</span></div>
            {scrub}
          </div>
        </Card>
        <div className="stack">
          <Card title={`At week ${week}`}>{stats}</Card>
          <Card title="Trend">{chart}</Card>
          <Card>
            <Switch label="Include resistance training" hint="Training with enough protein keeps more of the weight you lose as fat rather than muscle." checked={training} onChange={setTraining} />
          </Card>
          {platform !== "mobile" && <MetricTile label="Daily burn at week 16" value={<span className="metric">{weeks[16].tdee.toLocaleString()}</span>} unit="kcal" hint="Burn falls as you lose weight; the model includes this." />}
          <Disclaimer>This is a model, not a promise. Real progress varies with sleep, stress, water and how closely you follow the plan. The figure shows proportions of fat and lean mass, not how you will look.</Disclaimer>
        </div>
      </div>
    </Page>
  );
}

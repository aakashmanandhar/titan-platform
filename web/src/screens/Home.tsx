import { ArrowUpRight, Lock } from "lucide-react";
import { useMemo } from "react";
import BodyFigure from "../components/BodyFigure";
import ScoreBar, { scoreTone } from "../components/ScoreBar";
import TopBar, { type ScreenProps } from "../components/TopBar";
import { bmi, bmiCategory, rfm } from "../lib/body";
import { usePowderIndex, useSnapshot, type MarketRow } from "../lib/data";
import { planCalories } from "../lib/energyBalance";
import { eur, PROTEIN_LABEL } from "../lib/format";
import { useProfile } from "../lib/profile";

export default function Home({ go }: ScreenProps) {
  const { profile: p } = useProfile();
  const powders = usePowderIndex();
  const market = useSnapshot<MarketRow[]>("market.json");

  const bf = p.bodyFatPct ?? Math.max(rfm(p.sex, p.heightCm, p.waistCm), 5);
  const fatKg = (p.weightKg * bf) / 100;
  const leanKg = p.weightKg - fatKg;
  const b = bmi(p.weightKg, p.heightCm);
  const targets = useMemo(
    () => planCalories({ sex: p.sex, age: p.age, heightCm: p.heightCm, weightKg: p.weightKg, bodyFatPct: bf, activity: p.activity }, p.goal),
    [p, bf],
  );
  const top = (powders.data ?? []).filter((x) => p.diet !== "vegan" || x.is_vegan).slice(0, 6);
  const marketRows = [...(market.data ?? [])].sort((a, b2) => b2.avg_titan_score - a.avg_titan_score);

  return (
    <div className="screen">
      <TopBar title="Today" go={go} />

      <section className="hero" aria-labelledby="hero-title">
        <BodyFigure className="hero-figure" sex={p.sex} heightCm={p.heightCm} fatKg={fatKg} leanKg={leanKg}
          label={`Illustration: ${leanKg.toFixed(0)} kg lean mass, ${fatKg.toFixed(0)} kg fat mass`} />
        <div className="hero-copy">
          {p.saved ? (
            <>
              <h2 id="hero-title">{leanKg.toFixed(1)} kg lean, {fatKg.toFixed(1)} kg fat</h2>
              <div className="readouts">
                <div className="readout"><span className="value num">{bf.toFixed(1)}<small>%</small></span><span className="label">Body fat</span></div>
                <div className="readout"><span className="value num">{b.toFixed(1)}</span><span className="label">BMI · {bmiCategory(b).label.toLowerCase()}</span></div>
                <div className="readout"><span className="value num">{targets.proteinG}<small>g</small></span><span className="label">Protein a day</span></div>
              </div>
            </>
          ) : (
            <>
              <h2 id="hero-title">See what your weight is made of</h2>
              <p className="muted">Five measurements give an estimate of your fat and lean mass, drawn like a body-composition scan.</p>
            </>
          )}
          <div className="legend" aria-hidden="true">
            <span><i style={{ background: "var(--lean)" }} />Lean mass</span>
            <span><i style={{ background: "var(--fat)" }} />Fat mass</span>
          </div>
        </div>
        <div className="hero-actions">
          <button className="btn btn-primary" onClick={() => go(p.saved ? "plan" : "body")}>
            {p.saved ? "Open my plan" : "Measure yourself"}
          </button>
          {p.saved && <button className="btn btn-ghost" onClick={() => go("body")}>Update measurements</button>}
        </div>
      </section>

      <section aria-labelledby="top-title" style={{ display: "grid", gap: 12 }}>
        <div className="panel-head" style={{ marginBottom: 0 }}>
          <h2 id="top-title" style={{ fontSize: "var(--t-lg)" }}>Highest-rated protein powders</h2>
          <button className="chip" onClick={() => go("powders")}>See all <ArrowUpRight size={15} /></button>
        </div>
        {powders.loading && <div className="shelf">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 150 }} />)}</div>}
        {powders.error && <p className="muted small">Product data is being refreshed. Check back shortly.</p>}
        <div className="shelf">
          {top.map((x) => (
            <button key={x.product_code} className="powder-card" onClick={() => go("powders")}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span className="score num" style={{ color: scoreTone(x.titan_score) }}>{x.titan_score}</span>
                <span className="pill pill-plain">{PROTEIN_LABEL[x.protein_type] ?? x.protein_type}</span>
              </div>
              <ScoreBar p={x} />
              <div>
                <div className="name">{x.product_name}</div>
                <div className="small muted">{x.brand ?? "Unknown brand"} · {x.cost_per_25g_protein_eur != null ? `${eur(x.cost_per_25g_protein_eur)} per 25 g protein` : `${x.protein_g_100g} g protein per 100 g`}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {marketRows.length > 0 && (
        <section className="panel" aria-labelledby="market-title">
          <div className="panel-head"><h2 id="market-title">Average score by protein type</h2></div>
          <div style={{ display: "grid", gap: 10 }}>
            {marketRows.map((m) => (
              <div key={m.protein_type} style={{ display: "grid", gridTemplateColumns: "minmax(92px, 140px) 1fr 40px", gap: 12, alignItems: "center" }}>
                <span className="small">{m.display_name ?? PROTEIN_LABEL[m.protein_type]}</span>
                <div style={{ height: 10, background: "var(--surface-2)", borderRadius: 5, overflow: "hidden" }}>
                  <div style={{ width: `${m.avg_titan_score}%`, height: "100%", background: scoreTone(m.avg_titan_score), borderRadius: 5 }} />
                </div>
                <span className="small num" style={{ textAlign: "right", fontWeight: 650 }}>{Math.round(m.avg_titan_score)}</span>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 14 }}>Based on {marketRows.reduce((s, m) => s + m.products, 0).toLocaleString()} products from Open Food Facts. "Unknown" means neither the ingredients nor the name identify the protein.</p>
        </section>
      )}

      <p className="notice"><Lock size={16} />Your measurements are saved only in this browser. Titan has no accounts and keeps no record of you.</p>
    </div>
  );
}

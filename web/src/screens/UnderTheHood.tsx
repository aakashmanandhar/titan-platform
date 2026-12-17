import { CheckCircle2, Database } from "lucide-react";
import { usePlatform } from "../app/platform";
import { useSnapshot, type MarketRow, type Meta, type Stats } from "../lib/data";
import { eur } from "../lib/format";
import { Badge, Card, Disclaimer, Ic, MetricTile, Skeleton } from "../ui/core";
import { Page } from "../ui/Page";

interface ModelCard {
  model: string; label: string; training_data: string; baseline: string; features: string[];
  metrics: { mae: number; rmse: number; r2: number; baseline_mae: number; interval_coverage: number; n_train: number; n_test: number };
  gate: { version: number; promoted: boolean; beats_baseline: boolean };
  limitations: string[];
}

// The architecture is drawn as data: columns of nodes, each flowing into the next column.
const ARCH = [
  { title: "Sources", nodes: ["Open Food Facts", "Open Prices", "USDA FoodData Central", "CDC NHANES (DXA)", "wger exercises", "NIH fact sheets"] },
  { title: "Lakehouse", nodes: ["Bronze: raw feeds", "Silver: cleaned, typed", "Gold: marts and scores"], note: "dbt · Databricks / DuckDB · Dagster" },
  { title: "Intelligence", nodes: ["Body-fat model", "Titan score", "RAG coach", "MCP server"], note: "MLflow gate · pgvector · guardrails" },
  { title: "Serving", nodes: ["JSON snapshots", "FastAPI", "This app (PWA)"], note: "Stateless · cached · local-first" },
];

function Architecture() {
  const platform = usePlatform();
  if (platform === "mobile") {
    return (
      <ol className="arch-list">
        {ARCH.map((c, i) => (
          <li key={c.title}>
            <span className="ex-n num">{i + 1}</span>
            <div className="row-main"><span className="row-title">{c.title}</span><span className="row-sub">{c.nodes.join(" · ")}</span>{c.note && <span className="small muted">{c.note}</span>}</div>
          </li>
        ))}
      </ol>
    );
  }
  const W = 1000, colW = 200, gap = (W - colW * ARCH.length) / (ARCH.length - 1), nodeH = 34, vGap = 10, top = 40;
  const H = top + 6 * (nodeH + vGap) + 40;
  const x = (i: number) => i * (colW + gap);
  const y = (n: number, count: number) => top + ((6 - count) * (nodeH + vGap)) / 2 + n * (nodeH + vGap);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="arch" role="img" aria-label={`Data flows from ${ARCH[0].nodes.join(", ")} through a bronze, silver and gold lakehouse to the model, score, coach and MCP server, and is served as JSON snapshots and an API to this app.`}>
      <defs>
        <marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" className="arch-arrowhead" /></marker>
      </defs>
      {ARCH.slice(0, -1).map((c, i) => (
        <path key={c.title} d={`M${x(i) + colW + 6} ${H / 2 - 8} H${x(i + 1) - 8}`} className="arch-flow" markerEnd="url(#arr)" />
      ))}
      {ARCH.map((c, i) => (
        <g key={c.title}>
          <text x={x(i)} y={22} className="arch-col">{c.title}</text>
          {c.nodes.map((n, j) => (
            <g key={n} transform={`translate(${x(i)} ${y(j, c.nodes.length)})`}>
              <rect width={colW} height={nodeH} rx={8} className={`arch-node${i === ARCH.length - 1 && j === c.nodes.length - 1 ? " is-here" : ""}`} />
              <text x={12} y={nodeH / 2 + 5} className="arch-label">{n}</text>
            </g>
          ))}
          {c.note && <text x={x(i)} y={H - 12} className="arch-note">{c.note}</text>}
        </g>
      ))}
    </svg>
  );
}

export default function UnderTheHood() {
  const meta = useSnapshot<Meta & { engine?: string }>("meta.json");
  const stats = useSnapshot<Stats>("stats.json");
  const card = useSnapshot<ModelCard>("body_fat_model_card.json");
  const market = useSnapshot<MarketRow[]>("market.json");
  const q = stats.data?.powder_feed_quality;
  const m = card.data?.metrics;
  const age = meta.data ? Math.max(0, Math.round((Date.now() - new Date(meta.data.generated_at).getTime()) / 3_600_000)) : null;

  return (
    <Page title="Under the hood" subtitle="How Titan's data is collected, checked, modelled and served.">
      <div className="grid">
        <Card className="span-12" title="Architecture"><Architecture /></Card>

        <div className="span-12 tiles hood-tiles" {...(usePlatform() === "mobile" ? { tabIndex: 0, role: "region", "aria-label": "Platform numbers" } : {})}>
          <MetricTile label="Last data refresh" icon={Database} value={<span className="metric">{age == null ? "…" : age < 48 ? `${age} h` : `${Math.round(age / 24)} d`}</span>}
            hint={meta.data ? `${new Date(meta.data.generated_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · ${meta.data.engine ?? "dbt"}` : "Loading"} />
          <MetricTile label="Powders scored" value={<span className="metric">{stats.data?.powders.toLocaleString() ?? "…"}</span>} hint={`${stats.data?.powders_with_price ?? "…"} with a shelf price`} />
          <MetricTile label="Foods" value={<span className="metric">{meta.data?.files["foods.json"]?.toLocaleString() ?? "…"}</span>} hint="USDA protein sources" />
          <MetricTile label="Exercises" value={<span className="metric">{meta.data?.files["exercises.json"]?.toLocaleString() ?? "…"}</span>} hint="wger library" />
        </div>

        <Card className="span-6" title="Data quality: powder feed">
          {!q ? <Skeleton h={200} /> : (
            <div className="stack">
              <p className="small muted">Every record from Open Food Facts passes contract tests before it is scored. Rejected rows are kept in bronze for review.</p>
              <div className="funnel">
                {[
                  { k: "Records received", v: q.records, tone: "neutral" },
                  { k: "Accepted", v: q.accepted, tone: "good" },
                  { k: "Rejected: protein outside 30–100 g", v: q.rejected_protein_range, tone: "caution" },
                  { k: "Rejected: missing name", v: q.rejected_missing_name, tone: "caution" },
                  { k: "Rejected: impossible macros", v: q.rejected_macros, tone: "caution" },
                ].map((r) => (
                  <div key={r.k} className="funnel-row">
                    <div className="row-between small"><span>{r.k}</span><span className="num strong">{r.v.toLocaleString()}</span></div>
                    <div className={`bar bar-${r.tone}`}><span style={{ transform: `scaleX(${r.v / q.records})` }} /></div>
                  </div>
                ))}
              </div>
              <p className="small muted num">Values set to empty as implausible: {q.energy_values_nulled} energy, {q.package_sizes_nulled} package sizes, {q.serving_sizes_nulled} serving sizes.</p>
            </div>
          )}
        </Card>

        <Card className="span-6" title="Model card: body-fat estimator" action={card.data && <Badge tone={card.data.gate.promoted ? "good" : "caution"}>v{card.data.gate.version} {card.data.gate.promoted ? "in production" : "not promoted"}</Badge>}>
          {!m || !card.data ? <Skeleton h={200} /> : (
            <div className="stack">
              <p className="small muted">Predicts DXA body fat from age, sex, height, weight and waist. Trained on {card.data.training_data}.</p>
              <div className="cmp-bars">
                <div className="row-between small"><span>Titan model, mean error</span><span className="num strong">{m.mae.toFixed(2)} points</span></div>
                <div className="bar bar-good"><span style={{ transform: `scaleX(${m.mae / Math.max(m.mae, m.baseline_mae)})` }} /></div>
                <div className="row-between small"><span>Waist formula (RFM), mean error</span><span className="num strong">{m.baseline_mae.toFixed(2)} points</span></div>
                <div className="bar bar-neutral"><span style={{ transform: `scaleX(${m.baseline_mae / Math.max(m.mae, m.baseline_mae)})` }} /></div>
              </div>
              <dl className="kv">
                <dt>Explained variance</dt><dd className="num">R² {m.r2.toFixed(2)}</dd>
                <dt>Typical error</dt><dd className="num">RMSE {m.rmse.toFixed(2)} points</dd>
                <dt>Range coverage</dt><dd className="num">{Math.round(m.interval_coverage * 100)}% of people fall inside the shown range</dd>
                <dt>Data</dt><dd className="num">{m.n_train.toLocaleString()} train · {m.n_test.toLocaleString()} test</dd>
                <dt>Release gate</dt><dd>{card.data.gate.beats_baseline ? <span className="row" style={{ "--gap": "6px" } as React.CSSProperties}><Ic icon={CheckCircle2} size={16} className="t-good" />Beats the baseline, promoted</span> : "Did not beat the baseline"}</dd>
              </dl>
              <ul className="small muted bullet">{card.data.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          )}
        </Card>

        <Card className="span-12" title="Market by protein type" pad={false}>
          {!market.data ? <Skeleton h={240} /> : (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Market by protein type">
              <table className="kv-table market">
                <thead><tr><th scope="col">Protein type</th><th scope="col" className="num">Products</th><th scope="col" className="num">Avg score</th><th scope="col" className="num">Avg € / 25 g</th><th scope="col" className="num">Certified</th></tr></thead>
                <tbody>
                  {market.data.map((r) => (
                    <tr key={r.protein_type}><th scope="row">{r.display_name}</th><td className="num">{r.products.toLocaleString()}</td><td className="num">{r.avg_titan_score.toFixed(1)}</td><td className="num">{eur(r.avg_cost_per_25g_protein_eur)}</td><td className="num">{r.pct_certified.toFixed(1)}%</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="span-12" title="Sources and licences">
          <ul className="chips is-wrap">{(meta.data?.sources ?? []).map((s) => <li key={s} className="chip is-static">{s}</li>)}</ul>
        </Card>
        <div className="span-12"><Disclaimer>Titan is a portfolio project. Data refreshes are scheduled; figures reflect the last successful run.</Disclaimer></div>
      </div>
    </Page>
  );
}

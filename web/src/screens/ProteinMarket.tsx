import { useMemo } from "react";
import { navigate } from "../app/router";
import { usePlatform } from "../app/platform";
import { usePowderIndex, useSnapshot, type Stats } from "../lib/data";
import { Card, MetricTile, Skeleton } from "../ui/core";
import { typeLabel } from "../ui/Product";
import { BarList, Scatter } from "../ui/Viz";

interface Market { protein_type: string; display_name: string; products: number; avg_titan_score: number; avg_protein_g_100g: number; avg_sugars_g_100g: number; pct_spiking_flag: number; pct_certified: number }

/** Market analytics over every scored powder: how protein type, density and score relate. */
export function ProteinMarket() {
  const idx = usePowderIndex();
  const platform = usePlatform();
  const market = useSnapshot<Market[]>("market.json");
  const stats = useSnapshot<Stats>("stats.json");

  const scatter = useMemo(() => {
    const rows = idx.data ?? [];
    const top = new Set([...rows].sort((a, b) => b.titan_score - a.titan_score).slice(0, 25).map((r) => r.product_code));
    // every product would be 6,000+ marks; a fixed stride keeps it light and representative
    const stride = Math.max(1, Math.floor(rows.length / 1400));
    return rows
      .filter((r, i) => i % stride === 0 || top.has(r.product_code))
      .map((r) => ({ id: r.product_code, x: r.protein_g_100g, y: r.titan_score, name: `${r.product_name}${r.brand ? ` · ${r.brand}` : ""}`, hot: top.has(r.product_code) }));
  }, [idx.data]);

  const scores = (idx.data ?? []).map((r) => r.titan_score).sort((a, b) => a - b);
  const median = scores.length ? scores[Math.floor(scores.length / 2)] : null;
  const strong = scores.length ? scores.filter((s) => s >= 70).length / scores.length : null;
  const types = (market.data ?? []).filter((m) => m.protein_type !== "unknown" && m.products >= 20);

  if (idx.loading || market.loading) return <div className="stack"><Skeleton h={118} r={16} /><Skeleton h={platform === "mobile" ? 420 : 560} r={16} /></div>;
  return (
    <div className="grid">
      <div className="span-12 tiles hood-tiles" {...(platform === "mobile" ? { tabIndex: 0, role: "region", "aria-label": "Market numbers" } : {})}>
        <MetricTile label="Powders analysed" value={<span className="metric">{(idx.data?.length ?? 0).toLocaleString()}</span>} hint={`from ${stats.data?.powder_feed_quality.records.toLocaleString() ?? "…"} label records`} />
        <MetricTile label="Median Titan score" value={<span className="metric">{median ?? "…"}</span>} hint="out of 100" />
        <MetricTile label="Score 70 or higher" value={<span className="metric">{strong != null ? `${Math.round(strong * 100)}%` : "…"}</span>} hint="of all powders" />
        <MetricTile label="With a shelf price" value={<span className="metric">{stats.data?.powders_with_price ?? "…"}</span>} hint="price coverage is still thin" />
      </div>

      <Card className="span-8" title="Protein per 100 g vs Titan score">
        <Scatter label="Each dot is a powder: protein per 100 grams across, Titan score up. The 25 highest scores are highlighted."
          points={scatter} x={{ label: "Protein per 100 g", format: (v) => `${Math.round(v)} g`, min: 30, max: 100 }} y={{ label: "Titan score", min: 0, max: 100 }}
          highlight="Top 25 by score" height={platform === "mobile" ? 280 : 420} onPick={(id) => navigate(`/proteins/${id}`)} />
        <p className="small muted">Score rises with protein density, which carries the most weight. At the same density, scores still differ by 10–15 points because of protein quality, sugar and testing.</p>
      </Card>

      <Card className="span-4" title="Average score by protein type">
        <BarList label="Average Titan score by protein type" max={100}
          rows={[...types].sort((a, b) => b.avg_titan_score - a.avg_titan_score).map((m) => ({ label: typeLabel(m.protein_type), value: Math.round(m.avg_titan_score), note: `${m.products} products` }))} />
      </Card>

      <Card className="span-6" title="Protein per 100 g, by type">
        <BarList label="Average protein per 100 grams by protein type" unit=" g" max={100}
          rows={[...types].sort((a, b) => b.avg_protein_g_100g - a.avg_protein_g_100g).map((m) => ({ label: typeLabel(m.protein_type), value: Math.round(m.avg_protein_g_100g) }))} />
      </Card>

      <Card className="span-6" title="Amino-spiking flags, by type">
        <BarList label="Share of products with free amino acids listed that can inflate the protein figure, by type" unit="%" color="var(--caution)" max={Math.max(5, ...types.map((m) => m.pct_spiking_flag))}
          rows={[...types].sort((a, b) => b.pct_spiking_flag - a.pct_spiking_flag).map((m) => ({ label: typeLabel(m.protein_type), value: +m.pct_spiking_flag.toFixed(1) }))} />
        <p className="small muted">Free amino acids like glycine or taurine count as protein on a label but don't build muscle the same way.</p>
      </Card>
    </div>
  );
}

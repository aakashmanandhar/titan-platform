import { AlertTriangle, Check, Columns3, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { navigate } from "../app/router";
import { toggleCompare, useCompare } from "../lib/compare";
import { loadPowder, usePowderIndex, useSnapshot, type Certification, type Powder, type ProteinType } from "../lib/data";
import { eur } from "../lib/format";
import { Button, Card, Disclaimer, EmptyState, Ic, ListRow, Skeleton } from "../ui/core";
import { EmptyArt } from "../ui/art";
import { Page } from "../ui/Page";
import { CertBadge, ProductImage, Score, scoreBand, typeLabel } from "../ui/Product";
import { toast } from "../ui/Toast";

export const PARTS = [
  { key: "score_protein_density", label: "Protein density", weight: 0.35, hint: "Protein per 100 g of powder" },
  { key: "score_protein_quality", label: "Protein quality", weight: 0.3, hint: "Amino acid score of the protein type (PDCAAS/DIAAS)" },
  { key: "score_low_sugar", label: "Low sugar", weight: 0.15, hint: "Less sugar per 100 g scores higher" },
  { key: "score_certification", label: "Third-party testing", weight: 0.2, hint: "Verified by a testing programme, or claimed on the label" },
] as const;

export const FLAGS = [
  { key: "flag_amino_spiking", label: "Amino spiking", body: "Free amino acids such as glycine or taurine are listed. They count as protein on the label but do not build muscle the same way." },
  { key: "flag_added_sugar", label: "Added sugar", body: "Sugar or syrup is in the ingredients." },
  { key: "flag_artificial_sweetener", label: "Artificial sweetener", body: "Sucralose, acesulfame K or a similar sweetener is listed. Safe at normal intake; some people prefer to avoid them." },
  { key: "flag_thickeners", label: "Thickeners", body: "Gums or thickeners are listed. Harmless for most people; can upset sensitive stomachs." },
] as const;

export function usePowder(code: string) {
  const [state, setState] = useState<{ p?: Powder; loading: boolean; error?: boolean }>({ loading: true });
  useEffect(() => {
    let alive = true;
    setState({ loading: true });
    loadPowder(code).then((p) => alive && setState({ p, loading: false })).catch(() => alive && setState({ loading: false, error: true }));
    return () => { alive = false; };
  }, [code]);
  return state;
}

export default function ProteinDetail({ params }: { params: Record<string, string> }) {
  const { p, loading, error } = usePowder(params.code);
  const types = useSnapshot<ProteinType[]>("protein_types.json");
  const certs = useSnapshot<Certification[]>("certifications.json");
  const idx = usePowderIndex();
  const compare = useCompare();

  if (loading) return <Page title="Protein" back="/proteins"><div className="grid"><Skeleton h={280} /><Skeleton h={280} /></div></Page>;
  if (error || !p) return (
    <Page title="Not found" back="/proteins">
      <EmptyState art={<EmptyArt kind="search" />} title="This product is not in the rankings" action={<Button to="/proteins">Back to rankings</Button>}>It may have been removed in the latest data refresh.</EmptyState>
    </Page>
  );

  const band = scoreBand(p.titan_score);
  const type = types.data?.find((t) => t.protein_type === p.protein_type);
  const cert = certs.data?.find((c) => c.program_code === p.certification_program);
  const summary = idx.data?.find((r) => r.product_code === p.product_code);
  const flags = FLAGS.filter((f) => p[f.key]);
  const picked = compare.includes(p.product_code);
  const alts = (p.alternatives ?? []).map((a) => ({ ...a, s: idx.data?.find((r) => r.product_code === a.product_code) })).filter((a) => a.s).slice(0, 5);

  return (
    <Page title={p.product_name} subtitle={`${p.brand ?? "Unknown brand"} · ${typeLabel(p.protein_type)}`} back="/proteins"
      actions={<Button icon={picked ? Check : Columns3} onClick={() => { const r = toggleCompare(p.product_code); if (r === "full") toast("You can compare up to 3 products. Remove one first.", "info"); }}>{picked ? "Picked to compare" : "Compare"}</Button>}>
      <div className="grid">
        <Card className="span-4 pd-hero">
          <ProductImage img={summary?.img} name={p.product_name} size={220} eager />
          <div className="pd-score">
            <Score value={p.titan_score} size={84} label={false} />
            <div><div className="tip-title">{band.label}</div><div className="small muted">Titan score out of 100</div></div>
          </div>
          <div className="row wrap"><CertBadge status={p.certification_status} />{p.is_vegan && <span className="badge badge-good">Vegan</span>}</div>
        </Card>

        <Card className="span-8" title="How the score is made">
          <ul className="parts">
            {PARTS.map((x) => {
              const v = p[x.key];
              return (
                <li key={x.key}>
                  <div className="row-between"><span className="strong">{x.label}</span><span className="num small"><span className="strong">{Math.round(v * 100)}</span> / 100 · weight {Math.round(x.weight * 100)}%</span></div>
                  <div className="bar" role="meter" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={x.label}><span style={{ transform: `scaleX(${v})` }} /></div>
                  <span className="small muted">{x.hint}</span>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="span-6" title="Nutrition and price" pad={false}>
          <table className="kv-table">
            <tbody>
              <tr><th scope="row">Protein</th><td className="num">{p.protein_g_100g.toFixed(1)} g per 100 g{p.protein_g_per_serving ? ` · ${p.protein_g_per_serving.toFixed(1)} g per ${p.serving_g} g serving` : ""}</td></tr>
              <tr><th scope="row">Energy</th><td className="num">{p.energy_kcal_100g != null ? `${Math.round(p.energy_kcal_100g)} kcal per 100 g` : "Not listed"}{p.kcal_per_25g_protein ? ` · ${Math.round(p.kcal_per_25g_protein)} kcal per 25 g protein` : ""}</td></tr>
              <tr><th scope="row">Carbs · sugar</th><td className="num">{p.carbs_g_100g ?? "n/a"} g · {p.sugars_g_100g ?? "n/a"} g per 100 g</td></tr>
              <tr><th scope="row">Fat</th><td className="num">{p.fat_g_100g ?? "n/a"} g per 100 g</td></tr>
              <tr><th scope="row">Price</th><td className="num">{p.price_eur != null ? `€${p.price_eur.toFixed(2)}${p.package_g ? ` for ${p.package_g} g` : ""} · ${eur(p.cost_per_25g_protein_eur)} per 25 g protein` : "No recorded shelf price"}</td></tr>
              <tr><th scope="row">Protein type</th><td>{type ? `${type.display_name}${type.pdcaas != null ? ` · PDCAAS ${type.pdcaas}` : ""}${type.diaas != null ? ` · DIAAS ${type.diaas}` : ""}` : typeLabel(p.protein_type)}{p.protein_type_source === "product_name" ? " (from the product name)" : ""}</td></tr>
              <tr><th scope="row">Barcode</th><td className="num">{p.product_code}</td></tr>
            </tbody>
          </table>
        </Card>

        <div className="span-6 stack">
          <Card title="Ingredient notes">
            {flags.length ? (
              <ul className="flag-list">
                {flags.map((f) => <li key={f.key}><Ic icon={AlertTriangle} size={18} className={f.key === "flag_amino_spiking" ? "t-risk" : "t-caution"} /><div><div className="strong">{f.label}</div><p className="small muted">{f.body}</p></div></li>)}
              </ul>
            ) : <p className="row small"><Ic icon={Check} size={18} className="t-good" /> Nothing notable in the listed ingredients.</p>}
          </Card>
          <Card title="Third-party testing">
            {cert ? (
              <div className="stack" style={{ "--gap": "var(--s-2)" } as React.CSSProperties}>
                <p><span className="strong">{cert.program_name}</span> <span className="muted small">by {cert.operator}</span></p>
                <p className="small muted">{cert.scope}</p>
                {cert.lot_lookup_url && <a className="link row small" href={cert.lot_lookup_url} target="_blank" rel="noreferrer">Check your batch on the programme's site <Ic icon={ExternalLink} size={14} /></a>}
              </div>
            ) : <p className="small muted">{p.certification_status === "label_claimed" ? "The label mentions testing, but no programme listing was found." : "No third-party testing found for this product."}</p>}
          </Card>
        </div>

        {alts.length > 0 && (
          <Card className="span-12" title="Similar powders to consider" pad={false}>
            <div className="alt-grid">
              {alts.map((a) => (
                <ListRow key={a.product_code} leading={<ProductImage img={a.s!.img} name={a.s!.product_name} size={40} />} title={a.s!.product_name}
                  subtitle={`${a.s!.brand ?? "Unknown brand"} · ${eur(a.cost_per_25g_protein_eur)} per 25 g`} trailing={<Score value={a.titan_score} size={34} label={false} />}
                  onClick={() => navigate(`/proteins/${a.product_code}`)} />
              ))}
            </div>
          </Card>
        )}
        <div className="span-12"><Disclaimer>Based on the label as recorded in Open Food Facts (ODbL). Labels can change; check the pack you buy.</Disclaimer></div>
      </div>
    </Page>
  );
}

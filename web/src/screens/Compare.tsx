import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { navigate, useQuery } from "../app/router";
import { usePlatform } from "../app/platform";
import { toggleCompare } from "../lib/compare";
import { loadPowder, usePowderIndex, type Powder } from "../lib/data";
import { eur } from "../lib/format";
import { Button, Card, Disclaimer, EmptyState, Ic, Skeleton } from "../ui/core";
import { EmptyArt } from "../ui/art";
import { Page } from "../ui/Page";
import { CertBadge, ProductImage, Score, typeLabel } from "../ui/Product";
import { FLAGS, PARTS } from "./ProteinDetail";

type Row = { label: string; get: (p: Powder) => number | null; fmt: (v: number | null) => string; better: "high" | "low" };
const ROWS: Row[] = [
  { label: "Titan score", get: (p) => p.titan_score, fmt: (v) => String(v ?? "n/a"), better: "high" },
  { label: "€ per 25 g protein", get: (p) => p.cost_per_25g_protein_eur, fmt: eur, better: "low" },
  { label: "Protein per 100 g", get: (p) => p.protein_g_100g, fmt: (v) => (v == null ? "n/a" : `${v.toFixed(1)} g`), better: "high" },
  { label: "kcal per 25 g protein", get: (p) => p.kcal_per_25g_protein, fmt: (v) => (v == null ? "n/a" : `${Math.round(v)}`), better: "low" },
  { label: "Sugar per 100 g", get: (p) => p.sugars_g_100g, fmt: (v) => (v == null ? "n/a" : `${v} g`), better: "low" },
  ...PARTS.map((x): Row => ({ label: x.label, get: (p) => Math.round(p[x.key] * 100), fmt: (v) => (v == null ? "n/a" : `${v} / 100`), better: "high" })),
];

export default function Compare() {
  const q = useQuery();
  const codes = (q.get("codes") ?? "").split(",").filter(Boolean).slice(0, 3);
  const key = codes.join(",");
  const platform = usePlatform();
  const idx = usePowderIndex();
  const [items, setItems] = useState<Powder[] | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all(key.split(",").filter(Boolean).map(loadPowder)).then((ps) => alive && setItems(ps.filter((p): p is Powder => !!p)));
    return () => { alive = false; };
  }, [key]);

  if (codes.length < 2) return (
    <Page title="Compare" back="/proteins">
      <EmptyState art={<EmptyArt kind="search" />} title="Pick two or three powders" action={<Button variant="primary" to="/proteins">Go to rankings</Button>}>Use Compare on a product to add it here.</EmptyState>
    </Page>
  );
  if (!items) return <Page title="Compare" back="/proteins"><Skeleton h={420} /></Page>;

  const best = (r: Row) => {
    const vals = items.map(r.get).filter((v): v is number => v != null);
    if (vals.length < 2) return null;
    return r.better === "high" ? Math.max(...vals) : Math.min(...vals);
  };
  const remove = (code: string) => {
    toggleCompare(code);
    const rest = codes.filter((c) => c !== code);
    navigate(rest.length ? `/proteins/compare?codes=${rest.join(",")}` : "/proteins", { replace: true });
  };
  const img = (code: string) => idx.data?.find((r) => r.product_code === code)?.img;

  const head = (p: Powder) => (
    <div className="cmp-head">
      <button type="button" className="m-icon-btn cmp-x" onClick={() => remove(p.product_code)} aria-label={`Remove ${p.product_name}`}><Ic icon={X} size={18} /></button>
      <ProductImage img={img(p.product_code)} name={p.product_name} size={platform === "mobile" ? 120 : 96} eager />
      <a className="strong two-line" href={`${import.meta.env.BASE_URL}proteins/${p.product_code}`} onClick={(e) => { e.preventDefault(); navigate(`/proteins/${p.product_code}`); }}>{p.product_name}</a>
      <span className="small muted">{p.brand ?? "Unknown brand"} · {typeLabel(p.protein_type)}</span>
      <Score value={p.titan_score} size={52} />
      <CertBadge status={p.certification_status} />
    </div>
  );
  const flagText = (p: Powder) => FLAGS.filter((f) => p[f.key]).map((f) => f.label).join(", ") || "None";

  if (platform === "mobile") {
    return (
      <Page title="Compare" subtitle="Swipe between products. The best value in each row is marked." back="/proteins">
        <div className="cmp-carousel" role="list">
          {items.map((p) => (
            <Card key={p.product_code} as="div" className="cmp-card" role="listitem">
              {head(p)}
              <dl className="cmp-dl">
                {ROWS.map((r) => {
                  const v = r.get(p);
                  const win = v != null && v === best(r);
                  return <div key={r.label} className={win ? "is-best" : ""}><dt>{r.label}</dt><dd className="num">{r.fmt(v)}{win && <span className="best-tag">Best</span>}</dd></div>;
                })}
                <div><dt>Ingredient notes</dt><dd>{flagText(p)}</dd></div>
              </dl>
            </Card>
          ))}
        </div>
        <Disclaimer>Label data from Open Food Facts. Check the pack you buy.</Disclaimer>
      </Page>
    );
  }

  return (
    <Page title="Compare" subtitle="The best value in each row is marked." back="/proteins">
      <Card pad={false} className="cmp-table-card">
        <table className="cmp-table">
          <caption className="sr-only">Side-by-side comparison of {items.length} protein powders</caption>
          <thead><tr><td />{items.map((p) => <th key={p.product_code} scope="col">{head(p)}</th>)}</tr></thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                {items.map((p) => {
                  const v = r.get(p);
                  const win = v != null && v === best(r);
                  return <td key={p.product_code} className={`num${win ? " is-best" : ""}`}>{r.fmt(v)}{win && <span className="best-tag">Best</span>}</td>;
                })}
              </tr>
            ))}
            <tr><th scope="row">Ingredient notes</th>{items.map((p) => <td key={p.product_code} className="small">{flagText(p)}</td>)}</tr>
          </tbody>
        </table>
      </Card>
      <div style={{ marginTop: "var(--s-5)" }}><Disclaimer>Label data from Open Food Facts. Check the pack you buy.</Disclaimer></div>
    </Page>
  );
}

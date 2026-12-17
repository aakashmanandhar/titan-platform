import { ArrowDown, ArrowUp, Check, ChevronRight, Columns3, SlidersHorizontal, Search, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { navigate, setQuery, useQuery } from "../app/router";
import { usePlatform } from "../app/platform";
import { clearCompare, COMPARE_MAX, toggleCompare, useCompare } from "../lib/compare";
import { usePowderIndex, type PowderSummary } from "../lib/data";
import { eur } from "../lib/format";
import { Button, Chip, Disclaimer, EmptyState, Ic, Skeleton, Switch, Tabs, TextInput } from "../ui/core";
import { ProteinMarket } from "./ProteinMarket";
import { EmptyArt } from "../ui/art";
import { Page } from "../ui/Page";
import { CertBadge, ProductImage, Score, typeLabel } from "../ui/Product";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/Toast";

type SortKey = "titan_score" | "cost_per_25g_protein_eur" | "protein_g_100g" | "product_name";
const SORTS: { by: SortKey; label: string; dir: "asc" | "desc" }[] = [
  { by: "titan_score", label: "Titan score", dir: "desc" },
  { by: "cost_per_25g_protein_eur", label: "Price per 25 g protein", dir: "asc" },
  { by: "protein_g_100g", label: "Protein per 100 g", dir: "desc" },
  { by: "product_name", label: "Name", dir: "asc" },
];
const PAGE = 60;

interface Filters { q: string; types: string[]; cert: string; vegan: boolean; priced: boolean; noSpiking: boolean; sort: SortKey; dir: "asc" | "desc" }

function useFilters(): [Filters, (p: Partial<Filters>) => void] {
  const q = useQuery();
  const f: Filters = {
    q: q.get("q") ?? "",
    types: (q.get("type") ?? "").split(",").filter(Boolean),
    cert: q.get("cert") ?? "",
    vegan: q.get("vegan") === "1",
    priced: q.get("priced") === "1",
    noSpiking: q.get("clean") === "1",
    sort: (q.get("sort") as SortKey) ?? "titan_score",
    dir: (q.get("dir") as "asc" | "desc") ?? (SORTS.find((s) => s.by === (q.get("sort") ?? "titan_score"))?.dir ?? "desc"),
  };
  const set = (p: Partial<Filters>) => {
    const n = { ...f, ...p };
    setQuery({
      q: n.q || null, type: n.types.join(",") || null, cert: n.cert || null, vegan: n.vegan ? "1" : null, priced: n.priced ? "1" : null,
      clean: n.noSpiking ? "1" : null, sort: n.sort === "titan_score" ? null : n.sort, dir: n.dir === SORTS.find((s) => s.by === n.sort)?.dir ? null : n.dir,
    });
  };
  return [f, set];
}

function apply(rows: PowderSummary[], f: Filters, needle: string) {
  const out = rows.filter((r) =>
    (!needle || r.product_name.toLowerCase().includes(needle) || (r.brand ?? "").toLowerCase().includes(needle))
    && (!f.types.length || f.types.includes(r.protein_type))
    && (!f.cert || (f.cert === "any" ? r.certification_status !== "none" : r.certification_status === f.cert))
    && (!f.vegan || r.is_vegan === true)
    && (!f.priced || r.cost_per_25g_protein_eur != null)
    && (!f.noSpiking || !r.flag_amino_spiking));
  const k = f.sort;
  const s = f.dir === "asc" ? 1 : -1;
  return out.sort((a, b) => {
    const va = a[k], vb = b[k];
    if (va == null && vb == null) return b.titan_score - a.titan_score;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === "string") return s * va.localeCompare(vb as string);
    return s * ((va as number) - (vb as number)) || b.titan_score - a.titan_score;
  });
}

export default function Proteins() {
  const idx = usePowderIndex();
  const platform = usePlatform();
  const [f, setF] = useFilters();
  const view = useQuery().get("view") === "market" ? "market" : "list";
  const [shown, setShown] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  const compare = useCompare();
  const needle = useDeferredValue(f.q).trim().toLowerCase();
  const fKey = JSON.stringify({ ...f, q: "" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (idx.data ? apply(idx.data, f, needle) : []), [idx.data, fKey, needle]);
  const typeCounts = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of idx.data ?? []) c.set(r.protein_type, (c.get(r.protein_type) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [idx.data]);
  const activeCount = f.types.length + (f.cert ? 1 : 0) + Number(f.vegan) + Number(f.priced) + Number(f.noSpiking);

  const pick = (code: string) => {
    const r = toggleCompare(code);
    if (r === "full") toast(`You can compare up to ${COMPARE_MAX} products. Remove one first.`, "info");
  };

  const filters = <FilterPanel f={f} setF={(p) => { setF(p); setShown(PAGE); }} typeCounts={typeCounts} />;
  const total = idx.data?.length ?? 0;

  return (
    <Page title="Protein rankings" subtitle={idx.data ? `${rows.length.toLocaleString()} of ${total.toLocaleString()} powders, scored on protein density, protein quality, sugar and third-party testing.` : "Powders scored on protein density, quality, sugar and third-party testing."} wide>
      <div className="stack" style={{ "--gap": "var(--s-5)" } as React.CSSProperties}>
      <Tabs<"list" | "market"> label="Protein views" value={view} onChange={(v) => setQuery({ view: v === "list" ? null : v })}
        options={[{ value: "list", label: "Rankings" }, { value: "market", label: "Market insights" }]} />
      {view === "market" ? <ProteinMarket /> : (
      <div className={platform === "mobile" ? "stack" : "proteins"}>
        {platform !== "mobile" && <aside className="filter-side" aria-label="Filters">{filters}</aside>}
        <div className="stack" style={{ minWidth: 0 }}>
          <div className="toolbar">
            <div className="search-field grow"><Ic icon={Search} size={18} /><TextInput type="search" placeholder="Search name or brand" value={f.q} onChange={(e) => setF({ q: e.target.value })} aria-label="Search powders" /></div>
            {platform === "mobile" && (
              <Button icon={SlidersHorizontal} onClick={() => setSheet(true)}>{activeCount ? `Filters · ${activeCount}` : "Filters"}</Button>
            )}
            {platform !== "mobile" && (
              <label className="sort-select">
                <span className="sr-only">Sort by</span>
                <select value={f.sort} onChange={(e) => setF({ sort: e.target.value as SortKey, dir: SORTS.find((s) => s.by === e.target.value)!.dir })}>
                  {SORTS.map((s) => <option key={s.by} value={s.by}>{s.label}</option>)}
                </select>
              </label>
            )}
          </div>
          {platform === "mobile" && (
            <div className="chips" role="group" aria-label="Sort by">
              {SORTS.slice(0, 3).map((s) => <Chip key={s.by} active={f.sort === s.by} onClick={() => setF({ sort: s.by, dir: s.dir })}>{s.label}</Chip>)}
            </div>
          )}

          {idx.loading ? <div className="stack">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} h={64} />)}</div>
            : idx.error ? <EmptyState art={<EmptyArt kind="offline" />} title="Rankings are unavailable">The product list could not be loaded. Check your connection and reload.</EmptyState>
              : rows.length === 0 ? <EmptyState art={<EmptyArt kind="search" />} title="No powders match" action={<Button onClick={() => setF({ q: "", types: [], cert: "", vegan: false, priced: false, noSpiking: false })}>Clear filters</Button>}>Try fewer filters or a shorter search.</EmptyState>
                : platform === "mobile" ? (
                  <ul className="pcards">
                    {rows.slice(0, shown).map((r) => <ProductCard key={r.product_code} r={r} picked={compare.includes(r.product_code)} onPick={() => pick(r.product_code)} />)}
                  </ul>
                ) : (
                  <ProductTable rows={rows.slice(0, shown)} f={f} setF={setF} compare={compare} onPick={pick} />
                )}
          {rows.length > shown && <Button block onClick={() => setShown(shown + PAGE * 2)}>Show more ({(rows.length - shown).toLocaleString()} left)</Button>}
          <Disclaimer>Scores use label data from Open Food Facts and are not lab tests. Third-party certification means a programme lists the product; check the batch on the programme's site.</Disclaimer>
        </div>
      </div>

      )}
      </div>

      {compare.length > 0 && (
        <div className="compare-tray chrome" role="region" aria-label="Compare">
          <span className="small"><span className="num strong">{compare.length}</span> of {COMPARE_MAX} picked</span>
          <Button size="sm" variant="ghost" icon={X} onClick={clearCompare}>Clear</Button>
          <Button size="sm" variant="primary" icon={Columns3} disabled={compare.length < 2} onClick={() => navigate(`/proteins/compare?codes=${compare.join(",")}`)}>Compare</Button>
        </div>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters" snaps={[0.7, 0.94]}
        footer={<Button variant="primary" block onClick={() => setSheet(false)}>Show {rows.length.toLocaleString()} powders</Button>}>
        {filters}
      </Sheet>
    </Page>
  );
}

function FilterPanel({ f, setF, typeCounts }: { f: Filters; setF: (p: Partial<Filters>) => void; typeCounts: [string, number][] }) {
  const toggleType = (t: string) => setF({ types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] });
  return (
    <div className="stack filter-panel">
      <fieldset className="stack" style={{ "--gap": "var(--s-2)" } as React.CSSProperties}>
        <legend className="label">Protein type</legend>
        {typeCounts.map(([t, n]) => (
          <label key={t} className="checkrow">
            <input type="checkbox" checked={f.types.includes(t)} onChange={() => toggleType(t)} />
            <span className="checkbox" aria-hidden="true"><Check size={14} strokeWidth={2.5} /></span>
            <span className="grow">{typeLabel(t)}</span><span className="small muted num">{n.toLocaleString()}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="stack" style={{ "--gap": "var(--s-2)" } as React.CSSProperties}>
        <legend className="label">Third-party testing</legend>
        {[["", "Any"], ["verified", "Verified by a programme"], ["any", "Verified or claimed on label"]].map(([v, l]) => (
          <label key={v} className="checkrow">
            <input type="radio" name="cert" checked={f.cert === v} onChange={() => setF({ cert: v })} />
            <span className="radio" aria-hidden="true" /><span className="grow">{l}</span>
          </label>
        ))}
      </fieldset>
      <Switch label="Vegan only" checked={f.vegan} onChange={(vegan) => setF({ vegan })} />
      <Switch label="Has a price" hint="Shows products with a recorded shelf price" checked={f.priced} onChange={(priced) => setF({ priced })} />
      <Switch label="No amino spiking" hint="Hides products with free amino acids that can inflate the protein figure" checked={f.noSpiking} onChange={(noSpiking) => setF({ noSpiking })} />
    </div>
  );
}

function ProductTable({ rows, f, setF, compare, onPick }: { rows: PowderSummary[]; f: Filters; setF: (p: Partial<Filters>) => void; compare: string[]; onPick: (c: string) => void }) {
  const head = (key: SortKey, label: string, cls = "") => {
    const on = f.sort === key;
    const def = SORTS.find((s) => s.by === key)!.dir;
    return (
      <th scope="col" className={cls} aria-sort={on ? (f.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" className={`th-sort${on ? " is-on" : ""}`} onClick={() => setF({ sort: key, dir: on ? (f.dir === "asc" ? "desc" : "asc") : def })}>
          {label}{on && <Ic icon={f.dir === "asc" ? ArrowUp : ArrowDown} size={14} />}
        </button>
      </th>
    );
  };
  return (
    <div className="table-wrap">
      <table className="ptable">
        <caption className="sr-only">Protein powders ranked by Titan score</caption>
        <thead>
          <tr>
            <th scope="col" className="col-pick"><span className="sr-only">Compare</span></th>
            {head("product_name", "Product")}
            <th scope="col" className="col-type">Type</th>
            {head("titan_score", "Score", "num col-score")}
            {head("cost_per_25g_protein_eur", "€ / 25 g protein", "num col-price")}
            {head("protein_g_100g", "Protein / 100 g", "num col-prot")}
            <th scope="col" className="col-cert">Testing</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const picked = compare.includes(r.product_code);
            return (
              <tr key={r.product_code} className={picked ? "is-picked" : ""} onClick={(e) => { if (!(e.target as HTMLElement).closest("input,button,a")) navigate(`/proteins/${r.product_code}`); }}>
                <td className="col-pick">
                  <label className="checkrow only"><input type="checkbox" checked={picked} onChange={() => onPick(r.product_code)} aria-label={`Compare ${r.product_name}`} /><span className="checkbox" aria-hidden="true"><Check size={14} strokeWidth={2.5} /></span></label>
                </td>
                <td>
                  <a className="pcell" href={`${import.meta.env.BASE_URL}proteins/${r.product_code}`} onClick={(e) => { e.preventDefault(); navigate(`/proteins/${r.product_code}`); }}>
                    <ProductImage img={r.img} name={r.product_name} size={40} />
                    <span className="row-main"><span className="row-title">{r.product_name}</span><span className="row-sub">{r.brand ?? "Unknown brand"}{r.flag_amino_spiking ? " · amino spiking" : ""}</span></span>
                  </a>
                </td>
                <td className="col-type small">{typeLabel(r.protein_type)}</td>
                <td className="num"><Score value={r.titan_score} size={34} label={false} /></td>
                <td className="num">{eur(r.cost_per_25g_protein_eur)}</td>
                <td className="num col-prot">{r.protein_g_100g.toFixed(0)} g</td>
                <td className="col-cert"><CertBadge status={r.certification_status} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ProductCard({ r, picked, onPick }: { r: PowderSummary; picked: boolean; onPick: () => void }) {
  return (
    <li className={`pcard${picked ? " is-picked" : ""}`}>
      <a className="pcard-main" href={`${import.meta.env.BASE_URL}proteins/${r.product_code}`} onClick={(e) => { e.preventDefault(); navigate(`/proteins/${r.product_code}`); }}>
        <ProductImage img={r.img} name={r.product_name} size={64} />
        <span className="row-main">
          <span className="row-title two-line">{r.product_name}</span>
          <span className="row-sub">{r.brand ?? "Unknown brand"} · {typeLabel(r.protein_type)}</span>
          <span className="pcard-meta"><span className="num strong">{eur(r.cost_per_25g_protein_eur)}</span><span className="small muted"> per 25 g protein</span></span>
        </span>
        <Score value={r.titan_score} size={46} label={false} />
        <Ic icon={ChevronRight} size={18} className="muted" />
      </a>
      <div className="pcard-foot">
        <CertBadge status={r.certification_status} />
        <button type="button" className={`pick-btn${picked ? " is-on" : ""}`} aria-pressed={picked} onClick={onPick}>
          <Ic icon={picked ? Check : Columns3} size={16} />{picked ? "Picked" : "Compare"}
        </button>
      </div>
    </li>
  );
}

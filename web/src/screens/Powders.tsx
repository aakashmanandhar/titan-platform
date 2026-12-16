import { ExternalLink, Search, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import ScoreBar, { COMPONENTS, scoreTone } from "../components/ScoreBar";
import Sheet from "../components/Sheet";
import TopBar, { type ScreenProps } from "../components/TopBar";
import { useSnapshot, type Certification, type Flag, type Powder } from "../lib/data";
import { CERT_LABEL, eur, num, PROTEIN_LABEL } from "../lib/format";

type Sort = "score" | "price" | "protein";
const PAGE = 40;

export default function Powders({ go }: ScreenProps) {
  const powders = useSnapshot<Powder[]>("powders.json");
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const [vegan, setVegan] = useState(false);
  const [certified, setCertified] = useState(false);
  const [budget, setBudget] = useState(false);
  const [sort, setSort] = useState<Sort>("score");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<Powder | null>(null);

  const list = useMemo(() => {
    const toks = query.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = (powders.data ?? []).filter((p) => {
      const text = `${p.product_name} ${p.brand ?? ""} ${PROTEIN_LABEL[p.protein_type] ?? ""}`.toLowerCase();
      return toks.every((t) => text.includes(t)) && (!vegan || p.is_vegan) && (!certified || p.certification_status !== "none")
        && (!budget || (p.cost_per_25g_protein_eur ?? 99) <= 1);
    });
    const key: Record<Sort, (p: Powder) => number> = {
      score: (p) => -p.titan_score,
      price: (p) => p.cost_per_25g_protein_eur ?? 999,
      protein: (p) => -p.protein_g_100g,
    };
    return rows.sort((a, b) => key[sort](a) - key[sort](b));
  }, [powders.data, query, vegan, certified, budget, sort]);

  const byCode = useMemo(() => new Map((powders.data ?? []).map((p) => [p.product_code, p])), [powders.data]);

  return (
    <div className="screen">
      <TopBar title="Powders" go={go} />
      <div style={{ display: "grid", gap: 12 }}>
        <label className="search">
          <Search size={18} className="muted" aria-hidden="true" />
          <span className="visually-hidden">Search powders</span>
          <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Search by name, brand or protein" enterKeyHint="search" />
        </label>
        <div className="chips" role="group" aria-label="Filters and sorting">
          <button className="chip" aria-pressed={vegan} onClick={() => setVegan((v) => !v)}>Vegan</button>
          <button className="chip" aria-pressed={certified} onClick={() => setCertified((v) => !v)}>Certified</button>
          <button className="chip" aria-pressed={budget} onClick={() => setBudget((v) => !v)}>Under €1 per 25 g</button>
          <span aria-hidden="true" style={{ width: 1, background: "var(--line)", flex: "none" }} />
          {(["score", "price", "protein"] as const).map((s) => (
            <button key={s} className="chip" aria-pressed={sort === s} onClick={() => setSort(s)}>
              {s === "score" ? "Best score" : s === "price" ? "Lowest cost" : "Most protein"}
            </button>
          ))}
        </div>
      </div>

      {powders.loading && <div className="skeleton" style={{ height: 360 }} />}
      {powders.error && (
        <div className="empty panel"><h2>Product data is refreshing</h2><p>The scorecard updates weekly from Open Food Facts. Check back in a few minutes.</p></div>
      )}
      {powders.data && (
        <>
          <p className="small muted" aria-live="polite">{list.length.toLocaleString()} powders</p>
          {list.length === 0 ? (
            <div className="empty panel"><h2>No powders match</h2><p>Remove a filter or search for a protein type such as "whey" or "pea".</p>
              <button className="btn btn-ghost" onClick={() => { setQ(""); setVegan(false); setCertified(false); setBudget(false); }}>Clear filters</button></div>
          ) : (
            <div className="rows">
              {list.slice(0, limit).map((p) => (
                <button key={p.product_code} className="row" onClick={() => setOpen(p)}>
                  <span className="score num" style={{ color: scoreTone(p.titan_score) }}>{p.titan_score}</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="title">{p.product_name}</span>
                    <span className="sub">
                      <span>{p.brand ?? "Unknown brand"}</span>
                      <span>{PROTEIN_LABEL[p.protein_type]}</span>
                      {p.certification_status !== "none" && <span className="tone-ok">{CERT_LABEL[p.certification_status]}</span>}
                      {p.flag_amino_spiking && <span className="tone-alert">Spiking flag</span>}
                    </span>
                  </span>
                  <span className="right num">{eur(p.cost_per_25g_protein_eur)}<br /><span className="small muted">{num(p.protein_g_100g)} g/100 g</span></span>
                </button>
              ))}
            </div>
          )}
          {limit < list.length && <button className="btn btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>Show more</button>}
          <p className="small muted">Product data: Open Food Facts (ODbL). Prices: Open Prices. Score methodology under How it works.</p>
        </>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.product_name ?? ""}>
        {open && <PowderDetail p={open} byCode={byCode} onPick={setOpen} />}
      </Sheet>
    </div>
  );
}

function PowderDetail({ p, byCode, onPick }: { p: Powder; byCode: Map<string, Powder>; onPick: (p: Powder) => void }) {
  const flags = useSnapshot<Flag[]>("ingredient_flags.json");
  const certs = useSnapshot<Certification[]>("certifications.json");
  const prog = certs.data?.find((c) => c.program_code === p.certification_program);
  const active = [
    p.flag_amino_spiking && "amino_spiking", p.flag_added_sugar && "added_sugar",
    p.flag_artificial_sweetener && "artificial_sweetener", p.flag_thickeners && "thickeners",
  ].filter(Boolean) as string[];
  const CertIcon = p.certification_status === "verified" ? ShieldCheck : p.certification_status === "label_claimed" ? ShieldQuestion : ShieldAlert;
  const alts = p.alternatives.map((a) => byCode.get(a.product_code)).filter((x): x is Powder => !!x && x.titan_score > p.titan_score).slice(0, 3);

  return (
    <div style={{ display: "grid", gap: 22 }}>
      <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        {p.image_front_url && <img src={p.image_front_url} alt="" loading="lazy" style={{ width: 72, height: 72, objectFit: "contain", borderRadius: 12, background: "#fff", flex: "none" }} />}
        <div style={{ display: "grid", gap: 4 }}>
          <span className="muted small">{p.brand ?? "Unknown brand"} · {PROTEIN_LABEL[p.protein_type]}</span>
          <span style={{ fontFamily: "var(--font-display)", fontSize: "var(--t-3xl)", fontWeight: 700, lineHeight: 1, color: scoreTone(p.titan_score), fontVariationSettings: '"wdth" 80' }} className="num">
            {p.titan_score}<span className="small muted" style={{ fontFamily: "var(--font-body)", fontWeight: 500 }}> / 100 Titan Score</span>
          </span>
        </div>
      </div>

      <div className="breakdown">
        <ScoreBar p={p} height={10} />
        {COMPONENTS.map((c) => (
          <div className="item" key={c.key}>
            <span>{c.label} <span className="muted">({c.weight}%)</span></span>
            <span className="num">{Math.round((p[c.key] as number) * c.weight)} pts</span>
          </div>
        ))}
        {p.flag_amino_spiking && (p.quality_index ?? 0.6) < 0.9 && <div className="item"><span className="tone-alert">Amino-spiking penalty</span><span className="num tone-alert">−15 pts</span></div>}
      </div>

      <section style={{ display: "grid", gap: 10 }}>
        <h3 style={{ display: "flex", gap: 8, alignItems: "center" }}><CertIcon size={20} className={p.certification_status === "none" ? "tone-warn" : "tone-ok"} />{CERT_LABEL[p.certification_status]}</h3>
        <p className="small muted">
          {p.certification_status === "verified" && `Listed in the ${prog?.program_name ?? "programme"} public directory.`}
          {p.certification_status === "label_claimed" && `The label mentions ${prog?.program_name ?? "a sport certification"}. Titan has not checked it against the programme's directory yet.`}
          {p.certification_status === "none" && "No third-party sport certification found. Athletes in tested sports should choose a certified product."}
        </p>
        {prog && <a href={prog.lot_lookup_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">Check the lot on {prog.program_name} <ExternalLink size={16} /></a>}
      </section>

      <div className="facts" aria-label="Nutrition per 100 g">
        <h3>Per 100 g</h3>
        <div className="line"><b>Protein</b><span className="num">{num(p.protein_g_100g, 1)} g</span></div>
        <div className="line"><span>Energy</span><span className="num">{num(p.energy_kcal_100g)} kcal</span></div>
        <div className="line"><span>Carbohydrate</span><span className="num">{num(p.carbs_g_100g, 1)} g</span></div>
        <div className="line"><span>of which sugars</span><span className="num">{num(p.sugars_g_100g, 1)} g</span></div>
        <div className="line"><span>Fat</span><span className="num">{num(p.fat_g_100g, 1)} g</span></div>
        <div className="line"><b>Per serving{p.serving_g ? ` (${p.serving_g} g)` : ""}</b><span className="num">{num(p.protein_g_per_serving, 1)} g protein</span></div>
        <div className="line"><b>Cost per 25 g protein</b><span className="num">{eur(p.cost_per_25g_protein_eur)}</span></div>
      </div>

      {active.length > 0 && (
        <section style={{ display: "grid", gap: 10 }}>
          <h3>From the ingredient list</h3>
          {active.map((code) => (
            <div key={code} style={{ display: "grid", gap: 2 }}>
              <span className={`pill ${code === "amino_spiking" ? "pill-alert" : "pill-plain"}`} style={{ justifySelf: "start" }}>{code.replace(/_/g, " ")}</span>
              <span className="small muted">{flags.data?.find((f) => f.flag_code === code)?.explanation}</span>
            </div>
          ))}
        </section>
      )}

      {alts.length > 0 && (
        <section style={{ display: "grid", gap: 10 }}>
          <h3>Similar, higher scoring</h3>
          <div className="rows">
            {alts.map((a) => (
              <button key={a.product_code} className="row" onClick={() => onPick(a)}>
                <span className="score num" style={{ color: scoreTone(a.titan_score) }}>{a.titan_score}</span>
                <span className="title">{a.product_name}</span>
                <span className="right num">{eur(a.cost_per_25g_protein_eur)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

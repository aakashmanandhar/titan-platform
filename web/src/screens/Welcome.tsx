import { ArrowRight, ChartSpline, FlaskConical, Bot, Check, ChevronRight, Cpu, Database, Download, Dumbbell, HardDrive, Menu, Moon, ScanLine, ShieldCheck, Sun, Target, Trash2, UserX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, navigate } from "../app/router";
import { ROUTES } from "../app/routes";
import { usePlatform } from "../app/platform";
import { useTheme, toggleTheme } from "../app/theme";
import { usePowderIndex, useSnapshot, type Meta, type Stats } from "../lib/data";
import { TitanMark } from "../ui/art";
import { BodyFigure } from "../ui/BodyFigure";
import { MacroBar } from "../ui/Chart";
import { Button, Ic } from "../ui/core";
import { ProductImage, Score, typeLabel } from "../ui/Product";
import { startSample } from "../domain/sample";
import { Sheet } from "../ui/Sheet";

// The home page: what Titan is, what it does with which data, and how it is built. It is the first thing a new
// visitor sees; everything on it is either real data from the snapshots or a clearly labelled example.

interface ModelCard { metrics: { mae: number; baseline_mae: number; r2: number } }

// Example numbers for the hero preview; the card is labelled "Example" so it is never mistaken for real data
const PREVIEW = {
  left: 660,
  meters: [
    { label: "Calories", value: 1640, max: 2300, unit: "kcal" },
    { label: "Protein", value: 128, max: 162, unit: "g" },
    { label: "Steps", value: 7400, max: 9000, unit: "" },
  ],
  // 8 weeks of trend weight, kg
  trend: [84.4, 84.0, 83.5, 83.1, 82.6, 82.2, 81.7, 81.3, 80.8],
};

/** Compact, flat "Today" summary for the hero: one headline number, three meters, a trend line, two chips. */
function HeroPreview() {
  const t = PREVIEW.trend;
  const [w, h, pad] = [240, 64, 6];
  const min = Math.min(...t), max = Math.max(...t);
  const pts = t.map((v, i) => [pad + (i / (t.length - 1)) * (w - pad * 2), pad + ((max - v) / (max - min)) * (h - pad * 2)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const area = `${line}L${pts[pts.length - 1][0]},${h}L${pts[0][0]},${h}Z`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <figure className="preview" aria-label="Example of the Today screen: 660 kcal left, calories 1,640 of 2,300, protein 128 of 162 grams, weight down 3.6 kilograms in 8 weeks">
      <div className="preview-head">
        <span className="strong">Today</span>
        <span className="preview-tag">Example</span>
      </div>
      <div className="preview-hero">
        <span className="metric preview-num">{PREVIEW.left}</span>
        <span className="muted">kcal left today</span>
      </div>
      <ul className="preview-meters" aria-hidden="true">
        {PREVIEW.meters.map((m) => (
          <li key={m.label}>
            <div className="preview-meter-top"><span>{m.label}</span><span className="num">{m.value.toLocaleString()}<span className="muted"> / {m.max.toLocaleString()}{m.unit && ` ${m.unit}`}</span></span></div>
            <div className="preview-bar"><span style={{ transform: `scaleX(${m.value / m.max})` }} /></div>
          </li>
        ))}
      </ul>
      <div className="preview-trend" aria-hidden="true">
        <div className="preview-meter-top"><span>Weight trend</span><span className="num strong">−3.6 kg <span className="muted">· 8 wks</span></span></div>
        <div className="spark-wrap">
          <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="preview-spark">
            <path d={area} className="spark-area" />
            <path d={line} className="spark-line" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="spark-dot" style={{ left: `${(lx / w) * 100}%`, top: `${(ly / h) * 100}%` }} />
        </div>
      </div>
      <div className="preview-chips" aria-hidden="true">
        <span><Check size={14} strokeWidth={2.5} className="t-good" />Upper B done</span>
        <span><Target size={14} className="t-brand" />Week 9 of 16</span>
      </div>
    </figure>
  );
}

// every screen of the app, in sidebar order, for the header and the Explore grid
const APP = ROUTES.filter((r) => r.nav && r.id !== "home");
const HEADER = ["today", "programs", "diet", "train", "coach", "proteins"];

const PIPELINE = [
  { icon: Database, title: "Open data in", body: "Open Food Facts, Open Prices, USDA FoodData Central, CDC NHANES and wger, ingested on a schedule." },
  { icon: ShieldCheck, title: "Checked and modelled", body: "Bronze, silver and gold layers in dbt on Databricks, with contract tests and data-quality monitoring." },
  { icon: Cpu, title: "Turned into answers", body: "A body-fat model gated in MLflow, the Titan score, a RAG coach with citations and an MCP server." },
  { icon: HardDrive, title: "Served to you", body: "Gold snapshots and a small FastAPI, cached by this app so it works offline and keeps your data local." },
];

export default function Welcome() {
  const platform = usePlatform();
  const { theme } = useTheme();
  const meta = useSnapshot<Meta>("meta.json");
  const stats = useSnapshot<Stats>("stats.json");
  const card = useSnapshot<ModelCard>("body_fat_model_card.json");
  const idx = usePowderIndex();
  const mobile = platform === "mobile";
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    document.title = "Titan · Health and body composition, built on open data";
  }, []);

  // best three with third-party testing if the data has them, otherwise the best three overall
  const { top, caption } = useMemo(() => {
    const clean = (idx.data ?? []).filter((r) => !r.flag_amino_spiking).sort((a, b) => b.titan_score - a.titan_score);
    const verified = clean.filter((r) => r.certification_status === "verified");
    const tested = clean.filter((r) => r.certification_status !== "none");
    if (verified.length >= 3) return { top: verified.slice(0, 3), caption: "Top third-party verified powders in today's data." };
    if (tested.length >= 3) return { top: tested.slice(0, 3), caption: "Top powders with a testing claim in today's data." };
    return { top: clean.slice(0, 3), caption: "Top-scoring powders in today's data." };
  }, [idx.data]);
  const open = (to = "/today") => navigate(to);

  const fmt = (n: number | undefined) => (n == null ? "…" : n.toLocaleString());
  const figures = [
    { value: fmt(stats.data?.powders), label: "protein powders scored" },
    { value: fmt(meta.data?.files["foods.json"]), label: "foods for meal plans" },
    { value: fmt(meta.data?.files["exercises.json"]), label: "exercises with muscles" },
    { value: card.data ? `±${card.data.metrics.mae.toFixed(1)}` : "…", label: "points typical body-fat error" },
  ];

  return (
    <div className={`home${mobile ? " is-mobile" : ""}`}>
      <header className="home-nav chrome">
        <a className="brand home-brand" href={import.meta.env.BASE_URL} onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0 }); }}>
          <TitanMark size={32} /><span>Titan</span>
        </a>
        <nav className="home-links" aria-label="Page sections">
          {platform === "desktop" && APP.filter((r) => HEADER.includes(r.id)).map((r) => (
            <Link key={r.id} to={r.path}>{r.short ?? r.title}</Link>
          ))}
          {platform !== "desktop" && <button type="button" className="btn btn-ghost btn-icon btn-md" onClick={() => setMenu(true)} aria-label="All sections"><Ic icon={Menu} size={20} /></button>}
          <button type="button" className="btn btn-ghost btn-icon btn-md home-theme" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
            <Ic icon={theme === "dark" ? Sun : Moon} size={20} />
          </button>
          <Button variant="primary" size={mobile ? "sm" : "md"} onClick={() => open()}>Open the app</Button>
        </nav>
      </header>

      <div className="home-main">
        {/* ---------- hero ---------- */}
        <section className="home-hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-kicker"><Ic icon={HardDrive} size={16} />No account. Your data stays on this device.</p>
            <h1 id="hero-title" className="hero-title">Strength you can measure.</h1>
            <p className="hero-lead">
              Titan turns open nutrition and health data into a plan you can follow: protein powders ranked on what is really in them,
              a 16-week program with meals and workouts, and a coach that shows its sources.
            </p>
            <div className="hero-ctas">
              <Button variant="primary" size="lg" block={mobile} onClick={() => open("/calculator")}>Start with your numbers</Button>
              <Button size="lg" block={mobile} onClick={() => open("/proteins")}>Browse protein rankings</Button>
              <Button variant="ghost" size="lg" block={mobile} icon={FlaskConical} onClick={async () => { await startSample(); navigate("/insights"); }}>Explore with sample data</Button>
            </div>
          </div>
          <div className="hero-visual">
            <HeroPreview />
          </div>
        </section>

        {/* ---------- real numbers ---------- */}
        <section className="home-figures" aria-label="Titan in numbers">
          {figures.map((f) => (
            <div key={f.label}><span className="metric home-figure">{f.value}</span><span className="small muted">{f.label}</span></div>
          ))}
        </section>

        {/* ---------- every screen ---------- */}
        <section id="explore" className="home-section" aria-labelledby="explore-title">
          <h2 id="explore-title" className="home-h2">Go straight to what you need.</h2>
          <ul className="explore">
            {APP.map((r) => (
              <li key={r.id}>
                <Link to={r.path} className="explore-card">
                  <span className="explore-ic"><Ic icon={r.icon} size={20} /></span>
                  <span className="row-main"><span className="row-title">{r.title}</span><span className="row-sub">{r.hint}</span></span>
                  {platform === "desktop" && r.key && <kbd className="explore-key" aria-label={`Shortcut g then ${r.key}`}>g {r.key}</kbd>}
                  <Ic icon={ChevronRight} size={18} className="muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- features ---------- */}
        <section id="features" className="home-section" aria-labelledby="features-title">
          <h2 id="features-title" className="home-h2">Everything a plan needs, in one place.</h2>
          <div className="bento">
            <article className="bento-card b-proteins">
              <div className="bento-head"><Ic icon={ShieldCheck} size={20} className="t-brand" /><h3>Protein rankings</h3></div>
              <p className="muted">Every powder scored on protein per 100 g, protein quality, sugar and third-party testing. Flags for amino spiking and added sugar, and side-by-side compare.</p>
              <ul className="bento-list" aria-label="Top verified powders right now">
                {(top.length ? top : Array.from({ length: 3 }, () => null)).map((r, i) => (
                  <li key={r?.product_code ?? i}>
                    {r ? (
                      <button type="button" className="bento-row" onClick={() => open(`/proteins/${r.product_code}`)}>
                        <ProductImage img={r.img} name={r.product_name} size={40} />
                        <span className="row-main"><span className="row-title">{r.product_name}</span><span className="row-sub">{r.brand ?? "Unknown brand"} · {typeLabel(r.protein_type)}</span></span>
                        <Score value={r.titan_score} size={36} label={false} />
                      </button>
                    ) : <span className="bento-row is-placeholder" />}
                  </li>
                ))}
              </ul>
              <span className="small muted">{caption}</span>
              <Link to="/proteins" className="bento-link">Open rankings<ChevronRight size={16} aria-hidden="true" /></Link>
            </article>

            <article className="bento-card b-projection">
              <div className="bento-head"><Ic icon={ScanLine} size={20} className="t-brand" /><h3>Body projection</h3></div>
              <p className="muted">See what 16 weeks of your plan could do to fat and lean mass, week by week. A model, clearly labelled as an estimate.</p>
              <div className="bento-figs" role="img" aria-label="Example: now 80.8 kg, week 16 about 75.8 kg with less fat and nearly the same lean mass">
                <figure><BodyFigure sex="male" heightCm={180} fatKg={18.1} leanKg={62.7} /><figcaption className="small muted">Now</figcaption></figure>
                <figure><BodyFigure sex="male" heightCm={180} fatKg={14.0} leanKg={61.8} ghost={{ fatKg: 18.1, leanKg: 62.7 }} /><figcaption className="small">Week 16</figcaption></figure>
              </div>
              <Link to="/projection" className="bento-link">See the projection<ChevronRight size={16} aria-hidden="true" /></Link>
            </article>

            <article className="bento-card b-plan">
              <div className="bento-head"><Ic icon={Target} size={20} className="t-brand" /><h3>Plan and meals</h3></div>
              <p className="muted">Calories and protein from your own numbers, with safe limits built in, and a week of meals built from USDA foods.</p>
              <div className="plan-demo">
                <div><span className="metric t-energy">2,300</span><span className="small muted">kcal a day</span></div>
                <div><span className="metric t-protein">162 g</span><span className="small muted">protein</span></div>
              </div>
              <MacroBar protein={162} carbs={240} fat={64} />
              <Link to="/programs" className="bento-link">Open your plan<ChevronRight size={16} aria-hidden="true" /></Link>
            </article>

            <article className="bento-card b-train">
              <div className="bento-head"><Ic icon={Dumbbell} size={20} className="t-brand" /><h3>Workout mode</h3></div>
              <p className="muted">A focused, full-screen workout with big set buttons and a rest timer, and a 986-exercise library with the muscles each one works.</p>
              <div className="sets-demo" aria-hidden="true">
                {[["1", "60 kg", "10", true], ["2", "60 kg", "9", true], ["3", "60 kg", "8", false]].map(([n, kg, reps, done]) => (
                  <div key={n as string} className={`set-demo${done ? " is-done" : ""}`}><span className="num muted">{n}</span><span className="num strong">{kg}</span><span className="num strong">{reps} reps</span><span className="set-dot">{done && <Check size={14} strokeWidth={2.5} />}</span></div>
                ))}
              </div>
              <Link to="/train" className="bento-link">Open training<ChevronRight size={16} aria-hidden="true" /></Link>
            </article>

            <article className="bento-card b-insights">
              <div className="bento-head"><Ic icon={ChartSpline} size={20} className="t-brand" /><h3>Insights from your own logs</h3></div>
              <p className="muted">Your true weight trend with an 8-week forecast, the calories you actually burn measured from your logs, consistency, training volume and strength, plus plain-language findings. All computed on your device.</p>
              <div className="insight-chips" aria-label="Example figures from the sample data">
                <span><b className="num">−0.41</b> kg/week</span><span><b className="num">2,710</b> kcal measured burn</span><span><b className="num">Mar 13</b> goal forecast</span><span><b className="num">+15%</b> squat 1RM</span><span className="is-note">Example figures</span>
              </div>
              <Link to="/insights" className="bento-link">Open insights<ChevronRight size={16} aria-hidden="true" /></Link>
            </article>

            <article className="bento-card b-coach">
              <div className="bento-head"><Ic icon={Bot} size={20} className="t-brand" /><h3>A coach that cites</h3></div>
              <p className="muted">Ask about food, training or your numbers. Answers come from NIH fact sheets and Titan's method notes, with numbered sources.</p>
              <div className="coach-demo" aria-hidden="true">
                <div className="bubble is-user"><p>Why does weight loss slow down?</p></div>
                <div className="bubble is-coach"><p>As you get lighter you burn less moving a smaller body<span className="cite">1</span>, and your body adapts a little at rest<span className="cite">2</span>.</p></div>
              </div>
              <Link to="/coach" className="bento-link">Ask the coach<ChevronRight size={16} aria-hidden="true" /></Link>
            </article>
          </div>
        </section>

        {/* ---------- privacy ---------- */}
        <section id="privacy" className="home-section home-privacy" aria-labelledby="privacy-title">
          <div className="privacy-copy">
            <h2 id="privacy-title" className="home-h2">Your data never leaves this device.</h2>
            <p className="muted">Titan has no accounts and no tracking. Your profile, weigh-ins, meals, workouts and coach chats live in this browser's storage. The server only ever sees a body-fat calculation or a coach question, and keeps neither.</p>
          </div>
          <ul className="privacy-list">
            <li><Ic icon={UserX} size={22} /><div><span className="strong">No sign-up</span><span className="small muted">Open it and start. Nothing to create or remember.</span></div></li>
            <li><Ic icon={HardDrive} size={22} /><div><span className="strong">Stored locally</span><span className="small muted">Works offline once installed, on phone or desktop.</span></div></li>
            <li><Ic icon={Download} size={22} /><div><span className="strong">Export any time</span><span className="small muted">Download everything as one file from Settings.</span></div></li>
            <li><Ic icon={Trash2} size={22} /><div><span className="strong">Delete in one tap</span><span className="small muted">Removes every trace from this device.</span></div></li>
          </ul>
        </section>

        {/* ---------- how it's built ---------- */}
        <section id="built" className="home-section" aria-labelledby="built-title">
          <h2 id="built-title" className="home-h2">Built like a production data platform.</h2>
          <p className="muted measure">Titan is a working example of modern data and AI engineering, from raw open data to the screen in your hand.</p>
          <ol className="flow">
            {PIPELINE.map((s, i) => (
              <li key={s.title} className="flow-step">
                <span className="flow-n num" aria-hidden="true">{i + 1}</span>
                <Ic icon={s.icon} size={22} className="t-brand" />
                <h3>{s.title}</h3>
                <p className="small muted">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="row wrap">
            <Button icon={Cpu} onClick={() => open("/under-the-hood")}>See the pipeline, data quality and models</Button>
            <a className="link" href="https://github.com/aakashmanandhar/titan-platform" target="_blank" rel="noreferrer">Source on GitHub</a>
          </div>
        </section>

        {/* ---------- closing ---------- */}
        <section className="home-cta" aria-labelledby="cta-title">
          <TitanMark size={56} />
          <h2 id="cta-title" className="home-h2">Start with two minutes and four numbers.</h2>
          <p className="muted">Age, height, weight and waist. Titan does the rest.</p>
          <Button variant="primary" size="lg" icon={ArrowRight} onClick={() => open("/calculator")}>Start with your numbers</Button>
        </section>

        <p className="home-disclaimer small muted">Titan gives general information, not medical advice. Talk to a doctor or dietitian before changing how you eat or train, especially if you have a health condition, are pregnant or are under 18.</p>
      </div>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Titan" webAs="panel" snaps={[0.7, 0.94]}>
        <nav aria-label="All sections" className="menu-list">
          {APP.map((r) => (
            <Link key={r.id} to={r.path} className="explore-card" onClick={() => setMenu(false)}>
              <span className="explore-ic"><Ic icon={r.icon} size={20} /></span>
              <span className="row-main"><span className="row-title">{r.title}</span><span className="row-sub">{r.hint}</span></span>
            </Link>
          ))}
        </nav>
      </Sheet>

      <footer className="home-foot">
        <div className="row"><TitanMark size={22} tile={false} /><span className="small muted">Data: Open Food Facts and Open Prices (ODbL), USDA FoodData Central, CDC NHANES, wger (CC BY-SA).</span></div>
        <p className="small">Designed and developed by <a className="link" href="https://aakashmanandhar.tech/" target="_blank" rel="noreferrer">Aakash Manandhar</a> ·{" "}
          <a className="link" href="https://www.linkedin.com/in/aakashmanandhar/" target="_blank" rel="noreferrer">LinkedIn</a> ·{" "}
          <a className="link" href="https://github.com/aakashmanandhar" target="_blank" rel="noreferrer">GitHub</a></p>
      </footer>
    </div>
  );
}

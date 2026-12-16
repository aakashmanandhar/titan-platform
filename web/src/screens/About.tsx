import TopBar, { type ScreenProps } from "../components/TopBar";
import { useSnapshot, type Meta, type Stats } from "../lib/data";
import { useProfile } from "../lib/profile";

const STACK = [
  ["Ingest", "Dagster software-defined assets pull Open Food Facts, Open Prices, CDC NHANES, wger and USDA into an immutable bronze landing zone, with blocking row-count checks."],
  ["Store", "Databricks lakehouse: Delta Lake tables governed by Unity Catalog, separate dev and prod catalogs, least-privilege grants managed in Terraform."],
  ["Transform", "dbt builds silver and gold layers: typed staging models with enforced contracts, a star schema, SCD2 snapshots, quarantine rules for bad records and 90+ data tests."],
  ["Observe", "Elementary detects volume, freshness and schema anomalies. A self-healing agent triages failed runs, retries transient errors and opens deduplicated GitHub issues."],
  ["Learn", "scikit-learn models tracked in MLflow: a body-fat estimator that must beat a published formula before promotion, plus body-composition phenotypes."],
  ["Answer", "A RAG coach on pgvector with hybrid search, Gemini function calling, guardrails, citations, MLflow tracing and retrieval evals in CI. Also exposed as an MCP server."],
  ["Serve", "Validated JSON snapshots plus a stateless FastAPI service in hardened containers behind nginx. This React app runs the projection model on your device."],
  ["Ship", "GitHub Actions runs secret scanning, Trivy, ruff with security rules, Terraform validation, dbt build on fixtures and the full test suite on every change."],
];

export default function About({ go }: ScreenProps) {
  const meta = useSnapshot<Meta>("meta.json");
  const stats = useSnapshot<Stats>("stats.json");
  const q = stats.data?.powder_feed_quality;
  const { clear } = useProfile();
  return (
    <div className="screen">
      <TopBar title="How Titan works" />
      <section className="panel prose">
        <p>Titan helps you choose a protein powder on evidence, estimate what your weight is made of, and see how a plan could change your body over time.</p>
        <p className="small muted">An educational project, not medical advice. Check with a doctor before changing diet or training, especially with a health condition, during pregnancy or under 18.</p>
      </section>

      <section className="panel" aria-labelledby="pipe-title">
        <div className="panel-head"><h2 id="pipe-title">The data platform behind it</h2></div>
        <div className="stack-diagram">
          {STACK.map(([k, v]) => <div key={k}><b>{k}</b><span>{v}</span></div>)}
        </div>
      </section>

      <div className="grid-2">
        <section className="panel prose" aria-labelledby="priv-title">
          <h2 id="priv-title">Privacy and security</h2>
          <ul className="small">
            <li>No accounts. Measurements are stored only in your browser.</li>
            <li>The prediction API keeps no logs and no copy of what you send.</li>
            <li>The coach is opt-in and strips personal identifiers first.</li>
            <li>Fonts are self-hosted: no third-party requests when you open the app.</li>
            <li>Secrets never live in the code; every change is scanned for leaks and vulnerabilities.</li>
          </ul>
          <button className="btn btn-ghost" onClick={() => { clear(); go("home"); }}>Delete my data from this device</button>
        </section>
        <section className="panel prose" aria-labelledby="score-title">
          <h2 id="score-title">The Titan Score</h2>
          <p className="small">0 to 100 from four published components: protein density (35%), protein quality from DIAAS or PDCAAS (25%), low sugar (15%) and third-party certification (25%), minus 15 points for likely amino spiking. Price is shown separately because price data covers only part of the catalogue.</p>
          <p className="small muted">"Label claim" means a certification printed on the pack and recorded by Open Food Facts. "Verified" means Titan checked it against the programme's own directory.</p>
        </section>
      </div>

      <section className="panel prose small" aria-labelledby="src-title">
        <h2 id="src-title" style={{ fontSize: "var(--t-lg)" }}>Data sources</h2>
        <p>Open Food Facts and Open Prices (ODbL) · CDC NHANES 2011-2018 (public domain) · USDA FoodData Central (public domain) · wger exercise database (CC-BY-SA) · NIH Office of Dietary Supplements fact sheets (public domain) · NSF Certified for Sport and Informed Sport public directories.</p>
        {q && (
          <p>Data quality: of {q.records.toLocaleString()} protein-powder records, {q.accepted.toLocaleString()} passed every rule.
            {" "}{q.rejected_protein_range.toLocaleString()} were set aside for protein outside 40-100 g per 100 g, {q.rejected_macros} for
            impossible macro totals and {q.rejected_missing_name} for a missing name. Prices are available for {stats.data!.powders_with_price} products.</p>
        )}
        {meta.data && <p className="muted">Data last refreshed {new Date(meta.data.generated_at).toLocaleDateString(undefined, { dateStyle: "long" })}.</p>}
      </section>

      <p className="small muted">
        Designed and developed by <a href="https://aakashmanandhar.tech/" target="_blank" rel="noopener noreferrer">Aakash Manandhar</a> ·{" "}
        <a href="https://www.linkedin.com/in/aakashmanandhar/" target="_blank" rel="noopener noreferrer">LinkedIn</a> ·{" "}
        <a href="https://github.com/aakashmanandhar/titan-platform" target="_blank" rel="noopener noreferrer">Source on GitHub</a>
      </p>
    </div>
  );
}

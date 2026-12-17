import { ArrowUp, BookOpen, ExternalLink, ShieldCheck, Trash2 } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePlatform } from "../app/platform";
import { targetsFor } from "../domain/targets";
import { askCoach } from "../lib/api";
import { get, set, update, useStore, type ChatMessage } from "../store/store";
import { Button, Card, EmptyState, Ic, Switch } from "../ui/core";
import { EmptyArt } from "../ui/art";
import { Page } from "../ui/Page";
import { Sheet } from "../ui/Sheet";

const SUGGESTIONS = [
  "Why does weight loss slow down after a few weeks?",
  "How much protein do I need on rest days?",
  "What is amino spiking in protein powder?",
  "How do I check a powder is really third-party tested?",
];
type Cite = NonNullable<ChatMessage["citations"]>[number];

/** Turns "text [1] more [2]" into text with tappable citation markers. */
function withCitations(text: string, onCite: (n: number) => void): ReactNode[] {
  return text.split(/\n{2,}/).map((para, i) => (
    <p key={i}>
      {para.split(/(\[\d+\])/g).map((part, j) => {
        const m = part.match(/^\[(\d+)\]$/);
        return m ? <button key={j} type="button" className="cite" onClick={() => onCite(Number(m[1]))} aria-label={`Source ${m[1]}`}>{m[1]}</button> : <Fragment key={j}>{part}</Fragment>;
      })}
    </p>
  ));
}

/** Height of the on-screen keyboard, from the visual viewport (mobile browsers and installed apps). */
function useKeyboardInset() {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const onResize = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", onResize);
    return () => { vv.removeEventListener("resize", onResize); vv.removeEventListener("scroll", onResize); };
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-kb-open", kb > 80);
    return () => document.documentElement.removeAttribute("data-kb-open");
  }, [kb]);
  return kb;
}

export default function Coach() {
  const chat = useStore("chat");
  const settings = useStore("settings");
  const profile = useStore("profile");
  const platform = usePlatform();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<{ msg: string; n: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const kb = useKeyboardInset();
  const mobile = platform === "mobile";

  useEffect(() => {
    if (!chat.length && !busy) return;
    end.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "end" });
  }, [chat.length, busy, kb]);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setText("");
    const mine: ChatMessage = { id: crypto.randomUUID(), role: "user", text: question, at: new Date().toISOString() };
    set("chat", [...get("chat"), mine]);
    setBusy(true);
    try {
      const t = targetsFor(profile);
      const ctx = settings.coachConsent ? { goal: profile.goal, daily_kcal: t.kcal, protein_g: t.proteinG, diet: profile.diet, weight_kg: profile.weightKg } : undefined;
      const r = await askCoach(question, ctx);
      set("chat", [...get("chat"), { id: crypto.randomUUID(), role: "coach", text: r.answer, citations: r.citations, flags: r.flags, at: new Date().toISOString() }]);
    } catch (e) {
      set("chat", [...get("chat"), { id: crypto.randomUUID(), role: "coach", text: e instanceof Error && !/fetch/i.test(e.message) ? e.message : "The coach can't be reached right now. Check your connection and try again.", flags: ["error"], at: new Date().toISOString() }]);
    } finally {
      setBusy(false);
    }
  }

  const lastCoach = [...chat].reverse().find((m) => m.role === "coach" && m.citations?.length);
  const active = chat.find((m) => m.id === sel?.msg) ?? lastCoach;
  const cites: Cite[] = active?.citations ?? [];
  const openCite = (msg: string, n: number) => { setSel({ msg, n }); if (platform !== "desktop") setSheet(true); };

  const citeList = cites.length ? (
    <ol className="cite-list">
      {cites.map((c) => (
        <li key={c.n} className={sel?.msg === active?.id && sel?.n === c.n ? "is-on" : ""}>
          <span className="cite static">{c.n}</span>
          <div className="row-main">
            <span className="row-title two-line">{c.title}</span>
            {c.section && <span className="row-sub">{c.section}</span>}
            {c.source_url && <a className="link small row" href={c.source_url} target="_blank" rel="noreferrer">Open source <Ic icon={ExternalLink} size={13} /></a>}
          </div>
        </li>
      ))}
    </ol>
  ) : <p className="small muted">Sources for the coach's answers appear here.</p>;

  const intro = (
    <div className="coach-intro">
      <EmptyState art={<EmptyArt kind="chat" />} title="Ask about food, training or the numbers">
        Answers come from NIH fact sheets and Titan's own method notes, with numbered sources you can open.
      </EmptyState>
      <div className="suggest">
        {SUGGESTIONS.map((s) => <button key={s} type="button" className="suggest-btn" onClick={() => send(s)}>{s}</button>)}
      </div>
      <Card className="consent">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Ic icon={ShieldCheck} size={22} className="t-good" />
          <div className="stack" style={{ "--gap": "var(--s-2)" } as React.CSSProperties}>
            <p className="small">Your question is sent to the Titan server, which uses a language model to write the answer. Email addresses and phone numbers are removed first. Chats are kept only on this device.</p>
            <Switch label="Share my goal and targets" hint="Lets answers use your calories, protein and goal. No name or measurements beyond these." checked={settings.coachConsent} onChange={(v) => update("settings", { coachConsent: v })} />
          </div>
        </div>
      </Card>
    </div>
  );

  return (
    <Page title="Coach" subtitle={mobile ? undefined : "Answers with sources. Not medical advice."}
      actions={chat.length ? <Button variant="ghost" icon={Trash2} aria-label="Clear chat" onClick={() => { set("chat", []); setSel(null); }}>{mobile ? "" : "Clear chat"}</Button> : undefined}>
      <div className={`coach${mobile ? " is-mobile" : ""}`}>
        <section className="coach-main" aria-label="Conversation">
          <div className="thread" role="log" aria-live="polite" aria-relevant="additions">
            {chat.length === 0 ? intro : chat.map((m) => (
              <div key={m.id} className={`bubble-row is-${m.role}`}>
                <div className={`bubble is-${m.role}${m.flags?.includes("error") ? " is-error" : ""}`}>
                  {m.role === "coach" ? withCitations(m.text, (n) => openCite(m.id, n)) : <p>{m.text}</p>}
                  {m.role === "coach" && !!m.citations?.length && (
                    <button type="button" className="bubble-sources" onClick={() => openCite(m.id, m.citations![0].n)}>
                      <Ic icon={BookOpen} size={14} />{m.citations.length} {m.citations.length === 1 ? "source" : "sources"}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {busy && <div className="bubble-row is-coach"><div className="bubble is-coach is-typing" aria-label="The coach is writing"><span /><span /><span /></div></div>}
            <div ref={end} />
          </div>
          <form className="composer chrome" style={mobile && kb > 80 ? { bottom: kb } : undefined} onSubmit={(e) => { e.preventDefault(); void send(text); }}>
            <label className="sr-only" htmlFor="coach-q">Ask the coach</label>
            <textarea id="coach-q" ref={input} rows={1} value={text} placeholder="Ask a question" enterKeyHint="send" maxLength={600}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !mobile) { e.preventDefault(); void send(text); } }} />
            <Button type="submit" variant="primary" icon={ArrowUp} aria-label="Send" disabled={!text.trim() || busy} />
          </form>
        </section>
        {platform === "desktop" && (
          <aside className="coach-side" aria-label="Sources">
            <Card title="Sources">{citeList}</Card>
            <p className="small muted">The coach does not diagnose or give medical advice, and will not suggest calorie targets below a safe minimum.</p>
          </aside>
        )}
      </div>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Sources" webAs="panel" snaps={[0.5, 0.9]}>{citeList}</Sheet>
    </Page>
  );
}

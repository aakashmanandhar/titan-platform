import { ArrowUp, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import TopBar, { type ScreenProps } from "../components/TopBar";
import { askCoach, type CoachReply } from "../lib/api";
import { planCalories } from "../lib/energyBalance";
import { rfm } from "../lib/body";
import { useProfile } from "../lib/profile";

interface Msg { role: "user" | "bot"; text: string; cites?: CoachReply["citations"] }

const SUGGESTIONS = [
  "How do I check a powder is really certified?",
  "Why does weight loss slow down?",
  "What is amino spiking?",
  "Is BMI useful for me?",
];

export default function Coach({ go }: ScreenProps) {
  const { profile: p, update } = useProfile();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [msgs, busy]);

  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setText("");
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setBusy(true);
    try {
      const bf = p.bodyFatPct ?? rfm(p.sex, p.heightCm, p.waistCm);
      const t = planCalories({ sex: p.sex, age: p.age, heightCm: p.heightCm, weightKg: p.weightKg, bodyFatPct: bf, activity: p.activity }, p.goal);
      const reply = await askCoach(question, share ? { goal: p.goal, daily_kcal: t.dailyKcal, protein_g: t.proteinG, diet: p.diet } : undefined);
      setMsgs((m) => [...m, { role: "bot", text: reply.answer, cites: reply.citations }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "bot", text: (e as Error).message }]);
    } finally {
      setBusy(false);
    }
  }

  if (!p.coachEnabled) {
    return (
      <div className="screen">
        <TopBar title="Coach" go={go} />
        <section className="panel" style={{ display: "grid", gap: 16, maxWidth: 640 }}>
          <ShieldCheck size={32} className="tone-ok" />
          <h2>Ask questions, get answers with sources</h2>
          <div className="prose small">
            <p>The coach answers nutrition and training questions from NIH fact sheets and Titan's own methodology, and shows where each answer comes from.</p>
            <ul>
              <li>Your question is sent to Google's Gemini model to write the answer.</li>
              <li>Email addresses and phone numbers are removed before anything is sent.</li>
              <li>Your measurements are only included if you choose to share your plan.</li>
              <li>It won't diagnose conditions or suggest unsafe calorie targets.</li>
            </ul>
          </div>
          <button className="btn btn-primary" onClick={() => update({ coachEnabled: true })}>Turn on the coach</button>
        </section>
      </div>
    );
  }

  return (
    <div className="screen coach-screen">
      <TopBar title="Coach" go={go} action={<button className="chip" onClick={() => update({ coachEnabled: false })}>Turn off</button>} />
      <div className="chat" aria-live="polite">
        {msgs.length === 0 && (
          <div style={{ display: "grid", gap: 12 }}>
            <p className="muted">Try one of these, or ask your own question.</p>
            <div className="chips" style={{ flexWrap: "wrap", margin: 0, padding: 0 }}>
              {SUGGESTIONS.map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.text}
            {m.cites && m.cites.length > 0 && (
              <div className="cites">
                {m.cites.map((c) => (
                  <a key={c.n} href={c.source_url} target="_blank" rel="noopener noreferrer">[{c.n}] {c.title}</a>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="bubble bot muted"><Loader2 size={16} className="spin" style={{ verticalAlign: -3 }} /> Looking that up</div>}
        <div ref={end} />
      </div>
      <label style={{ display: "flex", gap: 10, alignItems: "center", minHeight: 44 }} className="small">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} style={{ width: 20, height: 20, accentColor: "var(--action)" }} />
        Include my calorie and protein targets (no measurements)
      </label>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about nutrition or training" aria-label="Message" maxLength={1500} enterKeyHint="send" />
        <button className="btn btn-primary" type="submit" aria-label="Send" disabled={busy || !text.trim()}><ArrowUp size={20} /></button>
      </form>
      <p className="small muted">Not medical advice. For health conditions, talk to a doctor or registered dietitian.</p>
    </div>
  );
}

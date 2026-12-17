import { CheckCircle2, Info, ShieldAlert, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Ic } from "./core";

type Tone = "good" | "info" | "risk";
interface T { id: number; text: string; tone: Tone; action?: { label: string; run: () => void } }
let toasts: T[] = [];
const listeners = new Set<() => void>();
let seq = 0;
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, tone: Tone = "good", action?: T["action"]) {
  const id = ++seq;
  toasts = [...toasts.slice(-2), { id, text, tone, action }];
  emit();
  setTimeout(() => dismiss(id), action ? 6000 : 3500);
}

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

const ICON = { good: CheckCircle2, info: Info, risk: ShieldAlert };

export function Toaster() {
  const list = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => toasts,
  );
  return (
    <div className="toaster" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          <Ic icon={ICON[t.tone]} size={18} />
          <span className="grow">{t.text}</span>
          {t.action && (
            <button type="button" className="toast-action" onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</button>
          )}
          <button type="button" className="toast-x" aria-label="Dismiss" onClick={() => dismiss(t.id)}><Ic icon={X} size={16} /></button>
        </div>
      ))}
    </div>
  );
}

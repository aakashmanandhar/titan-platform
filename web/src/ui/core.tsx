import { AlertTriangle, CheckCircle2, Info, MinusCircle, ShieldAlert, type LucideIcon } from "lucide-react";
import {
  useId, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";
import { Link } from "../app/router";

/* ---------- Icon: one set, one stroke ---------- */
export function Ic({ icon: I, size = 20, className, label }: { icon: LucideIcon; size?: number; className?: string; label?: string }) {
  return <I size={size} strokeWidth={1.75} className={className} aria-hidden={label ? undefined : true} aria-label={label} />;
}

/* ---------- Button ---------- */
type Variant = "primary" | "secondary" | "ghost" | "danger";
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "lg" | "sm"; icon?: LucideIcon; block?: boolean; to?: string };

export function Button({ variant = "secondary", size = "md", icon, block, to, className = "", children, ...rest }: BtnProps) {
  const cls = `btn btn-${variant} btn-${size}${block ? " btn-block" : ""}${!children ? " btn-icon" : ""} ${className}`;
  const inner = (
    <>
      {icon && <Ic icon={icon} size={size === "sm" ? 16 : 18} />}
      {children && <span>{children}</span>}
    </>
  );
  if (to) return <Link to={to} className={cls}>{inner}</Link>;
  return (
    <button type="button" className={cls} {...rest}>
      {inner}
    </button>
  );
}

/* ---------- Card ---------- */
export function Card({ title, action, children, className = "", style, as = "section", pad = true, ...rest }: {
  title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; style?: CSSProperties; as?: "section" | "div" | "article"; pad?: boolean;
} & HTMLAttributes<HTMLElement>) {
  const Tag = as;
  return (
    <Tag className={`card${pad ? "" : " card-flush"} ${className}`} style={style} {...rest}>
      {(title || action) && (
        <header className="card-head">
          {title && <h2 className="card-title">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </Tag>
  );
}

/* ---------- Status: never colour only ---------- */
export type Tone = "good" | "caution" | "risk" | "info" | "neutral";
const TONE_ICON: Record<Tone, LucideIcon> = { good: CheckCircle2, caution: AlertTriangle, risk: ShieldAlert, info: Info, neutral: MinusCircle };

export function Badge({ tone = "neutral", children, icon = true }: { tone?: Tone; children: ReactNode; icon?: boolean }) {
  return (
    <span className={`badge badge-${tone}`}>
      {icon && <Ic icon={TONE_ICON[tone]} size={14} />}
      {children}
    </span>
  );
}

export function Chip({ active, children, onClick, count }: { active?: boolean; children: ReactNode; onClick?: () => void; count?: number }) {
  return (
    <button type="button" className={`chip${active ? " on" : ""}`} aria-pressed={active} onClick={onClick}>
      {children}
      {count != null && <span className="chip-count num">{count}</span>}
    </button>
  );
}

/* ---------- MetricTile ---------- */
export function MetricTile({ label, value, unit, hint, tone, icon, delta }: {
  label: string; value: ReactNode; unit?: string; hint?: ReactNode; tone?: Tone; icon?: LucideIcon;
  delta?: { text: string; tone: Tone; icon: LucideIcon };
}) {
  return (
    <div className={`tile${tone ? ` tile-${tone}` : ""}`}>
      <div className="tile-label">
        {icon && <Ic icon={icon} size={16} />}
        <span>{label}</span>
      </div>
      <div className="tile-value metric">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      {delta && (
        <div className={`tile-delta t-${delta.tone}`}>
          <Ic icon={delta.icon} size={14} />
          <span>{delta.text}</span>
        </div>
      )}
      {hint && <div className="tile-hint">{hint}</div>}
    </div>
  );
}

/* ---------- ListRow ---------- */
export function ListRow({ icon, title, subtitle, trailing, to, onClick, leading, done }: {
  icon?: LucideIcon; leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; to?: string; onClick?: () => void; done?: boolean;
}) {
  const body = (
    <>
      {leading ?? (icon && <span className="row-ic"><Ic icon={icon} size={20} /></span>)}
      <span className="row-main">
        <span className={`row-title${done ? " is-done" : ""}`}>{title}</span>
        {subtitle && <span className="row-sub">{subtitle}</span>}
      </span>
      {trailing && <span className="row-trail">{trailing}</span>}
    </>
  );
  if (to) return <Link to={to} className="lrow lrow-link">{body}</Link>;
  if (onClick) return <button type="button" className="lrow lrow-link" onClick={onClick}>{body}</button>;
  return <div className="lrow">{body}</div>;
}

/* ---------- EmptyState / Skeleton / Disclaimer ---------- */
export function EmptyState({ art, title, children, action }: { art?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {art && <div className="empty-art">{art}</div>}
      <h3 className="title">{title}</h3>
      {children && <p className="muted measure">{children}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ h = 16, w = "100%", r }: { h?: number | string; w?: number | string; r?: number }) {
  return <span className="skel" style={{ height: h, width: w, borderRadius: r }} aria-hidden="true" />;
}

export function Disclaimer({ children }: { children?: ReactNode }) {
  return (
    <p className="disclaimer">
      <Ic icon={Info} size={16} />
      <span>{children ?? "Estimates for general information, not medical advice. Talk to a doctor or dietitian before changing how you eat or train, especially if you have a health condition, are pregnant or are under 18."}</span>
    </p>
  );
}

/* ---------- Segmented / Tabs ---------- */
export function Segmented<T extends string>({ value, options, onChange, label, block }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; block?: boolean;
}) {
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={`seg${block ? " seg-block" : ""}`} role="radiogroup" aria-label={label} style={{ "--n": options.length, "--i": i } as CSSProperties}>
      <span className="seg-thumb" aria-hidden="true" />
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count != null && <span className="chip-count num">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Inputs ---------- */
export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={`field${error ? " has-error" : ""}`}>
      <label className="field-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function NumberField({ label, value, onChange, unit, min, max, step = 1, hint, decimals = 0 }: {
  label: string; value: number; onChange: (v: number) => void; unit?: string; min: number; max: number; step?: number; hint?: ReactNode; decimals?: number;
}) {
  const id = useId();
  const clamp = (v: number) => Math.min(max, Math.max(min, +v.toFixed(decimals)));
  const out = value < min || value > max;
  return (
    <Field label={label} hint={hint} htmlFor={id} error={out ? `Enter a value from ${min} to ${max}${unit ? ` ${unit}` : ""}.` : undefined}>
      <div className="numfield">
        <button type="button" className="numfield-step" aria-label={`Decrease ${label}`} onClick={() => onChange(clamp(value - step))}>−</button>
        <input
          id={id} className="input num" type="number" inputMode="decimal" min={min} max={max} step={step}
          value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.valueAsNumber)}
          onBlur={(e) => Number.isFinite(e.target.valueAsNumber) && onChange(clamp(e.target.valueAsNumber))}
        />
        {unit && <span className="numfield-unit">{unit}</span>}
        <button type="button" className="numfield-step" aria-label={`Increase ${label}`} onClick={() => onChange(clamp(value + step))}>+</button>
      </div>
    </Field>
  );
}

export function Slider({ label, value, onChange, min, max, step = 1, format, showLabel = true }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; format?: (v: number) => string; showLabel?: boolean;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="slider">
      {showLabel && (
        <div className="row-between">
          <label htmlFor={id} className="field-label">{label}</label>
          <span className="num slider-value">{format ? format(value) : value}</span>
        </div>
      )}
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-label={showLabel ? undefined : label}
        aria-valuetext={format ? format(value) : undefined} onChange={(e) => onChange(e.target.valueAsNumber)}
        style={{ "--pct": `${pct}%` } as CSSProperties} />
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="switch-row" onClick={() => onChange(!checked)}>
      <span className="row-main">
        <span className="row-title">{label}</span>
        {hint && <span className="row-sub">{hint}</span>}
      </span>
      <span className="switch" aria-hidden="true"><i /></span>
    </button>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />;
}

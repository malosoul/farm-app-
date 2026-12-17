// 共通の小さな部品
import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { goBack } from "./nav";

export function TopBar({ title, back, right }: { title: string; back?: boolean; right?: ReactNode }) {
  return (
    <header className="topbar">
      {back && (
        <button className="iconbtn back" onClick={goBack} aria-label="戻る">
          <Icon name="back" size={28} />
        </button>
      )}
      <h1>{title}</h1>
      {right}
    </header>
  );
}

export function Field({
  label,
  required,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>
        {label}
        {required && <span className="req">必須</span>}
        {hint && <span className="hint">{hint}</span>}
      </label>
      {children}
      {error && <div className="err">{error}</div>}
    </div>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  allowEmpty = true,
  small,
  scroll,
  render,
}: {
  options: readonly T[];
  value: T | "";
  onChange: (v: T | "") => void;
  allowEmpty?: boolean;
  small?: boolean;
  scroll?: boolean;
  render?: (v: T) => ReactNode;
}) {
  return (
    <div className={`chips${scroll ? " scroll" : ""}`}>
      {options.map((o) => (
        <button
          type="button"
          key={o}
          className={`chip${small ? " sm" : ""}`}
          aria-pressed={value === o}
          onClick={() => onChange(value === o && allowEmpty ? "" : o)}
        >
          {render ? render(o) : o}
        </button>
      ))}
    </div>
  );
}

export function MultiChips({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="chips">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            type="button"
            key={o}
            className="chip sm"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
          >
            {on && <Icon name="check" size={18} stroke={2.6} />}
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function NumInput({
  value,
  onChange,
  suffix,
  placeholder,
  id,
  integer,
}: {
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  placeholder?: string;
  id?: string;
  integer?: boolean;
}) {
  return (
    <div className="numwrap">
      <input
        id={id}
        className="input num"
        inputMode={integer ? "numeric" : "decimal"}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[^0-9.]/g, ""))}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </div>
  );
}

export function TextInput({ value, onChange, placeholder, id, type = "text", autoComplete }: { value: string; onChange: (v: string) => void; placeholder?: string; id?: string; type?: string; autoComplete?: string }) {
  return <input id={id} className="input" type={type} value={value} placeholder={placeholder} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />;
}

export function Select({ value, onChange, options, placeholder, id }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string; id?: string }) {
  return (
    <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Empty({ icon = "leaf", title, desc, action }: { icon?: string; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="ico">
        <Icon name={icon} size={34} />
      </div>
      <div className="t">{title}</div>
      {desc && <div className="d">{desc}</div>}
      {action}
    </div>
  );
}

export type Level = "danger" | "warn" | "info" | "ok";
const levelIcon: Record<Level, string> = { danger: "alert", warn: "alert", info: "info", ok: "checkCircle" };

export function Notice({ level, title, detail, onClick, children }: { level: Level; title: ReactNode; detail?: ReactNode; onClick?: () => void; children?: ReactNode }) {
  const body = (
    <>
      <Icon name={levelIcon[level]} size={24} />
      <div className="grow">
        <div className="nt">{title}</div>
        {detail && <div className="nd">{detail}</div>}
        {children}
      </div>
      {onClick && <Icon name="next" size={22} />}
    </>
  );
  return onClick ? (
    <button className={`notice ${level}`} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={`notice ${level}`} role={level === "danger" ? "alert" : undefined}>
      {body}
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group">
      {options.map((o) => (
        <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="fab" onClick={onClick}>
      <Icon name="plus" size={26} stroke={2.6} />
      {label}
    </button>
  );
}

/** 日付ごとにまとめる（新しい順） */
export function groupByDate<T extends { date: string }>(items: T[]): [string, T[]][] {
  const m = new Map<string, T[]>();
  for (const it of [...items].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))) {
    const arr = m.get(it.date) ?? [];
    arr.push(it);
    m.set(it.date, arr);
  }
  return [...m.entries()];
}

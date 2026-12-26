"use client";

import { useId, type ReactNode } from "react";
import { isNegative } from "@/lib/form";

export function Card({
  title,
  description,
  children,
  className = "",
  id,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`min-w-0 rounded-card border bg-background p-4 shadow-card sm:p-6 ${className}`}>
      <header className="mb-4">
        <h2 className="font-display text-lg font-bold tracking-tight text-text">{title}</h2>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </header>
      {children}
    </section>
  );
}

export function FieldGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  const layout = cols === 3 ? "sm:grid-cols-2 xl:grid-cols-3" : "sm:grid-cols-2";
  return <div className={`grid grid-cols-1 gap-4 ${layout}`}>{children}</div>;
}

export function NumberField({
  label,
  value,
  onChange,
  hint,
  prefix,
  suffix,
  step = "any",
  min = 0,
  max,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  prefix?: string;
  suffix?: string;
  step?: number | "any";
  min?: number;
  max?: number;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const negative = isNegative(value);
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      <div
        className={`mt-1.5 flex items-center rounded-button border bg-background transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 ${
          negative ? "border-danger-ink" : ""
        }`}
      >
        {prefix ? <span className="pl-3 text-sm text-muted">{prefix}</span> : null}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={hint || negative ? hintId : undefined}
          aria-invalid={negative || undefined}
          className="w-full min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-text outline-none"
        />
        {suffix ? <span className="pr-3 text-sm whitespace-nowrap text-muted">{suffix}</span> : null}
      </div>
      {negative ? (
        <p id={hintId} className="mt-1 text-xs font-medium text-danger-ink">
          Negative values count as 0.
        </p>
      ) : hint ? (
        <p id={hintId} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  maxLength = 80,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-button border bg-background px-3 py-2 text-sm text-text outline-none transition placeholder:text-muted/60 focus:border-primary focus:ring-2 focus:ring-primary/20"
      />
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** Native radios styled as a segmented control, so keyboard and screen readers work for free. */
export function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium text-text">{legend}</legend>
      <div className="mt-1.5 grid auto-cols-fr grid-flow-col gap-1 rounded-button border bg-surface p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="cursor-pointer rounded-[8px] px-2 py-2 text-center text-sm font-semibold text-muted transition hover:text-text has-checked:bg-background has-checked:text-primary has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
          checked ? "bg-primary" : "bg-slate-300"
        }`}
      >
        <span
          aria-hidden
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${checked ? "translate-x-5" : "translate-x-0.5"}`}
        />
      </button>
      <label htmlFor={id} className="min-w-0 cursor-pointer text-sm">
        <span className="font-medium text-text">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-muted">{description}</span> : null}
      </label>
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-text">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const next = options.find((option) => option.value === event.target.value);
          if (next) onChange(next.value);
        }}
        className="mt-1.5 w-full rounded-button border bg-background px-3 py-2 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  className = "",
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const style =
    variant === "primary"
      ? "bg-primary text-white shadow-cta hover:bg-primary-hover"
      : "border bg-background text-text hover:border-primary hover:text-primary";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-button px-4 py-2 text-sm font-semibold transition ${style} ${className}`}
    >
      {children}
    </button>
  );
}

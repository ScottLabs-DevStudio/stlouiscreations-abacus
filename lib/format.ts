const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdPrecise = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});

export function money(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "—" : usd.format(value);
}

/** For small hourly rates where a third decimal matters, e.g. $0.114/hr. */
export function rate(value: number): string {
  return Number.isFinite(value) ? usdPrecise.format(value) : "—";
}

export function percent(value: number | null, digits = 1): string {
  return value === null || !Number.isFinite(value) ? "—" : `${value.toFixed(digits)}%`;
}

/** 60 → "60%", 62.5 → "62.5%". */
export function wholePercent(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

export function hours(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value > 0 && value < 1) return `${Math.round(value * 60 * 10) / 10} min`;
  return `${Math.round(value * 100) / 100} hr`;
}

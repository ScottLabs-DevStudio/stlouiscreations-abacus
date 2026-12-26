"use client";

import type { PricingInputs, Quote, MarginPresetQuote } from "@/lib/pricing";
import { MAX_MARGIN_PCT, MIN_MARGIN_PCT } from "@/lib/pricing";
import { money, percent, rate, wholePercent } from "@/lib/format";
import { NumberField } from "./ui";

export function InvalidPriceNotice({ quote }: { quote: Quote }) {
  if (quote.valid) return null;
  return (
    <p role="alert" className="rounded-button border border-danger-ink/30 bg-danger-tint p-3 text-sm text-danger-ink">
      Margin ({wholePercent(quote.marginPct)}) plus the payment fee ({wholePercent(quote.fees.pct)}) must stay under 100%.
      Lower one of them to get a price.
    </p>
  );
}

export function QuoteSummary({ inputs, quote }: { inputs: PricingInputs; quote: Quote }) {
  const shipping = quote.costs.shipping * quote.quantity;
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-medium text-muted">Suggested price per unit</p>
        <p className="font-display text-4xl font-extrabold tracking-tight text-text tabular-nums sm:text-5xl" data-testid="unit-price">
          {money(quote.unitPrice)}
        </p>
        <p className="mt-1 text-sm text-muted">
          {wholePercent(quote.marginPct)} margin = {percent(quote.equivalentMarkupPct, 0)} equivalent markup
          {quote.actualMarkupPct !== null ? <> · {percent(quote.actualMarkupPct)} actual markup on landed cost</> : null}
          {quote.effectiveMarginPct !== null ? <> · {percent(quote.effectiveMarginPct, 2)} effective margin at this price</> : null}
        </p>
      </div>

      <InvalidPriceNotice quote={quote} />

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Stat label={`Order total (${quote.quantity})`} value={money(quote.orderTotal)} testId="order-total" />
        <Stat label="Order profit" value={money(quote.orderProfit)} tone="success" />
        <Stat label="Profit per unit" value={money(quote.profitPerUnit)} tone="success" />
        <Stat label="Landed cost per unit" value={money(quote.costs.landed)} />
        <Stat label="Fees per unit" value={money(quote.feesPerUnit)} />
        <Stat label="Machine rate" value={`${rate(quote.machineRate.ratePerHour)}/hr`} />
      </dl>

      {shipping > 0 ? (
        <p className="text-xs text-muted">
          Includes {money(shipping)} order shipping{" "}
          {inputs.shippingPassThrough ? "passed through at cost" : "marked up inside the margin"}. Prices exclude sales tax.
        </p>
      ) : (
        <p className="text-xs text-muted">Prices exclude sales tax.</p>
      )}
    </div>
  );
}

function Stat({ label, value, tone, testId }: { label: string; value: string; tone?: "success"; testId?: string }) {
  return (
    <div className="min-w-0 rounded-button bg-surface p-3">
      <dt className="truncate text-xs text-muted">{label}</dt>
      <dd
        data-testid={testId}
        className={`mt-0.5 font-display text-base font-bold tabular-nums ${tone === "success" ? "text-success-ink" : "text-text"}`}
      >
        {value}
      </dd>
    </div>
  );
}

export function MarginPicker({
  presets,
  marginValue,
  onMarginChange,
}: {
  presets: MarginPresetQuote[];
  marginValue: string;
  onMarginChange: (value: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Margin presets">
        {presets.map(({ marginPct, selected, quote }) => (
          <button
            key={marginPct}
            type="button"
            aria-pressed={selected}
            onClick={() => onMarginChange(String(marginPct))}
            className={`min-w-0 rounded-button border p-2.5 text-left transition ${
              selected ? "border-primary bg-tint ring-2 ring-primary/20" : "hover:border-primary"
            }`}
          >
            <span className="block font-display text-sm font-bold text-text">{marginPct}% margin</span>
            <span className="block text-base font-bold text-text tabular-nums">{quote.valid ? money(quote.unitPrice) : "Not possible"}</span>
            <span className="block text-[11px] leading-snug text-muted">
              {percent(quote.equivalentMarkupPct, 0)} equiv. markup
            </span>
            <span className="block text-[11px] leading-snug text-muted">
              {percent(quote.actualMarkupPct)} actual markup
            </span>
            <span className="block text-[11px] leading-snug font-semibold text-success-ink">
              {money(quote.profitPerUnit)} profit
            </span>
          </button>
        ))}
      </div>
      <NumberField
        label="Custom margin"
        suffix="%"
        value={marginValue}
        onChange={onMarginChange}
        min={MIN_MARGIN_PCT}
        max={MAX_MARGIN_PCT}
        step={1}
        hint="Margin is profit ÷ price; markup is profit ÷ cost. Kept between 1% and 95%."
      />
    </div>
  );
}

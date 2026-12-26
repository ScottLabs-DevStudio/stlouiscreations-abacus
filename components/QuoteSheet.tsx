/* eslint-disable @next/next/no-img-element -- a plain <img> is guaranteed to be loaded when the print dialog snapshots the page. */
import type { BulkTier, CostShare, PricingInputs, Quote } from "@/lib/pricing";
import { hours, money, percent, rate, wholePercent } from "@/lib/format";
import { MAIN_SITE_URL } from "./SiteChrome";

export type QuoteAudience = "customer" | "internal";

const QUOTE_VALID_DAYS = 30;

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long" });

export function QuoteSheet({
  audience,
  inputs,
  quote,
  lines,
  tiers,
  printedAt,
}: {
  audience: QuoteAudience;
  inputs: PricingInputs;
  quote: Quote;
  lines: CostShare[];
  tiers: BulkTier[];
  printedAt: Date | null;
}) {
  const jobLabel = inputs.jobType === "3d" ? "3D printing" : "Laser engraving";
  const partName = inputs.partName.trim() || "Custom job";
  const validUntil = printedAt ? new Date(printedAt.getTime() + QUOTE_VALID_DAYS * 86_400_000) : null;
  const shipping = quote.costs.shipping * quote.quantity;
  const internal = audience === "internal";

  return (
    <article className="quote-sheet hidden text-black print:block" aria-hidden>
      <header className="flex items-start justify-between gap-6 border-b border-black pb-3">
        <div className="flex items-center gap-3">
          <img src="/brand/logo.png" alt="St. Louis Creations" width={56} height={56} />
          <div>
            <p className="font-display text-lg font-extrabold">St. Louis Creations</p>
            <p className="text-xs">3D Design, Printing &amp; Laser Engraving · stlouiscreations.com</p>
          </div>
        </div>
        <div className="text-right text-xs">
          <p className="font-display text-base font-bold">{internal ? "Internal cost sheet" : "Price quote"}</p>
          <p>Date: {printedAt ? dateFormat.format(printedAt) : "—"}</p>
          {internal ? null : <p>Valid until: {validUntil ? dateFormat.format(validUntil) : "—"}</p>}
        </div>
      </header>

      <section className="mt-4">
        <h1 className="font-display text-xl font-bold">{partName}</h1>
        <p className="text-sm">
          {jobLabel} · {quote.quantity} {quote.quantity === 1 ? "unit" : "units"}
        </p>
      </section>

      <section className="mt-4">
        <table className="text-sm">
          <thead>
            <tr className="text-left">
              <th>Description</th>
              <th className="text-right">Qty</th>
              <th className="text-right">Unit price</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                {partName} · {jobLabel}
                {shipping > 0 ? <span className="block text-xs">Includes {money(shipping)} shipping</span> : null}
              </td>
              <td className="text-right">{quote.quantity}</td>
              <td className="text-right">{money(quote.unitPrice)}</td>
              <td className="text-right font-bold">{money(quote.orderTotal)}</td>
            </tr>
          </tbody>
        </table>
        {!quote.valid ? <p className="mt-2 text-sm">Price unavailable: margin plus payment fee is 100% or more.</p> : null}
      </section>

      <section className="mt-5">
        <h2 className="font-display text-sm font-bold">Volume pricing</h2>
        <table className="mt-1 text-sm">
          <thead>
            <tr className="text-left">
              <th>Quantity</th>
              {internal ? <th className="text-right">Landed / unit</th> : null}
              <th className="text-right">{internal ? `Retail (${wholePercent(quote.marginPct)})` : "Unit price"}</th>
              {internal ? (
                <>
                  <th className="text-right">Fundraiser ({wholePercent(tiers[0]?.fundraiser.marginPct ?? 0)})</th>
                  <th className="text-right">Wholesale ({wholePercent(tiers[0]?.wholesale.marginPct ?? 0)})</th>
                </>
              ) : null}
              <th className="text-right">Order total</th>
            </tr>
          </thead>
          <tbody>
            {tiers.map((tier) => (
              <tr key={tier.quantity}>
                <td>{tier.quantity}</td>
                {internal ? <td className="text-right">{money(tier.retail.costs.landed)}</td> : null}
                <td className="text-right">{money(tier.retail.unitPrice)}</td>
                {internal ? (
                  <>
                    <td className="text-right">{money(tier.fundraiser.unitPrice)}</td>
                    <td className="text-right">{money(tier.wholesale.unitPrice)}</td>
                  </>
                ) : null}
                <td className="text-right">{money(tier.retail.orderTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {internal ? (
        <>
          <section className="mt-5">
            <h2 className="font-display text-sm font-bold">Cost breakdown</h2>
            <table className="mt-1 text-sm">
              <thead>
                <tr className="text-left">
                  <th>Line item</th>
                  <th className="text-right">Per unit</th>
                  <th className="text-right">Order ({quote.quantity})</th>
                  <th className="text-right">Share</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.key}>
                    <td>{line.label}</td>
                    <td className="text-right">{money(line.perUnit)}</td>
                    <td className="text-right">{money(line.perUnit * quote.quantity)}</td>
                    <td className="text-right">{percent(line.sharePct)}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td>Profit</td>
                  <td className="text-right">{money(quote.profitPerUnit)}</td>
                  <td className="text-right">{money(quote.orderProfit)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </section>

          <section className="mt-5 grid grid-cols-2 gap-x-8 gap-y-1 text-xs">
            <p>
              Margin {wholePercent(quote.marginPct)} · equivalent markup {percent(quote.equivalentMarkupPct, 0)} · actual
              markup {percent(quote.actualMarkupPct)} · effective margin {percent(quote.effectiveMarginPct, 2)}
            </p>
            <p>Payment fees: {quote.fees.label}</p>
            <p>
              Machine: {rate(quote.machineRate.ratePerHour)}/hr ·{" "}
              {quote.machineRate.manual ? "manual rate" : `buffer ${quote.machineRate.bufferFactor}x`} ·{" "}
              {hours(quote.costs.runHoursPerUnit)} per unit
            </p>
            <p>
              {inputs.batchMode === "plate" ? `Full plate / jig of ${quote.costs.unitsPerBatch}` : "Single part"} · scrap{" "}
              {wholePercent(inputs.scrapRatePct)} {inputs.scrapAppliesToMachine ? "(material + machine)" : "(material)"}
            </p>
            <p>Shipping {inputs.shippingPassThrough ? "passed through at cost" : "inside margin"}</p>
          </section>
        </>
      ) : null}

      <footer className="mt-6 border-t border-black pt-2 text-xs">
        <p>
          Prices are in USD and exclude sales tax.{" "}
          {internal ? "Internal use only; not for customers." : `Quote valid for ${QUOTE_VALID_DAYS} days from the date above.`}
        </p>
        <p>St. Louis Creations · {MAIN_SITE_URL.replace("https://", "")}</p>
      </footer>
    </article>
  );
}

import type { BulkTier } from "@/lib/pricing";
import { money, wholePercent } from "@/lib/format";

export function BulkTiersTable({ tiers }: { tiers: BulkTier[] }) {
  const first = tiers[0];
  if (!first) return null;
  const retail = wholePercent(first.retail.marginPct);
  const fundraiser = wholePercent(first.fundraiser.marginPct);
  const wholesale = wholePercent(first.wholesale.marginPct);

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm" data-testid="tier-table">
          <thead>
            <tr className="border-b text-left text-xs text-muted">
              <th className="py-2 pr-2 font-medium">Quantity</th>
              <th className="py-2 px-2 text-right font-medium">Landed cost / unit</th>
              <th className="py-2 px-2 text-right font-medium">Retail ({retail})</th>
              <th className="py-2 px-2 text-right font-medium">Fundraiser ({fundraiser})</th>
              <th className="py-2 px-2 text-right font-medium">Wholesale ({wholesale})</th>
              <th className="py-2 px-2 text-right font-medium">Retail order total</th>
              <th className="py-2 pl-2 text-right font-medium">Retail profit</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {tiers.map((tier) => (
              <tr key={tier.quantity} className="border-b border-border/70">
                <td className="py-2 pr-2 font-semibold">{tier.quantity} units</td>
                <td className="py-2 px-2 text-right">{money(tier.retail.costs.landed)}</td>
                <td className="py-2 px-2 text-right font-semibold">{money(tier.retail.unitPrice)}</td>
                <td className="py-2 px-2 text-right">{money(tier.fundraiser.unitPrice)}</td>
                <td className="py-2 px-2 text-right">{money(tier.wholesale.unitPrice)}</td>
                <td className="py-2 px-2 text-right">{money(tier.retail.orderTotal)}</td>
                <td className="py-2 pl-2 text-right font-semibold text-success-ink">{money(tier.retail.orderProfit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
        {tiers.map((tier) => (
          <li key={tier.quantity} className="rounded-button border p-3 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display font-bold">{tier.quantity} units</span>
              <span className="text-xs text-muted">landed {money(tier.retail.costs.landed)}/unit</span>
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
              <TierCell label={`Retail ${retail}`} value={money(tier.retail.unitPrice)} />
              <TierCell label={`Fundraiser ${fundraiser}`} value={money(tier.fundraiser.unitPrice)} />
              <TierCell label={`Wholesale ${wholesale}`} value={money(tier.wholesale.unitPrice)} />
            </dl>
            <p className="mt-2 text-xs text-muted">
              Retail order {money(tier.retail.orderTotal)} ·{" "}
              <span className="font-semibold text-success-ink">{money(tier.retail.orderProfit)} profit</span>
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

function TierCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11px] text-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

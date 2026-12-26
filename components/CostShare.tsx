import type { CostLineKey, CostShare as CostShareLine, Quote } from "@/lib/pricing";
import { money, percent } from "@/lib/format";

const SWATCH: Record<CostLineKey, string> = {
  material: "#2563EB",
  hardware: "#60A5FA",
  scrap: "#F59E0B",
  machine: "#0F172A",
  setupLabor: "#10B981",
  handlingLabor: "#047857",
  packaging: "#A78BFA",
  design: "#EC4899",
  overhead: "#64748B",
  shipping: "#0EA5E9",
  fees: "#92400E",
};

export function CostShareBar({ lines }: { lines: CostShareLine[] }) {
  if (lines.length === 0) {
    return <div className="h-4 rounded-full bg-surface" aria-hidden />;
  }
  return (
    <div className="flex h-4 w-full overflow-hidden rounded-full bg-surface" role="img" aria-label="Share of cost by line item">
      {lines.map((line) => (
        <div
          key={line.key}
          title={`${line.label}: ${percent(line.sharePct)}`}
          style={{ width: `${line.sharePct}%`, backgroundColor: SWATCH[line.key] }}
          className="h-full transition-[width] duration-150"
        />
      ))}
    </div>
  );
}

export function CostShareTable({ lines, quote }: { lines: CostShareLine[]; quote: Quote }) {
  const qty = quote.quantity;
  const totalPerUnit = lines.reduce((sum, line) => sum + line.perUnit, 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[22rem] text-sm" data-testid="cost-table">
        <thead>
          <tr className="border-b text-left text-xs text-muted">
            <th className="py-2 pr-2 font-medium">Line item</th>
            <th className="py-2 px-2 text-right font-medium">Per unit</th>
            <th className="py-2 px-2 text-right font-medium">Order ({qty})</th>
            <th className="py-2 pl-2 text-right font-medium">Share</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {lines.map((line) => (
            <tr key={line.key} className="border-b border-border/70">
              <td className="py-2 pr-2">
                <span className="flex items-center gap-2">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: SWATCH[line.key] }} />
                  {line.label}
                </span>
              </td>
              <td className="py-2 px-2 text-right">{money(line.perUnit)}</td>
              <td className="py-2 px-2 text-right">{money(line.perUnit * qty)}</td>
              <td className="py-2 pl-2 text-right text-muted">{percent(line.sharePct)}</td>
            </tr>
          ))}
          {lines.length === 0 ? (
            <tr>
              <td colSpan={4} className="py-4 text-center text-muted">
                Enter material, time or labor to see where the money goes.
              </td>
            </tr>
          ) : null}
        </tbody>
        <tfoot className="tabular-nums">
          <tr className="font-semibold">
            <td className="py-2 pr-2">Total cost incl. fees</td>
            <td className="py-2 px-2 text-right">{money(totalPerUnit)}</td>
            <td className="py-2 px-2 text-right">{money(totalPerUnit * qty)}</td>
            <td className="py-2 pl-2 text-right text-muted">{lines.length ? "100%" : "—"}</td>
          </tr>
          <tr className="font-semibold text-success-ink">
            <td className="py-2 pr-2">Profit</td>
            <td className="py-2 px-2 text-right">{money(quote.profitPerUnit)}</td>
            <td className="py-2 px-2 text-right">{money(quote.orderProfit)}</td>
            <td />
          </tr>
          <tr className="font-bold">
            <td className="py-2 pr-2">Suggested price</td>
            <td className="py-2 px-2 text-right">{money(quote.unitPrice)}</td>
            <td className="py-2 px-2 text-right">{money(quote.orderTotal)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

import { describe, expect, it } from "vitest";
import {
  EXAMPLE_3D,
  EXAMPLE_LASER,
  FEE_PRESETS,
  HOURS_PER_YEAR,
  MARGIN_PRESETS,
  TIER_QUANTITIES,
  bulkTiers,
  clamp,
  clampMarginPct,
  clearInputs,
  computeMachineRate,
  computeQuote,
  computeUnitCosts,
  costShareBreakdown,
  marginPresetQuotes,
  marginToMarkupPct,
  resolveFees,
  toCents,
  type FeePreset,
  type PricingInputs,
} from "@/lib/pricing";
import { money } from "@/lib/format";

/** Every cost is zero, no fees, 50% margin: tests switch on only what they exercise. */
function neutral(overrides: Partial<PricingInputs> = {}): PricingInputs {
  return {
    ...clearInputs(EXAMPLE_3D),
    jobType: "3d",
    filamentCostPerKg: 0,
    scrapRatePct: 0,
    scrapAppliesToMachine: false,
    laborRatePerHour: 0,
    shippingPassThrough: true,
    useManualMachineRate: true,
    manualMachineRate: 0,
    feePreset: "none",
    customFeePct: 0,
    customFeeFlatPerOrder: 0,
    marginPct: 50,
    ...overrides,
  };
}

/** Price that solves profit = margin × (price − pass-through shipping) after fees. */
function expectedPrice(opts: {
  base: number;
  shipping?: number;
  passThrough?: boolean;
  marginPct: number;
  feePct?: number;
  flatPerUnit?: number;
}): number {
  const m = opts.marginPct / 100;
  const f = (opts.feePct ?? 0) / 100;
  const ship = opts.shipping ?? 0;
  const flat = opts.flatPerUnit ?? 0;
  const passThrough = opts.passThrough ?? true;
  return passThrough ? (opts.base + flat + ship * (1 - m)) / (1 - m - f) : (opts.base + ship + flat) / (1 - m - f);
}

describe("clamp helpers", () => {
  it("clamps into range and maps non-finite values to the minimum", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(clamp(Number.NaN, 2, 10)).toBe(2);
    expect(clamp(Number.POSITIVE_INFINITY, 2, 10)).toBe(2);
  });

  it("bounds margin to 1..95%", () => {
    expect(clampMarginPct(0)).toBe(1);
    expect(clampMarginPct(-20)).toBe(1);
    expect(clampMarginPct(150)).toBe(95);
    expect(clampMarginPct(62.5)).toBe(62.5);
  });
});

describe("3D printing material", () => {
  it("prices filament from grams and $/kg in single-part mode", () => {
    const costs = computeUnitCosts(neutral({ filamentGrams: 150, filamentCostPerKg: 20 }), 0, 1);
    expect(costs.material).toBeCloseTo(3.0, 10);
  });

  it("ignores blank cost in 3D mode and filament in laser mode", () => {
    const inputs = neutral({ filamentGrams: 100, filamentCostPerKg: 20, blankCostPerUnit: 9 });
    expect(computeUnitCosts(inputs, 0, 1).material).toBeCloseTo(2, 10);
    expect(computeUnitCosts({ ...inputs, jobType: "laser" }, 0, 1).material).toBe(9);
  });

  it("adds hardware per unit in both modes", () => {
    const inputs = neutral({ hardwarePerUnit: 0.75 });
    expect(computeUnitCosts(inputs, 0, 1).hardware).toBe(0.75);
    expect(computeUnitCosts({ ...inputs, jobType: "laser" }, 0, 1).hardware).toBe(0.75);
  });
});

describe("laser engraving mode", () => {
  it("uses the blank cost per unit as material", () => {
    const costs = computeUnitCosts(neutral({ jobType: "laser", blankCostPerUnit: 7.5 }), 0, 10);
    expect(costs.material).toBe(7.5);
  });

  it("charges engrave time at the machine rate", () => {
    const costs = computeUnitCosts(neutral({ jobType: "laser", runMinutes: 6 }), 4, 1);
    expect(costs.runHoursPerUnit).toBeCloseTo(0.1, 10);
    expect(costs.machine).toBeCloseTo(0.4, 10);
  });
});

describe("single part vs full plate / jig", () => {
  const plate = neutral({
    batchMode: "plate",
    unitsPerBatch: 10,
    runHours: 5,
    filamentGrams: 150,
    filamentCostPerKg: 20,
    hardwarePerUnit: 0.08,
  });

  it("divides plate run time and filament by units on the plate", () => {
    const costs = computeUnitCosts(plate, 2, 1);
    expect(costs.unitsPerBatch).toBe(10);
    expect(costs.runHoursPerUnit).toBeCloseTo(0.5, 10);
    expect(costs.machine).toBeCloseTo(1.0, 10);
    expect(costs.material).toBeCloseTo(0.3, 10);
  });

  it("never divides per-unit hardware by plate size", () => {
    expect(computeUnitCosts(plate, 2, 1).hardware).toBe(0.08);
  });

  it("treats run time and filament as per unit in single mode, ignoring units per plate", () => {
    const costs = computeUnitCosts({ ...plate, batchMode: "single" }, 2, 1);
    expect(costs.unitsPerBatch).toBe(1);
    expect(costs.runHoursPerUnit).toBe(5);
    expect(costs.material).toBeCloseTo(3, 10);
  });

  it("floors fractional plate counts and keeps at least 1", () => {
    expect(computeUnitCosts({ ...plate, unitsPerBatch: 2.7 }, 0, 1).unitsPerBatch).toBe(2);
    expect(computeUnitCosts({ ...plate, unitsPerBatch: 0 }, 0, 1).unitsPerBatch).toBe(1);
    expect(computeUnitCosts({ ...plate, unitsPerBatch: -4 }, 0, 1).unitsPerBatch).toBe(1);
  });

  it("works with a laser jig the same way", () => {
    const jig = neutral({ jobType: "laser", batchMode: "plate", unitsPerBatch: 4, runMinutes: 20, blankCostPerUnit: 3 });
    const costs = computeUnitCosts(jig, 3, 1);
    expect(costs.runHoursPerUnit).toBeCloseTo(20 / 60 / 4, 10);
    expect(costs.machine).toBeCloseTo((20 / 60 / 4) * 3, 10);
    expect(costs.material).toBe(3);
  });
});

describe("payment fee presets", () => {
  it("defines Stripe as 2.9% + $0.30 per order", () => {
    expect(resolveFees("stripe", 50, 50)).toMatchObject({ pct: 2.9, flatPerOrder: 0.3 });
  });

  it("defines None as zero and ignores custom values", () => {
    expect(resolveFees("none", 10, 1)).toMatchObject({ pct: 0, flatPerOrder: 0 });
  });

  it("defines Etsy as 9.5% + $0.45 per order", () => {
    expect(resolveFees("etsy", 0, 0)).toMatchObject({ pct: 9.5, flatPerOrder: 0.45 });
    expect(FEE_PRESETS.etsy.pct).toBeCloseTo(6.5 + 3, 10);
    expect(FEE_PRESETS.etsy.flatPerOrder).toBeCloseTo(0.25 + 0.2, 10);
  });

  it("uses custom values and clamps them", () => {
    expect(resolveFees("custom", 4.5, 1.25)).toMatchObject({ pct: 4.5, flatPerOrder: 1.25 });
    expect(resolveFees("custom", 140, -3)).toMatchObject({ pct: 95, flatPerOrder: 0 });
    expect(resolveFees("custom", -2, 0)).toMatchObject({ pct: 0 });
  });

  it("charges the flat fee once per order, spread across units", () => {
    const inputs = neutral({ hardwarePerUnit: 10, feePreset: "stripe", orderQuantity: 100 });
    const quote = computeQuote(inputs);
    const flatPerUnit = 0.3 / 100;
    const price = expectedPrice({ base: 10, marginPct: 50, feePct: 2.9, flatPerUnit });
    const quoted = Math.round(price * 100) / 100;
    expect(quote.rawUnitPrice).toBeCloseTo(price, 10);
    expect(quote.unitPrice).toBe(quoted);
    expect(quote.orderFees).toBeCloseTo(quoted * 100 * 0.029 + 0.3, 10);
    expect(quote.feesPerUnit).toBeCloseTo(quoted * 0.029 + flatPerUnit, 10);
  });

  it("keeps the margin on price after fees for every preset", () => {
    for (const feePreset of ["none", "stripe", "etsy", "custom"] as const) {
      const quote = computeQuote(
        neutral({ hardwarePerUnit: 5, feePreset, customFeePct: 4, customFeeFlatPerOrder: 1, orderQuantity: 3, marginPct: 60 }),
      );
      const raw = quote.rawUnitPrice!;
      const rawProfit = raw - quote.costs.landed - (raw * (quote.fees.pct / 100) + quote.fees.flatPerOrder / 3);
      expect(rawProfit / raw).toBeCloseTo(0.6, 10);
      expect(quote.unitPrice! - quote.feesPerUnit! - quote.costs.landed).toBeCloseTo(quote.profitPerUnit!, 10);
      expect(quote.effectiveMarginPct!).toBeCloseTo((quote.profitPerUnit! / quote.unitPrice!) * 100, 10);
    }
  });
});

describe("per-order shipping and pass-through", () => {
  const inputs = neutral({ hardwarePerUnit: 4, shippingPerOrder: 20, orderQuantity: 10, marginPct: 60 });

  it("spreads per-order shipping across the order", () => {
    expect(computeQuote(inputs).costs.shipping).toBeCloseTo(2, 10);
    expect(computeQuote(inputs, { quantity: 100 }).costs.shipping).toBeCloseTo(0.2, 10);
  });

  it("passes shipping through at cost: margin is earned on price minus shipping", () => {
    const quote = computeQuote(inputs);
    expect(quote.unitPrice).toBeCloseTo(expectedPrice({ base: 4, shipping: 2, marginPct: 60 }), 10);
    expect(quote.unitPrice).toBeCloseTo(12, 10);
    expect(quote.profitPerUnit).toBeCloseTo(0.6 * (quote.unitPrice! - 2), 10);
  });

  it("marks shipping up like any cost when pass-through is off", () => {
    const quote = computeQuote({ ...inputs, shippingPassThrough: false });
    expect(quote.unitPrice).toBeCloseTo(expectedPrice({ base: 4, shipping: 2, marginPct: 60, passThrough: false }), 10);
    expect(quote.unitPrice).toBeCloseTo(15, 10);
    expect(quote.profitPerUnit! / quote.unitPrice!).toBeCloseTo(0.6, 10);
  });

  it("still applies percentage fees to passed-through shipping", () => {
    const quote = computeQuote({ ...inputs, feePreset: "custom", customFeePct: 5 });
    const price = expectedPrice({ base: 4, shipping: 2, marginPct: 60, feePct: 5 });
    expect(quote.rawUnitPrice).toBeCloseTo(price, 10);
    expect(quote.unitPrice).toBe(Math.round(price * 100) / 100);
    expect(quote.feesPerUnit).toBeCloseTo(quote.unitPrice! * 0.05, 10);
  });
});

describe("failure / scrap rate", () => {
  const inputs = neutral({ filamentGrams: 100, filamentCostPerKg: 20, runHours: 2, scrapRatePct: 10 });

  it("applies scrap to material only by default", () => {
    const costs = computeUnitCosts(inputs, 1.5, 1);
    expect(costs.materialScrap).toBeCloseTo(0.2, 10);
    expect(costs.machineScrap).toBe(0);
  });

  it("applies scrap to machine time when toggled on", () => {
    const costs = computeUnitCosts({ ...inputs, scrapAppliesToMachine: true }, 1.5, 1);
    expect(costs.machine).toBeCloseTo(3, 10);
    expect(costs.machineScrap).toBeCloseTo(0.3, 10);
    expect(costs.materialScrap).toBeCloseTo(0.2, 10);
  });

  it("applies scrap to the laser blank", () => {
    const costs = computeUnitCosts(neutral({ jobType: "laser", blankCostPerUnit: 7.5, scrapRatePct: 4 }), 0, 1);
    expect(costs.materialScrap).toBeCloseTo(0.3, 10);
  });

  it("does not apply scrap to hardware", () => {
    const costs = computeUnitCosts(neutral({ hardwarePerUnit: 5, scrapRatePct: 50 }), 0, 1);
    expect(costs.materialScrap).toBe(0);
    expect(costs.baseExShipping).toBe(5);
  });

  it("clamps the scrap rate to 0..90%", () => {
    expect(computeUnitCosts({ ...inputs, scrapRatePct: 500 }, 0, 1).materialScrap).toBeCloseTo(2 * 0.9, 10);
    expect(computeUnitCosts({ ...inputs, scrapRatePct: -10 }, 0, 1).materialScrap).toBe(0);
  });
});

describe("split labor", () => {
  const inputs = neutral({ setupMinutesPerOrder: 30, handlingMinutesPerUnit: 6, laborRatePerHour: 20 });

  it("spreads setup labor across the order quantity", () => {
    expect(computeUnitCosts(inputs, 0, 1).setupLabor).toBeCloseTo(10, 10);
    expect(computeUnitCosts(inputs, 0, 25).setupLabor).toBeCloseTo(0.4, 10);
  });

  it("charges handling labor on every unit regardless of quantity or plate size", () => {
    expect(computeUnitCosts(inputs, 0, 1).handlingLabor).toBeCloseTo(2, 10);
    expect(computeUnitCosts(inputs, 0, 250).handlingLabor).toBeCloseTo(2, 10);
    expect(computeUnitCosts({ ...inputs, batchMode: "plate", unitsPerBatch: 10 }, 0, 1).handlingLabor).toBeCloseTo(2, 10);
  });
});

describe("design amortization and monthly overhead", () => {
  it("spreads design cost over expected units", () => {
    expect(computeUnitCosts(neutral({ designCost: 75, designAmortizationUnits: 250 }), 0, 1).design).toBeCloseTo(0.3, 10);
  });

  it("treats zero or fractional expected units as at least one whole unit", () => {
    expect(computeUnitCosts(neutral({ designCost: 75, designAmortizationUnits: 0 }), 0, 1).design).toBe(75);
    expect(computeUnitCosts(neutral({ designCost: 75, designAmortizationUnits: 2.9 }), 0, 1).design).toBeCloseTo(37.5, 10);
  });

  it("allocates monthly overhead per unit sold", () => {
    expect(computeUnitCosts(neutral({ monthlyOverhead: 300, monthlyUnits: 400 }), 0, 1).overhead).toBeCloseTo(0.75, 10);
  });

  it("allocates no overhead when monthly units is zero", () => {
    expect(computeUnitCosts(neutral({ monthlyOverhead: 300, monthlyUnits: 0 }), 0, 1).overhead).toBe(0);
  });
});

describe("machine rate calculator", () => {
  const machine = neutral({
    useManualMachineRate: false,
    machinePurchaseCost: 1000,
    machineUpfrontExtras: 200,
    machineAnnualMaintenance: 75,
    machineLifeYears: 3,
    machineUptimePct: 50,
    machinePowerWatts: 150,
    electricityPerKwh: 0.14,
    machineBufferFactor: 1,
  });

  it("spreads purchase + extras + lifetime maintenance over productive hours once", () => {
    const rate = computeMachineRate(machine);
    const productiveHours = HOURS_PER_YEAR * 0.5 * 3;
    expect(rate.capitalPerHour).toBeCloseTo((1000 + 200 + 75 * 3) / productiveHours, 12);
    expect(rate.electricityPerHour).toBeCloseTo(0.15 * 0.14, 12);
    expect(rate.productiveHoursPerYear).toBe(4380);
  });

  it("defaults to a 1.0x buffer so the rate is exactly capital + electricity (no double depreciation)", () => {
    expect(EXAMPLE_3D.machineBufferFactor).toBe(1);
    expect(EXAMPLE_LASER.machineBufferFactor).toBe(1);
    const rate = computeMachineRate(machine);
    expect(rate.bufferFactor).toBe(1);
    expect(rate.ratePerHour).toBeCloseTo(rate.capitalPerHour + rate.electricityPerHour, 12);
  });

  it("applies an explicit contingency buffer as a single multiplier", () => {
    const rate = computeMachineRate({ ...machine, machineBufferFactor: 1.2 });
    expect(rate.ratePerHour).toBeCloseTo((rate.capitalPerHour + rate.electricityPerHour) * 1.2, 12);
  });

  it("never lets the buffer drop below 1.0x", () => {
    expect(computeMachineRate({ ...machine, machineBufferFactor: 0.5 }).bufferFactor).toBe(1);
    expect(computeMachineRate({ ...machine, machineBufferFactor: Number.NaN }).bufferFactor).toBe(1);
  });

  it("falls back to a 3-year life when life is zero and floors it at 0.5 years", () => {
    const zero = computeMachineRate({ ...machine, machineLifeYears: 0 });
    expect(zero.capitalPerHour).toBeCloseTo((1200 + 75 * 3) / (HOURS_PER_YEAR * 0.5 * 3), 12);
    const short = computeMachineRate({ ...machine, machineLifeYears: 0.1 });
    expect(short.capitalPerHour).toBeCloseTo((1200 + 75 * 0.5) / (HOURS_PER_YEAR * 0.5 * 0.5), 12);
  });

  it("clamps uptime to 1..100%", () => {
    expect(computeMachineRate({ ...machine, machineUptimePct: 0 }).productiveHoursPerYear).toBeCloseTo(87.6, 10);
    expect(computeMachineRate({ ...machine, machineUptimePct: 250 }).productiveHoursPerYear).toBe(HOURS_PER_YEAR);
  });

  it("uses a manual rate as-is with no buffer", () => {
    const rate = computeMachineRate({ ...machine, useManualMachineRate: true, manualMachineRate: 2.5, machineBufferFactor: 1.3 });
    expect(rate.manual).toBe(true);
    expect(rate.ratePerHour).toBe(2.5);
    expect(rate.bufferFactor).toBe(1);
  });

  it("feeds the rate into machine cost per unit", () => {
    const quote = computeQuote({ ...machine, runHours: 2 });
    expect(quote.costs.machine).toBeCloseTo(2 * quote.machineRate.ratePerHour, 12);
  });
});

describe("margin presets and markup", () => {
  it("converts margin to equivalent markup", () => {
    expect(marginToMarkupPct(50)).toBeCloseTo(100, 10);
    expect(marginToMarkupPct(60)).toBeCloseTo(150, 10);
    expect(marginToMarkupPct(70)).toBeCloseTo(233.3333333, 6);
    expect(marginToMarkupPct(25)).toBeCloseTo(33.3333333, 6);
  });

  it("offers 50 / 60 / 70% presets and marks the selected one", () => {
    expect([...MARGIN_PRESETS]).toEqual([50, 60, 70]);
    const presets = marginPresetQuotes(neutral({ hardwarePerUnit: 10, marginPct: 60 }));
    expect(presets.map((p) => p.marginPct)).toEqual([50, 60, 70]);
    expect(presets.map((p) => p.selected)).toEqual([false, true, false]);
    expect(presets.map((p) => p.quote.unitPrice)).toEqual([20, 25, 33.33]);
  });

  it("selects no preset for a custom margin", () => {
    const presets = marginPresetQuotes(neutral({ hardwarePerUnit: 10, marginPct: 55 }));
    expect(presets.every((p) => !p.selected)).toBe(true);
    const quote = computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 55 }));
    expect(quote.rawUnitPrice).toBeCloseTo(10 / 0.45, 10);
    expect(quote.unitPrice).toBe(22.22);
  });

  it("matches actual markup to equivalent markup when there are no fees or pass-through shipping", () => {
    const quote = computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 60 }));
    expect(quote.equivalentMarkupPct).toBeCloseTo(150, 10);
    expect(quote.actualMarkupPct).toBeCloseTo(150, 10);
  });

  it("shows actual markup below equivalent markup once fees and pass-through shipping apply", () => {
    const quote = computeQuote(
      neutral({ hardwarePerUnit: 10, shippingPerOrder: 5, feePreset: "stripe", marginPct: 60 }),
    );
    expect(quote.actualMarkupPct).toBeCloseTo((quote.profitPerUnit! / quote.costs.landed) * 100, 10);
    expect(quote.actualMarkupPct!).toBeLessThan(quote.equivalentMarkupPct);
  });

  it("clamps out-of-range margins before pricing", () => {
    expect(computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 150 })).marginPct).toBe(95);
    expect(computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 0 })).marginPct).toBe(1);
    expect(computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 150 })).unitPrice).toBeCloseTo(200, 8);
  });

  it("marks the quote invalid when margin + percentage fee reach 100%", () => {
    const quote = computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 90, feePreset: "custom", customFeePct: 10 }));
    expect(quote.valid).toBe(false);
    expect(quote.unitPrice).toBeNull();
    expect(quote.profitPerUnit).toBeNull();
    expect(quote.orderTotal).toBeNull();
    expect(quote.actualMarkupPct).toBeNull();
  });

  it("stays valid just under the 100% limit", () => {
    const quote = computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 90, feePreset: "custom", customFeePct: 9.9 }));
    expect(quote.valid).toBe(true);
    expect(quote.unitPrice).toBeCloseTo(10 / 0.001, 4);
  });
});

describe("bulk pricing tiers", () => {
  const inputs = neutral({
    hardwarePerUnit: 2,
    setupMinutesPerOrder: 60,
    laborRatePerHour: 30,
    shippingPerOrder: 20,
    feePreset: "stripe",
    marginPct: 60,
    fundraiserMarginPct: 50,
    wholesaleMarginPct: 45,
  });

  it("covers 1 to 250 units", () => {
    expect([...TIER_QUANTITIES]).toEqual([1, 5, 10, 25, 50, 100, 250]);
    const tiers = bulkTiers(inputs);
    expect(tiers[0]!.quantity).toBe(1);
    expect(tiers.at(-1)!.quantity).toBe(250);
  });

  it("re-spreads per-order setup, shipping and flat fees at each tier", () => {
    for (const tier of bulkTiers(inputs)) {
      const q = tier.quantity;
      expect(tier.retail.quantity).toBe(q);
      expect(tier.retail.costs.setupLabor).toBeCloseTo(30 / q, 10);
      expect(tier.retail.costs.shipping).toBeCloseTo(20 / q, 10);
      const base = 2 + 30 / q;
      const price = expectedPrice({ base, shipping: 20 / q, marginPct: 60, feePct: 2.9, flatPerUnit: 0.3 / q });
      expect(tier.retail.rawUnitPrice).toBeCloseTo(price, 10);
      expect(tier.retail.unitPriceCents).toBe(Math.round(price * 100));
      expect(tier.retail.orderTotalCents).toBe(tier.retail.unitPriceCents! * q);
    }
  });

  it("lowers unit price as quantity grows", () => {
    const prices = bulkTiers(inputs).map((t) => t.retail.unitPrice!);
    for (let i = 1; i < prices.length; i++) expect(prices[i]!).toBeLessThan(prices[i - 1]!);
  });

  it("prices retail above fundraiser above wholesale using each tier's margin", () => {
    for (const tier of bulkTiers(inputs)) {
      expect(tier.retail.marginPct).toBe(60);
      expect(tier.fundraiser.marginPct).toBe(50);
      expect(tier.wholesale.marginPct).toBe(45);
      expect(tier.retail.unitPrice!).toBeGreaterThan(tier.fundraiser.unitPrice!);
      expect(tier.fundraiser.unitPrice!).toBeGreaterThan(tier.wholesale.unitPrice!);
    }
  });

  it("accepts custom tier quantities", () => {
    expect(bulkTiers(inputs, [3, 7]).map((t) => t.quantity)).toEqual([3, 7]);
  });
});

describe("cost share breakdown", () => {
  it("lists only non-zero lines and sums shares to 100% of landed cost + fees", () => {
    const inputs = neutral({ hardwarePerUnit: 3, packagingPerUnit: 1, feePreset: "stripe" });
    const quote = computeQuote(inputs);
    const shares = costShareBreakdown(inputs, quote);
    expect(shares.map((s) => s.key)).toEqual(["hardware", "packaging", "fees"]);
    const total = 3 + 1 + quote.feesPerUnit!;
    expect(shares[0]!.sharePct).toBeCloseTo((3 / total) * 100, 10);
    expect(shares.reduce((sum, s) => sum + s.sharePct, 0)).toBeCloseTo(100, 10);
  });

  it("labels the scrap line by whether machine time is included", () => {
    const inputs = neutral({ filamentGrams: 100, filamentCostPerKg: 20, scrapRatePct: 10 });
    expect(costShareBreakdown(inputs, computeQuote(inputs)).find((s) => s.key === "scrap")!.label).toMatch(/\(material\)/);
    const withMachine = { ...inputs, scrapAppliesToMachine: true };
    expect(costShareBreakdown(withMachine, computeQuote(withMachine)).find((s) => s.key === "scrap")!.label).toMatch(
      /material \+ machine/,
    );
  });

  it("returns no lines when everything is zero", () => {
    const inputs = neutral();
    expect(costShareBreakdown(inputs, computeQuote(inputs))).toEqual([]);
  });

  it("omits fees when the quote is invalid", () => {
    const inputs = neutral({ hardwarePerUnit: 1, marginPct: 95, feePreset: "etsy" });
    const shares = costShareBreakdown(inputs, computeQuote(inputs));
    expect(shares.map((s) => s.key)).toEqual(["hardware"]);
  });
});

describe("Load 3D example", () => {
  const quote = computeQuote(EXAMPLE_3D);
  const rate = (1000 + 75 * 3) / (HOURS_PER_YEAR * 0.5 * 3) + 0.15 * 0.14;

  it("uses 3D plate mode with Stripe fees and a 60% margin", () => {
    expect(EXAMPLE_3D).toMatchObject({ jobType: "3d", batchMode: "plate", feePreset: "stripe", marginPct: 60 });
  });

  it("produces the expected per-unit costs", () => {
    const c = quote.costs;
    expect(quote.machineRate.ratePerHour).toBeCloseTo(rate, 12);
    expect(c.material).toBeCloseTo(0.3, 10);
    expect(c.materialScrap).toBeCloseTo(0.03, 10);
    expect(c.hardware).toBeCloseTo(0.08, 10);
    expect(c.machine).toBeCloseTo(0.5 * rate, 10);
    expect(c.machineScrap).toBeCloseTo(0.05 * rate, 10);
    expect(c.setupLabor).toBeCloseTo(0.25, 10);
    expect(c.handlingLabor).toBeCloseTo(2 / 60 * 25, 10);
    expect(c.packaging).toBe(0.25);
    expect(c.design).toBeCloseTo(0.3, 10);
    expect(c.overhead).toBeCloseTo(0.75, 10);
    expect(c.shipping).toBeCloseTo(0.48, 10);
  });

  it("prices the order", () => {
    const base = 0.3 + 0.03 + 0.08 + 0.55 * rate + 0.25 + (2 / 60) * 25 + 0.25 + 0.3 + 0.75;
    const price = expectedPrice({ base, shipping: 0.48, marginPct: 60, feePct: 2.9, flatPerUnit: 0.3 / 25 });
    expect(quote.costs.baseExShipping).toBeCloseTo(base, 10);
    expect(quote.rawUnitPrice).toBeCloseTo(price, 10);
    expect(quote.rawUnitPrice).toBeCloseTo(8.2484, 3);
    expect(quote.unitPriceCents).toBe(825);
    expect(quote.orderTotalCents).toBe(20625);
    expect(quote.orderTotal).toBe(206.25);
    expect(quote.orderProfit).toBeCloseTo(206.25 - quote.costs.landed * 25 - (206.25 * 0.029 + 0.3), 10);
  });
});

describe("Load laser example", () => {
  const quote = computeQuote(EXAMPLE_LASER);
  const rate = (6500 + 350 * 5) / (HOURS_PER_YEAR * 0.2 * 5) + 0.9 * 0.14;

  it("uses laser single-part mode", () => {
    expect(EXAMPLE_LASER).toMatchObject({ jobType: "laser", batchMode: "single", orderQuantity: 50 });
  });

  it("produces the expected per-unit costs and price", () => {
    const c = quote.costs;
    expect(quote.machineRate.ratePerHour).toBeCloseTo(rate, 12);
    expect(c.material).toBe(7.5);
    expect(c.materialScrap).toBeCloseTo(0.3, 10);
    expect(c.machine).toBeCloseTo(0.1 * rate, 10);
    expect(c.machineScrap).toBeCloseTo(0.004 * rate, 10);
    expect(c.setupLabor).toBeCloseTo(0.3, 10);
    expect(c.handlingLabor).toBeCloseTo(1, 10);
    expect(c.design).toBeCloseTo(0.9, 10);
    expect(c.overhead).toBeCloseTo(400 / 300, 10);
    expect(c.shipping).toBeCloseTo(0.7, 10);

    const base = 7.5 + 0.3 + 0.104 * rate + 0.3 + 1 + 0.6 + 0.9 + 400 / 300;
    const price = expectedPrice({ base, shipping: 0.7, marginPct: 60, feePct: 2.9, flatPerUnit: 0.3 / 50 });
    expect(quote.rawUnitPrice).toBeCloseTo(price, 10);
    expect(quote.unitPriceCents).toBe(3324);
    expect(quote.orderTotalCents).toBe(166200);
    expect(quote.orderTotal).toBe(1662);
  });
});

describe("Clear", () => {
  const cleared = clearInputs(EXAMPLE_3D);

  it("zeroes job-specific fields and keeps shop settings", () => {
    expect(cleared).toMatchObject({
      partName: "",
      batchMode: "single",
      orderQuantity: 1,
      filamentGrams: 0,
      hardwarePerUnit: 0,
      shippingPerOrder: 0,
      designCost: 0,
      monthlyOverhead: 0,
      laborRatePerHour: EXAMPLE_3D.laborRatePerHour,
      machinePurchaseCost: EXAMPLE_3D.machinePurchaseCost,
      feePreset: "stripe",
      marginPct: 60,
      jobType: "3d",
    });
    expect(clearInputs(EXAMPLE_LASER).jobType).toBe("laser");
  });

  it("produces a $0.00 quote with no fees charged on nothing", () => {
    const quote = computeQuote(cleared);
    expect(quote.costs.landed).toBe(0);
    expect(quote.unitPrice).toBe(0);
    expect(quote.feesPerUnit).toBe(0);
    expect(quote.profitPerUnit).toBe(0);
    expect(quote.actualMarkupPct).toBeNull();
    expect(costShareBreakdown(cleared, quote)).toEqual([]);
  });
});

describe("edge cases", () => {
  it("treats negative and non-finite inputs as zero", () => {
    const costs = computeUnitCosts(
      neutral({
        filamentGrams: -100,
        filamentCostPerKg: 20,
        hardwarePerUnit: -5,
        runHours: -2,
        packagingPerUnit: Number.NaN,
        setupMinutesPerOrder: -30,
        laborRatePerHour: 20,
        shippingPerOrder: -9,
      }),
      2,
      1,
    );
    expect(costs.landed).toBe(0);
  });

  it("floors quantity and keeps it at least 1", () => {
    expect(computeQuote(neutral({ hardwarePerUnit: 1, orderQuantity: 0 })).quantity).toBe(1);
    expect(computeQuote(neutral({ hardwarePerUnit: 1, orderQuantity: 12.9 })).quantity).toBe(12);
    expect(computeQuote(neutral({ hardwarePerUnit: 1 }), { quantity: -5 }).quantity).toBe(1);
  });

  it("never changes per-unit price from quantity alone when there are no per-order costs", () => {
    const inputs = neutral({ hardwarePerUnit: 4, handlingMinutesPerUnit: 3, laborRatePerHour: 20 });
    expect(computeQuote(inputs, { quantity: 1 }).unitPrice).toBeCloseTo(computeQuote(inputs, { quantity: 250 }).unitPrice!, 12);
  });

  it("prices with a manual machine rate of zero", () => {
    const quote = computeQuote(neutral({ runHours: 10, hardwarePerUnit: 1 }));
    expect(quote.costs.machine).toBe(0);
    expect(quote.unitPrice).toBeCloseTo(2, 10);
  });
});

describe("cent rounding and quote reconciliation", () => {
  const RECONCILE_QUANTITIES = [1, 3, 7, 15, 25, 50, 100, 250];
  const FEE_PRESET_LIST: FeePreset[] = ["none", "stripe", "etsy", "custom"];
  const scenarios = [EXAMPLE_3D, EXAMPLE_LASER].flatMap((example) =>
    [true, false].flatMap((shippingPassThrough) =>
      FEE_PRESET_LIST.map((feePreset) => ({
        name: `${example.jobType} / pass-through ${shippingPassThrough ? "on" : "off"} / ${feePreset}`,
        inputs: { ...example, shippingPassThrough, feePreset, customFeePct: 4.4, customFeeFlatPerOrder: 0.49 },
      })),
    ),
  );

  function dollarsToCents(display: string): number {
    return Math.round(Number(display.replace(/[$,]/g, "")) * 100);
  }

  it("rounds to the nearest cent, half-cents up, despite float error", () => {
    expect(toCents(33.2355)).toBe(3324);
    expect(toCents(8.2484)).toBe(825);
    expect(toCents(1.005)).toBe(101);
    expect(toCents(0.125)).toBe(13);
    expect(toCents(0.004)).toBe(0);
    expect(toCents(0)).toBe(0);
  });

  it("reconciles the built-in examples as shown on screen", () => {
    const laser = computeQuote(EXAMPLE_LASER);
    expect(money(laser.unitPrice)).toBe("$33.24");
    expect(money(laser.orderTotal)).toBe("$1,662.00");
    const print = computeQuote(EXAMPLE_3D);
    expect(money(print.unitPrice)).toBe("$8.25");
    expect(money(print.orderTotal)).toBe("$206.25");
  });

  for (const { name, inputs } of scenarios) {
    it(`qty × displayed unit price === displayed total: ${name}`, () => {
      for (const quantity of RECONCILE_QUANTITIES) {
        for (const marginPct of [inputs.marginPct, inputs.fundraiserMarginPct, inputs.wholesaleMarginPct, 57.3]) {
          const quote = computeQuote(inputs, { quantity, marginPct });
          const unitCents = dollarsToCents(money(quote.unitPrice));
          const totalCents = dollarsToCents(money(quote.orderTotal));
          expect(Number.isInteger(quote.unitPriceCents)).toBe(true);
          expect(quote.orderTotalCents).toBe(quote.unitPriceCents! * quantity);
          expect(unitCents).toBe(quote.unitPriceCents);
          expect(unitCents * quantity).toBe(totalCents);
        }
      }
    });

    it(`profit and margin follow the cent-rounded revenue: ${name}`, () => {
      for (const quantity of RECONCILE_QUANTITIES) {
        const quote = computeQuote(inputs, { quantity });
        const revenue = quote.orderTotalCents! / 100;
        const fees = revenue * (quote.fees.pct / 100) + quote.fees.flatPerOrder;
        expect(Math.abs(quote.unitPrice! - quote.rawUnitPrice!)).toBeLessThanOrEqual(0.005 + 1e-12);
        expect(quote.orderFees).toBeCloseTo(fees, 10);
        expect(quote.orderProfit).toBeCloseTo(revenue - quote.costs.landed * quantity - fees, 10);
        expect(quote.profitPerUnit! * quantity).toBeCloseTo(quote.orderProfit!, 10);
        expect(quote.effectiveMarginPct).toBeCloseTo((quote.orderProfit! / revenue) * 100, 10);
      }
    });

    it(`bulk tiers reconcile for retail, fundraiser and wholesale: ${name}`, () => {
      for (const tier of bulkTiers(inputs)) {
        for (const quote of [tier.retail, tier.fundraiser, tier.wholesale]) {
          expect(quote.orderTotalCents).toBe(quote.unitPriceCents! * tier.quantity);
          expect(dollarsToCents(money(quote.unitPrice)) * tier.quantity).toBe(dollarsToCents(money(quote.orderTotal)));
        }
      }
    });
  }

  it("reports exact effective margin next to the target", () => {
    const quote = computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 55 }));
    expect(quote.unitPrice).toBe(22.22);
    expect(quote.effectiveMarginPct).toBeCloseTo((12.22 / 22.22) * 100, 10);
  });

  it("leaves cent fields null on an invalid quote and zero on an empty one", () => {
    const invalid = computeQuote(neutral({ hardwarePerUnit: 10, marginPct: 95, feePreset: "etsy" }));
    expect([invalid.rawUnitPrice, invalid.unitPriceCents, invalid.orderTotalCents, invalid.effectiveMarginPct]).toEqual([
      null,
      null,
      null,
      null,
    ]);
    const empty = computeQuote(clearInputs(EXAMPLE_3D));
    expect([empty.unitPriceCents, empty.orderTotalCents]).toEqual([0, 0]);
  });
});

export type JobType = "3d" | "laser";
export type BatchMode = "single" | "plate";
export type FeePreset = "none" | "stripe" | "etsy" | "custom";

export interface PricingInputs {
  jobType: JobType;
  partName: string;
  /** "single": time and filament are per unit. "plate": they cover one full plate or jig. */
  batchMode: BatchMode;
  unitsPerBatch: number;
  orderQuantity: number;

  runHours: number;
  runMinutes: number;

  filamentCostPerKg: number;
  filamentGrams: number;
  blankCostPerUnit: number;
  hardwarePerUnit: number;

  scrapRatePct: number;
  scrapAppliesToMachine: boolean;

  setupMinutesPerOrder: number;
  handlingMinutesPerUnit: number;
  laborRatePerHour: number;

  packagingPerUnit: number;
  shippingPerOrder: number;
  shippingPassThrough: boolean;

  designCost: number;
  designAmortizationUnits: number;
  monthlyOverhead: number;
  monthlyUnits: number;

  useManualMachineRate: boolean;
  manualMachineRate: number;
  machinePurchaseCost: number;
  machineUpfrontExtras: number;
  machineAnnualMaintenance: number;
  machineLifeYears: number;
  machineUptimePct: number;
  machinePowerWatts: number;
  electricityPerKwh: number;
  machineBufferFactor: number;

  feePreset: FeePreset;
  customFeePct: number;
  customFeeFlatPerOrder: number;

  marginPct: number;
  fundraiserMarginPct: number;
  wholesaleMarginPct: number;
}

export const HOURS_PER_YEAR = 8760;
export const MIN_MARGIN_PCT = 1;
export const MAX_MARGIN_PCT = 95;
export const MAX_FEE_PCT = 95;
export const MAX_SCRAP_PCT = 90;
export const MIN_LIFE_YEARS = 0.5;
export const DEFAULT_LIFE_YEARS = 3;
export const MIN_UPTIME_PCT = 1;
export const MAX_UPTIME_PCT = 100;
export const MIN_BUFFER_FACTOR = 1;
export const MARGIN_PRESETS = [50, 60, 70] as const;
export const TIER_QUANTITIES = [1, 5, 10, 25, 50, 100, 250] as const;

/** Margin + fee share at or above this makes a price impossible. */
const MIN_PRICE_DENOMINATOR = 0.0001;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function atLeastOneWhole(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1;
}

export function clampMarginPct(marginPct: number): number {
  return clamp(marginPct, MIN_MARGIN_PCT, MAX_MARGIN_PCT);
}

/** Markup that a margin implies: m / (1 - m). 60% margin is 150% markup. */
export function marginToMarkupPct(marginPct: number): number {
  const m = clampMarginPct(marginPct) / 100;
  return (m / (1 - m)) * 100;
}

export interface FeeSchedule {
  preset: FeePreset;
  pct: number;
  flatPerOrder: number;
  label: string;
}

export const FEE_PRESETS: Record<Exclude<FeePreset, "custom">, FeeSchedule> = {
  none: { preset: "none", pct: 0, flatPerOrder: 0, label: "None (cash or invoice)" },
  stripe: { preset: "stripe", pct: 2.9, flatPerOrder: 0.3, label: "Stripe (2.9% + $0.30 per order)" },
  etsy: {
    preset: "etsy",
    pct: 9.5,
    flatPerOrder: 0.45,
    label: "Etsy (6.5% + 3% + $0.25 processing + $0.20 listing)",
  },
};

export function resolveFees(preset: FeePreset, customPct: number, customFlatPerOrder: number): FeeSchedule {
  switch (preset) {
    case "none":
    case "stripe":
    case "etsy":
      return FEE_PRESETS[preset];
    case "custom": {
      const pct = clamp(customPct, 0, MAX_FEE_PCT);
      const flatPerOrder = nonNegative(customFlatPerOrder);
      return { preset, pct, flatPerOrder, label: `Custom (${pct}% + $${flatPerOrder.toFixed(2)} per order)` };
    }
    default: {
      const unhandled: never = preset;
      throw new Error(`Unknown fee preset: ${String(unhandled)}`);
    }
  }
}

export interface MachineRate {
  manual: boolean;
  capitalPerHour: number;
  electricityPerHour: number;
  bufferFactor: number;
  ratePerHour: number;
  productiveHoursPerYear: number;
}

/**
 * Hourly machine cost. Purchase price and upkeep are spread over the productive hours
 * of the machine's life exactly once; the buffer is a separate contingency multiplier
 * that defaults to 1.0x so depreciation is never counted a second time.
 * A manually entered rate is used as-is, with no buffer.
 */
export function computeMachineRate(inputs: PricingInputs): MachineRate {
  const lifeYears =
    inputs.machineLifeYears > 0 ? Math.max(MIN_LIFE_YEARS, inputs.machineLifeYears) : DEFAULT_LIFE_YEARS;
  const uptime = clamp(inputs.machineUptimePct, MIN_UPTIME_PCT, MAX_UPTIME_PCT) / 100;
  const productiveHoursPerYear = HOURS_PER_YEAR * uptime;
  const lifetimeCost =
    nonNegative(inputs.machinePurchaseCost) +
    nonNegative(inputs.machineUpfrontExtras) +
    nonNegative(inputs.machineAnnualMaintenance) * lifeYears;
  const capitalPerHour = lifetimeCost / (productiveHoursPerYear * lifeYears);
  const electricityPerHour = (nonNegative(inputs.machinePowerWatts) / 1000) * nonNegative(inputs.electricityPerKwh);
  const bufferFactor = Math.max(MIN_BUFFER_FACTOR, Number.isFinite(inputs.machineBufferFactor) ? inputs.machineBufferFactor : 1);

  if (inputs.useManualMachineRate) {
    return {
      manual: true,
      capitalPerHour,
      electricityPerHour,
      bufferFactor: 1,
      ratePerHour: nonNegative(inputs.manualMachineRate),
      productiveHoursPerYear,
    };
  }

  return {
    manual: false,
    capitalPerHour,
    electricityPerHour,
    bufferFactor,
    ratePerHour: (capitalPerHour + electricityPerHour) * bufferFactor,
    productiveHoursPerYear,
  };
}

export type CostLineKey =
  | "material"
  | "hardware"
  | "scrap"
  | "machine"
  | "setupLabor"
  | "handlingLabor"
  | "packaging"
  | "design"
  | "overhead"
  | "shipping"
  | "fees";

export interface CostLine {
  key: CostLineKey;
  label: string;
  perUnit: number;
}

export interface UnitCosts {
  unitsPerBatch: number;
  runHoursPerUnit: number;
  material: number;
  materialScrap: number;
  hardware: number;
  machine: number;
  machineScrap: number;
  setupLabor: number;
  handlingLabor: number;
  packaging: number;
  design: number;
  overhead: number;
  shipping: number;
  /** Everything except shipping. */
  baseExShipping: number;
  /** Base plus shipping: what one unit costs you to deliver. */
  landed: number;
}

/** Per-unit costs for an order of `quantity` units. Per-order costs are spread across the order. */
export function computeUnitCosts(inputs: PricingInputs, machineRatePerHour: number, quantity: number): UnitCosts {
  const qty = atLeastOneWhole(quantity);
  const unitsPerBatch = inputs.batchMode === "plate" ? atLeastOneWhole(inputs.unitsPerBatch) : 1;
  const scrapRate = clamp(inputs.scrapRatePct, 0, MAX_SCRAP_PCT) / 100;

  const runHoursPerUnit = (nonNegative(inputs.runHours) + nonNegative(inputs.runMinutes) / 60) / unitsPerBatch;

  const material =
    inputs.jobType === "3d"
      ? ((nonNegative(inputs.filamentGrams) / 1000) * nonNegative(inputs.filamentCostPerKg)) / unitsPerBatch
      : nonNegative(inputs.blankCostPerUnit);
  const materialScrap = material * scrapRate;
  const hardware = nonNegative(inputs.hardwarePerUnit);

  const machine = runHoursPerUnit * nonNegative(machineRatePerHour);
  const machineScrap = inputs.scrapAppliesToMachine ? machine * scrapRate : 0;

  const laborRate = nonNegative(inputs.laborRatePerHour);
  const setupLabor = ((nonNegative(inputs.setupMinutesPerOrder) / 60) * laborRate) / qty;
  const handlingLabor = (nonNegative(inputs.handlingMinutesPerUnit) / 60) * laborRate;

  const packaging = nonNegative(inputs.packagingPerUnit);
  const design = nonNegative(inputs.designCost) / atLeastOneWhole(inputs.designAmortizationUnits);
  const monthlyUnits = nonNegative(inputs.monthlyUnits);
  const overhead = monthlyUnits > 0 ? nonNegative(inputs.monthlyOverhead) / monthlyUnits : 0;
  const shipping = nonNegative(inputs.shippingPerOrder) / qty;

  const baseExShipping =
    material + materialScrap + hardware + machine + machineScrap + setupLabor + handlingLabor + packaging + design + overhead;

  return {
    unitsPerBatch,
    runHoursPerUnit,
    material,
    materialScrap,
    hardware,
    machine,
    machineScrap,
    setupLabor,
    handlingLabor,
    packaging,
    design,
    overhead,
    shipping,
    baseExShipping,
    landed: baseExShipping + shipping,
  };
}

export interface Quote {
  quantity: number;
  marginPct: number;
  fees: FeeSchedule;
  machineRate: MachineRate;
  costs: UnitCosts;
  /** False when margin + percentage fee leave nothing to cover cost. Prices are then null. */
  valid: boolean;
  /** Exact solution of the margin formula, before rounding to a chargeable amount. */
  rawUnitPrice: number | null;
  /** Quoted unit price in whole cents. Revenue, fees and profit all derive from this. */
  unitPriceCents: number | null;
  /** Always unitPriceCents × quantity, so the quote line reconciles to the cent. */
  orderTotalCents: number | null;
  /** unitPriceCents / 100. */
  unitPrice: number | null;
  feesPerUnit: number | null;
  profitPerUnit: number | null;
  orderTotal: number | null;
  orderProfit: number | null;
  orderFees: number | null;
  equivalentMarkupPct: number;
  /** Profit / landed cost. Null when the price is invalid or there is no cost. */
  actualMarkupPct: number | null;
  /** Profit / quoted price after cent rounding. Null when there is no price. */
  effectiveMarginPct: number | null;
}

export interface QuoteOptions {
  quantity?: number;
  marginPct?: number;
}

/**
 * Price one unit so that profit / price hits the target margin after fees.
 *
 * With shipping passed through, margin is earned on (price - shipping): shipping is billed
 * at cost but still carries its share of the percentage fee. Otherwise shipping is treated
 * like any other cost and marked up. Flat fees are charged once per order, not per unit.
 */
export function computeQuote(inputs: PricingInputs, options: QuoteOptions = {}): Quote {
  const quantity = atLeastOneWhole(options.quantity ?? inputs.orderQuantity);
  const marginPct = clampMarginPct(options.marginPct ?? inputs.marginPct);
  const fees = resolveFees(inputs.feePreset, inputs.customFeePct, inputs.customFeeFlatPerOrder);
  const machineRate = computeMachineRate(inputs);
  const costs = computeUnitCosts(inputs, machineRate.ratePerHour, quantity);

  const m = marginPct / 100;
  const f = fees.pct / 100;
  const flatFeePerUnit = fees.flatPerOrder / quantity;
  const denominator = 1 - m - f;
  const equivalentMarkupPct = marginToMarkupPct(marginPct);

  const base = { quantity, marginPct, fees, machineRate, costs, equivalentMarkupPct };

  if (denominator <= MIN_PRICE_DENOMINATOR) {
    return {
      ...base,
      valid: false,
      rawUnitPrice: null,
      unitPriceCents: null,
      orderTotalCents: null,
      unitPrice: null,
      feesPerUnit: null,
      profitPerUnit: null,
      orderTotal: null,
      orderProfit: null,
      orderFees: null,
      actualMarkupPct: null,
      effectiveMarginPct: null,
    };
  }

  if (costs.landed <= 0) {
    return {
      ...base,
      valid: true,
      rawUnitPrice: 0,
      unitPriceCents: 0,
      orderTotalCents: 0,
      unitPrice: 0,
      feesPerUnit: 0,
      profitPerUnit: 0,
      orderTotal: 0,
      orderProfit: 0,
      orderFees: 0,
      actualMarkupPct: null,
      effectiveMarginPct: null,
    };
  }

  const rawUnitPrice = inputs.shippingPassThrough
    ? (costs.baseExShipping + flatFeePerUnit + costs.shipping * (1 - m)) / denominator
    : (costs.baseExShipping + costs.shipping + flatFeePerUnit) / denominator;
  const unitPriceCents = toCents(rawUnitPrice);
  const orderTotalCents = unitPriceCents * quantity;
  const unitPrice = unitPriceCents / 100;
  const orderTotal = orderTotalCents / 100;

  const orderFees = orderTotal * f + fees.flatPerOrder;
  const orderProfit = orderTotal - costs.landed * quantity - orderFees;
  const profitPerUnit = orderProfit / quantity;

  return {
    ...base,
    valid: true,
    rawUnitPrice,
    unitPriceCents,
    orderTotalCents,
    unitPrice,
    feesPerUnit: orderFees / quantity,
    profitPerUnit,
    orderTotal,
    orderProfit,
    orderFees,
    actualMarkupPct: (profitPerUnit / costs.landed) * 100,
    effectiveMarginPct: unitPrice > 0 ? (profitPerUnit / unitPrice) * 100 : null,
  };
}

/**
 * Round a dollar amount to the nearest whole cent. The 1e-6 snap absorbs binary float error
 * (e.g. 1.005 * 100 = 100.49999…) so exact half-cents round up as written.
 */
export function toCents(dollars: number): number {
  return Math.round(Number((dollars * 100).toFixed(6)));
}

export interface CostShare extends CostLine {
  sharePct: number;
}

/** Each cost line's share of what the customer's money has to cover: landed cost plus fees. */
export function costShareBreakdown(inputs: PricingInputs, quote: Quote): CostShare[] {
  const { costs } = quote;
  const lines: CostLine[] = [
    { key: "material", label: inputs.jobType === "3d" ? "Filament" : "Blank / material", perUnit: costs.material },
    { key: "hardware", label: "Hardware & add-ons", perUnit: costs.hardware },
    {
      key: "scrap",
      label: inputs.scrapAppliesToMachine ? "Scrap allowance (material + machine)" : "Scrap allowance (material)",
      perUnit: costs.materialScrap + costs.machineScrap,
    },
    { key: "machine", label: "Machine time", perUnit: costs.machine },
    { key: "setupLabor", label: "Setup labor (per order)", perUnit: costs.setupLabor },
    { key: "handlingLabor", label: "Handling labor (per unit)", perUnit: costs.handlingLabor },
    { key: "packaging", label: "Packaging", perUnit: costs.packaging },
    { key: "design", label: "Design amortization", perUnit: costs.design },
    { key: "overhead", label: "Monthly overhead", perUnit: costs.overhead },
    { key: "shipping", label: "Shipping (per order)", perUnit: costs.shipping },
    { key: "fees", label: `Payment fees (${quote.fees.pct}% + $${quote.fees.flatPerOrder.toFixed(2)}/order)`, perUnit: quote.feesPerUnit ?? 0 },
  ];
  const total = lines.reduce((sum, line) => sum + line.perUnit, 0);
  return lines
    .filter((line) => line.perUnit > 0)
    .map((line) => ({ ...line, sharePct: total > 0 ? (line.perUnit / total) * 100 : 0 }));
}

export interface MarginPresetQuote {
  marginPct: number;
  selected: boolean;
  quote: Quote;
}

export function marginPresetQuotes(inputs: PricingInputs): MarginPresetQuote[] {
  const current = clampMarginPct(inputs.marginPct);
  return MARGIN_PRESETS.map((marginPct) => ({
    marginPct,
    selected: current === marginPct,
    quote: computeQuote(inputs, { marginPct }),
  }));
}

export interface BulkTier {
  quantity: number;
  retail: Quote;
  fundraiser: Quote;
  wholesale: Quote;
}

/** Retail, fundraiser and wholesale pricing at each tier quantity, re-spreading per-order costs. */
export function bulkTiers(inputs: PricingInputs, quantities: readonly number[] = TIER_QUANTITIES): BulkTier[] {
  return quantities.map((quantity) => ({
    quantity,
    retail: computeQuote(inputs, { quantity }),
    fundraiser: computeQuote(inputs, { quantity, marginPct: inputs.fundraiserMarginPct }),
    wholesale: computeQuote(inputs, { quantity, marginPct: inputs.wholesaleMarginPct }),
  }));
}

const SHARED_MACHINE_DEFAULTS = {
  useManualMachineRate: false,
  manualMachineRate: 0,
  machineUpfrontExtras: 0,
  electricityPerKwh: 0.14,
  machineBufferFactor: 1,
} as const;

export const EXAMPLE_3D: PricingInputs = {
  jobType: "3d",
  partName: "Custom keychain (plate of 10)",
  batchMode: "plate",
  unitsPerBatch: 10,
  orderQuantity: 25,
  runHours: 5,
  runMinutes: 0,
  filamentCostPerKg: 20,
  filamentGrams: 150,
  blankCostPerUnit: 0,
  hardwarePerUnit: 0.08,
  scrapRatePct: 10,
  scrapAppliesToMachine: true,
  setupMinutesPerOrder: 15,
  handlingMinutesPerUnit: 2,
  laborRatePerHour: 25,
  packagingPerUnit: 0.25,
  shippingPerOrder: 12,
  shippingPassThrough: true,
  designCost: 75,
  designAmortizationUnits: 250,
  monthlyOverhead: 300,
  monthlyUnits: 400,
  ...SHARED_MACHINE_DEFAULTS,
  machinePurchaseCost: 1000,
  machineAnnualMaintenance: 75,
  machineLifeYears: 3,
  machineUptimePct: 50,
  machinePowerWatts: 150,
  feePreset: "stripe",
  customFeePct: 2.9,
  customFeeFlatPerOrder: 0.3,
  marginPct: 60,
  fundraiserMarginPct: 50,
  wholesaleMarginPct: 45,
};

export const EXAMPLE_LASER: PricingInputs = {
  jobType: "laser",
  partName: "Engraved 20 oz tumbler",
  batchMode: "single",
  unitsPerBatch: 1,
  orderQuantity: 50,
  runHours: 0,
  runMinutes: 6,
  filamentCostPerKg: 0,
  filamentGrams: 0,
  blankCostPerUnit: 7.5,
  hardwarePerUnit: 0,
  scrapRatePct: 4,
  scrapAppliesToMachine: true,
  setupMinutesPerOrder: 30,
  handlingMinutesPerUnit: 2,
  laborRatePerHour: 30,
  packagingPerUnit: 0.6,
  shippingPerOrder: 35,
  shippingPassThrough: true,
  designCost: 45,
  designAmortizationUnits: 50,
  monthlyOverhead: 400,
  monthlyUnits: 300,
  ...SHARED_MACHINE_DEFAULTS,
  machinePurchaseCost: 6500,
  machineAnnualMaintenance: 350,
  machineLifeYears: 5,
  machineUptimePct: 20,
  machinePowerWatts: 900,
  feePreset: "stripe",
  customFeePct: 2.9,
  customFeeFlatPerOrder: 0.3,
  marginPct: 60,
  fundraiserMarginPct: 50,
  wholesaleMarginPct: 45,
};

/**
 * Empty the job-specific fields. The shop's own settings (job type, labor rate, machine,
 * fee preset, margins and shipping mode) are kept so a new job can be entered right away.
 */
export function clearInputs(current: PricingInputs): PricingInputs {
  return {
    ...current,
    partName: "",
    batchMode: "single",
    unitsPerBatch: 1,
    orderQuantity: 1,
    runHours: 0,
    runMinutes: 0,
    filamentGrams: 0,
    blankCostPerUnit: 0,
    hardwarePerUnit: 0,
    setupMinutesPerOrder: 0,
    handlingMinutesPerUnit: 0,
    packagingPerUnit: 0,
    shippingPerOrder: 0,
    designCost: 0,
    designAmortizationUnits: 1,
    monthlyOverhead: 0,
    monthlyUnits: 0,
  };
}

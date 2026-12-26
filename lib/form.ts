import type { PricingInputs } from "./pricing";

export type NumericField = {
  [K in keyof PricingInputs]: PricingInputs[K] extends number ? K : never;
}[keyof PricingInputs];

/** Inputs as the user typed them: numbers stay strings so partial entries like "0." survive. */
export type PricingForm = {
  [K in keyof PricingInputs]: PricingInputs[K] extends number ? string : PricingInputs[K];
};

/** Value used when a numeric field is blank or not a number. */
const BLANK_FALLBACKS: Partial<Record<NumericField, number>> = {
  unitsPerBatch: 1,
  orderQuantity: 1,
  designAmortizationUnits: 1,
  machineLifeYears: 3,
  machineUptimePct: 50,
  machineBufferFactor: 1,
  marginPct: 60,
  fundraiserMarginPct: 50,
  wholesaleMarginPct: 45,
};

/** Blank or non-numeric becomes the fallback; negatives become 0. */
export function parseNumber(raw: string, fallback = 0): number {
  const trimmed = raw.trim();
  if (trimmed === "") return fallback;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return fallback;
  return value < 0 ? 0 : value;
}

export function isNegative(raw: string): boolean {
  const value = Number(raw.trim());
  return raw.trim() !== "" && Number.isFinite(value) && value < 0;
}

export function formFromInputs(inputs: PricingInputs): PricingForm {
  const entries = Object.entries(inputs).map(([key, value]) => [key, typeof value === "number" ? String(value) : value]);
  return Object.fromEntries(entries) as PricingForm;
}

export function inputsFromForm(form: PricingForm): PricingInputs {
  const entries = Object.entries(form).map(([key, value]) => {
    if (typeof value !== "string" || !isNumericField(key)) return [key, value];
    return [key, parseNumber(value, BLANK_FALLBACKS[key] ?? 0)];
  });
  return Object.fromEntries(entries) as PricingInputs;
}

/** Typed as a full Record so adding a numeric input fails to compile until it is listed here. */
const NUMERIC_FIELDS: Record<NumericField, true> = {
  unitsPerBatch: true,
  orderQuantity: true,
  runHours: true,
  runMinutes: true,
  filamentCostPerKg: true,
  filamentGrams: true,
  blankCostPerUnit: true,
  hardwarePerUnit: true,
  scrapRatePct: true,
  setupMinutesPerOrder: true,
  handlingMinutesPerUnit: true,
  laborRatePerHour: true,
  packagingPerUnit: true,
  shippingPerOrder: true,
  designCost: true,
  designAmortizationUnits: true,
  monthlyOverhead: true,
  monthlyUnits: true,
  manualMachineRate: true,
  machinePurchaseCost: true,
  machineUpfrontExtras: true,
  machineAnnualMaintenance: true,
  machineLifeYears: true,
  machineUptimePct: true,
  machinePowerWatts: true,
  electricityPerKwh: true,
  machineBufferFactor: true,
  customFeePct: true,
  customFeeFlatPerOrder: true,
  marginPct: true,
  fundraiserMarginPct: true,
  wholesaleMarginPct: true,
};

function isNumericField(key: string): key is NumericField {
  return Object.hasOwn(NUMERIC_FIELDS, key);
}

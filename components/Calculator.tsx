"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { formFromInputs, inputsFromForm, type PricingForm } from "@/lib/form";
import {
  EXAMPLE_3D,
  EXAMPLE_LASER,
  FEE_PRESETS,
  bulkTiers,
  clearInputs,
  computeQuote,
  costShareBreakdown,
  marginPresetQuotes,
  resolveFees,
  type BatchMode,
  type FeePreset,
  type JobType,
} from "@/lib/pricing";
import { money, rate } from "@/lib/format";
import { BulkTiersTable } from "./BulkTiers";
import { CostShareBar, CostShareTable } from "./CostShare";
import { QuoteSheet, type QuoteAudience } from "./QuoteSheet";
import { MarginPicker, QuoteSummary } from "./Results";
import { Button, Card, FieldGrid, NumberField, Segmented, SelectField, TextField, Toggle, type SegmentOption } from "./ui";

const JOB_TYPES: readonly SegmentOption<JobType>[] = [
  { value: "3d", label: "3D Printing" },
  { value: "laser", label: "Laser Engraving" },
];

const BATCH_MODES: readonly SegmentOption<BatchMode>[] = [
  { value: "single", label: "Single Part" },
  { value: "plate", label: "Full Plate / Jig" },
];

const FEE_OPTIONS: readonly SegmentOption<FeePreset>[] = [
  { value: "stripe", label: FEE_PRESETS.stripe.label },
  { value: "none", label: FEE_PRESETS.none.label },
  { value: "etsy", label: FEE_PRESETS.etsy.label },
  { value: "custom", label: "Custom" },
];

const AUDIENCES: readonly SegmentOption<QuoteAudience>[] = [
  { value: "customer", label: "Customer quote" },
  { value: "internal", label: "Internal cost sheet" },
];

export function Calculator() {
  const [form, setForm] = useState<PricingForm>(() => formFromInputs(EXAMPLE_3D));
  const [audience, setAudience] = useState<QuoteAudience>("customer");
  const [printedAt, setPrintedAt] = useState<Date | null>(null);

  const inputs = useMemo(() => inputsFromForm(form), [form]);
  const quote = useMemo(() => computeQuote(inputs), [inputs]);
  const lines = useMemo(() => costShareBreakdown(inputs, quote), [inputs, quote]);
  const presets = useMemo(() => marginPresetQuotes(inputs), [inputs]);
  const tiers = useMemo(() => bulkTiers(inputs), [inputs]);

  const set = useCallback(<K extends keyof PricingForm>(key: K) => {
    return (value: PricingForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const changeFeePreset = (next: FeePreset) => {
    setForm((prev) => {
      if (next !== "custom" || prev.feePreset === "custom") return { ...prev, feePreset: next };
      const seed = resolveFees(prev.feePreset, 0, 0);
      return { ...prev, feePreset: next, customFeePct: String(seed.pct), customFeeFlatPerOrder: String(seed.flatPerOrder) };
    });
  };

  const stampPrintDate = useCallback(() => flushSync(() => setPrintedAt(new Date())), []);

  useEffect(() => {
    window.addEventListener("beforeprint", stampPrintDate);
    return () => window.removeEventListener("beforeprint", stampPrintDate);
  }, [stampPrintDate]);

  const print = () => {
    stampPrintDate();
    window.print();
  };

  const is3d = form.jobType === "3d";
  const isPlate = form.batchMode === "plate";
  const batchWord = is3d ? "plate" : "jig";
  const runScope = isPlate ? `per full ${batchWord}` : "per unit";

  const summaryRef = useRef<HTMLDivElement>(null);
  const summaryVisible = useInView(summaryRef);

  return (
    <>
      <div className="print:hidden">
        <section className="border-b bg-gradient-to-b from-tint to-background">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-secondary-pill px-2.5 py-0.5 text-xs font-bold tracking-wide text-secondary-ink uppercase">
                Free pilot
              </span>
              <span className="text-xs font-medium text-muted">No sign-up · nothing saved · runs in your browser</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-text sm:text-4xl">
              Abacus <span className="text-primary">by St. Louis Creations</span>
            </h1>
            <p className="mt-2 max-w-2xl text-base text-muted">
              Price 3D prints and laser engraving jobs with real per-order fees, shipping, scrap, split labor, overhead and
              bulk tiers. Every number updates as you type.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={() => setForm(formFromInputs(EXAMPLE_3D))}>Load 3D Example</Button>
              <Button onClick={() => setForm(formFromInputs(EXAMPLE_LASER))}>Load Laser Example</Button>
              <Button onClick={() => setForm((prev) => formFromInputs(clearInputs(inputsFromForm(prev))))}>Clear</Button>
            </div>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0 space-y-6">
            <Card title="Job" description="What you're making and how it runs on the machine.">
              <div className="space-y-4">
                <FieldGrid>
                  <Segmented legend="Job type" options={JOB_TYPES} value={form.jobType} onChange={set("jobType")} />
                  <Segmented
                    legend="My time and material are for"
                    options={BATCH_MODES}
                    value={form.batchMode}
                    onChange={set("batchMode")}
                  />
                </FieldGrid>
                <FieldGrid cols={3}>
                  <TextField
                    label="Job / part name"
                    value={form.partName}
                    onChange={set("partName")}
                    placeholder={is3d ? "e.g. Custom keychain" : "e.g. Engraved tumbler"}
                  />
                  <NumberField label="Order quantity" suffix="units" step={1} min={1} value={form.orderQuantity} onChange={set("orderQuantity")} />
                  {isPlate ? (
                    <NumberField
                      label={`Units per ${batchWord}`}
                      suffix="units"
                      step={1}
                      min={1}
                      value={form.unitsPerBatch}
                      onChange={set("unitsPerBatch")}
                    />
                  ) : null}
                  <NumberField
                    label={`${is3d ? "Print" : "Engrave"} time, hours (${runScope})`}
                    suffix="hr"
                    step={1}
                    value={form.runHours}
                    onChange={set("runHours")}
                  />
                  <NumberField
                    label={`${is3d ? "Print" : "Engrave"} time, minutes (${runScope})`}
                    suffix="min"
                    step={1}
                    value={form.runMinutes}
                    onChange={set("runMinutes")}
                  />
                </FieldGrid>
              </div>
            </Card>

            <Card title="Materials & scrap" description={is3d ? "Filament plus any per-unit hardware." : "The blank you engrave plus any add-ons."}>
              <div className="space-y-4">
                <FieldGrid cols={3}>
                  {is3d ? (
                    <>
                      <NumberField label="Filament cost" prefix="$" suffix="/kg" step={0.5} value={form.filamentCostPerKg} onChange={set("filamentCostPerKg")} />
                      <NumberField label={`Filament used (${runScope})`} suffix="g" step={1} value={form.filamentGrams} onChange={set("filamentGrams")} />
                    </>
                  ) : (
                    <NumberField label="Blank cost" prefix="$" suffix="/unit" step={0.01} value={form.blankCostPerUnit} onChange={set("blankCostPerUnit")} />
                  )}
                  <NumberField
                    label={is3d ? "Hardware & inserts" : "Add-ons (inlays, hardware)"}
                    prefix="$"
                    suffix="/unit"
                    step={0.01}
                    value={form.hardwarePerUnit}
                    onChange={set("hardwarePerUnit")}
                    hint="Not affected by scrap."
                  />
                  <NumberField
                    label="Failure / scrap rate"
                    suffix="%"
                    step={1}
                    max={90}
                    value={form.scrapRatePct}
                    onChange={set("scrapRatePct")}
                    hint={is3d ? "Failed prints, purge and defects." : "Ruined or misaligned blanks."}
                  />
                </FieldGrid>
                <Toggle
                  label="Apply scrap rate to machine time too"
                  description="A failed run wastes machine hours, not just material."
                  checked={form.scrapAppliesToMachine}
                  onChange={set("scrapAppliesToMachine")}
                />
              </div>
            </Card>

            <Card title="Labor" description="Setup happens once per order; handling happens on every unit.">
              <FieldGrid cols={3}>
                <NumberField
                  label="Setup labor (per order)"
                  suffix="min"
                  step={1}
                  value={form.setupMinutesPerOrder}
                  onChange={set("setupMinutesPerOrder")}
                  hint={is3d ? "Slicing, file prep, bed prep." : "Artwork layout, focus, jig setup."}
                />
                <NumberField
                  label="Handling labor (per unit)"
                  suffix="min"
                  step={0.5}
                  value={form.handlingMinutesPerUnit}
                  onChange={set("handlingMinutesPerUnit")}
                  hint="Removal, cleanup, finishing, packing."
                />
                <NumberField label="Labor rate" prefix="$" suffix="/hr" step={0.5} value={form.laborRatePerHour} onChange={set("laborRatePerHour")} />
              </FieldGrid>
            </Card>

            <Card title="Packaging, shipping & payment fees" description="Shipping and flat payment fees are charged once per order.">
              <div className="space-y-4">
                <FieldGrid cols={3}>
                  <NumberField label="Packaging" prefix="$" suffix="/unit" step={0.01} value={form.packagingPerUnit} onChange={set("packagingPerUnit")} />
                  <NumberField
                    label="Shipping (per order)"
                    prefix="$"
                    step={0.01}
                    value={form.shippingPerOrder}
                    onChange={set("shippingPerOrder")}
                    hint="Leave 0 if the customer picks up."
                  />
                  <SelectField label="Payment fees" value={form.feePreset} options={FEE_OPTIONS} onChange={changeFeePreset} />
                </FieldGrid>
                {form.feePreset === "custom" ? (
                  <FieldGrid>
                    <NumberField label="Custom fee" suffix="% of sale" step={0.1} max={95} value={form.customFeePct} onChange={set("customFeePct")} />
                    <NumberField
                      label="Custom flat fee"
                      prefix="$"
                      suffix="/order"
                      step={0.01}
                      value={form.customFeeFlatPerOrder}
                      onChange={set("customFeeFlatPerOrder")}
                    />
                  </FieldGrid>
                ) : null}
                <Toggle
                  label="Pass shipping through at cost"
                  description="On: shipping is billed at cost and earns no margin. Off: shipping is marked up like any other cost."
                  checked={form.shippingPassThrough}
                  onChange={set("shippingPassThrough")}
                />
              </div>
            </Card>

            <Card title="Design & overhead" description="Spread one-time design work and monthly shop costs across the units they support.">
              <FieldGrid>
                <NumberField label="Design / artwork cost" prefix="$" step={1} value={form.designCost} onChange={set("designCost")} hint="Hours × rate, a file license, or prototypes." />
                <NumberField
                  label="Units to spread design over"
                  suffix="units"
                  step={1}
                  min={1}
                  value={form.designAmortizationUnits}
                  onChange={set("designAmortizationUnits")}
                  hint="For a one-off job, use the order quantity."
                />
                <NumberField
                  label="Monthly overhead"
                  prefix="$"
                  suffix="/mo"
                  step={1}
                  value={form.monthlyOverhead}
                  onChange={set("monthlyOverhead")}
                  hint="Rent, insurance, software, marketing."
                />
                <NumberField label="Units sold per month" suffix="units" step={1} value={form.monthlyUnits} onChange={set("monthlyUnits")} hint="0 skips overhead." />
              </FieldGrid>
            </Card>

            <Card
              title="Machine rate"
              description={
                <>
                  {quote.machineRate.manual ? (
                    <>Using your manual rate of {rate(quote.machineRate.ratePerHour)}/hr.</>
                  ) : (
                    <>
                      Capital + upkeep {rate(quote.machineRate.capitalPerHour)}/hr + electricity{" "}
                      {rate(quote.machineRate.electricityPerHour)}/hr, × {quote.machineRate.bufferFactor}x buffer ={" "}
                      <strong className="text-text">{rate(quote.machineRate.ratePerHour)}/hr</strong>. Depreciation is
                      counted once, in the capital rate.
                    </>
                  )}
                </>
              }
            >
              <div className="space-y-4">
                <Toggle label="I already know my hourly machine rate" checked={form.useManualMachineRate} onChange={set("useManualMachineRate")} />
                {form.useManualMachineRate ? (
                  <FieldGrid>
                    <NumberField label="Machine rate" prefix="$" suffix="/hr" step={0.01} value={form.manualMachineRate} onChange={set("manualMachineRate")} />
                  </FieldGrid>
                ) : (
                  <FieldGrid cols={3}>
                    <NumberField label="Purchase price" prefix="$" step={50} value={form.machinePurchaseCost} onChange={set("machinePurchaseCost")} hint="Including shipping and tax." />
                    <NumberField label="Upgrades & extras" prefix="$" step={10} value={form.machineUpfrontExtras} onChange={set("machineUpfrontExtras")} />
                    <NumberField label="Maintenance" prefix="$" suffix="/yr" step={5} value={form.machineAnnualMaintenance} onChange={set("machineAnnualMaintenance")} />
                    <NumberField label="Useful life" suffix="years" step={0.5} min={0.5} value={form.machineLifeYears} onChange={set("machineLifeYears")} />
                    <NumberField
                      label="Uptime"
                      suffix="% of 8,760 hr"
                      step={1}
                      min={1}
                      max={100}
                      value={form.machineUptimePct}
                      onChange={set("machineUptimePct")}
                      hint="Idle machines cost more per hour."
                    />
                    <NumberField label="Power draw" suffix="W" step={10} value={form.machinePowerWatts} onChange={set("machinePowerWatts")} />
                    <NumberField label="Electricity" prefix="$" suffix="/kWh" step={0.01} value={form.electricityPerKwh} onChange={set("electricityPerKwh")} />
                    <NumberField
                      label="Contingency buffer"
                      suffix="×"
                      step={0.05}
                      min={1}
                      value={form.machineBufferFactor}
                      onChange={set("machineBufferFactor")}
                      hint="1.0 = none. For surprises only, not depreciation."
                    />
                  </FieldGrid>
                )}
              </div>
            </Card>
          </div>

          <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
            <div ref={summaryRef}>
              <Card title="Your price" description={form.partName.trim() || "Untitled job"}>
                <QuoteSummary inputs={inputs} quote={quote} />
              </Card>
            </div>
            <Card title="Margin" description="Compare presets or set your own.">
              <MarginPicker presets={presets} marginValue={form.marginPct} onMarginChange={set("marginPct")} />
            </Card>
            <Card title="Print or save quote" description="Opens your browser's print dialog. Choose “Save as PDF” to keep a copy.">
              <div className="space-y-3">
                <Segmented legend="Sheet type" options={AUDIENCES} value={audience} onChange={setAudience} />
                <Button variant="primary" onClick={print} className="w-full">
                  Print / PDF Quote
                </Button>
              </div>
            </Card>
          </aside>

        </div>

        <div className="mx-auto max-w-7xl space-y-6 px-4 pb-6 sm:px-6">
          <Card title="Where the money goes" description="Each line's share of landed cost plus payment fees, per unit.">
            <div className="space-y-4">
              <CostShareBar lines={lines} />
              <CostShareTable lines={lines} quote={quote} />
            </div>
          </Card>

          <Card
            title="Bulk pricing tiers"
            description="Setup labor, shipping and flat fees are re-spread at each quantity, so unit prices fall as orders grow."
          >
            <div className="space-y-4">
              <FieldGrid>
                <NumberField label="Fundraiser margin" suffix="%" step={1} min={1} max={95} value={form.fundraiserMarginPct} onChange={set("fundraiserMarginPct")} />
                <NumberField
                  label="Wholesale / corporate margin"
                  suffix="%"
                  step={1}
                  min={1}
                  max={95}
                  value={form.wholesaleMarginPct}
                  onChange={set("wholesaleMarginPct")}
                />
              </FieldGrid>
              <BulkTiersTable tiers={tiers} />
            </div>
          </Card>
        </div>

        <div
          className={`fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.25)] backdrop-blur transition-transform lg:hidden ${
            summaryVisible ? "translate-y-full" : "translate-y-0"
          }`}
          aria-hidden={summaryVisible}
          data-testid="mobile-price-bar"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted">Suggested price per unit</p>
              <p className="font-display text-xl font-extrabold tabular-nums">{money(quote.unitPrice)}</p>
            </div>
            <p className="text-right text-xs text-muted">
              {quote.quantity} units · <span className="font-semibold text-text">{money(quote.orderTotal)}</span>
              <br />
              <span className="font-semibold text-success-ink">{money(quote.orderProfit)} profit</span>
            </p>
          </div>
        </div>
      </div>

      <QuoteSheet audience={audience} inputs={inputs} quote={quote} lines={lines} tiers={tiers} printedAt={printedAt} />
    </>
  );
}

function useInView(ref: RefObject<HTMLElement | null>): boolean {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? false), { threshold: 0.2 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}

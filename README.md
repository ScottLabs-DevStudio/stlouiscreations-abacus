# stlouiscreations-abacus

**Abacus by St. Louis Creations** is a free pilot pricing calculator for 3D printing and laser engraving jobs, built for `abacus.stlouiscreations.com`.

It is a static Next.js (App Router) app. All math runs in the browser. There is no auth, no database, no email gate, no checkout and no saved data, and it needs no environment variables or secrets.

## Features

- **3D Printing** and **Laser Engraving** job types
- **Single Part** or **Full Plate / Jig**: in plate mode, run time and filament are entered for the whole plate and divided by the units on it
- **Payment fees charged once per order**: Stripe (2.9% + $0.30), None, Etsy (6.5% transaction + 3% + $0.25 processing + $0.20 listing ≈ 9.5% + $0.45) or Custom
- **Per-order shipping** with a pass-through toggle
- **Failure / scrap rate** on material, with an optional toggle that applies it to machine time too
- **Split labor**: setup minutes per order and handling minutes per unit
- **Design amortization** and **monthly overhead** allocation
- **Machine rate calculator** with a 1.0x default buffer, or a manual rate
- **Margin presets** (50 / 60 / 70% plus custom), each showing equivalent and actual markup
- **Bulk tiers**: Retail, Fundraiser and Wholesale prices at 1, 5, 10, 25, 50, 100 and 250 units
- **Live cost-share bar and table**
- **Load 3D Example**, **Load Laser Example** and **Clear**
- **Print / PDF Quote** in two versions: a customer quote, or an internal cost sheet with the breakdown and profit

## Pricing model

All formulas live in [`lib/pricing.ts`](lib/pricing.ts) as pure functions. In the formulas below, `N` is the number of units per plate or jig (1 in single-part mode), `q` is the order quantity, `m` is the margin and `f` is the percentage fee.

| Line | Per unit |
|---|---|
| Material | 3D: `grams / 1000 × $/kg / N`. Laser: blank cost |
| Hardware / add-ons | entered per unit and not divided by `N` |
| Scrap | `material × scrap%`, plus `machine × scrap%` when the toggle is on |
| Machine | `(hours + minutes / 60) / N × machine rate` |
| Setup labor | `setup minutes / 60 × labor rate / q` |
| Handling labor | `handling minutes / 60 × labor rate` |
| Design | `design cost / units to spread over` |
| Overhead | `monthly overhead / units sold per month` (0 when units is 0) |
| Shipping | `shipping per order / q` |

**Machine rate** = `(capital + electricity) × buffer`, where capital per hour is `(purchase + extras + maintenance × life) / (8,760 × uptime × life)` and electricity per hour is `watts / 1000 × $/kWh`. Depreciation is counted once, in the capital term. The buffer is a separate contingency that defaults to 1.0x and cannot go below 1.0x. A manual rate is used as entered, with no buffer.

**Price**, with flat fee per unit `F = flat fee per order / q`:

- Shipping passed through: `(base + F + shipping × (1 − m)) / (1 − m − f)`. Margin is earned on the price minus shipping, and shipping still pays its share of the percentage fee.
- Shipping inside the margin: `(base + shipping + F) / (1 − m − f)`

The quoted unit price is that result rounded to the nearest cent. The order total is exactly `unit price in cents × q`, so a quote line always adds up. Fees, profit and the effective margin are all computed from that rounded revenue, so they stay within half a cent per unit of the target.

Margin is clamped to 1–95%. If `m + f` reaches 100%, the price is shown as unavailable. A job with no costs is priced at $0, with no fees.

**Markup**: equivalent markup is `m / (1 − m)`, so a 60% margin is a 150% markup. Actual markup is `profit / landed cost`, which comes out lower once fees and pass-through shipping apply.

Blank or invalid inputs fall back to a neutral value. Negative values count as 0 and the field shows a warning.

## Development

Requires Node 22.12 or later.

```bash
npm ci
npm run dev        # http://localhost:3000
npm run lint
npx tsc --noEmit
npm test           # Vitest unit tests for lib/
npm run build
```

CI (`.github/workflows/ci.yml`) runs the same checks on every pull request and on every push to `main`.

## Deploy

Import the repository into Vercel with the default Next.js settings. No environment variables are needed. Then point `abacus.stlouiscreations.com` at the project.

## Brand

The colors (Arch Cobalt `#2563EB`, Sunburst Gold `#F59E0B`) and typography (Plus Jakarta Sans for display text, Inter for body text) mirror stlouiscreations.com, and the logo is in `public/brand/logo.png`. The design tokens are in `app/globals.css`.

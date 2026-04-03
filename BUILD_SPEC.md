# Stable1099.com — Build Specification

> Established April 2, 2026.
> IRS Form 1099-DA response site. Coordinated build with Stable402.com and StableAudit.com.
> Stack & Sequence framework: `atlas_compliance/Stack_and_Sequence_Framework.md`
> Visual system: `atlas_compliance/Graphic_Standards.md`

---

## Mission

Stable1099.com is the stablecoin tax information reporting layer for businesses. It answers:
**"Did you report this stablecoin payment correctly to the IRS?"**

Where Stable402 handles the payment protocol, and StableAudit handles the compliance audit,
Stable1099 bridges the dual-taxation gap created when businesses use stablecoins operationally —
every payment triggers both a traditional 1099 obligation (NEC/MISC/W-2) and a 1099-DA
disposition event.

---

## Strategic Context

### Why Now

- **Form 1099-DA** is live: brokers reported gross proceeds for tax year 2025; cost-basis
  reporting begins for 2026 transactions
- **GENIUS Act** (S.1582) takes full effect January 18, 2027, with issuer reserve requirements,
  monthly audits, and enhanced reporting standards
- **$10,000 de minimis threshold** for qualifying stablecoins means many B2B transactions
  fall through broker reporting cracks, pushing the obligation onto the business itself
- **No incumbent owns this niche**: crypto tax tools serve investors; payroll platforms
  treat stablecoin as a feature; nobody bridges both 1099 obligations from the payer's side

### Triggered By

[The Stablecoin Tax Shift: Why Businesses Need a Compliance Roadmap Before 2027](https://www.cpapracticeadvisor.com/2026/04/02/the-stablecoin-tax-shift-why-businesses-need-a-compliance-roadmap-before-2027/180765/)
— Kelley A. Chartier, CPA, CPA Practice Advisor (April 2, 2026)

### Domain Selection Test

1. "1099" is the universal IRS information return identifier recognized by every US business
2. "Stable" + "1099" signals stablecoin-specific tax compliance — no existing site covers this exact niche
3. Target buyers: CFOs, controllers, CPA firms, treasury teams, and payroll platforms

---

## Developer Program Strategy

### Primary: Circle Developer Grants ($5K–$100K USDC)
- Build a **Circle Skills extension** (`stable1099/tax-compliance`) that adds tax classification
  to any USDC payment flow via Cursor, Claude Code, or any skills-compatible agent
- Emphasize Arc-chain integration for 2026 grant cycle
- See `CIRCLE_SKILLS_SPEC.md` for full extension specification

### Secondary: Coinbase CDP Builder Grants ($3K)
- Position as "compliance middleware for AgentKit" — when AI agents pay via x402,
  Stable1099 ensures proper tax reporting
- Submit to next seasonal cohort

### Tertiary: Cloudflare for Startups ($5K–$250K credits)
- Deploy on Cloudflare Pages; tax engine runs on Workers for real-time classification
- Apply to bootstrapped tier immediately

---

## Site Architecture

### Stack

- **Framework:** Astro 6 + React
- **Output:** Static site generation
- **Deployment:** Cloudflare Pages
- **Fonts:** Inter + IBM Plex Mono (Google Fonts)
- **Design system:** Atlas visual system (`atlas-visual-system.ts`)
- **Interactive:** React islands with `client:visible` / `client:load`

### Directory Structure

```
stable1099.com/
├── astro.config.mjs
├── package.json
├── tsconfig.json
├── BUILD_SPEC.md                         ← this document
├── CIRCLE_SKILLS_SPEC.md                 ← Circle Skills extension spec
├── public/
│   └── styles/
│       └── global.css
└── src/
    ├── layouts/
    │   └── Base.astro
    ├── components/
    │   ├── NetworkBar.astro
    │   ├── PrimaryNav.astro
    │   ├── NetworkFooter.astro
    │   ├── data/
    │   │   └── tax-engine.ts             ← core classification + cost-basis engine
    │   ├── simulator/
    │   │   └── TaxSimulator.tsx          ← interactive SVG chart component
    │   └── engine/                       ← (future) full compliance engine UI
    └── pages/
        ├── index.astro                   ← home page with embedded simulator
        └── simulator.astro               ← dedicated simulator page
```

### Pages

| Route | Purpose |
|-------|---------|
| `/` | Landing page: hero, embedded simulator, problem statement, stats, timeline, ecosystem fit |
| `/simulator` | Full-page interactive Tax Simulator with input panel and SVG visualization |
| `/forms` | (Planned) Reference guide to all IRS forms triggered by stablecoin transactions |
| `/timeline` | (Planned) Interactive regulatory timeline (1099-DA → cost basis → GENIUS Act) |

---

## Core Components

### Tax Classification Engine (`tax-engine.ts`)

Pure TypeScript module with zero dependencies. Exports:

- `analyzePayment(scenario)` → full tax analysis: forms, cost basis (4 methods), de minimis, warnings
- `classifyForms(scenario)` → which IRS forms are triggered and why
- `computeCostBasis(scenario, method)` → lot-level gain/loss under FIFO/LIFO/HIFO/Specific ID
- `computeDeMinimis(scenario)` → threshold proximity for $10K stablecoin and $600 PDAP

Demo data included: 4 USDC lots at different acquisition dates/prices, 3 preset scenarios
(contractor $5K, vendor $12K over threshold, treasury $25K rebalance).

### Tax Simulator (`TaxSimulator.tsx`)

Interactive React island following the atlas SVG chart pattern:

- **Input panel** (HTML): transaction type selector, stablecoin picker, amount, recipient,
  YTD proceeds, W-9 toggle, accounting method radio buttons
- **Preset buttons**: one-click load of demo scenarios
- **SVG visualization**:
  - Form cards showing which 1099s are triggered (color-coded by filing status)
  - Hover tooltips with reason and notes for each form
  - Cost-basis comparison bars (4 methods side-by-side, selected method highlighted)
  - De minimis gauge with color ramp (green → amber → pink)
  - Warning strip for compliance alerts

---

## Ecosystem Integration

| Atlas Property | Relationship |
|---------------|-------------|
| StableKYC.com | KYC feeds W-9/TIN validation for 1099 recipients |
| StableVASP.com | VASP classification determines if counterparty is a reporting broker |
| Stable402.com | x402 payment events become transactions Stable1099 must report |
| StableAudit.com | Cost-basis audit trails feed the compliance audit framework |
| StableCharter.com | GENIUS Act charter compliance requires reserve accounting |
| StableHQLA.com | HQLA reserve movements are taxable events to capture |

---

## Deployment

```bash
npm run build && wrangler pages deploy dist --project-name stable1099-com
```

---

## Sources

- [CPA Practice Advisor — Stablecoin Tax Shift](https://www.cpapracticeadvisor.com/2026/04/02/the-stablecoin-tax-shift-why-businesses-need-a-compliance-roadmap-before-2027/180765/)
- [IRS Form 1099-DA Instructions (2025)](https://www.irs.gov/instructions/i1099da)
- [IRS De Minimis Rules for Stablecoins](https://www.irs.gov/about-irs/corrections-to-the-2025-instructions-for-form-1099-da-de-minimis-rules-for-reporting-certain-sales-of-digital-assets-and-optional-reporting-methods)
- [GENIUS Act — S.1582](https://www.congress.gov/bill/119th-congress/senate-bill/1582/text)
- [Circle Skills](https://blockeden.xyz/blog/2026/03/15/circle-skills-open-source-ai-developer-tools-stablecoin-usdc-cursor-claude-code/)
- [Stripe Stablecoin Payments](https://docs.stripe.com/payments/stablecoin-payments)

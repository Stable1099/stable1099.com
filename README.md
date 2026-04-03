# Stable1099

**IRS tax compliance for stablecoin business payments.**

Every stablecoin payment triggers a dual reporting obligation: a traditional 1099 (NEC, MISC, or W-2) on the payment side, plus a 1099-DA digital asset disposition on the asset side. Stable1099 is an interactive reference and compliance engine that helps businesses, CPAs, and developers navigate this gap.

Live at [stable1099.com](https://stable1099.com)

## What's here

- **Tax Simulator** — interactive tool that classifies IRS forms, compares cost-basis methods (FIFO/LIFO/HIFO/Specific ID), and monitors de minimis thresholds for any stablecoin payment scenario
- **Compliance Timeline** — visual SVG timeline of IRS milestones from 2025 transition rules through 2027 full enforcement
- **Forms Reference** — deep-dive on 1099-DA, 1099-NEC, 1099-MISC, and W-2 obligations with a transaction-type matrix
- **Circle Skills Extension** (Phase 2) — AI skill package that plugs tax classification directly into Circle developer workflows

## Circle Skills integration

Stable1099 includes a [Circle Skills](https://github.com/circlefin/skills)-compatible extension under `plugins/stable1099/`. When installed alongside Circle's core skills, it adds a pre-payment tax compliance layer to any USDC payment flow:

```bash
# Install Circle's core skills
npx skills add circlefin/skills

# Install Stable1099 tax compliance skills
npx skills add stable1099/stable1099.com
```

Skills included:

| Skill | Purpose |
|-------|---------|
| `classify-payment` | Determine which IRS forms a stablecoin payment triggers |
| `track-cost-basis` | FIFO/LIFO/HIFO/Specific ID lot tracking for 1099-DA |
| `monitor-de-minimis` | Track $10K qualifying stablecoin and $600 PDAP thresholds |
| `generate-1099` | Produce structured 1099-DA/NEC data for e-filing |
| `audit-trail` | Link on-chain tx hash to tax obligation record |

## Tech stack

- [Astro](https://astro.build) 6 with React islands
- Pure SVG interactive components (no charting libraries)
- Cloudflare Pages deployment via Wrangler
- TypeScript tax classification engine

## Development

```bash
npm install
npm run dev        # local dev server
npm run build      # production build
npm run deploy     # build + deploy to Cloudflare Pages
```

## Regulatory references

- IRS Form 1099-DA (digital asset proceeds) — effective 2025, cost-basis reporting 2026
- GENIUS Act (S.1582) — signed July 2025, effective January 2027
- De minimis thresholds: $10,000 qualifying stablecoin, $600 PDAP

## Part of StablecoinAtlas

Stable1099 is a property of the [StablecoinAtlas](https://stable402.com) ecosystem, covering the tax compliance layer for stablecoin business infrastructure.

## License

Apache 2.0

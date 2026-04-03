---
name: track-cost-basis
description: "Compute cost basis and gain/loss for stablecoin dispositions under FIFO, LIFO, HIFO, and Specific ID accounting methods. Maintains a lot inventory for USDC and other qualifying stablecoins, tracks holding periods (short-term vs long-term), and produces the data needed for IRS Form 1099-DA Box 1b/1e fields. Triggers on: cost basis, gain loss, FIFO, LIFO, HIFO, specific ID, lot tracking, holding period, acquisition cost, disposition, stablecoin lots, accounting method, 1099-DA cost basis, tax lot."
---

## Overview

Every stablecoin disposition — whether a contractor payment, vendor invoice, or treasury rebalance — requires cost-basis computation under IRS property rules. Even though USDC targets a $1.00 peg, acquisition prices vary slightly (e.g., $0.9998 vs $1.0003), and these micro-differences create reportable gain or loss at scale.

This skill manages a lot inventory, applies the business's chosen accounting method, and outputs the cost-basis data required for 1099-DA reporting.

## Prerequisites / Setup

### Dependencies

```bash
npx skills add stable1099/stable1099.com
```

### Lot Inventory Initialization

Before computing cost basis, the lot inventory must be populated with the business's USDC acquisition history. Each lot records:

```typescript
interface Lot {
  id: string;           // Unique lot identifier
  coin: string;         // 'USDC', 'USDT', etc.
  units: number;        // Quantity acquired
  costPerUnit: number;  // Acquisition price per unit (USD)
  acquiredAt: string;   // ISO 8601 date
  source: string;       // 'circle_mint', 'exchange_purchase', 'payment_received', etc.
  chain?: string;       // 'ethereum', 'base', 'solana', etc.
  txHash?: string;      // On-chain acquisition transaction
}
```

**Common acquisition sources:**

| Source | Typical Cost | Notes |
|--------|-------------|-------|
| Circle mint (1:1 via API) | $1.0000 | Direct USDC issuance |
| Exchange purchase | $0.9995–$1.0005 | Market price at fill |
| Payment received | Fair market value at receipt | Income event — basis = FMV |
| CCTP bridge arrival | Carries over from source lot | Same-owner transfer preserves basis |

## Core Concepts

### Accounting Methods

| Method | Selects Lots By | Tax Impact |
|--------|----------------|------------|
| **FIFO** (First In, First Out) | Oldest lots first | Default; most conservative |
| **LIFO** (Last In, First Out) | Newest lots first | May reduce gain if recent lots cost more |
| **HIFO** (Highest In, First Out) | Highest cost-per-unit first | Minimizes taxable gain |
| **Specific ID** | Caller selects lots | Maximum control; requires lot-level tracking |

**IRS requirement:** The accounting method must be applied consistently across all wallets and platforms for the entire tax year. Do not switch methods mid-year without documenting the change and consulting a tax advisor.

### Holding Period

| Duration | Classification | Tax Rate |
|----------|---------------|----------|
| <= 1 year | Short-term | Ordinary income rates |
| > 1 year | Long-term | Preferential capital gains rates |

For stablecoins, most business dispositions are short-term because USDC is typically acquired and spent within weeks. But lots held over a year for treasury reserves qualify for long-term treatment.

### 1099-DA Field Mapping

| Computation Output | 1099-DA Field |
|-------------------|---------------|
| `totalProceeds` | Box 1a — Gross proceeds |
| `totalCostBasis` | Box 1b — Cost or other basis |
| `gainLoss` | Box 1e — Gain or loss |
| `holdingPeriod` | Box 5 — Long-term / Short-term |
| Lot acquisition dates | Box 1c — Date acquired |
| Disposition date | Box 1d — Date of disposition |

## Implementation Patterns

### Initialize Lots

```typescript
import { initializeLots } from 'stable1099/tax-compliance';

initializeLots([
  {
    id: 'lot-001',
    coin: 'USDC',
    units: 10000,
    costPerUnit: 1.0000,
    acquiredAt: '2025-11-15T10:00:00Z',
    source: 'circle_mint',
    chain: 'ethereum',
  },
  {
    id: 'lot-002',
    coin: 'USDC',
    units: 25000,
    costPerUnit: 0.9998,
    acquiredAt: '2026-01-08T14:30:00Z',
    source: 'exchange_purchase',
    chain: 'base',
  },
  {
    id: 'lot-003',
    coin: 'USDC',
    units: 5000,
    costPerUnit: 1.0003,
    acquiredAt: '2026-03-01T09:15:00Z',
    source: 'payment_received',
    chain: 'ethereum',
  },
]);
```

### Compute Cost Basis

```typescript
import { computeCostBasis } from 'stable1099/tax-compliance';

const result = computeCostBasis(5000, 'FIFO');

// result => {
//   method: 'FIFO',
//   totalProceeds: 5000.00,
//   totalCostBasis: 5000.00,    // 5000 units × $1.0000 from lot-001
//   gainLoss: 0.00,
//   holdingPeriod: 'short',     // acquired 2025-11-15, disposed today
//   lotsUsed: [
//     { lotId: 'lot-001', units: 5000, costBasis: 5000.00, holdingPeriod: 'short' }
//   ]
// }
```

### Compare Methods

```typescript
import { computeCostBasis } from 'stable1099/tax-compliance';

const methods = ['FIFO', 'LIFO', 'HIFO'] as const;
const comparison = methods.map(method => ({
  method,
  ...computeCostBasis(15000, method),
}));

// Shows gain/loss difference across methods for the same disposal
// Useful for tax planning — present to user before they choose
```

### Cross-Chain Lot Tracking

When USDC is bridged via CCTP, the lots carry over with their original cost basis:

```typescript
import { bridgeLots } from 'stable1099/tax-compliance';

// After a CCTP bridge from Ethereum to Base
bridgeLots({
  lotIds: ['lot-001'],
  fromChain: 'ethereum',
  toChain: 'base',
  bridgeTxHash: '0xabc...def',
});
// lot-001 now tracked on Base with original cost basis preserved
```

### Cost Basis Response Shape

```typescript
interface CostBasisResult {
  method: 'FIFO' | 'LIFO' | 'HIFO' | 'SPECIFIC_ID';
  totalProceeds: number;
  totalCostBasis: number;
  gainLoss: number;
  holdingPeriod: 'short' | 'long' | 'mixed';
  lotsUsed: Array<{
    lotId: string;
    units: number;
    costBasis: number;
    costPerUnit: number;
    acquiredAt: string;
    holdingPeriod: 'short' | 'long';
  }>;
  remainingLots: Array<{
    lotId: string;
    remainingUnits: number;
  }>;
}
```

## Rules

### Security Rules

- NEVER expose lot inventory details (acquisition prices, dates, quantities) in logs or console output in production. This is sensitive financial data.
- NEVER allow mid-year accounting method switches without explicit user acknowledgment and documentation.
- ALWAYS validate that sufficient lot inventory exists before computing — if lots are exhausted, warn that cost basis cannot be determined (zero-basis fallback overstates gain).
- ALWAYS preserve lot provenance across CCTP bridges — a bridge is not a disposition.

### Best Practices

- ALWAYS initialize lots from the business's complete acquisition history before computing. Partial lot data produces incorrect basis.
- ALWAYS present a method comparison to the user when they haven't chosen an accounting method — show FIFO, LIFO, and HIFO side-by-side.
- ALWAYS round to 2 decimal places for USD amounts in output, but maintain full precision internally.
- ALWAYS track the `source` field — lots from `payment_received` have basis equal to fair market value at receipt, which may differ from $1.00.
- For Specific ID method, require the user to explicitly select which lots to dispose.

## Alternatives

- Use `classify-payment` skill first to determine whether a 1099-DA disposition is triggered at all.
- Use `monitor-de-minimis` skill to check whether the transaction falls under the $10K optional reporting threshold.
- Use `generate-1099` skill to produce the 1099-DA filing data from the cost-basis result.

## Reference Links

- [IRS Form 1099-DA Instructions — Cost Basis Reporting](https://www.irs.gov/instructions/i1099da)
- [IRS Publication 544 — Sales and Other Dispositions of Assets](https://www.irs.gov/publications/p544)
- [IRS Notice 2024-56 — Cost Basis for Digital Assets](https://www.irs.gov/irb/2024-44_IRB#NOT-2024-56)
- [Stable1099 Interactive Simulator](https://stable1099.com/simulator)

---

DISCLAIMER: This skill provides cost-basis computation guidance based on published IRS rules as of 2026. It is not tax advice. Consult a qualified CPA or tax attorney for filing decisions. Output may contain errors. See the repository [README](https://github.com/Stable1099/stable1099.com) for full terms.

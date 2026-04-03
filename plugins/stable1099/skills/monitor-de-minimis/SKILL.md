---
name: monitor-de-minimis
description: "Monitor IRS de minimis thresholds for stablecoin transactions. Tracks the $10,000 qualifying stablecoin optional reporting threshold and the $600 Processor of Digital Asset Payments (PDAP) threshold per counterparty per tax year. Warns when a transaction will exceed a threshold, triggering full 1099-DA reporting for all transactions that year. Triggers on: de minimis, threshold, $10000, $10K, qualifying stablecoin, PDAP, $600, optional reporting, aggregate proceeds, annual threshold, stablecoin reporting."
---

## Overview

The IRS provides optional reporting methods that allow brokers to skip 1099-DA reporting for qualifying stablecoin transactions below certain thresholds. Once a threshold is exceeded for a given customer/counterparty in a tax year, **full reporting is required for ALL transactions that year** — not just the ones above the threshold.

This skill tracks cumulative proceeds per counterparty and warns before a transaction pushes the total past a threshold, giving the business a chance to plan accordingly.

## Prerequisites / Setup

```bash
npx skills add stable1099/stable1099.com
```

### Required Context

For each transaction, provide:

1. **Counterparty ID** — recipient address, TIN, or internal ID
2. **Transaction amount** in USD equivalent
3. **Tax year** — defaults to current year
4. **Stablecoin** — must be a qualifying stablecoin (USDC, USDT, USDP, USDG, PYUSD)

## Core Concepts

### Two Thresholds

| Threshold | Amount | Applies To | Effect When Exceeded |
|-----------|--------|------------|---------------------|
| **Qualifying Stablecoin** | $10,000/year | Per customer, aggregate gross proceeds | Broker using optional method must file 1099-DA for ALL qualifying stablecoin sales that year |
| **PDAP** | $600/year | Per payee, Processor of Digital Asset Payments | PDAP must file 1099-DA for all transactions with that payee |

### Qualifying Stablecoins

The IRS defines qualifying stablecoins as those designed to track the value of a single fiat currency and that have maintained their peg within specified bounds. As of 2026, the recognized qualifying stablecoins are:

- **USDC** (Circle)
- **USDT** (Tether)
- **USDP** (Paxos)
- **USDG** (Paxos/Global Dollar)
- **PYUSD** (PayPal)

Non-qualifying digital assets (BTC, ETH, etc.) do not benefit from de minimis thresholds.

### The Cliff Effect

De minimis thresholds work as a **cliff**, not a deduction:

- At $9,999 YTD: Optional method applies — no 1099-DA reporting required
- At $10,001 YTD: Full reporting required **retroactively for all transactions that year**

This means the $10,001st dollar doesn't just require reporting for itself — it triggers reporting for the previous $9,999 too. This is why monitoring is critical.

## Implementation Patterns

### Check Before Payment

```typescript
import { checkDeMinimis } from 'stable1099/tax-compliance';

const status = checkDeMinimis({
  counterpartyId: 'vendor-042',
  currentYtdProceeds: 8500,
  transactionAmount: 2000,
  coin: 'USDC',
  taxYear: 2026,
});

// status => {
//   qualifyingStablecoin: {
//     threshold: 10000,
//     ytdBefore: 8500,
//     ytdAfter: 10500,
//     exceeded: true,
//     remainingBeforeThreshold: 0,
//     warning: 'This transaction exceeds the $10,000 qualifying stablecoin threshold.
//               Full 1099-DA reporting will be required for ALL transactions this year.'
//   },
//   pdap: {
//     threshold: 600,
//     ytdBefore: 8500,
//     ytdAfter: 10500,
//     exceeded: true,
//     remainingBeforeThreshold: 0,
//     warning: null  // Already exceeded earlier
//   },
//   actionRequired: true,
//   recommendation: 'Proceed with awareness that full annual reporting is now required.'
// }
```

### Threshold Status Check (No New Transaction)

```typescript
import { getThresholdStatus } from 'stable1099/tax-compliance';

const status = getThresholdStatus({
  counterpartyId: 'vendor-042',
  taxYear: 2026,
});

// Returns current YTD position without adding a new transaction
// Useful for dashboards and planning
```

### Pre-Payment Hook with Circle Skills

```typescript
import { checkDeMinimis } from 'stable1099/tax-compliance';

async function sendUSDCPayment(params: CirclePaymentParams) {
  const deMinimis = checkDeMinimis({
    counterpartyId: params.recipientAddress,
    currentYtdProceeds: params.metadata.ytdProceeds,
    transactionAmount: params.amount,
    coin: 'USDC',
    taxYear: new Date().getFullYear(),
  });

  if (deMinimis.actionRequired) {
    // Surface warning to developer/user before executing
    console.warn(`[Stable1099] ${deMinimis.qualifyingStablecoin.warning}`);
  }

  // Proceed with payment
  const result = await circle.payments.send(params);

  return { ...result, deMinimisStatus: deMinimis };
}
```

### De Minimis Response Shape

```typescript
interface DeMinimisStatus {
  qualifyingStablecoin: {
    threshold: number;          // 10000
    ytdBefore: number;          // YTD proceeds before this tx
    ytdAfter: number;           // YTD proceeds after this tx
    exceeded: boolean;          // true if ytdAfter > threshold
    remainingBeforeThreshold: number; // max(0, threshold - ytdAfter)
    warning: string | null;
  };
  pdap: {
    threshold: number;          // 600
    ytdBefore: number;
    ytdAfter: number;
    exceeded: boolean;
    remainingBeforeThreshold: number;
    warning: string | null;
  };
  actionRequired: boolean;      // true if ANY threshold newly exceeded by this tx
  recommendation: string;
}
```

## Rules

### Security Rules

- NEVER suppress or hide threshold warnings. The developer/user must always see when a threshold is about to be exceeded.
- NEVER allow a transaction to proceed without de minimis check if the business is using the optional reporting method.
- ALWAYS track per-counterparty, per-year — thresholds are not global aggregates.

### Best Practices

- ALWAYS check de minimis BEFORE executing the payment, not after. Once the transaction is on-chain, the threshold is exceeded and the cliff effect applies.
- ALWAYS surface the "cliff effect" clearly — explain that exceeding the threshold triggers retroactive reporting, not just reporting for the current transaction.
- ALWAYS verify the stablecoin is on the qualifying list before applying the $10K threshold. Non-qualifying digital assets have no de minimis.
- ALWAYS reset YTD tracking at the start of each tax year (January 1).
- When a business is approaching the threshold, present options: split the payment across tax years, use a different payment method, or proceed with awareness of full reporting.

## Alternatives

- Use `classify-payment` skill to determine overall form obligations before checking thresholds.
- Use `track-cost-basis` skill to compute the actual gain/loss that will be reported if full 1099-DA filing is triggered.
- Use `generate-1099` skill to produce the 1099-DA filing data when thresholds are exceeded.

## Reference Links

- [IRS De Minimis Rules for Digital Assets](https://www.irs.gov/about-irs/corrections-to-the-2025-instructions-for-form-1099-da-de-minimis-rules-for-reporting-certain-sales-of-digital-assets-and-optional-reporting-methods)
- [IRS Form 1099-DA Instructions](https://www.irs.gov/instructions/i1099da)
- [Stable1099 Interactive Simulator](https://stable1099.com/simulator)

---

DISCLAIMER: This skill provides de minimis threshold monitoring based on published IRS rules as of 2026. It is not tax advice. Consult a qualified CPA or tax attorney for filing decisions. Output may contain errors. See the repository [README](https://github.com/Stable1099/stable1099.com) for full terms.

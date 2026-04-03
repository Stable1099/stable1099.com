# De Minimis Threshold Rules Reference

## IRS Regulatory Basis

The de minimis thresholds for qualifying stablecoin transactions were established in the 2025 Instructions for Form 1099-DA, with corrections issued by the IRS clarifying the optional reporting methods.

## Qualifying Stablecoin Definition

Per IRS guidance, a "qualifying stablecoin" is a digital asset that:
1. Is designed to track the value of a single government-issued fiat currency on a 1:1 basis
2. Has rights or protections supporting that tracking
3. Was actually used as a medium of exchange, not held for speculative gain

As of 2026, the IRS has recognized: USDC, USDT, USDP, USDG, PYUSD.

## $10,000 Threshold — Optional Reporting Method

**Who it applies to:** Brokers using the optional aggregate reporting method.

**How it works:**
- Track aggregate gross proceeds per customer per tax year
- If aggregate stays at or below $10,000: broker may skip individual 1099-DA reporting for qualifying stablecoin sales
- If aggregate exceeds $10,000: broker must file 1099-DA for ALL qualifying stablecoin transactions that year (retroactive)

**Cliff behavior:**
```
YTD Proceeds    Required Reporting
-----------     ------------------
$0 – $10,000    None (optional method applies)
$10,000.01+     ALL transactions for the year
```

## $600 Threshold — PDAP

**Who it applies to:** Processors of Digital Asset Payments (PDAPs).

**How it works:**
- Track aggregate payments per payee per tax year
- If aggregate stays at or below $600: PDAP may skip 1099-DA reporting
- If aggregate exceeds $600: PDAP must file 1099-DA for all transactions with that payee

## Monitoring Logic

```typescript
interface ThresholdCheck {
  counterpartyId: string;
  currentYtdProceeds: number;
  transactionAmount: number;
  coin: string;
  taxYear: number;
}

function checkThresholds(input: ThresholdCheck) {
  const ytdAfter = input.currentYtdProceeds + input.transactionAmount;

  const qsThreshold = 10000;
  const pdapThreshold = 600;

  const qsExceededBefore = input.currentYtdProceeds > qsThreshold;
  const qsExceededAfter = ytdAfter > qsThreshold;
  const qsNewlyExceeded = !qsExceededBefore && qsExceededAfter;

  const pdapExceededBefore = input.currentYtdProceeds > pdapThreshold;
  const pdapExceededAfter = ytdAfter > pdapThreshold;
  const pdapNewlyExceeded = !pdapExceededBefore && pdapExceededAfter;

  return {
    qualifyingStablecoin: {
      threshold: qsThreshold,
      ytdBefore: input.currentYtdProceeds,
      ytdAfter,
      exceeded: qsExceededAfter,
      newlyExceeded: qsNewlyExceeded,
      remaining: Math.max(0, qsThreshold - ytdAfter),
    },
    pdap: {
      threshold: pdapThreshold,
      ytdBefore: input.currentYtdProceeds,
      ytdAfter,
      exceeded: pdapExceededAfter,
      newlyExceeded: pdapNewlyExceeded,
      remaining: Math.max(0, pdapThreshold - ytdAfter),
    },
    actionRequired: qsNewlyExceeded || pdapNewlyExceeded,
  };
}
```

## Warning Messages

When a threshold is **newly exceeded** (not previously exceeded):

```
⚠️ QUALIFYING STABLECOIN THRESHOLD EXCEEDED
This transaction brings YTD proceeds to ${{ytdAfter}} for counterparty {{id}},
exceeding the $10,000 qualifying stablecoin threshold.

Impact: Full 1099-DA reporting is now required for ALL qualifying stablecoin
transactions with this counterparty for tax year {{year}} — including
transactions already completed earlier this year.
```

When approaching threshold (within 20%):

```
ℹ️ APPROACHING THRESHOLD
YTD proceeds: ${{ytdBefore}} → ${{ytdAfter}} (threshold: $10,000)
Remaining before threshold: ${{remaining}}
Consider: timing, payment splitting across tax years, or preparing for full reporting.
```

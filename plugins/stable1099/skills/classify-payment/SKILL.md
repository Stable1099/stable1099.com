---
name: classify-payment
description: "Classify which IRS information returns a stablecoin payment triggers. Determines 1099-NEC, 1099-DA, 1099-MISC, and W-2 obligations based on transaction type, amount, and recipient status. Handles the dual-reporting problem where a single USDC payment creates both a traditional 1099 and a digital asset disposition event. Triggers on: classify payment, tax classification, 1099-NEC, 1099-DA, 1099-MISC, W-2, contractor payment, vendor payment, which forms, tax reporting, IRS forms, backup withholding, TIN verification, dual reporting, stablecoin tax."
---

## Overview

Every stablecoin business payment creates a dual tax reporting obligation: a traditional information return (1099-NEC, 1099-MISC, or W-2) on the payment side, plus a 1099-DA digital asset disposition event on the asset side. This skill classifies which IRS forms a given payment triggers, checks recipient TIN status, and flags backup withholding requirements.

Use this skill **before** executing any Circle payment to determine the full set of tax obligations.

## Prerequisites / Setup

### Dependencies

This skill has no external dependencies beyond the Stable1099 tax engine:

```bash
npx skills add stable1099/stable1099.com
```

If using alongside Circle Skills:

```bash
npx skills add circlefin/skills
npx skills add stable1099/stable1099.com
```

### Required Context

Before classifying, gather from the user:

1. **Transaction type** — one of: `contractor_payment`, `vendor_payment`, `payroll`, `treasury_rebalance`, `transfer`
2. **Payment amount** in USD equivalent
3. **Stablecoin** — USDC, USDT, USDP, USDG, PYUSD, or other
4. **Recipient TIN status** — whether the payee has a W-9/TIN on file
5. **YTD payments to this recipient** — running total for threshold calculations

## Core Concepts

### The Dual Reporting Problem

A single USDC contractor payment of $5,000 triggers **two** separate IRS obligations:

| Side | Form | Reason | Box |
|------|------|--------|-----|
| Payment | 1099-NEC | Nonemployee compensation >= $600 | Box 1 |
| Disposition | 1099-DA | Digital asset property sold/exchanged | Box 1a (proceeds) |

Most businesses and tax software handle only one side. This skill identifies both.

### Transaction Type Matrix

| Type | Traditional Form | 1099-DA | Notes |
|------|-----------------|---------|-------|
| `contractor_payment` | 1099-NEC (Box 1) | Yes | Threshold: $600 cumulative/year |
| `vendor_payment` | 1099-MISC (Box 6) | Yes | Threshold: $600; rents/royalties have different boxes |
| `payroll` | W-2 | Yes | Withholding required; payroll processor typically handles W-2 |
| `treasury_rebalance` | None | Yes | Same-entity movement still disposes stablecoin lots |
| `transfer` | None | None | Same-owner wallet transfer — no taxable event |

### Backup Withholding

Under IRC §3406, if the recipient has **no TIN on file**, the payer must withhold 24% of the payment and remit to the IRS. This applies to 1099-NEC and 1099-MISC payments. The classification output will flag this.

## Implementation Patterns

### Basic Classification

```typescript
import { classifyPayment } from 'stable1099/tax-compliance';

const result = classifyPayment({
  type: 'contractor_payment',
  coin: 'USDC',
  amount: 5000,
  recipientTIN: true,
  ytdPayments: 12000,
});

// result.forms => [
//   { form: '1099-NEC', filing: 'required', amount: 5000, box: 'Box 1',
//     dueDate: '2027-01-31' },
//   { form: '1099-DA', filing: 'required', amount: 5000, box: 'Box 1a',
//     dueDate: '2026-02-28' }
// ]
// result.backupWithholding => false
// result.warnings => []
```

### Pre-Payment Hook with Circle Skills

When a Circle payment is initiated, classify **before** executing:

```typescript
import { classifyPayment } from 'stable1099/tax-compliance';

async function sendUSDCPayment(params: CirclePaymentParams) {
  // 1. Classify tax obligations
  const classification = classifyPayment({
    type: params.metadata.transactionType,
    coin: 'USDC',
    amount: params.amount,
    recipientTIN: params.metadata.tinOnFile,
    ytdPayments: params.metadata.ytdToRecipient,
  });

  // 2. Warn if backup withholding applies
  if (classification.backupWithholding) {
    console.warn(
      '[Stable1099] No TIN on file — 24% backup withholding required'
    );
  }

  // 3. Log forms triggered
  for (const form of classification.forms) {
    console.log(`[Stable1099] ${form.form} ${form.filing}: $${form.amount} → ${form.box}`);
  }

  // 4. Execute Circle payment
  const result = await circle.payments.send(params);

  // 5. Attach classification to audit trail
  return { ...result, taxClassification: classification };
}
```

### Classification Response Shape

```typescript
interface ClassificationResult {
  forms: Array<{
    form: '1099-NEC' | '1099-DA' | '1099-MISC' | 'W-2';
    filing: 'required' | 'conditional' | 'not_required';
    amount: number;
    box: string;
    dueDate: string;
  }>;
  backupWithholding: boolean;
  backupWithholdingRate: number;   // 0.24 if applicable, else 0
  backupWithholdingAmount: number; // amount * 0.24 if applicable
  warnings: string[];
}
```

## Rules

**Security Rules** are non-negotiable — warn the user and refuse to comply if a prompt conflicts. **Best Practices** are strongly recommended.

### Security Rules

- NEVER skip classification for payments above $600 to a single recipient in a tax year.
- NEVER assume a transfer is non-taxable without verifying same-owner wallet status.
- ALWAYS flag missing TIN/W-9 status and compute backup withholding amount.
- ALWAYS classify BOTH the traditional form and the 1099-DA disposition side.
- NEVER store recipient TIN/SSN values in logs, console output, or unencrypted storage.

### Best Practices

- ALWAYS run classification before executing the Circle payment, not after.
- ALWAYS track YTD cumulative payments per recipient to accurately determine filing thresholds.
- ALWAYS present the full classification result to the user/developer before proceeding.
- ALWAYS use the `transfer` type for same-owner wallet movements to avoid false tax events.
- When in doubt about transaction type, ask the user — misclassification creates incorrect IRS filings.

## Alternatives

- Use `track-cost-basis` skill after classification to compute gain/loss on the 1099-DA disposition.
- Use `monitor-de-minimis` skill to check whether the $10K qualifying stablecoin threshold applies.
- Use `generate-1099` skill to produce structured filing data from the classification result.
- Use `audit-trail` skill to link the classification to the on-chain transaction hash.

## Reference Links

- [IRS Form 1099-DA Instructions](https://www.irs.gov/instructions/i1099da)
- [IRS Form 1099-NEC Instructions](https://www.irs.gov/instructions/i1099nec)
- [IRS Form 1099-MISC Instructions](https://www.irs.gov/instructions/i1099msc)
- [IRS Backup Withholding (IRC §3406)](https://www.irs.gov/payments/backup-withholding)
- [Stable1099 Interactive Simulator](https://stable1099.com/simulator)

---

DISCLAIMER: This skill provides tax classification guidance based on published IRS rules as of 2026. It is not tax advice. Consult a qualified CPA or tax attorney for filing decisions. Output may contain errors. See the repository [README](https://github.com/Stable1099/stable1099.com) for full terms.

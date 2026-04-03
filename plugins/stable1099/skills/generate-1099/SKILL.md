---
name: generate-1099
description: "Generate structured IRS 1099-DA and 1099-NEC data objects ready for e-filing or export. Takes classification and cost-basis results and produces field-level data matching IRS form schemas. Supports JSON, CSV, and IRS FIRE XML output formats. Handles batch generation for multiple recipients and correction/amendment flows. Triggers on: generate 1099, 1099 data, e-file, FIRE system, XML, filing data, 1099-DA output, 1099-NEC output, tax filing, batch 1099, correction, amendment, form generation, export 1099."
---

## Overview

After classifying a payment and computing cost basis, this skill generates the structured data objects that map directly to IRS form fields. The output can be exported as JSON (for API integrations), CSV (for spreadsheet review), or IRS FIRE-system XML (for electronic filing).

This is the final data-preparation step before actual IRS submission.

## Prerequisites / Setup

```bash
npx skills add stable1099/stable1099.com
```

### Upstream Skills

This skill consumes output from:

1. `classify-payment` — determines which forms are required
2. `track-cost-basis` — provides gain/loss and lot details for 1099-DA

Run those skills first, then pass their results to `generate-1099`.

### Required Payer Information

The IRS requires payer (filer) information on every 1099:

```typescript
interface PayerInfo {
  name: string;              // Business legal name
  tin: string;               // EIN or SSN (encrypted at rest)
  address: {
    street: string;
    city: string;
    state: string;
    zip: string;
  };
  phone?: string;
}
```

## Core Concepts

### 1099-DA Field Map

| Field | IRS Box | Source |
|-------|---------|--------|
| Broker name/TIN | Filer section | Payer info |
| Customer name/TIN | Recipient section | Payee W-9 |
| Digital asset description | Box 1 | e.g., "500 USDC" |
| Gross proceeds | Box 1a | `costBasisResult.totalProceeds` |
| Cost or other basis | Box 1b | `costBasisResult.totalCostBasis` |
| Date acquired | Box 1c | Lot acquisition date(s) |
| Date of sale/disposition | Box 1d | Transaction timestamp |
| Gain or loss | Box 1e | `costBasisResult.gainLoss` |
| Long-term/short-term | Box 5 | `costBasisResult.holdingPeriod` |
| Transaction hash | Box 9 | On-chain tx hash |
| Digital asset address | Box 10 | Wallet address |

### 1099-NEC Field Map

| Field | IRS Box | Source |
|-------|---------|--------|
| Payer name/TIN | Filer section | Payer info |
| Recipient name/TIN | Recipient section | Payee W-9 |
| Nonemployee compensation | Box 1 | Payment amount |
| Federal tax withheld | Box 4 | Backup withholding if applicable |

### Output Formats

| Format | Use Case | Extension |
|--------|----------|-----------|
| **JSON** | API integrations, database storage | `.json` |
| **CSV** | CPA review, spreadsheet import | `.csv` |
| **IRS FIRE XML** | Direct e-filing via IRS FIRE system | `.xml` |

## Implementation Patterns

### Generate from Classification + Cost Basis

```typescript
import { generate1099DA, generate1099NEC } from 'stable1099/tax-compliance';

// After running classify-payment and track-cost-basis:
const da = generate1099DA({
  payer: payerInfo,
  recipient: recipientInfo,
  classification: classificationResult,
  costBasis: costBasisResult,
  transaction: {
    txHash: '0xabc...def',
    chain: 'base',
    timestamp: '2026-04-03T14:30:00Z',
    walletAddress: '0x742d35Cc...',
  },
  taxYear: 2026,
});

// da.json  => structured JSON matching IRS schema
// da.csv   => single-row CSV for spreadsheet
// da.boxes => { '1': '5000 USDC', '1a': 5000.00, '1b': 4999.00, ... }

const nec = generate1099NEC({
  payer: payerInfo,
  recipient: recipientInfo,
  amount: 5000,
  backupWithholding: classificationResult.backupWithholdingAmount,
  taxYear: 2026,
});
```

### Batch Generation

```typescript
import { batchGenerate } from 'stable1099/tax-compliance';

// Generate all 1099s for a tax year
const batch = batchGenerate({
  payer: payerInfo,
  taxYear: 2026,
  transactions: yearTransactions,  // Array of classified + costed transactions
  format: 'json',                  // or 'csv' or 'fire_xml'
});

// batch.forms    => Array of generated form data
// batch.summary  => { total1099DA: 42, total1099NEC: 18, totalProceeds: 523000.00 }
// batch.export() => File contents in chosen format
```

### Correction / Amendment

When original filing data was incorrect:

```typescript
import { generateCorrection } from 'stable1099/tax-compliance';

const correction = generateCorrection({
  originalFormId: 'da-2026-00042',
  correctedFields: {
    '1b': 4998.50,  // Updated cost basis
    '1e': 1.50,     // Updated gain
  },
  reason: 'Cost basis recalculated after lot reconciliation',
});
```

### Generated Form Shape

```typescript
interface GeneratedForm {
  formType: '1099-DA' | '1099-NEC' | '1099-MISC';
  taxYear: number;
  formId: string;                    // Internal tracking ID
  payer: PayerInfo;
  recipient: RecipientInfo;
  boxes: Record<string, string | number>;
  json: string;                      // JSON representation
  csv: string;                       // CSV row
  fireXml?: string;                  // IRS FIRE XML (if requested)
  generatedAt: string;               // ISO 8601
  isCorrection: boolean;
  originalFormId?: string;           // If correction
}
```

## Rules

### Security Rules

- NEVER include raw TIN/SSN values in log output, console, or unencrypted exports. TINs must be masked in all display contexts (show only last 4 digits).
- NEVER generate FIRE XML with test TINs in production mode. Use IRS-designated test TINs only in the FIRE test environment.
- ALWAYS encrypt generated form data at rest. 1099 data contains PII subject to IRS Publication 1075 safeguarding requirements.
- NEVER auto-submit to the IRS. Generation produces data files — the filing decision and submission must be a deliberate human action.

### Best Practices

- ALWAYS validate that upstream classification and cost-basis data are complete before generating. Missing fields produce invalid forms.
- ALWAYS include the on-chain transaction hash in 1099-DA Box 9 when available — this is the audit-proof link between the tax record and the blockchain.
- ALWAYS generate both the 1099-DA and the traditional form (NEC/MISC) for dual-reporting transactions — do not generate only one side.
- ALWAYS provide the generated data to the user for review before any filing action.
- For batch generation, present a summary count and total proceeds for user confirmation before export.
- For corrections, always reference the original form ID to create a proper amendment chain.

## Alternatives

- Use `classify-payment` and `track-cost-basis` skills to produce the upstream data this skill consumes.
- Use `audit-trail` skill to link generated forms back to on-chain transactions.

## Reference Links

- [IRS FIRE System](https://fire.irs.gov)
- [IRS Publication 1220 — Specifications for Electronic Filing](https://www.irs.gov/pub/irs-pdf/p1220.pdf)
- [IRS Form 1099-DA Instructions](https://www.irs.gov/instructions/i1099da)
- [IRS Form 1099-NEC Instructions](https://www.irs.gov/instructions/i1099nec)
- [Stable1099 Interactive Simulator](https://stable1099.com/simulator)

---

DISCLAIMER: This skill generates structured tax data based on published IRS form specifications as of 2026. It is not tax advice and does not constitute IRS filing. Consult a qualified CPA or tax attorney for filing decisions. Output may contain errors. See the repository [README](https://github.com/Stable1099/stable1099.com) for full terms.

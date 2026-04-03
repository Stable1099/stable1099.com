---
name: audit-trail
description: "Create and query audit trail records that link on-chain stablecoin transactions to their IRS tax obligations. Each record ties a Circle payment ID, blockchain transaction hash, and wallet address to the classification, cost-basis, and 1099 form data produced by the other Stable1099 skills. Supports IRS examination readiness and SOX-style compliance evidence. Triggers on: audit trail, audit record, tax record, compliance record, transaction link, on-chain proof, IRS audit, examination, reconciliation, tx hash to 1099, payment to tax, compliance evidence, SOX."
---

## Overview

When the IRS examines a business's stablecoin transactions, they need to trace from an on-chain transaction to the tax return line item. This skill creates immutable audit records that link every piece of the chain: the Circle payment ID, the blockchain transaction hash, the wallet addresses involved, the tax classification, the cost-basis computation, and the generated 1099 form data.

Think of it as the receipt that proves your tax reporting matches your on-chain activity.

## Prerequisites / Setup

```bash
npx skills add stable1099/stable1099.com
```

### Upstream Skills

Audit trail records are assembled from the outputs of all other Stable1099 skills:

1. `classify-payment` → which forms were triggered
2. `track-cost-basis` → gain/loss computation and lots used
3. `monitor-de-minimis` → threshold status at time of transaction
4. `generate-1099` → form data that was or will be filed

All four are optional — an audit record can be created with partial data and enriched later.

## Core Concepts

### Audit Record Structure

Each audit record captures a complete tax-to-chain evidence package:

```typescript
interface AuditRecord {
  // Identity
  recordId: string;              // Unique audit record ID (UUID)
  createdAt: string;             // ISO 8601 timestamp
  taxYear: number;

  // On-chain evidence
  chain: {
    network: string;             // 'ethereum', 'base', 'solana', 'arc', etc.
    txHash: string;              // Transaction hash
    blockNumber?: number;
    walletAddress: string;       // Sender wallet
    recipientAddress: string;    // Recipient wallet
    amount: number;              // USDC amount
    coin: string;                // 'USDC'
    timestamp: string;           // Block timestamp
  };

  // Circle integration
  circle?: {
    paymentId: string;           // Circle API payment ID
    walletId?: string;           // Circle wallet ID
    transferType?: string;       // 'programmable_wallet', 'cctp_bridge', etc.
  };

  // Tax classification
  classification: {
    transactionType: string;     // 'contractor_payment', etc.
    formsTriggered: string[];    // ['1099-NEC', '1099-DA']
    backupWithholding: boolean;
    classifiedAt: string;
    classifiedBy: string;        // 'stable1099/classify-payment v1.0'
  };

  // Cost basis
  costBasis?: {
    method: string;
    totalCostBasis: number;
    gainLoss: number;
    holdingPeriod: string;
    lotsUsed: string[];          // Lot IDs
    computedAt: string;
  };

  // De minimis status at time of transaction
  deMinimis?: {
    ytdProceeds: number;
    thresholdExceeded: boolean;
    checkedAt: string;
  };

  // Generated form references
  generatedForms?: Array<{
    formType: string;
    formId: string;
    generatedAt: string;
  }>;

  // Integrity
  hash: string;                  // SHA-256 of record contents
}
```

### Why This Matters

| IRS Question | Audit Record Field |
|-------------|-------------------|
| "What transaction is this 1099 for?" | `chain.txHash` |
| "When did this transaction occur?" | `chain.timestamp` |
| "How was cost basis computed?" | `costBasis.method`, `costBasis.lotsUsed` |
| "Why wasn't this reported?" | `deMinimis.thresholdExceeded = false` |
| "Who classified this payment?" | `classification.classifiedBy` |
| "Was backup withholding applied?" | `classification.backupWithholding` |

## Implementation Patterns

### Create Audit Record After Payment

```typescript
import { createAuditRecord } from 'stable1099/tax-compliance';

// After executing a Circle payment with all skill outputs:
const record = createAuditRecord({
  chain: {
    network: 'base',
    txHash: result.txHash,
    walletAddress: senderWallet,
    recipientAddress: recipientWallet,
    amount: 5000,
    coin: 'USDC',
    timestamp: new Date().toISOString(),
  },
  circle: {
    paymentId: result.id,
    walletId: wallet.id,
  },
  classification: classificationResult,
  costBasis: costBasisResult,
  deMinimis: deMinimisStatus,
  taxYear: 2026,
});

// record.recordId => 'ar-2026-a1b2c3d4'
// record.hash     => 'sha256:9f86d08...'
```

### Query Audit Trail

```typescript
import { queryAuditTrail } from 'stable1099/tax-compliance';

// Find all records for a specific recipient
const records = queryAuditTrail({
  recipientAddress: '0x742d35Cc...',
  taxYear: 2026,
});

// Find by transaction hash
const record = queryAuditTrail({
  txHash: '0xabc...def',
});

// Find all records where de minimis was exceeded
const exceeded = queryAuditTrail({
  taxYear: 2026,
  filter: { deMinimisExceeded: true },
});
```

### Reconciliation Report

```typescript
import { reconcile } from 'stable1099/tax-compliance';

// Compare on-chain transactions to audit records
const report = reconcile({
  walletAddress: '0x742d35Cc...',
  chain: 'base',
  taxYear: 2026,
});

// report.matched     => transactions with complete audit records
// report.unmatched   => on-chain transactions missing audit records
// report.orphaned    => audit records with no matching on-chain tx
// report.summary     => { totalTx: 156, matched: 152, gaps: 4 }
```

### Full Payment Flow with Audit Trail

```typescript
import {
  classifyPayment,
  computeCostBasis,
  checkDeMinimis,
  createAuditRecord,
} from 'stable1099/tax-compliance';

async function sendCompliantUSDCPayment(params: CirclePaymentParams) {
  // 1. Classify
  const classification = classifyPayment({ ...params.metadata });

  // 2. Cost basis
  const costBasis = computeCostBasis(params.amount, params.metadata.method);

  // 3. De minimis
  const deMinimis = checkDeMinimis({ ...params.metadata });

  // 4. Execute Circle payment
  const result = await circle.payments.send(params);

  // 5. Create audit record
  const auditRecord = createAuditRecord({
    chain: {
      network: params.chain,
      txHash: result.txHash,
      walletAddress: params.fromWallet,
      recipientAddress: params.toAddress,
      amount: params.amount,
      coin: 'USDC',
      timestamp: new Date().toISOString(),
    },
    circle: { paymentId: result.id },
    classification,
    costBasis,
    deMinimis,
    taxYear: new Date().getFullYear(),
  });

  return { payment: result, audit: auditRecord };
}
```

## Rules

### Security Rules

- NEVER include raw TIN/SSN values in audit records. Reference the payee by an internal ID or masked TIN only.
- NEVER expose audit records to unauthorized parties. These contain sensitive financial and transaction data.
- ALWAYS compute and store the SHA-256 hash of each record for integrity verification. If any field is modified after creation, the hash mismatch reveals tampering.
- NEVER delete audit records. Append corrections as new records referencing the original `recordId`.

### Best Practices

- ALWAYS create an audit record for every stablecoin payment, even if no 1099 is required (e.g., same-owner transfers). The record of "no tax event" is itself valuable audit evidence.
- ALWAYS include the Circle payment ID when available — this bridges the Circle API records to the on-chain evidence.
- ALWAYS run reconciliation periodically (monthly or quarterly) to catch gaps before year-end filing.
- ALWAYS store audit records in durable storage (Cloudflare D1, PostgreSQL, etc.), not just in-memory.
- For cross-chain CCTP bridges, create audit records on both the source and destination chains referencing each other.

## Alternatives

- Use `classify-payment`, `track-cost-basis`, `monitor-de-minimis`, and `generate-1099` skills to produce the data that feeds into audit records.
- For businesses not yet ready for full audit trail integration, the [Stable1099 Interactive Simulator](https://stable1099.com/simulator) provides a visual preview of the classification and cost-basis flow.

## Reference Links

- [IRS Digital Asset Examination Guidelines](https://www.irs.gov/businesses/small-businesses-self-employed/digital-assets)
- [IRS Form 1099-DA Instructions](https://www.irs.gov/instructions/i1099da)
- [Circle Developer Documentation](https://developers.circle.com)
- [Stable1099 Interactive Simulator](https://stable1099.com/simulator)

---

DISCLAIMER: This skill provides audit trail tooling based on published IRS examination standards as of 2026. It is not tax advice or legal counsel. Consult a qualified CPA or tax attorney for compliance decisions. Output may contain errors. See the repository [README](https://github.com/Stable1099/stable1099.com) for full terms.

# Circle Skills Extension: stable1099/tax-compliance

> Spec for a Circle Skills-compatible package that adds IRS tax classification,
> cost-basis tracking, and 1099 generation to any USDC/stablecoin payment flow.
>
> Prerequisite: Circle Developer account + Circle Skills (`npx skills add circlefin/skills`)
> Extension: `npx skills add stable1099/tax-compliance`

---

## 1. What This Extension Does

When a developer uses Circle Skills to send a USDC payment (via Cursor, Claude Code, or any
skills-compatible agent), this extension intercepts the payment context and:

1. **Classifies** which IRS information returns are triggered (1099-NEC, 1099-DA, 1099-MISC, W-2)
2. **Tracks cost basis** of the disposed stablecoin lots under the selected accounting method
3. **Monitors de minimis thresholds** ($10K qualifying stablecoin, $600 PDAP)
4. **Generates** structured 1099 data ready for IRS e-filing
5. **Produces an audit trail** linking the on-chain transaction to the tax obligation

## 2. Architecture

```
circlefin/skills (upstream)
  ├── payments/          → send USDC, receive USDC
  ├── wallets/           → manage wallets, custody
  ├── contracts/         → deploy, interact
  └── bridge/            → CCTP cross-chain

stable1099/tax-compliance (extension)
  ├── classify/          → determine which 1099 forms apply
  ├── cost-basis/        → FIFO/LIFO/HIFO/Specific ID lot tracking
  ├── de-minimis/        → threshold monitoring per counterparty
  ├── generate/          → produce 1099-DA/NEC/MISC data objects
  └── audit/             → link on-chain tx hash to tax record
```

## 3. Skill Instructions (AI Agent Directives)

These are the natural-language instructions embedded in the skill files that tell
AI coding assistants how to use the tax compliance capabilities:

### classify/SKILL.md

```markdown
# Tax Classification

When a USDC or stablecoin payment is initiated, determine the tax reporting obligations:

1. Check the `transactionType` field:
   - `contractor_payment` → 1099-NEC required if amount >= $600
   - `vendor_payment` → 1099-MISC conditionally required if >= $600
   - `payroll` → W-2 required (with withholding)
   - `treasury_rebalance` → No traditional 1099, but 1099-DA triggered
   - `transfer` → No tax event (same-owner wallet transfer)

2. For ALL non-transfer types, a 1099-DA event is triggered because stablecoins
   are classified as property under IRS guidance. The disposition creates a
   taxable event requiring cost-basis computation.

3. Check whether the recipient has a W-9/TIN on file. If not, flag for 24%
   backup withholding under IRC §3406.

Always call `classifyPayment(scenario)` before executing the Circle payment.
Attach the classification result to the transaction metadata.
```

### cost-basis/SKILL.md

```markdown
# Cost Basis Tracking

Every stablecoin disposition requires cost-basis computation. The extension
maintains a lot inventory and computes gain/loss under the business's selected
accounting method.

Supported methods:
- **FIFO** (First In, First Out) — default, most conservative
- **LIFO** (Last In, First Out) — may minimize gain in rising-price environments
- **HIFO** (Highest In, First Out) — maximizes cost basis to minimize taxable gain
- **Specific ID** — caller selects which lots to dispose of

The lot inventory must be initialized from the business's USDC acquisition history.
Call `initializeLots(lots)` at setup, then `computeCostBasis(units, method)` for
each payment.

IMPORTANT: The accounting method must be applied consistently across all wallets
and platforms for the entire tax year. Do not switch methods mid-year without
documenting the change.
```

### de-minimis/SKILL.md

```markdown
# De Minimis Threshold Monitor

The IRS provides optional reporting methods for qualifying stablecoins:

- **$10,000 threshold**: Brokers using the optional method need not report
  designated sales of qualifying stablecoins if aggregate gross proceeds
  stay under $10,000/year per customer.
- **$600 PDAP threshold**: Processor of Digital Asset Payments sales have
  a separate $600 de minimis.

Call `checkDeMinimis(ytdProceeds, transactionAmount)` before each payment.
If the threshold would be exceeded by this transaction, warn the developer
that full 1099-DA reporting will be required for ALL transactions this year.

Qualifying stablecoins: USDC, USDT, USDP, USDG, PYUSD
```

## 4. Data Structures

### PaymentTaxContext (attached to every Circle payment)

```typescript
interface PaymentTaxContext {
  // Classification
  formsTriggered: Array<{
    form: '1099-NEC' | '1099-DA' | '1099-MISC' | 'W-2';
    filing: 'required' | 'conditional' | 'not_required';
    amount: number;
    box: string;
    dueDate: string;
  }>;

  // Cost basis
  costBasis: {
    method: 'FIFO' | 'LIFO' | 'HIFO' | 'SPECIFIC_ID';
    totalCostBasis: number;
    totalProceeds: number;
    gainLoss: number;
    lotsUsed: Array<{
      lotId: string;
      units: number;
      costBasis: number;
      holdingPeriod: 'short' | 'long';
    }>;
  };

  // De minimis
  deMinimis: {
    ytdProceeds: number;
    thresholdExceeded: boolean;
    remainingUnderThreshold: number;
  };

  // Audit trail
  audit: {
    circlePaymentId: string;
    onChainTxHash: string;
    timestamp: string;
    classifiedAt: string;
    classifiedBy: string; // agent or user ID
  };
}
```

## 5. Integration Points with Circle Skills

### Before Payment Hook

```typescript
// In the Circle Skills payment flow, add a pre-payment hook:
import { classifyPayment, computeCostBasis, checkDeMinimis } from 'stable1099/tax-compliance';

async function sendUSDCPayment(params: CirclePaymentParams) {
  // 1. Classify
  const classification = classifyPayment({
    type: params.metadata.transactionType,
    coin: 'USDC',
    amount: params.amount,
    recipientTIN: params.metadata.tinOnFile,
  });

  // 2. Compute cost basis
  const basis = computeCostBasis(params.amount, params.metadata.accountingMethod);

  // 3. Check de minimis
  const deMinimis = checkDeMinimis(params.metadata.ytdProceeds, params.amount);

  // 4. Warn if needed
  if (deMinimis.thresholdExceeded) {
    console.warn('[Stable1099] De minimis threshold exceeded — full reporting required');
  }

  // 5. Execute Circle payment
  const result = await circle.payments.send(params);

  // 6. Attach tax context
  await stable1099.recordTaxEvent({
    ...classification,
    ...basis,
    deMinimis,
    circlePaymentId: result.id,
    onChainTxHash: result.txHash,
  });

  return result;
}
```

### CCTP Cross-Chain Hook

When USDC is bridged via CCTP, the bridge itself may not trigger a taxable event
(same-owner transfer), but the destination chain payment does. The extension
tracks the lot provenance across chains.

## 6. Build Plan

### Phase 1: Core Engine (No Circle dependency — buildable NOW)
- [x] Tax classification engine (`tax-engine.ts`) — COMPLETE
- [x] Interactive simulator component — COMPLETE
- [ ] Lot inventory persistence (IndexedDB or Cloudflare D1)
- [ ] 1099-DA/NEC data export (JSON, CSV, IRS XML)

### Phase 2: Circle Skills Integration (Requires Circle Developer account)
- [ ] Fork `circlefin/skills` and add `tax-compliance/` skill directory
- [ ] Write SKILL.md instruction files for each capability
- [ ] Implement pre-payment hook for Circle Programmable Wallets
- [ ] Implement CCTP cross-chain lot tracking
- [ ] Test with Circle Sandbox environment

### Phase 3: IRS E-Filing Pipeline
- [ ] Generate IRS-compliant 1099-DA XML (FIRE system format)
- [ ] Generate 1099-NEC XML
- [ ] Batch filing support (multiple recipients per tax year)
- [ ] Correction/amendment flow (1099-C)

### Phase 4: Grant Application Artifacts
- [ ] Record demo video of simulator + Circle Skills workflow
- [ ] Write Circle Developer Grant application emphasizing Arc integration
- [ ] Prepare Coinbase CDP Builder Grant application (AgentKit compliance middleware angle)
- [ ] Deploy Stable1099.com to Cloudflare Pages

## 7. Grant Positioning

### Circle Developer Grant

**Pitch**: Stable1099 is a Circle Skills extension that makes USDC the most
tax-compliant stablecoin for business payments. By embedding IRS 1099
classification, cost-basis tracking, and de minimis monitoring directly into
the Circle developer workflow, we eliminate the #1 blocker to enterprise
stablecoin adoption: fear of non-compliance.

**Circle ecosystem impact**:
- Makes USDC payments more attractive than USDT for tax-conscious businesses
- Drives Programmable Wallet adoption by removing compliance friction
- Positions Arc as the first chain with built-in tax compliance tooling
- Extends Circle Skills with the tax layer that CPAs are actively seeking

**Requested**: $25,000 USDC grant for 6 months of development

### Coinbase CDP Builder Grant

**Pitch**: Compliance middleware for AgentKit — when an AI agent makes a
stablecoin payment via x402 or AgentKit, Stable1099 ensures the transaction
is properly classified, cost-basis-tracked, and tax-reported.

**AgentKit ecosystem impact**:
- Enables enterprise adoption of autonomous agent payments
- Answers the question regulators will ask: "Who files the 1099 when an AI agent pays?"
- Integrates with World ID for agent-owner tax attribution

---

## Sources

- [Circle Skills announcement](https://blockeden.xyz/blog/2026/03/15/circle-skills-open-source-ai-developer-tools-stablecoin-usdc-cursor-claude-code/)
- [Circle Developer Grants](https://www.circle.com/grant)
- [circlefin/skills GitHub](https://github.com/circlefin/skills)
- [IRS Form 1099-DA Instructions](https://www.irs.gov/instructions/i1099da)
- [IRS De Minimis Rules](https://www.irs.gov/about-irs/corrections-to-the-2025-instructions-for-form-1099-da-de-minimis-rules-for-reporting-certain-sales-of-digital-assets-and-optional-reporting-methods)

# Accounting Methods Reference

## Method Comparison Example

Given lot inventory:
- Lot A: 10,000 USDC @ $1.0000 (acquired 2025-11-15)
- Lot B: 25,000 USDC @ $0.9998 (acquired 2026-01-08)
- Lot C: 5,000 USDC @ $1.0003 (acquired 2026-03-01)

Disposing 15,000 USDC on 2026-04-03:

| Method | Lots Used | Total Basis | Gain/Loss |
|--------|-----------|-------------|-----------|
| **FIFO** | 10,000 from A + 5,000 from B | $14,999.00 | +$1.00 |
| **LIFO** | 5,000 from C + 10,000 from B | $15,001.50 | -$1.50 |
| **HIFO** | 5,000 from C + 10,000 from A | $15,001.50 | -$1.50 |

At scale ($1M+ annual stablecoin volume), these micro-differences compound to meaningful tax impact.

## FIFO Implementation

```typescript
function fifo(lots: Lot[], units: number): LotSelection[] {
  const sorted = [...lots].sort(
    (a, b) => new Date(a.acquiredAt).getTime() - new Date(b.acquiredAt).getTime()
  );
  return selectLots(sorted, units);
}
```

## LIFO Implementation

```typescript
function lifo(lots: Lot[], units: number): LotSelection[] {
  const sorted = [...lots].sort(
    (a, b) => new Date(b.acquiredAt).getTime() - new Date(a.acquiredAt).getTime()
  );
  return selectLots(sorted, units);
}
```

## HIFO Implementation

```typescript
function hifo(lots: Lot[], units: number): LotSelection[] {
  const sorted = [...lots].sort(
    (a, b) => b.costPerUnit - a.costPerUnit
  );
  return selectLots(sorted, units);
}
```

## Lot Selection Helper

```typescript
function selectLots(sorted: Lot[], units: number): LotSelection[] {
  const selections: LotSelection[] = [];
  let remaining = units;

  for (const lot of sorted) {
    if (remaining <= 0) break;
    const take = Math.min(lot.units, remaining);
    selections.push({
      lotId: lot.id,
      units: take,
      costBasis: take * lot.costPerUnit,
      costPerUnit: lot.costPerUnit,
      acquiredAt: lot.acquiredAt,
      holdingPeriod: getHoldingPeriod(lot.acquiredAt),
    });
    remaining -= take;
  }

  if (remaining > 0) {
    throw new Error(
      `Insufficient lot inventory: need ${units} units, have ${units - remaining}`
    );
  }

  return selections;
}
```

## Holding Period Calculation

```typescript
function getHoldingPeriod(acquiredAt: string): 'short' | 'long' {
  const acquired = new Date(acquiredAt);
  const now = new Date();
  const oneYear = 365.25 * 24 * 60 * 60 * 1000;
  return (now.getTime() - acquired.getTime()) > oneYear ? 'long' : 'short';
}
```

## Cross-Chain Lot Provenance

When USDC is bridged via CCTP, the lot's cost basis and acquisition date carry over:

```
Lot B: 25,000 USDC @ $0.9998 (acquired 2026-01-08, Ethereum)
  ↓ CCTP bridge (tx: 0xabc...)
Lot B: 25,000 USDC @ $0.9998 (acquired 2026-01-08, Base)
```

The bridge is NOT a disposition — it's a same-owner transfer. The lot ID, cost basis, and acquisition date are preserved. Only the `chain` field updates.

# Classification Engine Reference

## Transaction Type Decision Tree

```
Is the recipient the same legal entity as the sender?
  YES → type: 'transfer' → No tax event
  NO  → Continue

Is the recipient an employee (W-2)?
  YES → type: 'payroll' → W-2 + 1099-DA
  NO  → Continue

Is the payment for services (not goods)?
  YES → type: 'contractor_payment' → 1099-NEC (>= $600) + 1099-DA
  NO  → Continue

Is the payment for rent, royalties, prizes, or other 1099-MISC categories?
  YES → type: 'vendor_payment' → 1099-MISC (>= $600) + 1099-DA
  NO  → type: 'treasury_rebalance' → 1099-DA only
```

## Filing Thresholds

| Form | Threshold | Per | Period |
|------|-----------|-----|--------|
| 1099-NEC | $600 | Recipient | Calendar year |
| 1099-MISC | $600 (general); $10 (royalties) | Recipient | Calendar year |
| 1099-DA | $10,000 (optional method); $600 (PDAP) | Customer | Calendar year |
| W-2 | Any amount | Employee | Calendar year |

## Filing Deadlines (Tax Year 2026)

| Form | Recipient Copy Due | IRS Filing Due |
|------|-------------------|----------------|
| 1099-NEC | January 31, 2027 | January 31, 2027 |
| 1099-MISC | January 31, 2027 | February 28, 2027 (paper) / March 31, 2027 (e-file) |
| 1099-DA | February 15, 2027 | February 28, 2027 (paper) / March 31, 2027 (e-file) |
| W-2 | January 31, 2027 | January 31, 2027 |

## Backup Withholding Logic

```typescript
function checkBackupWithholding(recipientTIN: boolean, formType: string): {
  required: boolean;
  rate: number;
  authority: string;
} {
  if (formType === 'W-2') {
    return { required: false, rate: 0, authority: 'N/A — W-2 has own withholding' };
  }
  if (!recipientTIN) {
    return { required: true, rate: 0.24, authority: 'IRC §3406' };
  }
  return { required: false, rate: 0, authority: '' };
}
```

## Dual Reporting Example

Scenario: Business pays contractor $5,000 in USDC on Base.

**Payment side (1099-NEC):**
- Form: 1099-NEC
- Box 1: $5,000.00 (Nonemployee compensation)
- Filing: Required ($5,000 >= $600 threshold)
- Due: January 31, 2027

**Disposition side (1099-DA):**
- Form: 1099-DA
- Box 1a: $5,000.00 (Gross proceeds from sale of 5,000 USDC)
- Box 1b: $4,999.00 (Cost basis — depends on lot accounting)
- Box 1e: $1.00 (Gain)
- Box 5: Short-term
- Filing: Required
- Due: February 28, 2027

/**
 * Stable1099 Tax Classification Engine
 *
 * Determines which IRS information returns are triggered by a stablecoin
 * transaction, computes cost-basis gain/loss under multiple accounting
 * methods, and tracks de-minimis threshold proximity.
 *
 * Reference:
 *   - IRS Form 1099-DA Instructions (2025/2026)
 *   - IRS Final Regulations: Broker Reporting on Digital Assets
 *   - GENIUS Act (S.1582, 119th Congress)
 */

// ── Types ────────────────────────────────────────────────────────────

export type Stablecoin = 'USDC' | 'USDT' | 'USDP' | 'USDG' | 'PYUSD';

export type TransactionType =
  | 'contractor_payment'   // Pay a 1099-NEC contractor
  | 'vendor_payment'       // Pay a vendor for goods/services
  | 'treasury_rebalance'   // Swap between stablecoins
  | 'payroll'              // Employee wages in stablecoin
  | 'settlement'           // Settle an invoice or receivable
  | 'conversion'           // Convert stablecoin to fiat or another crypto
  | 'transfer';            // Move between own wallets (non-taxable)

export type AccountingMethod = 'FIFO' | 'LIFO' | 'HIFO' | 'SPECIFIC_ID';

export interface StablecoinLot {
  id: string;
  coin: Stablecoin;
  units: number;
  acquisitionDate: string;   // ISO date
  costBasisPerUnit: number;  // USD
}

export interface PaymentScenario {
  type: TransactionType;
  coin: Stablecoin;
  amount: number;            // USD value of payment
  units: number;             // stablecoin units spent
  date: string;              // ISO date of payment
  recipientName: string;
  recipientTIN: boolean;     // whether W-9/TIN is on file
  lots: StablecoinLot[];     // available lots to dispose of
  ytdStablecoinProceeds: number; // YTD gross proceeds from stablecoin sales (for de minimis)
}

export interface FormObligation {
  form: string;              // e.g. '1099-NEC', '1099-DA', '1099-MISC', 'W-2'
  reason: string;
  amount: number;
  box: string;               // IRS box number
  dueDate: string;
  filing: 'required' | 'conditional' | 'not_required';
  note?: string;
}

export interface CostBasisResult {
  method: AccountingMethod;
  lotsUsed: Array<{
    lotId: string;
    unitsUsed: number;
    costBasis: number;
    proceeds: number;
    gainLoss: number;
    holdingPeriod: 'short' | 'long';
  }>;
  totalCostBasis: number;
  totalProceeds: number;
  totalGainLoss: number;
}

export interface DeMinimisStatus {
  qualifyingStablecoin: {
    threshold: 10_000;
    ytdProceeds: number;
    remaining: number;
    exceedsThreshold: boolean;
    reportingRequired: boolean;
  };
  pdap: {
    threshold: 600;
    ytdProceeds: number;
    remaining: number;
    exceedsThreshold: boolean;
  };
}

export interface TaxAnalysis {
  forms: FormObligation[];
  costBasis: Record<AccountingMethod, CostBasisResult>;
  deMinimis: DeMinimisStatus;
  warnings: string[];
  summary: string;
}

// ── Constants ────────────────────────────────────────────────────────

const QUALIFYING_STABLECOINS: Stablecoin[] = ['USDC', 'USDT', 'USDP', 'USDG', 'PYUSD'];
const DE_MINIMIS_STABLECOIN = 10_000;
const DE_MINIMIS_PDAP = 600;

const FORM_DESCRIPTIONS: Record<string, string> = {
  '1099-NEC':  'Nonemployee Compensation',
  '1099-MISC': 'Miscellaneous Information',
  '1099-DA':   'Digital Asset Proceeds from Broker Transactions',
  'W-2':       'Wage and Tax Statement',
};

// ── Form Classification ──────────────────────────────────────────────

function classifyForms(scenario: PaymentScenario): FormObligation[] {
  const forms: FormObligation[] = [];
  const { type, amount, coin, recipientTIN, date } = scenario;
  const filingYear = new Date(date).getFullYear();
  const janDueDate = `${filingYear + 1}-01-31`;
  const marchDueDate = `${filingYear + 1}-03-31`;

  // ── Traditional 1099 obligations (payer side) ──

  if (type === 'contractor_payment' && amount >= 600) {
    forms.push({
      form: '1099-NEC',
      reason: `Nonemployee compensation >= $600 paid in ${coin}`,
      amount,
      box: 'Box 1 — Nonemployee Compensation',
      dueDate: janDueDate,
      filing: 'required',
      note: recipientTIN
        ? 'W-9 on file — no backup withholding required'
        : 'WARNING: No TIN on file — 24% backup withholding required',
    });
  }

  if (type === 'vendor_payment' && amount >= 600) {
    forms.push({
      form: '1099-MISC',
      reason: `Payment for services/rent >= $600 paid in ${coin}`,
      amount,
      box: 'Box 6 — Medical/Health Care Payments or applicable box',
      dueDate: marchDueDate,
      filing: 'conditional',
      note: 'Required only for payments for services, rent, prizes, or other 1099-MISC categories',
    });
  }

  if (type === 'payroll') {
    forms.push({
      form: 'W-2',
      reason: `Employee wages paid in ${coin} — valued at FMV on date of payment`,
      amount,
      box: 'Box 1 — Wages, Tips, Other Compensation',
      dueDate: janDueDate,
      filing: 'required',
      note: 'Employer must withhold income tax, FICA, and Medicare from FMV',
    });
  }

  // ── 1099-DA obligations (disposition of digital asset) ──

  if (type !== 'transfer') {
    // Every non-transfer use of stablecoin is a taxable disposition
    const ytdAfter = scenario.ytdStablecoinProceeds + amount;
    const isQualifying = QUALIFYING_STABLECOINS.includes(coin);
    const underDeMinimis = isQualifying && ytdAfter <= DE_MINIMIS_STABLECOIN;

    forms.push({
      form: '1099-DA',
      reason: `Disposition of ${coin} — stablecoins are property, not currency`,
      amount,
      box: 'Box 1a — Gross Proceeds',
      dueDate: marchDueDate,
      filing: underDeMinimis ? 'conditional' : 'required',
      note: underDeMinimis
        ? `Under $10,000 de minimis threshold (YTD: $${ytdAfter.toLocaleString()}). Broker may use optional reporting method.`
        : `Exceeds $10,000 de minimis threshold (YTD: $${ytdAfter.toLocaleString()}). Full broker reporting required.`,
    });
  } else {
    forms.push({
      form: '1099-DA',
      reason: 'Transfer between own wallets — not a taxable disposition',
      amount,
      box: 'N/A',
      dueDate: 'N/A',
      filing: 'not_required',
      note: 'Same-owner transfers are not reportable events',
    });
  }

  return forms;
}

// ── Cost Basis Computation ───────────────────────────────────────────

function computeCostBasis(
  scenario: PaymentScenario,
  method: AccountingMethod,
): CostBasisResult {
  const { units, amount, date } = scenario;
  let sortedLots = [...scenario.lots];

  // Sort lots by the selected accounting method
  switch (method) {
    case 'FIFO':
      sortedLots.sort((a, b) => a.acquisitionDate.localeCompare(b.acquisitionDate));
      break;
    case 'LIFO':
      sortedLots.sort((a, b) => b.acquisitionDate.localeCompare(a.acquisitionDate));
      break;
    case 'HIFO':
      sortedLots.sort((a, b) => b.costBasisPerUnit - a.costBasisPerUnit);
      break;
    case 'SPECIFIC_ID':
      // Use lots in provided order (caller selects specific lots)
      break;
  }

  let remaining = units;
  const lotsUsed: CostBasisResult['lotsUsed'] = [];
  const proceedsPerUnit = amount / units;
  const dispositionDate = new Date(date);

  for (const lot of sortedLots) {
    if (remaining <= 0) break;
    const use = Math.min(remaining, lot.units);
    const costBasis = use * lot.costBasisPerUnit;
    const proceeds = use * proceedsPerUnit;
    const acquisitionDate = new Date(lot.acquisitionDate);
    const daysHeld = Math.floor(
      (dispositionDate.getTime() - acquisitionDate.getTime()) / (1000 * 60 * 60 * 24),
    );

    lotsUsed.push({
      lotId: lot.id,
      unitsUsed: use,
      costBasis,
      proceeds,
      gainLoss: proceeds - costBasis,
      holdingPeriod: daysHeld > 365 ? 'long' : 'short',
    });
    remaining -= use;
  }

  const totalCostBasis = lotsUsed.reduce((s, l) => s + l.costBasis, 0);
  const totalProceeds = lotsUsed.reduce((s, l) => s + l.proceeds, 0);

  return {
    method,
    lotsUsed,
    totalCostBasis,
    totalProceeds,
    totalGainLoss: totalProceeds - totalCostBasis,
  };
}

// ── De Minimis Tracker ───────────────────────────────────────────────

function computeDeMinimis(scenario: PaymentScenario): DeMinimisStatus {
  const ytdAfter = scenario.ytdStablecoinProceeds + scenario.amount;

  return {
    qualifyingStablecoin: {
      threshold: DE_MINIMIS_STABLECOIN,
      ytdProceeds: ytdAfter,
      remaining: Math.max(0, DE_MINIMIS_STABLECOIN - ytdAfter),
      exceedsThreshold: ytdAfter > DE_MINIMIS_STABLECOIN,
      reportingRequired: ytdAfter > DE_MINIMIS_STABLECOIN,
    },
    pdap: {
      threshold: DE_MINIMIS_PDAP,
      ytdProceeds: ytdAfter,
      remaining: Math.max(0, DE_MINIMIS_PDAP - ytdAfter),
      exceedsThreshold: ytdAfter > DE_MINIMIS_PDAP,
    },
  };
}

// ── Main Analysis ────────────────────────────────────────────────────

export function analyzePayment(scenario: PaymentScenario): TaxAnalysis {
  const forms = classifyForms(scenario);
  const warnings: string[] = [];

  // Compute cost basis under all four methods
  const methods: AccountingMethod[] = ['FIFO', 'LIFO', 'HIFO', 'SPECIFIC_ID'];
  const costBasis: Record<AccountingMethod, CostBasisResult> = {} as any;
  for (const m of methods) {
    costBasis[m] = computeCostBasis(scenario, m);
  }

  const deMinimis = computeDeMinimis(scenario);

  // Generate warnings
  if (!scenario.recipientTIN && scenario.type === 'contractor_payment') {
    warnings.push(
      'No W-9/TIN on file for this recipient. 24% backup withholding is required under IRC §3406.',
    );
  }

  if (deMinimis.qualifyingStablecoin.remaining < 2_000 && !deMinimis.qualifyingStablecoin.exceedsThreshold) {
    warnings.push(
      `Approaching $10,000 de minimis threshold — only $${deMinimis.qualifyingStablecoin.remaining.toLocaleString()} remaining. Additional stablecoin dispositions this year will trigger full 1099-DA broker reporting.`,
    );
  }

  const totalLots = scenario.lots.reduce((s, l) => s + l.units, 0);
  if (totalLots < scenario.units) {
    warnings.push(
      `Insufficient lots: ${totalLots} units available but ${scenario.units} units needed. Missing cost basis data will need to be reconstructed.`,
    );
  }

  // Check for gain/loss variance across methods
  const gains = methods.map((m) => costBasis[m].totalGainLoss);
  const maxGain = Math.max(...gains);
  const minGain = Math.min(...gains);
  if (Math.abs(maxGain - minGain) > 10) {
    warnings.push(
      `Accounting method choice impacts gain/loss by $${Math.abs(maxGain - minGain).toFixed(2)}. Review cost-basis methodology selection.`,
    );
  }

  // Summary
  const requiredForms = forms.filter((f) => f.filing === 'required').map((f) => f.form);
  const conditionalForms = forms.filter((f) => f.filing === 'conditional').map((f) => f.form);

  let summary = `This ${scenario.type.replace('_', ' ')} of $${scenario.amount.toLocaleString()} in ${scenario.coin}`;
  if (requiredForms.length > 0) {
    summary += ` requires filing: ${requiredForms.join(', ')}`;
  }
  if (conditionalForms.length > 0) {
    summary += `${requiredForms.length > 0 ? ' and' : ''} conditionally triggers: ${conditionalForms.join(', ')}`;
  }
  summary += '.';

  return { forms, costBasis, deMinimis, warnings, summary };
}

// ── Preset Scenarios (for demo) ──────────────────────────────────────

export const DEMO_LOTS: StablecoinLot[] = [
  { id: 'LOT-001', coin: 'USDC', units: 3000, acquisitionDate: '2025-06-15', costBasisPerUnit: 0.9992 },
  { id: 'LOT-002', coin: 'USDC', units: 5000, acquisitionDate: '2025-11-20', costBasisPerUnit: 1.0001 },
  { id: 'LOT-003', coin: 'USDC', units: 4000, acquisitionDate: '2026-01-10', costBasisPerUnit: 1.0003 },
  { id: 'LOT-004', coin: 'USDC', units: 8000, acquisitionDate: '2026-03-01', costBasisPerUnit: 0.9998 },
];

export const DEMO_SCENARIOS: PaymentScenario[] = [
  {
    type: 'contractor_payment',
    coin: 'USDC',
    amount: 5000,
    units: 5000,
    date: '2026-04-02',
    recipientName: 'Alice Developer',
    recipientTIN: true,
    lots: DEMO_LOTS,
    ytdStablecoinProceeds: 3200,
  },
  {
    type: 'vendor_payment',
    coin: 'USDC',
    amount: 12000,
    units: 12000,
    date: '2026-04-02',
    recipientName: 'Cloud Hosting Inc.',
    recipientTIN: true,
    lots: DEMO_LOTS,
    ytdStablecoinProceeds: 8500,
  },
  {
    type: 'treasury_rebalance',
    coin: 'USDC',
    amount: 25000,
    units: 25000,
    date: '2026-04-02',
    recipientName: 'Treasury (USDT swap)',
    recipientTIN: false,
    lots: [...DEMO_LOTS, { id: 'LOT-005', coin: 'USDC', units: 10000, acquisitionDate: '2025-09-01', costBasisPerUnit: 1.0000 }],
    ytdStablecoinProceeds: 0,
  },
];

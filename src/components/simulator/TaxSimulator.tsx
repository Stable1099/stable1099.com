import React, { useState, useMemo } from 'react';
import {
  analyzePayment,
  DEMO_SCENARIOS,
  DEMO_LOTS,
  type PaymentScenario,
  type TaxAnalysis,
  type AccountingMethod,
  type TransactionType,
  type Stablecoin,
  type StablecoinLot,
} from '../data/tax-engine';

// ── Colors (atlas palette on dark BG) ────────────────────────────────
const BG       = '#0a0e17';
const BG_CARD  = '#111827';
const GRID     = '#1a1f2a';
const LABEL_DIM    = '#4b5563';
const LABEL_MID    = '#9ca3af';
const LABEL_BRIGHT = '#f9fafb';
const AMBER    = '#fbbf24';
const BLUE     = '#60a5fa';
const EMERALD  = '#34d399';
const PINK     = '#f472b6';
const ORANGE   = '#fb923c';
const CYAN     = '#38bdf8';
const PURPLE   = '#c084fc';
const TEAL     = '#0D9488';

// ── Chart dimensions ─────────────────────────────────────────────────
const W = 860;
const H = 520;
const PAD = { top: 60, right: 40, bottom: 40, left: 40 };

// ── Form colors ──────────────────────────────────────────────────────
const FORM_COLORS: Record<string, string> = {
  '1099-NEC':  EMERALD,
  '1099-MISC': BLUE,
  '1099-DA':   ORANGE,
  'W-2':       PURPLE,
};

const STATUS_COLORS: Record<string, string> = {
  required:     EMERALD,
  conditional:  AMBER,
  not_required: LABEL_DIM,
};

const METHOD_COLORS: Record<AccountingMethod, string> = {
  FIFO:        BLUE,
  LIFO:        ORANGE,
  HIFO:        PINK,
  SPECIFIC_ID: CYAN,
};

// ── Transaction type labels ──────────────────────────────────────────
const TX_LABELS: Record<TransactionType, string> = {
  contractor_payment: 'Contractor Payment',
  vendor_payment:     'Vendor Payment',
  treasury_rebalance: 'Treasury Rebalance',
  payroll:            'Payroll',
  settlement:         'Invoice Settlement',
  conversion:         'Fiat Conversion',
  transfer:           'Wallet Transfer',
};

// ── Sub-components ───────────────────────────────────────────────────

function FormCard({ form, index, hovered, onHover }: {
  form: TaxAnalysis['forms'][0];
  index: number;
  hovered: number | null;
  onHover: (i: number | null) => void;
}) {
  const x = PAD.left + index * 200;
  const y = PAD.top + 20;
  const w = 180;
  const h = 120;
  const color = FORM_COLORS[form.form] || LABEL_MID;
  const statusColor = STATUS_COLORS[form.filing];
  const isHovered = hovered === index;
  const opacity = hovered === null || isHovered ? 1 : 0.4;

  return (
    <g style={{ transition: 'opacity 180ms ease', opacity }}>
      {/* Glow on hover */}
      {isHovered && (
        <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} rx={12}
          fill={color} fillOpacity={0.08} />
      )}
      {/* Card background */}
      <rect x={x} y={y} width={w} height={h} rx={8}
        fill={BG_CARD}
        stroke={isHovered ? color : GRID}
        strokeWidth={isHovered ? 1.5 : 1}
      />
      {/* Status indicator */}
      <circle cx={x + 14} cy={y + 16} r={4} fill={statusColor} />
      <text x={x + 24} y={y + 20} fill={statusColor} fontSize={9}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={600}
        textTransform="uppercase">
        {form.filing.replace('_', ' ')}
      </text>
      {/* Form name */}
      <text x={x + 14} y={y + 44} fill={color} fontSize={16}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>
        {form.form}
      </text>
      {/* Amount */}
      <text x={x + 14} y={y + 66} fill={LABEL_BRIGHT} fontSize={13}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={600}>
        ${form.amount.toLocaleString()}
      </text>
      {/* Box info */}
      <text x={x + 14} y={y + 84} fill={LABEL_DIM} fontSize={9}
        fontFamily="'IBM Plex Sans', sans-serif">
        {form.box.length > 28 ? form.box.slice(0, 28) + '...' : form.box}
      </text>
      {/* Due date */}
      <text x={x + 14} y={y + 102} fill={LABEL_DIM} fontSize={9}
        fontFamily="'IBM Plex Sans', sans-serif">
        {form.dueDate !== 'N/A' ? `Due: ${form.dueDate}` : ''}
      </text>
      {/* Hover target */}
      <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8}
        fill="transparent"
        onMouseEnter={() => onHover(index)}
        onMouseLeave={() => onHover(null)}
        style={{ cursor: 'pointer' }}
      />
    </g>
  );
}

function CostBasisBars({ analysis, selectedMethod }: {
  analysis: TaxAnalysis;
  selectedMethod: AccountingMethod;
}) {
  const methods: AccountingMethod[] = ['FIFO', 'LIFO', 'HIFO', 'SPECIFIC_ID'];
  const barY = PAD.top + 180;
  const barH = 28;
  const maxBarW = W - PAD.left - PAD.right - 160;

  // Find max absolute gain/loss for scaling
  const allGains = methods.map(m => Math.abs(analysis.costBasis[m].totalGainLoss));
  const maxGain = Math.max(...allGains, 1); // prevent division by zero

  return (
    <g>
      {/* Section header */}
      <text x={PAD.left} y={barY - 16} fill={LABEL_MID} fontSize={11}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={600}
        letterSpacing="0.06em">
        COST-BASIS COMPARISON
      </text>

      {methods.map((m, i) => {
        const result = analysis.costBasis[m];
        const gain = result.totalGainLoss;
        const barW = Math.max(2, (Math.abs(gain) / maxGain) * (maxBarW * 0.5));
        const midX = PAD.left + 120 + maxBarW * 0.25;
        const yPos = barY + i * (barH + 12);
        const isGain = gain >= 0;
        const color = METHOD_COLORS[m];
        const isSelected = m === selectedMethod;

        return (
          <g key={m}>
            {/* Method label */}
            <text x={PAD.left} y={yPos + barH / 2 + 4} fill={isSelected ? LABEL_BRIGHT : LABEL_MID}
              fontSize={11} fontFamily="'IBM Plex Mono', monospace"
              fontWeight={isSelected ? 700 : 400}>
              {m.replace('_', ' ')}
            </text>

            {/* Zero line */}
            <line x1={midX} y1={yPos} x2={midX} y2={yPos + barH}
              stroke={GRID} strokeWidth={1} />

            {/* Bar */}
            <rect
              x={isGain ? midX : midX - barW}
              y={yPos + 2}
              width={barW}
              height={barH - 4}
              rx={4}
              fill={color}
              fillOpacity={isSelected ? 0.9 : 0.4}
              stroke={isSelected ? color : 'none'}
              strokeWidth={isSelected ? 1.5 : 0}
            />

            {/* Gain/loss value */}
            <text
              x={isGain ? midX + barW + 8 : midX - barW - 8}
              y={yPos + barH / 2 + 4}
              textAnchor={isGain ? 'start' : 'end'}
              fill={isGain ? EMERALD : PINK}
              fontSize={11}
              fontFamily="'IBM Plex Mono', monospace"
              fontWeight={600}
            >
              {isGain ? '+' : ''}{gain.toFixed(2)}
            </text>

            {/* Selected indicator */}
            {isSelected && (
              <text
                x={W - PAD.right}
                y={yPos + barH / 2 + 4}
                textAnchor="end"
                fill={TEAL}
                fontSize={9}
                fontFamily="'IBM Plex Mono', monospace"
                fontWeight={700}
              >
                SELECTED
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

function DeMinimisGauge({ analysis }: { analysis: TaxAnalysis }) {
  const gaugeY = PAD.top + 370;
  const gaugeW = W - PAD.left - PAD.right;
  const { qualifyingStablecoin: qs } = analysis.deMinimis;
  const fillPct = Math.min(1, qs.ytdProceeds / qs.threshold);
  const fillW = fillPct * gaugeW;

  // Color ramp: green < 60%, amber 60-90%, pink > 90%
  const barColor = fillPct < 0.6 ? EMERALD : fillPct < 0.9 ? AMBER : PINK;

  return (
    <g>
      {/* Section header */}
      <text x={PAD.left} y={gaugeY - 16} fill={LABEL_MID} fontSize={11}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={600}
        letterSpacing="0.06em">
        DE MINIMIS THRESHOLD MONITOR
      </text>

      {/* Track */}
      <rect x={PAD.left} y={gaugeY} width={gaugeW} height={24} rx={6}
        fill={GRID} />

      {/* Fill */}
      <rect x={PAD.left} y={gaugeY} width={Math.max(6, fillW)} height={24} rx={6}
        fill={barColor} fillOpacity={0.75} />

      {/* Threshold marker at $10k */}
      <line x1={PAD.left + gaugeW} y1={gaugeY - 4} x2={PAD.left + gaugeW} y2={gaugeY + 28}
        stroke={PINK} strokeWidth={1.5} strokeDasharray="3 3" />

      {/* Labels */}
      <text x={PAD.left + 8} y={gaugeY + 16} fill={BG} fontSize={10}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>
        ${qs.ytdProceeds.toLocaleString()}
      </text>
      <text x={PAD.left + gaugeW} y={gaugeY + 44} textAnchor="end"
        fill={LABEL_DIM} fontSize={9} fontFamily="'IBM Plex Sans', sans-serif">
        $10,000 threshold
      </text>
      <text x={PAD.left} y={gaugeY + 44}
        fill={qs.exceedsThreshold ? PINK : EMERALD} fontSize={9}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={600}>
        {qs.exceedsThreshold
          ? 'THRESHOLD EXCEEDED — Full 1099-DA reporting required'
          : `$${qs.remaining.toLocaleString()} remaining under optional reporting method`}
      </text>
    </g>
  );
}

function WarningStrip({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  const startY = PAD.top + 430;

  return (
    <g>
      <text x={PAD.left} y={startY} fill={AMBER} fontSize={11}
        fontFamily="'IBM Plex Mono', monospace" fontWeight={600}
        letterSpacing="0.06em">
        WARNINGS
      </text>
      {warnings.map((w, i) => (
        <g key={i}>
          <text x={PAD.left + 12} y={startY + 20 + i * 18} fill={AMBER} fontSize={10}
            fontFamily="'IBM Plex Sans', sans-serif">
            {w.length > 100 ? w.slice(0, 100) + '...' : w}
          </text>
        </g>
      ))}
    </g>
  );
}

// ── Input Panel (HTML, not SVG) ──────────────────────────────────────

function InputPanel({ scenario, onChange }: {
  scenario: PaymentScenario;
  onChange: (s: PaymentScenario) => void;
}) {
  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '0.5rem 0.75rem',
    border: '1px solid #334155',
    borderRadius: '6px',
    fontFamily: "'Inter', sans-serif",
    fontSize: '0.875rem',
    color: '#f1f5f9',
    background: '#1e293b',
    marginBottom: '1rem',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontFamily: "'IBM Plex Mono', monospace",
    fontSize: '0.72rem',
    fontWeight: 600,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.06em',
    color: '#64748b',
    marginBottom: '0.35rem',
  };

  return (
    <div style={{
      background: '#111827',
      border: '1px solid rgba(148,163,184,0.1)',
      borderRadius: '10px',
      padding: '1.5rem',
    }}>
      <div style={{
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: '0.8rem',
        fontWeight: 700,
        color: TEAL,
        marginBottom: '1.25rem',
        textTransform: 'uppercase' as const,
        letterSpacing: '0.08em',
      }}>
        Payment Scenario
      </div>

      <label style={labelStyle}>Transaction Type</label>
      <select
        style={inputStyle}
        value={scenario.type}
        onChange={(e) => onChange({ ...scenario, type: e.target.value as TransactionType })}
      >
        {Object.entries(TX_LABELS).map(([k, v]) => (
          <option key={k} value={k}>{v}</option>
        ))}
      </select>

      <label style={labelStyle}>Stablecoin</label>
      <select
        style={inputStyle}
        value={scenario.coin}
        onChange={(e) => onChange({ ...scenario, coin: e.target.value as Stablecoin })}
      >
        {['USDC', 'USDT', 'USDP', 'USDG', 'PYUSD'].map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>

      <label style={labelStyle}>Payment Amount (USD)</label>
      <input
        style={inputStyle}
        type="number"
        min={0}
        value={scenario.amount}
        onChange={(e) => {
          const v = Number(e.target.value);
          onChange({ ...scenario, amount: v, units: v });
        }}
      />

      <label style={labelStyle}>Recipient Name</label>
      <input
        style={inputStyle}
        type="text"
        value={scenario.recipientName}
        onChange={(e) => onChange({ ...scenario, recipientName: e.target.value })}
      />

      <label style={labelStyle}>YTD Stablecoin Proceeds</label>
      <input
        style={inputStyle}
        type="number"
        min={0}
        value={scenario.ytdStablecoinProceeds}
        onChange={(e) => onChange({ ...scenario, ytdStablecoinProceeds: Number(e.target.value) })}
      />

      <label style={{
        ...labelStyle,
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        cursor: 'pointer',
        marginBottom: 0,
      }}>
        <input
          type="checkbox"
          checked={scenario.recipientTIN}
          onChange={(e) => onChange({ ...scenario, recipientTIN: e.target.checked })}
          style={{ accentColor: TEAL }}
        />
        W-9 / TIN on file
      </label>
    </div>
  );
}

// ── Preset Selector ──────────────────────────────────────────────────

function PresetSelector({ onSelect }: { onSelect: (s: PaymentScenario) => void }) {
  const presets = [
    { label: 'Contractor $5K', index: 0 },
    { label: 'Vendor $12K (over threshold)', index: 1 },
    { label: 'Treasury $25K rebalance', index: 2 },
  ];

  return (
    <div style={{
      display: 'flex',
      gap: '0.5rem',
      marginBottom: '1rem',
      flexWrap: 'wrap' as const,
    }}>
      {presets.map((p) => (
        <button
          key={p.index}
          onClick={() => onSelect(DEMO_SCENARIOS[p.index])}
          style={{
            padding: '0.4rem 0.75rem',
            borderRadius: '6px',
            border: `1px solid rgba(148,163,184,0.2)`,
            background: 'transparent',
            color: LABEL_MID,
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '0.72rem',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = TEAL;
            e.currentTarget.style.color = LABEL_BRIGHT;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'rgba(148,163,184,0.2)';
            e.currentTarget.style.color = LABEL_MID;
          }}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────

export function TaxSimulator() {
  const [scenario, setScenario] = useState<PaymentScenario>(DEMO_SCENARIOS[0]);
  const [selectedMethod, setSelectedMethod] = useState<AccountingMethod>('FIFO');
  const [hoveredForm, setHoveredForm] = useState<number | null>(null);

  const analysis = useMemo(() => analyzePayment(scenario), [scenario]);

  // Dynamic height based on warnings
  const warningCount = analysis.warnings.length;
  const dynamicH = H + (warningCount > 2 ? (warningCount - 2) * 18 : 0);

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '300px 1fr',
      gap: '1.5rem',
      alignItems: 'start',
      fontFamily: "'IBM Plex Mono', monospace",
    }}>
      {/* Left panel: inputs */}
      <div>
        <PresetSelector onSelect={setScenario} />
        <InputPanel scenario={scenario} onChange={setScenario} />

        {/* Method selector */}
        <div style={{
          background: '#111827',
          border: '1px solid rgba(148,163,184,0.1)',
          borderRadius: '10px',
          padding: '1.25rem',
          marginTop: '1rem',
        }}>
          <div style={{
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: '0.72rem',
            fontWeight: 600,
            color: LABEL_DIM,
            textTransform: 'uppercase' as const,
            letterSpacing: '0.06em',
            marginBottom: '0.75rem',
          }}>
            Accounting Method
          </div>
          {(['FIFO', 'LIFO', 'HIFO', 'SPECIFIC_ID'] as AccountingMethod[]).map((m) => (
            <label key={m} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              cursor: 'pointer',
              marginBottom: '0.5rem',
              fontSize: '0.8rem',
              color: selectedMethod === m ? LABEL_BRIGHT : LABEL_MID,
              fontWeight: selectedMethod === m ? 600 : 400,
            }}>
              <input
                type="radio"
                name="method"
                value={m}
                checked={selectedMethod === m}
                onChange={() => setSelectedMethod(m)}
                style={{ accentColor: METHOD_COLORS[m] }}
              />
              <span style={{ color: METHOD_COLORS[m], fontWeight: 600 }}>{m.replace('_', ' ')}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Right panel: SVG visualization */}
      <div>
        {/* Summary bar */}
        <div style={{
          background: '#111827',
          border: '1px solid rgba(148,163,184,0.1)',
          borderRadius: '10px',
          padding: '1rem 1.25rem',
          marginBottom: '1rem',
          fontSize: '0.84rem',
          color: LABEL_MID,
          lineHeight: 1.6,
          fontFamily: "'IBM Plex Sans', sans-serif",
        }}>
          <span style={{ color: TEAL, fontWeight: 600 }}>Analysis: </span>
          {analysis.summary}
        </div>

        {/* SVG Chart */}
        <div style={{
          width: '100%',
          maxWidth: `${W}px`,
          fontFamily: "'IBM Plex Mono', monospace",
        }}>
          <svg
            viewBox={`0 0 ${W} ${dynamicH}`}
            style={{ width: '100%', height: 'auto' }}
            role="img"
            aria-label={`Tax analysis for ${scenario.type}: ${analysis.summary}`}
          >
            <rect x={0} y={0} width={W} height={dynamicH} fill={BG} rx={8} />

            {/* Legend */}
            {[
              { color: EMERALD, label: 'Required' },
              { color: AMBER, label: 'Conditional' },
              { color: LABEL_DIM, label: 'Not Required' },
            ].map((item, i) => {
              const lx = PAD.left + i * 120;
              return (
                <g key={i}>
                  <rect x={lx} y={PAD.top - 32} width={10} height={10} rx={2}
                    fill={item.color} fillOpacity={0.7} />
                  <text x={lx + 14} y={PAD.top - 23} fill={LABEL_MID} fontSize={9}
                    fontFamily="'IBM Plex Sans', sans-serif">
                    {item.label}
                  </text>
                </g>
              );
            })}

            {/* Section: Forms triggered */}
            <text x={PAD.left} y={PAD.top + 6} fill={LABEL_MID} fontSize={11}
              fontFamily="'IBM Plex Mono', monospace" fontWeight={600}
              letterSpacing="0.06em">
              IRS FORMS TRIGGERED
            </text>

            {/* Form cards — render non-hovered first, hovered last for z-order */}
            {analysis.forms
              .filter((_, i) => i !== hoveredForm)
              .map((form, _, arr) => {
                const realIndex = analysis.forms.indexOf(form);
                return (
                  <FormCard key={realIndex} form={form} index={realIndex}
                    hovered={hoveredForm} onHover={setHoveredForm} />
                );
              })}
            {hoveredForm !== null && (
              <FormCard form={analysis.forms[hoveredForm]} index={hoveredForm}
                hovered={hoveredForm} onHover={setHoveredForm} />
            )}

            {/* Tooltip for hovered form */}
            {hoveredForm !== null && analysis.forms[hoveredForm] && (() => {
              const form = analysis.forms[hoveredForm];
              const tipX = PAD.left + hoveredForm * 200;
              const tipY = PAD.top + 148;
              const tipW = 360;
              const tipH = 36;
              let boxX = tipX;
              if (boxX + tipW > W - 8) boxX = W - tipW - 8;
              if (boxX < 8) boxX = 8;

              return (
                <g>
                  <rect x={boxX} y={tipY} width={tipW} height={tipH} rx={4}
                    fill="#111827" stroke={FORM_COLORS[form.form] || LABEL_MID}
                    strokeWidth={1} strokeOpacity={0.6} />
                  <text x={boxX + 10} y={tipY + 14} fill={LABEL_MID} fontSize={9}
                    fontFamily="'IBM Plex Sans', sans-serif">
                    {form.reason}
                  </text>
                  <text x={boxX + 10} y={tipY + 28} fill={form.note?.includes('WARNING') ? PINK : LABEL_DIM}
                    fontSize={8} fontFamily="'IBM Plex Sans', sans-serif">
                    {(form.note || '').length > 60 ? (form.note || '').slice(0, 60) + '...' : form.note}
                  </text>
                </g>
              );
            })()}

            {/* Cost basis comparison bars */}
            <CostBasisBars analysis={analysis} selectedMethod={selectedMethod} />

            {/* De minimis gauge */}
            <DeMinimisGauge analysis={analysis} />

            {/* Warnings */}
            <WarningStrip warnings={analysis.warnings} />
          </svg>
        </div>
      </div>
    </div>
  );
}

export default TaxSimulator;

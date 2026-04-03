import React, { useState, useEffect, useRef } from 'react';

// ── Colors (atlas palette on dark BG) ────────────────────────────────
const BG         = '#0a0e17';
const BG_CARD    = '#111827';
const GRID       = '#1a1f2a';
const TRACK      = '#1e293b';
const LABEL_DIM  = '#4b5563';
const LABEL_MID  = '#9ca3af';
const LABEL_BRIGHT = '#f9fafb';
const AMBER      = '#fbbf24';
const BLUE       = '#60a5fa';
const EMERALD    = '#34d399';
const PINK       = '#f472b6';
const ORANGE     = '#fb923c';
const CYAN       = '#38bdf8';
const PURPLE     = '#c084fc';
const TEAL       = '#0D9488';

// ── Geometry ─────────────────────────────────────────────────────────
const W = 860;
const H = 520;
const PAD = { top: 100, right: 60, bottom: 100, left: 60 };
const PLOT_W = W - PAD.left - PAD.right;
const TRACK_Y = 240;

// Staggered stem heights: three tiers per side to avoid label collision
const STEM_HEIGHTS = [38, 66, 94];

// ── Data ─────────────────────────────────────────────────────────────

interface Milestone {
  id: string;
  date: string;
  sortDate: string;
  title: string;
  shortTitle: string;    // abbreviated for inline label
  description: string;
  impact: string;
  color: string;
  form?: string;
  above: boolean;
  status: 'past' | 'current' | 'upcoming';
}

const MILESTONES: Milestone[] = [
  {
    id: 'da-proceeds',
    date: 'Jan 2025',
    sortDate: '2025-01-01',
    title: '1099-DA Gross Proceeds',
    shortTitle: '1099-DA Begins',
    description: 'Brokers begin reporting digital asset transaction proceeds to the IRS.',
    impact: 'First year of Form 1099-DA. Good-faith transition relief applies.',
    color: ORANGE,
    form: '1099-DA',
    above: true,
    status: 'past',
  },
  {
    id: 'genius-signed',
    date: 'Jul 2025',
    sortDate: '2025-07-18',
    title: 'GENIUS Act Signed',
    shortTitle: 'GENIUS Signed',
    description: 'S.1582 signed into law, establishing federal stablecoin regulation.',
    impact: '18-month countdown begins. Reserve and audit rules defined.',
    color: PURPLE,
    above: false,
    status: 'past',
  },
  {
    id: 'cost-basis',
    date: 'Jan 2026',
    sortDate: '2026-01-01',
    title: 'Cost-Basis Reporting Begins',
    shortTitle: 'Cost Basis Starts',
    description: 'Brokers must report cost basis and gain/loss for digital assets.',
    impact: 'Businesses must apply FIFO/LIFO/HIFO consistently all year.',
    color: BLUE,
    form: '1099-DA',
    above: false,
    status: 'current',
  },
  {
    id: 'da-filed',
    date: 'Mar 2026',
    sortDate: '2026-03-01',
    title: 'First 1099-DAs Filed',
    shortTitle: 'DAs Filed',
    description: 'Brokers file first 1099-DAs for 2025 tax year transactions.',
    impact: 'Transition relief ends. De minimis thresholds now apply.',
    color: ORANGE,
    form: '1099-DA',
    above: true,
    status: 'past',
  },
  {
    id: 'occ-rules',
    date: 'Mar 2026',
    sortDate: '2026-03-15',
    title: 'OCC Proposed Rules',
    shortTitle: 'OCC Rules',
    description: 'OCC issues Bulletin 2026-3 for GENIUS Act implementation.',
    impact: 'Comment period for banks and nonbank issuers opens.',
    color: PURPLE,
    above: false,
    status: 'past',
  },
  {
    id: 'today',
    date: 'Apr 2026',
    sortDate: '2026-04-03',
    title: 'You Are Here',
    shortTitle: 'YOU ARE HERE',
    description: 'Cost-basis tracking active. Accounting method must be selected.',
    impact: 'Every payment from now requires cost-basis documentation.',
    color: TEAL,
    above: true,
    status: 'current',
  },
  {
    id: 'regs-due',
    date: 'Jul 2026',
    sortDate: '2026-07-18',
    title: 'Final Regs Due',
    shortTitle: 'Final Regs Due',
    description: 'Regulators must issue final GENIUS Act rules within one year.',
    impact: 'If issued, GENIUS Act takes effect 120 days later.',
    color: AMBER,
    above: false,
    status: 'upcoming',
  },
  {
    id: 'genius-effect',
    date: 'Jan 2027',
    sortDate: '2027-01-18',
    title: 'GENIUS Act Takes Effect',
    shortTitle: 'GENIUS Active',
    description: 'Full compliance: 1:1 reserves, monthly audits, AML reporting.',
    impact: 'No further grace period. Infrastructure must be in place.',
    color: PINK,
    above: true,
    status: 'upcoming',
  },
  {
    id: 'da-basis-filed',
    date: 'Mar 2027',
    sortDate: '2027-03-01',
    title: 'Cost-Basis 1099-DAs Filed',
    shortTitle: 'Basis DAs Filed',
    description: 'Brokers file 1099-DAs with full cost-basis data for 2026.',
    impact: 'Businesses without records face remediation costs.',
    color: ORANGE,
    form: '1099-DA',
    above: false,
    status: 'upcoming',
  },
];

// Sort by date
const SORTED = [...MILESTONES].sort((a, b) => a.sortDate.localeCompare(b.sortDate));

// Assign stagger tiers: cycle through heights per side (above/below)
let aboveCount = 0;
let belowCount = 0;
const TIERS: number[] = SORTED.map(m => {
  if (m.above) {
    return STEM_HEIGHTS[aboveCount++ % STEM_HEIGHTS.length];
  } else {
    return STEM_HEIGHTS[belowCount++ % STEM_HEIGHTS.length];
  }
});

// Date range
const START = new Date('2024-10-01').getTime();
const END = new Date('2027-06-01').getTime();
const RANGE = END - START;

function dateToX(iso: string): number {
  const t = new Date(iso).getTime();
  const pct = (t - START) / RANGE;
  return PAD.left + pct * PLOT_W;
}

// ── Text wrapping helper ─────────────────────────────────────────────
// Approximate: ~5.4px per character at fontSize 9 with IBM Plex Sans
function wrapText(text: string, maxWidth: number, charWidth: number = 5.4): string[] {
  const maxChars = Math.floor(maxWidth / charWidth);
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (test.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// ── Animation ────────────────────────────────────────────────────────
const CYCLE_COUNT = 3;
const STEP_MS = 800;

// ── Sub-components ───────────────────────────────────────────────────

function TrackLine() {
  const todayX = dateToX('2026-04-03');
  return (
    <g>
      {/* Background track */}
      <line x1={PAD.left} y1={TRACK_Y} x2={W - PAD.right} y2={TRACK_Y}
        stroke={TRACK} strokeWidth={3} strokeLinecap="round" />

      {/* Year markers */}
      {['2025', '2026', '2027'].map(year => {
        const x = dateToX(`${year}-01-01`);
        return (
          <g key={year}>
            <line x1={x} y1={TRACK_Y - 12} x2={x} y2={TRACK_Y + 12}
              stroke={GRID} strokeWidth={1} />
            <text x={x} y={TRACK_Y + 30} textAnchor="middle"
              fill={LABEL_DIM} fontSize={11} fontFamily="'IBM Plex Mono', monospace"
              fontWeight={600}>
              {year}
            </text>
          </g>
        );
      })}

      {/* "Today" marker line — prominent */}
      <line x1={todayX} y1={PAD.top - 30}
        x2={todayX} y2={H - PAD.bottom + 30}
        stroke={TEAL} strokeWidth={1.5} strokeDasharray="4 4" strokeOpacity={0.4} />
    </g>
  );
}

function YouAreHereGlow({ x, y }: { x: number; y: number }) {
  return (
    <g>
      {/* Outer pulsing ring — large, slow */}
      <circle cx={x} cy={y} r={24} fill={TEAL} fillOpacity={0.03}>
        <animate attributeName="r" values="20;32;20" dur="3s" repeatCount="indefinite" />
        <animate attributeName="fillOpacity" values="0.06;0.01;0.06" dur="3s" repeatCount="indefinite" />
      </circle>
      {/* Middle pulsing ring */}
      <circle cx={x} cy={y} r={16} fill={TEAL} fillOpacity={0.06}>
        <animate attributeName="r" values="14;22;14" dur="2.4s" repeatCount="indefinite" />
        <animate attributeName="fillOpacity" values="0.1;0.02;0.1" dur="2.4s" repeatCount="indefinite" />
      </circle>
      {/* Inner glow ring */}
      <circle cx={x} cy={y} r={11} fill={TEAL} fillOpacity={0.1}>
        <animate attributeName="r" values="10;15;10" dur="1.8s" repeatCount="indefinite" />
        <animate attributeName="fillOpacity" values="0.15;0.04;0.15" dur="1.8s" repeatCount="indefinite" />
      </circle>
      {/* Solid core */}
      <circle cx={x} cy={y} r={9} fill={TEAL} fillOpacity={0.95} />
      {/* Bright center pip */}
      <circle cx={x} cy={y} r={3} fill="#ffffff" fillOpacity={0.9} />
    </g>
  );
}

function MilestoneNode({ m, index, stemH, isHovered, isLit, onHover }: {
  m: Milestone;
  index: number;
  stemH: number;
  isHovered: boolean;
  isLit: boolean;
  onHover: (i: number | null) => void;
}) {
  const x = dateToX(m.sortDate);
  const active = isHovered || isLit;
  const r = m.id === 'today' ? 0 : (m.status === 'current' ? 7 : 5);
  const dotY = m.above ? TRACK_Y - stemH : TRACK_Y + stemH;
  const isToday = m.id === 'today';

  return (
    <g>
      {/* Stem line from track to dot */}
      <line x1={x} y1={TRACK_Y}
        x2={x} y2={dotY}
        stroke={m.color}
        strokeWidth={active ? 2 : 1}
        strokeOpacity={active ? 0.8 : 0.25}
        style={{ transition: 'all 200ms ease' }}
      />

      {/* Dot on track */}
      <circle cx={x} cy={TRACK_Y} r={3.5}
        fill={m.color} fillOpacity={active ? 1 : 0.5} />

      {/* "You Are Here" gets special pulsing glow */}
      {isToday ? (
        <YouAreHereGlow x={x} y={dotY} />
      ) : (
        <>
          {/* Glow ring on hover */}
          {active && (
            <circle cx={x} cy={dotY}
              r={r + 8} fill={m.color} fillOpacity={0.08} />
          )}
          {/* Milestone dot */}
          <circle cx={x} cy={dotY}
            r={active ? r + 1 : r}
            fill={m.color}
            fillOpacity={active ? 1 : 0.7}
            style={{ transition: 'all 200ms ease' }}
          />
        </>
      )}

      {/* Date label */}
      <text x={x} y={m.above ? dotY - (isToday ? 16 : 12) : dotY + (isToday ? 20 : 16)}
        textAnchor="middle"
        fill={active ? m.color : LABEL_DIM}
        fontSize={isToday ? 10 : 8.5}
        fontFamily="'IBM Plex Mono', monospace"
        fontWeight={isToday ? 700 : 600}
        style={{ transition: 'fill 200ms ease' }}
      >
        {m.date}
      </text>

      {/* Title label */}
      <text x={x} y={m.above ? dotY - (isToday ? 28 : 24) : dotY + (isToday ? 32 : 28)}
        textAnchor="middle"
        fill={isToday ? TEAL : (active ? LABEL_BRIGHT : LABEL_MID)}
        fontSize={isToday ? 8.5 : 7.5}
        fontFamily="'IBM Plex Sans', sans-serif"
        fontWeight={isToday ? 700 : (active ? 600 : 400)}
        letterSpacing={isToday ? '0.08em' : undefined}
        style={{ transition: 'fill 200ms ease' }}
      >
        {m.shortTitle}
      </text>

      {/* Invisible hover target */}
      <rect
        x={x - 28} y={Math.min(dotY - 36, TRACK_Y - 10)}
        width={56} height={Math.abs(dotY - TRACK_Y) + 46}
        fill="transparent"
        onMouseEnter={() => onHover(index)}
        onMouseLeave={() => onHover(null)}
        style={{ cursor: 'pointer' }}
      />
    </g>
  );
}

function Tooltip({ m, stemH }: { m: Milestone; stemH: number }) {
  const x = dateToX(m.sortDate);
  const boxW = 300;
  const textW = boxW - 20; // 10px padding each side

  // Wrap description and impact
  const descLines = wrapText(m.description, textW);
  const impactLines = wrapText(m.impact, textW);
  const LINE_H = 13;
  const badgeH = 26;
  const gapAfterBadge = 4;
  const gapBetweenSections = 6;
  const boxH = badgeH + gapAfterBadge
    + descLines.length * LINE_H
    + gapBetweenSections
    + impactLines.length * LINE_H
    + 12; // bottom padding

  const dotY = m.above ? TRACK_Y - stemH : TRACK_Y + stemH;
  const tipY = m.above
    ? Math.max(4, dotY - 36 - boxH)
    : Math.min(H - boxH - 4, dotY + 36);

  let boxX = x - boxW / 2;
  if (boxX < 8) boxX = 8;
  if (boxX + boxW > W - 8) boxX = W - boxW - 8;

  // Vertical positions for text
  let textY = tipY + badgeH + gapAfterBadge;

  return (
    <g>
      {/* Connector */}
      <line x1={x} y1={m.above ? dotY - 14 : dotY + 14}
        x2={x} y2={m.above ? tipY + boxH : tipY}
        stroke={m.color} strokeOpacity={0.3} strokeWidth={1} />

      {/* Box */}
      <rect x={boxX} y={tipY} width={boxW} height={boxH} rx={6}
        fill={BG_CARD} stroke={m.color} strokeWidth={1} strokeOpacity={0.5} />

      {/* Status badge */}
      <rect x={boxX + 8} y={tipY + 8} width={56} height={16} rx={3}
        fill={m.color} fillOpacity={0.15} />
      <text x={boxX + 36} y={tipY + 19} textAnchor="middle"
        fill={m.color} fontSize={8} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>
        {m.status.toUpperCase()}
      </text>

      {/* Form badge */}
      {m.form && (
        <>
          <rect x={boxX + 70} y={tipY + 8} width={52} height={16} rx={3}
            fill={ORANGE} fillOpacity={0.15} />
          <text x={boxX + 96} y={tipY + 19} textAnchor="middle"
            fill={ORANGE} fontSize={8} fontFamily="'IBM Plex Mono', monospace" fontWeight={700}>
            {m.form}
          </text>
        </>
      )}

      {/* Description lines */}
      {descLines.map((line, i) => (
        <text key={`d${i}`} x={boxX + 10} y={textY + i * LINE_H + 10}
          fill={LABEL_MID} fontSize={9} fontFamily="'IBM Plex Sans', sans-serif">
          {line}
        </text>
      ))}

      {/* Impact lines */}
      {impactLines.map((line, i) => (
        <text key={`i${i}`}
          x={boxX + 10}
          y={textY + descLines.length * LINE_H + gapBetweenSections + i * LINE_H + 10}
          fill={m.color} fontSize={9}
          fontFamily="'IBM Plex Sans', sans-serif" fontWeight={600}>
          {line}
        </text>
      ))}
    </g>
  );
}

// ── Phase Regions ────────────────────────────────────────────────────

function PhaseRegions() {
  const phases = [
    { label: 'TRANSITION RELIEF', start: '2025-01-01', end: '2025-12-31', color: EMERALD },
    { label: 'COST-BASIS ACTIVE', start: '2026-01-01', end: '2026-12-31', color: BLUE },
    { label: 'GENIUS ACT', start: '2027-01-01', end: '2027-06-01', color: PINK },
  ];

  return (
    <g>
      {phases.map((p, i) => {
        const x1 = dateToX(p.start);
        const x2 = dateToX(p.end);
        return (
          <g key={i}>
            <rect x={x1} y={TRACK_Y - 6} width={x2 - x1} height={12} rx={3}
              fill={p.color} fillOpacity={0.08} />
            <text x={(x1 + x2) / 2} y={TRACK_Y + 48}
              textAnchor="middle" fill={p.color} fillOpacity={0.5}
              fontSize={8} fontFamily="'IBM Plex Mono', monospace"
              fontWeight={700} letterSpacing="0.08em">
              {p.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

// ── Legend ────────────────────────────────────────────────────────────

function Legend() {
  const items = [
    { color: ORANGE, label: '1099-DA' },
    { color: BLUE, label: 'Cost Basis' },
    { color: PURPLE, label: 'GENIUS Act' },
    { color: AMBER, label: 'Rulemaking' },
    { color: TEAL, label: 'You Are Here' },
    { color: PINK, label: 'Deadline' },
  ];

  return (
    <g>
      {items.map((item, i) => {
        const lx = PAD.left + i * 122;
        return (
          <g key={i}>
            <circle cx={lx + 5} cy={PAD.top - 56} r={4}
              fill={item.color} fillOpacity={0.8} />
            <text x={lx + 14} y={PAD.top - 53} fill={LABEL_MID} fontSize={9}
              fontFamily="'IBM Plex Sans', sans-serif">
              {item.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

// ── Main Component ───────────────────────────────────────────────────

export function ComplianceTimeline() {
  const [hovered, setHovered] = useState<number | null>(null);
  const [litIndex, setLitIndex] = useState<number | null>(null);
  const stepRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hoverRef = useRef<number | null>(null);

  hoverRef.current = hovered;

  useEffect(() => {
    const totalSteps = CYCLE_COUNT * SORTED.length;

    timerRef.current = setInterval(() => {
      if (hoverRef.current !== null) return;

      if (stepRef.current >= totalSteps) {
        setLitIndex(null);
        if (timerRef.current) clearInterval(timerRef.current);
        return;
      }

      setLitIndex(stepRef.current % SORTED.length);
      stepRef.current += 1;
    }, STEP_MS);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const effectiveLit = hovered !== null ? null : litIndex;

  return (
    <div style={{
      width: '100%',
      maxWidth: `${W}px`,
      margin: '0 auto',
      fontFamily: "'IBM Plex Mono', monospace",
    }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto' }}
        role="img"
        aria-label="Stablecoin tax compliance timeline from 2025 through 2027, showing IRS Form 1099-DA milestones, GENIUS Act deadlines, and cost-basis reporting requirements"
      >
        <rect x={0} y={0} width={W} height={H} fill={BG} rx={8} />

        <Legend />
        <PhaseRegions />
        <TrackLine />

        {/* Render non-hovered milestones first */}
        {SORTED.filter((_, i) => i !== hovered).map((m) => {
          const realIndex = SORTED.indexOf(m);
          return (
            <MilestoneNode key={m.id} m={m} index={realIndex}
              stemH={TIERS[realIndex]}
              isHovered={false} isLit={effectiveLit === realIndex}
              onHover={setHovered} />
          );
        })}

        {/* Render hovered milestone last (on top) */}
        {hovered !== null && (
          <>
            <MilestoneNode m={SORTED[hovered]} index={hovered}
              stemH={TIERS[hovered]}
              isHovered={true} isLit={false} onHover={setHovered} />
            <Tooltip m={SORTED[hovered]} stemH={TIERS[hovered]} />
          </>
        )}
      </svg>
    </div>
  );
}

export default ComplianceTimeline;

import React from 'react';
import type { WeaveScope } from './LoomToolbar';

const INK = '#141414';
const GRAPH_BG = '#F0EEE8';
const GRID_LINE = '#A8A497';

type LegendSwatchKind =
  | 'solid_tracked'
  | 'checked_linked'
  | 'stripe_unlinked'
  | 'outline_protected'
  | 'thin_kept'
  | 'bar_bridge'
  | 'dashed_cut';

const LegendSwatch: React.FC<{ kind: LegendSwatchKind }> = ({ kind }) => {
  return (
    <svg
      width={kind === 'bar_bridge' ? 28 : 16}
      height={16}
      viewBox={kind === 'bar_bridge' ? '0 0 28 16' : '0 0 16 16'}
      aria-hidden="true"
      className="block shrink-0"
    >
      {kind === 'solid_tracked' && <rect x="0" y="1" width="14" height="14" fill={INK} />}

      {kind === 'checked_linked' && (
        <>
          <rect x="0" y="1" width="14" height="14" fill={GRAPH_BG} />
          {[0, 1].map((r) =>
            [0, 1].map((c) =>
              (r + c) % 2 === 0 ? (
                <rect
                  key={`${r}-${c}`}
                  x={c * 7}
                  y={1 + r * 7}
                  width="7"
                  height="7"
                  fill={INK}
                />
              ) : null,
            ),
          )}
          <rect x="0.5" y="1.5" width="13" height="13" fill="none" stroke={GRID_LINE} strokeWidth="0.75" />
        </>
      )}

      {kind === 'stripe_unlinked' && (
        <>
          <rect x="0.5" y="1.5" width="13" height="13" fill={GRAPH_BG} stroke={GRID_LINE} strokeWidth="1" />
          <rect x="5" y="1" width="4" height="14" fill={INK} />
        </>
      )}

      {kind === 'outline_protected' && (
        <rect x="1" y="2" width="12" height="12" fill={GRAPH_BG} stroke={INK} strokeWidth="2" />
      )}

      {kind === 'thin_kept' && (
        <>
          <rect x="0.5" y="1.5" width="13" height="13" fill={GRAPH_BG} stroke={GRID_LINE} strokeWidth="1" />
          <rect x="6" y="1" width="2" height="14" fill={INK} />
        </>
      )}

      {kind === 'bar_bridge' && <rect x="0" y="4" width="28" height="8" fill={INK} />}

      {kind === 'dashed_cut' && (
        <>
          <rect x="0.5" y="1.5" width="13" height="13" fill={GRAPH_BG} stroke={GRID_LINE} strokeWidth="1" />
          <line
            x1="7"
            y1="1"
            x2="7"
            y2="15"
            stroke={INK}
            strokeWidth="2"
            strokeDasharray="3 2"
          />
        </>
      )}
    </svg>
  );
};

interface LegendEntry {
  kind: LegendSwatchKind;
  title: string;
  description: string;
}

const LEGEND_ENTRIES: readonly LegendEntry[] = [
  {
    kind: 'solid_tracked',
    title: 'Solid = tracked',
    description: "Used to follow you across other companies' apps and sites. In Day view, a float shows it leaving.",
  },
  {
    kind: 'checked_linked',
    title: 'Checked = linked',
    description: 'Stored with your name, account or phone number.',
  },
  {
    kind: 'stripe_unlinked',
    title: 'Stripe = unlinked',
    description: 'Collected, but not tied to who you are.',
  },
  {
    kind: 'outline_protected',
    title: 'Outline = protected',
    description: 'Stays on your phone or is encrypted.',
  },
  {
    kind: 'thin_kept',
    title: 'Thin line = kept',
    description: 'Day view: data already collected, still held after you close the app.',
  },
  {
    kind: 'bar_bridge',
    title: 'Black bar = bridge',
    description: 'Data passing from one app to another.',
  },
  {
    kind: 'dashed_cut',
    title: 'Dashed = cut',
    description: 'Where you stopped a thread. What was taken before stays.',
  },
];

interface PatternLegendProps {
  scope: WeaveScope;
}

export const PatternLegend: React.FC<PatternLegendProps> = ({ scope }) => {
  const note =
    scope === 'day'
      ? 'Colour shows the app. Each column is one kind of data an app takes. Rows are hours, top to bottom.'
      : 'Colour shows the app. Columns are kinds of data. Each band is one day: its hours run top to bottom, and the grey line through it is the day passing.';

  return (
    <section
      aria-label="How to read this pattern"
      className="border-t border-[#141414] pt-4 pb-2"
    >
      <div className="flex flex-col xl:flex-row xl:items-stretch gap-4 xl:gap-0">
        <div className="xl:w-[220px] xl:pr-5 shrink-0 space-y-1">
          <h2 className="font-sans text-[18px] font-bold leading-tight text-[#141414]">
            How to read this pattern
          </h2>
          <p className="text-[11px] leading-snug text-[#3A3832]">{note}</p>
        </div>

        <div className="grid flex-1 grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-y-4 xl:gap-y-0">
          {LEGEND_ENTRIES.map((entry) => (
            <div
              key={entry.kind}
              className="xl:border-l border-[#C9C5B9] xl:px-3 first:xl:pl-4 last:xl:pr-0 space-y-1.5"
            >
              <LegendSwatch kind={entry.kind} />
              <div className="text-[11px] font-bold leading-snug text-[#141414]">
                {entry.title}
              </div>
              <p className="text-[10.5px] leading-snug text-[#3A3832]">
                {entry.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

import React from 'react';
import type { GenerativeMemoryData, VerdictValue } from '../../memory/types';
import {
  computeOverviewCounts,
  computeSignalStats,
  formatOutcomeLabel,
  getMechanismSentence,
  type ClothBlockLayout,
} from '../../memory/clothLayout';
import { getAppColour, getEffectiveVerdict, getVerdictLabel } from '../../memory/engine';

export type InspectorTab = 'overview' | 'inspect' | 'contest';

interface InspectorPanelProps {
  data: GenerativeMemoryData;
  activeTab: InspectorTab;
  blocks: ClothBlockLayout[];
  selectedBlock: ClothBlockLayout | null;
  isWeaving: boolean;
  savedVerdicts: Record<string, VerdictValue>;
  changedSettings: Record<string, boolean>;
  onSelectBlock: (blockId: string) => void;
  onSetVerdict: (blockId: string, verdict: VerdictValue) => void;
  onToggleSettingChanged: (blockId: string, checked: boolean) => void;
  onOpenAskForBlock: (blockId: string) => void;
}

const PAPER = '#F0EEE8';
const INK = '#141414';

export const BlockPatternSwatch: React.FC<{
  block: ClothBlockLayout;
  size?: number;
}> = ({ block, size = 30 }) => {
  const cell = size === 30 ? 6 : 6;
  const count = Math.ceil(size / cell);
  const stripeW = size === 30 ? 5 : 4;
  const stripes = Math.ceil(size / stripeW);
  const ev = block.inference.evidence;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="block shrink-0"
    >
      <rect x="0" y="0" width={size} height={size} fill={PAPER} />
      {block.isCross
        ? Array.from({ length: stripes }).map((_, i) => (
            <rect
              key={i}
              x={i * stripeW}
              y="0"
              width={stripeW}
              height={size}
              fill={i % 2 === 0 ? block.primaryColour : block.secondaryColour ?? INK}
            />
          ))
        : Array.from({ length: count }).map((_, r) =>
            Array.from({ length: count }).map((__, c) =>
              (r + c) % 2 === 0 ? (
                <rect
                  key={`${r}-${c}`}
                  x={c * cell}
                  y={r * cell}
                  width={cell}
                  height={cell}
                  fill={block.primaryColour}
                />
              ) : null,
            ),
          )}

      {ev === 'recorded' ? (
        <rect
          x="1.5"
          y="1.5"
          width={size - 3}
          height={size - 3}
          fill="none"
          stroke={INK}
          strokeWidth="3"
        />
      ) : ev === 'documented' ? (
        <>
          <rect
            x="0.75"
            y="0.75"
            width={size - 1.5}
            height={size - 1.5}
            fill="none"
            stroke={INK}
            strokeWidth="1.5"
          />
          <rect
            x="3.25"
            y="3.25"
            width={size - 6.5}
            height={size - 6.5}
            fill="none"
            stroke={INK}
            strokeWidth="1.5"
          />
        </>
      ) : (
        <rect
          x="1.5"
          y="1.5"
          width={size - 3}
          height={size - 3}
          fill="none"
          stroke={INK}
          strokeWidth="2.5"
          strokeDasharray="2.5 3"
        />
      )}
    </svg>
  );
};

const VERDICT_OPTIONS: ReadonlyArray<{ value: VerdictValue; label: string }> = [
  { value: 'matches', label: 'Matches me' },
  { value: 'wrong', label: 'Wrong' },
  { value: 'cant_tell', label: "Can't tell" },
  { value: 'missing_context', label: 'Right record, missing context' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  data,
  activeTab,
  blocks,
  selectedBlock,
  isWeaving,
  savedVerdicts,
  changedSettings,
  onSelectBlock,
  onSetVerdict,
  onToggleSettingChanged,
  onOpenAskForBlock,
}) => {
  const signalMap = new Map(data.signals.map((s) => [s.id, s]));
  const recordMap = new Map(data.records_outside_week.map((r) => [r.id, r]));

  if (activeTab === 'overview') {
    const counts = computeOverviewCounts(data);
    return (
      <section aria-label="Overview" data-testid="inspector-overview" className="space-y-5">
        <div className="space-y-1">
          <h2 className="font-sans text-[20px] font-bold leading-snug text-[#141414]">
            Your memory this week
          </h2>
          <p className="text-[12px] leading-snug text-[#3A3832]">{data.meta.week}</p>
        </div>

        <dl className="divide-y divide-[#C9C5B9] border-t border-b border-[#C9C5B9] text-[12.5px]">
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[#3A3832]">Records this week</dt>
            <dd className="font-bold text-[#141414]">{counts.totalRecordsThisWeek}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[#3A3832]">Companies&apos; own guesses</dt>
            <dd className="font-bold text-[#141414]">{counts.companiesOwnGuesses}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[#3A3832]">Documented mechanisms</dt>
            <dd className="font-bold text-[#141414]">{counts.documentedMechanisms}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[#3A3832]">Our hypotheses</dt>
            <dd className="font-bold text-[#141414]">{counts.ourHypotheses}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-[#3A3832]">Sensitive guesses hidden</dt>
            <dd className="font-bold text-[#141414]">{counts.sensitiveHidden}</dd>
          </div>
        </dl>

        <p className="text-[12.5px] leading-relaxed text-[#141414]">
          Click any block in the cloth to inspect how it was made.
        </p>

        <div className="border-t border-[#C9C5B9] pt-4 space-y-2.5">
          <h3 className="text-[12px] font-bold text-[#141414]">Open threads</h3>
          <ul className="space-y-2 text-[12px] leading-snug text-[#141414]">
            {data.open_threads.map((t, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  className="mt-1 inline-block h-2.5 w-2.5 shrink-0"
                  style={{ backgroundColor: getAppColour(data, t.app) }}
                  aria-hidden="true"
                />
                <div>
                  <span className="font-bold">{t.label}</span>
                  {t.since && (
                    <span className="block text-[11px] text-[#3A3832]">Since {t.since}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-[#C9C5B9] pt-4 space-y-2.5">
          <h3 className="text-[12px] font-bold text-[#141414]">Cuts you have already made</h3>
          <ul className="space-y-2 text-[11.5px] leading-snug text-[#141414]">
            {data.cuts.map((c, idx) => (
              <li key={idx} className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block w-6 border-t-2 border-dashed border-[#141414]"
                    aria-hidden="true"
                  />
                  <span className="text-[10.5px] font-bold text-[#3A3832]">{c.date}</span>
                </div>
                <div>{c.label}</div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  if (activeTab === 'contest') {
    return (
      <section aria-label="Contest" data-testid="inspector-contest" className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-sans text-[20px] font-bold leading-snug text-[#141414]">
            Contest at the source
          </h2>
          <p className="text-[12px] leading-snug text-[#3A3832]">
            Every visible guess, your verdict, and where a real setting exists.
          </p>
        </div>

        <ul className="divide-y divide-[#C9C5B9] border-t border-b border-[#C9C5B9]">
          {blocks.map((block) => {
            const inf = block.inference;
            const verdict = getEffectiveVerdict(inf, savedVerdicts);
            const isSelected = selectedBlock?.inference.id === inf.id;
            const checked = Boolean(changedSettings[inf.id]);

            return (
              <li
                key={inf.id}
                className={`py-3 space-y-1.5 ${isSelected ? 'bg-[#141414]/[0.05] px-2 -mx-2' : ''}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectBlock(inf.id)}
                    className="text-left font-sans text-[13.5px] font-bold text-[#141414] hover:underline underline-offset-2"
                  >
                    {block.title}
                  </button>
                  <span className="shrink-0 text-[11px] font-bold text-[#3A3832]">
                    {verdict ? getVerdictLabel(verdict) : 'No verdict yet'}
                  </span>
                </div>
                <p className="text-[11.5px] leading-snug text-[#3A3832]">
                  {inf.contest_at_source ?? 'No setting at the source.'}
                </p>
                {inf.contest_at_source && (
                  <label className="inline-flex items-center gap-2 text-[11px] text-[#141414] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => onToggleSettingChanged(inf.id, e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#141414] cursor-pointer"
                    />
                    <span>I changed this setting</span>
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  // INSPECT TAB
  if (!selectedBlock) {
    return (
      <section aria-label="Inspect" data-testid="inspector-inspect-empty" className="space-y-3">
        <h2 className="font-sans text-[20px] font-bold leading-snug text-[#141414]">
          {isWeaving ? 'Weaving your memory' : 'Select a block'}
        </h2>
        <p className="text-[12.5px] leading-relaxed text-[#3A3832]">
          {isWeaving
            ? 'Weaving 168 hours from your export. Come-back odds will open automatically when the cloth finishes, or click any block now.'
            : 'Click any woven block in the Inferred zone to trace the records that feed it and inspect how it was made.'}
        </p>
      </section>
    );
  }

  const inf = selectedBlock.inference;
  const verdict = getEffectiveVerdict(inf, savedVerdicts);
  const evidenceBorderClass =
    inf.evidence === 'recorded'
      ? 'border-[2px] border-solid border-[#141414]'
      : inf.evidence === 'documented'
        ? 'border-[4px] border-double border-[#141414]'
        : 'border-[2px] border-dotted border-[#141414]';

  const feedingRows = inf.fed_by
    .map(([sigId]) => signalMap.get(sigId))
    .filter(Boolean)
    .map((sig) => computeSignalStats(data, sig!));

  const linkedRecords = (inf.links ?? [])
    .map((id) => recordMap.get(id))
    .filter(Boolean);

  return (
    <section
      aria-label={`Inspect ${selectedBlock.title}`}
      data-testid="inspector-inspect"
      className="space-y-4"
    >
      {/* 1. 30px swatch, made_by_label, title (20px bold), right evidence tag with matching border */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <BlockPatternSwatch block={selectedBlock} size={30} />
          <div className="min-w-0">
            <div className="text-[11px] leading-snug text-[#6E6B62]">
              {selectedBlock.madeByLabel}
            </div>
            <h2 className="font-sans text-[20px] font-bold leading-tight text-[#141414]">
              {selectedBlock.title}
            </h2>
          </div>
        </div>

        <span
          data-testid="inspector-evidence-tag"
          className={`shrink-0 bg-[#F0EEE8] px-2 py-1 text-[10.5px] font-bold leading-none text-[#141414] whitespace-nowrap ${evidenceBorderClass}`}
        >
          {selectedBlock.evidenceTag}
        </span>
      </div>

      {/* 2. Full statement */}
      <p className="text-[13px] leading-relaxed text-[#141414]">{inf.statement}</p>

      {/* 3. Evidence (recorded) */}
      <div className="border-t border-[#C9C5B9] pt-3 space-y-2">
        <h3 className="text-[12px] font-bold text-[#141414]">Evidence (recorded)</h3>
        {feedingRows.length === 0 && linkedRecords.length === 0 ? (
          <p className="text-[12px] text-[#3A3832]">Not disclosed in your export.</p>
        ) : (
          <ul className="divide-y divide-[#C9C5B9]/70 text-[12px]">
            {feedingRows.map((row) => (
              <li
                key={row.signalId}
                className="flex items-baseline justify-between gap-3 py-1.5"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0"
                    style={{ backgroundColor: row.colour }}
                    aria-hidden="true"
                  />
                  <span className="text-[#141414] truncate">{row.name}</span>
                </span>
                <span className="shrink-0 text-[11.5px] text-[#3A3832] whitespace-nowrap">
                  {row.summaryText}
                </span>
              </li>
            ))}
            {linkedRecords.map((rec) => (
              <li key={rec!.id} className="flex items-start gap-2 py-1.5">
                <span
                  className="mt-1 inline-block h-2.5 w-2.5 shrink-0"
                  style={{ backgroundColor: getAppColour(data, rec!.app) }}
                  aria-hidden="true"
                />
                <span className="text-[11.5px] leading-snug text-[#141414]">{rec!.text}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 4. Mechanism */}
      <div className="border-t border-[#C9C5B9] pt-3 space-y-1">
        <h3 className="text-[12px] font-bold text-[#141414]">Mechanism</h3>
        <p className="text-[12px] leading-relaxed text-[#3A3832]">
          {getMechanismSentence(inf, data)}
        </p>
      </div>

      {/* 5. Possible outcomes (shaped) */}
      <div className="border-t border-[#C9C5B9] pt-3 space-y-1.5">
        <h3 className="text-[12px] font-bold text-[#141414]">Possible outcomes (shaped)</h3>
        <ul className="space-y-1.5 text-[12px] leading-snug text-[#141414]">
          {inf.outcomes.map(([text, label], idx) => (
            <li key={idx}>
              {text}{' '}
              <span className="text-[#3A3832]">({formatOutcomeLabel(label)})</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 6. What the system doesn't know */}
      <div className="border-t border-[#C9C5B9] pt-3 space-y-1">
        <h3 className="text-[12px] font-bold text-[#141414]">What the system doesn&apos;t know</h3>
        <p className="text-[12px] leading-relaxed text-[#3A3832]">
          {selectedBlock.unknownSentence}
        </p>
      </div>

      {/* 7. Does this reflect you? (2x2 grid) */}
      <div className="border-t border-[#C9C5B9] pt-3 space-y-2">
        <h3 className="text-[12px] font-bold text-[#141414]">Does this reflect you?</h3>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Does this reflect you?">
          {VERDICT_OPTIONS.map((opt) => {
            const active = verdict === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onSetVerdict(inf.id, opt.value)}
                className={`border border-[#141414] px-2.5 py-2 text-left text-[11.5px] leading-snug focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                  active
                    ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                    : 'bg-[#E6E3DA] text-[#141414] hover:bg-[#141414]/10'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {inf.verdict_note && (
          <p className="text-[11.5px] leading-snug text-[#3A3832] border-l-2 border-[#141414] pl-2.5">
            {inf.verdict_note}
          </p>
        )}
      </div>

      {/* 8. Filled black button "Explore this inference" */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => onOpenAskForBlock(inf.id)}
          className="w-full border border-[#141414] bg-[#141414] px-4 py-2.5 text-[12.5px] font-bold text-[#E6E3DA] hover:bg-[#3A3832] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
        >
          Explore this inference
        </button>
      </div>
    </section>
  );
};

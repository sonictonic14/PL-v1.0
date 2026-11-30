import React from 'react';
import type {
  GenerativeMemoryData,
  MemoryInference,
  VerdictValue,
} from '../../memory/types';
import { getKnotAttribution } from '../../memory/engine';

interface KnotPanelProps {
  data: GenerativeMemoryData;
  allInferences: MemoryInference[];
  knot: MemoryInference;
  verdict: VerdictValue | null;
  settingChanged: boolean;
  onSetVerdict: (knotId: string, verdict: VerdictValue) => void;
  onToggleSettingChanged: (knotId: string, checked: boolean) => void;
  onClose: () => void;
}

const VERDICT_OPTIONS: ReadonlyArray<{ value: VerdictValue; label: string }> = [
  { value: 'matches', label: 'Matches me' },
  { value: 'wrong', label: 'Wrong' },
  { value: 'cant_tell', label: "Can't tell" },
  { value: 'missing_context', label: 'Right record, missing context' },
];

export const KnotPanel: React.FC<KnotPanelProps> = ({
  data,
  allInferences,
  knot,
  verdict,
  settingChanged,
  onSetVerdict,
  onToggleSettingChanged,
  onClose,
}) => {
  const signalMap = new Map(data.signals.map((s) => [s.id, s]));
  const appMap = new Map(data.apps.map((a) => [a.id, a]));
  const recordMap = new Map(data.records_outside_week.map((r) => [r.id, r]));
  const inferenceMap = new Map(allInferences.map((inf) => [inf.id, inf]));
  const mechMap = new Map(data.mechanisms.map((m) => [m.id, m]));

  const attribution = getKnotAttribution(knot);
  const evidenceMeaning = data.evidence_labels[knot.evidence] ?? '';
  const links = knot.links ?? [];
  const hasFedSources = knot.fed_by.length > 0 || links.length > 0;

  return (
    <section
      aria-label={`Knot details for ${knot.id}`}
      data-testid="knot-panel"
      className="border-b border-[#141414] pb-5 mb-5 space-y-4"
    >
      {/* 1. Small line: knot id, who made it, evidence word + meaning */}
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] leading-snug text-[#3A3832]">
          <span className="font-bold text-[#141414]">{knot.id}</span>, {attribution},{' '}
          <span className="font-bold text-[#141414]">{knot.evidence}</span> ({evidenceMeaning})
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 text-[11px] underline underline-offset-2 text-[#141414] hover:font-bold"
        >
          Close
        </button>
      </div>

      {/* 2. The statement, large (22px) */}
      <h3 className="font-sans text-[22px] font-normal leading-snug text-[#141414]">
        {knot.statement}
      </h3>

      {/* 3. One sentence: This is a guess, not a fact about you. */}
      <p className="text-[12px] font-bold leading-snug text-[#3A3832]">
        This is a guess, not a fact about you.
      </p>

      {/* 4. What fed this guess? */}
      <div className="space-y-1.5">
        <div className="text-[11.5px] font-bold text-[#141414]">What fed this guess?</div>
        {!hasFedSources ? (
          <p className="text-[12px] leading-snug text-[#3A3832]">Not disclosed</p>
        ) : (
          <ul className="space-y-1 text-[11.5px] leading-snug text-[#141414]">
            {knot.fed_by.map(([sigId, evLabel]) => {
              const sig = signalMap.get(sigId);
              const app = sig ? appMap.get(sig.app) : null;
              return (
                <li key={sigId} className="flex items-start gap-2">
                  <span
                    className="mt-1 inline-block h-2.5 w-2.5 shrink-0"
                    style={{ backgroundColor: app?.colour ?? '#141414' }}
                    aria-hidden="true"
                  />
                  <span>
                    {app ? `${app.name}: ` : ''}
                    {sig ? sig.name : sigId}{' '}
                    <span className="text-[#3A3832]">({evLabel})</span>
                  </span>
                </li>
              );
            })}
            {links.map((linkId) => {
              const rec = recordMap.get(linkId);
              if (rec) {
                const app = appMap.get(rec.app);
                return (
                  <li key={linkId} className="flex items-start gap-2">
                    <span
                      className="mt-1 inline-block h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: app?.colour ?? '#141414' }}
                      aria-hidden="true"
                    />
                    <span>
                      {rec.text} <span className="text-[#3A3832]">({rec.evidence})</span>
                    </span>
                  </li>
                );
              }
              const linkedInf = inferenceMap.get(linkId);
              if (linkedInf) {
                return (
                  <li key={linkId} className="flex items-start gap-2">
                    <span
                      className="mt-1 inline-block h-2.5 w-2.5 shrink-0 border border-[#141414]"
                      aria-hidden="true"
                    />
                    <span>
                      Linked knot {linkedInf.id}: {linkedInf.statement}
                    </span>
                  </li>
                );
              }
              return null;
            })}
          </ul>
        )}
      </div>

      {/* 5. What could it change? */}
      <div className="space-y-1.5">
        <div className="text-[11.5px] font-bold text-[#141414]">What could it change?</div>
        {knot.mechanisms.length > 0 && (
          <ul className="space-y-1 text-[11.5px] leading-snug text-[#141414]">
            {knot.mechanisms.map((mechId) => {
              const m = mechMap.get(mechId);
              if (!m) return null;
              return (
                <li key={mechId}>
                  <span className="font-bold">{m.name}:</span>{' '}
                  <span className="text-[#3A3832]">{m.question}</span>
                </li>
              );
            })}
          </ul>
        )}
        <ul className="space-y-1 text-[11.5px] leading-snug text-[#141414]">
          {knot.outcomes.map(([text, label], idx) => (
            <li key={`${knot.id}-out-${idx}`}>
              {text}{' '}
              <span className="text-[#3A3832]">({label})</span>
            </li>
          ))}
        </ul>
      </div>

      {/* 6. Does this reflect you? */}
      <div className="space-y-2">
        <div className="text-[11.5px] font-bold text-[#141414]">Does this reflect you?</div>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Your verdict">
          {VERDICT_OPTIONS.map((opt) => {
            const active = verdict === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onSetVerdict(knot.id, opt.value)}
                className={`border border-[#141414] px-2.5 py-1.5 text-left text-[11.5px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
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

        {knot.verdict_note && (
          <p className="text-[11.5px] leading-snug text-[#3A3832] border-l-2 border-[#141414] pl-2.5">
            {knot.verdict_note}
          </p>
        )}
      </div>

      {/* 7. Act at the source (if contest_at_source is not null) */}
      {knot.contest_at_source && (
        <div className="space-y-2 border-t border-[#C9C5B9] pt-3">
          <div className="text-[11.5px] leading-snug text-[#141414]">
            <span className="font-bold">Act at the source:</span> {knot.contest_at_source}
          </div>
          <label className="flex items-center gap-2 text-[11.5px] text-[#141414] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={settingChanged}
              onChange={(e) => onToggleSettingChanged(knot.id, e.target.checked)}
              className="h-3.5 w-3.5 accent-[#141414] cursor-pointer"
            />
            <span>I changed this setting</span>
          </label>
        </div>
      )}

      {/* Under the panel: meta.not_contest */}
      <p className="text-[10.5px] leading-snug text-[#3A3832]">
        {data.meta.not_contest}
      </p>
    </section>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import type { ClothBlockLayout } from '../../memory/clothLayout';
import { BlockPatternSwatch } from './InspectorPanel';

export interface StructuredMemoryAnswer {
  id: string;
  question: string;
  mode: 'standard' | 'other_interpretations';
  recorded?: string;
  inferred?: string;
  could_change?: string;
  unknown?: string;
  highlight_signals?: string[];
  interpretations?: Array<{
    title: string;
    recorded: string;
    inferred: string;
    could_change: string;
    unknown: string;
  }>;
  error?: string;
}

interface AskMemoryModalProps {
  isOpen: boolean;
  contextBlock: ClothBlockLayout | null;
  answers: StructuredMemoryAnswer[];
  isLoading: boolean;
  onClose: () => void;
  onAskQuestion: (question: string, actionKind?: 'reveal' | 'trace' | 'question' | 'simulate' | 'freeform') => void;
  onOtherInterpretations: () => void;
  onHighlightEvidence: (signalIds: string[]) => void;
}

const QUICK_ACTIONS: ReadonlyArray<{
  kind: 'reveal' | 'trace' | 'question' | 'simulate';
  name: string;
  question: string;
}> = [
  {
    kind: 'reveal',
    name: 'Reveal',
    question: 'What have I revealed without explicitly sharing it?',
  },
  {
    kind: 'trace',
    name: 'Trace',
    question: 'Which records contributed to this inference?',
  },
  {
    kind: 'question',
    name: 'Question',
    question: 'How else could my behaviour be interpreted?',
  },
  {
    kind: 'simulate',
    name: 'Simulate',
    question: 'How could an incorrect guess shape my experience?',
  },
];

const FourPartCard: React.FC<{
  appColour: string;
  labelBadge?: string;
  recorded: string;
  inferred: string;
  could_change: string;
  unknown: string;
}> = ({ appColour, labelBadge, recorded, inferred, could_change, unknown }) => {
  return (
    <div className="space-y-3 border-t border-[#C9C5B9] pt-3">
      {labelBadge && (
        <div className="text-[11px] font-bold text-[#141414]">{labelBadge}</div>
      )}

      {/* recorded */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-[11.5px] font-bold text-[#141414]">
          <span
            className="inline-block h-2.5 w-2.5 shrink-0"
            style={{ backgroundColor: appColour }}
            aria-hidden="true"
          />
          <span>What was recorded</span>
        </div>
        <p className="text-[12px] leading-relaxed text-[#141414]">{recorded}</p>
      </div>

      {/* inferred */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-[11.5px] font-bold text-[#141414]">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="shrink-0">
            <rect x="0" y="0" width="10" height="10" fill="#F0EEE8" />
            <rect x="0" y="0" width="5" height="5" fill={appColour} />
            <rect x="5" y="5" width="5" height="5" fill={appColour} />
            <rect x="0.5" y="0.5" width="9" height="9" fill="none" stroke="#141414" strokeWidth="0.75" />
          </svg>
          <span>What could be inferred</span>
        </div>
        <p className="text-[12px] leading-relaxed text-[#141414]">{inferred}</p>
      </div>

      {/* could_change */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-[11.5px] font-bold text-[#141414]">
          <span className="inline-block h-[2px] w-4 bg-[#141414] shrink-0" aria-hidden="true" />
          <span>What this could change</span>
        </div>
        <p className="text-[12px] leading-relaxed text-[#141414]">{could_change}</p>
      </div>

      {/* unknown */}
      <div className="space-y-1">
        <div className="text-[11.5px] font-bold text-[#141414]">What the system doesn&apos;t know</div>
        <p className="text-[12px] leading-relaxed text-[#3A3832]">{unknown}</p>
      </div>
    </div>
  );
};

export const AskMemoryModal: React.FC<AskMemoryModalProps> = ({
  isOpen,
  contextBlock,
  answers,
  isLoading,
  onClose,
  onAskQuestion,
  onOtherInterpretations,
  onHighlightEvidence,
}) => {
  const [input, setInput] = useState('');
  const [highlightedAnswerId, setHighlightedAnswerId] = useState<string | null>(null);
  const answerEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && answers.length > 0) {
      answerEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isOpen, answers.length, isLoading]);

  if (!isOpen) return null;

  const appColour = contextBlock?.primaryColour ?? '#141414';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onAskQuestion(trimmed, 'freeform');
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Ask my memory"
      data-testid="ask-memory-modal"
      className="fixed top-4 right-4 bottom-4 z-50 flex w-[calc(100vw-2rem)] max-w-[520px] flex-col border border-[#141414] bg-[#E6E3DA] text-[#141414]"
    >
      {/* Top header */}
      <div className="border-b border-[#141414] px-5 py-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-sans text-[24px] font-bold leading-tight text-[#141414]">
              Ask my memory
            </h2>
            <p className="text-[12px] leading-snug text-[#3A3832]">
              Investigate what your data reveals, how it is interpreted, and what those
              interpretations could change.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border border-[#141414] bg-[#E6E3DA] px-3 py-1 text-[12px] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA]"
          >
            Close
          </button>
        </div>
      </div>

      {/* 2. Pinned Current context bar so it stays visible while scrolling answers */}
      <div className="flex items-center gap-3 border-b border-[#C9C5B9] px-5 py-3 bg-[#E6E3DA]">
        {contextBlock ? (
          <BlockPatternSwatch block={contextBlock} size={26} />
        ) : (
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" className="shrink-0">
            <rect x="0.5" y="0.5" width="25" height="25" fill="#F0EEE8" stroke="#141414" strokeWidth="1" />
            <line x1="13" y1="0.5" x2="13" y2="25.5" stroke="#A8A497" strokeWidth="1" />
            <line x1="0.5" y1="13" x2="25.5" y2="13" stroke="#A8A497" strokeWidth="1" />
          </svg>
        )}
        <div className="min-w-0">
          <div className="text-[10.5px] text-[#6E6B62]">Current context</div>
          <div className="text-[13px] font-bold leading-snug text-[#141414]" data-testid="ask-modal-context">
            {contextBlock ? `${contextBlock.title}, ${contextBlock.appLabel}` : 'Your whole memory'}
          </div>
        </div>
      </div>

      {/* Scrollable middle: 4 action buttons + Answer area */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">

        {/* 3. Four full-width outlined text-only action buttons */}
        <div className="space-y-2">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.kind}
              type="button"
              disabled={isLoading}
              onClick={() => onAskQuestion(action.question, action.kind)}
              className="w-full border border-[#141414] bg-[#F0EEE8] px-3.5 py-2.5 text-left hover:bg-[#141414] hover:text-[#E6E3DA] group disabled:opacity-50"
            >
              <div className="text-[12.5px] font-bold leading-snug">{action.name}</div>
              <div className="text-[11.5px] leading-snug text-[#3A3832] group-hover:text-[#E6E3DA]">
                {action.question}
              </div>
            </button>
          ))}
        </div>

        {/* 4. Answer area */}
        {(answers.length > 0 || isLoading) && (
          <div className="space-y-5 pt-2" aria-live="polite" data-testid="ask-modal-answers">
            {answers.map((ans) => (
              <article key={ans.id} className="space-y-3 border-t border-[#141414] pt-3">
                <div className="text-[11.5px] font-bold text-[#3A3832]">{ans.question}</div>

                {ans.error ? (
                  <p className="text-[12px] text-[#B32A12]">{ans.error}</p>
                ) : ans.mode === 'other_interpretations' && ans.interpretations ? (
                  <div className="space-y-4">
                    {ans.interpretations.map((interp, idx) => (
                      <FourPartCard
                        key={idx}
                        appColour={appColour}
                        labelBadge={`Our hypothesis: ${interp.title}`}
                        recorded={interp.recorded}
                        inferred={interp.inferred}
                        could_change={interp.could_change}
                        unknown={interp.unknown}
                      />
                    ))}
                  </div>
                ) : (
                  <FourPartCard
                    appColour={appColour}
                    recorded={ans.recorded ?? ''}
                    inferred={ans.inferred ?? ''}
                    could_change={ans.could_change ?? ''}
                    unknown={ans.unknown ?? ''}
                  />
                )}

                {!ans.error && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      aria-pressed={highlightedAnswerId === ans.id}
                      onClick={() => {
                        setHighlightedAnswerId(ans.id);
                        onHighlightEvidence(
                          ans.highlight_signals && ans.highlight_signals.length > 0
                            ? ans.highlight_signals
                            : contextBlock?.feedingSignalIds ?? [],
                        );
                      }}
                      className={`border border-[#141414] px-3 py-1.5 text-[11.5px] font-bold ${
                        highlightedAnswerId === ans.id
                          ? 'bg-[#141414] text-[#E6E3DA]'
                          : 'bg-[#E6E3DA] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA]'
                      }`}
                    >
                      {highlightedAnswerId === ans.id ? 'Evidence highlighted' : 'Highlight evidence'}
                    </button>
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={onOtherInterpretations}
                      className="border border-[#141414] bg-[#E6E3DA] px-3 py-1.5 text-[11.5px] font-bold text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA] disabled:opacity-50"
                    >
                      Other interpretations
                    </button>
                  </div>
                )}
              </article>
            ))}

            {isLoading && (
              <div className="border-t border-[#C9C5B9] pt-3 text-[12px] text-[#3A3832]">
                Reading your visible records now.
              </div>
            )}
            <div ref={answerEndRef} />
          </div>
        )}
      </div>

      {/* Bottom input + footer disclaimer */}
      <div className="border-t border-[#141414] px-5 py-4 space-y-2.5 bg-[#E6E3DA]">
        <form onSubmit={handleSubmit} className="flex items-stretch">
          <label htmlFor="ask-memory-popup-input" className="sr-only">
            Ask about your memory
          </label>
          <input
            id="ask-memory-popup-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            placeholder="Ask about your memory"
            className="min-w-0 flex-1 border border-[#141414] bg-[#F0EEE8] px-3 py-2 text-[12px] text-[#141414] placeholder:text-[#6E6B62] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="-ml-px shrink-0 border border-[#141414] bg-[#141414] px-4 py-2 text-[12px] font-bold text-[#E6E3DA] hover:bg-[#3A3832] disabled:opacity-50"
          >
            Ask
          </button>
        </form>

        <p className="text-[10.5px] leading-snug text-[#3A3832]">
          Answers separate what was recorded from possible interpretations. The chat can highlight
          existing records; it cannot add records or change the cloth.
        </p>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import type {
  ClothState,
  CutRule,
  HealthBridgeMode,
  LoomBaseline,
  PendingCutProposal,
  ReaderMessage,
  SelectedThreadRef,
} from '../loom/types';
import { formatRowTime } from '../loom/engine';

interface ReaderFolioProps {
  baseline: LoomBaseline;
  cloth: ClothState;
  messages: ReaderMessage[];
  isLoading: boolean;
  selectedThread: SelectedThreadRef | null;
  pendingCut: PendingCutProposal | null;
  cuts: CutRule[];
  claudeTraining: boolean;
  improveHealthAndActivity: boolean;
  metaAccountsBridge: boolean;
  healthBridgeMode: HealthBridgeMode;
  onToggleClaudeTraining: (next: boolean) => void;
  onChangeHealthBridgeMode: (mode: HealthBridgeMode) => void;
  onToggleMetaBridge: () => void;
  onToggleImproveHealth: () => void;
  onStageCut: (appId: string, category: string, fromRow: number) => void;
  onConfirmCut: () => void;
  onCancelCut: () => void;
  onRemoveCut: (cutId: string) => void;
  onSubmitPrompt: (text: string) => void;
  onClearSelectedThread: () => void;
}

const EXAMPLE_QUESTIONS: readonly string[] = [
  "Which apps follow me onto other companies' sites?",
  'Which kind of data do the most apps collect?',
  'When do my apps overlap the most?',
];

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#141414]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const ReaderFolio: React.FC<ReaderFolioProps> = ({
  baseline,
  cloth,
  messages,
  isLoading,
  selectedThread,
  pendingCut,
  cuts,
  claudeTraining,
  improveHealthAndActivity,
  metaAccountsBridge,
  healthBridgeMode,
  onToggleClaudeTraining,
  onChangeHealthBridgeMode,
  onToggleMetaBridge,
  onToggleImproveHealth,
  onStageCut,
  onConfirmCut,
  onCancelCut,
  onRemoveCut,
  onSubmitPrompt,
  onClearSelectedThread,
}) => {
  const [draft, setDraft] = useState('');

  const selectedDetails = (() => {
    if (!selectedThread) return null;
    const rowObj = cloth.rows[selectedThread.row];
    const appSpec = baseline.warp.find((w) => w.id === selectedThread.appId);
    if (!rowObj || !appSpec) return null;
    const cell = rowObj.cells.find(
      (c) => c.appId === selectedThread.appId && c.category === selectedThread.category,
    );
    const activeCutForThread = cuts.find(
      (c) =>
        c.appId === selectedThread.appId &&
        c.category === selectedThread.category &&
        c.fromRow <= selectedThread.row,
    );
    return { rowObj, cell, appSpec, activeCutForThread };
  })();

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isLoading) return;
    setDraft('');
    onSubmitPrompt(cleaned);
  };

  const showClaudeToggle = selectedDetails?.appSpec.id === 'claude';
  const showImproveHealthToggle = selectedDetails?.appSpec.id === 'apple_health';
  const showHealthBridgeToggle =
    selectedDetails?.appSpec.id === 'apple_health' ||
    (selectedDetails?.appSpec.id === 'claude' &&
      selectedThread?.category === 'Health & Fitness');
  const showMetaBridgeToggle =
    selectedDetails?.appSpec.id === 'instagram' ||
    selectedDetails?.appSpec.id === 'whatsapp';

  return (
    <aside aria-label="Ask Pattern" className="flex h-full flex-col justify-between gap-6 text-[#141414]">
      <div className="flex min-h-0 flex-1 flex-col">
        <h2 className="font-sans text-[26px] font-semibold leading-tight text-[#141414]">
          Ask Pattern
        </h2>

        <p className="mt-3 text-[12.5px] leading-relaxed text-[#3A3832]">
          Ask what any thread means. Answers come only from the apps&apos; privacy labels and point to the thread they&apos;re about.
        </p>

        {/* Optional selected thread inline controls when a user clicks a cell on the pattern */}
        {selectedDetails && (
          <div className="mt-4 border-t border-[#C9C5B9] pt-3 space-y-2.5 text-[12px]">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-[#141414]">
                {selectedDetails.appSpec.app}, {selectedThread?.category},{' '}
                <span className="tabular-nums">{selectedDetails.rowObj.timeLabel}</span>
              </div>
              <button
                type="button"
                onClick={onClearSelectedThread}
                className="border border-[#141414] bg-transparent px-2 py-0.5 text-[11px] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA] shrink-0"
              >
                Close
              </button>
            </div>

            {showClaudeToggle && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#141414]">Claude training retention</span>
                  <div className="inline-flex" role="group" aria-label="Claude training retention">
                    <button
                      type="button"
                      onClick={() => onToggleClaudeTraining(false)}
                      aria-pressed={!claudeTraining}
                      className={`border border-[#141414] px-2.5 py-1 text-[11px] whitespace-nowrap ${
                        !claudeTraining
                          ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                          : 'bg-transparent text-[#141414] hover:bg-[#141414]/10'
                      }`}
                    >
                      Off (30 days)
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleClaudeTraining(true)}
                      aria-pressed={claudeTraining}
                      className={`-ml-px border border-[#141414] px-2.5 py-1 text-[11px] whitespace-nowrap ${
                        claudeTraining
                          ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                          : 'bg-transparent text-[#141414] hover:bg-[#141414]/10'
                      }`}
                    >
                      On (5 years)
                    </button>
                  </div>
                </div>
                <p className="text-[11px] leading-snug text-[#3A3832]">
                  {claudeTraining
                    ? 'Claude training is on, so conversation threads are retained for up to 5 years.'
                    : 'Claude training is off, so conversation threads are retained for 30 days unless flagged for feedback or safety review.'}
                </p>
              </div>
            )}

            {showImproveHealthToggle && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#141414]">Improve Health and Activity</span>
                <button
                  type="button"
                  onClick={onToggleImproveHealth}
                  aria-pressed={improveHealthAndActivity}
                  className={`border border-[#141414] px-2.5 py-1 text-[11px] whitespace-nowrap ${
                    improveHealthAndActivity
                      ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                      : 'bg-transparent text-[#141414] hover:bg-[#141414]/10'
                  }`}
                >
                  {improveHealthAndActivity ? 'On' : 'Off'}
                </button>
              </div>
            )}

            {showHealthBridgeToggle && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="pattern-health-bridge" className="font-bold text-[#141414]">
                  Apple Health to Claude bridge
                </label>
                <select
                  id="pattern-health-bridge"
                  value={healthBridgeMode}
                  onChange={(e) => onChangeHealthBridgeMode(e.target.value as HealthBridgeMode)}
                  className="border border-[#141414] bg-[#F0EEE8] px-2 py-1 text-[11px] text-[#141414] focus:outline-2 focus:outline-offset-2 focus:outline-[#141414]"
                >
                  <option value="auto">Automatic on Sun 9 pm</option>
                  <option value="open">Open all week</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            )}

            {showMetaBridgeToggle && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#141414]">Meta Accounts Center bridge</span>
                <button
                  type="button"
                  onClick={onToggleMetaBridge}
                  aria-pressed={metaAccountsBridge}
                  className={`border border-[#141414] px-2.5 py-1 text-[11px] whitespace-nowrap ${
                    metaAccountsBridge
                      ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                      : 'bg-transparent text-[#141414] hover:bg-[#141414]/10'
                  }`}
                >
                  {metaAccountsBridge ? 'Linked' : 'Off'}
                </button>
              </div>
            )}

            {selectedDetails.cell && selectedDetails.cell.state !== 'none' && (
              <div className="pt-1">
                {selectedDetails.activeCutForThread ? (
                  <button
                    type="button"
                    onClick={() => onRemoveCut(selectedDetails.activeCutForThread!.id)}
                    className="border border-[#141414] bg-transparent px-3 py-1 text-[11px] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA]"
                  >
                    Restore thread
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onStageCut(
                        selectedDetails.appSpec.id,
                        selectedDetails.cell!.category,
                        selectedDetails.rowObj.row,
                      )
                    }
                    className="border border-[#141414] bg-transparent px-3 py-1 text-[11px] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA]"
                  >
                    Cut from this hour
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Pending cut confirmation */}
        {pendingCut && (
          <div
            role="region"
            aria-label="Confirm thread cut"
            className="mt-4 border-t border-[#C9C5B9] pt-3 text-[12px] space-y-2"
          >
            <p className="font-bold text-[#141414]">
              Confirm cutting {pendingCut.appName} {pendingCut.category} from{' '}
              <span className="tabular-nums">{pendingCut.fromTimeLabel}</span> onward.
            </p>
            <p className="leading-snug text-[#3A3832]">
              Stops {pendingCut.futureSuppressedLifts} future lifts while keeping{' '}
              {pendingCut.alreadyWovenLifts} earlier woven lifts intact.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onConfirmCut}
                className="border border-[#141414] bg-[#141414] px-3 py-1 text-[11px] font-bold text-[#E6E3DA] hover:bg-[#3A3832]"
              >
                Confirm cut
              </button>
              <button
                type="button"
                onClick={onCancelCut}
                className="border border-[#141414] bg-transparent px-3 py-1 text-[11px] text-[#141414] hover:bg-[#141414]/10"
              >
                Keep thread
              </button>
            </div>
          </div>
        )}

        {/* Active confirmed cuts */}
        {cuts.length > 0 && (
          <div className="mt-3 border-t border-[#C9C5B9] pt-2.5 text-[11.5px] space-y-1.5">
            {cuts.map((cut) => {
              const appName = baseline.warp.find((w) => w.id === cut.appId)?.app ?? cut.appId;
              const timeLabel = formatRowTime(cut.fromRow, baseline.weft.days).timeLabel;
              return (
                <div key={cut.id} className="flex items-center justify-between gap-2">
                  <span className="text-[#3A3832]">
                    {appName} {cut.category} cut from <span className="tabular-nums">{timeLabel}</span>.
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveCut(cut.id)}
                    className="border border-[#141414] px-2 py-0.5 text-[11px] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA] shrink-0"
                  >
                    Restore
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Example reading before anyone asks; replaced by conversation once a question is asked */}
        <div className="mt-5 flex-1 min-h-[160px] space-y-4">
          {messages.length === 0 && !isLoading ? (
            <div className="space-y-3">
              <div className="text-[11px] text-[#3A3832]">Example reading</div>
              <p className="text-[12.5px] leading-relaxed text-[#141414]">
                This cloth reads as someone who starts the day on Instagram and ends it on Spotify (Instagram 7 am and Spotify 11 pm, every weekday).
              </p>
              <p className="text-[12.5px] leading-relaxed text-[#141414]">
                Five apps take Location. On Monday, four of them do so before noon (Instagram, Google Maps, Spotify, Claude).
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const prevUserMsg =
                msg.isError && idx > 0
                  ? [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user')
                  : undefined;
              return (
                <article
                  key={msg.id}
                  className={`space-y-1 ${idx > 0 ? 'border-t border-[#C9C5B9] pt-3' : ''}`}
                >
                  {msg.role === 'user' && (
                    <div className="text-[11.5px] font-bold text-[#141414]">You asked</div>
                  )}
                  <div
                    className={`text-[12.5px] leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user' ? 'text-[#3A3832]' : 'text-[#141414]'
                    }`}
                  >
                    {msg.role === 'reader' ? renderFormattedText(msg.text) : msg.text}
                  </div>
                  {msg.isError && prevUserMsg && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => onSubmitPrompt(prevUserMsg.text)}
                      className="mt-1 border border-[#141414] bg-transparent px-3 py-1 text-[11px] text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA]"
                    >
                      Try again
                    </button>
                  )}
                </article>
              );
            })
          )}

          {isLoading && (
            <p className="text-[12.5px] text-[#3A3832]" role="status">
              Reading the privacy labels now.
            </p>
          )}
        </div>
      </div>

      {/* Bottom example questions + Ask input (always visible from the start) */}
      <div className="space-y-3 pt-2">
        <div className="space-y-2">
          <div className="text-[12px] text-[#3A3832]">Try an example</div>
          <div className="flex flex-col gap-2">
            {EXAMPLE_QUESTIONS.map((question) => (
              <button
                key={question}
                type="button"
                disabled={isLoading}
                onClick={() => onSubmitPrompt(question)}
                className="w-full border border-[#141414] bg-transparent px-3 py-2 text-left text-[12px] leading-snug text-[#141414] hover:bg-[#141414] hover:text-[#E6E3DA] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
              >
                {question}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="flex items-stretch">
          <label htmlFor="pattern-question-input" className="sr-only">
            Ask about any app or hour
          </label>
          <input
            id="pattern-question-input"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask about any app or hour"
            className="min-w-0 flex-1 border border-[#141414] bg-[#F0EEE8] px-3 py-2 text-[12px] text-[#141414] placeholder:text-[#3A3832]/70 focus:outline-2 focus:outline-offset-2 focus:outline-[#141414]"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="-ml-px border border-[#141414] bg-[#141414] px-4 py-2 text-[12.5px] font-bold text-[#E6E3DA] hover:bg-[#3A3832] disabled:opacity-50 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
          >
            Ask
          </button>
        </form>
      </div>
    </aside>
  );
};

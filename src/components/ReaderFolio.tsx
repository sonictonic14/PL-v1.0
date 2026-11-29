import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Scissors, X } from 'lucide-react';
import type {
  ClothState,
  LoomBaseline,
  PendingCutProposal,
  ReaderMessage,
  SelectedThreadRef,
  ThreadState,
} from '../loom/types';
import { formatRowTime, getRowIndex } from '../loom/engine';

interface ReaderFolioProps {
  baseline: LoomBaseline;
  cloth: ClothState;
  messages: ReaderMessage[];
  isLoading: boolean;
  selectedThread: SelectedThreadRef | null;
  pendingCut: PendingCutProposal | null;
  showCutPicker: boolean;
  onCloseCutPicker: () => void;
  onStageCut: (appId: string, category: string, fromRow: number) => void;
  onConfirmCut: () => void;
  onCancelCut: () => void;
  onSubmitPrompt: (text: string) => void;
  onClearSelectedThread: () => void;
  onQuickWeaveFullWeek: () => void;
  onQuickWeaveInstagramMon: () => void;
}

const STATE_HUMAN: Record<ThreadState, string> = {
  tracked: 'Used to track you',
  linked: 'Linked to you',
  not_linked: 'Not linked to you',
  on_device: 'On device / encrypted (hollow)',
  none: 'Not declared',
};

export const ReaderFolio: React.FC<ReaderFolioProps> = ({
  baseline,
  cloth,
  messages,
  isLoading,
  selectedThread,
  pendingCut,
  showCutPicker,
  onCloseCutPicker,
  onStageCut,
  onConfirmCut,
  onCancelCut,
  onSubmitPrompt,
  onClearSelectedThread,
  onQuickWeaveFullWeek,
  onQuickWeaveInstagramMon,
}) => {
  const [draft, setDraft] = useState('');
  const [cutAppId, setCutAppId] = useState('google_maps');
  const [cutCategory, setCutCategory] = useState('Location');
  const [cutDay, setCutDay] = useState('Wed');
  const [cutHour, setCutHour] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isLoading, pendingCut]);

  const selectedDetails = (() => {
    if (!selectedThread) return null;
    const rowObj = cloth.rows[selectedThread.row];
    const cell = rowObj?.cells.find(
      (c) => c.appId === selectedThread.appId && c.category === selectedThread.category,
    );
    const appSpec = baseline.warp.find((w) => w.id === selectedThread.appId);
    if (!rowObj || !cell || !appSpec) return null;
    return { rowObj, cell, appSpec };
  })();

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isLoading) return;
    setDraft('');
    onSubmitPrompt(cleaned);
  };

  const handleCutPickerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fromRow = getRowIndex(cutDay, cutHour, baseline.weft.days);
    onStageCut(cutAppId, cutCategory, fromRow);
  };

  return (
    <aside
      aria-label="Reader of the Loom"
      className="flex h-full min-h-[620px] flex-col border border-[#DCD8CE] bg-[#FFFFFF]"
    >
      {/* Folio Header */}
      <div className="border-b border-[#DCD8CE] bg-[#F4F2EC] px-5 py-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-[#1A1917]">
            The Reader
          </h2>
          <span className="font-mono text-[11px] text-[#64615B] whitespace-nowrap">
            App Store privacy labels
          </span>
        </div>
        <p className="mt-0.5 text-xs text-[#64615B]">
          Reads only what code weaves from the label baseline. Ask a question, tap a thread, or direct the shuttle.
        </p>
      </div>

      {/* Inline Cut Picker (opened from LoomToolbar "Cut thread") */}
      {showCutPicker && (
        <form
          onSubmit={handleCutPickerSubmit}
          className="border-b border-[#DCD8CE] bg-[#FAF8F4] px-5 py-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#1A1917]">Stage a thread cut</span>
            <button
              type="button"
              onClick={onCloseCutPicker}
              aria-label="Close cut thread form"
              className="text-[#64615B] hover:text-[#1A1917]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-[#64615B]">App</span>
              <select
                value={cutAppId}
                onChange={(e) => setCutAppId(e.target.value)}
                className="border border-[#DCD8CE] bg-white px-2 py-1.5 text-[#1A1917]"
              >
                {baseline.warp.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.app}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#64615B]">Category</span>
              <select
                value={cutCategory}
                onChange={(e) => setCutCategory(e.target.value)}
                className="border border-[#DCD8CE] bg-white px-2 py-1.5 text-[#1A1917]"
              >
                {baseline.meta.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#64615B]">From day</span>
              <select
                value={cutDay}
                onChange={(e) => setCutDay(e.target.value)}
                className="border border-[#DCD8CE] bg-white px-2 py-1.5 text-[#1A1917]"
              >
                {baseline.weft.days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#64615B]">From hour</span>
              <select
                value={cutHour}
                onChange={(e) => setCutHour(Number(e.target.value))}
                className="border border-[#DCD8CE] bg-white px-2 py-1.5 font-mono tabular-nums text-[#1A1917]"
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCloseCutPicker}
              className="px-3 py-1.5 text-xs text-[#64615B] hover:text-[#1A1917]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 bg-[#9E2A2B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#7E2021]"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              Review cut
            </button>
          </div>
        </form>
      )}

      {/* Selected Thread Reference Strip */}
      {selectedDetails && (
        <div className="border-b border-[#DCD8CE] bg-[#FBFBF8] px-5 py-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 text-[#1A1917] font-medium">
                <span>{selectedDetails.appSpec.app}</span>
                <span className="text-[#9E9A92]" aria-hidden="true">·</span>
                <span>{selectedDetails.cell.category}</span>
                <span className="text-[#9E9A92]" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{selectedDetails.rowObj.timeLabel}</span>
              </div>
              <div className="text-[#64615B]">
                <span>{STATE_HUMAN[selectedDetails.cell.state]}</span>
                <span className="mx-1.5 text-[#9E9A92]" aria-hidden="true">·</span>
                <span>
                  {selectedDetails.cell.wasCut
                    ? 'Cut (down)'
                    : selectedDetails.cell.lifted
                      ? 'Lifted'
                      : 'Down'}
                </span>
                <span className="mx-1.5 text-[#9E9A92]" aria-hidden="true">·</span>
                <span>source: App Store privacy label</span>
              </div>
              {selectedDetails.cell.hollowNote && (
                <p className="text-[#2D6A4F]">{selectedDetails.cell.hollowNote}</p>
              )}
              {selectedDetails.rowObj.actions.length > 0 && (
                <p className="text-[#64615B] italic">
                  Activity: {selectedDetails.rowObj.actions.join('; ')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClearSelectedThread}
              aria-label="Clear selected thread"
              className="text-[#9E9A92] hover:text-[#1A1917] shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {selectedDetails.cell.state !== 'none' && !selectedDetails.cell.wasCut && (
            <div className="mt-2.5 flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onStageCut(
                    selectedDetails.appSpec.id,
                    selectedDetails.cell.category,
                    selectedDetails.rowObj.row,
                  )
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9E2A2B] underline decoration-[#9E2A2B]/40 underline-offset-2 hover:decoration-[#9E2A2B]"
              >
                <Scissors className="h-3 w-3" aria-hidden="true" />
                Cut from {selectedDetails.rowObj.timeLabel}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pending Cut Confirmation Banner (Rule 7) */}
      {pendingCut && (
        <div
          role="region"
          aria-label="Confirm thread cut"
          className="border-b border-[#DCD8CE] bg-[#FDF7F7] px-5 py-3.5 text-xs space-y-2.5"
        >
          <div className="font-semibold text-[#9E2A2B]">
            Confirm cut: {pendingCut.appName} · {pendingCut.category} from{' '}
            <span className="font-mono tabular-nums">{pendingCut.fromTimeLabel}</span>
          </div>
          <div className="space-y-1 text-[#1A1917] leading-relaxed">
            <p>
              <span className="font-medium">Will change:</span> This warp thread stays down from{' '}
              <span className="font-mono tabular-nums">{pendingCut.fromTimeLabel}</span> onward (
              <span className="font-mono tabular-nums">{pendingCut.futureSuppressedLifts}</span> scheduled lifts stopped).
            </p>
            <p>
              <span className="font-medium">Will not change:</span> Rows already woven before{' '}
              <span className="font-mono tabular-nums">{pendingCut.fromTimeLabel}</span> are never erased (
              <span className="font-mono tabular-nums">{pendingCut.alreadyWovenLifts}</span> prior lifts remain in the cloth).
            </p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onConfirmCut}
              className="bg-[#9E2A2B] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#7E2021] whitespace-nowrap"
            >
              Confirm cut
            </button>
            <button
              type="button"
              onClick={onCancelCut}
              className="border border-[#DCD8CE] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1917] transition-colors hover:bg-[#F4F2EC] whitespace-nowrap"
            >
              Keep thread
            </button>
          </div>
        </div>
      )}

      {/* Conversation Transcript */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-5 py-4 space-y-5 max-h-[580px] lg:max-h-[640px]"
      >
        {messages.map((msg, idx) => {
          const prevUserMsg =
            msg.isError && idx > 0
              ? [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user')
              : undefined;
          return (
            <article
              key={msg.id}
              className={`space-y-1.5 ${
                msg.role === 'user' ? 'border-t border-[#ECEAE4] pt-4' : ''
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#64615B]">
                <span className="font-medium text-[#1A1917]">
                  {msg.role === 'reader' ? 'Reader' : 'You'}
                </span>
                <span className="font-mono tabular-nums">{msg.timestamp}</span>
              </div>
              <div
                className={`text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.isError
                    ? 'text-[#9E2A2B]'
                    : msg.role === 'reader'
                      ? 'text-[#1A1917]'
                      : 'text-[#4A4741]'
                }`}
              >
                {msg.text}
              </div>
              {msg.isError && prevUserMsg && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onSubmitPrompt(prevUserMsg.text)}
                  className="text-xs font-medium text-[#1E3A5F] underline decoration-[#1E3A5F]/40 underline-offset-2 hover:decoration-[#1E3A5F]"
                >
                  Try again
                </button>
              )}
            </article>
          );
        })}

        {/* Quick starter choices while loom stands at Row 0 (Rule 7) */}
        {cloth.wovenRows === 0 && messages.length <= 2 && !isLoading && (
          <div className="space-y-2 border-t border-[#ECEAE4] pt-4">
            <p className="text-xs text-[#64615B]">Begin weaving:</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onQuickWeaveFullWeek}
                className="border border-[#1E3A5F] bg-[#1E3A5F] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#162C49]"
              >
                Weave full week (168 rows)
              </button>
              <button
                type="button"
                onClick={onQuickWeaveInstagramMon}
                className="border border-[#DCD8CE] bg-[#FBFBF8] px-3 py-1.5 text-xs font-medium text-[#1A1917] transition-colors hover:bg-[#EFECE4]"
              >
                Weave Instagram only for Monday
              </button>
            </div>
          </div>
        )}

        {isLoading && (
          <div className="border-t border-[#ECEAE4] pt-4 text-xs text-[#64615B]" role="status">
            Reading the cloth…
          </div>
        )}
      </div>

      {/* Natural-language Reader Composer */}
      <form
        onSubmit={handleFormSubmit}
        className="border-t border-[#DCD8CE] bg-[#FBFBF8] p-3.5"
      >
        <label htmlFor="reader-prompt-input" className="sr-only">
          Ask the Reader or direct the loom
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="reader-prompt-input"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleFormSubmit(e);
              }
            }}
            placeholder="Ask about a thread, cut a category, or weave a day…"
            className="flex-1 resize-none border border-[#DCD8CE] bg-white px-3 py-2 text-sm text-[#1A1917] placeholder:text-[#9E9A92] focus:border-[#1E3A5F] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || !draft.trim()}
            aria-label="Send to Reader"
            className="inline-flex h-10 w-10 items-center justify-center bg-[#1A1917] text-white transition-colors hover:bg-[#1E3A5F] disabled:opacity-35 shrink-0"
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64615B]">
          <span>
            Try: “Is Instagram spying through my microphone?” or “Which app is the worst?”
          </span>
          <span className="font-mono tabular-nums">
            {cloth.wovenRows > 0
              ? `Cloth edge: ${formatRowTime(cloth.wovenRows - 1, baseline.weft.days).timeLabel}`
              : 'Row 0 / 168'}
          </span>
        </div>
      </form>
    </aside>
  );
};

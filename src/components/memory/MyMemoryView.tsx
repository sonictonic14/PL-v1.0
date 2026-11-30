import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GenerativeMemoryData, VerdictValue } from '../../memory/types';
import { MEMORY_TOTAL_HOURS } from '../../memory/engine';
import {
  buildAskMemoryPopupContext,
  computeClothBlocks,
} from '../../memory/clothLayout';
import { WovenClothCanvas } from './WovenClothCanvas';
import { InspectorPanel, type InspectorTab } from './InspectorPanel';
import { MemoryClothLegend } from './MemoryClothLegend';
import { AskMemoryModal, type StructuredMemoryAnswer } from './AskMemoryModal';

interface MyMemoryViewProps {
  data: GenerativeMemoryData;
  wovenRows: number;
  isWeaving: boolean;
  inspectorTab: InspectorTab;
  isAskOpen: boolean;
  onChangeInspectorTab: (tab: InspectorTab) => void;
  onOpenAsk: () => void;
  onCloseAsk: () => void;
}

const VERDICTS_STORAGE_KEY = 'gm_verdicts_v1';
const SETTINGS_STORAGE_KEY = 'gm_settings_changed_v1';
const DEFAULT_SELECTED_BLOCK_ID = 'i10'; // "Come-back odds"

function readLocalJson<T extends Record<string, unknown>>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const MyMemoryView: React.FC<MyMemoryViewProps> = ({
  data,
  wovenRows,
  isWeaving,
  inspectorTab,
  isAskOpen,
  onChangeInspectorTab,
  onOpenAsk,
  onCloseAsk,
}) => {
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [highlightedSignalIds, setHighlightedSignalIds] = useState<ReadonlySet<string> | null>(
    null,
  );
  const [showCorrections, setShowCorrections] = useState<boolean>(false);

  const [savedVerdicts, setSavedVerdicts] = useState<Record<string, VerdictValue>>(() =>
    readLocalJson<Record<string, VerdictValue>>(VERDICTS_STORAGE_KEY, {}),
  );
  const [changedSettings, setChangedSettings] = useState<Record<string, boolean>>(() =>
    readLocalJson<Record<string, boolean>>(SETTINGS_STORAGE_KEY, {}),
  );

  // Step 6b Ask my memory modal state
  const [answers, setAnswers] = useState<StructuredMemoryAnswer[]>([]);
  const [isAskLoading, setIsAskLoading] = useState<boolean>(false);

  // Track whether the user manually interacted with block selection before weave finished
  const userHasSelectedRef = useRef<boolean>(false);
  const hasAutoSelectedRef = useRef<boolean>(false);

  // Persist verdicts and changed-setting checkboxes
  useEffect(() => {
    try {
      window.localStorage.setItem(VERDICTS_STORAGE_KEY, JSON.stringify(savedVerdicts));
    } catch {
      // Ignore storage quota issues
    }
  }, [savedVerdicts]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(changedSettings));
    } catch {
      // Ignore storage quota issues
    }
  }, [changedSettings]);

  // 12 visible inferences (sensitive guesses always hidden from this cloth & chat)
  const blocks = useMemo(() => computeClothBlocks(data, false), [data]);
  const hiddenSensitiveCount = useMemo(
    () => data.inferences.filter((inf) => inf.sensitive).length,
    [data],
  );

  // When a new weave starts, reset auto-select tracking unless user already picked a block
  useEffect(() => {
    if (isWeaving && wovenRows <= 1) {
      hasAutoSelectedRef.current = false;
    }
  }, [isWeaving, wovenRows]);

  // Automatically select "Come-back odds" (i10) when weaving finishes
  useEffect(() => {
    if (
      !isWeaving &&
      wovenRows >= MEMORY_TOTAL_HOURS &&
      !hasAutoSelectedRef.current &&
      !userHasSelectedRef.current
    ) {
      hasAutoSelectedRef.current = true;
      const defaultExists = blocks.some((b) => b.inference.id === DEFAULT_SELECTED_BLOCK_ID);
      if (defaultExists) {
        setSelectedBlockId(DEFAULT_SELECTED_BLOCK_ID);
      } else if (blocks.length > 0) {
        setSelectedBlockId(blocks[0].inference.id);
      }
    }
  }, [isWeaving, wovenRows, blocks]);

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.inference.id === selectedBlockId) ?? null,
    [blocks, selectedBlockId],
  );

  const handleSelectBlock = useCallback(
    (blockId: string) => {
      userHasSelectedRef.current = true;
      setSelectedBlockId(blockId);
      setHighlightedSignalIds(null);
      if (inspectorTab !== 'inspect') {
        onChangeInspectorTab('inspect');
      }
    },
    [inspectorTab, onChangeInspectorTab],
  );

  const handleClearSelection = useCallback(() => {
    userHasSelectedRef.current = true;
    setSelectedBlockId(null);
    setHighlightedSignalIds(null);
  }, []);

  const handleSetVerdict = useCallback((blockId: string, verdict: VerdictValue) => {
    setSavedVerdicts((prev) => ({ ...prev, [blockId]: verdict }));
  }, []);

  const handleToggleSettingChanged = useCallback((blockId: string, checked: boolean) => {
    setChangedSettings((prev) => ({ ...prev, [blockId]: checked }));
  }, []);

  const handleOpenAskForBlock = useCallback(
    (blockId: string) => {
      userHasSelectedRef.current = true;
      setSelectedBlockId(blockId);
      onOpenAsk();
    },
    [onOpenAsk],
  );

  const handleHighlightEvidence = useCallback((signalIds: string[]) => {
    if (signalIds.length === 0) {
      setHighlightedSignalIds(null);
      return;
    }
    setHighlightedSignalIds(new Set(signalIds));
  }, []);

  const callAskMemory = useCallback(
    async (params: {
      question: string;
      mode: 'standard' | 'other_interpretations';
      actionKind?: 'reveal' | 'trace' | 'question' | 'simulate' | 'freeform';
    }) => {
      if (isAskLoading) return;
      setIsAskLoading(true);

      const askContext = buildAskMemoryPopupContext({
        data,
        visibleBlocks: blocks,
        selectedBlock,
        savedVerdicts,
      });

      try {
        const res = await fetch('/api/memory/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: params.question,
            mode: params.mode,
            actionKind: params.actionKind ?? 'freeform',
            askContext,
          }),
        });

        const rawText = await res.text();
        let parsed: {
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
        } = {};
        if (rawText) {
          try {
            parsed = JSON.parse(rawText) as typeof parsed;
          } catch {
            parsed = {};
          }
        }

        if (!res.ok || parsed.error) {
          console.error('[Ask my memory] Request failed:', {
            url: '/api/memory/ask',
            status: res.status,
            error: parsed.error ?? null,
            body: rawText.slice(0, 500),
          });
          throw new Error(parsed.error || `Request failed with status ${res.status}.`);
        }

        if (params.mode === 'other_interpretations') {
          if (!Array.isArray(parsed.interpretations) || parsed.interpretations.length === 0) {
            console.error('[Ask my memory] Empty interpretations payload:', parsed);
            throw new Error('No alternative interpretations were returned.');
          }
          setAnswers((prev) => [
            ...prev,
            {
              id: makeId(),
              question: params.question,
              mode: 'other_interpretations',
              interpretations: parsed.interpretations,
              highlight_signals: selectedBlock?.feedingSignalIds ?? [],
            },
          ]);
        } else {
          setAnswers((prev) => [
            ...prev,
            {
              id: makeId(),
              question: params.question,
              mode: 'standard',
              recorded: parsed.recorded ?? '',
              inferred: parsed.inferred ?? '',
              could_change: parsed.could_change ?? '',
              unknown: parsed.unknown ?? '',
              highlight_signals: Array.isArray(parsed.highlight_signals)
                ? parsed.highlight_signals
                : selectedBlock?.feedingSignalIds ?? [],
            },
          ]);
        }
      } catch (err: unknown) {
        console.error('[Ask my memory] Full error:', err);
        setAnswers((prev) => [
          ...prev,
          {
            id: makeId(),
            question: params.question,
            mode: params.mode,
            error: 'Ask my memory could not reach the model. Your cloth is unchanged.',
          },
        ]);
      } finally {
        setIsAskLoading(false);
      }
    },
    [isAskLoading, data, blocks, selectedBlock, savedVerdicts],
  );

  const handleAskQuestion = useCallback(
    (
      question: string,
      actionKind?: 'reveal' | 'trace' | 'question' | 'simulate' | 'freeform',
    ) => {
      void callAskMemory({ question, mode: 'standard', actionKind });
    },
    [callAskMemory],
  );

  const handleOtherInterpretations = useCallback(() => {
    const label = selectedBlock ? selectedBlock.title : 'your visible records';
    void callAskMemory({
      question: `Other interpretations for ${label}`,
      mode: 'other_interpretations',
      actionKind: 'question',
    });
  }, [callAskMemory, selectedBlock]);

  return (
    <div className="flex flex-1 flex-col">
      {/* MAIN: one woven cloth (~1000px) on the left + Inspector (~400px) on the right, 1px black rule */}
      <div className="flex flex-1 flex-col lg:flex-row items-stretch py-5 gap-y-8 lg:gap-y-0">
        <div className="min-w-0 flex-1 lg:pr-5">
          <WovenClothCanvas
            data={data}
            blocks={blocks}
            wovenRows={wovenRows}
            isWeaving={isWeaving}
            selectedBlockId={selectedBlockId}
            highlightedSignalIds={highlightedSignalIds}
            savedVerdicts={savedVerdicts}
            onSelectBlock={handleSelectBlock}
            onClearSelection={handleClearSelection}
          />
        </div>

        <aside
          aria-label="Inspector"
          className="w-full lg:w-[390px] xl:w-[400px] shrink-0 border-t border-[#141414] pt-6 lg:border-t-0 lg:border-l lg:border-[#141414] lg:pl-5 lg:pt-0"
        >
          <InspectorPanel
            data={data}
            activeTab={inspectorTab}
            blocks={blocks}
            selectedBlock={selectedBlock}
            isWeaving={isWeaving}
            savedVerdicts={savedVerdicts}
            changedSettings={changedSettings}
            onSelectBlock={handleSelectBlock}
            onSetVerdict={handleSetVerdict}
            onToggleSettingChanged={handleToggleSettingChanged}
            onOpenAskForBlock={handleOpenAskForBlock}
          />
        </aside>
      </div>

      {/* LEGEND */}
      <MemoryClothLegend data={data} />

      {/* CORRECTIONS PANEL (toggled from footer "What we got wrong") */}
      {showCorrections && (
        <section
          aria-label="What we got wrong"
          data-testid="corrections-panel"
          className="border-t border-[#141414] bg-[#F0EEE8] p-4 my-2 space-y-3"
        >
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-sans text-[15px] font-bold text-[#141414]">
              What we got wrong
            </h2>
            <button
              type="button"
              onClick={() => setShowCorrections(false)}
              className="text-[11.5px] underline underline-offset-2 text-[#141414] hover:font-bold"
            >
              Close
            </button>
          </div>
          <ul className="space-y-2.5">
            {data.corrections_log.map((entry, idx) => (
              <li
                key={`corr-${idx}`}
                className="border-t border-[#C9C5B9] first:border-t-0 pt-2 first:pt-0 text-[11.5px] leading-snug text-[#141414]"
              >
                <div className="font-bold text-[#3A3832]">{entry.date}</div>
                <div>
                  <span className="font-bold">What went wrong:</span> {entry.what}
                </div>
                <div>
                  <span className="font-bold">How it was fixed:</span> {entry.fix}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* FOOTER: hidden sensitive count, meta.not_contest, meta.privacy, "What we got wrong" */}
      <footer className="border-t border-[#C9C5B9] py-4 text-[11.5px] leading-snug text-[#3A3832] flex flex-wrap items-baseline justify-between gap-3">
        <div className="space-y-1">
          <p data-testid="sensitive-hidden-note">
            {hiddenSensitiveCount} sensitive guesses hidden.
          </p>
          <p>{data.meta.not_contest}</p>
          <p>{data.meta.privacy}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCorrections((v) => !v)}
          aria-expanded={showCorrections}
          className="shrink-0 text-[11.5px] text-[#141414] underline underline-offset-2 hover:font-bold"
        >
          What we got wrong
        </button>
      </footer>

      {/* STEP 6b: Floating "Ask my memory" pop-up */}
      <AskMemoryModal
        isOpen={isAskOpen}
        contextBlock={selectedBlock}
        answers={answers}
        isLoading={isAskLoading}
        onClose={onCloseAsk}
        onAskQuestion={handleAskQuestion}
        onOtherInterpretations={handleOtherInterpretations}
        onHighlightEvidence={handleHighlightEvidence}
      />
    </div>
  );
};

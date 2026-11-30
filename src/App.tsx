import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CutRule,
  HealthBridgeMode,
  LoomBaseline,
  PendingCutProposal,
  ReaderMessage,
  SelectedThreadRef,
  WeaveOptions,
  WeftConfig,
} from './loom/types';
import {
  buildReaderContextPayload,
  computeCloth,
  DAY_START_HOUR,
  formatHour12,
  formatRowTime,
  HOURS_PER_DAY,
  previewCutProposal,
  TOTAL_ROWS,
} from './loom/engine';
import type { GenerativeMemoryData } from './memory/types';
import { formatMemoryHourIndex, MEMORY_TOTAL_HOURS } from './memory/engine';
import { LoomCanvas } from './components/LoomCanvas';
import type { WeaveScope } from './components/LoomToolbar';
import { AppsColumn } from './components/AppsColumn';
import { ReaderFolio } from './components/ReaderFolio';
import { PatternLegend } from './components/PatternLegend';
import { WarpLabelsView } from './components/WarpLabelsView';
import { ScheduleView } from './components/ScheduleView';
import { PromptsView } from './components/PromptsView';
import { MyMemoryView } from './components/memory/MyMemoryView';
import type { InspectorTab } from './components/memory/InspectorPanel';

type PrimaryMode = 'my_memory' | 'sample_memory';
type ActiveTab = 'pattern' | 'labels' | 'schedule' | 'prompts';

function nowClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [memoryData, setMemoryData] = useState<GenerativeMemoryData | null>(null);
  const [baseline, setBaseline] = useState<LoomBaseline | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isEvalMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('eval') === '1';
  }, []);

  const [primaryMode, setPrimaryMode] = useState<PrimaryMode>('my_memory');
  const [activeTab, setActiveTab] = useState<ActiveTab>('pattern');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspect');
  const [isAskOpen, setIsAskOpen] = useState<boolean>(false);

  // My memory auto-weave state (168 rows, 1 row per hour, ~8 seconds)
  const [myMemoryRunId, setMyMemoryRunId] = useState<number>(0);
  const [myMemoryWovenRows, setMyMemoryWovenRows] = useState<number>(0);
  const [isMyMemoryWeaving, setIsMyMemoryWeaving] = useState<boolean>(false);

  // Sample memory state (unchanged from loom_baseline.json)
  const [scope, setScope] = useState<WeaveScope>('day');
  const [sampleWeaveRunId, setSampleWeaveRunId] = useState<number>(0);
  const [wovenRows, setWovenRows] = useState<number>(DAY_START_HOUR);
  const [isWeaving, setIsWeaving] = useState<boolean>(false);

  const [activeAppIds, setActiveAppIds] = useState<string[]>([]);
  const [cuts, setCuts] = useState<CutRule[]>([]);
  const [claudeTraining, setClaudeTraining] = useState<boolean>(false);
  const [improveHealthAndActivity, setImproveHealthAndActivity] = useState<boolean>(false);
  const [metaAccountsBridge, setMetaAccountsBridge] = useState<boolean>(false);
  const [healthBridgeMode, setHealthBridgeMode] = useState<HealthBridgeMode>('auto');
  const [customWeft, setCustomWeft] = useState<WeftConfig | null>(null);

  const [selectedThread, setSelectedThread] = useState<SelectedThreadRef | null>(null);
  const [pendingCut, setPendingCut] = useState<PendingCutProposal | null>(null);
  const [isReaderLoading, setIsReaderLoading] = useState<boolean>(false);
  const [messages, setMessages] = useState<ReaderMessage[]>([]);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/assets/aistudio/generative_memory_361ad388.json').then((res) => {
        if (!res.ok) throw new Error(`Failed to load generative_memory.json (${res.status}).`);
        return res.json() as Promise<GenerativeMemoryData>;
      }),
      fetch('/assets/aistudio/loom_baseline_2f237a96.json').then((res) => {
        if (!res.ok) throw new Error(`Failed to load loom_baseline.json (${res.status}).`);
        return res.json() as Promise<LoomBaseline>;
      }),
    ])
      .then(([memData, baseData]) => {
        if (cancelled) return;
        setMemoryData(memData);
        setBaseline(baseData);
        setActiveAppIds(baseData.warp.map((w) => w.id));
        setCustomWeft(baseData.weft);
        setMyMemoryRunId((n) => n + 1);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load data for Generative Memory.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // My memory auto-weave: 168 rows, one row per hour, ~8 seconds (48ms per row = 8.06s)
  useEffect(() => {
    if (!memoryData || primaryMode !== 'my_memory' || myMemoryRunId === 0) return;

    let current = 0;
    setMyMemoryWovenRows(0);
    setIsMyMemoryWeaving(true);

    const timer = window.setInterval(() => {
      current = Math.min(MEMORY_TOTAL_HOURS, current + 1);
      setMyMemoryWovenRows(current);
      if (current >= MEMORY_TOTAL_HOURS) {
        window.clearInterval(timer);
        setIsMyMemoryWeaving(false);
      }
    }, 48);

    return () => {
      window.clearInterval(timer);
    };
  }, [memoryData, primaryMode, myMemoryRunId]);

  // Sample memory auto-weave (unchanged: Day 1 hr/0.5s, Week 2 hrs/0.1s)
  useEffect(() => {
    if (!baseline || primaryMode !== 'sample_memory' || sampleWeaveRunId === 0) return;

    const startRow = scope === 'day' ? DAY_START_HOUR : 0;
    const endRow = scope === 'day' ? HOURS_PER_DAY : TOTAL_ROWS;
    const step = scope === 'day' ? 1 : 2;
    const intervalMs = scope === 'day' ? 500 : 100;

    let current = startRow;
    setWovenRows(current);
    setIsWeaving(true);

    const timer = window.setInterval(() => {
      current = Math.min(endRow, current + step);
      setWovenRows(current);
      if (current >= endRow) {
        window.clearInterval(timer);
        setIsWeaving(false);
      }
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [baseline, primaryMode, scope, sampleWeaveRunId]);

  const weaveOptions: WeaveOptions = useMemo(
    () => ({
      wovenRows,
      activeAppIds,
      cuts,
      claudeTraining,
      improveHealthAndActivity,
      metaAccountsBridge,
      healthClaudeBridgeMode: healthBridgeMode,
      customWeft: customWeft ?? undefined,
    }),
    [
      wovenRows,
      activeAppIds,
      cuts,
      claudeTraining,
      improveHealthAndActivity,
      metaAccountsBridge,
      healthBridgeMode,
      customWeft,
    ],
  );

  const cloth = useMemo(() => {
    if (!baseline) return null;
    return computeCloth(baseline, weaveOptions);
  }, [baseline, weaveOptions]);

  const callReader = useCallback(
    async (params: {
      mode: 'thread' | 'cloth' | 'cut_proposal' | 'cut_confirmed' | 'toggle_claude' | 'ask';
      userPrompt: string;
      nextOptions?: WeaveOptions;
      nextSelected?: SelectedThreadRef | null;
      nextPendingCut?: PendingCutProposal | null;
      appendUserBubble?: boolean;
    }) => {
      if (!baseline) return;
      const effectiveOptions = params.nextOptions ?? weaveOptions;
      const effectiveCloth = computeCloth(baseline, effectiveOptions);
      const effectiveSelected =
        params.nextSelected !== undefined ? params.nextSelected : selectedThread;
      const effectivePending =
        params.nextPendingCut !== undefined ? params.nextPendingCut : pendingCut;

      if (params.appendUserBubble) {
        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: 'user',
            text: params.userPrompt,
            timestamp: nowClock(),
          },
        ]);
      }

      const loomContext = buildReaderContextPayload({
        baseline,
        cloth: effectiveCloth,
        options: effectiveOptions,
        selectedThread: effectiveSelected,
        pendingCut: effectivePending,
        sessionHasCitedSelfReported: true,
      });

      setIsReaderLoading(true);
      try {
        const res = await fetch('/api/reader', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: params.mode,
            userPrompt: params.userPrompt,
            loomContext,
            history: messagesRef.current.slice(-6).map((m) => ({
              role: m.role,
              text: m.text,
            })),
          }),
        });
        const rawText = await res.text();
        let data: { text?: string; error?: string } = {};
        if (rawText) {
          try {
            data = JSON.parse(rawText) as { text?: string; error?: string };
          } catch {
            data = {};
          }
        }

        if (!res.ok || !data.text) {
          throw new Error(data.error || `The reading request failed with status ${res.status}.`);
        }

        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: 'reader',
            kind:
              params.mode === 'cut_proposal'
                ? 'cut_proposal'
                : params.mode === 'thread'
                  ? 'thread'
                  : 'answer',
            text: data.text!,
            timestamp: nowClock(),
            selectedRef: effectiveSelected ?? undefined,
            pendingCut: effectivePending ?? undefined,
          },
        ]);
      } catch (err: unknown) {
        const errorText =
          err instanceof Error
            ? err.message
            : 'Unable to reach the reading service right now.';
        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: 'reader',
            kind: 'error',
            text: errorText,
            timestamp: nowClock(),
            isError: true,
          },
        ]);
      } finally {
        setIsReaderLoading(false);
      }
    },
    [baseline, weaveOptions, selectedThread, pendingCut],
  );

  const handleChangePrimaryMode = (nextMode: PrimaryMode) => {
    setPrimaryMode(nextMode);
    if (nextMode === 'my_memory') {
      setMyMemoryRunId((n) => n + 1);
    } else {
      setIsAskOpen(false);
      setActiveTab('pattern');
      setSampleWeaveRunId((n) => n + 1);
    }
  };

  const handleChangeScope = (nextScope: WeaveScope) => {
    setPendingCut(null);
    setScope(nextScope);
    setSampleWeaveRunId((n) => n + 1);
    if (
      selectedThread &&
      (nextScope === 'day'
        ? selectedThread.row < DAY_START_HOUR || selectedThread.row >= HOURS_PER_DAY
        : selectedThread.row >= TOTAL_ROWS)
    ) {
      setSelectedThread(null);
    }
  };

  const handleToggleApp = (appId: string) => {
    setActiveAppIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId],
    );
  };

  const handleSelectThread = (ref: SelectedThreadRef) => {
    if (!baseline) return;
    setSelectedThread(ref);
    const appName = baseline.warp.find((w) => w.id === ref.appId)?.app ?? ref.appId;
    const timeLabel = formatRowTime(ref.row, baseline.weft.days).timeLabel;
    void callReader({
      mode: 'thread',
      userPrompt: `Read the ${appName} ${ref.category} thread at ${timeLabel}.`,
      nextSelected: ref,
      appendUserBubble: false,
    });
  };

  const handleStageCut = (appId: string, category: string, fromRow: number) => {
    if (!baseline || !cloth) return;
    const proposal = previewCutProposal(baseline, cloth, appId, category, fromRow);
    setPendingCut(proposal);
    setActiveTab('pattern');

    void callReader({
      mode: 'cut_proposal',
      userPrompt: `Explain what cutting ${category} for ${proposal.appName} from ${proposal.fromTimeLabel} will and will not change.`,
      nextPendingCut: proposal,
      appendUserBubble: false,
    });
  };

  const handleConfirmCut = () => {
    if (!baseline || !pendingCut) return;
    const newCut: CutRule = {
      id: makeId(),
      appId: pendingCut.appId,
      category: pendingCut.category,
      fromRow: pendingCut.fromRow,
    };
    const nextCuts = [...cuts, newCut];
    const nextOptions: WeaveOptions = {
      ...weaveOptions,
      cuts: nextCuts,
    };
    setCuts(nextCuts);
    const confirmed = pendingCut;
    setPendingCut(null);

    void callReader({
      mode: 'cut_confirmed',
      userPrompt: `The cut on ${confirmed.appName} ${confirmed.category} from ${confirmed.fromTimeLabel} is confirmed.`,
      nextOptions,
      nextPendingCut: null,
      appendUserBubble: false,
    });
  };

  const handleCancelCut = () => {
    setPendingCut(null);
  };

  const handleRemoveCut = (cutId: string) => {
    setCuts((prev) => prev.filter((c) => c.id !== cutId));
  };

  const handleSubmitPrompt = (rawText: string) => {
    if (!baseline) return;
    setActiveTab('pattern');
    void callReader({
      mode: 'ask',
      userPrompt: rawText,
      appendUserBubble: true,
    });
  };

  // Compute live status text for the active mode
  const statusLine = useMemo(() => {
    if (primaryMode === 'my_memory') {
      const done = !isMyMemoryWeaving && myMemoryWovenRows >= MEMORY_TOTAL_HOURS;
      if (done) {
        return 'My memory is woven: 168 hours, Mon 23 to Sun 29 November 2026.';
      }
      const curRow = Math.max(0, Math.min(MEMORY_TOTAL_HOURS - 1, myMemoryWovenRows > 0 ? myMemoryWovenRows - 1 : 0));
      const { label } = formatMemoryHourIndex(curRow);
      return `Weaving my memory, one row per hour. Now at ${label}.`;
    }

    if (!baseline) return '';
    if (scope === 'day') {
      const isComplete = !isWeaving && wovenRows >= HOURS_PER_DAY;
      if (isComplete) {
        return 'Monday is woven, 6 am to midnight. Switch views to weave it again. Nothing is collected from you.';
      }
      const currentHour = Math.max(
        DAY_START_HOUR,
        Math.min(HOURS_PER_DAY - 1, wovenRows > DAY_START_HOUR ? wovenRows - 1 : DAY_START_HOUR),
      );
      return `Weaving Monday, one row per hour. Now at ${formatHour12(currentHour)}.`;
    }

    const isComplete = !isWeaving && wovenRows >= TOTAL_ROWS;
    if (isComplete) {
      return 'The week is woven: 168 hours. Switch views to weave it again. Nothing is collected from you.';
    }
    const currentRow = Math.max(0, Math.min(TOTAL_ROWS - 1, wovenRows > 0 ? wovenRows - 1 : 0));
    const { day, hour } = formatRowTime(currentRow, baseline.weft.days);
    return `Weaving the week, one row per hour. Now at ${day} ${formatHour12(hour)}.`;
  }, [primaryMode, isMyMemoryWeaving, myMemoryWovenRows, baseline, scope, isWeaving, wovenRows]);

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-[#E6E3DA] text-[#141414]">
        <div className="max-w-md space-y-3">
          <h1 className="font-sans text-3xl font-normal text-[#141414]">Generative Memory</h1>
          <p className="text-sm text-[#3A3832]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!memoryData || !baseline || !cloth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#E6E3DA] text-sm text-[#141414]">
        Loading Generative Memory.
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#E6E3DA] text-[#141414]">
      <div
        className={`mx-auto flex w-full flex-1 flex-col px-5 lg:px-6 ${
          primaryMode === 'my_memory' ? 'max-w-[1460px]' : 'max-w-[1680px]'
        }`}
      >
        {/* HEADER */}
        <header className="border-b border-[#141414] py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5 min-w-0">
              <h1 className="font-sans text-[42px] font-normal leading-none tracking-tight text-[#141414] whitespace-nowrap shrink-0">
                <a
                  href="#memory"
                  onClick={(e) => {
                    e.preventDefault();
                    setPrimaryMode('my_memory');
                  }}
                >
                  Generative Memory
                </a>
              </h1>

              <div className="hidden sm:block h-10 w-px bg-[#141414] shrink-0" aria-hidden="true" />

              <div className="space-y-0.5 min-w-0">
                <div className="text-[15px] font-bold leading-snug text-[#141414]">
                  Who do my apps think I am?
                </div>
                <div className="text-[12px] font-normal leading-snug text-[#3A3832]">
                  You leave traces. Systems make meaning. See what they record, what they guess, and
                  how it shapes your experience.
                </div>
              </div>
            </div>

            {primaryMode === 'my_memory' ? (
              <button
                type="button"
                onClick={() => setIsAskOpen(true)}
                data-testid="open-ask-memory-btn"
                className="shrink-0 border border-[#141414] bg-[#E6E3DA] px-4 py-2 text-[13px] font-bold text-[#141414] whitespace-nowrap hover:bg-[#141414] hover:text-[#E6E3DA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]"
              >
                Ask my memory
              </button>
            ) : (
              isEvalMode && (
                <nav aria-label="Evaluation navigation" className="flex items-center gap-5 text-[13px]">
                  {(
                    [
                      { id: 'pattern', label: 'Pattern' },
                      { id: 'labels', label: 'Warp Labels' },
                      { id: 'schedule', label: 'Schedule' },
                      { id: 'prompts', label: 'Prompts' },
                    ] as const
                  ).map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`py-0.5 text-[#141414] whitespace-nowrap shrink-0 ${
                          active
                            ? 'font-bold underline underline-offset-4'
                            : 'font-normal hover:underline underline-offset-4'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              )
            )}
          </div>
        </header>

        {/* CONTROL ROW (1px black rules above via header border-b and below) */}
        <div className="border-b border-[#141414] py-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="inline-flex shrink-0" role="group" aria-label="Memory source">
                <button
                  type="button"
                  onClick={() => handleChangePrimaryMode('my_memory')}
                  aria-pressed={primaryMode === 'my_memory'}
                  className={`border border-[#141414] px-4 py-1.5 text-[13px] leading-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                    primaryMode === 'my_memory'
                      ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                      : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414]/10'
                  }`}
                >
                  My memory
                </button>
                <button
                  type="button"
                  onClick={() => handleChangePrimaryMode('sample_memory')}
                  aria-pressed={primaryMode === 'sample_memory'}
                  className={`-ml-px border border-[#141414] px-4 py-1.5 text-[13px] leading-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                    primaryMode === 'sample_memory'
                      ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                      : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414]/10'
                  }`}
                >
                  Sample memory
                </button>
              </div>

              <div className="h-6 w-px bg-[#141414] shrink-0" aria-hidden="true" />

              {primaryMode === 'my_memory' ? (
                <div className="inline-flex shrink-0" role="tablist" aria-label="Inspector views">
                  {(
                    [
                      { id: 'overview', label: 'Overview' },
                      { id: 'inspect', label: 'Inspect' },
                      { id: 'contest', label: 'Contest' },
                    ] as const
                  ).map((tab, idx) => {
                    const active = inspectorTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setInspectorTab(tab.id)}
                        className={`${idx > 0 ? '-ml-px' : ''} border border-[#141414] px-4 py-1.5 text-[13px] leading-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                          active
                            ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                            : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414]/10'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <div className="inline-flex shrink-0" role="group" aria-label="Time span">
                    <button
                      type="button"
                      onClick={() => handleChangeScope('day')}
                      aria-pressed={scope === 'day'}
                      className={`border border-[#141414] px-3.5 py-1.5 text-[12.5px] leading-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                        scope === 'day'
                          ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                          : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414]/10'
                      }`}
                    >
                      Day
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeScope('week')}
                      aria-pressed={scope === 'week'}
                      className={`-ml-px border border-[#141414] px-3.5 py-1.5 text-[12.5px] leading-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414] ${
                        scope === 'week'
                          ? 'bg-[#141414] text-[#E6E3DA] font-bold'
                          : 'bg-[#E6E3DA] text-[#141414] font-normal hover:bg-[#141414]/10'
                      }`}
                    >
                      Week
                    </button>
                  </div>

                  <div className="h-6 w-px bg-[#141414] shrink-0" aria-hidden="true" />

                  <div
                    className="text-[12.5px] leading-snug text-[#3A3832]"
                    role="status"
                    aria-live="polite"
                  >
                    {statusLine}
                  </div>
                </>
              )}
            </div>

            {primaryMode === 'my_memory' && (
              <div className="text-[12.5px] leading-snug text-[#141414] whitespace-nowrap">
                Mon 23 to Sun 29 Nov 2026
              </div>
            )}
          </div>
        </div>

        {/* MODE 1: MY MEMORY (Step 6a woven cloth + Inspector + Step 6b Ask my memory) */}
        {primaryMode === 'my_memory' ? (
          <main className="flex flex-1 flex-col">
            <MyMemoryView
              data={memoryData}
              wovenRows={myMemoryWovenRows}
              isWeaving={isMyMemoryWeaving}
              inspectorTab={inspectorTab}
              isAskOpen={isAskOpen}
              onChangeInspectorTab={setInspectorTab}
              onOpenAsk={() => setIsAskOpen(true)}
              onCloseAsk={() => setIsAskOpen(false)}
            />
          </main>
        ) : (
          /* MODE 2: SAMPLE MEMORY (existing loom_baseline.json experience, unchanged) */
          <>
            <main className="flex-1 py-5">
              {(!isEvalMode || activeTab === 'pattern') && (
                <div className="grid grid-cols-1 lg:grid-cols-[auto_minmax(220px,255px)_minmax(310px,1fr)] items-stretch gap-y-8 lg:gap-y-0">
                  <div className="min-w-0 lg:pr-5">
                    <LoomCanvas
                      baseline={baseline}
                      cloth={cloth}
                      scope={scope}
                      isWeaving={isWeaving}
                      activeAppIds={activeAppIds}
                      improveHealthAndActivity={improveHealthAndActivity}
                      selectedThread={selectedThread}
                      pendingCut={pendingCut}
                      onSelectThread={handleSelectThread}
                    />
                  </div>

                  <div className="min-w-0 border-t border-[#141414] pt-6 lg:border-t-0 lg:border-l lg:border-[#141414] lg:px-5 lg:pt-0">
                    <AppsColumn
                      baseline={baseline}
                      activeAppIds={activeAppIds}
                      improveHealthAndActivity={improveHealthAndActivity}
                      onToggleApp={handleToggleApp}
                    />
                  </div>

                  <div className="min-w-0 border-t border-[#141414] pt-6 lg:border-t-0 lg:border-l lg:border-[#141414] lg:pl-5 lg:pt-0">
                    <ReaderFolio
                      baseline={baseline}
                      cloth={cloth}
                      messages={messages}
                      isLoading={isReaderLoading}
                      selectedThread={selectedThread}
                      pendingCut={pendingCut}
                      cuts={cuts}
                      claudeTraining={claudeTraining}
                      improveHealthAndActivity={improveHealthAndActivity}
                      metaAccountsBridge={metaAccountsBridge}
                      healthBridgeMode={healthBridgeMode}
                      onToggleClaudeTraining={setClaudeTraining}
                      onChangeHealthBridgeMode={setHealthBridgeMode}
                      onToggleMetaBridge={() => setMetaAccountsBridge((v) => !v)}
                      onToggleImproveHealth={() => setImproveHealthAndActivity((v) => !v)}
                      onStageCut={handleStageCut}
                      onConfirmCut={handleConfirmCut}
                      onCancelCut={handleCancelCut}
                      onRemoveCut={handleRemoveCut}
                      onSubmitPrompt={handleSubmitPrompt}
                      onClearSelectedThread={() => setSelectedThread(null)}
                    />
                  </div>
                </div>
              )}

              {isEvalMode && activeTab === 'labels' && (
                <WarpLabelsView
                  baseline={baseline}
                  cloth={cloth}
                  currentRow={wovenRows}
                  onStageCutFromCatalog={(appId, category) =>
                    handleStageCut(appId, category, wovenRows >= TOTAL_ROWS ? 48 : wovenRows)
                  }
                />
              )}

              {isEvalMode && activeTab === 'schedule' && customWeft && (
                <ScheduleView
                  baseline={baseline}
                  weft={customWeft}
                  onUpdateWeft={setCustomWeft}
                  onResetWeft={() => setCustomWeft(baseline.weft)}
                  onApplyAndReturn={() => {
                    setActiveTab('pattern');
                  }}
                />
              )}

              {isEvalMode && activeTab === 'prompts' && (
                <PromptsView
                  baseline={baseline}
                  onRunPrompt={(promptText) => handleSubmitPrompt(promptText)}
                />
              )}
            </main>

            {(!isEvalMode || activeTab === 'pattern') && <PatternLegend scope={scope} />}

            <footer className="py-4 text-[11.5px] leading-snug text-[#3A3832]">
              Privacy labels are written by each app&apos;s developer and are not checked by Apple. Retrieved 28 November 2026. The week shown is simulated.
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

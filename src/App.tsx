import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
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
  formatRowTime,
  previewCutProposal,
  TOTAL_ROWS,
} from './loom/engine';
import { parseUserCommand } from './loom/commands';
import { LoomCanvas } from './components/LoomCanvas';
import { LoomToolbar } from './components/LoomToolbar';
import { ReaderFolio } from './components/ReaderFolio';
import { WarpLabelsView } from './components/WarpLabelsView';
import { ScheduleView } from './components/ScheduleView';
import { PromptsView } from './components/PromptsView';

type ActiveTab = 'loom' | 'labels' | 'schedule' | 'prompts';

function nowClock(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const OPENING_READER_QUESTION =
  'Ninety-eight warp threads are tensioned across seven apps, ready for the first pass of the shuttle. Before we weave, which apps or days of the week would you like to see first?';

export default function App() {
  const [baseline, setBaseline] = useState<LoomBaseline | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('loom');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [wovenRows, setWovenRows] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeAppIds, setActiveAppIds] = useState<string[]>([]);
  const [cuts, setCuts] = useState<CutRule[]>([]);
  const [claudeTraining, setClaudeTraining] = useState<boolean>(false);
  const [improveHealthAndActivity, setImproveHealthAndActivity] = useState<boolean>(false);
  const [metaAccountsBridge, setMetaAccountsBridge] = useState<boolean>(false);
  const [healthBridgeMode, setHealthBridgeMode] = useState<HealthBridgeMode>('auto');
  const [customWeft, setCustomWeft] = useState<WeftConfig | null>(null);
  const [zoomMode, setZoomMode] = useState<'week' | 'close'>('week');

  const [selectedThread, setSelectedThread] = useState<SelectedThreadRef | null>(null);
  const [pendingCut, setPendingCut] = useState<PendingCutProposal | null>(null);
  const [showCutPicker, setShowCutPicker] = useState<boolean>(false);
  const [sessionHasCitedSelfReported, setSessionHasCitedSelfReported] = useState<boolean>(false);
  const [isReaderLoading, setIsReaderLoading] = useState<boolean>(false);
  const [messages, setMessages] = useState<ReaderMessage[]>([
    {
      id: 'opening-question',
      role: 'reader',
      kind: 'greeting',
      text: OPENING_READER_QUESTION,
      timestamp: nowClock(),
    },
  ]);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Load baseline JSON directly from the attached local asset path
  useEffect(() => {
    let cancelled = false;
    fetch('/assets/aistudio/loom_baseline_2f237a96.json')
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load baseline JSON (${res.status})`);
        return res.json() as Promise<LoomBaseline>;
      })
      .then((data) => {
        if (cancelled) return;
        setBaseline(data);
        setActiveAppIds(data.warp.map((w) => w.id));
        setCustomWeft(data.weft);

        // Support ?autostart=1 to open directly with a fully woven 168-row cloth
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1') {
          setWovenRows(TOTAL_ROWS);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load loom baseline.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Shuttle animation loop (deterministic 1-row-per-tick weaving)
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setWovenRows((prev) => {
        if (prev >= TOTAL_ROWS) {
          setIsPlaying(false);
          return TOTAL_ROWS;
        }
        return prev + 1;
      });
    }, 45);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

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
        sessionHasCitedSelfReported,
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
        const data = (await res.json()) as {
          text?: string;
          citedSelfReported?: boolean;
          error?: string;
        };

        if (!res.ok || !data.text) {
          throw new Error(data.error || `Reader request failed (${res.status})`);
        }

        if (data.citedSelfReported) {
          setSessionHasCitedSelfReported(true);
        }

        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: 'reader',
            kind: params.mode === 'cut_proposal' ? 'cut_proposal' : params.mode === 'thread' ? 'thread' : 'cloth',
            text: data.text!,
            timestamp: nowClock(),
            selectedRef: effectiveSelected ?? undefined,
            pendingCut: effectivePending ?? undefined,
          },
        ]);
      } catch (err: unknown) {
        const errorText =
          err instanceof Error ? err.message : 'Unable to reach the Reader service.';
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
    [baseline, weaveOptions, selectedThread, pendingCut, sessionHasCitedSelfReported],
  );

  // Handlers
  const handleTogglePlay = () => {
    if (wovenRows >= TOTAL_ROWS) {
      setWovenRows(0);
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const handleStepHour = () => {
    setIsPlaying(false);
    setWovenRows((r) => Math.min(TOTAL_ROWS, r + 1));
  };

  const handleWeaveFullWeek = () => {
    if (!baseline) return;
    setIsPlaying(false);
    const allIds = baseline.warp.map((w) => w.id);
    setActiveAppIds(allIds);
    setWovenRows(TOTAL_ROWS);
    setPendingCut(null);
    const nextOptions: WeaveOptions = {
      ...weaveOptions,
      activeAppIds: allIds,
      wovenRows: TOTAL_ROWS,
    };
    void callReader({
      mode: 'cloth',
      userPrompt: 'Weave the full week (168 rows) and read the cloth that emerges.',
      nextOptions,
      nextSelected: null,
      nextPendingCut: null,
      appendUserBubble: true,
    });
  };

  const handleQuickWeaveInstagramMon = () => {
    if (!baseline) return;
    setIsPlaying(false);
    const nextOptions: WeaveOptions = {
      ...weaveOptions,
      activeAppIds: ['instagram'],
      wovenRows: 24,
    };
    setActiveAppIds(['instagram']);
    setWovenRows(24);
    setPendingCut(null);
    void callReader({
      mode: 'cloth',
      userPrompt: 'Weave Instagram only for Monday.',
      nextOptions,
      nextSelected: null,
      nextPendingCut: null,
      appendUserBubble: true,
    });
  };

  const handleResetLoom = () => {
    if (!baseline) return;
    setIsPlaying(false);
    setWovenRows(0);
    setActiveAppIds(baseline.warp.map((w) => w.id));
    setCuts([]);
    setSelectedThread(null);
    setPendingCut(null);
    setShowCutPicker(false);
  };

  const handleToggleApp = (appId: string) => {
    setActiveAppIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId],
    );
  };

  const handleSelectAllApps = () => {
    if (!baseline) return;
    setActiveAppIds(baseline.warp.map((w) => w.id));
  };

  const handleSelectThread = (ref: SelectedThreadRef) => {
    if (!baseline) return;
    setSelectedThread(ref);
    const ensuredRows = Math.max(wovenRows, ref.row + 1);
    const nextOptions: WeaveOptions = {
      ...weaveOptions,
      wovenRows: ensuredRows,
    };
    if (ensuredRows !== wovenRows) {
      setWovenRows(ensuredRows);
    }
    const appName = baseline.warp.find((w) => w.id === ref.appId)?.app ?? ref.appId;
    const timeLabel = formatRowTime(ref.row, baseline.weft.days).timeLabel;
    void callReader({
      mode: 'thread',
      userPrompt: `Inspect ${appName} · ${ref.category} at ${timeLabel}.`,
      nextOptions,
      nextSelected: ref,
      appendUserBubble: true,
    });
  };

  const handleStageCut = (appId: string, category: string, fromRow: number, customPrompt?: string) => {
    if (!baseline) return;
    setIsPlaying(false);
    setShowCutPicker(false);
    const ensuredRows = Math.max(wovenRows, TOTAL_ROWS);
    const nextOptions: WeaveOptions = {
      ...weaveOptions,
      wovenRows: ensuredRows,
      activeAppIds: activeAppIds.includes(appId) ? activeAppIds : [...activeAppIds, appId],
    };
    if (ensuredRows !== wovenRows) setWovenRows(ensuredRows);
    if (!activeAppIds.includes(appId)) setActiveAppIds(nextOptions.activeAppIds);

    const previewCloth = computeCloth(baseline, nextOptions);
    const proposal = previewCutProposal(baseline, previewCloth, appId, category, fromRow);
    setPendingCut(proposal);
    setActiveTab('loom');

    void callReader({
      mode: 'cut_proposal',
      userPrompt:
        customPrompt ??
        `Cut ${category} for ${proposal.appName} from ${proposal.fromTimeLabel}.`,
      nextOptions,
      nextPendingCut: proposal,
      appendUserBubble: true,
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
      userPrompt: `Confirmed: cut ${confirmed.category} for ${confirmed.appName} from ${confirmed.fromTimeLabel}.`,
      nextOptions,
      nextPendingCut: null,
      appendUserBubble: true,
    });
  };

  const handleCancelCut = () => {
    setPendingCut(null);
  };

  const handleRemoveCut = (cutId: string) => {
    setCuts((prev) => prev.filter((c) => c.id !== cutId));
  };

  const handleToggleClaudeTraining = (nextValue: boolean, notifyReader = false, userPrompt?: string) => {
    setClaudeTraining(nextValue);
    const nextOptions: WeaveOptions = {
      ...weaveOptions,
      claudeTraining: nextValue,
      wovenRows: Math.max(wovenRows, TOTAL_ROWS),
    };
    if (wovenRows === 0) setWovenRows(TOTAL_ROWS);
    if (notifyReader) {
      void callReader({
        mode: 'toggle_claude',
        userPrompt:
          userPrompt ??
          `Toggle Claude training ${nextValue ? 'on (5 years)' : 'off (30 days)'} and reweave.`,
        nextOptions,
        appendUserBubble: true,
      });
    }
  };

  const handleSubmitPrompt = (rawText: string) => {
    if (!baseline) return;
    setActiveTab('loom');
    const cmd = parseUserCommand(rawText, baseline, activeAppIds, wovenRows);

    if (cmd.kind === 'weave') {
      setIsPlaying(false);
      setPendingCut(null);
      setSelectedThread(null);
      setActiveAppIds(cmd.activeAppIds);
      setWovenRows(cmd.wovenRows);
      const nextOptions: WeaveOptions = {
        ...weaveOptions,
        activeAppIds: cmd.activeAppIds,
        wovenRows: cmd.wovenRows,
      };
      void callReader({
        mode: 'cloth',
        userPrompt: rawText,
        nextOptions,
        nextSelected: null,
        nextPendingCut: null,
        appendUserBubble: true,
      });
      return;
    }

    if (cmd.kind === 'inspect') {
      setIsPlaying(false);
      const nextApps = activeAppIds.includes(cmd.appId)
        ? activeAppIds
        : [...activeAppIds, cmd.appId];
      const nextRows = Math.max(wovenRows, cmd.ensureWovenToRow);
      const ref: SelectedThreadRef = {
        row: cmd.row,
        appId: cmd.appId,
        category: cmd.category,
      };
      setActiveAppIds(nextApps);
      setWovenRows(nextRows);
      setSelectedThread(ref);
      const nextOptions: WeaveOptions = {
        ...weaveOptions,
        activeAppIds: nextApps,
        wovenRows: nextRows,
      };
      void callReader({
        mode: 'thread',
        userPrompt: rawText,
        nextOptions,
        nextSelected: ref,
        appendUserBubble: true,
      });
      return;
    }

    if (cmd.kind === 'stage_cut') {
      handleStageCut(cmd.appId, cmd.category, cmd.fromRow, rawText);
      return;
    }

    if (cmd.kind === 'toggle_claude_training') {
      const nextVal = cmd.targetValue !== undefined ? cmd.targetValue : !claudeTraining;
      handleToggleClaudeTraining(nextVal, true, rawText);
      return;
    }

    if (cmd.kind === 'toggle_bridge') {
      const nextOptions: WeaveOptions = { ...weaveOptions };
      if (cmd.bridge === 'health_claude') {
        const nextMode: HealthBridgeMode = cmd.open ? 'open' : 'closed';
        setHealthBridgeMode(nextMode);
        nextOptions.healthClaudeBridgeMode = nextMode;
      } else {
        setMetaAccountsBridge(cmd.open);
        nextOptions.metaAccountsBridge = cmd.open;
      }
      void callReader({
        mode: 'ask',
        userPrompt: rawText,
        nextOptions,
        appendUserBubble: true,
      });
      return;
    }

    // Pure question (E5, E6, E8, or any freeform question)
    void callReader({
      mode: 'ask',
      userPrompt: rawText,
      appendUserBubble: true,
    });
  };

  const handleReadCurrentCloth = () => {
    setActiveTab('loom');
    if (wovenRows === 0) {
      handleWeaveFullWeek();
      return;
    }
    void callReader({
      mode: 'cloth',
      userPrompt: `Read the cloth woven so far (${wovenRows} of ${TOTAL_ROWS} rows).`,
      appendUserBubble: true,
    });
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-[#F7F6F2] text-[#1A1917]">
        <div className="max-w-md border border-[#DCD8CE] bg-white p-6 space-y-2">
          <h1 className="font-serif text-2xl font-semibold">Unable to load baseline data</h1>
          <p className="text-sm text-[#64615B]">{loadError}</p>
        </div>
      </div>
    );
  }

  if (!baseline || !cloth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F6F2] text-sm text-[#64615B]">
        Tensioning ninety-eight warp threads…
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] text-[#1A1917]">
      {/* Top Bar Contract: strict 1-row, 3-zone header on desktop; clean zero-overflow bar on mobile */}
      <header className="sticky top-0 z-20 border-b border-[#DCD8CE] bg-[#F7F6F2]/95 backdrop-blur-xs">
        <div className="flex items-center justify-between gap-3 md:gap-8 px-4 md:px-6 py-3">
          <a
            href="#loom"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('loom');
              setMobileNavOpen(false);
            }}
            className="font-serif text-lg md:text-xl font-semibold tracking-tight text-[#1A1917] whitespace-nowrap shrink-0"
          >
            The Loom of Impressions
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm">
            {(
              [
                { id: 'loom', label: 'Loom' },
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
                  className={`py-0.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'font-medium text-[#1A1917] underline decoration-[#1E3A5F] decoration-2 underline-offset-6'
                      : 'text-[#64615B] hover:text-[#1A1917]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReadCurrentCloth}
              disabled={isReaderLoading}
              className="bg-[#1A1917] px-3.5 md:px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E3A5F] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Read cloth
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              className="md:hidden inline-flex h-9 w-9 items-center justify-center border border-[#DCD8CE] bg-white text-[#1A1917]"
            >
              {mobileNavOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#ECEAE4] bg-[#FBFBF8] px-4 py-2.5 text-sm"
          >
            {(
              [
                { id: 'loom', label: 'Loom' },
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
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1 whitespace-nowrap ${
                    active ? 'font-medium text-[#1A1917] underline decoration-[#1E3A5F] underline-offset-4' : 'text-[#64615B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 md:px-6 py-5">
        {activeTab === 'loom' && (
          <div className="space-y-4">
            {/* Compact curatorial orientation line */}
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#1A1917]">
                  Weekly Data Cloth
                </h1>
                <span className="text-xs text-[#64615B]">
                  {(customWeft ?? baseline.weft).persona}
                </span>
              </div>
              <div className="text-xs text-[#64615B]">
                Deterministic weave from App Store privacy labels · Self-reported by developers, not verified by Apple
              </div>
            </div>

            {/* Two-Zone Sandbox Split: 65% Loom Stage / 35% Reader Folio */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <div className="lg:col-span-8 space-y-4 min-w-0">
                <LoomToolbar
                  baseline={baseline}
                  wovenRows={wovenRows}
                  isPlaying={isPlaying}
                  activeAppIds={activeAppIds}
                  cuts={cuts}
                  claudeTraining={claudeTraining}
                  improveHealthAndActivity={improveHealthAndActivity}
                  metaAccountsBridge={metaAccountsBridge}
                  healthBridgeMode={healthBridgeMode}
                  zoomMode={zoomMode}
                  onTogglePlay={handleTogglePlay}
                  onStepHour={handleStepHour}
                  onWeaveFullWeek={handleWeaveFullWeek}
                  onResetLoom={handleResetLoom}
                  onScrubRows={(r) => {
                    setIsPlaying(false);
                    setWovenRows(r);
                  }}
                  onToggleApp={handleToggleApp}
                  onSelectAllApps={handleSelectAllApps}
                  onToggleClaudeTraining={(next) => handleToggleClaudeTraining(next, false)}
                  onChangeHealthBridgeMode={setHealthBridgeMode}
                  onToggleMetaBridge={() => setMetaAccountsBridge((v) => !v)}
                  onToggleImproveHealth={() => setImproveHealthAndActivity((v) => !v)}
                  onRemoveCut={handleRemoveCut}
                  onToggleZoom={() => setZoomMode((z) => (z === 'week' ? 'close' : 'week'))}
                  onOpenCutPicker={() => setShowCutPicker((v) => !v)}
                />

                <LoomCanvas
                  baseline={baseline}
                  cloth={cloth}
                  activeAppIds={activeAppIds}
                  claudeTraining={claudeTraining}
                  selectedThread={selectedThread}
                  pendingCut={pendingCut}
                  zoomMode={zoomMode}
                  onSelectThread={handleSelectThread}
                  onToggleApp={handleToggleApp}
                />
              </div>

              <div className="lg:col-span-4 lg:sticky lg:top-20">
                <ReaderFolio
                  baseline={baseline}
                  cloth={cloth}
                  messages={messages}
                  isLoading={isReaderLoading}
                  selectedThread={selectedThread}
                  pendingCut={pendingCut}
                  showCutPicker={showCutPicker}
                  onCloseCutPicker={() => setShowCutPicker(false)}
                  onStageCut={(appId, category, fromRow) =>
                    handleStageCut(appId, category, fromRow)
                  }
                  onConfirmCut={handleConfirmCut}
                  onCancelCut={handleCancelCut}
                  onSubmitPrompt={handleSubmitPrompt}
                  onClearSelectedThread={() => setSelectedThread(null)}
                  onQuickWeaveFullWeek={handleWeaveFullWeek}
                  onQuickWeaveInstagramMon={handleQuickWeaveInstagramMon}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'labels' && (
          <WarpLabelsView
            baseline={baseline}
            cloth={cloth}
            currentRow={wovenRows}
            onStageCutFromCatalog={(appId, category) =>
              handleStageCut(appId, category, wovenRows >= TOTAL_ROWS ? 48 : wovenRows)
            }
          />
        )}

        {activeTab === 'schedule' && customWeft && (
          <ScheduleView
            baseline={baseline}
            weft={customWeft}
            onUpdateWeft={setCustomWeft}
            onResetWeft={() => setCustomWeft(baseline.weft)}
            onApplyAndReturn={() => {
              setActiveTab('loom');
              setWovenRows(TOTAL_ROWS);
            }}
          />
        )}

        {activeTab === 'prompts' && (
          <PromptsView
            baseline={baseline}
            onRunPrompt={(promptText) => handleSubmitPrompt(promptText)}
          />
        )}
      </main>
    </div>
  );
}

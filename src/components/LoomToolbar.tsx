import React from 'react';
import { Play, Pause, SkipForward, RotateCcw, Scissors, ZoomIn, ZoomOut } from 'lucide-react';
import type { CutRule, HealthBridgeMode, LoomBaseline } from '../loom/types';
import { formatRowTime, TOTAL_ROWS } from '../loom/engine';

interface LoomToolbarProps {
  baseline: LoomBaseline;
  wovenRows: number;
  isPlaying: boolean;
  activeAppIds: string[];
  cuts: CutRule[];
  claudeTraining: boolean;
  improveHealthAndActivity: boolean;
  metaAccountsBridge: boolean;
  healthBridgeMode: HealthBridgeMode;
  zoomMode: 'week' | 'close';
  onTogglePlay: () => void;
  onStepHour: () => void;
  onWeaveFullWeek: () => void;
  onResetLoom: () => void;
  onScrubRows: (rows: number) => void;
  onToggleApp: (appId: string) => void;
  onSelectAllApps: () => void;
  onToggleClaudeTraining: (next: boolean) => void;
  onChangeHealthBridgeMode: (mode: HealthBridgeMode) => void;
  onToggleMetaBridge: () => void;
  onToggleImproveHealth: () => void;
  onRemoveCut: (cutId: string) => void;
  onToggleZoom: () => void;
  onOpenCutPicker: () => void;
}

export const LoomToolbar: React.FC<LoomToolbarProps> = ({
  baseline,
  wovenRows,
  isPlaying,
  activeAppIds,
  cuts,
  claudeTraining,
  improveHealthAndActivity,
  metaAccountsBridge,
  healthBridgeMode,
  zoomMode,
  onTogglePlay,
  onStepHour,
  onWeaveFullWeek,
  onResetLoom,
  onScrubRows,
  onToggleApp,
  onSelectAllApps,
  onToggleClaudeTraining,
  onChangeHealthBridgeMode,
  onToggleMetaBridge,
  onToggleImproveHealth,
  onRemoveCut,
  onToggleZoom,
  onOpenCutPicker,
}) => {
  const currentTime =
    wovenRows === 0
      ? 'Ready at Mon 00:00'
      : formatRowTime(Math.max(0, wovenRows - 1), baseline.weft.days).timeLabel;

  const allSelected = activeAppIds.length === baseline.warp.length;

  return (
    <div className="space-y-3 border border-[#DCD8CE] bg-[#FFFFFF] p-4">
      {/* Row 1: Shuttle playback + Row scrubber */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-2 bg-[#1E3A5F] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#162C49] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A5F] whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
            {isPlaying ? 'Pause shuttle' : wovenRows >= TOTAL_ROWS ? 'Replay week' : 'Weave'}
          </button>

          <button
            type="button"
            onClick={onStepHour}
            disabled={wovenRows >= TOTAL_ROWS}
            className="inline-flex items-center gap-1.5 border border-[#DCD8CE] bg-[#FBFBF8] px-3 py-2 text-xs font-medium text-[#1A1917] transition-colors hover:bg-[#EFECE4] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            Step 1h
          </button>

          <button
            type="button"
            onClick={onWeaveFullWeek}
            className="border border-[#DCD8CE] bg-[#FBFBF8] px-3 py-2 text-xs font-medium text-[#1A1917] transition-colors hover:bg-[#EFECE4] whitespace-nowrap shrink-0"
          >
            Full week
          </button>

          <button
            type="button"
            onClick={onResetLoom}
            className="inline-flex items-center gap-1.5 border border-[#DCD8CE] bg-white px-3 py-2 text-xs font-medium text-[#64615B] transition-colors hover:text-[#1A1917] hover:bg-[#F7F6F2] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCutPicker}
            className="inline-flex items-center gap-1.5 border border-[#DCD8CE] bg-[#FBFBF8] px-3 py-2 text-xs font-medium text-[#1A1917] transition-colors hover:border-[#9E2A2B] hover:text-[#9E2A2B] whitespace-nowrap shrink-0"
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            Cut thread
          </button>

          <button
            type="button"
            onClick={onToggleZoom}
            aria-label={zoomMode === 'week' ? 'Switch to close weave view' : 'Switch to full week view'}
            className="inline-flex items-center gap-1.5 border border-[#DCD8CE] bg-white px-3 py-2 text-xs font-medium text-[#64615B] transition-colors hover:text-[#1A1917] whitespace-nowrap shrink-0"
          >
            {zoomMode === 'week' ? (
              <>
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                Close weave
              </>
            ) : (
              <>
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                Full week view
              </>
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Labeled weft scrubber */}
      <div className="flex flex-wrap items-center gap-3 border-t border-[#ECEAE4] pt-3">
        <label htmlFor="weft-row-slider" className="text-xs font-medium text-[#64615B] whitespace-nowrap">
          Weft position
        </label>
        <input
          id="weft-row-slider"
          type="range"
          min={0}
          max={TOTAL_ROWS}
          value={wovenRows}
          onChange={(e) => onScrubRows(Number(e.target.value))}
          className="h-1.5 flex-1 min-w-[160px] cursor-pointer accent-[#1E3A5F]"
        />
        <span className="font-mono text-xs tabular-nums text-[#1A1917] whitespace-nowrap">
          {currentTime} ({wovenRows} / {TOTAL_ROWS} rows)
        </span>
      </div>

      {/* Row 3: Warp app filter controls */}
      <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEAE4] pt-3">
        <span className="text-xs font-medium text-[#64615B] mr-1 whitespace-nowrap">Warp apps</span>
        <button
          type="button"
          onClick={onSelectAllApps}
          className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            allSelected
              ? 'bg-[#1A1917] text-white'
              : 'bg-[#F4F2EC] text-[#64615B] hover:text-[#1A1917]'
          }`}
        >
          All 7
        </button>
        {baseline.warp.map((app) => {
          const isActive = activeAppIds.includes(app.id);
          return (
            <button
              key={app.id}
              type="button"
              onClick={() => onToggleApp(app.id)}
              aria-pressed={isActive}
              className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#ECEAE4] text-[#1A1917] border border-[#C7C1B5]'
                  : 'bg-white text-[#9E9A92] border border-[#ECEAE4] hover:text-[#1A1917]'
              }`}
            >
              {app.app}
            </button>
          );
        })}
      </div>

      {/* Row 4: Material retention & bridges */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#ECEAE4] pt-3 text-xs">
        {/* Claude retention toggle */}
        <div className="flex items-center gap-2">
          <span className="text-[#64615B] whitespace-nowrap">Claude training:</span>
          <div className="inline-flex border border-[#DCD8CE] bg-[#F7F6F2] p-0.5" role="group" aria-label="Claude training retention">
            <button
              type="button"
              onClick={() => onToggleClaudeTraining(false)}
              aria-pressed={!claudeTraining}
              className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                !claudeTraining ? 'bg-white text-[#1A1917] shadow-2xs' : 'text-[#64615B] hover:text-[#1A1917]'
              }`}
            >
              Off · 30 days
            </button>
            <button
              type="button"
              onClick={() => onToggleClaudeTraining(true)}
              aria-pressed={claudeTraining}
              className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                claudeTraining ? 'bg-[#1E3A5F] text-white' : 'text-[#64615B] hover:text-[#1A1917]'
              }`}
            >
              On · 5 years
            </button>
          </div>
        </div>

        {/* Bridges & Apple Health optional telemetry */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-1.5">
            <label htmlFor="health-bridge-select" className="text-[#64615B] whitespace-nowrap">
              Health → Claude bridge:
            </label>
            <select
              id="health-bridge-select"
              value={healthBridgeMode}
              onChange={(e) => onChangeHealthBridgeMode(e.target.value as HealthBridgeMode)}
              className="border border-[#DCD8CE] bg-[#FBFBF8] px-2 py-1 text-xs text-[#1A1917] focus:border-[#1E3A5F] focus:outline-none"
            >
              <option value="auto">Auto (Sun 21:00)</option>
              <option value="open">Open all week</option>
              <option value="closed">Closed</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleMetaBridge}
            aria-pressed={metaAccountsBridge}
            className={`border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              metaAccountsBridge
                ? 'border-[#8C5A2B] bg-[#8C5A2B]/10 text-[#6B421D]'
                : 'border-[#DCD8CE] bg-white text-[#64615B] hover:text-[#1A1917]'
            }`}
          >
            Meta bridge: {metaAccountsBridge ? 'Linked' : 'Off'}
          </button>

          <button
            type="button"
            onClick={onToggleImproveHealth}
            aria-pressed={improveHealthAndActivity}
            className={`border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              improveHealthAndActivity
                ? 'border-[#64748B] bg-[#64748B]/10 text-[#1A1917]'
                : 'border-[#DCD8CE] bg-white text-[#64615B] hover:text-[#1A1917]'
            }`}
          >
            Improve Health: {improveHealthAndActivity ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Active Cuts strip (only rendered when user has confirmed at least one cut) */}
      {cuts.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#ECEAE4] pt-2.5 text-xs">
          <span className="font-medium text-[#9E2A2B] whitespace-nowrap">Active cuts:</span>
          {cuts.map((cut) => {
            const appName = baseline.warp.find((w) => w.id === cut.appId)?.app ?? cut.appId;
            const timeLabel = formatRowTime(cut.fromRow, baseline.weft.days).timeLabel;
            return (
              <span key={cut.id} className="inline-flex items-center gap-2 text-[#1A1917]">
                <span>
                  {appName} / {cut.category} from <span className="font-mono tabular-nums">{timeLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveCut(cut.id)}
                  className="text-[#64615B] underline decoration-[#C7C1B5] underline-offset-2 hover:text-[#9E2A2B]"
                >
                  Restore
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};

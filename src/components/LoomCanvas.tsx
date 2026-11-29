import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ClothState,
  LoomBaseline,
  PendingCutProposal,
  SelectedThreadRef,
  ThreadState,
} from '../loom/types';
import { HOURS_PER_DAY, TOTAL_ROWS } from '../loom/engine';

interface LoomCanvasProps {
  baseline: LoomBaseline;
  cloth: ClothState;
  activeAppIds: string[];
  claudeTraining: boolean;
  selectedThread: SelectedThreadRef | null;
  pendingCut: PendingCutProposal | null;
  zoomMode: 'week' | 'close';
  onSelectThread: (ref: SelectedThreadRef) => void;
  onToggleApp: (appId: string) => void;
}

const COLORS = {
  paper: '#FBFBF8',
  marginBg: '#F4F2EC',
  dayBandAlt: '#F6F5F0',
  hairline: '#E2DFD7',
  dayRule: '#CBC6BA',
  warpDormant: '#E7E4DC',
  warpActive: '#CFCAC0',
  tracked: '#9E2A2B',
  trackedEdge: '#6E1819',
  linked: '#1E3A5F',
  linkedEdge: '#132640',
  notLinked: '#64748B',
  onDeviceStroke: '#2D6A4F',
  bridge: '#8C5A2B',
  cutMark: '#9E2A2B',
  shuttleWood: '#3A352F',
  shuttleBrass: '#B08952',
  ink: '#1A1917',
  muted: '#64615B',
  selectionHighlight: 'rgba(176, 137, 82, 0.22)',
  selectionStroke: '#8C5A2B',
};

const STATE_LABELS: Record<ThreadState, string> = {
  tracked: 'Used to track you',
  linked: 'Linked to you',
  not_linked: 'Not linked to you',
  on_device: 'On device / encrypted (hollow)',
  none: 'Not declared',
};

const MARGIN_LEFT = 76;
const MARGIN_RIGHT = 24;
const HEADER_TOP = 64;
const APP_GROUP_GAP = 10;

export const LoomCanvas: React.FC<LoomCanvasProps> = ({
  baseline,
  cloth,
  activeAppIds,
  claudeTraining,
  selectedThread,
  pendingCut,
  zoomMode,
  onSelectThread,
  onToggleApp,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(820);
  const [hoveredCell, setHoveredCell] = useState<{
    row: number;
    threadIndex: number;
  } | null>(null);

  const activeAppSet = useMemo(() => new Set(activeAppIds), [activeAppIds]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 100) {
          setContainerWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    observer.observe(el);
    setContainerWidth(Math.max(540, Math.floor(el.clientWidth)));
    return () => observer.disconnect();
  }, []);

  const rowHeight = zoomMode === 'week' ? 3.15 : 11;
  const fringeHeight = claudeTraining ? 66 : 34;
  const clothHeight = Math.ceil(TOTAL_ROWS * rowHeight);
  const canvasWidth = Math.max(620, containerWidth);
  const canvasHeight = HEADER_TOP + clothHeight + fringeHeight + 20;

  // Compute exact x coordinates for all 98 warp threads grouped into 7 apps
  const layout = useMemo(() => {
    const numApps = baseline.warp.length; // 7
    const catsPerApp = baseline.meta.categories.length; // 14
    const usableWidth = canvasWidth - MARGIN_LEFT - MARGIN_RIGHT - APP_GROUP_GAP * (numApps - 1);
    const colWidth = usableWidth / (numApps * catsPerApp);

    const threadX: number[] = [];
    const appBounds: Array<{ appId: string; appName: string; x0: number; x1: number; center: number }> = [];

    for (let a = 0; a < numApps; a++) {
      const appSpec = baseline.warp[a];
      const groupStart = MARGIN_LEFT + a * (catsPerApp * colWidth + APP_GROUP_GAP);
      for (let c = 0; c < catsPerApp; c++) {
        threadX.push(groupStart + c * colWidth + colWidth / 2);
      }
      const groupEnd = groupStart + catsPerApp * colWidth;
      appBounds.push({
        appId: appSpec.id,
        appName: appSpec.app,
        x0: groupStart,
        x1: groupEnd,
        center: (groupStart + groupEnd) / 2,
      });
    }

    return { colWidth, threadX, appBounds };
  }, [baseline, canvasWidth]);

  // Render tactile woven cloth on high-DPI canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvasWidth * dpr);
    canvas.height = Math.floor(canvasHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Archival linen paper backdrop
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // Subtle alternating day bands
    for (let d = 0; d < 7; d++) {
      const y0 = HEADER_TOP + d * HOURS_PER_DAY * rowHeight;
      const h = HOURS_PER_DAY * rowHeight;
      if (d % 2 === 1) {
        ctx.fillStyle = COLORS.dayBandAlt;
        ctx.fillRect(0, y0, canvasWidth, h);
      }
      // Day horizontal boundary
      ctx.strokeStyle = COLORS.dayRule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y0 + 0.5);
      ctx.lineTo(canvasWidth - MARGIN_RIGHT + 8, y0 + 0.5);
      ctx.stroke();

      // Day label in left margin
      ctx.fillStyle = COLORS.ink;
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(baseline.weft.days[d] ?? '', 12, y0 + 5);

      if (zoomMode === 'close') {
        ctx.fillStyle = COLORS.muted;
        ctx.font = '400 9px "IBM Plex Mono", monospace';
        for (let hr = 0; hr < 24; hr += 3) {
          const hy = y0 + hr * rowHeight;
          ctx.fillText(`${String(hr).padStart(2, '0')}:00`, 38, hy + 1);
        }
      } else {
        ctx.fillStyle = COLORS.muted;
        ctx.font = '400 9px "IBM Plex Mono", monospace';
        ctx.fillText('00', 46, y0 + 6);
        ctx.fillText('12', 46, y0 + 12 * rowHeight + 1);
      }
    }

    // Bottom edge of woven cloth area
    const clothBottomY = HEADER_TOP + clothHeight;
    ctx.strokeStyle = COLORS.dayRule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, clothBottomY + 0.5);
    ctx.lineTo(canvasWidth - MARGIN_RIGHT + 8, clothBottomY + 0.5);
    ctx.stroke();

    // 2. Top Warp Beam Headers (7 apps)
    ctx.fillStyle = COLORS.marginBg;
    ctx.fillRect(0, 0, canvasWidth, HEADER_TOP);
    ctx.strokeStyle = COLORS.dayRule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, HEADER_TOP - 0.5);
    ctx.lineTo(canvasWidth, HEADER_TOP - 0.5);
    ctx.stroke();

    // Left corner caption
    ctx.fillStyle = COLORS.muted;
    ctx.font = '500 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('WEFT', 12, 24);
    ctx.fillText('168h', 12, 40);

    for (const bound of layout.appBounds) {
      const isAppActive = activeAppSet.has(bound.appId);
      const summary = cloth.summaries.find((s) => s.appId === bound.appId);

      // Subtle warp beam bar
      ctx.fillStyle = isAppActive ? '#E9E5DC' : '#F3F1EB';
      ctx.fillRect(bound.x0 - 2, 10, bound.x1 - bound.x0 + 4, HEADER_TOP - 18);
      ctx.strokeStyle = isAppActive ? '#C7C1B5' : '#E2DFD7';
      ctx.lineWidth = 1;
      ctx.strokeRect(bound.x0 - 1.5, 10.5, bound.x1 - bound.x0 + 3, HEADER_TOP - 19);

      // App title
      ctx.fillStyle = isAppActive ? COLORS.ink : '#9E9A92';
      ctx.font = '600 11px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bound.appName, bound.center, 25);

      // Compact count subtitle (no pills, quiet mono)
      const countText = summary
        ? `${summary.trackedCategories.length}T · ${summary.linkedCategories.length}L`
        : '';
      ctx.fillStyle = isAppActive ? COLORS.muted : '#B4B0A8';
      ctx.font = '400 9.5px "IBM Plex Mono", monospace';
      ctx.fillText(countText, bound.center, 42);
    }

    // 3. Draw vertical warp strands (98 threads) tensioned through the cloth + bottom fringe
    for (const thread of cloth.warpThreads) {
      const x = layout.threadX[thread.index];
      const isAppActive = activeAppSet.has(thread.appId);

      // Base warp wire through woven region
      ctx.strokeStyle =
        !isAppActive || thread.state === 'none'
          ? COLORS.warpDormant
          : thread.state === 'tracked'
            ? 'rgba(158, 42, 43, 0.28)'
            : thread.state === 'linked'
              ? 'rgba(30, 58, 95, 0.24)'
              : thread.state === 'on_device'
                ? 'rgba(45, 106, 79, 0.30)'
                : 'rgba(100, 116, 139, 0.24)';
      ctx.lineWidth = thread.state === 'tracked' ? 1.2 : 0.85;
      ctx.beginPath();
      ctx.moveTo(x, HEADER_TOP);
      ctx.lineTo(x, clothBottomY);
      ctx.stroke();

      // Fringe below the cloth (Claude's fringe embodies retention time: 30d vs 5yr)
      if (isAppActive && thread.state !== 'none') {
        const isClaude = thread.appId === 'claude';
        const tailLen = isClaude
          ? claudeTraining
            ? fringeHeight - 18
            : 18
          : 14;
        ctx.strokeStyle =
          thread.state === 'tracked'
            ? 'rgba(158, 42, 43, 0.55)'
            : thread.state === 'linked'
              ? isClaude
                ? 'rgba(30, 58, 95, 0.72)'
                : 'rgba(30, 58, 95, 0.42)'
              : thread.state === 'on_device'
                ? 'rgba(45, 106, 79, 0.55)'
                : 'rgba(100, 116, 139, 0.40)';
        ctx.lineWidth = isClaude ? 1.35 : 0.9;
        ctx.setLineDash(thread.state === 'on_device' ? [2, 2] : []);
        ctx.beginPath();
        ctx.moveTo(x, clothBottomY);
        ctx.lineTo(x, clothBottomY + tailLen);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Claude fringe measurement annotation
    const claudeBound = layout.appBounds.find((b) => b.appId === 'claude');
    if (claudeBound && activeAppSet.has('claude')) {
      const labelY = clothBottomY + (claudeTraining ? fringeHeight - 8 : 30);
      ctx.fillStyle = COLORS.linked;
      ctx.font = '500 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        claudeTraining ? '5 yrs (1,825d)' : '30 days',
        claudeBound.center,
        labelY,
      );
    }

    // 4. Draw woven rows (0 .. wovenRows - 1) and cut/event markers
    const floatHalfW = Math.max(1.5, Math.min(layout.colWidth * 0.44, 5));
    const floatH = Math.max(2.2, rowHeight * 0.74);

    for (let r = 0; r < TOTAL_ROWS; r++) {
      const rowData = cloth.rows[r];
      const yCenter = HEADER_TOP + r * rowHeight + rowHeight / 2;
      const isWoven = r < cloth.wovenRows;

      // Special event diamond marker in left margin
      if (rowData.isSpecialEvent) {
        ctx.fillStyle = COLORS.bridge;
        ctx.beginPath();
        ctx.moveTo(64, yCenter - 3.2);
        ctx.lineTo(67.2, yCenter);
        ctx.lineTo(64, yCenter + 3.2);
        ctx.lineTo(60.8, yCenter);
        ctx.closePath();
        ctx.fill();
      }

      // Subtle weft pass thread across the whole row once woven
      if (isWoven) {
        ctx.strokeStyle =
          rowData.liftedCount > 0 ? 'rgba(26, 25, 23, 0.09)' : 'rgba(26, 25, 23, 0.035)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(MARGIN_LEFT - 4, yCenter);
        ctx.lineTo(canvasWidth - MARGIN_RIGHT + 4, yCenter);
        ctx.stroke();
      }

      // Draw active bridge arcs BEFORE cell floats so floats sit cleanly on top
      if (isWoven && rowData.activeBridges.length > 0) {
        for (const bridge of rowData.activeBridges) {
          const fromThread = cloth.warpThreads.find(
            (t) => t.appId === bridge.from && t.category === bridge.category,
          );
          const toThread = cloth.warpThreads.find(
            (t) => t.appId === bridge.to && t.category === bridge.category,
          );
          if (fromThread && toThread) {
            const x1 = layout.threadX[fromThread.index];
            const x2 = layout.threadX[toThread.index];
            ctx.strokeStyle = COLORS.bridge;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x1, yCenter);
            ctx.lineTo(x2, yCenter);
            ctx.stroke();

            // Tiny bridge anchor nodes
            ctx.fillStyle = COLORS.bridge;
            ctx.beginPath();
            ctx.arc(x1, yCenter, 2.2, 0, Math.PI * 2);
            ctx.arc(x2, yCenter, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Draw each warp cell in this row
      for (const cell of rowData.cells) {
        const x = layout.threadX[cell.threadIndex];

        if (cell.isCutOrigin) {
          // Scissor snip horizontal bar + knot on the warp thread at cut origin row
          ctx.strokeStyle = COLORS.cutMark;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x - floatHalfW - 1.5, yCenter);
          ctx.lineTo(x + floatHalfW + 1.5, yCenter);
          ctx.stroke();
        } else if (cell.wasCut && isWoven && cell.state !== 'none') {
          // Subtle ghost dash showing severed warp stays down
          ctx.fillStyle = 'rgba(158, 42, 43, 0.22)';
          ctx.fillRect(x - 0.6, yCenter - 0.6, 1.2, 1.2);
        }

        if (!cell.lifted) continue;

        const rectX = x - floatHalfW;
        const rectY = yCenter - floatH / 2;
        const rectW = floatHalfW * 2;

        if (cell.hollow || cell.state === 'on_device') {
          // Hollow / outlined yarn — present on device, unreadable to company
          ctx.fillStyle = COLORS.paper;
          ctx.fillRect(rectX, rectY, rectW, floatH);
          ctx.strokeStyle = COLORS.onDeviceStroke;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(rectX + 0.4, rectY + 0.4, Math.max(1, rectW - 0.8), Math.max(1, floatH - 0.8));
        } else if (cell.state === 'tracked') {
          // Heavy raised madder crimson float
          ctx.fillStyle = COLORS.tracked;
          ctx.fillRect(rectX - 0.4, rectY - 0.2, rectW + 0.8, floatH + 0.4);
          // Subtle top yarn highlight for woven tactile sheen
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.fillRect(rectX, rectY, rectW, Math.max(0.8, floatH * 0.28));
        } else if (cell.state === 'linked') {
          // Solid indigo yarn float (with ochre bridge highlight if bridged)
          ctx.fillStyle = cell.bridgedFrom ? COLORS.bridge : COLORS.linked;
          ctx.fillRect(rectX, rectY, rectW, floatH);
          // WhatsApp User Content contrast case: linked outer edge with hollow green encrypted center core
          if (cell.appId === 'whatsapp' && cell.category === 'User Content' && floatH >= 2.8) {
            ctx.fillStyle = COLORS.paper;
            ctx.fillRect(rectX + 1.1, rectY + 0.8, Math.max(1, rectW - 2.2), Math.max(1, floatH - 1.6));
          }
        } else if (cell.state === 'not_linked') {
          // Fine slate broken/stippled crossing
          ctx.fillStyle = COLORS.notLinked;
          ctx.fillRect(rectX + 0.5, rectY + 0.4, Math.max(1, rectW - 1), Math.max(1.2, floatH - 0.8));
        }
      }
    }

    // 5. Pending cut preview highlight (before user confirms)
    if (pendingCut) {
      const targetThread = cloth.warpThreads.find(
        (t) => t.appId === pendingCut.appId && t.category === pendingCut.category,
      );
      if (targetThread) {
        const x = layout.threadX[targetThread.index];
        const yFrom = HEADER_TOP + pendingCut.fromRow * rowHeight;
        ctx.fillStyle = 'rgba(158, 42, 43, 0.14)';
        ctx.fillRect(x - layout.colWidth / 2 - 1, yFrom, layout.colWidth + 2, clothBottomY - yFrom);

        ctx.strokeStyle = COLORS.cutMark;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(MARGIN_LEFT - 6, yFrom);
        ctx.lineTo(canvasWidth - MARGIN_RIGHT + 4, yFrom);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 6. Shuttle bar at current woven edge
    if (cloth.wovenRows > 0 && cloth.wovenRows < TOTAL_ROWS) {
      const shuttleY = HEADER_TOP + cloth.wovenRows * rowHeight;
      ctx.strokeStyle = COLORS.shuttleBrass;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(MARGIN_LEFT - 10, shuttleY);
      ctx.lineTo(canvasWidth - MARGIN_RIGHT + 10, shuttleY);
      ctx.stroke();

      // Tapered wooden shuttle tip on the right selvedge
      ctx.fillStyle = COLORS.shuttleWood;
      ctx.beginPath();
      ctx.moveTo(canvasWidth - MARGIN_RIGHT + 4, shuttleY - 4);
      ctx.lineTo(canvasWidth - MARGIN_RIGHT + 18, shuttleY);
      ctx.lineTo(canvasWidth - MARGIN_RIGHT + 4, shuttleY + 4);
      ctx.closePath();
      ctx.fill();
    }

    // 7. Selection & Hover Crosshairs
    const drawCrosshair = (row: number, threadIndex: number, isSelection: boolean) => {
      const x = layout.threadX[threadIndex];
      const y = HEADER_TOP + row * rowHeight;

      ctx.fillStyle = isSelection ? COLORS.selectionHighlight : 'rgba(26, 25, 23, 0.06)';
      ctx.fillRect(MARGIN_LEFT - 4, y, canvasWidth - MARGIN_LEFT - MARGIN_RIGHT + 8, Math.max(rowHeight, 4));
      ctx.fillRect(x - layout.colWidth / 2, HEADER_TOP, layout.colWidth, clothHeight);

      if (isSelection) {
        ctx.strokeStyle = COLORS.selectionStroke;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          x - Math.max(floatHalfW + 2, 4),
          y + rowHeight / 2 - Math.max(floatH / 2 + 2, 4),
          Math.max((floatHalfW + 2) * 2, 8),
          Math.max(floatH + 4, 8),
        );
      }
    };

    if (hoveredCell) {
      drawCrosshair(hoveredCell.row, hoveredCell.threadIndex, false);
    }
    if (selectedThread) {
      const selThread = cloth.warpThreads.find(
        (t) => t.appId === selectedThread.appId && t.category === selectedThread.category,
      );
      if (selThread) {
        drawCrosshair(selectedThread.row, selThread.index, true);
      }
    }
  }, [
    baseline,
    cloth,
    activeAppSet,
    claudeTraining,
    selectedThread,
    pendingCut,
    hoveredCell,
    zoomMode,
    canvasWidth,
    canvasHeight,
    clothHeight,
    fringeHeight,
    rowHeight,
    layout,
  ]);

  const hitTest = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    // Click inside top app header toggles that app's warp
    if (y >= 8 && y <= HEADER_TOP) {
      const hitApp = layout.appBounds.find((b) => x >= b.x0 - 3 && x <= b.x1 + 3);
      if (hitApp) {
        return { kind: 'header' as const, appId: hitApp.appId };
      }
      return null;
    }

    if (y < HEADER_TOP || y > HEADER_TOP + clothHeight) return null;

    const row = Math.max(0, Math.min(TOTAL_ROWS - 1, Math.floor((y - HEADER_TOP) / rowHeight)));

    // Find closest warp thread within half column + small margin
    let closestIndex = -1;
    let minDist = Infinity;
    for (let i = 0; i < layout.threadX.length; i++) {
      const d = Math.abs(x - layout.threadX[i]);
      if (d < minDist) {
        minDist = d;
        closestIndex = i;
      }
    }
    if (closestIndex < 0 || minDist > layout.colWidth * 1.4) return null;

    return { kind: 'cell' as const, row, threadIndex: closestIndex };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (hit && hit.kind === 'cell') {
      setHoveredCell({ row: hit.row, threadIndex: hit.threadIndex });
    } else {
      setHoveredCell(null);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'header') {
      onToggleApp(hit.appId);
      return;
    }
    const thread = cloth.warpThreads[hit.threadIndex];
    if (!thread) return;
    onSelectThread({
      row: hit.row,
      appId: thread.appId,
      category: thread.category,
    });
  };

  const inspectedSummary = useMemo(() => {
    const target = hoveredCell
      ? {
          row: hoveredCell.row,
          thread: cloth.warpThreads[hoveredCell.threadIndex],
        }
      : selectedThread
        ? {
            row: selectedThread.row,
            thread: cloth.warpThreads.find(
              (t) => t.appId === selectedThread.appId && t.category === selectedThread.category,
            ),
          }
        : null;

    if (!target || !target.thread) return null;
    const rowObj = cloth.rows[target.row];
    const cell = rowObj?.cells[target.thread.index];
    if (!rowObj || !cell) return null;

    return {
      timeLabel: rowObj.timeLabel,
      appName: target.thread.appName,
      category: target.thread.category,
      stateLabel: STATE_LABELS[cell.state],
      lifted: cell.lifted,
      wasCut: cell.wasCut,
      bridgedFrom: cell.bridgedFrom,
      hollowNote: cell.hollowNote,
      action: rowObj.actions[0] ?? 'No scheduled app activity',
    };
  }, [hoveredCell, selectedThread, cloth]);

  const totalLifts = useMemo(
    () => cloth.summaries.reduce((acc, s) => acc + s.totalLiftsWoven, 0),
    [cloth.summaries],
  );

  return (
    <div className="flex flex-col border border-[#DCD8CE] bg-[#FBFBF8]">
      {/* Live archival caption bar directly above the loom frame */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCD8CE] bg-[#F4F2EC] px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-[#1A1917] min-w-0">
          {inspectedSummary ? (
            <>
              <span className="font-mono tabular-nums font-medium">{inspectedSummary.timeLabel}</span>
              <span className="text-[#9E9A92]" aria-hidden="true">·</span>
              <span className="font-medium">{inspectedSummary.appName}</span>
              <span className="text-[#9E9A92]" aria-hidden="true">·</span>
              <span className="truncate">{inspectedSummary.category}</span>
              <span className="text-[#9E9A92]" aria-hidden="true">·</span>
              <span className="text-[#64615B] truncate">
                {inspectedSummary.wasCut
                  ? 'Cut (stays down)'
                  : inspectedSummary.bridgedFrom
                    ? `Bridged from ${inspectedSummary.bridgedFrom.replace('_', ' ')} (${inspectedSummary.stateLabel})`
                    : inspectedSummary.lifted
                      ? `Lifted — ${inspectedSummary.stateLabel}`
                      : `Down — ${inspectedSummary.stateLabel}`}
              </span>
            </>
          ) : (
            <span className="text-[#64615B]">
              98 warp threads tensioned across 7 apps · Click any woven thread to inspect, or click an app header to toggle its warp
            </span>
          )}
        </div>
        <div className="font-mono tabular-nums text-[#64615B] whitespace-nowrap shrink-0">
          Rows {cloth.wovenRows} / {cloth.totalRows} · Lifts {totalLifts.toLocaleString()}
        </div>
      </div>

      {/* Scrollable tactile cloth canvas */}
      <div
        ref={containerRef}
        className={`relative w-full overflow-x-auto ${zoomMode === 'close' ? 'max-h-[680px] overflow-y-auto' : ''}`}
      >
        <canvas
          ref={canvasRef}
          data-testid="loom-canvas"
          data-woven-rows={cloth.wovenRows}
          data-total-lifts={totalLifts}
          data-zoom={zoomMode}
          aria-label="Interactive woven cloth loom showing 98 app privacy warp threads across 168 hourly weft rows"
          role="img"
          style={{ width: `${canvasWidth}px`, height: `${canvasHeight}px` }}
          className="block cursor-crosshair select-none"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoveredCell(null)}
          onClick={handleClick}
        />
      </div>

      {/* Dual-coded visual legend (geometry + dye + exact state text) */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#DCD8CE] bg-[#F4F2EC] px-4 py-2.5 text-xs text-[#64615B]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block h-2.5 w-4 bg-[#9E2A2B]" aria-hidden="true" />
            <span className="text-[#1A1917]">Tracked</span>
          </span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block h-2 w-4 bg-[#1E3A5F]" aria-hidden="true" />
            <span className="text-[#1A1917]">Linked</span>
          </span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block h-1.5 w-4 bg-[#64748B]" aria-hidden="true" />
            <span className="text-[#1A1917]">Not linked</span>
          </span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span
              className="inline-block h-2.5 w-4 border-[1.5px] border-[#2D6A4F] bg-[#FBFBF8]"
              aria-hidden="true"
            />
            <span className="text-[#1A1917]">On device / encrypted (hollow)</span>
          </span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block h-0.5 w-4 bg-[#8C5A2B]" aria-hidden="true" />
            <span className="text-[#1A1917]">Bridge</span>
          </span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-[#9E2A2B]" aria-hidden="true" />
            <span className="text-[#1A1917]">Cut</span>
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#64615B] whitespace-nowrap">
          ◆ Special weekly event
        </span>
      </div>
    </div>
  );
};

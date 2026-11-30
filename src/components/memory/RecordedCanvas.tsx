import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GenerativeMemoryData } from '../../memory/types';
import {
  formatMemoryHourIndex,
  getAppColour,
  getOrderedSignals,
  getSignalTotal,
  MEMORY_DAYS,
  MEMORY_HOURS_PER_DAY,
  MEMORY_TOTAL_HOURS,
} from '../../memory/engine';

export interface SignalGroupGeometry {
  signalId: string;
  centerXFraction: number;
  medianYFraction: number;
}

interface RecordedCanvasProps {
  data: GenerativeMemoryData;
  wovenRows: number;
  isWeaving: boolean;
  highlightedSignalIds: ReadonlySet<string>;
  onGeometryReady?: (geometries: Record<string, SignalGroupGeometry>) => void;
}

const FONT_MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
const GRAPH_BG = '#F0EEE8';
const GRID_LINE = '#A8A497';
const GRID_OUTLINE = '#555248';
const WEFT_LINE = '#8E8B80';
const DAY_DIVIDER = '#6E6B62';
const SHUTTLE_LINE = '#6E6B62';
const INK_DARK = '#141414';
const INK_SECONDARY = '#3A3832';

const CELL_W = 10;
const GROUP_CELLS = 6; // 6 cells (60px) per signal group
const GAP_CELLS = 1; // 1 empty cell (10px) between groups
const ROW_H = 3; // 3px per hour -> 72px per day -> 504px total
const AXIS_LEFT = 42;
const HEADER_TOP = 166;
const MARGIN_RIGHT = 6;
const MARGIN_BOTTOM = 22;

interface HoverTip {
  x: number;
  y: number;
  text: string;
}

export const RecordedCanvas: React.FC<RecordedCanvasProps> = ({
  data,
  wovenRows,
  isWeaving,
  highlightedSignalIds,
  onGeometryReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tooltip, setTooltip] = useState<HoverTip | null>(null);
  const [hoveredGroupIdx, setHoveredGroupIdx] = useState<number | null>(null);

  const orderedSignals = useMemo(() => getOrderedSignals(data), [data]);
  const appNameById = useMemo(
    () => new Map(data.apps.map((a) => [a.id, a.name])),
    [data.apps],
  );

  // 8 signals + 1 empty Google Maps group = 9 groups total
  const totalGroups = orderedSignals.length + 1;
  const totalGridCells = totalGroups * GROUP_CELLS + (totalGroups - 1) * GAP_CELLS; // 9*6 + 8*1 = 62 cells = 620px
  const gridWidth = totalGridCells * CELL_W;
  const gridHeight = MEMORY_TOTAL_HOURS * ROW_H; // 504px
  const canvasWidth = AXIS_LEFT + gridWidth + MARGIN_RIGHT; // 668px
  const canvasHeight = HEADER_TOP + gridHeight + MARGIN_BOTTOM; // 662px

  const signalTotals = useMemo(
    () => orderedSignals.map((sig) => getSignalTotal(sig)),
    [orderedSignals],
  );

  // Expose normalized signal anchor positions so parent SVG thread overlay stays aligned at any responsive scale
  useEffect(() => {
    if (!onGeometryReady) return;
    const map: Record<string, SignalGroupGeometry> = {};
    orderedSignals.forEach((sig, idx) => {
      const startCell = idx * (GROUP_CELLS + GAP_CELLS);
      const centerX = AXIS_LEFT + (startCell + GROUP_CELLS / 2) * CELL_W;
      const activeHours = Object.keys(sig.hours)
        .map((k) => Number(k))
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      const medianHour =
        activeHours.length > 0 ? activeHours[Math.floor(activeHours.length / 2)] : 84;
      const centerY = HEADER_TOP + medianHour * ROW_H + ROW_H / 2;
      map[sig.id] = {
        signalId: sig.id,
        centerXFraction: centerX / canvasWidth,
        medianYFraction: centerY / canvasHeight,
      };
    });
    onGeometryReady(map);
  }, [orderedSignals, canvasWidth, canvasHeight, onGeometryReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvasWidth * dpr);
    canvas.height = Math.floor(canvasHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const gridRight = AXIS_LEFT + gridWidth;
    const gridBottom = HEADER_TOP + gridHeight;
    const clampedWoven = Math.max(0, Math.min(MEMORY_TOTAL_HOURS, wovenRows));
    const exportedHour = data.meta.exported_hour; // 162

    // 1. Pale graph paper background
    ctx.fillStyle = GRAPH_BG;
    ctx.fillRect(AXIS_LEFT, HEADER_TOP, gridWidth, gridHeight);

    // 2. Highlighted signal columns (when a knot is hovered/selected)
    if (highlightedSignalIds.size > 0) {
      orderedSignals.forEach((sig, idx) => {
        if (!highlightedSignalIds.has(sig.id)) return;
        const startX = AXIS_LEFT + idx * (GROUP_CELLS + GAP_CELLS) * CELL_W;
        ctx.fillStyle = 'rgba(20, 20, 20, 0.08)';
        ctx.fillRect(startX, HEADER_TOP, GROUP_CELLS * CELL_W, gridHeight);
      });
    }

    // Subtle hover column tint
    if (hoveredGroupIdx !== null && hoveredGroupIdx >= 0 && hoveredGroupIdx < totalGroups) {
      const hx = AXIS_LEFT + hoveredGroupIdx * (GROUP_CELLS + GAP_CELLS) * CELL_W;
      ctx.fillStyle = 'rgba(20, 20, 20, 0.05)';
      ctx.fillRect(hx, HEADER_TOP, GROUP_CELLS * CELL_W, gridHeight);
    }

    // 3. 10px graph paper grid lines both ways (#A8A497)
    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = CELL_W; x < gridWidth; x += CELL_W) {
      const gx = AXIS_LEFT + x + 0.5;
      ctx.moveTo(gx, HEADER_TOP);
      ctx.lineTo(gx, gridBottom);
    }
    for (let y = 10; y < gridHeight; y += 10) {
      const gy = HEADER_TOP + y + 0.5;
      ctx.moveTo(AXIS_LEFT, gy);
      ctx.lineTo(gridRight, gy);
    }
    ctx.stroke();

    // 4. Darker 1px rule between days (every 72px)
    ctx.strokeStyle = DAY_DIVIDER;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let d = 1; d < 7; d++) {
      const gy = HEADER_TOP + d * MEMORY_HOURS_PER_DAY * ROW_H + 0.5;
      ctx.moveTo(AXIS_LEFT, gy);
      ctx.lineTo(gridRight, gy);
    }
    ctx.stroke();

    // 5. Grey 2px weft line through middle of each day once weave reaches noon
    ctx.fillStyle = WEFT_LINE;
    for (let d = 0; d < 7; d++) {
      const noonRow = d * MEMORY_HOURS_PER_DAY + 12;
      if (clampedWoven >= noonRow) {
        const midY =
          HEADER_TOP + d * MEMORY_HOURS_PER_DAY * ROW_H + Math.floor((MEMORY_HOURS_PER_DAY * ROW_H) / 2) - 1;
        ctx.fillRect(AXIS_LEFT, midY, gridWidth, 2);
      }
    }

    // 6. Hourly bars in app colour (1 cell per event, up to 6 cells), strictly from signals[]
    for (let idx = 0; idx < orderedSignals.length; idx++) {
      const sig = orderedSignals[idx];
      const colour = getAppColour(data, sig.app);
      const startX = AXIS_LEFT + idx * (GROUP_CELLS + GAP_CELLS) * CELL_W;
      ctx.fillStyle = colour;

      for (const [hourKey, rawCount] of Object.entries(sig.hours)) {
        const hour = Number(hourKey);
        if (!Number.isFinite(hour) || hour < 0 || hour >= clampedWoven || hour > exportedHour) {
          continue;
        }
        const count = Math.max(0, Math.floor(rawCount));
        if (count === 0) continue;
        const cellsWide = Math.min(GROUP_CELLS, count);
        const y = HEADER_TOP + hour * ROW_H;
        ctx.fillRect(startX, y, cellsWide * CELL_W, ROW_H);
      }
    }

    // 7. Google Maps group (entirely empty graph paper) with vertical label inside
    const mapsGroupIdx = orderedSignals.length;
    const mapsCenterX =
      AXIS_LEFT + (mapsGroupIdx * (GROUP_CELLS + GAP_CELLS) + GROUP_CELLS / 2) * CELL_W;
    ctx.save();
    ctx.translate(Math.round(mapsCenterX), HEADER_TOP + gridHeight / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = INK_SECONDARY;
    ctx.font = `400 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Spatial memory: cut by you in 2024', 0, 0);
    ctx.restore();

    // 8. Rows after meta.exported_hour (163..167): hatched ("not yet happened when exported")
    const hatchStartRow = Math.min(MEMORY_TOTAL_HOURS, exportedHour + 1);
    if (clampedWoven > hatchStartRow) {
      const hatchTop = HEADER_TOP + hatchStartRow * ROW_H;
      const hatchBottom = HEADER_TOP + clampedWoven * ROW_H;
      const hatchH = hatchBottom - hatchTop;

      ctx.save();
      ctx.beginPath();
      ctx.rect(AXIS_LEFT, hatchTop, gridWidth, hatchH);
      ctx.clip();

      ctx.fillStyle = 'rgba(20, 20, 20, 0.05)';
      ctx.fillRect(AXIS_LEFT, hatchTop, gridWidth, hatchH);

      ctx.strokeStyle = '#6E6B62';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = AXIS_LEFT - hatchH; x < gridRight + hatchH; x += 6) {
        ctx.moveTo(x, hatchBottom);
        ctx.lineTo(x + hatchH, hatchTop);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Note right beneath hatched rows when woven past exported_hour
    if (clampedWoven > hatchStartRow) {
      ctx.fillStyle = INK_SECONDARY;
      ctx.font = `400 10px ${FONT_MONO}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(
        'Hatched rows (Sun 7 pm to 11 pm): not yet happened when exported',
        gridRight,
        gridBottom + 5,
      );
    }

    // 9. Outer dark outline (#555248)
    ctx.strokeStyle = GRID_OUTLINE;
    ctx.lineWidth = 1;
    ctx.strokeRect(AXIS_LEFT + 0.5, HEADER_TOP + 0.5, gridWidth - 1, gridHeight - 1);

    // 10. Shuttle while weaving
    if (isWeaving && clampedWoven < MEMORY_TOTAL_HOURS) {
      const shuttleY = HEADER_TOP + clampedWoven * ROW_H;
      ctx.strokeStyle = SHUTTLE_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(AXIS_LEFT, shuttleY + 0.5);
      ctx.lineTo(gridRight, shuttleY + 0.5);
      ctx.stroke();

      ctx.fillStyle = INK_DARK;
      ctx.beginPath();
      ctx.moveTo(AXIS_LEFT - 1, shuttleY + 0.5);
      ctx.lineTo(AXIS_LEFT - 7, shuttleY - 3.5);
      ctx.lineTo(AXIS_LEFT - 7, shuttleY + 4.5);
      ctx.closePath();
      ctx.fill();
    }

    // 11. Left axis Mon to Sun centred on each 72px day band
    ctx.fillStyle = INK_SECONDARY;
    ctx.font = `400 11px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const dayBandH = MEMORY_HOURS_PER_DAY * ROW_H;
    for (let d = 0; d < 7; d++) {
      const yCenter = HEADER_TOP + d * dayBandH + dayBandH / 2;
      ctx.fillText(MEMORY_DAYS[d], AXIS_LEFT - 10, yCenter);
    }

    // 12. Rotated headers above each signal group (name + weekly total) and Google Maps
    ctx.save();
    ctx.font = `400 11px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    orderedSignals.forEach((sig, idx) => {
      const startX = AXIS_LEFT + idx * (GROUP_CELLS + GAP_CELLS) * CELL_W;
      const centerX = startX + (GROUP_CELLS * CELL_W) / 2;
      const appColour = getAppColour(data, sig.app);

      // 3px app colour bar directly above the signal group
      ctx.fillStyle = appColour;
      ctx.fillRect(startX, HEADER_TOP - 5, GROUP_CELLS * CELL_W, 3);

      ctx.save();
      ctx.translate(Math.round(centerX), HEADER_TOP - 10);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = highlightedSignalIds.has(sig.id) ? INK_DARK : INK_DARK;
      ctx.font = highlightedSignalIds.has(sig.id)
        ? `700 11px ${FONT_MONO}`
        : `400 11px ${FONT_MONO}`;
      ctx.fillText(`${sig.name} (${signalTotals[idx]})`, 0, 0);
      ctx.restore();
    });

    // Maps rotated header
    const mapsStartX = AXIS_LEFT + orderedSignals.length * (GROUP_CELLS + GAP_CELLS) * CELL_W;
    ctx.fillStyle = getAppColour(data, 'maps');
    ctx.fillRect(mapsStartX, HEADER_TOP - 5, GROUP_CELLS * CELL_W, 3);
    ctx.save();
    ctx.translate(Math.round(mapsCenterX), HEADER_TOP - 10);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = INK_SECONDARY;
    ctx.font = `400 11px ${FONT_MONO}`;
    ctx.fillText('Google Maps (0)', 0, 0);
    ctx.restore();

    ctx.restore();
  }, [
    data,
    orderedSignals,
    signalTotals,
    wovenRows,
    isWeaving,
    highlightedSignalIds,
    hoveredGroupIdx,
    totalGroups,
    gridWidth,
    gridHeight,
    canvasWidth,
    canvasHeight,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvasWidth / rect.width;
    const scaleY = canvasHeight / rect.height;
    const lx = (e.clientX - rect.left) * scaleX;
    const ly = (e.clientY - rect.top) * scaleY;

    if (
      lx < AXIS_LEFT ||
      lx >= AXIS_LEFT + gridWidth ||
      ly < HEADER_TOP ||
      ly >= HEADER_TOP + gridHeight
    ) {
      setHoveredGroupIdx(null);
      setTooltip(null);
      return;
    }

    const hourIdx = Math.max(
      0,
      Math.min(MEMORY_TOTAL_HOURS - 1, Math.floor((ly - HEADER_TOP) / ROW_H)),
    );
    const cellX = Math.floor((lx - AXIS_LEFT) / CELL_W);
    const stride = GROUP_CELLS + GAP_CELLS;
    const groupIdx = Math.floor(cellX / stride);
    const offsetInGroup = cellX % stride;

    if (offsetInGroup >= GROUP_CELLS || groupIdx >= totalGroups) {
      setHoveredGroupIdx(null);
      setTooltip(null);
      return;
    }

    setHoveredGroupIdx(groupIdx);

    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;

    if (hourIdx > data.meta.exported_hour) {
      const { label } = formatMemoryHourIndex(hourIdx);
      setTooltip({
        x: relX,
        y: relY,
        text: `${label}: not yet happened when exported`,
      });
      return;
    }

    if (groupIdx === orderedSignals.length) {
      setTooltip({
        x: relX,
        y: relY,
        text: 'Google Maps: Spatial memory cut by you in 2024',
      });
      return;
    }

    const sig = orderedSignals[groupIdx];
    const appName = appNameById.get(sig.app) ?? sig.app;
    const count = sig.hours[String(hourIdx)] ?? 0;
    const { label } = formatMemoryHourIndex(hourIdx);

    setTooltip({
      x: relX,
      y: relY,
      text: `${appName}, ${sig.name}, ${label}: ${count}`,
    });
  };

  const handlePointerLeave = () => {
    setHoveredGroupIdx(null);
    setTooltip(null);
  };

  return (
    <div className="relative w-full">
      <div className="relative w-full max-w-[668px]">
        <canvas
          ref={canvasRef}
          data-testid="recorded-canvas"
          data-woven-rows={wovenRows}
          data-is-weaving={isWeaving ? 'true' : 'false'}
          data-signal-groups={orderedSignals.length}
          aria-label={`Recorded app activity for ${data.meta.week}`}
          role="img"
          style={{ aspectRatio: `${canvasWidth} / ${canvasHeight}` }}
          className="block w-full h-auto cursor-crosshair select-none"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        />

        {tooltip && (
          <div
            role="status"
            style={{
              left: `${Math.max(8, Math.min(tooltip.x - 24, 340))}px`,
              top: `${Math.max(24, tooltip.y - 10)}px`,
            }}
            className="pointer-events-none absolute z-30 -translate-y-full max-w-[270px] border border-[#141414] bg-[#F0EEE8] px-2 py-1 text-[11px] leading-tight text-[#141414]"
          >
            {tooltip.text}
          </div>
        )}
      </div>
    </div>
  );
};

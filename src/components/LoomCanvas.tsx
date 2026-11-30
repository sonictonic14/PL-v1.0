import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ClothState,
  LoomBaseline,
  PendingCutProposal,
  SelectedThreadRef,
  ThreadState,
} from '../loom/types';
import {
  APP_COLORS,
  computeDayAppColumns,
  computePatternColumns,
  DAY_START_HOUR,
  DAY_VISIBLE_HOURS,
  formatHour12,
  HOURS_PER_DAY,
  SUNDAY_HEALTH_BRIDGE_ROW,
  TOTAL_ROWS,
} from '../loom/engine';
import type { WeaveScope } from './LoomToolbar';

interface LoomCanvasProps {
  baseline: LoomBaseline;
  cloth: ClothState;
  scope: WeaveScope;
  isWeaving: boolean;
  activeAppIds: string[];
  improveHealthAndActivity: boolean;
  selectedThread: SelectedThreadRef | null;
  pendingCut: PendingCutProposal | null;
  onSelectThread: (ref: SelectedThreadRef) => void;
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

const COL_W = 10;
const AXIS_LEFT = 56;
const DAY_HEADER_TOP = 38;
const WEEK_HEADER_TOP = 122;
const MARGIN_RIGHT = 6;
const MARGIN_BOTTOM = 12;
const BRIDGE_BAR_H = 8;

const BRIDGE_TOOLTIP = 'Bridge: Apple Health to Claude, Sunday 9 pm (not yet verified)';

interface HoverTooltip {
  x: number;
  y: number;
  text: string;
}

export const LoomCanvas: React.FC<LoomCanvasProps> = ({
  baseline,
  cloth,
  scope,
  isWeaving,
  activeAppIds,
  improveHealthAndActivity,
  selectedThread,
  pendingCut,
  onSelectThread,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredColIndex, setHoveredColIndex] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<HoverTooltip | null>(null);

  const activeAppSet = useMemo(() => new Set(activeAppIds), [activeAppIds]);

  const dayLayout = useMemo(
    () => computeDayAppColumns(baseline, improveHealthAndActivity),
    [baseline, improveHealthAndActivity],
  );

  const weekLayout = useMemo(
    () => computePatternColumns(baseline, improveHealthAndActivity),
    [baseline, improveHealthAndActivity],
  );

  const columns = scope === 'day' ? dayLayout.columns : weekLayout.columns;
  const appGroups = dayLayout.appGroups;
  const categoryGroups = weekLayout.groups;

  const startRow = scope === 'day' ? DAY_START_HOUR : 0;
  const displayRows = scope === 'day' ? DAY_VISIBLE_HOURS : TOTAL_ROWS;
  const rowH = scope === 'day' ? 30 : 3;
  const headerTop = scope === 'day' ? DAY_HEADER_TOP : WEEK_HEADER_TOP;
  const gridWidth = columns.length * COL_W; // 67 * 10 = 670px
  const gridHeight = displayRows * rowH; // Day: 540px, Week: 504px
  const canvasWidth = AXIS_LEFT + gridWidth + MARGIN_RIGHT; // 732px
  const canvasHeight = headerTop + gridHeight + MARGIN_BOTTOM;

  const healthGroup = useMemo(
    () => categoryGroups.find((g) => g.category === 'Health & Fitness') ?? null,
    [categoryGroups],
  );

  const showSundayBridge =
    scope === 'week' &&
    cloth.wovenRows > SUNDAY_HEALTH_BRIDGE_ROW &&
    cloth.healthBridgeOpenRow !== null &&
    activeAppSet.has('apple_health') &&
    activeAppSet.has('claude') &&
    healthGroup !== null;

  const bridgeRect = useMemo(() => {
    if (!showSundayBridge || !healthGroup) return null;
    const x = AXIS_LEFT + healthGroup.startCol * COL_W;
    const w = healthGroup.colCount * COL_W;
    const rowCenterY = headerTop + SUNDAY_HEALTH_BRIDGE_ROW * rowH + rowH / 2;
    const y = Math.round(rowCenterY - BRIDGE_BAR_H / 2);
    return { x, y, w, h: BRIDGE_BAR_H };
  }, [showSundayBridge, healthGroup, headerTop, rowH]);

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
    const gridBottom = headerTop + gridHeight;
    const visibleWovenCount = Math.max(0, Math.min(displayRows, cloth.wovenRows - startRow));
    const wovenEndRow = startRow + visibleWovenCount;

    // 1. Pale graph paper background (#F0EEE8)
    ctx.fillStyle = GRAPH_BG;
    ctx.fillRect(AXIS_LEFT, headerTop, gridWidth, gridHeight);

    // 2. Graph paper ruled with #A8A497 lines every 10px both ways
    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = COL_W; x < gridWidth; x += COL_W) {
      const gx = AXIS_LEFT + x + 0.5;
      ctx.moveTo(gx, headerTop);
      ctx.lineTo(gx, gridBottom);
    }
    for (let y = 10; y < gridHeight; y += 10) {
      const gy = headerTop + y + 0.5;
      ctx.moveTo(AXIS_LEFT, gy);
      ctx.lineTo(gridRight, gy);
    }
    ctx.stroke();

    // Week view: darker 1px rule (#6E6B62) separating days (every 72px)
    if (scope === 'week') {
      ctx.strokeStyle = DAY_DIVIDER;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let d = 1; d < 7; d++) {
        const gy = headerTop + d * HOURS_PER_DAY * rowH + 0.5;
        ctx.moveTo(AXIS_LEFT, gy);
        ctx.lineTo(gridRight, gy);
      }
      ctx.stroke();

      // WEFT (Week view only): 2px grey line (#8E8B80) across full width through middle of each day band
      // drawn once the weave reaches that day's noon (d * 24 + 12)
      ctx.fillStyle = WEFT_LINE;
      for (let d = 0; d < 7; d++) {
        const noonRow = d * HOURS_PER_DAY + 12;
        if (cloth.wovenRows >= noonRow) {
          const midY = headerTop + d * HOURS_PER_DAY * rowH + Math.floor((HOURS_PER_DAY * rowH) / 2) - 1;
          ctx.fillRect(AXIS_LEFT, midY, gridWidth, 2);
        }
      }
    }

    // 3. Subtle hovered column tint underneath woven marks
    if (hoveredColIndex !== null && hoveredColIndex >= 0 && hoveredColIndex < columns.length) {
      ctx.fillStyle = 'rgba(20, 20, 20, 0.06)';
      ctx.fillRect(AXIS_LEFT + hoveredColIndex * COL_W, headerTop, COL_W, gridHeight);
    }

    // 4. Draw woven threads (and KEPT lines in Day view)
    const cutStartByCol = new Map<number, number>();

    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      if (!activeAppSet.has(col.appId)) continue;

      const colX = AXIS_LEFT + c * COL_W;
      const appColor = APP_COLORS[col.appId] ?? INK_DARK;
      const isWhatsAppMsg = col.appId === 'whatsapp' && col.category === 'Message Content';

      // Inspect each visible woven row for this column
      const rowStates: Array<Exclude<ThreadState, 'none'> | null> = new Array(visibleWovenCount).fill(null);
      let firstCollectedVisIdx = -1;

      for (let v = 0; v < visibleWovenCount; v++) {
        const actualRow = startRow + v;
        const rowData = cloth.rows[actualRow];
        if (!rowData) continue;

        let isLifted = false;
        let effectiveState: Exclude<ThreadState, 'none'> = col.state;
        let wasCut = false;

        if (isWhatsAppMsg) {
          const appActiveHere = rowData.activeApps.includes('whatsapp');
          const cellCut = rowData.cells.find(
            (cell) => cell.appId === 'whatsapp' && cell.category === 'User Content',
          );
          wasCut = Boolean(cellCut?.wasCut);
          isLifted = appActiveHere && !wasCut;
          effectiveState = 'on_device';
        } else {
          const cell = rowData.cells.find(
            (item) => item.appId === col.appId && item.category === col.category,
          );
          if (cell) {
            wasCut = cell.wasCut;
            if (cell.lifted && cell.state !== 'none') {
              isLifted = true;
              effectiveState = cell.state;
            }
          }
        }

        if (wasCut && !cutStartByCol.has(c)) {
          cutStartByCol.set(c, v);
        }

        if (isLifted) {
          rowStates[v] = effectiveState;
          if (firstCollectedVisIdx < 0 && effectiveState !== 'on_device') {
            firstCollectedVisIdx = v;
          }
        }
      }

      // KEPT (Day view only): from the first hour a thread is collected, draw a 2px line
      // in the app's colour down the middle of its column (x + 4) until the current time.
      // Skip for on_device threads. Draw in non-lifted rows so lifted checker/stripe marks stay crisp.
      if (scope === 'day' && col.state !== 'on_device' && firstCollectedVisIdx >= 0) {
        ctx.fillStyle = appColor;
        for (let v = firstCollectedVisIdx; v < visibleWovenCount; v++) {
          if (rowStates[v] === null) {
            const ky = headerTop + v * rowH;
            ctx.fillRect(colX + 4, ky, 2, rowH);
          }
        }
      }

      // Group consecutive lifted rows of the same state into one continuous block
      let runStart = -1;
      let runState: Exclude<ThreadState, 'none'> | null = null;

      const flushRun = (endVisRow: number) => {
        if (runStart < 0 || !runState) return;
        const y = headerTop + runStart * rowH;
        const h = (endVisRow - runStart + 1) * rowH;

        if (runState === 'tracked') {
          // Tracked = solid fill, full 10px column width
          ctx.fillStyle = appColor;
          ctx.fillRect(colX, y, COL_W, h);
        } else if (runState === 'linked') {
          if (scope === 'day') {
            // Day view: checkerboard of 10px squares alternating across neighbouring columns
            // so adjacent linked columns read as one continuous woven field
            const firstCellRow = runStart * 3;
            const totalCellRows = (endVisRow - runStart + 1) * 3;
            ctx.fillStyle = appColor;
            for (let offset = 0; offset < totalCellRows; offset++) {
              const globalCellRow = firstCellRow + offset;
              if ((c + globalCellRow) % 2 === 0) {
                ctx.fillRect(colX, headerTop + globalCellRow * 10, COL_W, 10);
              }
            }
          } else {
            // Week view: crisp 5px x 3px checkerboard alternating seamlessly across neighbouring columns
            const checkW = 5;
            ctx.fillStyle = GRAPH_BG;
            ctx.fillRect(colX, y, COL_W, h);
            ctx.fillStyle = appColor;
            for (let v = runStart; v <= endVisRow; v++) {
              const ry = headerTop + v * rowH;
              for (let sc = 0; sc < 2; sc++) {
                if ((c * 2 + sc + v) % 2 === 0) {
                  ctx.fillRect(colX + sc * checkW, ry, checkW, rowH);
                }
              }
            }
          }
        } else if (runState === 'not_linked') {
          // Not linked = 4px vertical stripe in the middle of the 10px column
          ctx.fillStyle = appColor;
          ctx.fillRect(colX + 3, y, 4, h);
        } else if (runState === 'on_device') {
          // On device / encrypted = 2px outline
          ctx.fillStyle = GRAPH_BG;
          ctx.fillRect(colX, y, COL_W, h);
          ctx.strokeStyle = appColor;
          if (h >= 4) {
            ctx.lineWidth = 2;
            ctx.strokeRect(colX + 1, y + 1, COL_W - 2, h - 2);
          } else {
            ctx.lineWidth = 1;
            ctx.strokeRect(colX + 0.5, y + 0.5, COL_W - 1, Math.max(1, h - 1));
          }
        }

        runStart = -1;
        runState = null;
      };

      for (let v = 0; v < visibleWovenCount; v++) {
        const st = rowStates[v];
        if (st) {
          if (runStart < 0) {
            runStart = v;
            runState = st;
          } else if (runState !== st) {
            flushRun(v - 1);
            runStart = v;
            runState = st;
          }
        } else if (runStart >= 0) {
          flushRun(v - 1);
        }
      }
      if (runStart >= 0) {
        flushRun(visibleWovenCount - 1);
      }
    }

    // 5. SENT (Day view only): for apps with tracked data (Instagram, Spotify, Zara),
    // in each hour of use draw a 4px horizontal float in the app's colour from the right
    // edge of that app's block to the right edge of the pattern.
    if (scope === 'day') {
      const trackedAppGroups = appGroups.filter((g) => g.hasTracked && activeAppSet.has(g.appId));

      for (let v = 0; v < visibleWovenCount; v++) {
        const actualRow = startRow + v;
        const rowData = cloth.rows[actualRow];
        if (!rowData) continue;

        const firingGroups = trackedAppGroups.filter((group) =>
          rowData.cells.some(
            (cell) => cell.appId === group.appId && cell.lifted && cell.state === 'tracked',
          ),
        );

        if (firingGroups.length === 0) continue;

        const rowTop = headerTop + v * rowH;
        const count = firingGroups.length;
        const yOffsets =
          count === 1 ? [13] : count === 2 ? [8, 18] : [5, 13, 21];

        for (let i = 0; i < count; i++) {
          const group = firingGroups[i];
          const floatStartX = AXIS_LEFT + group.endCol * COL_W;
          const floatW = gridRight - floatStartX;
          if (floatW <= 0) continue;

          ctx.fillStyle = APP_COLORS[group.appId] ?? INK_DARK;
          ctx.fillRect(floatStartX, rowTop + (yOffsets[i] ?? 13), floatW, 4);
        }
      }
    }

    // 6. Confirmed cuts (dashed black line from cut hour downward)
    if (visibleWovenCount > 0 && cutStartByCol.size > 0) {
      const wovenBottomY = headerTop + visibleWovenCount * rowH;
      for (const [colIdx, startVisRow] of cutStartByCol.entries()) {
        const cx = AXIS_LEFT + colIdx * COL_W + COL_W / 2;
        const yFrom = headerTop + startVisRow * rowH;
        ctx.save();
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, yFrom);
        ctx.lineTo(cx, wovenBottomY);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 7. Pending cut preview
    if (pendingCut && pendingCut.fromRow >= startRow && pendingCut.fromRow < startRow + displayRows) {
      const targetCol = columns.find(
        (col) => col.appId === pendingCut.appId && col.category === pendingCut.category,
      );
      if (targetCol) {
        const colX = AXIS_LEFT + targetCol.colIndex * COL_W;
        const yFrom = headerTop + (pendingCut.fromRow - startRow) * rowH;
        ctx.save();
        ctx.fillStyle = 'rgba(20, 20, 20, 0.1)';
        ctx.fillRect(colX, yFrom, COL_W, gridBottom - yFrom);
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(colX + COL_W / 2, yFrom);
        ctx.lineTo(colX + COL_W / 2, gridBottom);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 8. Week view Bridge: 8px solid black bar across Health & Fitness group at Sunday 9 pm
    if (bridgeRect) {
      ctx.fillStyle = INK_DARK;
      ctx.fillRect(bridgeRect.x, bridgeRect.y, bridgeRect.w, bridgeRect.h);
    }

    // 9. Outer dark outline around the pattern grid (#555248)
    ctx.strokeStyle = GRID_OUTLINE;
    ctx.lineWidth = 1;
    ctx.strokeRect(AXIS_LEFT + 0.5, headerTop + 0.5, gridWidth - 1, gridHeight - 1);

    // 10. Shuttle (while weaving, both views; disappears when weave completes)
    const showShuttle = isWeaving && visibleWovenCount < displayRows;
    const shuttleY = headerTop + visibleWovenCount * rowH;

    if (showShuttle) {
      // 1px grey horizontal line (#6E6B62) across the pattern
      ctx.strokeStyle = SHUTTLE_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(AXIS_LEFT, shuttleY + 0.5);
      ctx.lineTo(gridRight, shuttleY + 0.5);
      ctx.stroke();

      // Small black right-pointing triangle on the right edge of the time axis
      ctx.fillStyle = INK_DARK;
      ctx.beginPath();
      ctx.moveTo(AXIS_LEFT - 1, shuttleY + 0.5);
      ctx.lineTo(AXIS_LEFT - 7, shuttleY - 3.5);
      ctx.lineTo(AXIS_LEFT - 7, shuttleY + 4.5);
      ctx.closePath();
      ctx.fill();

      // Bold current time beside the triangle (Day view)
      if (scope === 'day') {
        const currentHour = Math.max(
          DAY_START_HOUR,
          Math.min(HOURS_PER_DAY - 1, wovenEndRow > DAY_START_HOUR ? wovenEndRow - 1 : DAY_START_HOUR),
        );
        ctx.fillStyle = INK_DARK;
        ctx.font = `700 11px ${FONT_MONO}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatHour12(currentHour), AXIS_LEFT - 10, shuttleY + 0.5);
      }
    }

    // 11. Left time axis labels
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `400 11px ${FONT_MONO}`;
    ctx.fillStyle = INK_SECONDARY;

    if (scope === 'day') {
      const axisHours = [6, 9, 12, 15, 18, 21];
      for (const hr of axisHours) {
        const yLabel = headerTop + (hr - DAY_START_HOUR) * rowH + rowH / 2;
        if (showShuttle && Math.abs(yLabel - (shuttleY + 0.5)) < 18) {
          continue;
        }
        ctx.fillText(formatHour12(hr), AXIS_LEFT - 10, yLabel);
      }
    } else {
      const dayBandH = HOURS_PER_DAY * rowH; // 72px
      for (let d = 0; d < 7; d++) {
        const yCenter = headerTop + d * dayBandH + dayBandH / 2;
        ctx.fillText(baseline.weft.days[d] ?? '', AXIS_LEFT - 10, yCenter);
      }
    }

    // 12. Column group headers above the pattern
    ctx.save();
    ctx.fillStyle = INK_DARK;

    if (scope === 'day') {
      // Horizontal app labels above each app block; Apple Health wraps onto two lines
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';

      for (const group of appGroups) {
        const centerX = Math.round(AXIS_LEFT + ((group.startCol + group.endCol) / 2) * COL_W);
        const appColor = APP_COLORS[group.appId] ?? INK_DARK;

        // Subtle 2px app-colour rule right above the app block top edge so block span is unmistakable
        ctx.fillStyle = appColor;
        ctx.fillRect(
          AXIS_LEFT + group.startCol * COL_W,
          headerTop - 4,
          group.colCount * COL_W,
          3,
        );

        ctx.fillStyle = INK_DARK;
        if (group.appId === 'apple_health') {
          ctx.font = `400 10px ${FONT_MONO}`;
          ctx.fillText('Apple', centerX, headerTop - 19);
          ctx.fillText('Health', centerX, headerTop - 8);
        } else {
          ctx.font = `400 11px ${FONT_MONO}`;
          ctx.fillText(group.appName, centerX, headerTop - 8);
        }
      }
    } else {
      // Week view: rotated category group headers (bottom to top, 11px)
      ctx.font = `400 11px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      for (const group of categoryGroups) {
        const centerX = AXIS_LEFT + ((group.startCol + group.endCol) / 2) * COL_W;
        const baseY = headerTop - 8;
        ctx.save();
        ctx.translate(Math.round(centerX), baseY);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(group.category, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();

    // 13. Selected thread highlight outline
    if (
      selectedThread &&
      selectedThread.row >= startRow &&
      selectedThread.row < startRow + displayRows
    ) {
      const selCol = columns.find(
        (col) => col.appId === selectedThread.appId && col.category === selectedThread.category,
      );
      if (selCol) {
        const sx = AXIS_LEFT + selCol.colIndex * COL_W;
        const sy = headerTop + (selectedThread.row - startRow) * rowH;
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx - 0.5, sy - 0.5, COL_W + 1, Math.max(4, rowH) + 1);
      }
    }
  }, [
    baseline,
    cloth,
    scope,
    isWeaving,
    columns,
    appGroups,
    categoryGroups,
    activeAppSet,
    startRow,
    displayRows,
    rowH,
    headerTop,
    gridWidth,
    gridHeight,
    canvasWidth,
    canvasHeight,
    bridgeRect,
    hoveredColIndex,
    selectedThread,
    pendingCut,
  ]);

  const hitTest = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    // Check Sunday 9 pm bridge bar first
    if (
      bridgeRect &&
      x >= bridgeRect.x - 2 &&
      x <= bridgeRect.x + bridgeRect.w + 2 &&
      y >= bridgeRect.y - 4 &&
      y <= bridgeRect.y + bridgeRect.h + 4
    ) {
      return { kind: 'bridge' as const, x, y };
    }

    if (
      x >= AXIS_LEFT &&
      x < AXIS_LEFT + gridWidth &&
      y >= headerTop &&
      y < headerTop + gridHeight
    ) {
      const colIndex = Math.max(
        0,
        Math.min(columns.length - 1, Math.floor((x - AXIS_LEFT) / COL_W)),
      );
      const visRow = Math.max(
        0,
        Math.min(displayRows - 1, Math.floor((y - headerTop) / rowH)),
      );
      const actualRow = startRow + visRow;
      return { kind: 'cell' as const, colIndex, row: actualRow, x, y };
    }

    return null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) {
      setHoveredColIndex(null);
      setTooltip(null);
      return;
    }

    if (hit.kind === 'bridge') {
      setHoveredColIndex(null);
      setTooltip({
        x: hit.x,
        y: hit.y,
        text: BRIDGE_TOOLTIP,
      });
      return;
    }

    const col = columns[hit.colIndex];
    if (!col) {
      setHoveredColIndex(null);
      setTooltip(null);
      return;
    }

    setHoveredColIndex(hit.colIndex);
    setTooltip({
      x: hit.x,
      y: hit.y,
      text: `${col.appName}, ${col.category}`,
    });
  };

  const handlePointerLeave = () => {
    setHoveredColIndex(null);
    setTooltip(null);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;

    if (hit.kind === 'bridge') {
      onSelectThread({
        row: SUNDAY_HEALTH_BRIDGE_ROW,
        appId: 'apple_health',
        category: 'Health & Fitness',
      });
      return;
    }

    const col = columns[hit.colIndex];
    if (!col) return;
    onSelectThread({
      row: hit.row,
      appId: col.appId,
      category: col.category,
    });
  };

  const totalLifts = useMemo(
    () => cloth.summaries.reduce((acc, s) => acc + s.totalLiftsWoven, 0),
    [cloth.summaries],
  );

  const patternTitle =
    scope === 'day'
      ? 'Monday, 6 am to midnight, grouped by app'
      : 'One week, Monday to Sunday, grouped by kind of data';

  return (
    <div className="w-full space-y-2">
      <h2 className="font-sans text-[15px] font-bold leading-snug text-[#141414]">
        {patternTitle}
      </h2>

      <div className="relative w-full overflow-x-auto">
        <div
          className="relative"
          style={{ width: `${canvasWidth}px`, height: `${canvasHeight}px` }}
        >
          <canvas
            ref={canvasRef}
            data-testid="loom-canvas"
            data-woven-rows={cloth.wovenRows}
            data-scope={scope}
            data-is-weaving={isWeaving ? 'true' : 'false'}
            data-total-lifts={totalLifts}
            data-columns={columns.length}
            aria-label={patternTitle}
            role="img"
            style={{ width: `${canvasWidth}px`, height: `${canvasHeight}px` }}
            className="block cursor-crosshair select-none"
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onClick={handleClick}
          />

          {tooltip && (
            <div
              role="status"
              style={{
                left: `${Math.min(Math.max(AXIS_LEFT, tooltip.x - 20), canvasWidth - 260)}px`,
                top: `${Math.max(28, tooltip.y - 10)}px`,
              }}
              className="pointer-events-none absolute z-20 -translate-y-full max-w-[255px] border border-[#141414] bg-[#F0EEE8] px-2 py-1 text-[11px] leading-tight text-[#141414]"
            >
              {tooltip.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

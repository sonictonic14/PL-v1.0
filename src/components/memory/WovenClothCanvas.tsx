import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GenerativeMemoryData, VerdictValue } from '../../memory/types';
import {
  formatMemoryHourIndex,
  getAppColour,
  getEffectiveVerdict,
  getOrderedSignals,
  MEMORY_DAYS,
  MEMORY_HOURS_PER_DAY,
  MEMORY_TOTAL_HOURS,
} from '../../memory/engine';
import {
  CLOTH_TOTAL_HEIGHT,
  type ClothBlockLayout,
} from '../../memory/clothLayout';

interface WovenClothCanvasProps {
  data: GenerativeMemoryData;
  blocks: ClothBlockLayout[];
  wovenRows: number;
  isWeaving: boolean;
  selectedBlockId: string | null;
  highlightedSignalIds: ReadonlySet<string> | null;
  savedVerdicts: Record<string, VerdictValue>;
  onSelectBlock: (blockId: string) => void;
  onClearSelection: () => void;
}

const FONT_MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
const FONT_SANS = '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif';

const GRAPH_BG = '#F0EEE8';
const GRID_LINE = '#A8A497';
const GROUP_RULE = '#8E8B80';
const ZONE_RULE = '#6E6B62';
const DAY_DIVIDER = '#6E6B62';
const GRID_OUTLINE = '#555248';
const SHUTTLE_LINE = '#6E6B62';
const INK_DARK = '#141414';
const INK_SECONDARY = '#3A3832';

const AXIS_LEFT = 42;
const HEADER_TOP = 152; // Room for 3 zone headings + rotated signal names
const MARGIN_RIGHT = 6;
const MARGIN_BOTTOM = 16;

const RECORDED_W = 540; // 9 groups x 6 cells x 10px
const INFERRED_W = 270; // 27 cells x 10px
const SHAPED_W = 140; // 14 cells x 10px
const SHEET_W = RECORDED_W + INFERRED_W + SHAPED_W; // 950px
const SHEET_H = CLOTH_TOTAL_HEIGHT; // 672px (168 hours x 4px)
const ROW_H = 4;
const CELL_W = 10;
const GROUP_CELLS = 6;
const GROUP_W = GROUP_CELLS * CELL_W; // 60px

const CANVAS_W = AXIS_LEFT + SHEET_W + MARGIN_RIGHT; // 998px
const CANVAS_H = HEADER_TOP + SHEET_H + MARGIN_BOTTOM; // 840px

interface HoverTip {
  x: number;
  y: number;
  text: string;
}

export const WovenClothCanvas: React.FC<WovenClothCanvasProps> = ({
  data,
  blocks,
  wovenRows,
  isWeaving,
  selectedBlockId,
  highlightedSignalIds,
  savedVerdicts,
  onSelectBlock,
  onClearSelection,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tooltip, setTooltip] = useState<HoverTip | null>(null);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | null>(null);

  const orderedSignals = useMemo(() => getOrderedSignals(data), [data]);
  const appNameById = useMemo(
    () => new Map(data.apps.map((a) => [a.id, a.name])),
    [data.apps],
  );

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.inference.id === selectedBlockId) ?? null,
    [blocks, selectedBlockId],
  );

  // Active trace columns: either from selected block, or from "Highlight evidence" signal list
  const traceColSet = useMemo(() => {
    if (highlightedSignalIds && highlightedSignalIds.size > 0) {
      const set = new Set<number>();
      orderedSignals.forEach((sig, idx) => {
        if (highlightedSignalIds.has(sig.id)) set.add(idx);
      });
      return set;
    }
    if (selectedBlock) {
      return new Set<number>(selectedBlock.feedingColIndices);
    }
    return null;
  }, [highlightedSignalIds, selectedBlock, orderedSignals]);

  const isTraceActive = selectedBlock !== null || (highlightedSignalIds !== null && highlightedSignalIds.size > 0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(CANVAS_W * dpr);
    canvas.height = Math.floor(CANVAS_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    const sheetLeft = AXIS_LEFT;
    const sheetTop = HEADER_TOP;
    const sheetRight = sheetLeft + SHEET_W;
    const sheetBottom = sheetTop + SHEET_H;
    const inferredX = sheetLeft + RECORDED_W;
    const shapedX = inferredX + INFERRED_W;

    const clampedWoven = Math.max(0, Math.min(MEMORY_TOTAL_HOURS, wovenRows));
    const wovenPixelH = clampedWoven * ROW_H;
    const exportedHour = data.meta.exported_hour; // 162

    // 1. Zone headings above the sheet (no numbers)
    ctx.save();
    const drawZoneHeader = (x: number, title: string, subtitle: string) => {
      ctx.fillStyle = INK_DARK;
      ctx.font = `700 14px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(title, x, 2);

      ctx.fillStyle = INK_SECONDARY;
      ctx.font = `400 11px ${FONT_MONO}`;
      ctx.fillText(subtitle, x, 21);
    };
    drawZoneHeader(sheetLeft, 'Recorded', 'what your apps logged');
    drawZoneHeader(inferredX + 8, 'Inferred', 'what they, or we, guess from it');
    drawZoneHeader(shapedX + 8, 'Shaped', 'what it can change');

    // Subtle vertical dividers between header zones
    ctx.strokeStyle = '#C9C5B9';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(inferredX + 0.5, 2);
    ctx.lineTo(inferredX + 0.5, 38);
    ctx.moveTo(shapedX + 0.5, 2);
    ctx.lineTo(shapedX + 0.5, 38);
    ctx.stroke();
    ctx.restore();

    // 2. Rotated signal names above Recorded zone
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let idx = 0; idx < orderedSignals.length; idx++) {
      const sig = orderedSignals[idx];
      const gx = sheetLeft + idx * GROUP_W;
      const centerX = gx + GROUP_W / 2;
      const isColTraced = !isTraceActive || (traceColSet !== null && traceColSet.has(idx));

      ctx.globalAlpha = isColTraced ? 1 : 0.28;
      ctx.fillStyle = getAppColour(data, sig.app);
      ctx.fillRect(gx + 1, sheetTop - 5, GROUP_W - 2, 3);

      ctx.save();
      ctx.translate(Math.round(centerX), sheetTop - 9);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = INK_DARK;
      ctx.font = isTraceActive && isColTraced ? `700 10px ${FONT_MONO}` : `400 10px ${FONT_MONO}`;
      ctx.fillText(sig.name, 0, 0);
      ctx.restore();
    }

    // Google Maps column header
    const mapsIdx = orderedSignals.length;
    const mapsX = sheetLeft + mapsIdx * GROUP_W;
    ctx.globalAlpha = isTraceActive ? 0.28 : 1;
    ctx.fillStyle = getAppColour(data, 'maps');
    ctx.fillRect(mapsX + 1, sheetTop - 5, GROUP_W - 2, 3);
    ctx.save();
    ctx.translate(Math.round(mapsX + GROUP_W / 2), sheetTop - 9);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = INK_SECONDARY;
    ctx.font = `400 10px ${FONT_MONO}`;
    ctx.fillText('Google Maps', 0, 0);
    ctx.restore();
    ctx.restore();

    // 3. Continuous 10px graph paper sheet (#F0EEE8)
    ctx.fillStyle = GRAPH_BG;
    ctx.fillRect(sheetLeft, sheetTop, SHEET_W, SHEET_H);

    // Subtle 10px graph paper ruling both ways (#A8A497)
    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = CELL_W; x < SHEET_W; x += CELL_W) {
      const gx = sheetLeft + x + 0.5;
      ctx.moveTo(gx, sheetTop);
      ctx.lineTo(gx, sheetBottom);
    }
    for (let y = CELL_W; y < SHEET_H; y += CELL_W) {
      const gy = sheetTop + y + 0.5;
      ctx.moveTo(sheetLeft, gy);
      ctx.lineTo(sheetRight, gy);
    }
    ctx.stroke();

    // Subtle 60px signal column separators inside Recorded zone
    ctx.strokeStyle = GROUP_RULE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < 9; c++) {
      const gx = sheetLeft + c * GROUP_W + 0.5;
      ctx.moveTo(gx, sheetTop);
      ctx.lineTo(gx, sheetBottom);
    }
    ctx.stroke();

    // Darker 1px day dividers every 96px (24 hours x 4px) across the Recorded zone (and subtly across sheet)
    ctx.strokeStyle = DAY_DIVIDER;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let d = 1; d < 7; d++) {
      const gy = sheetTop + d * MEMORY_HOURS_PER_DAY * ROW_H + 0.5;
      ctx.moveTo(sheetLeft, gy);
      ctx.lineTo(inferredX, gy);
    }
    ctx.stroke();

    // 4. RECORDED ZONE bars (app colour, 1 cell per event up to 6)
    for (let idx = 0; idx < orderedSignals.length; idx++) {
      const sig = orderedSignals[idx];
      const gx = sheetLeft + idx * GROUP_W;
      const colour = getAppColour(data, sig.app);
      const isColTraced = !isTraceActive || (traceColSet !== null && traceColSet.has(idx));

      ctx.save();
      ctx.globalAlpha = isColTraced ? 1 : 0.2;
      ctx.fillStyle = colour;

      for (const [hourKey, rawCount] of Object.entries(sig.hours)) {
        const hour = Number(hourKey);
        if (!Number.isFinite(hour) || hour < 0 || hour >= clampedWoven || hour > exportedHour) {
          continue;
        }
        const count = Math.max(0, Math.floor(rawCount));
        if (count === 0) continue;
        const cells = Math.min(GROUP_CELLS, count);
        ctx.fillRect(gx, sheetTop + hour * ROW_H, cells * CELL_W, ROW_H);
      }
      ctx.restore();
    }

    // Empty Google Maps column vertical label
    ctx.save();
    ctx.globalAlpha = isTraceActive ? 0.2 : 1;
    ctx.translate(Math.round(mapsX + GROUP_W / 2), sheetTop + SHEET_H / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = INK_SECONDARY;
    ctx.font = `400 11px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Spatial memory: cut by you in 2024', 0, 0);
    ctx.restore();

    // Hatched rows after export hour (163..167) inside Recorded zone
    const hatchStartRow = Math.min(MEMORY_TOTAL_HOURS, exportedHour + 1);
    if (clampedWoven > hatchStartRow) {
      const hatchTop = sheetTop + hatchStartRow * ROW_H;
      const hatchBottom = sheetTop + clampedWoven * ROW_H;
      const hatchH = hatchBottom - hatchTop;
      ctx.save();
      ctx.beginPath();
      ctx.rect(sheetLeft, hatchTop, RECORDED_W, hatchH);
      ctx.clip();
      ctx.fillStyle = 'rgba(20, 20, 20, 0.06)';
      ctx.fillRect(sheetLeft, hatchTop, RECORDED_W, hatchH);
      ctx.strokeStyle = '#6E6B62';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = sheetLeft - hatchH; x < inferredX + hatchH; x += 6) {
        ctx.moveTo(x, hatchBottom);
        ctx.lineTo(x + hatchH, hatchTop);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5. WEFT THREADS + KNOTS (drawn before Inferred blocks so they tuck cleanly into block left edge)
    // Draw non-selected wefts first, then selected weft on top!
    const drawWeftForBlock = (block: ClothBlockLayout, isSelected: boolean) => {
      if (wovenPixelH < block.midY) return;
      const wy = Math.round(sheetTop + block.midY);
      const isDimmed = isTraceActive && !isSelected;

      ctx.save();
      ctx.globalAlpha = isSelected ? 1 : isDimmed ? 0.16 : 0.35;

      if (block.feedingColIndices.length === 0) {
        // Unlinked / off-app stub to left edge of Inferred zone
        ctx.strokeStyle = block.isCross ? INK_DARK : block.primaryColour;
        ctx.lineWidth = isSelected ? 4 : 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(inferredX, wy);
        ctx.lineTo(inferredX - 28, wy);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const leftmostCol = block.feedingColIndices[0];
      const leftmostX = sheetLeft + leftmostCol * GROUP_W + GROUP_W / 2;

      // Horizontal weft thread in app colour (black for cross-app)
      ctx.strokeStyle = block.isCross ? INK_DARK : block.primaryColour;
      ctx.lineWidth = isSelected ? 4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(inferredX, wy);
      ctx.lineTo(leftmostX, wy);
      ctx.stroke();

      // 10px square knot where weft crosses each feeding column
      for (const colIdx of block.feedingColIndices) {
        const sig = orderedSignals[colIdx];
        const knotColour = sig ? getAppColour(data, sig.app) : block.primaryColour;
        const kx = Math.round(sheetLeft + colIdx * GROUP_W + GROUP_W / 2 - 5);
        const ky = Math.round(wy - 5);
        ctx.fillStyle = knotColour;
        ctx.fillRect(kx, ky, 10, 10);
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = isSelected ? 1.5 : 1;
        ctx.strokeRect(kx + 0.5, ky + 0.5, 9, 9);
      }

      ctx.restore();
    };

    for (const block of blocks) {
      if (block.inference.id !== selectedBlockId) {
        drawWeftForBlock(block, false);
      }
    }

    // 6. INFERRED ZONE woven blocks (full width 270px, proportional height filling 672px)
    const drawInferredBlock = (block: ClothBlockLayout, isSelected: boolean) => {
      if (wovenPixelH <= block.y) return;
      const by = sheetTop + block.y;
      const visibleH = Math.min(block.height, wovenPixelH - block.y);
      if (visibleH <= 0) return;

      const isDimmed = isTraceActive && !isSelected;
      const isHovered = hoveredBlockId === block.inference.id;
      const verdict = getEffectiveVerdict(block.inference, savedVerdicts);

      ctx.save();
      ctx.globalAlpha = isSelected ? 1 : isDimmed ? 0.2 : 1;

      // Clip to woven portion of this block
      ctx.beginPath();
      ctx.rect(inferredX, by, INFERRED_W, visibleH);
      ctx.clip();

      // Paper base
      ctx.fillStyle = GRAPH_BG;
      ctx.fillRect(inferredX, by, INFERRED_W, block.height);

      // Fill pattern: 10px alternating stripes (cross-app) or 10px checkerboard (single-app)
      if (block.isCross) {
        const stripeW = 10;
        const cols = Math.ceil(INFERRED_W / stripeW);
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = c % 2 === 0 ? block.primaryColour : block.secondaryColour ?? INK_DARK;
          ctx.fillRect(inferredX + c * stripeW, by, stripeW, block.height);
        }
      } else {
        const cell = 10;
        const cols = Math.ceil(INFERRED_W / cell);
        const rows = Math.ceil(block.height / cell);
        ctx.fillStyle = block.primaryColour;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if ((r + c) % 2 === 0) {
              ctx.fillRect(inferredX + c * cell, by + r * cell, cell, cell);
            }
          }
        }
      }

      // Hover wash
      if (isHovered && !isSelected) {
        ctx.fillStyle = 'rgba(20, 20, 20, 0.08)';
        ctx.fillRect(inferredX, by, INFERRED_W, block.height);
      }

      // Verdict cut mark ("wrong" draws dashed black line across the block)
      if (verdict === 'wrong') {
        ctx.save();
        ctx.strokeStyle = GRAPH_BG;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(inferredX + 6, by + block.height - 6);
        ctx.lineTo(inferredX + INFERRED_W - 6, by + 6);
        ctx.stroke();

        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(inferredX + 6, by + block.height - 6);
        ctx.lineTo(inferredX + INFERRED_W - 6, by + 6);
        ctx.stroke();
        ctx.restore();
      }

      // Evidence border: 3px solid (recorded), 4px double (documented), 3px dotted (inferred)
      const ev = block.inference.evidence;
      if (ev === 'recorded') {
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 3;
        ctx.strokeRect(inferredX + 1.5, by + 1.5, INFERRED_W - 3, block.height - 3);
      } else if (ev === 'documented') {
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(inferredX + 0.75, by + 0.75, INFERRED_W - 1.5, block.height - 1.5);
        ctx.strokeStyle = GRAPH_BG;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(inferredX + 2.25, by + 2.25, INFERRED_W - 4.5, block.height - 4.5);
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(inferredX + 3.75, by + 3.75, INFERRED_W - 7.5, block.height - 7.5);
      } else {
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 3;
        ctx.setLineDash([3, 4]);
        ctx.strokeRect(inferredX + 1.5, by + 1.5, INFERRED_W - 3, block.height - 3);
        ctx.setLineDash([]);
      }

      // Title in top-left corner, 10px bold, on a small paper-coloured label (hide if height < 24px)
      if (block.showInBlockLabel) {
        ctx.font = `700 10px ${FONT_MONO}`;
        const textW = ctx.measureText(block.title).width;
        const padX = 5;
        const labelW = Math.min(INFERRED_W - 16, textW + padX * 2);
        const labelH = 16;
        const lx = inferredX + 6;
        const ly = by + 5;

        ctx.fillStyle = GRAPH_BG;
        ctx.fillRect(lx, ly, labelW, labelH);
        ctx.strokeStyle = '#C9C5B9';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 0.5, ly + 0.5, labelW - 1, labelH - 1);

        ctx.fillStyle = INK_DARK;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(block.title, lx + padX, ly + labelH / 2 + 0.5);
      }

      // Small non-intrusive verdict badge in top-right if user recorded a verdict (matches / cant_tell / missing_context)
      if (verdict && verdict !== 'wrong' && block.height >= 24) {
        const badgeText =
          verdict === 'matches' ? 'Matched' : verdict === 'cant_tell' ? '?' : 'Context';
        ctx.font = `700 9px ${FONT_MONO}`;
        const bw = ctx.measureText(badgeText).width + 8;
        const bx = inferredX + INFERRED_W - bw - 6;
        const byTop = by + 5;
        ctx.fillStyle = GRAPH_BG;
        ctx.fillRect(bx, byTop, bw, 15);
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, byTop + 0.5, bw - 1, 14);
        ctx.fillStyle = INK_DARK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx + bw / 2, byTop + 8);
      }

      ctx.restore();
    };

    for (const block of blocks) {
      drawInferredBlock(block, block.inference.id === selectedBlockId);
    }

    // 7. SHAPED ZONE: 4px horizontal float from each block's right edge to right edge of cloth + 10px group label above
    for (const block of blocks) {
      if (wovenPixelH < block.midY) continue;
      const isSelected = block.inference.id === selectedBlockId;
      const isDimmed = isTraceActive && !isSelected;
      const fy = Math.round(sheetTop + block.midY);

      ctx.save();
      ctx.globalAlpha = isSelected ? 1 : isDimmed ? 0.2 : 1;

      // 4px float line (solid if observed/documented, dashed if all hypothetical)
      ctx.strokeStyle = INK_DARK;
      ctx.lineWidth = 4;
      if (!block.floatIsSolid) {
        ctx.setLineDash([8, 5]);
      }
      ctx.beginPath();
      ctx.moveTo(shapedX, fy);
      ctx.lineTo(sheetRight, fy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Group label in 10px text right above the float
      ctx.fillStyle = isSelected ? INK_DARK : INK_SECONDARY;
      ctx.font = isSelected ? `700 10px ${FONT_MONO}` : `400 10px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(block.shapedGroup, shapedX + 8, fy - 4);

      ctx.restore();
    }

    // 8. Draw selected block's weft & knots and 2px crisp black selection outline ON TOP of everything
    if (selectedBlock) {
      drawWeftForBlock(selectedBlock, true);
      if (wovenPixelH > selectedBlock.y) {
        const sby = sheetTop + selectedBlock.y;
        const sh = Math.min(selectedBlock.height, wovenPixelH - selectedBlock.y);
        ctx.save();
        ctx.strokeStyle = GRAPH_BG;
        ctx.lineWidth = 4;
        ctx.strokeRect(inferredX - 1, sby - 1, INFERRED_W + 2, sh + 2);
        ctx.strokeStyle = INK_DARK;
        ctx.lineWidth = 2;
        ctx.strokeRect(inferredX - 1, sby - 1, INFERRED_W + 2, sh + 2);
        ctx.restore();
      }
    }

    // 9. Thin grey rules separating Recorded | Inferred | Shaped zones
    ctx.strokeStyle = ZONE_RULE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(inferredX + 0.5, sheetTop);
    ctx.lineTo(inferredX + 0.5, sheetBottom);
    ctx.moveTo(shapedX + 0.5, sheetTop);
    ctx.lineTo(shapedX + 0.5, sheetBottom);
    ctx.stroke();

    // 10. Outer outline of the continuous sheet (#555248)
    ctx.strokeStyle = GRID_OUTLINE;
    ctx.lineWidth = 1;
    ctx.strokeRect(sheetLeft + 0.5, sheetTop + 0.5, SHEET_W - 1, SHEET_H - 1);

    // 11. Live weaving shuttle (disappears when done)
    if (isWeaving && clampedWoven < MEMORY_TOTAL_HOURS) {
      const shuttleY = sheetTop + wovenPixelH;
      ctx.strokeStyle = SHUTTLE_LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sheetLeft, shuttleY + 0.5);
      ctx.lineTo(sheetRight, shuttleY + 0.5);
      ctx.stroke();

      ctx.fillStyle = INK_DARK;
      ctx.beginPath();
      ctx.moveTo(sheetLeft - 1, shuttleY + 0.5);
      ctx.lineTo(sheetLeft - 7, shuttleY - 3.5);
      ctx.lineTo(sheetLeft - 7, shuttleY + 4.5);
      ctx.closePath();
      ctx.fill();
    }

    // 12. Left axis day labels Mon to Sun, bold, centred on each 96px day band
    ctx.fillStyle = INK_DARK;
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const dayBandH = MEMORY_HOURS_PER_DAY * ROW_H; // 96px
    for (let d = 0; d < 7; d++) {
      ctx.fillText(MEMORY_DAYS[d], sheetLeft - 10, sheetTop + d * dayBandH + dayBandH / 2);
    }
  }, [
    data,
    blocks,
    orderedSignals,
    wovenRows,
    isWeaving,
    selectedBlockId,
    selectedBlock,
    traceColSet,
    isTraceActive,
    hoveredBlockId,
    savedVerdicts,
  ]);

  const mapPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scaleX = CANVAS_W / rect.width;
    const scaleY = CANVAS_H / rect.height;
    return {
      lx: (clientX - rect.left) * scaleX,
      ly: (clientY - rect.top) * scaleY,
      relX: clientX - rect.left,
      relY: clientY - rect.top,
      rectW: rect.width,
    };
  };

  const findBlockAtY = (ly: number): ClothBlockLayout | null => {
    const sheetY = ly - HEADER_TOP;
    if (sheetY < 0 || sheetY >= SHEET_H) return null;
    return blocks.find((b) => sheetY >= b.y && sheetY < b.y + b.height) ?? null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = mapPointer(e.clientX, e.clientY);
    if (!pt) return;
    const { lx, ly, relX, relY } = pt;

    const sheetLeft = AXIS_LEFT;
    const inferredX = sheetLeft + RECORDED_W;
    const shapedX = inferredX + INFERRED_W;
    const sheetRight = sheetLeft + SHEET_W;

    if (lx < sheetLeft || lx >= sheetRight || ly < HEADER_TOP || ly >= HEADER_TOP + SHEET_H) {
      setHoveredBlockId(null);
      setTooltip(null);
      return;
    }

    // Inferred or Shaped zone -> block hover
    if (lx >= inferredX) {
      const block = findBlockAtY(ly);
      if (block) {
        setHoveredBlockId(block.inference.id);
        setTooltip({
          x: relX,
          y: relY,
          text:
            lx >= shapedX
              ? `${block.shapedGroup}: ${block.inference.outcomes[0]?.[0] ?? block.title}`
              : `${block.title} (${block.evidenceTag})`,
        });
      } else {
        setHoveredBlockId(null);
        setTooltip(null);
      }
      return;
    }

    // Recorded zone -> signal + hour hover
    setHoveredBlockId(null);
    const hourIdx = Math.max(
      0,
      Math.min(MEMORY_TOTAL_HOURS - 1, Math.floor((ly - HEADER_TOP) / ROW_H)),
    );
    const groupIdx = Math.floor((lx - sheetLeft) / GROUP_W);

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
    if (!sig) {
      setTooltip(null);
      return;
    }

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
    setHoveredBlockId(null);
    setTooltip(null);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = mapPointer(e.clientX, e.clientY);
    if (!pt) return;
    const { lx, ly } = pt;

    const inferredX = AXIS_LEFT + RECORDED_W;
    const sheetRight = AXIS_LEFT + SHEET_W;

    if (lx >= inferredX && lx < sheetRight && ly >= HEADER_TOP && ly < HEADER_TOP + SHEET_H) {
      const block = findBlockAtY(ly);
      if (block) {
        onSelectBlock(block.inference.id);
      }
    }
  };

  return (
    <div className="w-full space-y-2">
      <div className="relative w-full max-w-[998px]">
        <canvas
          ref={canvasRef}
          data-testid="woven-cloth-canvas"
          data-woven-rows={wovenRows}
          data-is-weaving={isWeaving ? 'true' : 'false'}
          data-selected-block={selectedBlockId ?? ''}
          data-block-count={blocks.length}
          aria-label="Continuous woven cloth connecting Recorded signals, Inferred blocks, and Shaped floats"
          role="img"
          style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
          className="block w-full h-auto cursor-pointer select-none"
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClick={handleClick}
        />

        {/* Accessible hidden/sr-only button list so keyboard & screen-reader users can select any block */}
        <div className="sr-only" role="list" aria-label="Inferred blocks in the cloth">
          {blocks.map((b) => (
            <button
              key={b.inference.id}
              type="button"
              data-testid={`cloth-block-btn-${b.inference.id}`}
              onClick={() => onSelectBlock(b.inference.id)}
            >
              {b.title}
            </button>
          ))}
        </div>

        {tooltip && (
          <div
            role="status"
            style={{
              left: `${Math.max(12, Math.min(tooltip.x - 24, 680))}px`,
              top: `${Math.max(36, tooltip.y - 10)}px`,
            }}
            className="pointer-events-none absolute z-30 -translate-y-full max-w-[300px] border border-[#141414] bg-[#F0EEE8] px-2 py-1 text-[11px] leading-tight text-[#141414]"
          >
            {tooltip.text}
          </div>
        )}
      </div>

      {/* Trace caption under the cloth */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 min-h-[20px] text-[12px] leading-snug text-[#3A3832]">
        {selectedBlock ? (
          <>
            <p data-testid="trace-caption">
              Tracing: <span className="font-bold text-[#141414]">{selectedBlock.title}</span>. Its
              weft runs through the records that feed it.
            </p>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-[11.5px] text-[#141414] underline underline-offset-2 hover:font-bold shrink-0"
            >
              Show whole cloth
            </button>
          </>
        ) : (
          <p>Click any block in the Inferred zone to trace the records that feed it.</p>
        )}
      </div>
    </div>
  );
};

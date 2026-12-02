/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Whiteboard Pressure-Sensitive Ink Engine
 * - Captures genuine PointerEvent pressure (stylus / pressure-capable touch)
 * - Uses fixed constant pressure (0.5) for mouse inputs without fabricating fake variation
 * - Provides per-pen-type dynamic width, opacity, and calligraphic chisel-nib shaping
 */

import type { LineObj } from '../components/Whiteboard2';

export type InkToolType =
  | 'pen'
  | 'fountain_pen'
  | 'brush_pen'
  | 'calligraphy_pen'
  | 'pencil'
  | 'marker'
  | 'highlighter'
  | 'formula_pen';

export const INK_TOOL_SET = new Set<string>([
  'pen',
  'fountain_pen',
  'brush_pen',
  'calligraphy_pen',
  'pencil',
  'marker',
  'highlighter',
  'formula_pen',
]);

export function isInkTool(tool: string | undefined | null): tool is InkToolType {
  return Boolean(tool && INK_TOOL_SET.has(tool));
}

export const DEFAULT_MOUSE_PRESSURE = 0.5;

/**
 * Extracts normalized pointer pressure in [0.08, 1.0].
 * Mouse inputs intentionally return a constant baseline (0.5) with zero fake synthetic variation.
 */
export function normalizePointerPressure(nativeEvt: any): number {
  if (!nativeEvt) return DEFAULT_MOUSE_PRESSURE;
  const pointerType = String(nativeEvt.pointerType || '').toLowerCase();

  // Mouse devices or legacy MouseEvent: constant fallback unless mouse hardware truly reports buttons+pressure != 0.5
  if (pointerType === 'mouse' || (!pointerType && !nativeEvt.touches && typeof nativeEvt.pressure !== 'number')) {
    return DEFAULT_MOUSE_PRESSURE;
  }

  const rawPressure =
    typeof nativeEvt.pressure === 'number'
      ? nativeEvt.pressure
      : typeof nativeEvt.touches?.[0]?.force === 'number' && nativeEvt.touches[0].force > 0
      ? nativeEvt.touches[0].force
      : NaN;

  if (!Number.isFinite(rawPressure) || rawPressure <= 0) {
    return DEFAULT_MOUSE_PRESSURE;
  }

  // Some browsers send exact 0.5 when stationary/unsupported on pointerdown for mouse/generic touch
  return Math.max(0.08, Math.min(1.0, rawPressure));
}

/**
 * Smooths rapid stylus/touch pressure changes so stroke width transitions naturally without jitter.
 */
export function smoothPointerPressure(prevPressure: number | undefined, nextRawPressure: number): number {
  const prev = typeof prevPressure === 'number' && Number.isFinite(prevPressure) ? prevPressure : nextRawPressure;
  if (Math.abs(prev - nextRawPressure) < 0.002) return nextRawPressure;
  const blended = prev * 0.62 + nextRawPressure * 0.38;
  return Math.max(0.08, Math.min(1.0, Math.round(blended * 1000) / 1000));
}

export interface InkStyleProfile {
  minWidthFactor: number;
  maxWidthFactor: number;
  baseAlpha: number;
  pressureAlphaGain: number;
  nibAngleRad?: number;
  nibFlatten?: number;
}

export function getInkProfile(tool: string): InkStyleProfile {
  switch (tool) {
    case 'fountain_pen':
      return {
        minWidthFactor: 0.44,
        maxWidthFactor: 1.56,
        baseAlpha: 0.9,
        pressureAlphaGain: 0.1,
      };
    case 'brush_pen':
      return {
        minWidthFactor: 0.28,
        maxWidthFactor: 1.92,
        baseAlpha: 0.84,
        pressureAlphaGain: 0.16,
      };
    case 'calligraphy_pen':
      return {
        minWidthFactor: 0.42,
        maxWidthFactor: 1.55,
        baseAlpha: 0.94,
        pressureAlphaGain: 0.06,
        nibAngleRad: (38 * Math.PI) / 180,
        nibFlatten: 0.36,
      };
    case 'pencil':
      return {
        minWidthFactor: 0.62,
        maxWidthFactor: 1.24,
        baseAlpha: 0.42,
        pressureAlphaGain: 0.46,
      };
    case 'marker':
      return {
        minWidthFactor: 0.82,
        maxWidthFactor: 1.24,
        baseAlpha: 0.88,
        pressureAlphaGain: 0.12,
      };
    case 'highlighter':
      return {
        minWidthFactor: 0.88,
        maxWidthFactor: 1.18,
        baseAlpha: 0.3,
        pressureAlphaGain: 0.12,
      };
    case 'formula_pen':
      return {
        minWidthFactor: 0.72,
        maxWidthFactor: 1.3,
        baseAlpha: 0.95,
        pressureAlphaGain: 0.05,
      };
    case 'pen':
    default:
      return {
        minWidthFactor: 0.68,
        maxWidthFactor: 1.28,
        baseAlpha: 0.9,
        pressureAlphaGain: 0.1,
      };
  }
}

export function getInkBaseWidth(tool: string, brushSize: number): number {
  const safe = Math.max(1, Number(brushSize) || 4);
  if (tool === 'pencil') return Math.max(1.2, safe * 0.6);
  if (tool === 'marker') return safe * 2.1;
  if (tool === 'highlighter') return safe * 3.8;
  if (tool === 'brush_pen') return safe * 1.45;
  if (tool === 'calligraphy_pen') return safe * 1.35;
  if (tool === 'fountain_pen') return safe * 1.05;
  return safe;
}

export function parseColorWithAlpha(rawColor: string, opacityMul = 1): { strokeStyle: string; baseAlpha: number } {
  const s = String(rawColor || '#ffffff').trim();
  const clampedMul = Math.max(0.05, Math.min(1, opacityMul));
  if (s.startsWith('#') && s.length === 9) {
    const r = parseInt(s.slice(1, 3), 16) || 255;
    const g = parseInt(s.slice(3, 5), 16) || 255;
    const b = parseInt(s.slice(5, 7), 16) || 255;
    const hexAlpha = (parseInt(s.slice(7, 9), 16) || 255) / 255;
    return {
      strokeStyle: `rgb(${r}, ${g}, ${b})`,
      baseAlpha: Math.max(0.05, Math.min(1, hexAlpha * clampedMul)),
    };
  }
  return { strokeStyle: s, baseAlpha: clampedMul };
}

/**
 * Checks whether a line needs custom variable-width / variable-opacity canvas rendering
 * (either it carries real pressure samples, or is brush/fountain/calligraphy nib ink).
 */
export function shouldUsePressureRenderer(line: LineObj): boolean {
  if (!line || line.tool === 'eraser') return false;
  if (Array.isArray(line.pressures) && line.pressures.length > 0) {
    return true;
  }
  return line.tool === 'brush_pen' || line.tool === 'fountain_pen' || line.tool === 'calligraphy_pen';
}

/**
 * Custom Konva `sceneFunc` renderer for pressure-sensitive and stylistic strokes.
 * Draws smooth variable-width segments (plus single dots for 1-point taps) without gaps.
 */
export function renderPressureLineScene(ctx: any, shape: any, line: LineObj): void {
  const pts = line.points || [];
  if (pts.length < 2) return;

  const profile = getInkProfile(line.tool);
  const rawBaseWidth = Math.max(1, Number(line.brushSize) || 4);
  const pressures = Array.isArray(line.pressures) ? line.pressures : [];
  const { strokeStyle } = parseColorWithAlpha(line.color, 1);
  // Respect highlighter alpha embedded in hex if color had #RRGGBBAA
  const colorHasExplicitAlpha = typeof line.color === 'string' && line.color.trim().length === 9 && line.color.startsWith('#');
  const explicitAlpha = colorHasExplicitAlpha
    ? Math.max(0.12, (parseInt(line.color.trim().slice(7, 9), 16) || 255) / 255)
    : 1;

  const getP = (vertexIdx: number): number => {
    const val = pressures[vertexIdx];
    return typeof val === 'number' && Number.isFinite(val) ? Math.max(0.08, Math.min(1, val)) : DEFAULT_MOUSE_PRESSURE;
  };

  const widthFor = (p: number, dx = 1, dy = 0): number => {
    const factor = profile.minWidthFactor + p * (profile.maxWidthFactor - profile.minWidthFactor);
    let w = rawBaseWidth * factor;
    if (profile.nibAngleRad !== undefined && profile.nibFlatten !== undefined) {
      const segLen = Math.hypot(dx, dy);
      if (segLen > 0.05) {
        const strokeAngle = Math.atan2(dy, dx);
        const rel = Math.sin(strokeAngle - profile.nibAngleRad);
        const chiselScale = profile.nibFlatten + (1 - profile.nibFlatten) * Math.abs(rel);
        w *= chiselScale;
      }
    }
    return Math.max(0.75, w);
  };

  const alphaFor = (p: number): number => {
    const profileAlpha = Math.max(0.08, Math.min(1, profile.baseAlpha + p * profile.pressureAlphaGain));
    return Math.max(0.08, Math.min(1, colorHasExplicitAlpha ? explicitAlpha * (0.72 + 0.28 * p) : profileAlpha));
  };

  const nativeCtx: CanvasRenderingContext2D = (ctx && ctx._context) || ctx;
  nativeCtx.save();
  nativeCtx.strokeStyle = strokeStyle;
  nativeCtx.fillStyle = strokeStyle;
  nativeCtx.lineCap = 'round';
  nativeCtx.lineJoin = 'round';

  const vertexCount = Math.floor(pts.length / 2);

  // Single-point tap dot (or ultra-short 0.5px initial tap stub)
  if (vertexCount === 1 || (vertexCount === 2 && Math.hypot(pts[2] - pts[0], pts[3] - pts[1]) <= 1.2)) {
    const cx = vertexCount === 1 ? pts[0] : (pts[0] + pts[2]) * 0.5;
    const cy = vertexCount === 1 ? pts[1] : (pts[1] + pts[3]) * 0.5;
    const p0 = getP(0);
    const r = widthFor(p0) * 0.5;
    nativeCtx.globalAlpha = alphaFor(p0);
    nativeCtx.beginPath();
    nativeCtx.arc(cx, cy, r, 0, Math.PI * 2);
    nativeCtx.fill();
    nativeCtx.restore();
    // Register bounding hit shape with Konva
    if (ctx && typeof ctx.fillStrokeShape === 'function') {
      // Hit shape handled by hitStrokeWidth via Konva Line default _hitFunc
    }
    return;
  }

  // Smooth multi-segment variable-width rendering
  for (let i = 0; i < vertexCount - 1; i++) {
    const x1 = pts[i * 2];
    const y1 = pts[i * 2 + 1];
    const x2 = pts[(i + 1) * 2];
    const y2 = pts[(i + 1) * 2 + 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const p1 = getP(i);
    const p2 = getP(i + 1);
    const pMid = (p1 + p2) * 0.5;

    const segLen = Math.hypot(dx, dy);
    const deltaP = Math.abs(p2 - p1);

    if (deltaP > 0.08 && segLen > 4) {
      // Subdivide sharp pressure changes cleanly into micro-segments
      const subSteps = Math.min(5, Math.ceil(segLen / 5));
      for (let s = 0; s < subSteps; s++) {
        const tA = s / subSteps;
        const tB = (s + 1) / subSteps;
        const pSub = p1 + (p2 - p1) * ((tA + tB) * 0.5);
        nativeCtx.globalAlpha = alphaFor(pSub);
        nativeCtx.lineWidth = widthFor(pSub, dx, dy);
        nativeCtx.beginPath();
        nativeCtx.moveTo(x1 + dx * tA, y1 + dy * tA);
        nativeCtx.lineTo(x1 + dx * tB, y1 + dy * tB);
        nativeCtx.stroke();
      }
    } else {
      nativeCtx.globalAlpha = alphaFor(pMid);
      nativeCtx.lineWidth = widthFor(pMid, dx, dy);
      nativeCtx.beginPath();
      nativeCtx.moveTo(x1, y1);
      nativeCtx.lineTo(x2, y2);
      nativeCtx.stroke();
    }
  }

  nativeCtx.restore();
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Geometric Stroke Cutting & Collision Engine for StudentOS Whiteboard Erasers
 * Strictly implements analytical circle-segment intersection, geometric slicing,
 * tiny-fragment removal, and segment-distance collision.
 * Zero painting over. Zero fake black strokes. Zero 45px hardcodes.
 */

import { LineObj } from '../components/Whiteboard2';

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Calculates Euclidean distance between two 2D points
 */
export function distance(p1: Point2D, p2: Point2D): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Calculates minimum distance from a point C to a line segment P1 -> P2
 */
export function distanceToSegment(c: Point2D, p1: Point2D, p2: Point2D): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const lenSq = dx * dx + dy * dy;

  if (lenSq < 1e-9) {
    return distance(c, p1);
  }

  // Projection scalar t along segment [0, 1]
  const t = ((c.x - p1.x) * dx + (c.y - p1.y) * dy) / lenSq;
  const clampedT = Math.max(0, Math.min(1, t));

  const projX = p1.x + clampedT * dx;
  const projY = p1.y + clampedT * dy;

  return Math.hypot(c.x - projX, c.y - projY);
}

/**
 * Checks if an eraser circle (center C, radius R) intersects ANY segment of a stroke line
 */
export function doesCircleIntersectStroke(
  points: number[],
  cx: number,
  cy: number,
  radius: number
): boolean {
  if (!points || points.length < 2) return false;

  const center: Point2D = { x: cx, y: cy };

  // Single-point or degenerated stroke
  if (points.length === 2) {
    return distance(center, { x: points[0], y: points[1] }) <= radius;
  }

  for (let i = 0; i < points.length - 2; i += 2) {
    const p1: Point2D = { x: points[i], y: points[i + 1] };
    const p2: Point2D = { x: points[i + 2], y: points[i + 3] };

    if (distanceToSegment(center, p1, p2) <= radius) {
      return true;
    }
  }

  return false;
}

/**
 * Calculates the total length of a polyline given as [x0, y0, x1, y1, ...]
 */
export function calculatePolylineLength(points: number[]): number {
  let len = 0;
  for (let i = 0; i < points.length - 2; i += 2) {
    len += Math.hypot(points[i + 2] - points[i], points[i + 3] - points[i + 1]);
  }
  return len;
}

interface SegmentCutResult {
  hasCut: boolean;
  // Sub-intervals along t in [0, 1] that are OUTSIDE the circle
  outsideIntervals: [number, number][];
}

/**
 * Analytically intersects line segment P1 -> P2 with circle (center C, radius R).
 * Returns the portions of the segment (in parameter t ∈ [0, 1]) that lie OUTSIDE the circle.
 */
function cutSegmentWithCircle(
  p1: Point2D,
  p2: Point2D,
  c: Point2D,
  radius: number
): SegmentCutResult {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const fx = p1.x - c.x;
  const fy = p1.y - c.y;

  const a = dx * dx + dy * dy;
  const b = 2 * (fx * dx + fy * dy);
  const cCoeff = fx * fx + fy * fy - radius * radius;

  // Degenerate segment
  if (a < 1e-9) {
    const isInside = cCoeff <= 0;
    return {
      hasCut: isInside,
      outsideIntervals: isInside ? [] : [[0, 1]]
    };
  }

  const discriminant = b * b - 4 * a * cCoeff;

  // No intersection with the circle's boundary
  if (discriminant <= 0) {
    // Either the entire segment is inside or entirely outside
    const isInside = cCoeff < 0;
    return {
      hasCut: isInside,
      outsideIntervals: isInside ? [] : [[0, 1]]
    };
  }

  const sqrtDisc = Math.sqrt(discriminant);
  const t1 = (-b - sqrtDisc) / (2 * a);
  const t2 = (-b + sqrtDisc) / (2 * a);

  const tEntry = Math.min(t1, t2);
  const tExit = Math.max(t1, t2);

  // Portion inside the circle along segment t ∈ [0, 1]
  const inStart = Math.max(0, tEntry);
  const inEnd = Math.min(1, tExit);

  // If the inside interval is empty or inverted, the entire segment is outside
  if (inStart >= inEnd) {
    return {
      hasCut: false,
      outsideIntervals: [[0, 1]]
    };
  }

  // The inside interval is non-empty -> it is cut!
  const outsideIntervals: [number, number][] = [];

  if (inStart > 1e-4) {
    outsideIntervals.push([0, inStart]);
  }
  if (inEnd < 1 - 1e-4) {
    outsideIntervals.push([inEnd, 1]);
  }

  return {
    hasCut: true,
    outsideIntervals
  };
}

const MIN_PIECE_LENGTH_PX = 3.5; // Threshold to drop tiny dots, micro-lines and accidental fragments

/**
 * Slices or interpolates stroke pressures when a segment is cropped between [0..1] vertices.
 */
function interpolatePressuresForT(
  pressures: number[] | undefined,
  segIdx: number,
  t: number
): number | undefined {
  if (!Array.isArray(pressures) || pressures.length === 0) return undefined;
  const p1 = typeof pressures[segIdx] === 'number' ? pressures[segIdx] : (pressures[pressures.length - 1] ?? 0.5);
  const p2 = typeof pressures[segIdx + 1] === 'number' ? pressures[segIdx + 1] : p1;
  return Math.max(0.08, Math.min(1, p1 + (p2 - p1) * t));
}

/**
 * Computes world coordinates for a stroke that may carry translation/rotation/scale.
 */
function linePointsToWorld(line: LineObj): { worldPoints: number[]; hasTransform: boolean } {
  const pts = Array.isArray(line.points) ? line.points : [];
  const lx = Number((line as any).x) || 0;
  const ly = Number((line as any).y) || 0;
  const rot = Number(line.rotation) || 0;
  const sx = typeof line.scaleX === 'number' && line.scaleX !== 0 ? line.scaleX : 1;
  const sy = typeof line.scaleY === 'number' && line.scaleY !== 0 ? line.scaleY : 1;

  if (lx === 0 && ly === 0 && rot === 0 && sx === 1 && sy === 1) {
    return { worldPoints: pts, hasTransform: false };
  }
  const rad = (rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const out: number[] = [];
  for (let i = 0; i < pts.length - 1; i += 2) {
    const px = pts[i] * sx;
    const py = pts[i + 1] * sy;
    out.push(lx + px * cos - py * sin, ly + px * sin + py * cos);
  }
  return { worldPoints: out, hasTransform: true };
}

/**
 * Cuts a stroke with an eraser circle (cx, cy, radius).
 * Returns array of new line point arrays representing remaining pieces, plus sliced pressures if present.
 */
export function cutStrokeWithEraserCircle(
  originalPoints: number[],
  cx: number,
  cy: number,
  radius: number,
  originalPressures?: number[]
): { modified: boolean; remainingPieces: number[][]; remainingPressures?: number[][] } {
  if (!originalPoints || originalPoints.length < 4) {
    if (originalPoints && originalPoints.length === 2) {
      const isInside = Math.hypot(originalPoints[0] - cx, originalPoints[1] - cy) <= radius;
      return {
        modified: isInside,
        remainingPieces: isInside ? [] : [originalPoints],
        ...(originalPressures ? { remainingPressures: isInside ? [] : [originalPressures] } : {}),
      };
    }
    return {
      modified: false,
      remainingPieces: [originalPoints],
      ...(originalPressures ? { remainingPressures: [originalPressures] } : {}),
    };
  }

  const center: Point2D = { x: cx, y: cy };
  let intersectsAny = false;
  for (let i = 0; i < originalPoints.length - 2; i += 2) {
    const p1: Point2D = { x: originalPoints[i], y: originalPoints[i + 1] };
    const p2: Point2D = { x: originalPoints[i + 2], y: originalPoints[i + 3] };
    if (distanceToSegment(center, p1, p2) <= radius) {
      intersectsAny = true;
      break;
    }
  }

  if (!intersectsAny) {
    return {
      modified: false,
      remainingPieces: [originalPoints],
      ...(originalPressures ? { remainingPressures: [originalPressures] } : {}),
    };
  }

  const hasPressures = Array.isArray(originalPressures) && originalPressures.length > 0;
  const rawPieces: { pts: number[]; pressures: number[] }[] = [];
  let currentPts: number[] = [];
  let currentPressures: number[] = [];

  const startPoint = (p: Point2D, pr?: number) => {
    currentPts = [p.x, p.y];
    if (hasPressures) currentPressures = [pr ?? 0.5];
  };

  const appendPoint = (p: Point2D, pr?: number) => {
    if (currentPts.length >= 2) {
      const lastX = currentPts[currentPts.length - 2];
      const lastY = currentPts[currentPts.length - 1];
      if (Math.hypot(p.x - lastX, p.y - lastY) > 0.5) {
        currentPts.push(p.x, p.y);
        if (hasPressures) currentPressures.push(pr ?? 0.5);
      }
    } else {
      currentPts.push(p.x, p.y);
      if (hasPressures) currentPressures.push(pr ?? 0.5);
    }
  };

  const closeCurrentPiece = () => {
    if (currentPts.length >= 4) {
      rawPieces.push({ pts: [...currentPts], pressures: [...currentPressures] });
    }
    currentPts = [];
    currentPressures = [];
  };

  for (let i = 0; i < originalPoints.length - 2; i += 2) {
    const segIdx = i / 2;
    const p1: Point2D = { x: originalPoints[i], y: originalPoints[i + 1] };
    const p2: Point2D = { x: originalPoints[i + 2], y: originalPoints[i + 3] };

    const cut = cutSegmentWithCircle(p1, p2, center, radius);

    if (!cut.hasCut) {
      if (currentPts.length === 0) {
        startPoint(p1, interpolatePressuresForT(originalPressures, segIdx, 0));
      }
      appendPoint(p2, interpolatePressuresForT(originalPressures, segIdx, 1));
    } else {
      if (cut.outsideIntervals.length === 0) {
        closeCurrentPiece();
      } else {
        for (const [tStart, tEnd] of cut.outsideIntervals) {
          const ptA: Point2D = {
            x: p1.x + tStart * (p2.x - p1.x),
            y: p1.y + tStart * (p2.y - p1.y),
          };
          const ptB: Point2D = {
            x: p1.x + tEnd * (p2.x - p1.x),
            y: p1.y + tEnd * (p2.y - p1.y),
          };
          const prA = interpolatePressuresForT(originalPressures, segIdx, tStart);
          const prB = interpolatePressuresForT(originalPressures, segIdx, tEnd);

          if (tStart === 0 && currentPts.length > 0) {
            appendPoint(ptB, prB);
            if (tEnd < 1) closeCurrentPiece();
          } else {
            closeCurrentPiece();
            startPoint(ptA, prA);
            appendPoint(ptB, prB);
            if (tEnd < 1) closeCurrentPiece();
          }
        }
      }
    }
  }

  closeCurrentPiece();

  const filtered = rawPieces.filter(
    (piece) => piece.pts.length >= 4 && calculatePolylineLength(piece.pts) >= MIN_PIECE_LENGTH_PX
  );

  return {
    modified: true,
    remainingPieces: filtered.map((p) => p.pts),
    ...(hasPressures ? { remainingPressures: filtered.map((p) => p.pressures) } : {}),
  };
}

/**
 * Applies Stroke Eraser cut across an entire array of slide lines.
 */
export function applyStrokeEraserToLines(
  lines: LineObj[],
  cx: number,
  cy: number,
  brushSize: number
): { updatedLines: LineObj[]; hasModified: boolean } {
  const radius = Math.max(4, Number(brushSize) || 20);
  let hasModified = false;
  const newLines: LineObj[] = [];

  for (const line of lines) {
    if (line.tool === 'eraser') {
      hasModified = true;
      continue;
    }

    const { worldPoints, hasTransform } = linePointsToWorld(line);
    const avgScale = hasTransform
      ? (Math.abs(line.scaleX || 1) + Math.abs(line.scaleY || 1)) * 0.5
      : 1;

    const cutResult = cutStrokeWithEraserCircle(worldPoints, cx, cy, radius, line.pressures);

    if (!cutResult.modified) {
      newLines.push(line);
    } else {
      hasModified = true;
      for (let pIdx = 0; pIdx < cutResult.remainingPieces.length; pIdx++) {
        const piecePts = cutResult.remainingPieces[pIdx];
        const piecePressures = cutResult.remainingPressures?.[pIdx];
        newLines.push({
          ...line,
          id: `${line.id}_cut_${pIdx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          points: piecePts,
          ...(hasTransform
            ? {
                x: 0,
                y: 0,
                scaleX: 1,
                scaleY: 1,
                rotation: 0,
                brushSize: Math.max(1, (line.brushSize || 4) * avgScale),
              }
            : {}),
          ...(piecePressures ? { pressures: piecePressures } : {}),
        });
      }
    }
  }

  return {
    updatedLines: newLines,
    hasModified,
  };
}

/**
 * Computes segment-to-segment distance and parameter t along segment A (p1->p2)
 */
export function segmentToSegmentMinDistance(
  p1: Point2D,
  p2: Point2D,
  q1: Point2D,
  q2: Point2D
): { dist: number; tA: number } {
  const ux = p2.x - p1.x;
  const uy = p2.y - p1.y;
  const vx = q2.x - q1.x;
  const vy = q2.y - q1.y;
  const wx = p1.x - q1.x;
  const wy = p1.y - q1.y;

  const a = ux * ux + uy * uy;
  const b = ux * vx + uy * vy;
  const c = vx * vx + vy * vy;
  const d = ux * wx + uy * wy;
  const e = vx * wx + vy * wy;
  const D = a * c - b * b;

  let sc: number;
  let sN: number;
  let sD = D;
  let tc: number;
  let tN: number;
  let tD = D;

  if (D < 1e-8) {
    sN = 0.0;
    sD = 1.0;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0.0) {
      sN = 0.0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }

  if (tN < 0.0) {
    tN = 0.0;
    if (-d < 0.0) sN = 0.0;
    else if (-d > a) sN = sD;
    else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0.0) sN = 0;
    else if (-d + b > a) sN = sD;
    else {
      sN = -d + b;
      sD = a;
    }
  }

  sc = Math.abs(sN) < 1e-8 ? 0.0 : sN / sD;
  tc = Math.abs(tN) < 1e-8 ? 0.0 : tN / tD;

  const dPx = wx + sc * ux - tc * vx;
  const dPy = wy + sc * uy - tc * vy;
  return { dist: Math.hypot(dPx, dPy), tA: sc };
}

export function doesRayPolylineIntersectStroke(
  strokePoints: number[],
  rayPoints: number[],
  tolerancePx: number = 14
): boolean {
  if (!strokePoints || strokePoints.length < 2 || !rayPoints || rayPoints.length < 2) return false;
  const tol = Math.max(4, tolerancePx);

  if (strokePoints.length === 2) {
    const pt: Point2D = { x: strokePoints[0], y: strokePoints[1] };
    if (rayPoints.length === 2) return distance(pt, { x: rayPoints[0], y: rayPoints[1] }) <= tol;
    for (let j = 0; j < rayPoints.length - 2; j += 2) {
      if (distanceToSegment(pt, { x: rayPoints[j], y: rayPoints[j + 1] }, { x: rayPoints[j + 2], y: rayPoints[j + 3] }) <= tol) {
        return true;
      }
    }
    return false;
  }

  if (rayPoints.length === 2) {
    return doesCircleIntersectStroke(strokePoints, rayPoints[0], rayPoints[1], tol);
  }

  for (let i = 0; i < strokePoints.length - 2; i += 2) {
    const p1: Point2D = { x: strokePoints[i], y: strokePoints[i + 1] };
    const p2: Point2D = { x: strokePoints[i + 2], y: strokePoints[i + 3] };
    for (let j = 0; j < rayPoints.length - 2; j += 2) {
      const q1: Point2D = { x: rayPoints[j], y: rayPoints[j + 1] };
      const q2: Point2D = { x: rayPoints[j + 2], y: rayPoints[j + 3] };
      const { dist } = segmentToSegmentMinDistance(p1, p2, q1, q2);
      if (dist <= tol) return true;
    }
  }
  return false;
}

export function applyRayAreaEraserToLines(
  lines: LineObj[],
  rayPoints: number[],
  brushSize: number = 16
): { updatedLines: LineObj[]; hasModified: boolean } {
  if (!rayPoints || rayPoints.length < 2) {
    return { updatedLines: lines, hasModified: false };
  }

  const tol = Math.max(6, Number(brushSize) || 16);
  let workingLines = lines;
  let anyModified = false;

  const samplePoints: Point2D[] = [];
  if (rayPoints.length === 2) {
    samplePoints.push({ x: rayPoints[0], y: rayPoints[1] });
  } else {
    const stepLen = Math.max(4, tol * 0.6);
    for (let i = 0; i < rayPoints.length - 2; i += 2) {
      const x1 = rayPoints[i];
      const y1 = rayPoints[i + 1];
      const x2 = rayPoints[i + 2];
      const y2 = rayPoints[i + 3];
      const segLen = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(segLen / stepLen));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        samplePoints.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
      }
    }
  }

  for (const pt of samplePoints) {
    const res = applyStrokeEraserToLines(workingLines, pt.x, pt.y, tol);
    if (res.hasModified) {
      anyModified = true;
      workingLines = res.updatedLines;
    }
  }

  return {
    updatedLines: workingLines,
    hasModified: anyModified,
  };
}

export function doesRayPolylineIntersectShapeBounds(
  bounds: { x: number; y: number; width: number; height: number },
  rayPoints: number[],
  tolerancePx: number = 10,
  shapePoints?: number[]
): boolean {
  if (!rayPoints || rayPoints.length < 2) return false;
  if (shapePoints && shapePoints.length >= 4) {
    if (doesRayPolylineIntersectStroke(shapePoints, rayPoints, tolerancePx)) return true;
  }

  const tol = Math.max(4, tolerancePx);
  const minX = bounds.x - tol;
  const minY = bounds.y - tol;
  const maxX = bounds.x + Math.max(4, bounds.width) + tol;
  const maxY = bounds.y + Math.max(4, bounds.height) + tol;

  if (rayPoints.length === 2) {
    const rx = rayPoints[0];
    const ry = rayPoints[1];
    return rx >= minX && rx <= maxX && ry >= minY && ry <= maxY;
  }

  const boxSegments: [Point2D, Point2D][] = [
    [{ x: minX, y: minY }, { x: maxX, y: minY }],
    [{ x: maxX, y: minY }, { x: maxX, y: maxY }],
    [{ x: maxX, y: maxY }, { x: minX, y: maxY }],
    [{ x: minX, y: maxY }, { x: minX, y: minY }],
  ];

  for (let i = 0; i < rayPoints.length - 2; i += 2) {
    const q1: Point2D = { x: rayPoints[i], y: rayPoints[i + 1] };
    const q2: Point2D = { x: rayPoints[i + 2], y: rayPoints[i + 3] };

    if (
      (q1.x >= minX && q1.x <= maxX && q1.y >= minY && q1.y <= maxY) ||
      (q2.x >= minX && q2.x <= maxX && q2.y >= minY && q2.y <= maxY)
    ) {
      return true;
    }

    for (const [b1, b2] of boxSegments) {
      const { dist } = segmentToSegmentMinDistance(q1, q2, b1, b2);
      if (dist <= 1) return true;
    }
  }
  return false;
}

/**
 * Analytical intersection of two 2D line segments p1->p2 and q1->q2
 */
export function lineSegmentIntersection(
  p1: Point2D,
  p2: Point2D,
  q1: Point2D,
  q2: Point2D
): { intersects: boolean; point?: Point2D; tP?: number; tQ?: number } {
  const dx1 = p2.x - p1.x;
  const dy1 = p2.y - p1.y;
  const dx2 = q2.x - q1.x;
  const dy2 = q2.y - q1.y;

  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-9) return { intersects: false };

  const s = ((p1.x - q1.x) * dy2 - (p1.y - q1.y) * dx2) / denom;
  const t = ((p1.x - q1.x) * dy1 - (p1.y - q1.y) * dx1) / denom;

  if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
    return {
      intersects: true,
      point: { x: p1.x + s * dx1, y: p1.y + s * dy1 },
      tP: s,
      tQ: t,
    };
  }
  return { intersects: false };
}

/**
 * Tests whether a point lies inside a 2D closed polygon using even-odd ray casting.
 * Naturally supports multi-lobe and figure-8 self-intersecting polygons (even-odd parity fill rule).
 */
export function isPointInPolygon(p: Point2D, polygon: Point2D[]): boolean {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  const n = polygon.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function getPolygonExtent(pts: Point2D[]): number {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return Math.hypot(maxX - minX, maxY - minY);
}

/**
 * Detects whether a continuous lasso ray forms a closed region, including self-intersecting
 * figure-8 loops (where multiple lobes exist) using full continuous path closure under even-odd parity.
 * Does NOT discard earlier lobes on intermediate figure-8 crossings, and rejects unclosed scribbles.
 */
export function detectLassoLoop(
  rawPoints: number[],
  closeTolerancePx = 42
): { isClosed: boolean; polygon: Point2D[] | null; loopStartIdx?: number } {
  if (!rawPoints || rawPoints.length < 8) {
    return { isClosed: false, polygon: null };
  }

  const pts: Point2D[] = [];
  for (let i = 0; i < rawPoints.length - 1; i += 2) {
    const x = rawPoints[i];
    const y = rawPoints[i + 1];
    if (pts.length === 0 || Math.hypot(x - pts[pts.length - 1].x, y - pts[pts.length - 1].y) > 0.5) {
      pts.push({ x, y });
    }
  }

  const total = pts.length;
  if (total < 4 || getPolygonExtent(pts) < 14) {
    return { isClosed: false, polygon: null };
  }

  const firstPt = pts[0];
  const lastPt = pts[total - 1];
  const effectiveTol = Math.max(28, closeTolerancePx);

  // 1. Proximity return to start point: closes FULL continuous path (preserving all figure-8 lobes!)
  const distToStart = distance(lastPt, firstPt);
  if (distToStart <= effectiveTol && total >= 6) {
    const poly = [...pts, { x: firstPt.x, y: firstPt.y }];
    return { isClosed: true, polygon: poly, loopStartIdx: 0 };
  }

  // 2. Scan self-intersections along the stroke.
  // Pick the EARLIEST earlier segment i crossed by a later non-adjacent segment j near/after loop completion
  // so that if a user drew a figure-8 and closed back near the stem/second crossing, ALL enclosed lobes stay intact!
  const intersections: Array<{ earlierIdx: number; laterIdx: number; point: Point2D }> = [];
  for (let j = total - 2; j >= 2; j--) {
    const q1 = pts[j];
    const q2 = pts[j + 1];
    for (let i = 0; i <= j - 2; i++) {
      const hit = lineSegmentIntersection(pts[i], pts[i + 1], q1, q2);
      if (hit.intersects && hit.point) {
        intersections.push({ earlierIdx: i, laterIdx: j, point: hit.point });
      }
    }
  }

  if (intersections.length > 0) {
    // Prefer the closure involving the latest stroke tail (largest laterIdx) back to the earliest matching start index,
    // OR if >= 2 crossings exist (true figure-8!), see if start & end can bridge cleanly if within generous figure-8 proximity (75px)
    if (intersections.length >= 2 && distToStart <= Math.max(effectiveTol * 1.65, 76)) {
      const poly = [...pts, { x: firstPt.x, y: firstPt.y }];
      return { isClosed: true, polygon: poly, loopStartIdx: 0 };
    }

    // Otherwise check crossings near the end of the path (stem closure of a loop or full figure-8 back to stem)
    const latestCrossing = intersections[0]; // intersections pushed in descending laterIdx
    const spanFromCrossingToEnd = pts.length - 1 - latestCrossing.laterIdx;

    if (spanFromCrossingToEnd <= Math.max(6, Math.floor(total * 0.25))) {
      // Find the earliest earlierIdx that crossed near the end so intermediate lobes aren't clipped off
      const nearEndHits = intersections.filter((h) => pts.length - 1 - h.laterIdx <= Math.max(6, Math.floor(total * 0.25)));
      const best = nearEndHits.reduce((acc, cur) => (cur.earlierIdx < acc.earlierIdx ? cur : acc), latestCrossing);
      const loopPoly: Point2D[] = [
        best.point,
        ...pts.slice(best.earlierIdx + 1, best.laterIdx + 1),
        best.point,
      ];
      if (loopPoly.length >= 4 && getPolygonExtent(loopPoly) >= 14) {
        return { isClosed: true, polygon: loopPoly, loopStartIdx: best.earlierIdx };
      }
    }
  }

  // Open stroke / unclosed figure-8 stem that didn't close back -> do not erase
  return { isClosed: false, polygon: null };
}

/**
 * Cuts a line stroke with a closed polygon lasso using even-odd parity.
 * Drops stroke segments inside enclosed regions and splits crossing strokes while preserving pressures.
 */
export function cutStrokeWithLassoPolygon(
  strokePoints: number[],
  polygon: Point2D[],
  originalPressures?: number[]
): { modified: boolean; remainingPieces: number[][]; remainingPressures?: number[][] } {
  if (!strokePoints || strokePoints.length < 2 || !polygon || polygon.length < 3) {
    return {
      modified: false,
      remainingPieces: [strokePoints],
      ...(originalPressures ? { remainingPressures: [originalPressures] } : {}),
    };
  }

  if (strokePoints.length === 2) {
    const isInside = isPointInPolygon({ x: strokePoints[0], y: strokePoints[1] }, polygon);
    return {
      modified: isInside,
      remainingPieces: isInside ? [] : [strokePoints],
      ...(originalPressures ? { remainingPressures: isInside ? [] : [originalPressures] } : {}),
    };
  }

  const polyEdges: [Point2D, Point2D][] = [];
  for (let i = 0; i < polygon.length - 1; i++) {
    polyEdges.push([polygon[i], polygon[i + 1]]);
  }
  const firstV = polygon[0];
  const lastV = polygon[polygon.length - 1];
  if (Math.hypot(firstV.x - lastV.x, firstV.y - lastV.y) > 0.5) {
    polyEdges.push([lastV, firstV]);
  }

  const hasPressures = Array.isArray(originalPressures) && originalPressures.length > 0;
  let anyModified = false;
  const remainingPieces: { pts: number[]; pressures: number[] }[] = [];
  let currentPts: number[] = [];
  let currentPressures: number[] = [];

  const startPiece = (pt: Point2D, pr?: number) => {
    currentPts = [pt.x, pt.y];
    if (hasPressures) currentPressures = [pr ?? 0.5];
  };

  const appendToPiece = (pt: Point2D, pr?: number) => {
    if (currentPts.length >= 2) {
      const lx = currentPts[currentPts.length - 2];
      const ly = currentPts[currentPts.length - 1];
      if (Math.hypot(pt.x - lx, pt.y - ly) > 0.5) {
        currentPts.push(pt.x, pt.y);
        if (hasPressures) currentPressures.push(pr ?? 0.5);
      }
    } else {
      currentPts.push(pt.x, pt.y);
      if (hasPressures) currentPressures.push(pr ?? 0.5);
    }
  };

  const finishPiece = () => {
    if (currentPts.length >= 4) {
      remainingPieces.push({ pts: [...currentPts], pressures: [...currentPressures] });
    }
    currentPts = [];
    currentPressures = [];
  };

  for (let i = 0; i < strokePoints.length - 2; i += 2) {
    const segIdx = i / 2;
    const s1: Point2D = { x: strokePoints[i], y: strokePoints[i + 1] };
    const s2: Point2D = { x: strokePoints[i + 2], y: strokePoints[i + 3] };

    const tValues: number[] = [0, 1];
    for (const [e1, e2] of polyEdges) {
      const hit = lineSegmentIntersection(s1, s2, e1, e2);
      if (hit.intersects && typeof hit.tP === 'number' && hit.tP > 1e-4 && hit.tP < 1 - 1e-4) {
        tValues.push(hit.tP);
      }
    }

    tValues.sort((a, b) => a - b);
    const cleanT: number[] = [];
    for (const t of tValues) {
      if (cleanT.length === 0 || Math.abs(t - cleanT[cleanT.length - 1]) > 1e-4) {
        cleanT.push(t);
      }
    }

    for (let j = 0; j < cleanT.length - 1; j++) {
      const tA = cleanT[j];
      const tB = cleanT[j + 1];
      const tMid = (tA + tB) * 0.5;
      const midPt: Point2D = {
        x: s1.x + tMid * (s2.x - s1.x),
        y: s1.y + tMid * (s2.y - s1.y),
      };

      const isInside = isPointInPolygon(midPt, polygon);
      if (isInside) {
        anyModified = true;
        finishPiece();
      } else {
        const ptA: Point2D = {
          x: s1.x + tA * (s2.x - s1.x),
          y: s1.y + tA * (s2.y - s1.y),
        };
        const ptB: Point2D = {
          x: s1.x + tB * (s2.x - s1.x),
          y: s1.y + tB * (s2.y - s1.y),
        };
        const prA = interpolatePressuresForT(originalPressures, segIdx, tA);
        const prB = interpolatePressuresForT(originalPressures, segIdx, tB);

        if (currentPts.length === 0) {
          startPiece(ptA, prA);
        }
        appendToPiece(ptB, prB);
      }
    }
  }

  finishPiece();

  const minPieceLen = 4;
  const filtered = remainingPieces.filter(
    (p) => p.pts.length >= 4 && calculatePolylineLength(p.pts) >= minPieceLen
  );

  return {
    modified: anyModified || filtered.length === 0,
    remainingPieces: filtered.map((p) => p.pts),
    ...(hasPressures ? { remainingPressures: filtered.map((p) => p.pressures) } : {}),
  };
}

/**
 * Applies Closed-Loop Lasso Eraser to slide lines (transform-aware and pressure-preserving).
 */
export function applyClosedLoopLassoEraserToLines(
  lines: LineObj[],
  polygon: Point2D[]
): { updatedLines: LineObj[]; hasModified: boolean } {
  if (!lines || lines.length === 0 || !polygon || polygon.length < 3) {
    return { updatedLines: lines, hasModified: false };
  }

  let hasModified = false;
  const newLines: LineObj[] = [];

  for (const line of lines) {
    if (line.tool === 'eraser') {
      hasModified = true;
      continue;
    }

    const { worldPoints, hasTransform } = linePointsToWorld(line);
    const avgScale = hasTransform
      ? (Math.abs(line.scaleX || 1) + Math.abs(line.scaleY || 1)) * 0.5
      : 1;

    const cut = cutStrokeWithLassoPolygon(worldPoints, polygon, line.pressures);
    if (!cut.modified) {
      newLines.push(line);
    } else {
      hasModified = true;
      cut.remainingPieces.forEach((pts, pIdx) => {
        const piecePressures = cut.remainingPressures?.[pIdx];
        newLines.push({
          ...line,
          id: `${line.id}_lasso_${pIdx}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          points: pts,
          ...(hasTransform
            ? {
                x: 0,
                y: 0,
                scaleX: 1,
                scaleY: 1,
                rotation: 0,
                brushSize: Math.max(1, (line.brushSize || 4) * avgScale),
              }
            : {}),
          ...(piecePressures ? { pressures: piecePressures } : {}),
        });
      });
    }
  }

  return { updatedLines: newLines, hasModified };
}



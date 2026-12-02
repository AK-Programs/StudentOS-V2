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

  const s = ((q1.x - p1.x) * dy2 - (q1.y - p1.y) * dx2) / denom;
  const t = ((q1.x - p1.x) * dy1 - (q1.y - p1.y) * dx1) / denom;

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

function getPolygonBBoxArea(pts: Point2D[]): number {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return Math.max(0, maxX - minX) * Math.max(0, maxY - minY);
}

function closestPointOnSegment2D(p: Point2D, a: Point2D, b: Point2D): { point: Point2D; dist: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    return { point: { x: a.x, y: a.y }, dist: distance(p, a), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const proj = { x: a.x + t * dx, y: a.y + t * dy };
  return { point: proj, dist: distance(p, proj), t };
}

function isValidLoopPolygon(poly: Point2D[]): boolean {
  if (!poly || poly.length < 4) return false;
  if (getPolygonExtent(poly) < 14) return false;
  if (getPolygonBBoxArea(poly) < 160) return false;
  return true;
}

/**
 * Tests whether a point lies inside any of the closed lasso polygons (even-odd per polygon).
 */
export function isPointInLassoPolygons(p: Point2D, polygonOrPolygons: Point2D[] | Point2D[][]): boolean {
  if (!polygonOrPolygons || polygonOrPolygons.length === 0) return false;
  if (Array.isArray(polygonOrPolygons[0])) {
    for (const poly of polygonOrPolygons as Point2D[][]) {
      if (isPointInPolygon(p, poly)) return true;
    }
    return false;
  }
  return isPointInPolygon(p, polygonOrPolygons as Point2D[]);
}

/**
 * Detects whether a continuous lasso ray forms a closed region by:
 * 1) Returning near the start point (preserving multi-lobe figure-8 loops),
 * 2) Self-intersecting ANY earlier point/segment along the drawn path (trimming lead-in/trailing stems), or
 * 3) Stopping within close proximity of ANY earlier point/segment along the already-drawn path.
 * Supports multi-crossing figure-8 / chained loops under even-odd parity and rejects unclosed scribbles.
 */
export function detectLassoLoop(
  rawPoints: number[],
  closeTolerancePx = 42
): { isClosed: boolean; polygon: Point2D[] | null; polygons?: Point2D[][]; loopStartIdx?: number } {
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

  const cumLen: number[] = [0];
  for (let i = 1; i < total; i++) {
    cumLen.push(cumLen[i - 1] + distance(pts[i - 1], pts[i]));
  }
  if (cumLen[total - 1] < 36) {
    return { isClosed: false, polygon: null };
  }

  const firstPt = pts[0];
  const lastPt = pts[total - 1];
  const effectiveTol = Math.max(28, closeTolerancePx);
  const segSnapTol = Math.max(24, Math.min(40, effectiveTol * 0.78));

  // Collect all valid self-intersections along the path
  const intersections: Array<{ earlierIdx: number; laterIdx: number; tEarlier: number; tLater: number; point: Point2D }> = [];
  for (let j = total - 2; j >= 2; j--) {
    const q1 = pts[j];
    const q2 = pts[j + 1];
    for (let i = 0; i <= j - 2; i++) {
      // Skip near-adjacent noise (consecutive vertices intersecting due to zero-length micro-jitter)
      if (j === i + 2 && distance(pts[i + 1], pts[j]) < 1.5) continue;
      const hit = lineSegmentIntersection(pts[i], pts[i + 1], q1, q2);
      if (hit.intersects && hit.point) {
        intersections.push({
          earlierIdx: i,
          laterIdx: j,
          tEarlier: hit.tP ?? 0,
          tLater: hit.tQ ?? 0,
          point: hit.point,
        });
      }
    }
  }

  // 1. Proximity return directly to start point (closes full continuous path & figure-8 returning to start)
  const distToStart = distance(lastPt, firstPt);
  if (distToStart <= effectiveTol && total >= 6) {
    // Only use single-polygon start closure when path has <= 1 crossing (standard / bowtie figure-8)
    if (intersections.length <= 1) {
      const poly = [...pts, { x: firstPt.x, y: firstPt.y }];
      if (isValidLoopPolygon(poly)) {
        return { isClosed: true, polygon: poly, polygons: [poly], loopStartIdx: 0 };
      }
    }
  }

  // 2. Self-intersection closure against ANY earlier segment along the drawn path
  if (intersections.length > 0) {
    const validLoops: Array<{
      earlierIdx: number;
      laterIdx: number;
      point: Point2D;
      poly: Point2D[];
      span: number;
    }> = [];

    for (const hit of intersections) {
      const arcSpan = cumLen[hit.laterIdx] - cumLen[hit.earlierIdx];
      if (arcSpan < 28) continue;
      const loopPoly: Point2D[] = [
        hit.point,
        ...pts.slice(hit.earlierIdx + 1, hit.laterIdx + 1),
        hit.point,
      ];
      if (isValidLoopPolygon(loopPoly)) {
        validLoops.push({
          earlierIdx: hit.earlierIdx,
          laterIdx: hit.laterIdx,
          point: hit.point,
          poly: loopPoly,
          span: hit.laterIdx - hit.earlierIdx,
        });
      }
    }

    // Build clean chord-boundary lobes between consecutive crossings along the later trajectory
    // so a second lobe exiting and re-entering an earlier lobe never cancels out in the overlap zone.
    const sortedByLater = [...intersections].sort(
      (a, b) => a.laterIdx - b.laterIdx || a.tLater - b.tLater
    );
    const chordPolys: Point2D[][] = [];
    for (let k = 0; k < sortedByLater.length - 1; k++) {
      const h1 = sortedByLater[k];
      const h2 = sortedByLater[k + 1];
      const outArc = cumLen[h2.laterIdx] - cumLen[h1.laterIdx];
      if (outArc < 28) continue;

      const boundaryBridge: Point2D[] = [];
      if (h2.earlierIdx > h1.earlierIdx) {
        for (let bi = h2.earlierIdx; bi >= h1.earlierIdx + 1; bi--) {
          boundaryBridge.push(pts[bi]);
        }
      } else if (h1.earlierIdx > h2.earlierIdx) {
        for (let bi = h2.earlierIdx + 1; bi <= h1.earlierIdx; bi++) {
          boundaryBridge.push(pts[bi]);
        }
      }
      const chordPoly: Point2D[] = [
        h1.point,
        ...pts.slice(h1.laterIdx + 1, h2.laterIdx + 1),
        h2.point,
        ...boundaryBridge,
        h1.point,
      ];
      if (isValidLoopPolygon(chordPoly)) {
        chordPolys.push(chordPoly);
      }
    }

    if (validLoops.length > 0 || chordPolys.length > 0) {
      // Pick smallest-span base cycles first so nested self-overlapping lobes aren't merged into cancelling loops
      const sortedMinimal = [...validLoops].sort((a, b) => a.span - b.span || a.earlierIdx - b.earlierIdx);
      const selectedPolys: Point2D[][] = [];
      const coveredIntervals: Array<{ start: number; end: number }> = [];

      const centroidOf = (poly: Point2D[]): Point2D => {
        let sx = 0;
        let sy = 0;
        const n = poly.length > 1 && distance(poly[0], poly[poly.length - 1]) < 1 ? poly.length - 1 : poly.length;
        for (let pi = 0; pi < n; pi++) {
          sx += poly[pi].x;
          sy += poly[pi].y;
        }
        return { x: sx / Math.max(1, n), y: sy / Math.max(1, n) };
      };

      const isSamePolygonRegion = (a: Point2D[], b: Point2D[]) => {
        const ca = centroidOf(a);
        const cb = centroidOf(b);
        return distance(ca, cb) < 16 && Math.abs(getPolygonBBoxArea(a) - getPolygonBBoxArea(b)) < 400;
      };

      for (const candidate of sortedMinimal) {
        const wrapsExisting = coveredIntervals.some(
          (iv) => candidate.earlierIdx <= iv.start && candidate.laterIdx >= iv.end
        );
        if (wrapsExisting && chordPolys.length > 0) continue;

        const isDuplicate = selectedPolys.some((existing) => isSamePolygonRegion(existing, candidate.poly));
        if (!isDuplicate) {
          selectedPolys.push(candidate.poly);
          coveredIntervals.push({ start: candidate.earlierIdx, end: candidate.laterIdx });
        }
      }

      for (const cp of chordPolys) {
        const isDuplicate = selectedPolys.some((existing) => isSamePolygonRegion(existing, cp));
        if (!isDuplicate) {
          selectedPolys.push(cp);
        }
      }

      if (selectedPolys.length === 0 && validLoops.length > 0) {
        selectedPolys.push(validLoops[0].poly);
      }

      // Check if trailing tail ALSO snapped back to an earlier point after the last crossing
      let bestTailSnap: { earlierIdx: number; point: Point2D; dist: number } | null = null;
      const latestIntersectionIdx = sortedByLater[sortedByLater.length - 1].laterIdx;
      if (total - 1 - latestIntersectionIdx >= 3) {
        for (let i = 0; i <= latestIntersectionIdx; i++) {
          const arcFromSnap = cumLen[total - 1] - cumLen[i + 1];
          if (arcFromSnap < 40) continue;
          const proj = closestPointOnSegment2D(lastPt, pts[i], pts[i + 1]);
          if (proj.dist <= segSnapTol && (!bestTailSnap || proj.dist < bestTailSnap.dist)) {
            bestTailSnap = { earlierIdx: i, point: proj.point, dist: proj.dist };
          }
        }
        if (bestTailSnap) {
          const snapPoly: Point2D[] = [bestTailSnap.point, ...pts.slice(bestTailSnap.earlierIdx + 1), bestTailSnap.point];
          if (isValidLoopPolygon(snapPoly) && !chordPolys.length) {
            selectedPolys.push(snapPoly);
          }
        }
      }

      const primaryPoly = selectedPolys[0];
      const earliestIdx = validLoops.reduce((m, l) => Math.min(m, l.earlierIdx), 0);
      return {
        isClosed: true,
        polygon: primaryPoly,
        polygons: selectedPolys,
        loopStartIdx: earliestIdx,
      };
    }
  }

  // 4. Tail proximity closure onto ANY earlier point/segment along the drawn path (no overshoot needed!)
  let bestSegSnap: { earlierIdx: number; point: Point2D; dist: number; poly: Point2D[] } | null = null;
  for (let i = 0; i <= total - 4; i++) {
    const arcLenFromSeg = cumLen[total - 1] - cumLen[i + 1];
    if (arcLenFromSeg < 42) continue;

    const proj = closestPointOnSegment2D(lastPt, pts[i], pts[i + 1]);
    if (proj.dist <= segSnapTol) {
      const candidatePoly: Point2D[] = [proj.point, ...pts.slice(i + 1), proj.point];
      if (isValidLoopPolygon(candidatePoly)) {
        // Prefer closest distance, breaking ties in favor of earlier segment (larger enclosed region)
        if (
          !bestSegSnap ||
          proj.dist < bestSegSnap.dist - 2 ||
          (Math.abs(proj.dist - bestSegSnap.dist) <= 2 && i < bestSegSnap.earlierIdx)
        ) {
          bestSegSnap = { earlierIdx: i, point: proj.point, dist: proj.dist, poly: candidatePoly };
        }
      }
    }
  }

  if (bestSegSnap) {
    return {
      isClosed: true,
      polygon: bestSegSnap.poly,
      polygons: [bestSegSnap.poly],
      loopStartIdx: bestSegSnap.earlierIdx,
    };
  }

  // Open stroke / unclosed curve -> do not erase
  return { isClosed: false, polygon: null };
}

/**
 * Cuts a line stroke with one or more closed lasso polygons using even-odd parity.
 * Drops stroke segments inside enclosed regions and splits crossing strokes while preserving pressures.
 */
export function cutStrokeWithLassoPolygon(
  strokePoints: number[],
  polygonOrPolygons: Point2D[] | Point2D[][],
  originalPressures?: number[]
): { modified: boolean; remainingPieces: number[][]; remainingPressures?: number[][] } {
  const polygons: Point2D[][] =
    Array.isArray(polygonOrPolygons) && Array.isArray(polygonOrPolygons[0])
      ? (polygonOrPolygons as Point2D[][])
      : polygonOrPolygons && polygonOrPolygons.length >= 3
      ? [polygonOrPolygons as Point2D[]]
      : [];

  if (!strokePoints || strokePoints.length < 2 || polygons.length === 0 || polygons[0].length < 3) {
    return {
      modified: false,
      remainingPieces: [strokePoints],
      ...(originalPressures ? { remainingPressures: [originalPressures] } : {}),
    };
  }

  if (strokePoints.length === 2) {
    const isInside = isPointInLassoPolygons({ x: strokePoints[0], y: strokePoints[1] }, polygons);
    return {
      modified: isInside,
      remainingPieces: isInside ? [] : [strokePoints],
      ...(originalPressures ? { remainingPressures: isInside ? [] : [originalPressures] } : {}),
    };
  }

  const polyEdges: [Point2D, Point2D][] = [];
  for (const polygon of polygons) {
    if (polygon.length < 3) continue;
    for (let i = 0; i < polygon.length - 1; i++) {
      polyEdges.push([polygon[i], polygon[i + 1]]);
    }
    const firstV = polygon[0];
    const lastV = polygon[polygon.length - 1];
    if (Math.hypot(firstV.x - lastV.x, firstV.y - lastV.y) > 0.5) {
      polyEdges.push([lastV, firstV]);
    }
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

      const isInside = isPointInLassoPolygons(midPt, polygons);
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
  polygonOrPolygons: Point2D[] | Point2D[][]
): { updatedLines: LineObj[]; hasModified: boolean } {
  if (!lines || lines.length === 0 || !polygonOrPolygons || polygonOrPolygons.length === 0) {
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

    const cut = cutStrokeWithLassoPolygon(worldPoints, polygonOrPolygons, line.pressures);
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




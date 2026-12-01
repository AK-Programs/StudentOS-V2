/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure Whiteboard Geometry, Coordinate Conversion, Transform & Hit-Testing Engine.
 * Zero DOM/Konva runtime dependencies so every selection/marquee/transform rule is unit-testable.
 */

import type { ShapeObj, LineObj, Slide } from '../components/Whiteboard2';

export interface Point2D {
  x: number;
  y: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MarqueeBounds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SelectionRef {
  id: string;
  type: 'shape' | 'line';
}

export function screenToWorld(
  screenPoint: Point2D,
  stagePos: Point2D,
  stageScale: number,
  snapToGrid = false,
  gridSize = 20
): Point2D {
  const safeScale = stageScale > 0.01 ? stageScale : 1;
  const wx = (screenPoint.x - (stagePos?.x || 0)) / safeScale;
  const wy = (screenPoint.y - (stagePos?.y || 0)) / safeScale;
  if (snapToGrid && gridSize > 0) {
    return {
      x: Math.round(wx / gridSize) * gridSize,
      y: Math.round(wy / gridSize) * gridSize,
    };
  }
  return { x: wx, y: wy };
}

export function worldToScreen(
  worldPoint: Point2D,
  stagePos: Point2D,
  stageScale: number
): Point2D {
  const safeScale = stageScale > 0.01 ? stageScale : 1;
  return {
    x: worldPoint.x * safeScale + (stagePos?.x || 0),
    y: worldPoint.y * safeScale + (stagePos?.y || 0),
  };
}

export function transformPoint(
  lx: number,
  ly: number,
  originX: number,
  originY: number,
  rotationDeg = 0,
  scaleX = 1,
  scaleY = 1
): Point2D {
  const sx = Number.isFinite(scaleX) && scaleX !== 0 ? scaleX : 1;
  const sy = Number.isFinite(scaleY) && scaleY !== 0 ? scaleY : 1;
  const px = lx * sx;
  const py = ly * sy;
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: originX + px * cos - py * sin,
    y: originY + px * sin + py * cos,
  };
}

export function inverseTransformPoint(
  wx: number,
  wy: number,
  originX: number,
  originY: number,
  rotationDeg = 0,
  scaleX = 1,
  scaleY = 1
): Point2D {
  const dx = wx - originX;
  const dy = wy - originY;
  const rad = (-rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;
  const sx = Number.isFinite(scaleX) && Math.abs(scaleX) > 1e-4 ? scaleX : 1;
  const sy = Number.isFinite(scaleY) && Math.abs(scaleY) > 1e-4 ? scaleY : 1;
  return {
    x: rx / sx,
    y: ry / sy,
  };
}

export function getShapeLocalBounds(shape: ShapeObj): BoundingBox {
  const type = shape.type;

  if (type === 'circle' || type === 'triangle' || type === 'pentagon' || type === 'polygon' || type === 'star' || type === 'geometry') {
    if ((type === 'polygon' || type === 'triangle') && Array.isArray(shape.points) && shape.points.length >= 6) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let i = 0; i < shape.points.length - 1; i += 2) {
        if (shape.points[i] < minX) minX = shape.points[i];
        if (shape.points[i] > maxX) maxX = shape.points[i];
        if (shape.points[i + 1] < minY) minY = shape.points[i + 1];
        if (shape.points[i + 1] > maxY) maxY = shape.points[i + 1];
      }
      if (Number.isFinite(minX)) {
        return {
          x: minX,
          y: minY,
          width: Math.max(8, maxX - minX),
          height: Math.max(8, maxY - minY),
        };
      }
    }
    const r = Math.max(8, Math.abs(shape.radius || 30));
    return { x: -r, y: -r, width: r * 2, height: r * 2 };
  }

  if (type === 'ellipse') {
    const rx = shape.width ? Math.abs(shape.width) / 2 : Math.abs(shape.radius || 30);
    const ry = shape.height ? Math.abs(shape.height) / 2 : Math.abs(shape.radius || 20);
    return { x: -rx, y: -ry, width: rx * 2, height: ry * 2 };
  }

  if (type === 'line' || type === 'arrow' || type === 'mindmap_edge') {
    const pts = Array.isArray(shape.points) && shape.points.length >= 2 ? shape.points : [0, 0, 0, 0];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < pts.length - 1; i += 2) {
      if (pts[i] < minX) minX = pts[i];
      if (pts[i] > maxX) maxX = pts[i];
      if (pts[i + 1] < minY) minY = pts[i + 1];
      if (pts[i + 1] > maxY) maxY = pts[i + 1];
    }
    if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 10, height: 10 };
    return {
      x: minX,
      y: minY,
      width: Math.max(6, maxX - minX),
      height: Math.max(6, maxY - minY),
    };
  }

  if (type === 'text') {
    const textStr = String(shape.text || '');
    const lines = textStr.split('\n');
    const longestLine = Math.max(3, ...lines.map((l) => l.length));
    const fontSize = Math.max(10, shape.fontSize || 24);
    const estWidth = shape.width && shape.width > 12 ? shape.width : Math.max(48, longestLine * fontSize * 0.62);
    const estHeight = shape.height && shape.height > 12 ? shape.height : Math.max(fontSize * 1.25, lines.length * fontSize * 1.3);
    return { x: 0, y: 0, width: estWidth, height: estHeight };
  }

  if (type === 'ruler' || type === 'ruler-15') return { x: 0, y: 0, width: 240, height: 40 };
  if (type === 'ruler-30') return { x: 0, y: 0, width: 400, height: 40 };
  if (type === 'protractor') return { x: -120, y: -120, width: 240, height: 126 };
  if (type === 'compass') return { x: -32, y: -8, width: 64, height: 128 };
  if (type === 'setsquare' || type === 'setsquare-45') return { x: 0, y: 0, width: 150, height: 150 };
  if (type === 'setsquare-30-60') return { x: 0, y: 0, width: 92, height: 160 };
  if (type === 'divider') return { x: -34, y: -10, width: 68, height: 145 };
  if (type === 'angle-meter') return { x: -5, y: -88, width: 130, height: 95 };

  if (type === 'svg_node' || type === 'mermaid' || type === 'model_3d') {
    const w = shape.width ?? (type === 'model_3d' ? 580 : 450);
    const h = shape.height ?? (type === 'model_3d' ? 410 : 300);
    return { x: 0, y: 0, width: Math.abs(w), height: Math.abs(h) };
  }

  // rect / square / default
  const rawW = shape.width ?? 120;
  const rawH = shape.height ?? 90;
  return {
    x: Math.min(0, rawW),
    y: Math.min(0, rawH),
    width: Math.abs(rawW),
    height: Math.abs(rawH),
  };
}

export function getShapeWorldAABB(shape: ShapeObj): BoundingBox {
  const local = getShapeLocalBounds(shape);
  const rot = shape.rotation || 0;
  const sx = shape.scaleX ?? 1;
  const sy = shape.scaleY ?? 1;
  const halfStroke = Math.max(0, (shape.strokeWidth || 2) / 2);

  const corners = [
    transformPoint(local.x, local.y, shape.x, shape.y, rot, sx, sy),
    transformPoint(local.x + local.width, local.y, shape.x, shape.y, rot, sx, sy),
    transformPoint(local.x + local.width, local.y + local.height, shape.x, shape.y, rot, sx, sy),
    transformPoint(local.x, local.y + local.height, shape.x, shape.y, rot, sx, sy),
  ];

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }

  return {
    x: minX - halfStroke,
    y: minY - halfStroke,
    width: Math.max(halfStroke * 2, maxX - minX + halfStroke * 2),
    height: Math.max(halfStroke * 2, maxY - minY + halfStroke * 2),
  };
}

export function getLineWorldPoints(line: LineObj): number[] {
  const pts = Array.isArray(line.points) ? line.points : [];
  const lx = (line as any).x || 0;
  const ly = (line as any).y || 0;
  const rot = line.rotation || 0;
  const sx = line.scaleX ?? 1;
  const sy = line.scaleY ?? 1;

  if (lx === 0 && ly === 0 && rot === 0 && sx === 1 && sy === 1) {
    return pts;
  }

  const out: number[] = [];
  for (let i = 0; i < pts.length - 1; i += 2) {
    const wp = transformPoint(pts[i], pts[i + 1], lx, ly, rot, sx, sy);
    out.push(wp.x, wp.y);
  }
  return out;
}

export function getElementWorldAABB(item: ShapeObj | LineObj, itemType: 'shape' | 'line'): BoundingBox {
  if (itemType === 'shape') {
    return getShapeWorldAABB(item as ShapeObj);
  }
  const ln = item as LineObj;
  const pts = getLineWorldPoints(ln);
  if (pts.length < 2) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length - 1; i += 2) {
    if (pts[i] < minX) minX = pts[i];
    if (pts[i] > maxX) maxX = pts[i];
    if (pts[i + 1] < minY) minY = pts[i + 1];
    if (pts[i + 1] > maxY) maxY = pts[i + 1];
  }
  if (!Number.isFinite(minX)) return { x: 0, y: 0, width: 0, height: 0 };
  const halfStroke = Math.max(1, (ln.brushSize || 4) / 2);
  return {
    x: minX - halfStroke,
    y: minY - halfStroke,
    width: Math.max(halfStroke * 2, maxX - minX + halfStroke * 2),
    height: Math.max(halfStroke * 2, maxY - minY + halfStroke * 2),
  };
}

export function distToSegmentSq(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
  if (l2 < 1e-9) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * (x2 - x1);
  const projY = y1 + t * (y2 - y1);
  return (px - projX) * (px - projX) + (py - projY) * (py - projY);
}

export function doesPolylineHitPoint(points: number[], px: number, py: number, threshold: number): boolean {
  if (!points || points.length < 2) return false;
  const threshSq = threshold * threshold;
  if (points.length === 2) {
    return (points[0] - px) ** 2 + (points[1] - py) ** 2 <= threshSq;
  }
  for (let i = 0; i < points.length - 2; i += 2) {
    if (distToSegmentSq(px, py, points[i], points[i + 1], points[i + 2], points[i + 3]) <= threshSq) {
      return true;
    }
  }
  return false;
}

export function isPointHitShape(shape: ShapeObj, worldX: number, worldY: number, tolerance = 12): boolean {
  const sx = shape.scaleX ?? 1;
  const sy = shape.scaleY ?? 1;
  const local = inverseTransformPoint(worldX, worldY, shape.x, shape.y, shape.rotation || 0, sx, sy);
  const avgScale = Math.max(0.25, (Math.abs(sx) + Math.abs(sy)) / 2);
  const localTol = (tolerance + Math.max(0, (shape.strokeWidth || 2) / 2)) / avgScale;

  if (shape.type === 'circle' || shape.type === 'triangle' || shape.type === 'pentagon' || shape.type === 'polygon' || shape.type === 'star' || shape.type === 'geometry') {
    if ((shape.type === 'polygon' || shape.type === 'triangle') && Array.isArray(shape.points) && shape.points.length >= 6) {
      const closedPts = [...shape.points, shape.points[0], shape.points[1]];
      if (doesPolylineHitPoint(closedPts, local.x, local.y, Math.max(10, localTol))) {
        return true;
      }
      const bounds = getShapeLocalBounds(shape);
      return (
        local.x >= bounds.x &&
        local.x <= bounds.x + bounds.width &&
        local.y >= bounds.y &&
        local.y <= bounds.y + bounds.height
      );
    }
    const r = Math.max(6, Math.abs(shape.radius || 30));
    return Math.hypot(local.x, local.y) <= r + localTol;
  }

  if (shape.type === 'ellipse') {
    const rx = Math.max(4, shape.width ? Math.abs(shape.width) / 2 : Math.abs(shape.radius || 30));
    const ry = Math.max(4, shape.height ? Math.abs(shape.height) / 2 : Math.abs(shape.radius || 20));
    const nx = local.x / (rx + localTol);
    const ny = local.y / (ry + localTol);
    return nx * nx + ny * ny <= 1;
  }

  if (shape.type === 'line' || shape.type === 'arrow' || shape.type === 'mindmap_edge') {
    const pts = Array.isArray(shape.points) && shape.points.length >= 2 ? shape.points : [0, 0, 0, 0];
    return doesPolylineHitPoint(pts, local.x, local.y, Math.max(10, localTol));
  }

  const bounds = getShapeLocalBounds(shape);
  return (
    local.x >= bounds.x - localTol &&
    local.x <= bounds.x + bounds.width + localTol &&
    local.y >= bounds.y - localTol &&
    local.y <= bounds.y + bounds.height + localTol
  );
}

export function isPointHitLine(line: LineObj, worldX: number, worldY: number, tolerance = 14): boolean {
  if (line.tool === 'eraser') return false;
  const worldPts = getLineWorldPoints(line);
  const effTol = Math.max(tolerance, (line.brushSize || 3) / 2 + 12);
  return doesPolylineHitPoint(worldPts, worldX, worldY, effTol);
}

export function isPointInBox(px: number, py: number, box: BoundingBox): boolean {
  return px >= box.x && px <= box.x + box.width && py >= box.y && py <= box.y + box.height;
}

export function boxesIntersect(a: BoundingBox, b: BoundingBox): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function boxContains(outer: BoundingBox, inner: BoundingBox): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

function segmentsIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number
): boolean {
  const denom = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1);
  if (Math.abs(denom) < 1e-9) return false;
  const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denom;
  const ub = ((x2 - x1) * (y1 - y3) - (y2 - y1) * (x1 - x3)) / denom;
  return ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1;
}

export function doesPolylineMatchMarquee(
  points: number[],
  marquee: BoundingBox,
  mode: 'intersect' | 'contain'
): boolean {
  if (!points || points.length < 2) return false;
  if (mode === 'contain') {
    for (let i = 0; i < points.length - 1; i += 2) {
      if (!isPointInBox(points[i], points[i + 1], marquee)) return false;
    }
    return true;
  }

  for (let i = 0; i < points.length - 1; i += 2) {
    if (isPointInBox(points[i], points[i + 1], marquee)) return true;
  }
  const rx = marquee.x;
  const ry = marquee.y;
  const rx2 = marquee.x + marquee.width;
  const ry2 = marquee.y + marquee.height;
  for (let i = 0; i < points.length - 2; i += 2) {
    const x1 = points[i], y1 = points[i + 1], x2 = points[i + 2], y2 = points[i + 3];
    if (
      segmentsIntersect(x1, y1, x2, y2, rx, ry, rx2, ry) ||
      segmentsIntersect(x1, y1, x2, y2, rx2, ry, rx2, ry2) ||
      segmentsIntersect(x1, y1, x2, y2, rx2, ry2, rx, ry2) ||
      segmentsIntersect(x1, y1, x2, y2, rx, ry2, rx, ry)
    ) {
      return true;
    }
  }
  return false;
}

export function expandSelectionWithGroups(
  slide: Slide,
  selections: SelectionRef[],
  options?: { includeLocked?: boolean }
): SelectionRef[] {
  const includeLocked = Boolean(options?.includeLocked);
  const byId = new Map<string, SelectionRef>();
  const groupIds = new Set<string>();

  for (const sel of selections) {
    if (sel.type === 'shape') {
      const sh = slide.shapes.find((s) => s.id === sel.id);
      if (sh && (includeLocked || !sh.isLocked)) {
        byId.set(sh.id, { id: sh.id, type: 'shape' });
        if (sh.groupId) groupIds.add(sh.groupId);
      }
    } else {
      const ln = slide.lines.find((l) => l.id === sel.id);
      if (ln && ln.tool !== 'eraser' && (includeLocked || !ln.isLocked)) {
        byId.set(ln.id, { id: ln.id, type: 'line' });
        if (ln.groupId) groupIds.add(ln.groupId);
      }
    }
  }

  if (groupIds.size > 0) {
    for (const sh of slide.shapes) {
      if (sh.groupId && groupIds.has(sh.groupId) && (includeLocked || !sh.isLocked)) {
        byId.set(sh.id, { id: sh.id, type: 'shape' });
      }
    }
    for (const ln of slide.lines) {
      if (ln.groupId && groupIds.has(ln.groupId) && ln.tool !== 'eraser' && (includeLocked || !ln.isLocked)) {
        byId.set(ln.id, { id: ln.id, type: 'line' });
      }
    }
  }

  return Array.from(byId.values());
}

export function findTopmostElementAtPoint(
  slide: Slide | undefined,
  worldX: number,
  worldY: number,
  options?: { includeLocked?: boolean; tolerance?: number }
): SelectionRef | null {
  if (!slide) return null;
  const includeLocked = Boolean(options?.includeLocked);
  const tol = options?.tolerance ?? 14;

  // Freehand lines render above shapes in Konva Layer, so check topmost lines first, then shapes
  for (let i = slide.lines.length - 1; i >= 0; i--) {
    const ln = slide.lines[i];
    if (ln.tool === 'eraser') continue;
    if (!includeLocked && ln.isLocked) continue;
    if (isPointHitLine(ln, worldX, worldY, tol + 4)) {
      return { id: ln.id, type: 'line' };
    }
  }

  for (let i = slide.shapes.length - 1; i >= 0; i--) {
    const sh = slide.shapes[i];
    if (!includeLocked && sh.isLocked) continue;
    if (isPointHitShape(sh, worldX, worldY, tol)) {
      return { id: sh.id, type: 'shape' };
    }
  }

  return null;
}

export function findElementsInMarquee(
  slide: Slide | undefined,
  marquee: MarqueeBounds,
  mode: 'intersect' | 'contain',
  options?: { includeLocked?: boolean }
): SelectionRef[] {
  if (!slide) return [];
  const includeLocked = Boolean(options?.includeLocked);
  const rx = Math.min(marquee.x1, marquee.x2);
  const ry = Math.min(marquee.y1, marquee.y2);
  const rw = Math.abs(marquee.x2 - marquee.x1);
  const rh = Math.abs(marquee.y2 - marquee.y1);
  const box: BoundingBox = { x: rx, y: ry, width: rw, height: rh };

  const rawHits: SelectionRef[] = [];

  for (const sh of slide.shapes) {
    if (!includeLocked && sh.isLocked) continue;
    if (sh.type === 'line' || sh.type === 'arrow' || sh.type === 'mindmap_edge') {
      const pts = Array.isArray(sh.points) ? sh.points : [0, 0, 0, 0];
      const worldPts: number[] = [];
      for (let i = 0; i < pts.length - 1; i += 2) {
        const wp = transformPoint(pts[i], pts[i + 1], sh.x, sh.y, sh.rotation || 0, sh.scaleX ?? 1, sh.scaleY ?? 1);
        worldPts.push(wp.x, wp.y);
      }
      if (doesPolylineMatchMarquee(worldPts, box, mode)) {
        rawHits.push({ id: sh.id, type: 'shape' });
      }
      continue;
    }

    const shBox = getShapeWorldAABB(sh);
    if (mode === 'contain' ? boxContains(box, shBox) : boxesIntersect(box, shBox)) {
      rawHits.push({ id: sh.id, type: 'shape' });
    }
  }

  for (const ln of slide.lines) {
    if (ln.tool === 'eraser') continue;
    if (!includeLocked && ln.isLocked) continue;
    const worldPts = getLineWorldPoints(ln);
    if (doesPolylineMatchMarquee(worldPts, box, mode)) {
      rawHits.push({ id: ln.id, type: 'line' });
    } else if (mode === 'intersect') {
      const lnBox = getElementWorldAABB(ln, 'line');
      if (boxesIntersect(box, lnBox)) {
        // Also verify if marquee lies entirely inside line's span or touches stroke box cleanly
        if (boxContains(lnBox, box)) {
          rawHits.push({ id: ln.id, type: 'line' });
        }
      }
    }
  }

  return expandSelectionWithGroups(slide, rawHits, { includeLocked });
}

export function getSelectionCombinedAABB(
  slide: Slide | undefined,
  selections: SelectionRef[]
): BoundingBox | null {
  if (!slide || selections.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const sel of selections) {
    const item =
      sel.type === 'shape'
        ? slide.shapes.find((s) => s.id === sel.id)
        : slide.lines.find((l) => l.id === sel.id);
    if (!item) continue;
    const box = getElementWorldAABB(item, sel.type);
    if (box.width === 0 && box.height === 0 && box.x === 0 && box.y === 0) continue;
    if (box.x < minX) minX = box.x;
    if (box.y < minY) minY = box.y;
    if (box.x + box.width > maxX) maxX = box.x + box.width;
    if (box.y + box.height > maxY) maxY = box.y + box.height;
  }

  if (!Number.isFinite(minX)) return null;
  return {
    x: minX,
    y: minY,
    width: Math.max(10, maxX - minX),
    height: Math.max(10, maxY - minY),
  };
}

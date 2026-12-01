/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Advanced Mind Map Engine for Veylentra Whiteboard.
 * Supports multiple node shapes (rounded, capsule, circle, ellipse, diamond,
 * hexagon, cloud, document, bracket), harmonious color palettes, boundary-attached
 * curved organic / bezier / elbow / straight / arrow / relationship connectors,
 * Radial / LTR / RTL / TTB / BTT / Balanced layouts, collision-free auto-spacing,
 * pinned manual node preservation, and dynamic connector recalculation.
 */

import type { ShapeObj } from '../components/Whiteboard2';

export type MindMapNodeShape =
  | 'rounded'
  | 'capsule'
  | 'circle'
  | 'ellipse'
  | 'diamond'
  | 'hexagon'
  | 'cloud'
  | 'document'
  | 'bracket';

export type MindMapConnectorStyle =
  | 'organic'
  | 'bezier'
  | 'elbow'
  | 'straight'
  | 'arrow'
  | 'relationship';

export type MindMapLayoutDirection =
  | 'radial'
  | 'ltr'
  | 'rtl'
  | 'ttb'
  | 'btt'
  | 'balanced';

export type MindMapPaletteId =
  | 'vibrant'
  | 'pastel'
  | 'professional'
  | 'dark_neon'
  | 'nature';

export interface MindMapChildNode {
  id?: string;
  title: string;
  detail?: string;
  description?: string;
  notes?: string;
  icon?: string;
  link?: string;
  shape?: MindMapNodeShape;
  color?: string;
  collapsed?: boolean;
  children?: MindMapChildNode[];
}

export interface MindMapBranch {
  id?: string;
  title: string;
  summary?: string;
  description?: string;
  notes?: string;
  icon?: string;
  link?: string;
  shape?: MindMapNodeShape;
  color?: string;
  collapsed?: boolean;
  children?: MindMapChildNode[];
}

export interface MindMapStructure {
  title?: string;
  centralTopic: string;
  centralSubtitle?: string;
  centralIcon?: string;
  centralShape?: MindMapNodeShape;
  layout?: MindMapLayoutDirection;
  palette?: MindMapPaletteId;
  connectorStyle?: MindMapConnectorStyle;
  branches: MindMapBranch[];
}

export type MindMapSpec = MindMapStructure;

export interface MindMapShapeMeta {
  mapId: string;
  role: 'node' | 'connector';
  nodeId?: string;
  parentId?: string | null;
  level?: number; // 0 = center, 1 = branch, 2+ = child
  nodeShape?: MindMapNodeShape;
  paletteId?: MindMapPaletteId;
  layoutDirection?: MindMapLayoutDirection;
  connectorStyle?: MindMapConnectorStyle;
  title?: string;
  description?: string;
  notes?: string;
  icon?: string;
  link?: string;
  imageUrl?: string;
  collapsed?: boolean;
  pinned?: boolean;
  colorHex?: string;
  fromNodeId?: string;
  toNodeId?: string;
  edgeLabel?: string;
}

export const MIND_MAP_PALETTES: Record<
  MindMapPaletteId,
  { name: string; centerBg: string; centerStroke: string; centerText: string; branches: string[]; leafBg: string }
> = {
  vibrant: {
    name: 'Vibrant Educational',
    centerBg: '#1e1b4b',
    centerStroke: '#818cf8',
    centerText: '#f8fafc',
    branches: ['#38bdf8', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316', '#84cc16'],
    leafBg: '#0f172a',
  },
  pastel: {
    name: 'Soft Pastels',
    centerBg: '#312e81',
    centerStroke: '#c4b5fd',
    centerText: '#fdf4ff',
    branches: ['#93c5fd', '#6ee7b7', '#fcd34d', '#f9a8d4', '#c4b5fd', '#67e8f9', '#fdba74', '#bef264'],
    leafBg: '#1e293b',
  },
  professional: {
    name: 'Professional Clean',
    centerBg: '#0f172a',
    centerStroke: '#0ea5e9',
    centerText: '#ffffff',
    branches: ['#0284c7', '#0d9488', '#475569', '#4f46e5', '#0369a1', '#0f766e', '#64748b', '#4338ca'],
    leafBg: '#09111e',
  },
  dark_neon: {
    name: 'Dark-Mode Studio',
    centerBg: '#090d1a',
    centerStroke: '#22d3ee',
    centerText: '#f0f9ff',
    branches: ['#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#a78bfa', '#38bdf8', '#f472b6', '#a3e635'],
    leafBg: '#020617',
  },
  nature: {
    name: 'Botanical Focus',
    centerBg: '#064e3b',
    centerStroke: '#34d399',
    centerText: '#ecfdf5',
    branches: ['#10b981', '#84cc16', '#14b8a6', '#eab308', '#22c55e', '#06b6d4', '#f59e0b', '#65a30d'],
    leafBg: '#052e16',
  },
};

export const CANVA_PALETTE = MIND_MAP_PALETTES.vibrant.branches;

function wrapLabel(text: string, maxChars = 22): string {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  if (clean.length <= maxChars) return clean;
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= maxChars) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3).join('\n');
}

function getShapeDimensions(
  level: number,
  title: string,
  shape: MindMapNodeShape,
  hasDescription?: boolean
): { width: number; height: number } {
  const cleanLen = Math.min(36, String(title || '').length);
  if (shape === 'circle') {
    const d = level === 0 ? 124 : level === 1 ? 104 : 88;
    return { width: d, height: d };
  }
  if (shape === 'diamond') {
    const w = level === 0 ? 186 : level === 1 ? 156 : 138;
    const h = level === 0 ? 104 : level === 1 ? 86 : 74;
    return { width: w, height: h };
  }
  if (level === 0) {
    return {
      width: Math.max(210, Math.min(270, 140 + cleanLen * 4.2)),
      height: hasDescription ? 86 : 68,
    };
  }
  if (level === 1) {
    return {
      width: Math.max(176, Math.min(230, 120 + cleanLen * 3.8)),
      height: hasDescription ? 68 : 54,
    };
  }
  return {
    width: Math.max(156, Math.min(210, 108 + cleanLen * 3.5)),
    height: hasDescription ? 54 : 42,
  };
}

/**
 * Computes exact boundary attachment point on node A facing center of node B,
 * so edges ALWAYS stay cleanly attached to borders regardless of node shape or size.
 */
export function computeNodeBoundaryAnchor(
  fromShape: { x: number; y: number; width?: number; height?: number; mindMapMeta?: MindMapShapeMeta },
  targetCenter: { x: number; y: number }
): { x: number; y: number } {
  const w = Math.max(24, fromShape.width || 160);
  const h = Math.max(24, fromShape.height || 52);
  const cx = fromShape.x + w / 2;
  const cy = fromShape.y + h / 2;
  const dx = targetCenter.x - cx;
  const dy = targetCenter.y - cy;

  if (Math.hypot(dx, dy) < 1e-4) {
    return { x: cx + w / 2, y: cy };
  }

  const nodeShape = fromShape.mindMapMeta?.nodeShape || 'rounded';

  if (nodeShape === 'circle' || nodeShape === 'ellipse') {
    const rx = w / 2;
    const ry = h / 2;
    const angle = Math.atan2(dy, dx);
    return {
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    };
  }

  if (nodeShape === 'diamond') {
    const rx = w / 2;
    const ry = h / 2;
    const denom = Math.abs(dx) / rx + Math.abs(dy) / ry;
    const scale = denom > 1e-5 ? 1 / denom : 1;
    return {
      x: cx + dx * scale,
      y: cy + dy * scale,
    };
  }

  // Rectangular / capsule / cloud / document / bracket boundary ray intersection
  const hw = w / 2;
  const hh = h / 2;
  const tx = Math.abs(dx) > 1e-5 ? hw / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 1e-5 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return {
    x: cx + dx * t,
    y: cy + dy * t,
  };
}

/**
 * Generates smooth polyline control points between two boundary points based on connectorStyle.
 */
export function buildConnectorPoints(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  style: MindMapConnectorStyle
): number[] {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;

  if (style === 'straight' || style === 'arrow') {
    return [p1.x, p1.y, p2.x, p2.y];
  }

  if (style === 'elbow') {
    if (Math.abs(dx) >= Math.abs(dy)) {
      const midX = p1.x + dx * 0.5;
      return [p1.x, p1.y, midX, p1.y, midX, p2.y, p2.x, p2.y];
    } else {
      const midY = p1.y + dy * 0.5;
      return [p1.x, p1.y, p1.x, midY, p2.x, midY, p2.x, p2.y];
    }
  }

  // 'organic', 'bezier', or 'relationship': sample cubic Bezier into smooth Konva polyline points
  const horizDominant = Math.abs(dx) >= Math.abs(dy) * 0.7;
  const curveScale = style === 'organic' ? 0.55 : style === 'relationship' ? 0.48 : 0.45;
  const cp1 = horizDominant
    ? { x: p1.x + dx * curveScale, y: p1.y }
    : { x: p1.x, y: p1.y + dy * curveScale };
  const cp2 = horizDominant
    ? { x: p2.x - dx * curveScale, y: p2.y }
    : { x: p2.x, y: p2.y - dy * curveScale };

  const pts: number[] = [];
  const steps = 14;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p1.x +
      3 * mt * mt * t * cp1.x +
      3 * mt * t * t * cp2.x +
      t * t * t * p2.x;
    const y =
      mt * mt * mt * p1.y +
      3 * mt * mt * t * cp1.y +
      3 * mt * t * t * cp2.y +
      t * t * t * p2.y;
    pts.push(x, y);
  }
  return pts;
}

/**
 * Recomputes all mind map connector endpoints dynamically from current node positions & sizes
 * (called whenever a node is dragged, transformed, collapsed/expanded, or edited).
 */
export function recomputeMindMapConnectors(shapes: ShapeObj[], targetMapId?: string): ShapeObj[] {
  const nodeByMapAndNodeId = new Map<string, ShapeObj>();
  shapes.forEach((sh) => {
    const meta = (sh as any).mindMapMeta as MindMapShapeMeta | undefined;
    if (meta?.role === 'node' && meta.nodeId && (!targetMapId || meta.mapId === targetMapId)) {
      nodeByMapAndNodeId.set(`${meta.mapId}:${meta.nodeId}`, sh);
    }
  });

  return shapes.map((sh) => {
    const meta = (sh as any).mindMapMeta as MindMapShapeMeta | undefined;
    if (!meta || meta.role !== 'connector' || !meta.fromNodeId || !meta.toNodeId) return sh;
    if (targetMapId && meta.mapId !== targetMapId) return sh;

    const fromNode = nodeByMapAndNodeId.get(`${meta.mapId}:${meta.fromNodeId}`);
    const toNode = nodeByMapAndNodeId.get(`${meta.mapId}:${meta.toNodeId}`);
    if (!fromNode || !toNode) return sh;

    const fromCenter = {
      x: fromNode.x + (fromNode.width || 160) / 2,
      y: fromNode.y + (fromNode.height || 52) / 2,
    };
    const toCenter = {
      x: toNode.x + (toNode.width || 160) / 2,
      y: toNode.y + (toNode.height || 52) / 2,
    };

    const p1 = computeNodeBoundaryAnchor(fromNode, toCenter);
    const p2 = computeNodeBoundaryAnchor(toNode, fromCenter);
    const style = meta.connectorStyle || 'organic';

    return {
      ...sh,
      x: 0,
      y: 0,
      type: style === 'arrow' ? 'arrow' : 'mindmap_edge',
      points: buildConnectorPoints(p1, p2, style),
    };
  });
}

function makeNodeShape(params: {
  id: string;
  mapId: string;
  nodeId: string;
  parentId: string | null;
  level: number;
  x: number;
  y: number;
  width: number;
  height: number;
  stroke: string;
  fill: string;
  title: string;
  icon?: string;
  description?: string;
  notes?: string;
  link?: string;
  nodeShape: MindMapNodeShape;
  paletteId: MindMapPaletteId;
  layoutDirection: MindMapLayoutDirection;
  connectorStyle: MindMapConnectorStyle;
  collapsed?: boolean;
  pinned?: boolean;
}): ShapeObj {
  const displayPrefix = params.icon ? `${params.icon} ` : '';
  return {
    id: params.id,
    type: 'mindmap_node',
    x: params.x,
    y: params.y,
    width: params.width,
    height: params.height,
    stroke: params.stroke,
    strokeWidth: params.level === 0 ? 3 : params.level === 1 ? 2.2 : 1.7,
    fill: params.fill,
    text: wrapLabel(`${displayPrefix}${params.title}`, params.level === 0 ? 22 : 20),
    fontSize: params.level === 0 ? 15 : params.level === 1 ? 13 : 12,
    groupId: params.mapId,
    mindMapMeta: {
      mapId: params.mapId,
      role: 'node',
      nodeId: params.nodeId,
      parentId: params.parentId,
      level: params.level,
      nodeShape: params.nodeShape,
      paletteId: params.paletteId,
      layoutDirection: params.layoutDirection,
      connectorStyle: params.connectorStyle,
      title: params.title,
      description: params.description,
      notes: params.notes,
      icon: params.icon,
      link: params.link,
      collapsed: Boolean(params.collapsed),
      pinned: Boolean(params.pinned),
      colorHex: params.stroke,
    },
  } as ShapeObj;
}

function makeConnectorShape(params: {
  id: string;
  mapId: string;
  fromNode: ShapeObj;
  toNode: ShapeObj;
  stroke: string;
  level: number;
  connectorStyle: MindMapConnectorStyle;
  paletteId: MindMapPaletteId;
  layoutDirection: MindMapLayoutDirection;
  edgeLabel?: string;
}): ShapeObj {
  const fromCenter = {
    x: params.fromNode.x + (params.fromNode.width || 160) / 2,
    y: params.fromNode.y + (params.fromNode.height || 52) / 2,
  };
  const toCenter = {
    x: params.toNode.x + (params.toNode.width || 160) / 2,
    y: params.toNode.y + (params.toNode.height || 52) / 2,
  };
  const p1 = computeNodeBoundaryAnchor(params.fromNode, toCenter);
  const p2 = computeNodeBoundaryAnchor(params.toNode, fromCenter);

  return {
    id: params.id,
    type: params.connectorStyle === 'arrow' ? 'arrow' : 'mindmap_edge',
    x: 0,
    y: 0,
    points: buildConnectorPoints(p1, p2, params.connectorStyle),
    stroke: params.stroke,
    strokeWidth: params.level <= 1 ? 2.6 : 1.9,
    fill: params.stroke,
    groupId: params.mapId,
    mindMapMeta: {
      mapId: params.mapId,
      role: 'connector',
      fromNodeId: (params.fromNode as any).mindMapMeta?.nodeId,
      toNodeId: (params.toNode as any).mindMapMeta?.nodeId,
      connectorStyle: params.connectorStyle,
      paletteId: params.paletteId,
      layoutDirection: params.layoutDirection,
      edgeLabel: params.edgeLabel,
      colorHex: params.stroke,
    },
  } as ShapeObj;
}

export function buildEditableMindMapShapes(
  structure: MindMapStructure,
  anchorX = 520,
  anchorY = 340,
  layoutMode: 'beside_right' | 'symmetric' | MindMapLayoutDirection = 'balanced'
): ShapeObj[] {
  const mapId = `mindmap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const paletteId: MindMapPaletteId = structure.palette || 'vibrant';
  const palette = MIND_MAP_PALETTES[paletteId] || MIND_MAP_PALETTES.vibrant;
  const connectorStyle: MindMapConnectorStyle = structure.connectorStyle || 'organic';

  const resolvedLayout: MindMapLayoutDirection =
    structure.layout ||
    (layoutMode === 'beside_right'
      ? 'ltr'
      : layoutMode === 'symmetric'
      ? 'balanced'
      : layoutMode);

  const branches = Array.isArray(structure.branches) ? structure.branches.slice(0, 10) : [];
  const centerShapeKind: MindMapNodeShape = structure.centralShape || 'capsule';
  const centerDim = getShapeDimensions(0, structure.centralTopic || 'Core Concept', centerShapeKind, Boolean(structure.centralSubtitle));

  const centerLeft = resolvedLayout === 'ltr' ? anchorX : anchorX - centerDim.width / 2;
  const centerTop = anchorY - centerDim.height / 2;

  const centerNode = makeNodeShape({
    id: `${mapId}_center`,
    mapId,
    nodeId: 'center',
    parentId: null,
    level: 0,
    x: centerLeft,
    y: centerTop,
    width: centerDim.width,
    height: centerDim.height,
    stroke: palette.centerStroke,
    fill: palette.centerBg,
    title: structure.centralTopic || 'Core Concept',
    icon: structure.centralIcon,
    description: structure.centralSubtitle,
    nodeShape: centerShapeKind,
    paletteId,
    layoutDirection: resolvedLayout,
    connectorStyle,
  });

  const nodes: ShapeObj[] = [centerNode];
  const connectors: ShapeObj[] = [];

  if (resolvedLayout === 'radial') {
    const count = Math.max(1, branches.length);
    const radialDist = Math.max(230, 175 + count * 14);

    branches.forEach((branch, idx) => {
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const color = branch.color || palette.branches[idx % palette.branches.length];
      const bShapeKind: MindMapNodeShape = branch.shape || 'rounded';
      const bDim = getShapeDimensions(1, branch.title, bShapeKind, Boolean(branch.summary || branch.description));
      const bx = anchorX + Math.cos(angle) * radialDist - bDim.width / 2;
      const by = anchorY + Math.sin(angle) * radialDist - bDim.height / 2;

      const branchNode = makeNodeShape({
        id: `${mapId}_b_${idx}`,
        mapId,
        nodeId: branch.id || `b_${idx}`,
        parentId: 'center',
        level: 1,
        x: bx,
        y: by,
        width: bDim.width,
        height: bDim.height,
        stroke: color,
        fill: `${color}22`,
        title: branch.title,
        icon: branch.icon,
        description: branch.description || branch.summary,
        notes: branch.notes,
        link: branch.link,
        nodeShape: bShapeKind,
        paletteId,
        layoutDirection: resolvedLayout,
        connectorStyle,
        collapsed: branch.collapsed,
      });
      nodes.push(branchNode);
      connectors.push(
        makeConnectorShape({
          id: `${mapId}_conn_b_${idx}`,
          mapId,
          fromNode: centerNode,
          toNode: branchNode,
          stroke: color,
          level: 1,
          connectorStyle,
          paletteId,
          layoutDirection: resolvedLayout,
        })
      );

      if (!branch.collapsed) {
        const children = (branch.children || []).slice(0, 6);
        const spread = Math.min(1.1, Math.max(0.45, children.length * 0.24));
        children.forEach((child, cIdx) => {
          const offsetAngle =
            children.length === 1 ? 0 : -spread / 2 + (cIdx / (children.length - 1)) * spread;
          const cAngle = angle + offsetAngle;
          const cDist = radialDist + 195;
          const cShapeKind: MindMapNodeShape = child.shape || 'capsule';
          const cDim = getShapeDimensions(2, child.title, cShapeKind, Boolean(child.detail || child.description));
          const cx = anchorX + Math.cos(cAngle) * cDist - cDim.width / 2;
          const cy = anchorY + Math.sin(cAngle) * cDist - cDim.height / 2;

          const childNode = makeNodeShape({
            id: `${mapId}_c_${idx}_${cIdx}`,
            mapId,
            nodeId: child.id || `c_${idx}_${cIdx}`,
            parentId: branch.id || `b_${idx}`,
            level: 2,
            x: cx,
            y: cy,
            width: cDim.width,
            height: cDim.height,
            stroke: color,
            fill: palette.leafBg,
            title: child.title,
            icon: child.icon,
            description: child.description || child.detail,
            notes: child.notes,
            link: child.link,
            nodeShape: cShapeKind,
            paletteId,
            layoutDirection: resolvedLayout,
            connectorStyle,
          });
          nodes.push(childNode);
          connectors.push(
            makeConnectorShape({
              id: `${mapId}_conn_c_${idx}_${cIdx}`,
              mapId,
              fromNode: branchNode,
              toNode: childNode,
              stroke: color,
              level: 2,
              connectorStyle,
              paletteId,
              layoutDirection: resolvedLayout,
            })
          );
        });
      }
    });

    return [...connectors, ...nodes];
  }

  if (resolvedLayout === 'ttb' || resolvedLayout === 'btt') {
    const dirY = resolvedLayout === 'ttb' ? 1 : -1;
    const branchWidths = branches.map((b) => {
      const chCount = b.collapsed ? 0 : Math.max(1, (b.children || []).length);
      return Math.max(190, chCount * 170);
    });
    const totalW = branchWidths.reduce((s, w) => s + w, 0) + Math.max(0, branches.length - 1) * 28;
    let cursorX = anchorX - totalW / 2;

    branches.forEach((branch, idx) => {
      const slotW = branchWidths[idx];
      const branchCx = cursorX + slotW / 2;
      cursorX += slotW + 28;

      const color = branch.color || palette.branches[idx % palette.branches.length];
      const bShapeKind: MindMapNodeShape = branch.shape || 'rounded';
      const bDim = getShapeDimensions(1, branch.title, bShapeKind, Boolean(branch.summary || branch.description));
      const bx = branchCx - bDim.width / 2;
      const by = anchorY + dirY * 145 - bDim.height / 2;

      const branchNode = makeNodeShape({
        id: `${mapId}_b_${idx}`,
        mapId,
        nodeId: branch.id || `b_${idx}`,
        parentId: 'center',
        level: 1,
        x: bx,
        y: by,
        width: bDim.width,
        height: bDim.height,
        stroke: color,
        fill: `${color}22`,
        title: branch.title,
        icon: branch.icon,
        description: branch.description || branch.summary,
        notes: branch.notes,
        link: branch.link,
        nodeShape: bShapeKind,
        paletteId,
        layoutDirection: resolvedLayout,
        connectorStyle,
        collapsed: branch.collapsed,
      });
      nodes.push(branchNode);
      connectors.push(
        makeConnectorShape({
          id: `${mapId}_conn_b_${idx}`,
          mapId,
          fromNode: centerNode,
          toNode: branchNode,
          stroke: color,
          level: 1,
          connectorStyle,
          paletteId,
          layoutDirection: resolvedLayout,
        })
      );

      if (!branch.collapsed) {
        const children = (branch.children || []).slice(0, 5);
        const childGap = 14;
        const cShapeKind: MindMapNodeShape = 'capsule';
        const totalChildW = children.reduce(
          (sum, c) => sum + getShapeDimensions(2, c.title, c.shape || cShapeKind).width,
          0
        ) + Math.max(0, children.length - 1) * childGap;
        let childCursorX = branchCx - totalChildW / 2;

        children.forEach((child, cIdx) => {
          const sk = child.shape || cShapeKind;
          const cDim = getShapeDimensions(2, child.title, sk, Boolean(child.detail || child.description));
          const cx = childCursorX;
          childCursorX += cDim.width + childGap;
          const cy = anchorY + dirY * 270 - cDim.height / 2;

          const childNode = makeNodeShape({
            id: `${mapId}_c_${idx}_${cIdx}`,
            mapId,
            nodeId: child.id || `c_${idx}_${cIdx}`,
            parentId: branch.id || `b_${idx}`,
            level: 2,
            x: cx,
            y: cy,
            width: cDim.width,
            height: cDim.height,
            stroke: color,
            fill: palette.leafBg,
            title: child.title,
            icon: child.icon,
            description: child.description || child.detail,
            notes: child.notes,
            link: child.link,
            nodeShape: sk,
            paletteId,
            layoutDirection: resolvedLayout,
            connectorStyle,
          });
          nodes.push(childNode);
          connectors.push(
            makeConnectorShape({
              id: `${mapId}_conn_c_${idx}_${cIdx}`,
              mapId,
              fromNode: branchNode,
              toNode: childNode,
              stroke: color,
              level: 2,
              connectorStyle,
              paletteId,
              layoutDirection: resolvedLayout,
            })
          );
        });
      }
    });

    return [...connectors, ...nodes];
  }

  // Horizontal Tree: 'ltr', 'rtl', or 'balanced' (both sides)
  const layoutSide = (sideBranches: MindMapBranch[], direction: 1 | -1, startColorIdx: number, prefix: string) => {
    if (sideBranches.length === 0) return;

    const branchSlots = sideBranches.map((b) => {
      const childCount = b.collapsed ? 1 : Math.max(1, (b.children || []).length);
      return Math.max(94, childCount * 58 + 20);
    });
    const totalHeight = branchSlots.reduce((sum, h) => sum + h, 0) + Math.max(0, sideBranches.length - 1) * 18;
    let cursorY = anchorY - totalHeight / 2;

    sideBranches.forEach((branch, idx) => {
      const slotH = branchSlots[idx];
      const branchCenterY = cursorY + slotH / 2;
      cursorY += slotH + 18;

      const color = branch.color || palette.branches[(startColorIdx + idx) % palette.branches.length];
      const bShapeKind: MindMapNodeShape = branch.shape || 'rounded';
      const bDim = getShapeDimensions(1, branch.title, bShapeKind, Boolean(branch.summary || branch.description));
      const branchX =
        resolvedLayout === 'ltr'
          ? centerLeft + centerDim.width + 72
          : direction === 1
          ? anchorX + centerDim.width / 2 + 72
          : anchorX - centerDim.width / 2 - 72 - bDim.width;
      const branchY = branchCenterY - bDim.height / 2;

      const branchNode = makeNodeShape({
        id: `${mapId}_b_${prefix}_${idx}`,
        mapId,
        nodeId: branch.id || `b_${prefix}_${idx}`,
        parentId: 'center',
        level: 1,
        x: branchX,
        y: branchY,
        width: bDim.width,
        height: bDim.height,
        stroke: color,
        fill: `${color}22`,
        title: branch.title,
        icon: branch.icon,
        description: branch.description || branch.summary,
        notes: branch.notes,
        link: branch.link,
        nodeShape: bShapeKind,
        paletteId,
        layoutDirection: resolvedLayout,
        connectorStyle,
        collapsed: branch.collapsed,
      });
      nodes.push(branchNode);
      connectors.push(
        makeConnectorShape({
          id: `${mapId}_conn_b_${prefix}_${idx}`,
          mapId,
          fromNode: centerNode,
          toNode: branchNode,
          stroke: color,
          level: 1,
          connectorStyle,
          paletteId,
          layoutDirection: resolvedLayout,
        })
      );

      if (!branch.collapsed) {
        const children = (branch.children || []).slice(0, 6);
        if (children.length > 0) {
          const childGap = 12;
          const childDims = children.map((c) =>
            getShapeDimensions(2, c.title, c.shape || 'capsule', Boolean(c.detail || c.description))
          );
          const childrenTotalH =
            childDims.reduce((s, d) => s + d.height, 0) + (children.length - 1) * childGap;
          let childY = branchCenterY - childrenTotalH / 2;

          children.forEach((child, cIdx) => {
            const cDim = childDims[cIdx];
            const childX =
              direction === 1 ? branchX + bDim.width + 64 : branchX - 64 - cDim.width;
            const cShapeKind: MindMapNodeShape = child.shape || 'capsule';

            const childNode = makeNodeShape({
              id: `${mapId}_c_${prefix}_${idx}_${cIdx}`,
              mapId,
              nodeId: child.id || `c_${prefix}_${idx}_${cIdx}`,
              parentId: branch.id || `b_${prefix}_${idx}`,
              level: 2,
              x: childX,
              y: childY,
              width: cDim.width,
              height: cDim.height,
              stroke: color,
              fill: palette.leafBg,
              title: child.title,
              icon: child.icon,
              description: child.description || child.detail,
              notes: child.notes,
              link: child.link,
              nodeShape: cShapeKind,
              paletteId,
              layoutDirection: resolvedLayout,
              connectorStyle,
            });
            nodes.push(childNode);
            connectors.push(
              makeConnectorShape({
                id: `${mapId}_conn_c_${prefix}_${idx}_${cIdx}`,
                mapId,
                fromNode: branchNode,
                toNode: childNode,
                stroke: color,
                level: 2,
                connectorStyle,
                paletteId,
                layoutDirection: resolvedLayout,
              })
            );

            childY += cDim.height + childGap;
          });
        }
      }
    });
  };

  if (resolvedLayout === 'ltr') {
    layoutSide(branches, 1, 0, 'r');
  } else if (resolvedLayout === 'rtl') {
    layoutSide(branches, -1, 0, 'l');
  } else {
    const rightCount = Math.ceil(branches.length / 2);
    layoutSide(branches.slice(0, rightCount), 1, 0, 'r');
    layoutSide(branches.slice(rightCount), -1, rightCount, 'l');
  }

  return [...connectors, ...nodes];
}

/**
 * Re-applies layout, palette, or connector style to an existing Mind Map on a slide,
 * preserving pinned manual positions if pinned === true.
 */
export function relayoutExistingMindMap(
  slideShapes: ShapeObj[],
  mapId: string,
  options: {
    layoutDirection?: MindMapLayoutDirection;
    paletteId?: MindMapPaletteId;
    connectorStyle?: MindMapConnectorStyle;
    forceResetPinned?: boolean;
  }
): ShapeObj[] {
  const mapShapes = slideShapes.filter((s) => (s as any).mindMapMeta?.mapId === mapId);
  const others = slideShapes.filter((s) => (s as any).mindMapMeta?.mapId !== mapId);

  const mapNodes = mapShapes.filter((s) => (s as any).mindMapMeta?.role === 'node');
  const centerNode = mapNodes.find((n) => (n as any).mindMapMeta?.parentId == null) || mapNodes[0];
  if (!centerNode) return slideShapes;

  const currentMeta = (centerNode as any).mindMapMeta as MindMapShapeMeta;
  const paletteId = options.paletteId || currentMeta.paletteId || 'vibrant';
  const layoutDirection = options.layoutDirection || currentMeta.layoutDirection || 'balanced';
  const connectorStyle = options.connectorStyle || currentMeta.connectorStyle || 'organic';

  const branchNodes = mapNodes.filter((n) => (n as any).mindMapMeta?.parentId === currentMeta.nodeId);
  const branches: MindMapBranch[] = branchNodes.map((b) => {
    const bMeta = (b as any).mindMapMeta as MindMapShapeMeta;
    const childNodes = mapNodes.filter((c) => (c as any).mindMapMeta?.parentId === bMeta.nodeId);
    return {
      id: bMeta.nodeId,
      title: bMeta.title || b.text || 'Branch',
      description: bMeta.description,
      notes: bMeta.notes,
      icon: bMeta.icon,
      link: bMeta.link,
      shape: bMeta.nodeShape,
      collapsed: bMeta.collapsed,
      children: childNodes.map((c) => {
        const cMeta = (c as any).mindMapMeta as MindMapShapeMeta;
        return {
          id: cMeta.nodeId,
          title: cMeta.title || c.text || 'Topic',
          description: cMeta.description,
          notes: cMeta.notes,
          icon: cMeta.icon,
          link: cMeta.link,
          shape: cMeta.nodeShape,
        };
      }),
    };
  });

  const anchorX = centerNode.x + (centerNode.width || 220) / 2;
  const anchorY = centerNode.y + (centerNode.height || 68) / 2;

  const rebuilt = buildEditableMindMapShapes(
    {
      centralTopic: currentMeta.title || centerNode.text || 'Core Concept',
      centralSubtitle: currentMeta.description,
      centralIcon: currentMeta.icon,
      centralShape: currentMeta.nodeShape,
      layout: layoutDirection,
      palette: paletteId,
      connectorStyle,
      branches,
    },
    anchorX,
    anchorY,
    layoutDirection
  ).map((sh) => {
    const meta = (sh as any).mindMapMeta as MindMapShapeMeta | undefined;
    if (!meta) return sh;
    meta.mapId = mapId;
    sh.groupId = mapId;
    if (meta.role === 'node' && !options.forceResetPinned) {
      const old = mapNodes.find((o) => (o as any).mindMapMeta?.nodeId === meta.nodeId);
      if (old && (old as any).mindMapMeta?.pinned) {
        sh.x = old.x;
        sh.y = old.y;
        meta.pinned = true;
      }
    }
    return sh;
  });

  const withConnectors = recomputeMindMapConnectors(rebuilt, mapId);
  return [...others, ...withConnectors];
}

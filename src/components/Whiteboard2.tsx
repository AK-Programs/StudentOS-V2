import React, { useRef, useState, useEffect, useCallback } from 'react';
import { 
  Stage as StageComp, Layer as LayerComp, Line as LineComp, Rect as RectComp, 
  Circle as CircleComp, RegularPolygon as RegularPolygonComp, Arrow as ArrowComp, 
  Group as GroupComp, Text as TextComp, Ellipse as EllipseComp, Star as StarComp, 
  Transformer as TransformerComp, Image as KonvaImageComp 
} from 'react-konva';
import { 
  ChevronLeft, ChevronRight, Plus, Sparkles, Maximize2, X
} from 'lucide-react';
import { InteractiveThreeDViewer, Educational3DScene } from './InteractiveThreeDViewer';
import { ThreeDLibraryAndRequestModal } from './ThreeDLibraryAndRequestModal';
import { WhiteboardAssetDialog } from './WhiteboardAssetDialog';
import { SaveWhiteboardModal } from './SaveWhiteboardModal';
import { CloudWhiteboardBrowserModal } from './CloudWhiteboardBrowserModal';
import { SlideThumbnailsPanel } from './whiteboard/SlideThumbnailsPanel';
import { AnimatedSvgOverlay } from './whiteboard/AnimatedSvgOverlay';
import { SelectionAIModal, SelectionActionTab } from './whiteboard/SelectionAIModal';
import { WhiteboardStudioTopBar, CloudSaveStatus, PalmInputMode } from './whiteboard/WhiteboardStudioTopBar';
import { WhiteboardToolRail, WhiteboardToolType, WhiteboardShapeType } from './whiteboard/WhiteboardToolRail';
import { WhiteboardSelectionBar } from './whiteboard/WhiteboardSelectionBar';
import { VytronModal } from './whiteboard/vytron/VytronModal';
import {
  exportWhiteboardDocumentFile,
  validateAndParseWhiteboardFile,
  printAllSlidesAsPdf,
  renderSlideToExportDataUrl,
  saveWhiteboardToCloud,
  saveWhiteboardRecoverySnapshot
} from '../lib/whiteboardFileManager';
import {
  applyStrokeEraserToLines,
  doesCircleIntersectStroke,
  detectLassoLoop,
  isPointInPolygon,
  isPointInLassoPolygons,
  applyClosedLoopLassoEraserToLines
} from '../lib/whiteboardEraserGeometry';

import {
  screenToWorld,
  getShapeLocalBounds,
  getElementWorldAABB,
  findTopmostElementAtPoint,
  findElementsInMarquee,
  expandSelectionWithGroups,
  getSelectionCombinedAABB
} from '../lib/whiteboardGeometry';
import {
  buildEditableMindMapShapes,
  recomputeMindMapConnectors,
  relayoutExistingMindMap,
  MIND_MAP_PALETTES,
  MindMapSpec,
  MindMapShapeMeta,
  MindMapNodeShape,
  MindMapPaletteId,
  MindMapLayoutDirection,
  MindMapConnectorStyle
} from '../lib/whiteboardMindMapLayout';
import { validateAndRepairScene3D, type Primitive3DShape } from '../lib/scene3dSchema';
import {
  isInkTool,
  normalizePointerPressure,
  smoothPointerPressure,
  getInkBaseWidth,
  shouldUsePressureRenderer,
  renderPressureLineScene,
  DEFAULT_MOUSE_PRESSURE
} from '../lib/whiteboardInk';
import {
  getLocalUserScopeKey,
  generateLocalWhiteboardId,
  getActiveLocalBoardPointer,
  setActiveLocalBoardPointer,
  hasSlideContent,
  getLocalWhiteboard,
  listLocalWhiteboards,
  saveLocalWhiteboard,
  deleteLocalWhiteboard,
  type LocalWhiteboardRecord
} from '../lib/whiteboardLocalStore';
import { getClientAuthHeaders } from '../lib/authSession';
import { searchVerifiedAssets } from '../lib/whiteboardAssetRegistry';
import { soundService } from '../lib/soundService';

const Stage = StageComp as any;
const Layer = LayerComp as any;
const Line = LineComp as any;
const Rect = RectComp as any;
const Circle = CircleComp as any;
const RegularPolygon = RegularPolygonComp as any;
const Arrow = ArrowComp as any;
const Group = GroupComp as any;
const Text = TextComp as any;
const Ellipse = EllipseComp as any;
const Star = StarComp as any;
const Transformer = TransformerComp as any;
const KonvaImage = KonvaImageComp as any;

export interface Part3D {
  id: string;
  label: string;
  shape?: Primitive3DShape;
  primitive?: Primitive3DShape;
  position: [number, number, number];
  dimensions: [number, number, number];
  rotation?: [number, number, number];
  color: string;
  opacity?: number;
  description?: string;
  wireframe?: boolean;
  glass?: boolean;
  emissive?: string;
}

export interface Scene3DData {
  id: string;
  title: string;
  category?: string;
  subject?: string;
  subtitle?: string;
  description?: string;
  summary?: string;
  educationalNotes?: string[];
  formulas?: string[];
  parts: Part3D[];
  connections?: Array<{
    fromId?: string;
    toId?: string;
    from?: [number, number, number];
    to?: [number, number, number];
    color?: string;
    label?: string;
  }>;
}

export interface ShapeObj {
  id: string;
  type: 'rect' | 'square' | 'circle' | 'ellipse' | 'triangle' | 'line' | 'arrow' | 'pentagon' | 'polygon' | 'star' | 'ruler-15' | 'ruler-30' | 'protractor' | 'compass' | 'setsquare-45' | 'setsquare-30-60' | 'geometry' | 'text' | 'ruler' | 'setsquare' | 'divider' | 'angle-meter' | 'svg_node' | 'mermaid' | 'model_3d' | 'mindmap_node' | 'mindmap_edge';
  x: number;
  y: number;
  width?: number;
  height?: number;
  radius?: number;
  points?: number[];
  fill?: string;
  stroke: string;
  strokeWidth: number;
  text?: string;
  fontSize?: number;
  imageObj?: HTMLImageElement;
  svgRaw?: string;
  groupId?: string;
  isLocked?: boolean;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
  scene3D?: Scene3DData;
  hiddenPartIds?: string[];
  rotX?: number;
  rotY?: number;
  zoom3D?: number;
  explode3D?: number;
  showLabels3D?: boolean;
  animationSvg?: string;
  animationTitle?: string;
  isAnimated?: boolean;
  isPlaying?: boolean;
  mindMapMeta?: MindMapShapeMeta;
}

export interface LineObj {
  id: string;
  points: number[];
  pressures?: number[];
  color: string;
  brushSize: number;
  tool: 'pen' | 'fountain_pen' | 'brush_pen' | 'calligraphy_pen' | 'pencil' | 'marker' | 'highlighter' | 'eraser' | 'formula_pen';
  x?: number;
  y?: number;
  groupId?: string;
  isLocked?: boolean;
  scaleX?: number;
  scaleY?: number;
  rotation?: number;
  tension?: number;
}

export interface StickyNoteObj {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  color?: string;
  text: string;
}

export interface Slide {
  id: string | number;
  name?: string;
  title?: string;
  backgroundColor?: string;
  backgroundPattern?: 'plain' | 'grid' | 'dot' | 'graph' | 'ruled';
  shapes: ShapeObj[];
  lines: LineObj[];
  stickies: StickyNoteObj[];
}

declare const mermaid: any;

/**
 * Client-side SVG Sanitizer — strips scripts, event handlers, foreignObject, and unsafe URIs
 */
function sanitizeSvgClient(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  let s = rawSvg.trim();
  const match = s.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return '';
  s = match[0];
  s = s
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*["']\s*(?:javascript|data:text\/html|vbscript):[^"']*["']/gi, '');
  if (!/xmlns\s*=/i.test(s)) {
    s = s.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return s;
}

/**
 * Renders a structured 3D educational scene to a crisp SVG string using 3D rotation matrices and depth sorting.
 * Strictly checks every property with full defensive null guards to prevent any undefined runtime crashes.
 */
function renderScene3DToSvg(
  scene?: Scene3DData | null,
  rotXDeg: number = 22,
  rotYDeg: number = -32,
  zoom: number = 1,
  explode: number = 0,
  showLabels: boolean = true
): string {
  if (!scene || typeof scene !== 'object') {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 480" width="680" height="480"><rect width="680" height="480" fill="#090d16" rx="18"/><text x="340" y="240" fill="#94a3b8" font-family="sans-serif" font-size="16" text-anchor="middle">3D Educational Model</text></svg>';
  }

  const W = 680;
  const H = 480;
  const cx = W / 2;
  const cy = H / 2 + 10;

  const safeParts = Array.isArray(scene.parts) ? scene.parts : [];
  const coords = safeParts.flatMap((p: any) => [
    Math.abs(p?.position?.[0] || 0) + (p?.dimensions?.[0] || 0) * 0.5,
    Math.abs(p?.position?.[1] || 0) + (p?.dimensions?.[1] || 0) * 0.5,
    Math.abs(p?.position?.[2] || 0) + (p?.dimensions?.[2] || 0) * 0.5,
  ]);
  const maxExtent = Math.max(1, ...coords);
  const baseScale = maxExtent > 12 ? 145 / maxExtent : 68;
  const scale = baseScale * Math.max(0.4, Math.min(3, zoom || 1));

  const radX = ((rotXDeg || 22) * Math.PI) / 180;
  const radY = ((rotYDeg || -32) * Math.PI) / 180;
  const cosX = Math.cos(radX), sinX = Math.sin(radX);
  const cosY = Math.cos(radY), sinY = Math.sin(radY);

  const project = (pt: [number, number, number]): { x: number; y: number; z: number } => {
    const px = Array.isArray(pt) && typeof pt[0] === 'number' ? pt[0] : 0;
    const py = Array.isArray(pt) && typeof pt[1] === 'number' ? pt[1] : 0;
    const pz = Array.isArray(pt) && typeof pt[2] === 'number' ? pt[2] : 0;
    // Rotate around Y
    const x1 = px * cosY + pz * sinY;
    const z1 = -px * sinY + pz * cosY;
    const y1 = py;
    // Rotate around X
    const y2 = y1 * cosX - z1 * sinX;
    const z2 = y1 * sinX + z1 * cosX;
    const perspective = 6.5 / Math.max(2.5, 6.5 - z2 * 0.0035);
    return {
      x: Number((cx + x1 * scale * perspective).toFixed(1)),
      y: Number((cy - y2 * scale * perspective).toFixed(1)),
      z: z2
    };
  };

  const escapeXml = (str: any) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const elements: { z: number; svg: string }[] = [];

  // Reference 3D floor grid
  const gridRange = maxExtent > 12 ? 120 : 2;
  const gridStep = gridRange / 2;
  for (let g = -gridRange; g <= gridRange; g += gridStep) {
    const p1 = project([g, -gridRange * 0.75, -gridRange]);
    const p2 = project([g, -gridRange * 0.75, gridRange]);
    const p3 = project([-gridRange, -gridRange * 0.75, g]);
    const p4 = project([gridRange, -gridRange * 0.75, g]);
    elements.push({
      z: -999,
      svg: `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#1e293b" stroke-width="1" stroke-dasharray="3,3" />
            <line x1="${p3.x}" y1="${p3.y}" x2="${p4.x}" y2="${p4.y}" stroke="#1e293b" stroke-width="1" stroke-dasharray="3,3" />`
    });
  }

  // Build part lookup map
  const partMap = new Map<string, any>();
  safeParts.forEach((p: any, idx: number) => {
    if (p) partMap.set(p.id || `part_${idx}`, p);
  });

  // Connections / bonds / flow vectors
  if (Array.isArray(scene.connections)) {
    for (const conn of scene.connections) {
      if (!conn) continue;
      let fCoord: [number, number, number] | null = null;
      let tCoord: [number, number, number] | null = null;

      if (Array.isArray(conn.from) && conn.from.length >= 3) {
        fCoord = conn.from;
      } else if (conn.fromId && partMap.has(conn.fromId)) {
        const fp = partMap.get(conn.fromId)!;
        fCoord = Array.isArray(fp.position) ? fp.position : [0, 0, 0];
      }

      if (Array.isArray(conn.to) && conn.to.length >= 3) {
        tCoord = conn.to;
      } else if (conn.toId && partMap.has(conn.toId)) {
        const tp = partMap.get(conn.toId)!;
        tCoord = Array.isArray(tp.position) ? tp.position : [0, 0, 0];
      }

      if (!fCoord || !tCoord) continue;

      const f: [number, number, number] = [
        (fCoord[0] || 0) * (1 + (explode || 0) * 0.4),
        (fCoord[1] || 0) * (1 + (explode || 0) * 0.4),
        (fCoord[2] || 0) * (1 + (explode || 0) * 0.4)
      ];
      const t: [number, number, number] = [
        (tCoord[0] || 0) * (1 + (explode || 0) * 0.4),
        (tCoord[1] || 0) * (1 + (explode || 0) * 0.4),
        (tCoord[2] || 0) * (1 + (explode || 0) * 0.4)
      ];

      const p1 = project(f);
      const p2 = project(t);
      const avgZ = (p1.z + p2.z) / 2 - 0.1;
      const mx = ((p1.x + p2.x) / 2).toFixed(1);
      const my = ((p1.y + p2.y) / 2 - 8).toFixed(1);
      elements.push({
        z: avgZ,
        svg: `<g>
          <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${conn.color || '#38bdf8'}" stroke-width="3" stroke-linecap="round" />
          ${showLabels && conn.label ? `<text x="${mx}" y="${my}" fill="${conn.color || '#e2e8f0'}" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${escapeXml(conn.label)}</text>` : ''}
        </g>`
      });
    }
  }

  // Render each 3D part
  for (const part of safeParts) {
    if (!part) continue;
    const partPos = Array.isArray(part.position) ? part.position : [0, 0, 0];
    const pos: [number, number, number] = [
      (partPos[0] || 0) * (1 + (explode || 0) * 0.5),
      (partPos[1] || 0) * (1 + (explode || 0) * 0.5),
      (partPos[2] || 0) * (1 + (explode || 0) * 0.5)
    ];
    const dims = Array.isArray(part.dimensions) ? part.dimensions : [30, 30, 30];
    const dx = dims[0] || 30, dy = dims[1] || 30, dz = dims[2] || 30;
    const center = project(pos);
    const col = part.color || '#6366f1';
    const op = typeof part.opacity === 'number' ? part.opacity : 0.88;
    const shapeType = part.shape || part.primitive || 'box';

    let shapeMarkup = '';

    if (shapeType === 'sphere') {
      const r = Math.max(8, (dx * 0.5) * scale * 0.88);
      shapeMarkup = `
        <circle cx="${center.x}" cy="${center.y}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="${op}" stroke="#ffffff" stroke-width="1.5" stroke-opacity="0.75" />
        <ellipse cx="${center.x}" cy="${center.y}" rx="${r.toFixed(1)}" ry="${(r * 0.36).toFixed(1)}" fill="none" stroke="#ffffff" stroke-width="1" stroke-dasharray="4,3" stroke-opacity="0.55" />
        <circle cx="${(center.x - r * 0.3).toFixed(1)}" cy="${(center.y - r * 0.3).toFixed(1)}" r="${(r * 0.22).toFixed(1)}" fill="#ffffff" fill-opacity="0.4" />
      `;
    } else if (shapeType === 'torus' || shapeType === 'ring') {
      const rx = Math.max(14, (dx * 0.5) * scale * 0.88);
      const ry = Math.max(6, rx * 0.35);
      shapeMarkup = `
        <ellipse cx="${center.x}" cy="${center.y}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="none" stroke="${col}" stroke-width="2.5" stroke-opacity="${op}" stroke-dasharray="6,4" />
      `;
    } else if (shapeType === 'hexagonal_prism') {
      const hw = dx * 0.5, hh = dy * 0.5;
      const topPts: { x: number; y: number }[] = [];
      const botPts: { x: number; y: number }[] = [];
      for (let a = 0; a < 6; a++) {
        const rad = (a * 60 * Math.PI) / 180;
        topPts.push(project([pos[0] + Math.cos(rad) * hw, pos[1] + hh, pos[2] + Math.sin(rad) * hw]));
        botPts.push(project([pos[0] + Math.cos(rad) * hw, pos[1] - hh, pos[2] + Math.sin(rad) * hw]));
      }
      const topStr = topPts.map(p => `${p.x},${p.y}`).join(' ');
      const botStr = botPts.map(p => `${p.x},${p.y}`).join(' ');
      shapeMarkup = `
        <polygon points="${botStr}" fill="${col}" fill-opacity="${op * 0.6}" stroke="#ffffff" stroke-width="1.2" />
        ${topPts.map((p, i) => {
          const next = (i + 1) % 6;
          return `<polygon points="${p.x},${p.y} ${topPts[next].x},${topPts[next].y} ${botPts[next].x},${botPts[next].y} ${botPts[i].x},${botPts[i].y}" fill="${col}" fill-opacity="${op * (0.7 + (i % 3) * 0.1)}" stroke="#ffffff" stroke-width="1.2" />`;
        }).join('')}
        <polygon points="${topStr}" fill="${col}" fill-opacity="${op * 0.95}" stroke="#ffffff" stroke-width="1.6" />
      `;
    } else if (shapeType === 'capsule') {
      const r = Math.max(8, (dx * 0.4) * scale * 0.88);
      const topC = project([pos[0], pos[1] + dy * 0.35, pos[2]]);
      const botC = project([pos[0], pos[1] - dy * 0.35, pos[2]]);
      shapeMarkup = `
        <rect x="${(topC.x - r).toFixed(1)}" y="${topC.y}" width="${(r * 2).toFixed(1)}" height="${Math.max(1, botC.y - topC.y)}" rx="${r.toFixed(1)}" fill="${col}" fill-opacity="${op}" stroke="#ffffff" stroke-width="1.4" />
        <circle cx="${topC.x}" cy="${topC.y}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="${op * 0.9}" stroke="#ffffff" stroke-width="1.2" />
        <circle cx="${botC.x}" cy="${botC.y}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="${op * 0.7}" stroke="#ffffff" stroke-width="1.2" />
      `;
    } else if (shapeType === 'cylinder') {
      const rx = Math.max(10, (dx * 0.5) * scale * 0.85);
      const ry = Math.max(5, rx * 0.32);
      const topC = project([pos[0], pos[1] + dy * 0.5, pos[2]]);
      const botC = project([pos[0], pos[1] - dy * 0.5, pos[2]]);
      shapeMarkup = `
        <ellipse cx="${botC.x}" cy="${botC.y}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${col}" fill-opacity="${op * 0.65}" stroke="#e2e8f0" stroke-width="1.4" />
        <path d="M ${(topC.x - rx).toFixed(1)} ${topC.y} L ${(botC.x - rx).toFixed(1)} ${botC.y} A ${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(botC.x + rx).toFixed(1)} ${botC.y} L ${(topC.x + rx).toFixed(1)} ${topC.y} Z" fill="${col}" fill-opacity="${op * 0.8}" stroke="#ffffff" stroke-width="1.4" />
        <ellipse cx="${topC.x}" cy="${topC.y}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${col}" fill-opacity="${op}" stroke="#ffffff" stroke-width="1.6" />
      `;
    } else if (shapeType === 'pyramid' || shapeType === 'cone') {
      const hw = dx * 0.5, hh = dy * 0.5, hd = dz * 0.5;
      const apex = project([pos[0], pos[1] + hh, pos[2]]);
      const b1 = project([pos[0] - hw, pos[1] - hh, pos[2] - hd]);
      const b2 = project([pos[0] + hw, pos[1] - hh, pos[2] - hd]);
      const b3 = project([pos[0] + hw, pos[1] - hh, pos[2] + hd]);
      const b4 = project([pos[0] - hw, pos[1] - hh, pos[2] + hd]);
      shapeMarkup = `
        <polygon points="${b1.x},${b1.y} ${b2.x},${b2.y} ${b3.x},${b3.y} ${b4.x},${b4.y}" fill="${col}" fill-opacity="${op * 0.5}" stroke="#e2e8f0" stroke-width="1.2" />
        <polygon points="${apex.x},${apex.y} ${b1.x},${b1.y} ${b2.x},${b2.y}" fill="${col}" fill-opacity="${op * 0.7}" stroke="#ffffff" stroke-width="1.5" />
        <polygon points="${apex.x},${apex.y} ${b2.x},${b2.y} ${b3.x},${b3.y}" fill="${col}" fill-opacity="${op * 0.85}" stroke="#ffffff" stroke-width="1.5" />
        <polygon points="${apex.x},${apex.y} ${b3.x},${b3.y} ${b4.x},${b4.y}" fill="${col}" fill-opacity="${op}" stroke="#ffffff" stroke-width="1.5" />
        <polygon points="${apex.x},${apex.y} ${b4.x},${b4.y} ${b1.x},${b1.y}" fill="${col}" fill-opacity="${op * 0.65}" stroke="#ffffff" stroke-width="1.5" />
      `;
    } else if (shapeType === 'prism' || shapeType === 'triangular_prism') {
      const hw = dx * 0.5, hh = dy * 0.5, hd = dz * 0.5;
      const f1 = project([pos[0], pos[1] + hh, pos[2] + hd]);
      const f2 = project([pos[0] - hw, pos[1] - hh, pos[2] + hd]);
      const f3 = project([pos[0] + hw, pos[1] - hh, pos[2] + hd]);
      const b1 = project([pos[0], pos[1] + hh, pos[2] - hd]);
      const b2 = project([pos[0] - hw, pos[1] - hh, pos[2] - hd]);
      const b3 = project([pos[0] + hw, pos[1] - hh, pos[2] - hd]);
      shapeMarkup = `
        <polygon points="${b1.x},${b1.y} ${b2.x},${b2.y} ${b3.x},${b3.y}" fill="${col}" fill-opacity="${op * 0.45}" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="4,3" />
        <polygon points="${f1.x},${f1.y} ${f3.x},${f3.y} ${b3.x},${b3.y} ${b1.x},${b1.y}" fill="${col}" fill-opacity="${op * 0.75}" stroke="#ffffff" stroke-width="1.5" />
        <polygon points="${f1.x},${f1.y} ${f2.x},${f2.y} ${b2.x},${b2.y} ${b1.x},${b1.y}" fill="${col}" fill-opacity="${op * 0.6}" stroke="#ffffff" stroke-width="1.5" />
        <polygon points="${f1.x},${f1.y} ${f2.x},${f2.y} ${f3.x},${f3.y}" fill="${col}" fill-opacity="${op * 0.9}" stroke="#ffffff" stroke-width="1.8" />
      `;
    } else {
      // 3D Box / Cuboid / Polyhedron
      const hw = dx * 0.5, hh = dy * 0.5, hd = dz * 0.5;
      const v = [
        project([pos[0] - hw, pos[1] - hh, pos[2] - hd]),
        project([pos[0] + hw, pos[1] - hh, pos[2] - hd]),
        project([pos[0] + hw, pos[1] + hh, pos[2] - hd]),
        project([pos[0] - hw, pos[1] + hh, pos[2] - hd]),
        project([pos[0] - hw, pos[1] - hh, pos[2] + hd]),
        project([pos[0] + hw, pos[1] - hh, pos[2] + hd]),
        project([pos[0] + hw, pos[1] + hh, pos[2] + hd]),
        project([pos[0] - hw, pos[1] + hh, pos[2] + hd]),
      ];
      const faces = [
        { idx: [0, 1, 2, 3], mult: 0.55 }, // back
        { idx: [0, 4, 7, 3], mult: 0.68 }, // left
        { idx: [1, 5, 6, 2], mult: 0.78 }, // right
        { idx: [0, 1, 5, 4], mult: 0.60 }, // bottom
        { idx: [3, 2, 6, 7], mult: 0.95 }, // top
        { idx: [4, 5, 6, 7], mult: 0.88 }, // front
      ].map(f => ({
        ...f,
        z: f.idx.reduce((acc, i) => acc + (v[i]?.z || 0), 0) / 4
      })).sort((a, b) => a.z - b.z);

      shapeMarkup = faces.map(f => {
        const pts = f.idx.map(i => `${v[i]?.x || 0},${v[i]?.y || 0}`).join(' ');
        return `<polygon points="${pts}" fill="${col}" fill-opacity="${(op * f.mult).toFixed(2)}" stroke="#ffffff" stroke-width="1.3" stroke-opacity="0.75" />`;
      }).join('\n');
    }

    const labelMarkup = showLabels && part.label
      ? `<g>
          <rect x="${(center.x - (part.label.length * 3.4 + 10)).toFixed(1)}" y="${(center.y - 11).toFixed(1)}" width="${(part.label.length * 6.8 + 20).toFixed(1)}" height="20" rx="6" fill="#0f172a" fill-opacity="0.86" stroke="${col}" stroke-width="1.2" />
          <text x="${center.x}" y="${(center.y + 3).toFixed(1)}" fill="#f8fafc" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${escapeXml(part.label)}</text>
        </g>`
      : '';

    elements.push({
      z: center.z,
      svg: `<g>${shapeMarkup}${labelMarkup}</g>`
    });
  }

  elements.sort((a, b) => a.z - b.z);

  const notesList = Array.isArray(scene.educationalNotes) ? scene.educationalNotes : Array.isArray(scene.formulas) ? scene.formulas : [];
  const notesFooter = notesList.slice(0, 2).map((n, i) =>
    `<text x="24" y="${438 + i * 18}" fill="#94a3b8" font-family="sans-serif" font-size="11">• ${escapeXml(n)}</text>`
  ).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <rect width="${W}" height="${H}" rx="18" fill="#090d16" stroke="#334155" stroke-width="2" />
    <rect x="16" y="14" width="${W - 32}" height="42" rx="10" fill="#0f172a" stroke="#1e293b" stroke-width="1" />
    <text x="30" y="34" fill="#f8fafc" font-family="sans-serif" font-size="15" font-weight="bold">🧊 ${escapeXml(scene.title || '3D Educational Model')}</text>
    <text x="30" y="49" fill="#38bdf8" font-family="monospace" font-size="10">${escapeXml(scene.description || scene.subtitle || '')}</text>
    <text x="${W - 28}" y="38" fill="#818cf8" font-family="monospace" font-size="10" text-anchor="end">Pitch ${Math.round(rotXDeg)}° · Yaw ${Math.round(rotYDeg)}°</text>
    ${elements.map(e => e.svg).join('\n')}
    ${notesFooter}
  </svg>`;
}


export const ERASER_SIZE = 24;

export const Whiteboard2 = ({ onClose, currentUser }: any) => {
  // 1. All Component State & Refs Declared First
  const [slides, setSlides] = useState<Slide[]>(() => [
    { id: 'slide_1', title: 'Slide 1', name: 'Slide 1', shapes: [], lines: [], stickies: [] }
  ]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [undoStack, setUndoStack] = useState<Slide[][]>([]);
  const [redoStack, setRedoStack] = useState<Slide[][]>([]);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [isPresentationMode, setIsPresentationMode] = useState(false);
  const [thumbnailsOpen, setThumbnailsOpen] = useState(false);

  // Cloud + Scoped IndexedDB Local Document Lifecycle & Serialized Autosave State
  const [activeCloudDocId, setActiveCloudDocId] = useState<string | null>(null);
  const [activeLocalDocId, setActiveLocalDocId] = useState<string>(() =>
    getActiveLocalBoardPointer(currentUser) || generateLocalWhiteboardId()
  );
  const [cloudDocTitle, setCloudDocTitle] = useState<string>('Untitled Whiteboard');
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | undefined>(undefined);
  const expectedUpdatedAtRef = useRef<string | undefined>(undefined);
  const expectedRevisionRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    expectedUpdatedAtRef.current = expectedUpdatedAt;
  }, [expectedUpdatedAt]);
  const [cloudSaveStatus, setCloudSaveStatus] = useState<CloudSaveStatus>('idle');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const saveSeqRef = useRef(0);
  const isCloudDirtyRef = useRef(false);
  const cloudSaveInFlightRef = useRef(false);
  const pendingCloudSaveRef = useRef(false);
  const localHydratedRef = useRef(false);
  const latestSlidesRef = useRef(slides);
  latestSlidesRef.current = slides;
  const latestCloudTitleRef = useRef(cloudDocTitle);
  latestCloudTitleRef.current = cloudDocTitle;
  const latestCloudDocIdRef = useRef(activeCloudDocId);
  latestCloudDocIdRef.current = activeCloudDocId;
  const latestLocalDocIdRef = useRef(activeLocalDocId);
  latestLocalDocIdRef.current = activeLocalDocId;
  const lastPressureRef = useRef<number>(DEFAULT_MOUSE_PRESSURE);
  const latestPointerInfoRef = useRef<{ pointerType: string; pressure: number } | null>(null);

  const [selectedIds, setSelectedIds] = useState<{ id: string; type: 'shape' | 'line' }[]>([]);
  const selectedIdsRef = useRef<{ id: string; type: 'shape' | 'line' }[]>([]);
  useEffect(() => {
    selectedIdsRef.current = selectedIds;
  }, [selectedIds]);
  const selectedObj = selectedIds.length > 0 ? selectedIds[0] : null;
  const setSelectedObj = (item: { id: string; type: 'shape' | 'line' } | null) => {
    const next = item ? [item] : [];
    selectedIdsRef.current = next;
    setSelectedIds(next);
  };

  const [selectionMode, setSelectionMode] = useState<'intersect' | 'contain'>('intersect');
  const [marqueeRect, setMarqueeRect] = useState<{
    visible: boolean;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }>({ visible: false, x1: 0, y1: 0, x2: 0, y2: 0 });
  const marqueeRectRef = useRef<{ visible: boolean; x1: number; y1: number; x2: number; y2: number }>({ visible: false, x1: 0, y1: 0, x2: 0, y2: 0 });
  const isMarqueeSelecting = useRef(false);

  // Interactive Three.js 3D WebGL Scene Studio Modal & Simulation Lab
  const [interactive3DScene, setInteractive3DScene] = useState<Educational3DScene | null>(null);
  const [active3DShapeId, setActive3DShapeId] = useState<string | null>(null);
  const [simulationLabOpen, setSimulationLabOpen] = useState(false);

  // Contextual Selection AI Studio Modal state
  const [isRunningSelectionAI, setIsRunningSelectionAI] = useState(false);
  const [selectionModalOpen, setSelectionModalOpen] = useState(false);
  const [selectionModalTab, setSelectionModalTab] = useState<SelectionActionTab>('ask');
  const [selectionSnapshotUrl, setSelectionSnapshotUrl] = useState<string | null>(null);
  const [selectionSummaryText, setSelectionSummaryText] = useState<string>('');
  const [selectionLoading, setSelectionLoading] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [selectionAskQuestion, setSelectionAskQuestion] = useState('');
  const [selectionAskResult, setSelectionAskResult] = useState<{
    answerMarkdown: string;
    detectedSubject?: string;
    relatedTopics: any[];
    searchQueries: string[];
  } | null>(null);
  const [selectionAnimateResult, setSelectionAnimateResult] = useState<{
    title: string;
    caption: string;
    animationSvg: string;
  } | null>(null);
  const [selectionMindMapResult, setSelectionMindMapResult] = useState<MindMapSpec | null>(null);
  const [selectionNotesResult, setSelectionNotesResult] = useState<{
    title: string;
    summary: string;
    notesMarkdown: string;
    sections: { heading: string; bullets: string[] }[];
    ambiguities?: string[];
  } | null>(null);
  const [selection3DResult, setSelection3DResult] = useState<Educational3DScene | null>(null);

  // Mind Map Rich Node Editor Modal state
  const [mindMapEditModal, setMindMapEditModal] = useState<{
    open: boolean;
    shapeId: string;
    title: string;
    icon: string;
    description: string;
    notes: string;
    link: string;
  }>({ open: false, shapeId: '', title: '', icon: '', description: '', notes: '', link: '' });
  
  const [tool, setTool] = useState<WhiteboardToolType>('pen');
  const [subToolbarOpen, setSubToolbarOpen] = useState<boolean>(false);
  const [palmMode, setPalmMode] = useState<PalmInputMode>('auto_reject');
  const [shapeType, setShapeType] = useState<WhiteboardShapeType>('rect');
  const [brushColor, setBrushColor] = useState('#ffffff');
  const [brushSize, setBrushSize] = useState(4);
  const [shapeFill, setShapeFill] = useState<string>('transparent');
  const [eraserSize, setEraserSize] = useState<number>(ERASER_SIZE);
  
  const [backgroundColor, setBackgroundColor] = useState<string>('#0f172a');
  const [backgroundPattern, setBackgroundPattern] = useState<'plain' | 'grid' | 'dot' | 'graph' | 'ruled'>('plain');
  const [snapToGrid, setSnapToGrid] = useState<boolean>(false);
  const [aiShapeAssistant, setAiShapeAssistant] = useState<boolean>(false);
  
  // Active Eraser Visibility & Ray State
  const [isActivelyErasing, setIsActivelyErasing] = useState(false);
  const [activeEraserPos, setActiveEraserPos] = useState<{ x: number; y: number } | null>(null);
  const [areaEraserRayPoints, setAreaEraserRayPoints] = useState<number[]>([]);
  const areaEraserRayRef = useRef<number[]>([]);
  const [cloudBrowserOpen, setCloudBrowserOpen] = useState(false);

  // Multi-Touch, Two-Finger Navigation, Buffered Single-Touch & Stylus/Palm Rejection Engine
  const lastTouchTimeRef = useRef<number>(0);
  const lastStylusTimeRef = useRef<number>(0);
  const lastStrokeStartTimeRef = useRef<number>(0);
  const currentDrawingLineIdRef = useRef<string | null>(null);
  const pendingTouchStrokeRef = useRef<{
    line: LineObj;
    startScreenX: number;
    startScreenY: number;
    pointerType: string;
  } | null>(null);
  const gestureModeRef = useRef<'idle' | 'drawing' | 'three_finger_erase' | 'palm_erase' | 'two_finger_pinch_pan' | 'area_ray_erase'>('idle');
  const twoFingerTouchRef = useRef<{
    startDist: number;
    startCenter: { x: number; y: number };
    startScale: number;
    startStagePos: { x: number; y: number };
  } | null>(null);
  const touchLiftCooldownRef = useRef<number>(0);

  // Formula Pen Handwriting Recognition state & debounce refs
  const formulaStrokeIdsRef = useRef<string[]>([]);
  const formulaConvertTimeoutRef = useRef<any>(null);

  // Magic Pen Cancellation Controller
  const magicPenAbortRef = useRef<AbortController | null>(null);

  // Multi-Object Synchronous Drag Movement
  const dragStartPosMapRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const dragActiveNodeStartRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const [aiTip, setAiTip] = useState<string | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  const [aiPromptOpen, setAiPromptOpen] = useState(false);
  const [aiPromptQuery, setAiPromptQuery] = useState('');
  const [isGeneratingDiagram, setIsGeneratingDiagram] = useState(false);
  const [aiToolType, setAiToolType] = useState<'auto' | 'svg' | '3d' | 'mermaid' | 'diagram' | 'mindmap' | 'assistant'>('auto');

  // Verified Asset Library ("AI Board") & File Manager States
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [aiAssetDialogOpen, setAiAssetDialogOpen] = useState(false);
  const [assetDialogInitialQuery, setAssetDialogInitialQuery] = useState('');
  const [assetDialogInitialCategory, setAssetDialogInitialCategory] = useState('All');
  const [saveDocModalOpen, setSaveDocModalOpen] = useState(false);
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const loadDocInputRef = useRef<HTMLInputElement>(null);
  const hasPushedEraserHistory = useRef(false);

  // Verified 3D Library & Request Hub State
  const [threeDHubOpen, setThreeDHubOpen] = useState(false);
  const [threeDHubUnavailableAlert, setThreeDHubUnavailableAlert] = useState(false);
  const [threeDQueryTopic, setThreeDQueryTopic] = useState('');

  // 3D Model Request & Urgent Notification Modal State
  const [modelRequestOpen, setModelRequestOpen] = useState(false);
  const [modelRequestTopic, setModelRequestTopic] = useState('');
  const [modelRequestType, setModelRequestType] = useState<'normal' | 'urgent'>('normal');
  const [modelRequestPurpose, setModelRequestPurpose] = useState('');
  const [modelRequestDeadline, setModelRequestDeadline] = useState('');
  const [modelRequestSubmitting, setModelRequestSubmitting] = useState(false);
  const [modelRequestFeedback, setModelRequestFeedback] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: window.innerWidth, height: window.innerHeight - 120 });
  
  const [textModal, setTextModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    x?: number;
    y?: number;
    shapeId?: string;
    value: string;
  }>({ open: false, mode: 'create', value: '' });

  const [magicPenModal, setMagicPenModal] = useState<{
    open: boolean;
    prompt: string;
    loading: boolean;
    error: string | null;
    mode: 'auto' | '2d' | '3d';
  }>({ open: false, prompt: '', loading: false, error: null, mode: 'auto' });


  const [isMagicPenDrawing, setIsMagicPenDrawing] = useState<string | null>(null);

  const stageRef = useRef<any>(null);
  const trRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDrawing = useRef(false);

  const handle3DModelRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modelRequestTopic.trim()) return;
    setModelRequestSubmitting(true);
    setModelRequestFeedback(null);
    try {
      const resp = await fetch('/api/3d-model-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: modelRequestType,
          subject: modelRequestTopic,
          requesterName: currentUser?.name || 'StudentOS User',
          userRole: currentUser?.role || 'student',
          schoolId: currentUser?.school_id || 'default_school',
          urgencyDeadline: modelRequestDeadline,
          educationalPurpose: modelRequestPurpose
        })
      });
      const data = await resp.json();
      if (data?.success) {
        setModelRequestFeedback(data.message || 'Request submitted successfully.');
        setTimeout(() => {
          setModelRequestOpen(false);
          setModelRequestFeedback(null);
        }, 2200);
      } else {
        setModelRequestFeedback('⚠️ Request submission failed. Please try again.');
      }
    } catch {
      setModelRequestFeedback('⚠️ Request submission failed. Please try again.');
    } finally {
      setModelRequestSubmitting(false);
    }
  };


  // Rehydrate SVG & 3D shapes from svgRaw/scene3D when loading slides
  useEffect(() => {
    const activeSlide = slides[activeSlideIdx];
    if (!activeSlide) return;
    activeSlide.shapes.forEach((sh) => {
      if ((sh.type === 'svg_node' || sh.type === 'model_3d') && !sh.imageObj) {
        let raw = sh.svgRaw || '';
        if (sh.type === 'model_3d' && sh.scene3D) {
          const hiddenSet = new Set(sh.hiddenPartIds || []);
          const visibleScene = hiddenSet.size > 0
            ? {
                ...sh.scene3D,
                parts: sh.scene3D.parts.filter(p => !hiddenSet.has(p.id)),
                connections: (sh.scene3D.connections || []).filter(c => !hiddenSet.has(c.fromId) && !hiddenSet.has(c.toId))
              }
            : sh.scene3D;
          raw = renderScene3DToSvg(
            visibleScene,
            sh.rotX ?? 22,
            sh.rotY ?? -32,
            sh.zoom3D ?? 1,
            sh.explode3D ?? 0,
            sh.showLabels3D ?? true
          );
        }
        const safeSvg = sanitizeSvgClient(raw);
        if (safeSvg) {
          const img = new Image();
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(safeSvg);
          img.onload = () => {
            setSlides(prev => {
              const next = [...prev];
              const sl = next[activeSlideIdx];
              if (!sl) return prev;
              const target = sl.shapes.find(item => item.id === sh.id);
              if (target) target.imageObj = img;
              return next;
            });
          };
        }
      }
    });
  }, [activeSlideIdx, slides.length]);

  // 2. Helper Functions
  const cloneSlides = (src: Slide[]): Slide[] =>
    src.map(sl => ({
      ...sl,
      shapes: sl.shapes.map(sh => ({ ...sh, points: sh.points ? [...sh.points] : undefined })),
      lines: sl.lines.map(ln => ({ ...ln, points: [...ln.points] })),
      stickies: [...(sl.stickies || [])]
    }));

  const pushHistory = () => {
    setUndoStack(prev => [...prev.slice(-29), cloneSlides(slides)]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack(prev => [...prev, cloneSlides(slides)]);
    setUndoStack(prev => prev.slice(0, -1));
    setSlides(previous);
    setSelectedIds([]);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack(prev => [...prev, cloneSlides(slides)]);
    setRedoStack(prev => prev.slice(0, -1));
    setSlides(next);
    setSelectedIds([]);
  };

  const handleMagicDrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const promptText = magicPenModal.prompt.trim();
    if (!promptText) return;

    magicPenAbortRef.current?.abort();
    const controller = new AbortController();
    magicPenAbortRef.current = controller;
    setMagicPenModal(prev => ({ ...prev, loading: true, error: null }));

    const is3D =
      magicPenModal.mode === '3d' ||
      (magicPenModal.mode !== '2d' &&
        /\b(3d|three[-\s]dimensional|3[-\s]d|interactive\s*3d|3d\s*model|3d\s*scene|3d\s*representation|convert\s*(?:this\s*)?to\s*3d|make\s*(?:a\s*)?3d|in\s*3d)\b/i.test(
          promptText
        ));

    const timeoutId = setTimeout(() => controller.abort(), 75000);

    if (is3D) {
      try {
        const authHeaders = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
        const res3D = await fetch('/api/ai/whiteboard-3d', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            query: promptText,
            prompt: promptText,
            whiteboardDocId: activeCloudDocId || undefined,
            ownerId: currentUser?.id || undefined,
            schoolId: currentUser?.school_id || undefined,
            actorRole: currentUser?.role || 'student'
          }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        const data3D = await res3D.json().catch(() => null);
        if (res3D.ok && data3D?.success && data3D?.scene) {
          const repaired3D = validateAndRepairScene3D(data3D.scene);
          const viewCenterX = (-stagePos.x + canvasSize.width / 2) / stageScale - 290;
          const viewCenterY = (-stagePos.y + canvasSize.height / 2) / stageScale - 200;
          insert3DModelOnBoard(repaired3D, Math.round(viewCenterX), Math.round(viewCenterY));
          setInteractive3DScene(repaired3D as Educational3DScene);
          setMagicPenModal({ open: false, prompt: '', loading: false, error: null, mode: 'auto' });
          setAiTip(`✨ Generated 3D model "${repaired3D.title}" on Whiteboard!`);
          return;
        } else {
          setMagicPenModal(prev => ({
            ...prev,
            error: data3D?.error || `3D model generation failed (${res3D.status})`,
            loading: false
          }));
          return;
        }
      } catch (fErr: any) {
        clearTimeout(timeoutId);
        if (fErr?.name === 'AbortError' && magicPenAbortRef.current !== controller) return;
        setMagicPenModal(prev => ({
          ...prev,
          error: fErr?.name === 'AbortError' ? '3D Model generation request timed out.' : 'Could not reach 3D model generator.',
          loading: false
        }));
        return;
      } finally {
        if (magicPenAbortRef.current === controller) {
          magicPenAbortRef.current = null;
        }
      }
    }

    try {
      let rawStrokes: any[] = [];

      try {
        const authHeaders = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
        const res = await fetch('/api/ai/magic-draw', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ prompt: promptText, mode: magicPenModal.mode }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success && data?.is3D && data?.scene) {
          const repaired3D = validateAndRepairScene3D(data.scene);
          const viewCenterX = (-stagePos.x + canvasSize.width / 2) / stageScale - 290;
          const viewCenterY = (-stagePos.y + canvasSize.height / 2) / stageScale - 200;
          insert3DModelOnBoard(repaired3D, Math.round(viewCenterX), Math.round(viewCenterY));
          setInteractive3DScene(repaired3D as Educational3DScene);
          setMagicPenModal({ open: false, prompt: '', loading: false, error: null, mode: 'auto' });
          setAiTip(`✨ Generated 3D model "${repaired3D.title}" on Whiteboard!`);
          return;
        } else if (res.ok && data?.success && Array.isArray(data.strokes) && data.strokes.length >= 1) {
          rawStrokes = data.strokes;
        } else {
          setMagicPenModal({
            open: true,
            prompt: promptText,
            mode: magicPenModal.mode,
            error: data?.error || `Magic Pen request failed (${res.status})`,
            loading: false
          });
          return;
        }

      } catch (fErr: any) {
        clearTimeout(timeoutId);
        if (fErr?.name === 'AbortError' && magicPenAbortRef.current !== controller) {
          return;
        }
        console.warn('[Magic Pen Client Fetch] Cancelled or failed:', fErr);
        setMagicPenModal({
          open: true,
          prompt: promptText,
          mode: magicPenModal.mode || 'auto',
          error: fErr?.name === 'AbortError' ? 'Magic Pen request cancelled or timed out.' : 'Could not reach Magic Pen service.',
          loading: false
        });
        return;
      } finally {
        if (magicPenAbortRef.current === controller) {
          magicPenAbortRef.current = null;
        }
      }

      if (!rawStrokes || rawStrokes.length < 1) {
        setMagicPenModal({ open: true, prompt: promptText, error: 'Could not generate vector strokes for that prompt.', loading: false, mode: magicPenModal.mode || 'auto' });
        return;
      }


      type DrawItem = { kind: 'line'; data: LineObj } | { kind: 'shape'; data: ShapeObj };
      const drawItems: DrawItem[] = [];

      const viewCenterX = (-stagePos.x + canvasSize.width / 2) / stageScale;
      const viewCenterY = (-stagePos.y + canvasSize.height / 2) / stageScale;
      const offsetX = viewCenterX - 450;
      const offsetY = viewCenterY - 300;
      const toWorldX = (v: number) => (typeof v === 'number' && isFinite(v) ? v : 450) + offsetX;
      const toWorldY = (v: number) => (typeof v === 'number' && isFinite(v) ? v : 300) + offsetY;
      const mapPts = (pts: number[]) => pts.map((p, pIdx) => (pIdx % 2 === 0 ? toWorldX(p) : toWorldY(p)));

      rawStrokes.forEach((stroke: any, idx: number) => {
        const id = 'magic_' + Math.random().toString(36).substring(2, 9) + '_' + idx;
        const color = stroke.color || '#38bdf8';
        const size = Number(stroke.size || stroke.brushSize) || 3;
        const rawType = String(stroke.type || '').toLowerCase();
        const fallbackPts =
          Array.isArray(stroke.points)
            ? stroke.points
            : (typeof stroke.x1 === 'number' && typeof stroke.y1 === 'number' && typeof stroke.x2 === 'number' && typeof stroke.y2 === 'number')
            ? [stroke.x1, stroke.y1, stroke.x2, stroke.y2]
            : null;

        if ((rawType === 'line' || rawType === 'polyline') && Array.isArray(fallbackPts) && fallbackPts.length >= 4) {
          drawItems.push({
            kind: 'line',
            data: {
              id,
              points: mapPts(fallbackPts),
              color,
              brushSize: size,
              tool: 'pen',
              tension: 0.3
            }
          });
        } else if ((rawType === 'curve' || rawType === 'path' || rawType === 'freehand' || rawType === 'stroke') && Array.isArray(fallbackPts) && fallbackPts.length >= 4) {
          drawItems.push({
            kind: 'line',
            data: {
              id,
              points: mapPts(fallbackPts),
              color,
              brushSize: size,
              tool: 'pen',
              tension: 0.5
            }
          });
        } else if (rawType === 'arrow' && Array.isArray(fallbackPts) && fallbackPts.length >= 4) {
          drawItems.push({
            kind: 'shape',
            data: {
              id,
              type: 'arrow',
              x: 0,
              y: 0,
              points: mapPts(fallbackPts),
              stroke: color,
              strokeWidth: size
            }
          });
        } else if ((rawType === 'polygon' || rawType === 'triangle') && Array.isArray(fallbackPts) && fallbackPts.length >= 6) {
          drawItems.push({
            kind: 'shape',
            data: {
              id,
              type: rawType === 'triangle' ? 'triangle' : 'polygon',
              x: 0,
              y: 0,
              points: mapPts(fallbackPts),
              stroke: color,
              strokeWidth: size,
              fill: stroke.fill || 'transparent'
            }
          });
        } else if (rawType === 'triangle' || rawType === 'pentagon' || rawType === 'star') {
          drawItems.push({
            kind: 'shape',
            data: {
              id,
              type: rawType as any,
              x: toWorldX(stroke.x ?? 450),
              y: toWorldY(stroke.y ?? 300),
              radius: Math.min(240, Math.max(12, Number(stroke.radius) || 40)),
              stroke: color,
              strokeWidth: size,
              fill: stroke.fill || 'transparent'
            }
          });
        } else if (rawType === 'circle') {
          const cx = toWorldX(stroke.x ?? 450);
          const cy = toWorldY(stroke.y ?? 300);
          const radius = Math.min(280, Math.max(8, Number(stroke.radius) || 45));
          drawItems.push({
            kind: 'shape',
            data: {
              id,
              type: 'circle',
              x: cx,
              y: cy,
              radius,
              stroke: color,
              strokeWidth: size,
              fill: stroke.fill || 'transparent'
            }
          });
        } else if (rawType === 'ellipse' || rawType === 'oval') {
          const cx = toWorldX(stroke.x ?? 450);
          const cy = toWorldY(stroke.y ?? 300);
          const rx = Math.min(300, stroke.radiusX ?? (stroke.width ? stroke.width / 2 : (stroke.radius ?? 50)));
          const ry = Math.min(220, stroke.radiusY ?? (stroke.height ? stroke.height / 2 : (stroke.radius ?? 30)));
          drawItems.push({
            kind: 'shape',
            data: {
              id,
              type: 'ellipse',
              x: cx,
              y: cy,
              width: rx * 2,
              height: ry * 2,
              stroke: color,
              strokeWidth: size,
              fill: stroke.fill || 'transparent'
            }
          });
        } else if (rawType === 'rect' || rawType === 'rectangle' || rawType === 'square') {
          drawItems.push({
            kind: 'shape',
            data: {
              id,
              type: rawType === 'square' ? 'square' : 'rect',
              x: toWorldX(stroke.x ?? 350),
              y: toWorldY(stroke.y ?? 240),
              width: Math.max(12, Number(stroke.width ?? stroke.size) || 120),
              height: Math.max(12, Number(stroke.height ?? stroke.size) || 80),
              stroke: color,
              strokeWidth: size,
              fill: stroke.fill || 'transparent'
            }
          });
        } else if (rawType === 'label' || rawType === 'text') {
          const rawSize = Number(stroke.size || stroke.fontSize) || 13;
          const cappedSize = Math.max(11, Math.min(20, rawSize));
          drawItems.push({
            kind: 'shape',
            data: {
              id,
              type: 'text',
              x: toWorldX(stroke.x ?? 350),
              y: toWorldY(stroke.y ?? 240),
              text: String(stroke.text || ''),
              stroke: color,
              strokeWidth: 1,
              fill: color,
              fontSize: cappedSize
            }
          });
        }
      });

      if (drawItems.length === 0) {
        setIsMagicPenDrawing(null);
        setMagicPenModal({
          open: true,
          prompt: promptText,
          error: 'Magic Pen received an empty or unsupported drawing structure. Try a more specific prompt.',
          loading: false,
          mode: magicPenModal.mode || 'auto'
        });
        return;
      }

      setMagicPenModal({ open: false, prompt: '', loading: false, error: null, mode: 'auto' });
      setIsMagicPenDrawing(promptText);
      pushHistory();

      const targetSlideIdx = activeSlideIdx;
      const batchLines = drawItems.filter((i): i is { kind: 'line'; data: LineObj } => i.kind === 'line').map(i => i.data);
      const batchShapes = drawItems.filter((i): i is { kind: 'shape'; data: ShapeObj } => i.kind === 'shape').map(i => i.data);

      setSlides(prev => {
        const next = [...prev];
        const sl = next[targetSlideIdx];
        if (!sl) return prev;
        next[targetSlideIdx] = {
          ...sl,
          lines: [...sl.lines, ...batchLines],
          shapes: [...sl.shapes, ...batchShapes]
        };
        return next;
      });
      setTimeout(() => {
        setIsMagicPenDrawing(null);
        try { soundService.playAchievementSound(); } catch {}
      }, 280);
    } catch (err: any) {
      console.error('Magic Pen drawing error:', err);
      setIsMagicPenDrawing(null);
      setMagicPenModal({ open: true, prompt: promptText, error: err?.message || 'Magic Pen failed.', loading: false, mode: magicPenModal.mode || 'auto' });
    }
  };


  // Single-flight serialized cloud save mutex eliminating false 409 overlaps
  const flushCloudSave = useCallback(async (overrideTitle?: string, overrideDocId?: string | null) => {
    const docId = overrideDocId !== undefined ? overrideDocId : latestCloudDocIdRef.current;
    if (!docId) return null;

    if (cloudSaveInFlightRef.current) {
      pendingCloudSaveRef.current = true;
      return null;
    }

    cloudSaveInFlightRef.current = true;
    pendingCloudSaveRef.current = false;
    setCloudSaveStatus('saving');

    try {
      const titleToSave = (overrideTitle ?? latestCloudTitleRef.current) || 'Untitled Whiteboard';
      const res = await saveWhiteboardToCloud(
        titleToSave,
        latestSlidesRef.current,
        currentUser,
        docId,
        expectedUpdatedAtRef.current,
        expectedRevisionRef.current
      );

      if (res.success && res.document) {
        isCloudDirtyRef.current = pendingCloudSaveRef.current;
        if (res.document.id) {
          latestCloudDocIdRef.current = res.document.id;
          setActiveCloudDocId(res.document.id);
        }
        if (res.document.updatedAt) {
          expectedUpdatedAtRef.current = res.document.updatedAt;
          setExpectedUpdatedAt(res.document.updatedAt);
        }
        if (typeof res.document.revision === 'number') {
          expectedRevisionRef.current = res.document.revision;
        }
        setCloudSaveStatus('saved');
        setCloudError(null);
      } else {
        if (res.currentUpdatedAt) {
          expectedUpdatedAtRef.current = res.currentUpdatedAt;
          setExpectedUpdatedAt(res.currentUpdatedAt);
        }
        if (typeof res.currentRevision === 'number') {
          expectedRevisionRef.current = res.currentRevision;
        }
        setCloudSaveStatus('failed');
        setCloudError(res.error || 'Auto-save failed');
      }
      return res;
    } finally {
      cloudSaveInFlightRef.current = false;
      if (pendingCloudSaveRef.current) {
        pendingCloudSaveRef.current = false;
        setTimeout(() => {
          void flushCloudSave();
        }, 180);
      }
    }
  }, [currentUser]);

  // User & school scoped hydration from durable IndexedDB on mount or user switch
  useEffect(() => {
    let cancelled = false;
    localHydratedRef.current = false;
    const scopeKey = getLocalUserScopeKey(currentUser);

    const hydrateScopedLocalBoard = async () => {
      try {
        const pointerId = getActiveLocalBoardPointer(currentUser);
        let record: LocalWhiteboardRecord | null = null;
        if (pointerId) {
          record = await getLocalWhiteboard(pointerId, currentUser);
        }
        if (!record) {
          const allLocal = await listLocalWhiteboards(currentUser);
          if (allLocal.length > 0) {
            record = allLocal[0];
          }
        }
        if (cancelled) return;

        if (record && Array.isArray(record.slides) && record.slides.length > 0) {
          setSlides(record.slides);
          setActiveSlideIdx(0);
          setSelectedIds([]);
          setActiveCloudDocId(null);
          latestCloudDocIdRef.current = null;
          setActiveLocalDocId(record.id);
          latestLocalDocIdRef.current = record.id;
          setActiveLocalBoardPointer(currentUser, record.id);
          setCloudDocTitle(record.title || 'Untitled Whiteboard');
          setUndoStack([]);
          setRedoStack([]);
          reconstructImagesForSlides(record.slides);
          localHydratedRef.current = true;
          return;
        }

        // Scoped legacy fallback ONLY under user/school key (never global)
        const scopedLegacy = localStorage.getItem(`studentos_smartboard_slides_v3::${scopeKey}`);
        if (scopedLegacy) {
          const parsed = JSON.parse(scopedLegacy);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const newId = pointerId || generateLocalWhiteboardId();
            setSlides(parsed);
            setActiveSlideIdx(0);
            setSelectedIds([]);
            setActiveCloudDocId(null);
            latestCloudDocIdRef.current = null;
            setActiveLocalDocId(newId);
            latestLocalDocIdRef.current = newId;
            setActiveLocalBoardPointer(currentUser, newId);
            setCloudDocTitle('Untitled Whiteboard');
            reconstructImagesForSlides(parsed);
            localHydratedRef.current = true;
            return;
          }
        }

        // Fresh empty canvas for a clean user session
        const freshId = generateLocalWhiteboardId();
        setSlides([{ id: `slide_${Date.now()}`, title: 'Slide 1', name: 'Slide 1', shapes: [], lines: [], stickies: [] }]);
        setActiveSlideIdx(0);
        setSelectedIds([]);
        setActiveCloudDocId(null);
        latestCloudDocIdRef.current = null;
        setActiveLocalDocId(freshId);
        latestLocalDocIdRef.current = freshId;
        setActiveLocalBoardPointer(currentUser, freshId);
        setCloudDocTitle('Untitled Whiteboard');
      } catch {
        // Leave default empty canvas intact
      } finally {
        if (!cancelled) {
          localHydratedRef.current = true;
        }
      }
    };

    void hydrateScopedLocalBoard();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, currentUser?.school_id]);

  // Persist to user-scoped IndexedDB (when not cloud-saved) and trigger serialized cloud autosave when linked to a cloud doc
  useEffect(() => {
    setSaveState('saving');
    saveSeqRef.current += 1;
    isCloudDirtyRef.current = true;
    const scopeKey = getLocalUserScopeKey(currentUser);

    const localTimer = setTimeout(() => {
      try {
        const serializable = slides.map(s => ({
          ...s,
          shapes: s.shapes.map(({ imageObj, ...rest }) => rest)
        }));
        localStorage.setItem(`studentos_smartboard_slides_v3::${scopeKey}`, JSON.stringify(serializable));
        saveWhiteboardRecoverySnapshot(slides);

        if (!activeCloudDocId && localHydratedRef.current) {
          const targetLocalId = latestLocalDocIdRef.current || generateLocalWhiteboardId();
          if (hasSlideContent(slides) || cloudDocTitle !== 'Untitled Whiteboard') {
            setActiveLocalBoardPointer(currentUser, targetLocalId);
            void saveLocalWhiteboard({
              id: targetLocalId,
              title: cloudDocTitle || 'Untitled Whiteboard',
              slides,
              user: currentUser
            });
          }
        }
      } catch (_) {}
      setSaveState('saved');
      if (!activeCloudDocId) {
        setCloudSaveStatus('saved');
      }
    }, 350);

    let cloudTimer: any = null;
    if (activeCloudDocId) {
      setCloudSaveStatus('saving');
      cloudTimer = setTimeout(() => {
        void flushCloudSave();
      }, 1500);
    }

    return () => {
      clearTimeout(localTimer);
      if (cloudTimer) clearTimeout(cloudTimer);
    };
  }, [slides, activeCloudDocId, cloudDocTitle, flushCloudSave, currentUser]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        handleDuplicateSelectedObject();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g' && selectedIds.length > 0) {
        e.preventDefault();
        if (e.shiftKey) {
          handleUngroupSelectedObjects();
        } else {
          handleGroupSelectedObjects();
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelectedObject();
      } else if (e.key === 'Escape') {
        setSelectedIds([]);
        setMarqueeRect(prev => ({ ...prev, visible: false }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slides, undoStack, redoStack, selectedIds, activeSlideIdx]);

  useEffect(() => {
    if (aiTip) {
      const timer = setTimeout(() => setAiTip(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [aiTip]);

  // Helper to insert a 3D Educational Object onto the Whiteboard (schema-validated & repaired)
  const insert3DModelOnBoard = useCallback((scene: Scene3DData | Educational3DScene, xPos: number = 140, yPos: number = 95, overrideSnapshotDataUrl?: string) => {
    const validatedScene = validateAndRepairScene3D(scene);
    const rotX = 22;
    const rotY = -32;
    const zoom3D = 1;
    const explode3D = 0;
    const showLabels3D = true;
    const svgStr = overrideSnapshotDataUrl ? '' : sanitizeSvgClient(renderScene3DToSvg(validatedScene as Scene3DData, rotX, rotY, zoom3D, explode3D, showLabels3D));
    if (!overrideSnapshotDataUrl && !svgStr) return;

    const img = new Image();
    img.src = overrideSnapshotDataUrl || ('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr));
    img.onload = () => {
      const new3DShape: ShapeObj = {
        id: `model3d_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: 'model_3d',
        x: xPos,
        y: yPos,
        width: 580,
        height: 410,
        stroke: '#38bdf8',
        strokeWidth: 0,
        text: validatedScene.title,
        imageObj: img,
        svgRaw: svgStr || undefined,
        scene3D: validatedScene as Scene3DData,
        hiddenPartIds: [],
        rotX,
        rotY,
        zoom3D,
        explode3D,
        showLabels3D
      };
      pushHistory();
      setSlides(prev => {
        const updated = cloneSlides(prev);
        updated[activeSlideIdx].shapes.push(new3DShape);
        return updated;
      });
      setTool('select');
      setSelectedIds([{ id: new3DShape.id, type: 'shape' }]);
    };
  }, [activeSlideIdx, slides]);

  // Helper to insert a verified 2D SVG Diagram onto the Whiteboard
  const insertSvgDiagramOnBoard = useCallback((svgContent: string, title: string = 'Educational Visual', xPos: number = 140, yPos: number = 100) => {
    const safeSvg = sanitizeSvgClient(svgContent);
    if (!safeSvg) return;

    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(safeSvg);
    img.onload = () => {
      const newSvgShape: ShapeObj = {
        id: `svg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        type: 'svg_node',
        x: xPos,
        y: yPos,
        width: 520,
        height: 360,
        stroke: '#818cf8',
        strokeWidth: 2,
        text: title,
        imageObj: img,
        svgRaw: safeSvg
      };
      pushHistory();
      setSlides(prev => {
        const updated = cloneSlides(prev);
        updated[activeSlideIdx].shapes.push(newSvgShape);
        return updated;
      });
      setTool('select');
      setSelectedIds([{ id: newSvgShape.id, type: 'shape' }]);
      setAiTip(`🎨 Verified visual inserted: "${title}"`);
    };
  }, [activeSlideIdx, slides]);

  // Helper to update 3D parameters (pitch, yaw, zoom, explode, labels) on a selected 3D object
  const updateSelected3DModel = (patch: Partial<Pick<ShapeObj, 'rotX' | 'rotY' | 'zoom3D' | 'explode3D' | 'showLabels3D'>>) => {
    if (!selectedObj || selectedObj.type !== 'shape') return;
    const currentSlide = slides[activeSlideIdx];
    const targetShape = currentSlide?.shapes.find(s => s.id === selectedObj.id);
    if (!targetShape || targetShape.type !== 'model_3d' || !targetShape.scene3D) return;

    const nextRotX = patch.rotX ?? targetShape.rotX ?? 22;
    const nextRotY = patch.rotY ?? targetShape.rotY ?? -32;
    const nextZoom = patch.zoom3D ?? targetShape.zoom3D ?? 1;
    const nextExplode = patch.explode3D ?? targetShape.explode3D ?? 0;
    const nextLabels = patch.showLabels3D ?? targetShape.showLabels3D ?? true;

    const svgStr = sanitizeSvgClient(
      renderScene3DToSvg(targetShape.scene3D, nextRotX, nextRotY, nextZoom, nextExplode, nextLabels)
    );
    if (!svgStr) return;

    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    img.onload = () => {
      setSlides(prev => {
        const updated = [...prev];
        const sh = updated[activeSlideIdx]?.shapes.find(s => s.id === targetShape.id);
        if (sh) {
          sh.rotX = nextRotX;
          sh.rotY = nextRotY;
          sh.zoom3D = nextZoom;
          sh.explode3D = nextExplode;
          sh.showLabels3D = nextLabels;
          sh.svgRaw = svgStr;
          sh.imageObj = img;
        }
        return updated;
      });
    };
  };

  // Extract descriptive context from currently selected Whiteboard objects
  const getSelectedObjectsDescription = (): string => {
    const slide = slides[activeSlideIdx];
    if (!slide || selectedIds.length === 0) return '';
    const parts: string[] = [];
    selectedIds.forEach(sel => {
      if (sel.type === 'shape') {
        const sh = slide.shapes.find(s => s.id === sel.id);
        if (sh) {
          if (sh.type === 'model_3d' && sh.scene3D) {
            parts.push(`3D Model "${sh.scene3D.title}" (${sh.scene3D.description || ''}) with parts: ${sh.scene3D.parts.map(p => p.label).join(', ')}`);
          } else if (sh.text) {
            parts.push(`${sh.type} labeled "${sh.text}"`);
          } else {
            parts.push(`${sh.type} shape`);
          }
        }
      } else {
        const ln = slide.lines.find(l => l.id === sel.id);
        parts.push(`freehand stroke (${ln?.tool || 'pen'}, ${Math.round((ln?.points?.length || 0) / 2)} pts)`);
      }
    });
    return parts.join('; ');
  };

  const captureSelectionSnapshotAndSummary = (): { imageDataUrl: string | null; summary: string } => {
    const slide = slides[activeSlideIdx];
    const summary = getSelectedObjectsDescription();
    if (!slide || !stageRef.current || selectedIds.length === 0) {
      return { imageDataUrl: null, summary };
    }
    const worldBox = getSelectionCombinedAABB(slide, selectedIds);
    if (!worldBox) {
      return { imageDataUrl: null, summary };
    }

    const prevNodes = trRef.current?.nodes?.() || [];
    if (trRef.current) {
      trRef.current.nodes([]);
      trRef.current.getLayer()?.batchDraw();
    }

    let imageDataUrl: string | null = null;
    try {
      const stage = stageRef.current;
      const sx = stage.scaleX() || stageScale;
      const sy = stage.scaleY() || stageScale;
      const stX = stage.x();
      const stY = stage.y();
      const pad = 28;
      const cropX = (worldBox.x - pad) * sx + stX;
      const cropY = (worldBox.y - pad) * sy + stY;
      const cropW = Math.max(80, (worldBox.width + pad * 2) * sx);
      const cropH = Math.max(80, (worldBox.height + pad * 2) * sy);
      imageDataUrl = stage.toDataURL({
        x: cropX,
        y: cropY,
        width: cropW,
        height: cropH,
        pixelRatio: 2
      });
    } catch {
      imageDataUrl = null;
    } finally {
      if (trRef.current && prevNodes.length > 0 && tool === 'select') {
        trRef.current.nodes(prevNodes);
        trRef.current.getLayer()?.batchDraw();
      }
    }
    return { imageDataUrl, summary };
  };

  const buildStructuredSelectionSummary = () => {
    const slide = slides[activeSlideIdx];
    const bounds = slide ? getSelectionCombinedAABB(slide, selectedIds) : null;
    const texts: string[] = [];
    const shapeTypes: string[] = [];
    const svgTitles: string[] = [];
    const scene3DTitles: string[] = [];
    const scene3DParts: string[] = [];
    let strokeCount = 0;

    if (slide) {
      selectedIds.forEach((sel) => {
        if (sel.type === 'shape') {
          const sh = slide.shapes.find((s) => s.id === sel.id);
          if (sh) {
            shapeTypes.push(sh.type);
            if (sh.text) texts.push(sh.text);
            if ((sh.type === 'svg_node' || sh.type === 'mermaid') && sh.text) {
              svgTitles.push(sh.text);
            }
            if (sh.type === 'model_3d' && sh.scene3D) {
              scene3DTitles.push(sh.scene3D.title);
              sh.scene3D.parts?.forEach((p) => {
                if (p.label) scene3DParts.push(p.label);
              });
            }
          }
        } else {
          strokeCount++;
        }
      });
    }

    return {
      itemCount: selectedIds.length,
      bounds: bounds || undefined,
      texts: Array.from(new Set(texts)).slice(0, 30),
      shapeTypes: Array.from(new Set(shapeTypes)),
      strokeCount,
      svgTitles: Array.from(new Set(svgTitles)),
      scene3DTitles: Array.from(new Set(scene3DTitles)),
      scene3DParts: Array.from(new Set(scene3DParts)).slice(0, 20),
      description: getSelectedObjectsDescription()
    };
  };

  const runSelectionAIAction = async (
    tab: SelectionActionTab,
    customPrompt?: string,
    overrideSnapshot?: string | null,
    overrideSummary?: string
  ) => {
    const snapshot = overrideSnapshot !== undefined ? overrideSnapshot : selectionSnapshotUrl;
    const summaryText = overrideSummary !== undefined ? overrideSummary : selectionSummaryText;
    const structuredSummary = buildStructuredSelectionSummary();
    if (!structuredSummary.description && summaryText) {
      structuredSummary.description = summaryText;
    }

    setSelectionLoading(true);
    setSelectionError(null);
    setIsRunningSelectionAI(true);
    try {
      const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });

      if (tab === '3d') {
        const topicPrompt =
          customPrompt ||
          selectionAskQuestion ||
          structuredSummary.description ||
          structuredSummary.texts.join(' ') ||
          structuredSummary.svgTitles.join(' ') ||
          structuredSummary.scene3DTitles.join(' ') ||
          'Educational 3D scientific model';
        const sourceContext = [
          summaryText ? `Selection Summary: ${summaryText}` : '',
          structuredSummary.texts.length > 0 ? `Labels/Text: ${structuredSummary.texts.join(', ')}` : '',
          structuredSummary.shapeTypes.length > 0 ? `Shapes: ${structuredSummary.shapeTypes.join(', ')}` : '',
        ].filter(Boolean).join('\n');
        const res3D = await fetch('/api/ai/whiteboard-3d', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            query: topicPrompt,
            prompt: topicPrompt,
            sourceContext: sourceContext || undefined,
            imageDataUrl: snapshot || undefined,
            selectionSummary: structuredSummary,
            whiteboardDocId: activeCloudDocId || undefined,
            ownerId: currentUser?.id || undefined,
            schoolId: currentUser?.school_id || undefined,
            actorRole: currentUser?.role || 'student'
          })
        });
        const data3D = await res3D.json().catch(() => null);
        if (!res3D.ok || !data3D?.success || !data3D?.scene) {
          setSelectionError(data3D?.error || `3D Model AI failed (${res3D.status})`);
          return;
        }
        const repaired3D = validateAndRepairScene3D(data3D.scene);
        setSelection3DResult(repaired3D as Educational3DScene);
        return;
      }

      const res = await fetch('/api/ai/whiteboard-selection', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: tab,
          question: customPrompt || selectionAskQuestion || undefined,
          imageDataUrl: snapshot || undefined,
          selectionSummary: structuredSummary,
          actorRole: currentUser?.role || 'student'
        })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setSelectionError(data?.error || `Selection AI failed (${res.status})`);
        return;
      }

      if (tab === 'ask') {
        setSelectionAskResult({
          answerMarkdown: String(data.answerMarkdown || ''),
          detectedSubject: data.detectedSubject,
          relatedTopics: Array.isArray(data.relatedTopics) ? data.relatedTopics : [],
          searchQueries: Array.isArray(data.searchQueries) ? data.searchQueries : []
        });
      } else if (tab === 'animate') {
        setSelectionAnimateResult({
          title: String(data.title || 'Animated Diagram'),
          caption: String(data.caption || ''),
          animationSvg: String(data.animationSvg || '')
        });
      } else if (tab === 'mindmap') {
        setSelectionMindMapResult({
          title: data.title,
          centralTopic: String(data.centralTopic || 'Concept'),
          centralSubtitle: data.centralSubtitle,
          centralIcon: data.centralIcon,
          centralShape: data.centralShape,
          layout: data.layout,
          palette: data.palette,
          connectorStyle: data.connectorStyle,
          branches: Array.isArray(data.branches) ? data.branches : []
        });
      } else if (tab === 'notes') {
        setSelectionNotesResult({
          title: String(data.title || 'Study Notes'),
          summary: String(data.summary || ''),
          notesMarkdown: String(data.notesMarkdown || ''),
          sections: Array.isArray(data.sections) ? data.sections : [],
          ambiguities: Array.isArray(data.ambiguities) ? data.ambiguities : []
        });
      }
    } catch (err: any) {
      setSelectionError(err?.message || 'Could not reach Whiteboard Selection AI');
    } finally {
      setSelectionLoading(false);
      setIsRunningSelectionAI(false);
    }
  };

  const openSelectionAIStudio = (tab: SelectionActionTab) => {
    const slide = slides[activeSlideIdx];
    if (!slide || selectedIds.length === 0) {
      setAiTip('Select at least one drawing or shape on the board first.');
      return;
    }
    const { imageDataUrl, summary } = captureSelectionSnapshotAndSummary();
    setSelectionSnapshotUrl(imageDataUrl);
    setSelectionSummaryText(summary);
    setSelectionError(null);
    setSelectionAskResult(null);
    setSelectionAnimateResult(null);
    setSelectionMindMapResult(null);
    setSelectionNotesResult(null);
    setSelection3DResult(null);
    setSelectionModalTab(tab);
    setSelectionModalOpen(true);

    if (tab !== 'ask') {
      runSelectionAIAction(tab, undefined, imageDataUrl, summary);
    }
  };

  const handleInsert3DFromSelection = (scene: Educational3DScene, snapshotDataUrl?: string) => {
    const slide = slides[activeSlideIdx];
    const box = slide ? getSelectionCombinedAABB(slide, selectedIds) : null;
    const insertX = box ? Math.round(box.x + box.width + 48) : 140;
    const insertY = box ? Math.round(box.y) : 95;
    insert3DModelOnBoard(scene, insertX, insertY, snapshotDataUrl);
    setSelectionModalOpen(false);
    setAiTip(`Interactive 3D model added beside your selection: "${scene.title}"`);
  };

  const handleInsertAnimatedDiagram = (svg: string, title: string) => {
    const safeSvg = sanitizeSvgClient(svg);
    if (!safeSvg) return;
    const slide = slides[activeSlideIdx];
    const box = slide ? getSelectionCombinedAABB(slide, selectedIds) : null;
    const insertX = box ? Math.round(box.x + box.width + 48) : 140;
    const insertY = box ? Math.round(box.y) : 100;

    const animShape: ShapeObj = {
      id: `anim_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'svg_node',
      x: insertX,
      y: insertY,
      width: 540,
      height: 360,
      stroke: '#38bdf8',
      strokeWidth: 0,
      text: title,
      svgRaw: safeSvg,
      animationSvg: safeSvg,
      animationTitle: title,
      isAnimated: true,
      isPlaying: true
    };
    pushHistory();
    setSlides(prev => {
      const updated = cloneSlides(prev);
      updated[activeSlideIdx].shapes.push(animShape);
      return updated;
    });
    setSelectionModalOpen(false);
    setTool('select');
    setSelectedIds([{ id: animShape.id, type: 'shape' }]);
    setAiTip(`Animated visual added beside your original selection: "${title}"`);
  };

  const handleInsertMindMapFromSelection = (spec: MindMapSpec) => {
    const slide = slides[activeSlideIdx];
    const box = slide ? getSelectionCombinedAABB(slide, selectedIds) : null;
    const originX = box ? Math.round(box.x + box.width + 50) : 180;
    const originY = box ? Math.round(box.y + Math.max(80, box.height / 2)) : 240;

    const generated = buildEditableMindMapShapes(spec, originX, originY, spec.layout || 'beside_right');
    if (!generated || generated.length === 0) return;
    pushHistory();
    setSlides(prev => {
      const updated = cloneSlides(prev);
      updated[activeSlideIdx].shapes.push(...generated);
      return updated;
    });
    setSelectionModalOpen(false);
    setTool('select');
    const centerNode = generated.find(g => g.mindMapMeta?.role === 'node' && g.mindMapMeta?.level === 0);
    setSelectedIds(centerNode ? [{ id: centerNode.id, type: 'shape' as const }] : generated.map(g => ({ id: g.id, type: 'shape' as const })));
    setAiTip(`Advanced Mind Map inserted (${generated.filter(g => g.mindMapMeta?.role === 'node').length} editable nodes).`);
  };

  const handleInsertNotesFromSelection = (
    title: string,
    notesMarkdown: string,
    sections: { heading: string; bullets: string[] }[]
  ) => {
    const slide = slides[activeSlideIdx];
    const box = slide ? getSelectionCombinedAABB(slide, selectedIds) : null;
    const insertX = box ? Math.round(box.x + box.width + 50) : 160;
    const insertY = box ? Math.round(box.y) : 120;

    const formattedBody =
      sections.length > 0
        ? [
            title,
            '',
            ...sections.map(s => `${s.heading}:\n${(s.bullets || []).map(b => `• ${b}`).join('\n')}`)
          ].join('\n\n')
        : `${title}\n\n${notesMarkdown}`;

    const noteCard: ShapeObj = {
      id: `notes_${Date.now()}`,
      type: 'rect',
      x: insertX,
      y: insertY,
      width: 520,
      height: Math.min(680, Math.max(340, 160 + sections.length * 80)),
      stroke: '#818cf8',
      strokeWidth: 2.5,
      fill: '#0f172a',
      text: formattedBody,
      fontSize: 14
    };
    pushHistory();
    setSlides(prev => {
      const updated = cloneSlides(prev);
      updated[activeSlideIdx].shapes.push(noteCard);
      return updated;
    });
    setSelectionModalOpen(false);
    setTool('select');
    setSelectedIds([{ id: noteCard.id, type: 'shape' }]);
    setAiTip(`Study notes card added beside your original selection.`);
  };

  const handleGenerateDiagram = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!aiPromptQuery.trim()) return;
    setIsGeneratingDiagram(true);
    setAiPromptOpen(false);

    const queryLower = aiPromptQuery.toLowerCase();
    let effectiveTool: 'mermaid' | 'svg' | '3d' | 'diagram' = 'svg';

    if (aiToolType === 'auto') {
      const is3DSubject = /\b(3d|cube|cuboid|prism|pyramid|sphere|cylinder|cone|solid|polyhedron|molecular\s*geometry|3d\s*model)\b/.test(queryLower);
      const isFlowSubject = /\b(flowchart|timeline|sequence|algorithm|decision\s*tree|workflow|hierarchy)\b/.test(queryLower);
      if (is3DSubject) effectiveTool = '3d';
      else if (isFlowSubject) effectiveTool = 'mermaid';
      else effectiveTool = 'svg';
    } else if (aiToolType === '3d') {
      effectiveTool = '3d';
    } else if (aiToolType === 'svg') {
      effectiveTool = 'svg';
    } else if (aiToolType === 'mermaid' || aiToolType === 'mindmap') {
      effectiveTool = 'mermaid';
    } else {
      effectiveTool = 'diagram';
    }

    try {
      if (effectiveTool === '3d') {
        const matches = searchVerifiedAssets(aiPromptQuery, '3d');
        if (matches.length > 0 && matches[0].scene3D) {
          insert3DModelOnBoard(matches[0].scene3D, 120, 90);
          setAiTip(`🧊 Verified 3D model inserted: "${matches[0].title}"`);
        } else {
          setAssetDialogInitialQuery(aiPromptQuery);
          setAssetDialogInitialCategory('3D Models');
          setAiAssetDialogOpen(true);
          setAiTip(`⚠️ Arbitrary 3D generation is disabled. Showing verified 3D models for "${aiPromptQuery}".`);
        }
      } else if (effectiveTool === 'mermaid') {
        const response = await fetch('/api/ai/mermaid', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: aiPromptQuery })
        });
        let data: any = {};
        try {
          data = await response.json();
        } catch (_) {
          const text = await response.text().catch(() => '');
          data = { code: text || `graph TD\n  Start[${aiPromptQuery}] --> Concept1[Primary Mechanism]` };
        }
        const mermaidCode = data.mermaid || data.code;
        if (mermaidCode) {
          try {
            const mermaidModule = await import('mermaid');
            const mermaid: any = mermaidModule.default || mermaidModule;
            mermaid.initialize({ startOnLoad: false, theme: 'dark' });
            const id = `mermaid_render_${Date.now()}`;
            const { svg } = await mermaid.render(id, mermaidCode);
            const safeSvg = sanitizeSvgClient(svg);
            
            const img = new Image();
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(safeSvg || svg);
            img.onload = () => {
              const svgShape: ShapeObj = {
                id: `mermaid-${Date.now()}`,
                type: 'svg_node',
                x: 100,
                y: 100,
                width: 520,
                height: 380,
                stroke: '#818cf8',
                strokeWidth: 0,
                text: aiPromptQuery,
                imageObj: img,
                svgRaw: safeSvg || svg
              };
              pushHistory();
              setSlides(prev => {
                const updated = [...prev];
                updated[activeSlideIdx].shapes = [...(updated[activeSlideIdx].shapes || []), svgShape];
                return updated;
              });
              setTool('select');
              setSelectedIds([{ id: svgShape.id, type: 'shape' }]);
            };
            setAiTip(`🧜‍♂️ Educational Mermaid diagram inserted for "${aiPromptQuery}"`);
          } catch(mErr) {
            console.error("Mermaid generation or render error:", mErr);
            setAiTip(`❌ Mermaid could not render diagram. Check console.`);
          }
        }
      } else if (effectiveTool === 'svg') {
        try {
          const response = await fetch('/api/ai/svg-diagram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: aiPromptQuery })
          });
          if (!response.ok) throw new Error('SVG API unavailable');
          const data = await response.json();
          const svgContent = sanitizeSvgClient(data.svg || '');
          if (svgContent) {
            const img = new Image();
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgContent);
            img.onload = () => {
              const svgShape: ShapeObj = {
                id: `svg-${Date.now()}`,
                type: 'svg_node',
                x: 100,
                y: 95,
                width: 560,
                height: 400,
                stroke: '#10b981',
                strokeWidth: 0,
                text: data.title || aiPromptQuery,
                imageObj: img,
                svgRaw: svgContent
              };
              pushHistory();
              setSlides(prev => {
                const updated = [...prev];
                updated[activeSlideIdx].shapes = [...(updated[activeSlideIdx].shapes || []), svgShape];
                return updated;
              });
              setTool('select');
              setSelectedIds([{ id: svgShape.id, type: 'shape' }]);
            };
            setAiTip(`🎨 Sanitized classroom SVG diagram inserted for "${aiPromptQuery}"`);
          } else {
            throw new Error('No valid sanitized SVG returned');
          }
        } catch (err) {
          console.error('SVG Generation Error:', err);
          setAiTip(`❌ AI engine could not generate SVG diagram.`);
        }
      } else {
        try {
          const response = await fetch('/api/ai/diagram', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: aiPromptQuery, type: aiToolType })
          });
          if (!response.ok) throw new Error('Diagram API unavailable');
          const data = await response.json();
          
          const newShapes: ShapeObj[] = [];
          if (data.elements) {
            data.elements.forEach((el: any, index: number) => {
              if (el.type === 'rect') {
                newShapes.push({ id: `rect-${Date.now()}-${index}`, type: 'rect', x: el.x || 100, y: el.y || 100, width: el.width || 100, height: el.height || 100, fill: el.fill || 'transparent', stroke: el.fill || '#fff', strokeWidth: 2, text: el.text });
              } else if (el.type === 'circle') {
                newShapes.push({ id: `circle-${Date.now()}-${index}`, type: 'circle', x: el.x || 100, y: el.y || 100, radius: el.radius || 50, stroke: el.fill || '#fff', strokeWidth: 2, text: el.text });
              } else if (el.type === 'text') {
                newShapes.push({ id: `text-${Date.now()}-${index}`, type: 'text', x: el.x || 100, y: el.y || 100, text: el.text, stroke: el.fill || '#ffffff', strokeWidth: 1, fontSize: el.fontSize || 16 });
              } else if (el.type === 'arrow') {
                newShapes.push({ id: `arrow-${Date.now()}-${index}`, type: 'arrow', x: 0, y: 0, points: el.points || [100,100,200,200], stroke: el.stroke || '#fff', strokeWidth: 2 });
              }
            });
          }
          
          if (newShapes.length === 0) {
            throw new Error('No valid diagram elements returned');
          }
          
          pushHistory();
          setSlides(prev => {
            const updated = [...prev];
            updated[activeSlideIdx].shapes = [...(updated[activeSlideIdx].shapes || []), ...newShapes];
            return updated;
          });
          setAiTip(`🪄 AI Assistant generated a diagram for "${aiPromptQuery}"`);
        } catch (err) {
          console.error('Canvas Diagram Error:', err);
          setAiTip(`❌ AI engine could not generate diagram.`);
        }
      }
    } catch (e) {
      console.error("Diagram generation error:", e);
      setAiTip("❌ Diagram generation failed. Please try again.");
    } finally {
      setIsGeneratingDiagram(false);
      setAiPromptQuery('');
    }
  };

  // Sync Konva Transformer with all unlocked currently selected nodes
  useEffect(() => {
    if (trRef.current && stageRef.current) {
      if (selectedIds.length > 0 && tool === 'select') {
        const slide = slides[activeSlideIdx];
        const nodes = selectedIds
          .filter(sel => {
            const sh = slide?.shapes.find(s => s.id === sel.id);
            const ln = slide?.lines.find(l => l.id === sel.id);
            return !(sh?.isLocked || ln?.isLocked);
          })
          .map(sel => stageRef.current.findOne('#' + sel.id))
          .filter(Boolean);
        trRef.current.nodes(nodes);
        trRef.current.getLayer()?.batchDraw();
      } else {
        trRef.current.nodes([]);
        trRef.current.getLayer()?.batchDraw();
      }
    }
  }, [selectedIds, activeSlideIdx, tool, slides]);

  // Adapt brush color depending on the background paper shade
  useEffect(() => {
    if (backgroundColor === '#ffffff' && (brushColor === '#ffffff' || brushColor === '#fff')) {
      setBrushColor('#0f172a');
    } else if (backgroundColor !== '#ffffff' && brushColor === '#0f172a') {
      setBrushColor('#ffffff');
    }
  }, [backgroundColor]);

  // Tablet & Device Responsive Canvas Handling using ResizeObserver
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const { width, height } = entry.contentRect;
        setCanvasSize({ 
          width: width || window.innerWidth, 
          height: height || (window.innerHeight - 120) 
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Segment & Shape collision checks using current brushSize radius
  const isCloseToShape = (shape: ShapeObj, px: number, py: number, radius: number = 20) => {
    const r = Math.max(4, radius);
    if (shape.type === 'rect' || shape.type === 'square' || shape.type === 'model_3d' || shape.type === 'svg_node') {
      const minX = Math.min(shape.x, shape.x + (shape.width || 0));
      const maxX = Math.max(shape.x, shape.x + (shape.width || 0));
      const minY = Math.min(shape.y, shape.y + (shape.height || 0));
      const maxY = Math.max(shape.y, shape.y + (shape.height || 0));
      return px >= minX - r && px <= maxX + r && py >= minY - r && py <= maxY + r;
    }
    if (shape.type === 'circle' || shape.type === 'ellipse' || shape.type === 'triangle' || shape.type === 'polygon' || shape.type === 'pentagon' || shape.type === 'star' || shape.type === 'geometry') {
      const dist = Math.sqrt(Math.pow(shape.x - px, 2) + Math.pow(shape.y - py, 2));
      return dist <= (shape.radius || 20) + r;
    }
    if (shape.type === 'line' || shape.type === 'arrow' || shape.type === 'ruler-15' || shape.type === 'ruler-30' || shape.type === 'protractor' || shape.type === 'compass' || shape.type === 'setsquare-45' || shape.type === 'setsquare-30-60') {
      if (shape.points) {
        return doesCircleIntersectStroke(shape.points.map(p => p + (shape.x || 0)), px, py, r);
      } else {
        const dist = Math.sqrt(Math.pow(shape.x - px, 2) + Math.pow(shape.y - py, 2));
        return dist <= r + 15;
      }
    }
    return false;
  };

  const eraseAt = (px: number, py: number) => {
    const radius = eraserSize;
    setSlides(prev => {
      const current = prev[activeSlideIdx];
      if (!current) return prev;

      const remainingLines = current.lines.filter(
        line => line.tool !== 'eraser' && !doesCircleIntersectStroke(line.points, px, py, radius)
      );
      const remainingShapes = current.shapes.filter(
        shape => !isCloseToShape(shape, px, py, radius)
      );

      if (remainingLines.length === current.lines.length && remainingShapes.length === current.shapes.length) {
        return prev;
      }

      const updated = cloneSlides(prev);
      updated[activeSlideIdx].lines = remainingLines;
      updated[activeSlideIdx].shapes = remainingShapes;
      return updated;
    });
  };

  // Convert client pointer coordinate relative to current zoom stage position & scale factor
  const getRelativePointerPosition = (stage: any) => {
    const pointer = stage?.getPointerPosition?.();
    if (!pointer) return null;
    const world = screenToWorld(pointer, { x: stage.x(), y: stage.y() }, stage.scaleX() || 1);
    if (snapToGrid) {
      return {
        x: Math.round(world.x / 20) * 20,
        y: Math.round(world.y / 20) * 20,
      };
    }
    return world;
  };

  // Find topmost item under pointer using exact world-AABB & stroke-segment geometry
  const findObjectAtPosition = (px: number, py: number, currentSlide?: Slide): { id: string; type: 'shape' | 'line' } | null => {
    if (!currentSlide) return null;
    return findTopmostElementAtPoint(currentSlide, px, py);
  };

  // Formula Pen: convert gathered handwriting strokes into real aligned text in place
  const convertFormulaHandwriting = async () => {
    const strokeIds = [...formulaStrokeIdsRef.current];
    if (strokeIds.length === 0) return;
    formulaStrokeIdsRef.current = [];

    const slide = slides[activeSlideIdx];
    if (!slide) return;

    const targetLines = slide.lines.filter(l => strokeIds.includes(l.id));
    if (targetLines.length === 0) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    targetLines.forEach(l => {
      for (let i = 0; i < l.points.length; i += 2) {
        const px = l.points[i];
        const py = l.points[i + 1];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    });

    if (!isFinite(minX) || !isFinite(minY)) return;

    const pad = 24;
    const boxW = Math.max(40, maxX - minX);
    const boxH = Math.max(30, maxY - minY);
    const canvasW = Math.round(boxW + pad * 2);
    const canvasH = Math.round(boxH + pad * 2);

    const offscreen = document.createElement('canvas');
    offscreen.width = canvasW;
    offscreen.height = canvasH;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000000';

    targetLines.forEach(l => {
      if (l.points.length < 4) return;
      ctx.lineWidth = Math.max(3, l.brushSize || 3);
      ctx.beginPath();
      ctx.moveTo(l.points[0] - minX + pad, l.points[1] - minY + pad);
      for (let i = 2; i < l.points.length; i += 2) {
        ctx.lineTo(l.points[i] - minX + pad, l.points[i + 1] - minY + pad);
      }
      ctx.stroke();
    });

    const base64Image = offscreen.toDataURL('image/png');
    setAiTip('📐 Recognizing formula & aligning text...');

    try {
      const res = await fetch('/api/ai/handwriting-formula', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64Image })
      });
      const data = await res.json();
      if (data?.success && data?.text) {
        pushHistory();
        const recognizedText = data.text;
        const targetFontSize = Math.max(18, Math.min(32, Math.round(boxH * 0.7)));

        const textShape: ShapeObj = {
          id: `formula_${Date.now()}`,
          type: 'text',
          x: Math.round(minX),
          y: Math.round(minY),
          width: Math.max(boxW, 140),
          height: Math.max(boxH, 36),
          stroke: brushColor,
          fill: brushColor,
          strokeWidth: 1,
          text: recognizedText,
          fontSize: targetFontSize
        };

        setSlides(prev => {
          const next = cloneSlides(prev);
          const sl = next[activeSlideIdx];
          if (sl) {
            sl.lines = sl.lines.filter(l => !strokeIds.includes(l.id));
            sl.shapes.push(textShape);
          }
          return next;
        });

        setSelectedIds([{ id: textShape.id, type: 'shape' }]);
        setAiTip(`✨ Formula: "${recognizedText.slice(0, 35)}"`);
        soundService.playAchievementSound();
      } else {
        setAiTip('⚠️ Formula Pen: could not recognize handwriting, kept ink.');
      }
    } catch (err) {
      console.error('Formula handwriting recognition error:', err);
      setAiTip('⚠️ Formula Pen recognition unavailable, kept ink.');
    }
  };

  // Synchronous Multi-Object Drag Movement Handlers
  const activeDragSelectionRef = useRef<{ id: string; type: 'shape' | 'line' }[]>([]);

  const handleObjectDragStart = (e: any, objId: string, objType: 'shape' | 'line') => {
    if (tool !== 'select') return;
    const slide = slides[activeSlideIdx];
    const obj = objType === 'shape'
      ? slide?.shapes.find(s => s.id === objId)
      : slide?.lines.find(l => l.id === objId);
    if (obj?.isLocked) {
      e.target.stopDrag?.();
      return;
    }

    let dragSelection = selectedIdsRef.current;
    if (!dragSelection.some(s => s.id === objId)) {
      dragSelection = slide ? expandSelectionWithGroups(slide, [{ id: objId, type: objType }]) : [{ id: objId, type: objType }];
      selectedIdsRef.current = dragSelection;
      setSelectedIds(dragSelection);
    }

    const movableSelection = dragSelection.filter(sel => {
      const item = sel.type === 'shape'
        ? slide?.shapes.find(s => s.id === sel.id)
        : slide?.lines.find(l => l.id === sel.id);
      return !item?.isLocked;
    });
    activeDragSelectionRef.current = movableSelection;

    const map = new Map<string, { x: number; y: number }>();
    movableSelection.forEach(sel => {
      const node = stageRef.current?.findOne('#' + sel.id);
      if (node) {
        map.set(sel.id, { x: node.x(), y: node.y() });
      }
    });
    dragStartPosMapRef.current = map;
    dragActiveNodeStartRef.current = { id: objId, x: e.target.x(), y: e.target.y() };
  };

  const handleObjectDragMove = (e: any, objId: string) => {
    if (tool !== 'select' || !dragActiveNodeStartRef.current) return;
    const activeStart = dragActiveNodeStartRef.current;
    const dx = e.target.x() - activeStart.x;
    const dy = e.target.y() - activeStart.y;
    activeDragSelectionRef.current.forEach(sel => {
      if (sel.id === objId) return;
      const node = stageRef.current?.findOne('#' + sel.id);
      const startPos = dragStartPosMapRef.current.get(sel.id);
      if (node && startPos) {
        node.position({ x: startPos.x + dx, y: startPos.y + dy });
      }
    });
    trRef.current?.batchDraw?.();
  };

  const handleObjectDragEnd = (e: any, _objId: string) => {
    if (tool !== 'select' || !dragActiveNodeStartRef.current) return;
    const activeStart = dragActiveNodeStartRef.current;
    const dx = e.target.x() - activeStart.x;
    const dy = e.target.y() - activeStart.y;
    const dragSelection = activeDragSelectionRef.current.length > 0 ? activeDragSelectionRef.current : selectedIdsRef.current;

    if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
      pushHistory();
      setSlides(prev => {
        const next = cloneSlides(prev);
        const slide = next[activeSlideIdx];
        if (!slide) return prev;
        const idSet = new Set(dragSelection.map(s => s.id));
        const affectedMapIds = new Set<string>();
        slide.shapes.forEach(sh => {
          if (idSet.has(sh.id) && !sh.isLocked) {
            sh.x += dx;
            sh.y += dy;
            if (sh.mindMapMeta?.role === 'node') {
              sh.mindMapMeta.pinned = true;
              affectedMapIds.add(sh.mindMapMeta.mapId);
            }
          }
        });
        slide.lines.forEach(ln => {
          if (idSet.has(ln.id) && !ln.isLocked) {
            ln.x = (ln.x || 0) + dx;
            ln.y = (ln.y || 0) + dy;
          }
        });
        affectedMapIds.forEach((mId) => {
          slide.shapes = recomputeMindMapConnectors(slide.shapes, mId);
        });
        return next;
      });
    }

    dragStartPosMapRef.current.clear();
    dragActiveNodeStartRef.current = null;
    activeDragSelectionRef.current = [];
  };

  // Two-Finger trackpad pan & wheel zoom
  const handleStageWheel = (e: any) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;

    if (e.evt.ctrlKey || e.evt.metaKey) {
      const scaleBy = 1.05;
      const oldScale = stage.scaleX();
      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const mousePointTo = {
        x: (pointer.x - stage.x()) / oldScale,
        y: (pointer.y - stage.y()) / oldScale,
      };

      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const newScale = Math.min(4.0, Math.max(0.4, direction > 0 ? oldScale * scaleBy : oldScale / scaleBy));

      setStageScale(newScale);
      setStagePos({
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      });
    } else {
      setStagePos(prev => ({
        x: prev.x - e.evt.deltaX,
        y: prev.y - e.evt.deltaY,
      }));
    }
  };

  const executeAreaRayErase = (rayPts: number[]) => {
    if (!rayPts || rayPts.length < 8) return;
    const current = slides[activeSlideIdx];
    if (!current) return;

    // Detect full closed loop including figure-8 & mid-path closures; reject unclosed strokes
    const loopResult = detectLassoLoop(rayPts, Math.max(36, eraserSize));
    const closedPolys =
      loopResult.polygons && loopResult.polygons.length > 0
        ? loopResult.polygons
        : loopResult.polygon && loopResult.polygon.length >= 3
        ? [loopResult.polygon]
        : [];
    if (!loopResult.isClosed || closedPolys.length === 0) {
      return;
    }

    const { updatedLines, hasModified } = applyClosedLoopLassoEraserToLines(current.lines, closedPolys);

    const deletedNodeIds = new Set<string>();
    const afterShapes = current.shapes.filter((sh) => {
      const box = getElementWorldAABB(sh, 'shape');
      const cx = box.x + box.width * 0.5;
      const cy = box.y + box.height * 0.5;
      const probes = [
        { x: cx, y: cy },
        { x: box.x + box.width * 0.25, y: box.y + box.height * 0.25 },
        { x: box.x + box.width * 0.75, y: box.y + box.height * 0.25 },
        { x: box.x + box.width * 0.25, y: box.y + box.height * 0.75 },
        { x: box.x + box.width * 0.75, y: box.y + box.height * 0.75 }
      ];
      const centerHit = isPointInLassoPolygons(probes[0], closedPolys);
      let insideProbes = 0;
      for (const p of probes) {
        if (isPointInLassoPolygons(p, closedPolys)) insideProbes += 1;
      }
      const hit = centerHit || insideProbes >= 2;
      if (hit && sh.type === 'mindmap_node') deletedNodeIds.add(sh.id);
      return !hit;
    });

    const remainingShapes = deletedNodeIds.size > 0
      ? afterShapes.filter(sh => !(sh.mindMapMeta?.role === 'connector' && (deletedNodeIds.has(sh.mindMapMeta.fromNodeId || '') || deletedNodeIds.has(sh.mindMapMeta.toNodeId || ''))))
      : afterShapes;

    const shapesChanged = remainingShapes.length !== current.shapes.length;
    if (hasModified || shapesChanged) {
      pushHistory();
      setSlides(prev => {
        const next = cloneSlides(prev);
        next[activeSlideIdx].lines = updatedLines;
        next[activeSlideIdx].shapes = remainingShapes;
        return next;
      });
      setAiTip('✂️ Erased content enclosed by lasso loop');
    }
  };


  const commitPendingTouchStroke = () => {
    const pending = pendingTouchStrokeRef.current;
    if (!pending) return;
    pendingTouchStrokeRef.current = null;
    pushHistory();
    if (pending.line.tool === 'formula_pen') {
      formulaStrokeIdsRef.current.push(pending.line.id);
    }
    setSlides(prev => {
      const updated = cloneSlides(prev);
      updated[activeSlideIdx].lines.push(pending.line);
      return updated;
    });
  };

  const discardPendingOrAccidentalStroke = () => {
    if (pendingTouchStrokeRef.current) {
      pendingTouchStrokeRef.current = null;
    }
    if (Date.now() - lastStrokeStartTimeRef.current < 450 && currentDrawingLineIdRef.current) {
      const dropId = currentDrawingLineIdRef.current;
      setSlides(prev => {
        const next = cloneSlides(prev);
        const cur = next[activeSlideIdx];
        if (cur && cur.lines.length > 0 && cur.lines[cur.lines.length - 1].id === dropId) {
          cur.lines.pop();
        }
        return next;
      });
    }
    currentDrawingLineIdRef.current = null;
    isDrawing.current = false;
  };

  const handleMouseDown = (e: any) => {
    // Auto-hide contextual sub-toolbar on any canvas interaction
    if (subToolbarOpen) setSubToolbarOpen(false);
    if (moreMenuOpen) setMoreMenuOpen(false);

    // Prevent accidental stroke on finger lift right after two-finger gesture
    if (Date.now() - touchLiftCooldownRef.current < 350) {
      return;
    }

    const stage = e.target.getStage();
    const pos = getRelativePointerPosition(stage);
    if (!pos) return;

    // Track stylus input for active stylus-priority palm rejection
    if (e.evt?.pointerType === 'pen') {
      lastStylusTimeRef.current = Date.now();
    }

    // Deduplicate synthetic mouse event immediately after touch
    if (e.evt && !e.evt.touches && Date.now() - lastTouchTimeRef.current < 650) {
      return;
    }

    if (e.evt?.touches) {
      lastTouchTimeRef.current = Date.now();
      const touches = e.evt.touches;

      // Track stylus touch on iPadOS/Safari
      if (touches.length === 1 && (touches[0] as any).touchType === 'stylus') {
        lastStylusTimeRef.current = Date.now();
      }

      // 1. Two-finger pinch to zoom & two-finger drag to pan across any tool
      if (touches.length === 2) {
        e.evt.preventDefault?.();
        gestureModeRef.current = 'two_finger_pinch_pan';
        discardPendingOrAccidentalStroke();

        const t0 = touches[0];
        const t1 = touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const center = { x: (t0.clientX + t1.clientX) / 2, y: (t0.clientY + t1.clientY) / 2 };

        twoFingerTouchRef.current = {
          startDist: Math.max(1, dist),
          startCenter: center,
          startScale: stageScale,
          startStagePos: { ...stagePos }
        };
        return;
      }

      // 2. Three-finger eraser gesture recognition
      if (touches.length === 3) {
        e.evt.preventDefault?.();
        gestureModeRef.current = 'three_finger_erase';
        discardPendingOrAccidentalStroke();

        const stagePosVal = { x: stage.x(), y: stage.y() };
        const scale = stage.scaleX();
        const rect = stage.container().getBoundingClientRect();
        let totalX = 0, totalY = 0;
        for (let i = 0; i < 3; i++) {
          totalX += (touches[i].clientX - rect.left - stagePosVal.x) / scale;
          totalY += (touches[i].clientY - rect.top - stagePosVal.y) / scale;
        }
        const cx = totalX / 3;
        const cy = totalY / 3;

        setIsActivelyErasing(true);
        setActiveEraserPos({ x: cx, y: cy });

        const current = slides[activeSlideIdx];
        if (current) {
          const { updatedLines, hasModified } = applyStrokeEraserToLines(current.lines, cx, cy, eraserSize);
          if (hasModified) {
            pushHistory();
            hasPushedEraserHistory.current = true;
            setSlides(prev => {
              const next = cloneSlides(prev);
              next[activeSlideIdx].lines = updatedLines;
              return next;
            });
          }
        }
        eraseAt(cx, cy);
        return;
      }

      // 3. Palm / Wrist Contact Rejection vs Palm Eraser
      if (touches.length === 1 && palmMode !== 'off') {
        const t0 = touches[0];
        const touchType = (t0 as any).touchType;
        if (touchType !== 'stylus') {
          const rx = t0.radiusX || (t0 as any).webkitRadiusX || 0;
          const ry = t0.radiusY || (t0 as any).webkitRadiusY || 0;
          const isLargeContact = rx >= 18 || ry >= 18;
          const isStylusSuppression = Date.now() - lastStylusTimeRef.current < 260;

          if (isLargeContact || isStylusSuppression) {
            e.evt.preventDefault?.();
            discardPendingOrAccidentalStroke();
            if (palmMode === 'auto_reject') {
              gestureModeRef.current = 'idle';
              return;
            }
            if (palmMode === 'palm_eraser' && isLargeContact) {
              gestureModeRef.current = 'palm_erase';
              setIsActivelyErasing(true);
              setActiveEraserPos({ x: pos.x, y: pos.y });
              const current = slides[activeSlideIdx];
              if (current) {
                const { updatedLines, hasModified } = applyStrokeEraserToLines(current.lines, pos.x, pos.y, eraserSize);
                if (hasModified) {
                  pushHistory();
                  hasPushedEraserHistory.current = true;
                  setSlides(prev => {
                    const next = cloneSlides(prev);
                    next[activeSlideIdx].lines = updatedLines;
                    return next;
                  });
                }
              }
              eraseAt(pos.x, pos.y);
              return;
            }
          }
        }
      }
    }

    // PointerEvent contact geometry & stylus priority check for palm rejection
    if (e.evt && e.evt.pointerType === 'touch' && palmMode !== 'off') {
      const w = e.evt.width || 0;
      const h = e.evt.height || 0;
      const isLargePointer = w >= 26 || h >= 26 || (w > 0 && h > 0 && w * h >= 600);
      const isStylusSuppression = Date.now() - lastStylusTimeRef.current < 260;

      if (isLargePointer || isStylusSuppression) {
        e.evt.preventDefault?.();
        discardPendingOrAccidentalStroke();
        if (palmMode === 'auto_reject') {
          gestureModeRef.current = 'idle';
          return;
        }
        if (palmMode === 'palm_eraser' && isLargePointer) {
          gestureModeRef.current = 'palm_erase';
          setIsActivelyErasing(true);
          setActiveEraserPos({ x: pos.x, y: pos.y });
          const current = slides[activeSlideIdx];
          if (current) {
            const { updatedLines, hasModified } = applyStrokeEraserToLines(current.lines, pos.x, pos.y, eraserSize);
            if (hasModified) {
              pushHistory();
              hasPushedEraserHistory.current = true;
              setSlides(prev => {
                const next = cloneSlides(prev);
                next[activeSlideIdx].lines = updatedLines;
                return next;
              });
            }
          }
          eraseAt(pos.x, pos.y);
          return;
        }
      }
    }

    if (tool === 'pan') {
      return;
    }

    if (tool === 'area_eraser') {
      isDrawing.current = true;
      gestureModeRef.current = 'area_ray_erase';
      areaEraserRayRef.current = [pos.x, pos.y];
      setAreaEraserRayPoints([pos.x, pos.y]);
      return;
    }

    if (tool === 'object_eraser') {
      isDrawing.current = true;
      hasPushedEraserHistory.current = false;
      setIsActivelyErasing(true);
      setActiveEraserPos({ x: pos.x, y: pos.y });

      const current = slides[activeSlideIdx];
      const radius = eraserSize;
      const willHitLine = current?.lines.some(l => l.tool !== 'eraser' && doesCircleIntersectStroke(l.points, pos.x, pos.y, radius));
      const willHitShape = current?.shapes.some(s => isCloseToShape(s, pos.x, pos.y, radius));
      if (willHitLine || willHitShape) {
        pushHistory();
        hasPushedEraserHistory.current = true;
      }
      eraseAt(pos.x, pos.y);
      return;
    }

    if (tool === 'eraser') {
      isDrawing.current = true;
      hasPushedEraserHistory.current = false;
      setIsActivelyErasing(true);
      setActiveEraserPos({ x: pos.x, y: pos.y });

      const current = slides[activeSlideIdx];
      if (current) {
        const { updatedLines, hasModified } = applyStrokeEraserToLines(current.lines, pos.x, pos.y, eraserSize);
        if (hasModified) {
          pushHistory();
          hasPushedEraserHistory.current = true;
          setSlides(prev => {
            const next = cloneSlides(prev);
            next[activeSlideIdx].lines = updatedLines;
            return next;
          });
        }
      }
      return;
    }
    
    if (tool === 'select') {
      // Allow Konva Transformer anchor handles to transform without resetting selection or starting marquee
      let checkNode = e.target;
      while (checkNode) {
        if (checkNode.className === 'Transformer') {
          isMarqueeSelecting.current = false;
          return;
        }
        checkNode = checkNode.getParent?.();
      }

      const slide = slides[activeSlideIdx];
      let directHitItem: { id: string; type: 'shape' | 'line' } | null = null;
      let targetNode = e.target;
      const stage = e.target?.getStage?.();
      while (targetNode && targetNode !== stage) {
        const nodeId = targetNode.id?.();
        if (nodeId && slide) {
          if (slide.shapes.some(s => s.id === nodeId)) {
            directHitItem = { id: nodeId, type: 'shape' };
            break;
          }
          if (slide.lines.some(l => l.id === nodeId)) {
            directHitItem = { id: nodeId, type: 'line' };
            break;
          }
        }
        targetNode = targetNode.getParent?.();
      }

      const hitItem = directHitItem || findObjectAtPosition(pos.x, pos.y, slide);
      if (hitItem && slide) {
        const hitShape = hitItem.type === 'shape' ? slide.shapes.find(s => s.id === hitItem.id) : undefined;
        const isModifier = Boolean(e.evt?.shiftKey || e.evt?.ctrlKey || e.evt?.metaKey);
        const expanded = hitShape?.type === 'mindmap_node'
          ? [hitItem]
          : expandSelectionWithGroups(slide, [hitItem]);
        const alreadySelected = selectedIdsRef.current.some(s => s.id === hitItem.id);

        if (isModifier) {
          if (alreadySelected) {
            const removeSet = new Set(expanded.map(g => g.id));
            const next = selectedIdsRef.current.filter(item => !removeSet.has(item.id));
            selectedIdsRef.current = next;
            setSelectedIds(next);
          } else {
            const map = new Map(selectedIdsRef.current.map(item => [item.id, item]));
            expanded.forEach(item => map.set(item.id, item));
            const next = Array.from(map.values());
            selectedIdsRef.current = next;
            setSelectedIds(next);
          }
        } else if (!alreadySelected) {
          selectedIdsRef.current = expanded;
          setSelectedIds(expanded);
        }
        isMarqueeSelecting.current = false;
        return;
      }

      // No object under pointer: Start Rectangular Marquee Selection Box
      isMarqueeSelecting.current = true;
      const initialMarquee = {
        visible: true,
        x1: pos.x,
        y1: pos.y,
        x2: pos.x,
        y2: pos.y
      };
      marqueeRectRef.current = initialMarquee;
      setMarqueeRect(initialMarquee);
      if (!e.evt?.shiftKey && !e.evt?.ctrlKey && !e.evt?.metaKey) {
        selectedIdsRef.current = [];
        setSelectedIds([]);
      }
      return;
    }
    
    if (tool === 'shape' && shapeType === 'text') {
      isDrawing.current = false;
      setTextModal({
        open: true,
        mode: 'create',
        x: pos.x,
        y: pos.y,
        value: ''
      });
      return;
    }

    isDrawing.current = true;
    
    const normalizeHexColor = (hex: string, alphaHex?: string) => {
      let clean = String(hex || '#ffffff').trim();
      if (clean.startsWith('#') && clean.length === 4) {
        clean = '#' + clean[1] + clean[1] + clean[2] + clean[2] + clean[3] + clean[3];
      } else if (clean.startsWith('#') && clean.length === 9) {
        clean = clean.slice(0, 7);
      }
      return alphaHex && clean.startsWith('#') && clean.length === 7 ? clean + alphaHex : clean;
    };

    if (isInkTool(tool)) {
      let colorStr = normalizeHexColor(brushColor);
      if (tool === 'pencil') {
        colorStr = normalizeHexColor(brushColor, 'c8');
      } else if (tool === 'highlighter') {
        colorStr = normalizeHexColor(brushColor, '40');
      } else if (tool === 'formula_pen') {
        if (formulaConvertTimeoutRef.current) {
          clearTimeout(formulaConvertTimeoutRef.current);
          formulaConvertTimeoutRef.current = null;
        }
      }

      const sizeVal = getInkBaseWidth(tool, brushSize);
      const pointerSrc = latestPointerInfoRef.current || e.evt;
      const p0 = normalizePointerPressure(pointerSrc);
      lastPressureRef.current = p0;

      const newLineId = Date.now().toString();
      currentDrawingLineIdRef.current = newLineId;
      lastStrokeStartTimeRef.current = Date.now();
      gestureModeRef.current = 'drawing';

      const newLine: LineObj = {
        id: newLineId,
        tool,
        color: colorStr,
        brushSize: sizeVal,
        x: 0,
        y: 0,
        points: [pos.x - 0.25, pos.y, pos.x + 0.25, pos.y],
        pressures: [p0, p0],
      };

      const isSingleTouchNonStylus =
        Boolean(e.evt?.touches && e.evt.touches.length === 1 && (e.evt.touches[0] as any).touchType !== 'stylus') ||
        (latestPointerInfoRef.current?.pointerType === 'touch' || e.evt?.pointerType === 'touch');

      if (isSingleTouchNonStylus) {
        // Buffer single touch stroke until moved >3.5px or lifted alone, preventing stray dots when 2nd finger lands
        const scrX = e.evt?.touches?.[0]?.clientX ?? e.evt?.clientX ?? pos.x;
        const scrY = e.evt?.touches?.[0]?.clientY ?? e.evt?.clientY ?? pos.y;
        pendingTouchStrokeRef.current = {
          line: newLine,
          startScreenX: scrX,
          startScreenY: scrY,
          pointerType: latestPointerInfoRef.current?.pointerType || e.evt?.pointerType || 'touch'
        };
      } else {
        pushHistory();
        if (tool === 'formula_pen') {
          formulaStrokeIdsRef.current.push(newLineId);
        }
        setSlides(prev => {
          const updated = cloneSlides(prev);
          updated[activeSlideIdx].lines.push(newLine);
          return updated;
        });
      }
    } else if (tool === 'shape') {
      pushHistory();
      const isMathInstrument =
        shapeType === 'ruler-15' ||
        shapeType === 'ruler-30' ||
        shapeType === 'protractor' ||
        shapeType === 'compass' ||
        shapeType === 'setsquare-45' ||
        shapeType === 'setsquare-30-60' ||
        shapeType === 'ruler' ||
        shapeType === 'setsquare' ||
        shapeType === 'divider' ||
        shapeType === 'angle-meter';

      const defaultDim = isMathInstrument
        ? shapeType === 'ruler-30'
          ? { width: 400, height: 40, radius: 200 }
          : shapeType === 'ruler' || shapeType === 'ruler-15'
          ? { width: 240, height: 40, radius: 120 }
          : shapeType === 'protractor'
          ? { width: 240, height: 126, radius: 120 }
          : shapeType === 'compass'
          ? { width: 64, height: 128, radius: 64 }
          : shapeType === 'setsquare' || shapeType === 'setsquare-45'
          ? { width: 150, height: 150, radius: 75 }
          : shapeType === 'setsquare-30-60'
          ? { width: 92, height: 160, radius: 80 }
          : shapeType === 'divider'
          ? { width: 68, height: 145, radius: 70 }
          : { width: 130, height: 95, radius: 65 }
        : { width: 0, height: 0, radius: 0 };

      const effectiveFill =
        shapeType === 'line' || shapeType === 'arrow' ? 'transparent' : shapeFill;
      const newShapeId = Date.now().toString();
      const newShape: ShapeObj = {
        id: newShapeId,
        type: shapeType,
        x: pos.x,
        y: pos.y,
        stroke: normalizeHexColor(brushColor),
        strokeWidth: brushSize,
        fill: effectiveFill,
        width: defaultDim.width,
        height: defaultDim.height,
        radius: defaultDim.radius,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        points: [0, 0, 0, 0]
      };

      setSlides(prev => {
        const updated = cloneSlides(prev);
        updated[activeSlideIdx].shapes.push(newShape);
        return updated;
      });

      if (isMathInstrument) {
        setTool('select');
        setSelectedIds([{ id: newShapeId, type: 'shape' }]);
        setAiTip(`📐 Math instrument placed! Move, rotate, or resize to measure and guide lines.`);
      }
    }
  };

  const handleMouseMove = (e: any) => {
    // Deduplicate synthesized mouse move
    if (e.evt && !e.evt.touches && Date.now() - lastTouchTimeRef.current < 650) {
      return;
    }

    if (e.evt?.touches) {
      lastTouchTimeRef.current = Date.now();
      const touches = e.evt.touches;

      // Two-finger pinch to zoom & two-finger drag to pan in real-time
      if (touches.length === 2 && twoFingerTouchRef.current) {
        e.evt.preventDefault?.();
        const t0 = touches[0];
        const t1 = touches[1];
        const curDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const curCenter = { x: (t0.clientX + t1.clientX) / 2, y: (t0.clientY + t1.clientY) / 2 };

        const { startDist, startCenter, startScale, startStagePos } = twoFingerTouchRef.current;
        const scaleFactor = curDist / startDist;
        const newScale = Math.min(4.0, Math.max(0.4, startScale * scaleFactor));

        const containerRect = containerRef.current?.getBoundingClientRect() || { left: 0, top: 0 };
        const centerOnContainerX = startCenter.x - containerRect.left;
        const centerOnContainerY = startCenter.y - containerRect.top;

        const boardX = (centerOnContainerX - startStagePos.x) / startScale;
        const boardY = (centerOnContainerY - startStagePos.y) / startScale;

        const newStageX = (curCenter.x - containerRect.left) - boardX * newScale;
        const newStageY = (curCenter.y - containerRect.top) - boardY * newScale;

        setStageScale(newScale);
        setStagePos({ x: newStageX, y: newStageY });
        return;
      }

      // Three-finger active erase move
      if (touches.length === 3 || gestureModeRef.current === 'three_finger_erase') {
        if (touches.length < 3) {
          // If fewer than 3 touches remain, immediately cease erasing and hide cursor
          setIsActivelyErasing(false);
          setActiveEraserPos(null);
          gestureModeRef.current = 'idle';
          return;
        }
        e.evt.preventDefault?.();
        const stage = e.target.getStage();
        const stagePosVal = { x: stage.x(), y: stage.y() };
        const scale = stage.scaleX();
        const rect = stage.container().getBoundingClientRect();
        let totalX = 0, totalY = 0;
        for (let i = 0; i < 3; i++) {
          totalX += (touches[i].clientX - rect.left - stagePosVal.x) / scale;
          totalY += (touches[i].clientY - rect.top - stagePosVal.y) / scale;
        }
        const cx = totalX / 3;
        const cy = totalY / 3;

        setIsActivelyErasing(true);
        setActiveEraserPos({ x: cx, y: cy });

        const current = slides[activeSlideIdx];
        if (current) {
          const { updatedLines, hasModified } = applyStrokeEraserToLines(current.lines, cx, cy, eraserSize);
          if (hasModified) {
            if (!hasPushedEraserHistory.current) {
              pushHistory();
              hasPushedEraserHistory.current = true;
            }
            setSlides(prev => {
              const next = cloneSlides(prev);
              next[activeSlideIdx].lines = updatedLines;
              return next;
            });
          }
        }
        eraseAt(cx, cy);
        return;
      }

      // Palm active erase move
      if (gestureModeRef.current === 'palm_erase') {
        e.evt.preventDefault?.();
        const stage = e.target.getStage();
        const point = getRelativePointerPosition(stage);
        if (point) {
          setIsActivelyErasing(true);
          setActiveEraserPos(point);
          const current = slides[activeSlideIdx];
          if (current) {
            const { updatedLines, hasModified } = applyStrokeEraserToLines(current.lines, point.x, point.y, eraserSize);
            if (hasModified) {
              if (!hasPushedEraserHistory.current) {
                pushHistory();
                hasPushedEraserHistory.current = true;
              }
              setSlides(prev => {
                const next = cloneSlides(prev);
                next[activeSlideIdx].lines = updatedLines;
                return next;
              });
            }
          }
          eraseAt(point.x, point.y);
        }
        return;
      }
    }

    const stage = e.target.getStage();
    const point = getRelativePointerPosition(stage);

    // Update rectangular marquee selection box while dragging on empty canvas
    if (tool === 'select' && isMarqueeSelecting.current && point) {
      const updatedMarquee = {
        ...marqueeRectRef.current,
        visible: true,
        x2: point.x,
        y2: point.y
      };
      marqueeRectRef.current = updatedMarquee;
      setMarqueeRect(updatedMarquee);
      return;
    }

    // STRICT: Only show eraser cursor and process erasing while user is actively erasing!
    // Never leave an eraser circle hovering or drawn on canvas when idle
    if (!isDrawing.current) {
      if (isActivelyErasing) {
        setIsActivelyErasing(false);
        setActiveEraserPos(null);
      }
      return;
    }
    if (!point) return;

    if (tool === 'area_eraser') {
      const nextPts = areaEraserRayRef.current.concat([point.x, point.y]);
      areaEraserRayRef.current = nextPts;
      setAreaEraserRayPoints(nextPts);
      return;
    }

    if (tool === 'object_eraser') {
      setIsActivelyErasing(true);
      setActiveEraserPos(point);
      const current = slides[activeSlideIdx];
      const radius = eraserSize;
      const willHitLine = current?.lines.some(l => l.tool !== 'eraser' && doesCircleIntersectStroke(l.points, point.x, point.y, radius));
      const willHitShape = current?.shapes.some(s => isCloseToShape(s, point.x, point.y, radius));
      if ((willHitLine || willHitShape) && !hasPushedEraserHistory.current) {
        pushHistory();
        hasPushedEraserHistory.current = true;
      }
      eraseAt(point.x, point.y);
      return;
    }

    if (tool === 'eraser') {
      setIsActivelyErasing(true);
      setActiveEraserPos(point);
      const current = slides[activeSlideIdx];
      if (current) {
        const { updatedLines, hasModified } = applyStrokeEraserToLines(current.lines, point.x, point.y, eraserSize);
        if (hasModified) {
          if (!hasPushedEraserHistory.current) {
            pushHistory();
            hasPushedEraserHistory.current = true;
          }
          setSlides(prev => {
            const next = cloneSlides(prev);
            next[activeSlideIdx].lines = updatedLines;
            return next;
          });
        }
      }
      return;
    }

    if (tool === 'select' || tool === 'pan') return;

    const pointerSrc = latestPointerInfoRef.current || e.evt;
    const isMouseInput = String(pointerSrc?.pointerType || '').toLowerCase() === 'mouse';
    const rawMovePressure = normalizePointerPressure(pointerSrc);
    const nextSmoothedPressure = isMouseInput
      ? DEFAULT_MOUSE_PRESSURE
      : smoothPointerPressure(lastPressureRef.current, rawMovePressure);
    lastPressureRef.current = nextSmoothedPressure;

    // Promote buffered single-touch stroke once user moves >3.5px on a single touch
    if (pendingTouchStrokeRef.current) {
      const pending = pendingTouchStrokeRef.current;
      const scrX = e.evt?.touches?.[0]?.clientX ?? e.evt?.clientX ?? point.x;
      const scrY = e.evt?.touches?.[0]?.clientY ?? e.evt?.clientY ?? point.y;
      const movedPx = Math.hypot(scrX - pending.startScreenX, scrY - pending.startScreenY);
      pending.line.points.push(point.x, point.y);
      pending.line.pressures = (pending.line.pressures || [DEFAULT_MOUSE_PRESSURE, DEFAULT_MOUSE_PRESSURE]).concat(nextSmoothedPressure);
      if (movedPx < 3.5) {
        return;
      }
      commitPendingTouchStroke();
    }

    setSlides(prev => {
      const updated = [...prev];
      const currentSlide = updated[activeSlideIdx];

      if (isInkTool(tool)) {
        const lastLine = currentSlide.lines[currentSlide.lines.length - 1];
        if (lastLine) {
          const prevPressures = Array.isArray(lastLine.pressures)
            ? lastLine.pressures
            : new Array(Math.floor(lastLine.points.length / 2)).fill(DEFAULT_MOUSE_PRESSURE);
          if (
            lastLine.points.length === 4 &&
            Math.abs(lastLine.points[2] - lastLine.points[0] - 0.5) < 0.02 &&
            lastLine.points[1] === lastLine.points[3]
          ) {
            lastLine.points = [lastLine.points[0] + 0.25, lastLine.points[1], point.x, point.y];
            lastLine.pressures = [prevPressures[0] ?? DEFAULT_MOUSE_PRESSURE, nextSmoothedPressure];
          } else {
            lastLine.points = lastLine.points.concat([point.x, point.y]);
            lastLine.pressures = prevPressures.concat(nextSmoothedPressure);
          }
        }
      } else if (tool === 'shape') {
        const lastShape = currentSlide.shapes[currentSlide.shapes.length - 1];
        if (lastShape) {
          const isMathInst =
            lastShape.type === 'ruler-15' ||
            lastShape.type === 'ruler-30' ||
            lastShape.type === 'protractor' ||
            lastShape.type === 'compass' ||
            lastShape.type === 'setsquare-45' ||
            lastShape.type === 'setsquare-30-60' ||
            lastShape.type === 'ruler' ||
            lastShape.type === 'setsquare' ||
            lastShape.type === 'divider' ||
            lastShape.type === 'angle-meter';

          if (!isMathInst) {
            if (lastShape.type === 'rect') {
              lastShape.width = point.x - lastShape.x;
              lastShape.height = point.y - lastShape.y;
            } else if (lastShape.type === 'square') {
              const size = Math.max(Math.abs(point.x - lastShape.x), Math.abs(point.y - lastShape.y));
              lastShape.width = (point.x < lastShape.x ? -1 : 1) * size;
              lastShape.height = (point.y < lastShape.y ? -1 : 1) * size;
            } else if (lastShape.type === 'ellipse') {
              lastShape.width = point.x - lastShape.x;
              lastShape.height = point.y - lastShape.y;
            } else if (lastShape.type === 'circle') {
              lastShape.radius = Math.sqrt(Math.pow(point.x - lastShape.x, 2) + Math.pow(point.y - lastShape.y, 2));
            } else if (lastShape.type === 'line' || lastShape.type === 'arrow') {
              lastShape.points = [0, 0, point.x - lastShape.x, point.y - lastShape.y];
            } else if (
              lastShape.type === 'triangle' || 
              lastShape.type === 'polygon' || 
              lastShape.type === 'pentagon' || 
              lastShape.type === 'star' || 
              lastShape.type === 'geometry'
            ) {
              lastShape.radius = Math.sqrt(Math.pow(point.x - lastShape.x, 2) + Math.pow(point.y - lastShape.y, 2));
            }
          }
        }
      }
      return updated;
    });
  };

  const finalizeMarqueeSelection = (isModifier: boolean = false) => {
    if (!isMarqueeSelecting.current) return false;
    isMarqueeSelecting.current = false;
    const { x1, y1, x2, y2 } = marqueeRectRef.current;
    setMarqueeRect({ visible: false, x1: 0, y1: 0, x2: 0, y2: 0 });
    marqueeRectRef.current = { visible: false, x1: 0, y1: 0, x2: 0, y2: 0 };

    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);
    if (rw > 3 || rh > 3) {
      const current = slides[activeSlideIdx];
      if (current) {
        const rawMatches = findElementsInMarquee(
          current,
          { x1, y1, x2, y2 },
          selectionMode
        );
        const matches = expandSelectionWithGroups(current, rawMatches);
        if (isModifier) {
          const map = new Map(selectedIdsRef.current.map(i => [i.id, i]));
          matches.forEach(m => map.set(m.id, m));
          const merged = Array.from(map.values());
          selectedIdsRef.current = merged;
          setSelectedIds(merged);
        } else {
          selectedIdsRef.current = matches;
          setSelectedIds(matches);
        }
      }
    }
    return true;
  };

  const handleMouseUp = (e?: any) => {
    // Two-finger pinch-pan gesture completion
    if (gestureModeRef.current === 'two_finger_pinch_pan') {
      twoFingerTouchRef.current = null;
      gestureModeRef.current = 'idle';
      touchLiftCooldownRef.current = Date.now();
      pendingTouchStrokeRef.current = null;
      isDrawing.current = false;
      return;
    }

    // Complete Single-Ray Area Eraser sweep
    if (gestureModeRef.current === 'area_ray_erase' || tool === 'area_eraser') {
      if (areaEraserRayRef.current.length >= 4) {
        executeAreaRayErase(areaEraserRayRef.current);
      }
      areaEraserRayRef.current = [];
      setAreaEraserRayPoints([]);
      gestureModeRef.current = 'idle';
      isDrawing.current = false;
      return;
    }

    // Promote single-finger tap dot ONLY if pointer lifted cleanly without multi-touch/palm
    if (pendingTouchStrokeRef.current) {
      commitPendingTouchStroke();
    }

    // Complete rectangular marquee selection
    if (tool === 'select' && isMarqueeSelecting.current) {
      const isModifier = Boolean(e?.evt?.shiftKey || e?.evt?.ctrlKey || e?.evt?.metaKey);
      finalizeMarqueeSelection(isModifier);
      return;
    }

    setIsActivelyErasing(false);
    setActiveEraserPos(null);
    gestureModeRef.current = 'idle';
    currentDrawingLineIdRef.current = null;
    isDrawing.current = false;
    hasPushedEraserHistory.current = false;

    // Formula Pen: schedule conversion of handwriting into aligned real text
    if (tool === 'formula_pen' && formulaStrokeIdsRef.current.length > 0) {
      if (formulaConvertTimeoutRef.current) {
        clearTimeout(formulaConvertTimeoutRef.current);
      }
      formulaConvertTimeoutRef.current = setTimeout(() => {
        convertFormulaHandwriting();
      }, 950);
    }

    // AI Predictive Shape Assistant Engine
    if (aiShapeAssistant && isInkTool(tool) && tool !== 'formula_pen') {
      const currentSlide = slides[activeSlideIdx];
      const lastLine = currentSlide.lines[currentSlide.lines.length - 1];
      
      if (lastLine && lastLine.points.length >= 14) {
        const pts = lastLine.points;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        let sumX = 0, sumY = 0;
        const count = pts.length / 2;
        
        for (let i = 0; i < pts.length; i += 2) {
          const px = pts[i];
          const py = pts[i + 1];
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
          sumX += px;
          sumY += py;
        }

        const width = maxX - minX;
        const height = maxY - minY;
        const centerX = sumX / count;
        const centerY = sumY / count;

        const startX = pts[0];
        const startY = pts[1];
        const endX = pts[pts.length - 2];
        const endY = pts[pts.length - 1];
        
        const startEndDist = Math.sqrt(Math.pow(endX - startX, 2) + Math.pow(endY - startY, 2));
        const diag = Math.sqrt(width * width + height * height);

        let pathLen = 0;
        for (let i = 2; i < pts.length; i += 2) {
          pathLen += Math.sqrt(Math.pow(pts[i] - pts[i - 2], 2) + Math.pow(pts[i + 1] - pts[i - 1], 2));
        }
        const straightLen = Math.sqrt(Math.pow(endX - startX, 2) + Math.pow(endY - startY, 2));

        // Strict closure: only consider closed when ends meet cleanly and dimensions are substantial
        const isClosed = startEndDist < Math.min(30, diag * 0.20) && diag >= 45 && width >= 25 && height >= 25;

        let recognized: 'circle' | 'square' | 'rect' | 'triangle' | 'line' | null = null;

        if (isClosed) {
          // Circularity metrics
          let sumRadius = 0;
          for (let i = 0; i < pts.length; i += 2) {
            sumRadius += Math.sqrt(Math.pow(pts[i] - centerX, 2) + Math.pow(pts[i + 1] - centerY, 2));
          }
          const avgRadius = sumRadius / count;
          
          let variance = 0;
          for (let i = 0; i < pts.length; i += 2) {
            const r = Math.sqrt(Math.pow(pts[i] - centerX, 2) + Math.pow(pts[i + 1] - centerY, 2));
            variance += Math.pow(r - avgRadius, 2);
          }
          const stdDev = Math.sqrt(variance / count);
          const circularity = avgRadius > 0 ? stdDev / avgRadius : 1;
          const aspectDiff = Math.abs(width - height) / Math.max(width, height);

          // Circle recognition: must have low radial variance and balanced aspect ratio
          if (circularity < 0.22 && aspectDiff < 0.28) {
            recognized = 'circle';
          } else if (circularity >= 0.24) {
            // Check for true rectangle / square:
            // 1. Path length must approximately match box perimeter (2 * (w + h))
            const boxPerimeter = 2 * (width + height);
            const perimeterRatio = boxPerimeter > 0 ? pathLen / boxPerimeter : 0;

            // 2. Points adherence to 4 edges of the bounding box
            const marginX = Math.max(8, width * 0.16);
            const marginY = Math.max(8, height * 0.16);
            let edgePointsCount = 0;
            for (let i = 0; i < pts.length; i += 2) {
              const px = pts[i];
              const py = pts[i + 1];
              if (
                Math.abs(px - minX) <= marginX ||
                Math.abs(px - maxX) <= marginX ||
                Math.abs(py - minY) <= marginY ||
                Math.abs(py - maxY) <= marginY
              ) {
                edgePointsCount++;
              }
            }
            const edgeAdherence = edgePointsCount / count;

            // Only recognize as rectangle / square if points genuinely track the rectangular perimeter
            if (perimeterRatio >= 0.86 && perimeterRatio <= 1.25 && edgeAdherence >= 0.82) {
              recognized = aspectDiff < 0.18 ? 'square' : 'rect';
            }
          }
        } else if (diag >= 60 && pts.length >= 6) {
          // Straight line check: must be long enough and very straight (ratio > 0.94)
          if (straightLen / pathLen > 0.94) {
            recognized = 'line';
          }
        }

        if (recognized) {
          // Replace rough line with a beautiful vector shape
          setSlides(prev => {
            const updated = [...prev];
            const slide = updated[activeSlideIdx];
            // Remove the hand stroke
            slide.lines = slide.lines.filter(l => l.id !== lastLine.id);

            // Add the perfect geometry
            const cleanStroke = lastLine.color.substring(0, 7);
            if (recognized === 'circle') {
              const radius = Math.max(width, height) / 2;
              slide.shapes.push({
                id: `ai_${Date.now()}`,
                type: 'circle',
                x: centerX,
                y: centerY,
                radius,
                stroke: cleanStroke,
                strokeWidth: Math.max(2, lastLine.brushSize)
              });
            } else if (recognized === 'square') {
              const size = Math.max(width, height);
              slide.shapes.push({
                id: `ai_${Date.now()}`,
                type: 'square',
                x: centerX - size / 2,
                y: centerY - size / 2,
                width: size,
                height: size,
                stroke: cleanStroke,
                strokeWidth: Math.max(2, lastLine.brushSize)
              });
            } else if (recognized === 'rect') {
              slide.shapes.push({
                id: `ai_${Date.now()}`,
                type: 'rect',
                x: minX,
                y: minY,
                width,
                height,
                stroke: cleanStroke,
                strokeWidth: Math.max(2, lastLine.brushSize)
              });
            } else if (recognized === 'line') {
              slide.shapes.push({
                id: `ai_${Date.now()}`,
                type: 'line',
                x: startX,
                y: startY,
                points: [0, 0, endX - startX, endY - startY],
                stroke: cleanStroke,
                strokeWidth: Math.max(2, lastLine.brushSize)
              });
            }

            return updated;
          });
          setAiTip(`🪄 AI Assistant: Sketched path converted to a perfect ${recognized}!`);
        }
      }
    }
  };

  const handleInteractionStop = (ev?: any) => {
    if (isMarqueeSelecting.current) {
      const isModifier = Boolean(ev?.shiftKey || ev?.ctrlKey || ev?.metaKey);
      finalizeMarqueeSelection(isModifier);
    }
    if (areaEraserRayRef.current.length >= 4) {
      executeAreaRayErase(areaEraserRayRef.current);
    }
    areaEraserRayRef.current = [];
    setAreaEraserRayPoints([]);
    if (pendingTouchStrokeRef.current) {
      commitPendingTouchStroke();
    }
    setIsActivelyErasing(false);
    setActiveEraserPos(null);
    gestureModeRef.current = 'idle';
    currentDrawingLineIdRef.current = null;
    isDrawing.current = false;
    hasPushedEraserHistory.current = false;
  };

  const handleGlobalStopRef = useRef<(ev?: any) => void>(() => {});
  handleGlobalStopRef.current = (ev?: any) => {
    handleInteractionStop(ev);
  };

  useEffect(() => {
    const onWindowStop = (ev: Event) => {
      handleGlobalStopRef.current(ev);
    };
    window.addEventListener('mouseup', onWindowStop);
    window.addEventListener('pointerup', onWindowStop);
    window.addEventListener('touchend', onWindowStop);
    window.addEventListener('pointercancel', onWindowStop);
    window.addEventListener('blur', onWindowStop);
    return () => {
      window.removeEventListener('mouseup', onWindowStop);
      window.removeEventListener('pointerup', onWindowStop);
      window.removeEventListener('touchend', onWindowStop);
      window.removeEventListener('pointercancel', onWindowStop);
      window.removeEventListener('blur', onWindowStop);
    };
  }, []);
  
  const handleObjectClick = (e: any, id: string, type: 'line' | 'shape') => {
    if (tool === 'object_eraser') {
      pushHistory();
      setSlides(prev => {
        const updated = [...prev];
        if (type === 'line') {
          updated[activeSlideIdx].lines = updated[activeSlideIdx].lines.filter(l => l.id !== id);
        } else {
          updated[activeSlideIdx].shapes = updated[activeSlideIdx].shapes.filter(s => s.id !== id);
        }
        return updated;
      });
      setSelectedIds(prev => prev.filter(item => item.id !== id));
    } else if (tool === 'select') {
      e.cancelBubble = true;
      const slide = slides[activeSlideIdx];
      const clickedObj = type === 'shape'
        ? slide?.shapes.find(s => s.id === id)
        : slide?.lines.find(l => l.id === id);
      const groupId = clickedObj?.groupId;

      // Mind Map nodes select individually so nodes can be moved & edited freely
      const groupMembers: { id: string; type: 'shape' | 'line' }[] = [];
      const isMindMapNode = type === 'shape' && (clickedObj as ShapeObj | undefined)?.type === 'mindmap_node';
      if (groupId && slide && !isMindMapNode) {
        slide.shapes.filter(s => s.groupId === groupId).forEach(s => groupMembers.push({ id: s.id, type: 'shape' }));
        slide.lines.filter(l => l.groupId === groupId).forEach(l => groupMembers.push({ id: l.id, type: 'line' }));
      } else {
        groupMembers.push({ id, type });
      }

      const isMultiModifier = e.evt?.shiftKey || e.evt?.ctrlKey || e.evt?.metaKey;
      if (isMultiModifier) {
        setSelectedIds(prev => {
          const exists = prev.some(item => item.id === id);
          if (exists) {
            const removeIds = new Set(groupMembers.map(g => g.id));
            return prev.filter(item => !removeIds.has(item.id));
          }
          const next = [...prev];
          groupMembers.forEach(gm => {
            if (!next.some(n => n.id === gm.id)) next.push(gm);
          });
          return next;
        });
      } else {
        setSelectedIds(groupMembers);
      }
    }
  };

  const handleClearCanvas = () => {
    pushHistory();
    saveWhiteboardRecoverySnapshot(slides);
    setSlides(prev => {
      const updated = cloneSlides(prev);
      updated[activeSlideIdx].lines = [];
      updated[activeSlideIdx].shapes = [];
      return updated;
    });
    setSelectedIds([]);
    setAiTip('🧹 Slide cleared (use Undo to restore)');
  };

  const handleCreateNewWhiteboard = async () => {
    // Preserve current open document before switching to a brand new board
    if (latestCloudDocIdRef.current && isCloudDirtyRef.current) {
      await flushCloudSave().catch(() => null);
    } else if (!latestCloudDocIdRef.current && hasSlideContent(latestSlidesRef.current)) {
      const prevLocalId = latestLocalDocIdRef.current || generateLocalWhiteboardId();
      await saveLocalWhiteboard({
        id: prevLocalId,
        title: latestCloudTitleRef.current || 'Untitled Whiteboard',
        slides: latestSlidesRef.current,
        user: currentUser
      }).catch(() => null);
    }

    const freshLocalId = generateLocalWhiteboardId();
    const freshSlide: Slide = {
      id: `slide_${Date.now()}`,
      title: 'Slide 1',
      name: 'Slide 1',
      backgroundColor,
      backgroundPattern,
      shapes: [],
      lines: [],
      stickies: []
    };

    latestCloudDocIdRef.current = null;
    setActiveCloudDocId(null);
    expectedUpdatedAtRef.current = undefined;
    expectedRevisionRef.current = undefined;
    setExpectedUpdatedAt(undefined);

    latestLocalDocIdRef.current = freshLocalId;
    setActiveLocalDocId(freshLocalId);
    setActiveLocalBoardPointer(currentUser, freshLocalId);

    setCloudDocTitle('Untitled Whiteboard');
    setSlides([freshSlide]);
    setActiveSlideIdx(0);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedIds([]);
    setStageScale(1);
    setStagePos({ x: 0, y: 0 });
    isCloudDirtyRef.current = false;
    setCloudSaveStatus('idle');
    setCloudError(null);
    setAiTip('🆕 Created new whiteboard (previous board preserved)');
  };

  // Slide Manager Actions (support both active slide and thumbnail drawer index)
  const handleAddSlide = () => {
    pushHistory();
    const nextNum = slides.length + 1;
    setSlides(prev => [
      ...prev,
      {
        id: `slide_${Date.now()}`,
        title: `Slide ${nextNum}`,
        name: `Slide ${nextNum}`,
        backgroundColor,
        backgroundPattern,
        shapes: [],
        lines: [],
        stickies: []
      }
    ]);
    setActiveSlideIdx(slides.length);
    setSelectedIds([]);
  };

  const handleDuplicateSlide = (targetIdx?: number) => {
    const idx = typeof targetIdx === 'number' ? targetIdx : activeSlideIdx;
    const current = slides[idx];
    if (!current) return;
    pushHistory();
    const baseTitle = current.title || current.name || `Slide ${idx + 1}`;
    const duplicated: Slide = {
      id: `slide_${Date.now()}`,
      title: `${baseTitle} (Copy)`,
      name: `${baseTitle} (Copy)`,
      backgroundColor: current.backgroundColor,
      backgroundPattern: current.backgroundPattern,
      shapes: current.shapes.map(s => ({ ...s, id: `shape_${Date.now()}_${Math.random().toString(36).substr(2, 5)}` })),
      lines: current.lines.map(l => ({ ...l, id: `line_${Date.now()}_${Math.random().toString(36).substr(2, 5)}` })),
      stickies: [...(current.stickies || [])]
    };
    setSlides(prev => {
      const updated = [...prev];
      updated.splice(idx + 1, 0, duplicated);
      return updated;
    });
    setActiveSlideIdx(idx + 1);
    setSelectedIds([]);
  };

  const handleDeleteSlide = (targetIdx?: number) => {
    if (slides.length <= 1) {
      setAiTip('Cannot delete the only remaining slide.');
      return;
    }
    const idx = typeof targetIdx === 'number' ? targetIdx : activeSlideIdx;
    pushHistory();
    setSlides(prev => prev.filter((_, i) => i !== idx));
    setActiveSlideIdx(prevIdx => {
      if (prevIdx > idx) return prevIdx - 1;
      return Math.max(0, Math.min(prevIdx, slides.length - 2));
    });
    setSelectedIds([]);
    setAiTip('Slide removed (use Undo to restore)');
  };

  const handleRenameSlide = (idx: number, title: string) => {
    setSlides(prev =>
      prev.map((s, i) => (i === idx ? { ...s, title, name: title } : s))
    );
  };

  const handleToggleLockSelectedObjects = () => {
    if (selectedIds.length === 0) return;
    pushHistory();
    const idSet = new Set(selectedIds.map(s => s.id));
    const current = slides[activeSlideIdx];
    const anyLocked = selectedIds.some(sel => {
      const sh = current?.shapes.find(s => s.id === sel.id);
      const ln = current?.lines.find(l => l.id === sel.id);
      return Boolean(sh?.isLocked || ln?.isLocked);
    });
    const nextLockState = !anyLocked;
    setSlides(prev => {
      const updated = cloneSlides(prev);
      const slide = updated[activeSlideIdx];
      if (!slide) return prev;
      slide.shapes.forEach(s => { if (idSet.has(s.id)) s.isLocked = nextLockState; });
      slide.lines.forEach(l => { if (idSet.has(l.id)) l.isLocked = nextLockState; });
      return updated;
    });
    setAiTip(nextLockState ? 'Selected objects locked' : 'Selected objects unlocked');
  };

  const handleToggleAnimationPlayback = (shapeId: string) => {
    setSlides(prev => {
      const updated = cloneSlides(prev);
      const sh = updated[activeSlideIdx]?.shapes.find(s => s.id === shapeId);
      if (sh) {
        sh.isPlaying = sh.isPlaying === false;
      }
      return updated;
    });
  };

  // Zoom viewport controls
  const handleZoomIn = () => setStageScale(prev => Math.min(4, prev + 0.15));
  const handleZoomOut = () => setStageScale(prev => Math.max(0.4, prev - 0.15));
  const handleResetZoom = () => {
    setStageScale(1);
    setStagePos({ x: 0, y: 0 });
  };

  // Selection Object Modifiers (supports both single and multi-selection)
  const handleModifyObjectColor = (color: string) => {
    if (selectedIds.length === 0) return;
    pushHistory();
    const idSet = new Set(selectedIds.map(s => s.id));
    setSlides(prev => {
      const updated = [...prev];
      const slide = updated[activeSlideIdx];
      slide.shapes.forEach(shape => {
        if (idSet.has(shape.id)) {
          shape.stroke = color;
          if (shape.type === 'text') shape.fill = color;
        }
      });
      slide.lines.forEach(line => {
        if (idSet.has(line.id)) line.color = color;
      });
      return updated;
    });
  };

  const handleModifyObjectFill = (color: string) => {
    if (selectedIds.length === 0) return;
    pushHistory();
    const idSet = new Set(selectedIds.filter(s => s.type === 'shape').map(s => s.id));
    setSlides(prev => {
      const updated = [...prev];
      const slide = updated[activeSlideIdx];
      slide.shapes.forEach(shape => {
        if (idSet.has(shape.id)) shape.fill = color;
      });
      return updated;
    });
  };

  const handleModifyObjectThickness = (size: number) => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds.map(s => s.id));
    setSlides(prev => {
      const updated = [...prev];
      const slide = updated[activeSlideIdx];
      slide.shapes.forEach(shape => {
        if (idSet.has(shape.id)) shape.strokeWidth = size;
      });
      slide.lines.forEach(line => {
        if (idSet.has(line.id)) line.brushSize = size;
      });
      return updated;
    });
  };

  const handleModifyObjectLayer = (order: 'front' | 'back') => {
    if (selectedIds.length === 0) return;
    pushHistory();
    setSlides(prev => {
      const updated = [...prev];
      const slide = updated[activeSlideIdx];
      selectedIds.forEach(sel => {
        if (sel.type === 'shape') {
          const shapeIdx = slide.shapes.findIndex(s => s.id === sel.id);
          if (shapeIdx > -1) {
            const [shape] = slide.shapes.splice(shapeIdx, 1);
            if (order === 'front') slide.shapes.push(shape);
            else slide.shapes.unshift(shape);
          }
        } else {
          const lineIdx = slide.lines.findIndex(l => l.id === sel.id);
          if (lineIdx > -1) {
            const [line] = slide.lines.splice(lineIdx, 1);
            if (order === 'front') slide.lines.push(line);
            else slide.lines.unshift(line);
          }
        }
      });
      return updated;
    });
  };

  const handleDeleteSelectedObject = () => {
    if (selectedIds.length === 0) return;
    pushHistory();
    const idSet = new Set(selectedIds.map(s => s.id));
    setSlides(prev => {
      const updated = cloneSlides(prev);
      const slide = updated[activeSlideIdx];
      slide.shapes = slide.shapes.filter(s => !idSet.has(s.id));
      slide.lines = slide.lines.filter(l => !idSet.has(l.id));
      return updated;
    });
    setSelectedIds([]);
  };

  const handleDuplicateSelectedObject = () => {
    if (selectedIds.length === 0) return;
    pushHistory();
    const newSelection: { id: string; type: 'shape' | 'line' }[] = [];
    const newGroupId = selectedIds.length > 1 ? `grp_${Date.now()}` : undefined;
    setSlides(prev => {
      const updated = [...prev];
      const slide = updated[activeSlideIdx];
      selectedIds.forEach(sel => {
        if (sel.type === 'shape') {
          const shape = slide.shapes.find(s => s.id === sel.id);
          if (shape) {
            const dup: ShapeObj = {
              ...shape,
              id: `shape_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              x: shape.x + 28,
              y: shape.y + 28,
              groupId: newGroupId || shape.groupId
            };
            slide.shapes.push(dup);
            newSelection.push({ id: dup.id, type: 'shape' });
          }
        } else {
          const line = slide.lines.find(l => l.id === sel.id);
          if (line) {
            const dup: LineObj = {
              ...line,
              id: `line_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              points: line.points.map(p => p + 28),
              groupId: newGroupId || line.groupId
            };
            slide.lines.push(dup);
            newSelection.push({ id: dup.id, type: 'line' });
          }
        }
      });
      return updated;
    });
    setTimeout(() => setSelectedIds(newSelection), 40);
    setAiTip(`📋 Duplicated ${selectedIds.length} object${selectedIds.length > 1 ? 's' : ''}`);
  };

  const handleGroupSelectedObjects = () => {
    if (selectedIds.length < 2) {
      setAiTip('ℹ️ Select 2 or more objects (drag marquee box or Shift+Click) to group.');
      return;
    }
    pushHistory();
    const gid = `group_${Date.now()}`;
    const idSet = new Set(selectedIds.map(s => s.id));
    setSlides(prev => {
      const updated = [...prev];
      const slide = updated[activeSlideIdx];
      slide.shapes.forEach(s => { if (idSet.has(s.id)) s.groupId = gid; });
      slide.lines.forEach(l => { if (idSet.has(l.id)) l.groupId = gid; });
      return updated;
    });
    setAiTip(`🔗 Grouped ${selectedIds.length} objects together`);
  };

  const handleUngroupSelectedObjects = () => {
    if (selectedIds.length === 0) return;
    pushHistory();
    const idSet = new Set(selectedIds.map(s => s.id));
    setSlides(prev => {
      const updated = [...prev];
      const slide = updated[activeSlideIdx];
      slide.shapes.forEach(s => { if (idSet.has(s.id)) delete s.groupId; });
      slide.lines.forEach(l => { if (idSet.has(l.id)) delete l.groupId; });
      return updated;
    });
    setAiTip(`🔓 Ungrouped selected objects`);
  };

  const handleEditSelectedObjectLabel = () => {
    if (!selectedObj || selectedObj.type !== 'shape') return;
    const slide = slides[activeSlideIdx];
    const shape = slide?.shapes.find(s => s.id === selectedObj.id);
    if (!shape) return;

    if (shape.type === 'mindmap_node') {
      handleMindMapOpenEditModal(shape);
      return;
    }

    setTextModal({
      open: true,
      mode: 'edit',
      shapeId: shape.id,
      value: shape.text || ''
    });
  };

  // Advanced Mind Map Node & Map Editing Handlers
  const handleMindMapOpenEditModal = (shape: ShapeObj) => {
    const m = shape.mindMapMeta;
    setMindMapEditModal({
      open: true,
      shapeId: shape.id,
      title: m?.title || shape.text || '',
      icon: m?.icon || '',
      description: m?.description || '',
      notes: m?.notes || '',
      link: m?.link || ''
    });
  };

  const handleSaveMindMapNodeEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mindMapEditModal.shapeId) return;
    pushHistory();
    setSlides(prev => {
      const next = cloneSlides(prev);
      const slide = next[activeSlideIdx];
      if (!slide) return prev;
      const sh = slide.shapes.find(s => s.id === mindMapEditModal.shapeId);
      if (sh && sh.mindMapMeta) {
        sh.mindMapMeta.title = mindMapEditModal.title.trim() || sh.mindMapMeta.title;
        sh.mindMapMeta.icon = mindMapEditModal.icon.trim() || undefined;
        sh.mindMapMeta.description = mindMapEditModal.description.trim() || undefined;
        sh.mindMapMeta.notes = mindMapEditModal.notes.trim() || undefined;
        sh.mindMapMeta.link = mindMapEditModal.link.trim() || undefined;
        sh.text = `${sh.mindMapMeta.icon ? sh.mindMapMeta.icon + ' ' : ''}${sh.mindMapMeta.title}`;
        sh.width = Math.max(sh.width || 160, Math.min(280, (sh.text.length * 8.2) + 46));
        slide.shapes = recomputeMindMapConnectors(slide.shapes, sh.mindMapMeta.mapId);
      }
      return next;
    });
    setMindMapEditModal(prev => ({ ...prev, open: false }));
  };

  const handleMindMapAddChild = (parentShapeId: string) => {
    const slide = slides[activeSlideIdx];
    const parent = slide?.shapes.find(s => s.id === parentShapeId);
    if (!parent?.mindMapMeta) return;
    const pm = parent.mindMapMeta;
    const mapId = pm.mapId;
    const palette = MIND_MAP_PALETTES[pm.paletteId || 'vibrant'] || MIND_MAP_PALETTES.vibrant;

    const siblingCount = slide.shapes.filter(
      s => s.mindMapMeta?.mapId === mapId && s.mindMapMeta?.role === 'node' && s.mindMapMeta?.parentId === pm.nodeId
    ).length;

    const nextLevel = (pm.level || 0) + 1;
    const newNodeId = `mm_n_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const color = pm.level === 0
      ? palette.branches[siblingCount % palette.branches.length]
      : (pm.colorHex || parent.stroke);

    const newW = 165;
    const newH = 48;
    const offsetDir = pm.layoutDirection === 'rtl' ? -1 : 1;
    const newX = parent.x + offsetDir * ((parent.width || 160) + 64);
    const newY = parent.y + (siblingCount * 62) - 24;

    const childNode: ShapeObj = {
      id: `${mapId}_${newNodeId}`,
      type: 'mindmap_node',
      x: newX,
      y: newY,
      width: newW,
      height: newH,
      stroke: color,
      strokeWidth: nextLevel === 1 ? 2.2 : 1.7,
      fill: nextLevel === 1 ? `${color}22` : palette.leafBg,
      text: `Subtopic ${siblingCount + 1}`,
      fontSize: nextLevel === 1 ? 13 : 12,
      groupId: mapId,
      mindMapMeta: {
        mapId,
        role: 'node',
        nodeId: newNodeId,
        parentId: pm.nodeId || 'center',
        level: nextLevel,
        nodeShape: nextLevel === 1 ? 'rounded' : 'capsule',
        paletteId: pm.paletteId,
        layoutDirection: pm.layoutDirection,
        connectorStyle: pm.connectorStyle,
        title: `Subtopic ${siblingCount + 1}`,
        colorHex: color,
        pinned: true
      }
    };

    const connector: ShapeObj = {
      id: `${mapId}_conn_${newNodeId}`,
      type: (pm.connectorStyle || 'organic') === 'arrow' ? 'arrow' : 'mindmap_edge',
      x: 0,
      y: 0,
      points: [parent.x + (parent.width || 160), parent.y + (parent.height || 50) / 2, newX, newY + newH / 2],
      stroke: color,
      strokeWidth: nextLevel <= 1 ? 2.5 : 1.9,
      fill: color,
      groupId: mapId,
      mindMapMeta: {
        mapId,
        role: 'connector',
        fromNodeId: pm.nodeId || 'center',
        toNodeId: newNodeId,
        connectorStyle: pm.connectorStyle || 'organic',
        paletteId: pm.paletteId,
        layoutDirection: pm.layoutDirection,
        colorHex: color
      }
    };

    pushHistory();
    setSlides(prev => {
      const next = cloneSlides(prev);
      const sl = next[activeSlideIdx];
      if (!sl) return prev;
      sl.shapes.unshift(connector);
      sl.shapes.push(childNode);
      if (parent.mindMapMeta) {
        const targetParent = sl.shapes.find(s => s.id === parentShapeId);
        if (targetParent?.mindMapMeta) targetParent.mindMapMeta.collapsed = false;
      }
      sl.shapes = recomputeMindMapConnectors(sl.shapes, mapId);
      return next;
    });
    setSelectedIds([{ id: childNode.id, type: 'shape' }]);
    setAiTip(`Added subtopic connected to "${pm.title || 'node'}"`);
  };

  const handleMindMapAddSibling = (shapeId: string) => {
    const slide = slides[activeSlideIdx];
    const node = slide?.shapes.find(s => s.id === shapeId);
    if (!node?.mindMapMeta) return;
    const parentId = node.mindMapMeta.parentId;
    if (!parentId) {
      handleMindMapAddChild(shapeId);
      return;
    }
    const parentShape = slide.shapes.find(
      s => s.mindMapMeta?.mapId === node.mindMapMeta?.mapId && s.mindMapMeta?.nodeId === parentId
    );
    if (parentShape) {
      handleMindMapAddChild(parentShape.id);
    }
  };

  const handleMindMapToggleCollapse = (shapeId: string) => {
    pushHistory();
    setSlides(prev => {
      const next = cloneSlides(prev);
      const slide = next[activeSlideIdx];
      const sh = slide?.shapes.find(s => s.id === shapeId);
      if (!sh?.mindMapMeta) return prev;
      sh.mindMapMeta.collapsed = !sh.mindMapMeta.collapsed;
      slide.shapes = relayoutExistingMindMap(slide.shapes, sh.mindMapMeta.mapId, {});
      return next;
    });
  };

  const handleMindMapChangeNodeShape = (shapeId: string, nodeShape: MindMapNodeShape) => {
    pushHistory();
    setSlides(prev => {
      const next = cloneSlides(prev);
      const slide = next[activeSlideIdx];
      const sh = slide?.shapes.find(s => s.id === shapeId);
      if (!sh?.mindMapMeta) return prev;
      sh.mindMapMeta.nodeShape = nodeShape;
      sh.mindMapMeta.pinned = true;
      slide.shapes = recomputeMindMapConnectors(slide.shapes, sh.mindMapMeta.mapId);
      return next;
    });
  };

  const handleMindMapUpdateMapSettings = (
    mapId: string,
    patch: { paletteId?: MindMapPaletteId; layoutDirection?: MindMapLayoutDirection; connectorStyle?: MindMapConnectorStyle }
  ) => {
    pushHistory();
    setSlides(prev => {
      const next = cloneSlides(prev);
      const slide = next[activeSlideIdx];
      if (!slide) return prev;
      if (patch.layoutDirection) {
        // Explicit layout change clears pin locks for clean redistribution
        slide.shapes.forEach(s => {
          if (s.mindMapMeta?.mapId === mapId && s.mindMapMeta.role === 'node') {
            s.mindMapMeta.pinned = false;
          }
        });
      }
      slide.shapes = relayoutExistingMindMap(slide.shapes, mapId, {
        ...patch,
        forceResetPinned: Boolean(patch.layoutDirection)
      });
      return next;
    });
  };

  const handleCommitTextModal = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const val = textModal.value.trim();
    if (textModal.mode === 'create' && val) {
      pushHistory();
      const newShape: ShapeObj = {
        id: Date.now().toString(),
        type: 'text',
        x: textModal.x ?? 180,
        y: textModal.y ?? 160,
        stroke: brushColor,
        strokeWidth: brushSize,
        fill: brushColor,
        width: 0,
        height: 0,
        radius: 0,
        points: [0, 0, 0, 0],
        text: val,
        fontSize: Math.max(18, brushSize * 4)
      };
      setSlides(prev => {
        const updated = cloneSlides(prev);
        updated[activeSlideIdx].shapes.push(newShape);
        return updated;
      });
    } else if (textModal.mode === 'edit' && textModal.shapeId) {
      pushHistory();
      setSlides(prev => {
        const updated = cloneSlides(prev);
        const target = updated[activeSlideIdx].shapes.find(s => s.id === textModal.shapeId);
        if (target) {
          target.text = textModal.value;
        }
        return updated;
      });
    }
    setTextModal({ open: false, mode: 'create', value: '' });
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const reconstructImagesForSlides = (targetSlides: Slide[]) => {
    targetSlides.forEach((sl, slIdx) => {
      sl.shapes.forEach((sh) => {
        if (sh.type === 'svg_node' && sh.svgRaw) {
          const img = new Image();
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sh.svgRaw);
          img.onload = () => {
            setSlides(prev => {
              const next = cloneSlides(prev);
              const target = next[slIdx]?.shapes.find(s => s.id === sh.id);
              if (target) target.imageObj = img;
              return next;
            });
          };
        } else if (sh.type === 'model_3d' && sh.scene3D) {
          const hiddenSet = new Set(sh.hiddenPartIds || []);
          const visibleScene = hiddenSet.size > 0
            ? { ...sh.scene3D, parts: (sh.scene3D.parts || []).filter(p => !hiddenSet.has(p.id)) }
            : sh.scene3D;
          const svgStr = sanitizeSvgClient(
            renderScene3DToSvg(
              visibleScene,
              sh.rotX ?? 22,
              sh.rotY ?? -32,
              sh.zoom3D ?? 1,
              sh.explode3D ?? 0,
              sh.showLabels3D ?? true
            )
          );
          if (svgStr) {
            const img = new Image();
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
            img.onload = () => {
              setSlides(prev => {
                const next = cloneSlides(prev);
                const target = next[slIdx]?.shapes.find(s => s.id === sh.id);
                if (target) target.imageObj = img;
                return next;
              });
            };
          }
        }
      });
    });
  };

  const handleSaveDocConfirm = async (fileName: string) => {
    setCloudSaveStatus('saving');
    setCloudError(null);
    const res = await saveWhiteboardToCloud(
      fileName,
      slides,
      currentUser,
      activeCloudDocId || undefined,
      expectedUpdatedAtRef.current,
      expectedRevisionRef.current
    );
    if (res.success) {
      isCloudDirtyRef.current = false;
      setCloudDocTitle(fileName);
      if (res.document?.id) {
        latestCloudDocIdRef.current = res.document.id;
        setActiveCloudDocId(res.document.id);
      }
      if (res.document?.updatedAt) {
        expectedUpdatedAtRef.current = res.document.updatedAt;
        setExpectedUpdatedAt(res.document.updatedAt);
      }
      if (typeof res.document?.revision === 'number') {
        expectedRevisionRef.current = res.document.revision;
      }
      // Remove local-only draft once verified in Cloud so no duplicate remains
      if (latestLocalDocIdRef.current) {
        void deleteLocalWhiteboard(latestLocalDocIdRef.current, currentUser).catch(() => {});
        setActiveLocalBoardPointer(currentUser, null);
      }
      setCloudSaveStatus('saved');
      setAiTip(`Saved "${fileName}" to StudentOS Cloud!`);
    } else {
      setCloudSaveStatus('failed');
      setCloudError(res.error || 'Failed to save to StudentOS Cloud');
      throw new Error(res.error || 'Failed to save to StudentOS Cloud');
    }
  };

  const handleRetryCloudSave = async () => {
    if (!activeCloudDocId) {
      setSaveDocModalOpen(true);
      return;
    }
    const res = await flushCloudSave();
    if (res?.success) {
      setAiTip('Cloud sync restored!');
    } else if (res && !res.success) {
      setAiTip(`Cloud sync error: ${res.error || 'Retry failed'}`);
    }
  };

  const handleCloseWithCloudFlush = async () => {
    if (activeCloudDocId && isCloudDirtyRef.current) {
      try {
        await flushCloudSave();
      } catch {}
    } else if (!activeCloudDocId && hasSlideContent(latestSlidesRef.current) && latestLocalDocIdRef.current) {
      try {
        await saveLocalWhiteboard({
          id: latestLocalDocIdRef.current,
          title: latestCloudTitleRef.current || 'Untitled Whiteboard',
          slides: latestSlidesRef.current,
          user: currentUser
        });
      } catch {}
    }
    onClose?.();
  };

  const handleExportWhiteboardPackage = () => {
    const savedName = exportWhiteboardDocumentFile(cloudDocTitle || 'Whiteboard Document', slides);
    setAiTip(`Exported "${savedName}.studentos-whiteboard" to your device!`);
  };

  const handleSelectCloudDocument = (
    loadedSlides: Slide[],
    title: string,
    meta?: { id: string; updatedAt?: string; revision?: number }
  ) => {
    pushHistory();
    const normalizedSlides = loadedSlides.map((sl, i) => ({
      ...sl,
      title: sl.title || sl.name || `Slide ${i + 1}`,
      name: sl.name || sl.title || `Slide ${i + 1}`
    }));
    setSlides(normalizedSlides);
    setActiveSlideIdx(0);
    setSelectedIds([]);
    if (meta?.id) {
      latestCloudDocIdRef.current = meta.id;
      setActiveCloudDocId(meta.id);
    }
    expectedUpdatedAtRef.current = meta?.updatedAt;
    expectedRevisionRef.current = typeof meta?.revision === 'number' ? meta.revision : undefined;
    setExpectedUpdatedAt(meta?.updatedAt);
    setCloudDocTitle(title || 'Untitled Whiteboard');
    isCloudDirtyRef.current = false;
    setCloudSaveStatus('saved');
    setCloudError(null);
    reconstructImagesForSlides(normalizedSlides);
    setAiTip(`Loaded "${title}" from StudentOS Cloud!`);
  };

  const handleSelectLocalDocument = (record: LocalWhiteboardRecord) => {
    if (!record || !Array.isArray(record.slides) || record.slides.length === 0) return;
    pushHistory();
    setSlides(record.slides);
    setActiveSlideIdx(0);
    setSelectedIds([]);
    latestCloudDocIdRef.current = null;
    setActiveCloudDocId(null);
    expectedUpdatedAtRef.current = undefined;
    expectedRevisionRef.current = undefined;
    setExpectedUpdatedAt(undefined);
    latestLocalDocIdRef.current = record.id;
    setActiveLocalDocId(record.id);
    setActiveLocalBoardPointer(currentUser, record.id);
    setCloudDocTitle(record.title || 'Untitled Whiteboard');
    isCloudDirtyRef.current = false;
    setCloudSaveStatus('saved');
    setCloudError(null);
    reconstructImagesForSlides(record.slides);
    setAiTip(`Opened local board "${record.title}" from this device`);
  };

  const handlePromotedLocalToCloud = (
    localId: string,
    cloudDoc: { id: string; fileName: string; updatedAt?: string; revision?: number; slides: Slide[] }
  ) => {
    if (latestLocalDocIdRef.current === localId) {
      latestCloudDocIdRef.current = cloudDoc.id;
      setActiveCloudDocId(cloudDoc.id);
      setCloudDocTitle(cloudDoc.fileName);
      expectedUpdatedAtRef.current = cloudDoc.updatedAt;
      expectedRevisionRef.current = cloudDoc.revision;
      setExpectedUpdatedAt(cloudDoc.updatedAt);
      setActiveLocalBoardPointer(currentUser, null);
      isCloudDirtyRef.current = false;
      setCloudSaveStatus('saved');
    }
    setAiTip(`Synced "${cloudDoc.fileName}" to StudentOS Cloud!`);
  };

  const handleLoadDocFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const rawText = evt.target?.result as string;
      const result = validateAndParseWhiteboardFile(rawText);

      if (!result.valid || !result.document) {
        setAiTip(`${result.error || 'Unable to load this Whiteboard file.'}`);
        return;
      }

      pushHistory();
      const loadedSlides = result.document.slides;
      setSlides(loadedSlides);
      setActiveSlideIdx(0);
      setSelectedIds([]);
      setCloudDocTitle(result.document.fileName || 'Imported Whiteboard');
      setActiveCloudDocId(null);
      setExpectedUpdatedAt(undefined);
      reconstructImagesForSlides(loadedSlides);
      setAiTip(`Successfully loaded "${result.document.fileName}" (${result.document.slideCount} slides)!`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportPNG = () => {
    if (!stageRef.current) return;
    if (trRef.current) trRef.current.nodes([]);
    const dataUrl = stageRef.current.toDataURL({ pixelRatio: 2 });
    const filename = `whiteboard_slide_${activeSlideIdx + 1}.png`;
    if (typeof (window as any).downloadAIVoice === 'function') {
      (window as any).downloadAIVoice(dataUrl, filename);
    } else {
      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    setAiTip(`Exported Slide ${activeSlideIdx + 1} as PNG`);
  };

  const handleExportAllPDF = async () => {
    if (!stageRef.current) return;
    if (trRef.current) trRef.current.nodes([]);
    setAiTip(`Rendering ${slides.length} slide${slides.length > 1 ? 's' : ''} for PDF export...`);
    try {
      const slideDataUrls = await Promise.all(
        slides.map(async (s, idx) => {
          const dataUrl =
            idx === activeSlideIdx && stageRef.current
              ? stageRef.current.toDataURL({ pixelRatio: 2 })
              : await renderSlideToExportDataUrl(s, s.backgroundColor || backgroundColor, 1280, 800);
          return {
            title: s.title || s.name || `Slide ${idx + 1}`,
            dataUrl
          };
        })
      );
      printAllSlidesAsPdf(slideDataUrls, cloudDocTitle || 'StudentOS Whiteboard');
      setAiTip(`PDF export ready for all ${slides.length} slides`);
    } catch (err) {
      console.error('PDF export error:', err);
      setAiTip('Could not render all slides to PDF.');
    }
  };

  const handleExportPDF = () => {
    void handleExportAllPDF();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const src = evt.target?.result as string;
      if (!src) return;
      const img = new Image();
      img.src = src;
      img.onload = () => {
        const imgShape: ShapeObj = {
          id: `img_${Date.now()}`,
          type: 'svg_node',
          x: 120,
          y: 120,
          width: Math.min(img.width, 500) || 400,
          height: Math.min(img.height, 350) || 300,
          stroke: '#818cf8',
          strokeWidth: 0,
          imageObj: img
        };
        setSlides(prev => {
          const updated = [...prev];
          updated[activeSlideIdx].shapes.push(imgShape);
          return updated;
        });
        setAiTip(`🖼️ Inserted image onto whiteboard`);
      };
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleInsertStickyNote = (color: string = '#fef08a') => {
    const stickyShape: ShapeObj = {
      id: `sticky_${Date.now()}`,
      type: 'rect',
      x: 180 + Math.random() * 60,
      y: 150 + Math.random() * 60,
      width: 220,
      height: 190,
      stroke: '#eab308',
      strokeWidth: 2,
      fill: color,
      text: 'Double-click to edit note'
    };
    setSlides(prev => {
      const updated = [...prev];
      updated[activeSlideIdx].shapes.push(stickyShape);
      return updated;
    });
    setAiTip(`📝 Sticky note inserted!`);
  };

  const currentSlide = slides[activeSlideIdx] || { id: 'default', shapes: [], lines: [] };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col font-sans select-none overflow-hidden">
      {/* 1. STUDIO TOP BAR */}
      {!isPresentationMode ? (
        <WhiteboardStudioTopBar
          onClose={handleCloseWithCloudFlush}
          cloudDocTitle={cloudDocTitle}
          onChangeDocTitle={(nextTitle) => setCloudDocTitle(nextTitle)}
          cloudSaveStatus={cloudSaveStatus}
          cloudError={cloudError}
          activeCloudDocId={activeCloudDocId}
          onRetryCloudSave={handleRetryCloudSave}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          stageScale={stageScale}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onResetZoom={handleResetZoom}
          onOpenAssets={() => {
            setAssetDialogInitialQuery('');
            setAssetDialogInitialCategory('All');
            setAiAssetDialogOpen(true);
            setMoreMenuOpen(false);
          }}
          onOpenSimulationLab={() => {
            setSelectedIds([]);
            setSimulationLabOpen(true);
            setMoreMenuOpen(false);
          }}
          onOpenCloudBrowser={() => {
            setCloudBrowserOpen(true);
            setMoreMenuOpen(false);
          }}
          onOpenSaveModal={() => {
            setSaveDocModalOpen(true);
            setMoreMenuOpen(false);
          }}
          moreMenuOpen={moreMenuOpen}
          onToggleMoreMenu={() => setMoreMenuOpen((prev) => !prev)}
          onCloseMoreMenu={() => setMoreMenuOpen(false)}
          onInsertStickyNote={() => {
            pushHistory();
            handleInsertStickyNote('#fef08a');
          }}
          onUploadImageClick={() => fileInputRef.current?.click()}
          onImportPackageClick={() => loadDocInputRef.current?.click()}
          onExportPackage={handleExportWhiteboardPackage}
          onExportPNG={handleExportPNG}
          onExportPDF={handleExportAllPDF}
          onTogglePresentation={() => setIsPresentationMode((prev) => !prev)}
          onCreateNewWhiteboard={() => void handleCreateNewWhiteboard()}
          backgroundPattern={backgroundPattern}
          onChangeBackgroundPattern={(p) => setBackgroundPattern(p)}
          backgroundColor={backgroundColor}
          onChangeBackgroundColor={(c) => setBackgroundColor(c)}
          snapToGrid={snapToGrid}
          onToggleSnapToGrid={() => setSnapToGrid((prev) => !prev)}
          aiShapeAssistant={aiShapeAssistant}
          onToggleAiShapeAssistant={() => setAiShapeAssistant((prev) => !prev)}
          palmMode={palmMode}
          onChangePalmMode={(mode) => setPalmMode(mode)}
        />
      ) : (
        <div className="fixed top-3 right-3 z-40 flex items-center gap-2 bg-slate-900/90 border border-slate-700 rounded-xl px-3 py-1.5 shadow-xl backdrop-blur-md">
          <button
            type="button"
            disabled={activeSlideIdx <= 0}
            onClick={() => setActiveSlideIdx((p) => Math.max(0, p - 1))}
            className="px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800 rounded-lg disabled:opacity-30 cursor-pointer"
          >
            Prev
          </button>
          <span className="text-xs font-mono text-slate-300">
            {activeSlideIdx + 1}/{slides.length}
          </span>
          <button
            type="button"
            disabled={activeSlideIdx >= slides.length - 1}
            onClick={() => setActiveSlideIdx((p) => Math.min(slides.length - 1, p + 1))}
            className="px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800 rounded-lg disabled:opacity-30 cursor-pointer"
          >
            Next
          </button>
          <button
            type="button"
            onClick={() => setIsPresentationMode(false)}
            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Exit Presentation
          </button>
        </div>
      )}

      {/* 2. STUDIO WORKSPACE (BOTTOM TOOL BAR + DOMINANT CANVAS + SLIDE DRAWER) */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {!isPresentationMode && (
          <WhiteboardToolRail
            tool={tool}
            shapeType={shapeType}
            selectionMode={selectionMode}
            brushColor={brushColor}
            brushSize={brushSize}
            shapeFill={shapeFill}
            eraserSize={eraserSize}
            subToolbarOpen={subToolbarOpen}
            onSetSubToolbarOpen={setSubToolbarOpen}
            onSelectTool={(t) => {
              setTool(t);
              setMoreMenuOpen(false);
            }}
            onSelectShape={(s) => setShapeType(s)}
            onToggleSelectionMode={() =>
              setSelectionMode((prev) => (prev === 'intersect' ? 'contain' : 'intersect'))
            }
            onChangeBrushColor={(c) => setBrushColor(c)}
            onChangeBrushSize={(sz) => setBrushSize(sz)}
            onChangeShapeFill={(f) => setShapeFill(f)}
            onChangeEraserSize={(sz) => setEraserSize(sz)}
            onOpenMagicPen={() => {
              setSubToolbarOpen(false);
              setMagicPenModal({ open: true, prompt: '', loading: false, error: null, mode: 'auto' });

              setMoreMenuOpen(false);
            }}
            onClearCurrentSlide={handleClearCanvas}
          />
        )}

        {/* 3. DYNAMIC CANVAS DRAWING CONTAINER STAGE */}
        <div
          ref={containerRef}
          onPointerDownCapture={(e) => {
            latestPointerInfoRef.current = {
              pointerType: e.pointerType || 'mouse',
              pressure: typeof e.pressure === 'number' ? e.pressure : DEFAULT_MOUSE_PRESSURE
            };
          }}
          onPointerMoveCapture={(e) => {
            latestPointerInfoRef.current = {
              pointerType: e.pointerType || 'mouse',
              pressure: typeof e.pressure === 'number' ? e.pressure : DEFAULT_MOUSE_PRESSURE
            };
          }}
          onClick={() => {
            if (moreMenuOpen) setMoreMenuOpen(false);
          }}
          className="flex-1 relative overflow-hidden select-none touch-none"
          style={{
            touchAction: 'none',
            cursor:
              tool === 'pan'
                ? 'grab'
                : tool === 'select'
                ? 'default'
                : tool === 'eraser' || tool === 'object_eraser'
                ? 'cell'
                : 'crosshair',
            backgroundColor,
            backgroundImage:
              backgroundPattern === 'grid'
                ? 'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)'
                : backgroundPattern === 'dot'
                ? 'radial-gradient(circle, rgba(255,255,255,0.15) 1px, transparent 1px)'
                : backgroundPattern === 'graph'
                ? 'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to right, rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.1) 1px, transparent 1px)'
                : backgroundPattern === 'ruled'
                ? 'linear-gradient(to bottom, transparent 24px, rgba(255,255,255,0.05) 25px)'
                : 'none',
            backgroundSize:
              backgroundPattern === 'grid'
                ? '20px 20px'
                : backgroundPattern === 'dot'
                ? '20px 20px'
                : backgroundPattern === 'graph'
                ? '10px 10px, 10px 10px, 50px 50px, 50px 50px'
                : backgroundPattern === 'ruled'
                ? '100% 25px'
                : 'auto',
            backgroundPosition: `${stagePos.x}px ${stagePos.y}px`
          }}
        >
        <Stage
          width={canvasSize.width}
          height={canvasSize.height}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onTouchStart={handleMouseDown}
          onTouchMove={handleMouseMove}
          onTouchEnd={handleMouseUp}
          onMouseLeave={handleInteractionStop}
          onTouchCancel={handleInteractionStop}
          onPointerLeave={handleInteractionStop}
          onPointerCancel={handleInteractionStop}
          onWheel={handleStageWheel}
          ref={stageRef}
          scaleX={stageScale}
          scaleY={stageScale}
          x={stagePos.x}
          y={stagePos.y}
          draggable={tool === 'pan'}
          onDragEnd={(e) => {
            if (tool === 'pan' && e.target === e.target.getStage()) {
              setStagePos({ x: e.target.x(), y: e.target.y() });
            }
          }}
        >
          <Layer>
            {/* Vector Shapes rendering */}
            {currentSlide.shapes.map((shape) => {
              const lb = getShapeLocalBounds(shape);
              const isSelected = selectedIds.some(item => item.id === shape.id);
              return (
              <Group 
                key={shape.id}
                id={shape.id}
                name="object"
                x={shape.x} 
                y={shape.y} 
                draggable={tool === 'select' && !shape.isLocked}
                onDragStart={(e) => handleObjectDragStart(e, shape.id, 'shape')}
                onDragMove={(e) => handleObjectDragMove(e, shape.id)}
                onDragEnd={(e) => handleObjectDragEnd(e, shape.id)}
                onTransformEnd={(e) => {
                  const node = e.target;
                  pushHistory();
                  setSlides(prev => {
                    const next = cloneSlides(prev);
                    const slide = next[activeSlideIdx];
                    const target = slide?.shapes.find(s => s.id === shape.id);
                    if (target) {
                      target.x = node.x();
                      target.y = node.y();
                      target.scaleX = node.scaleX();
                      target.scaleY = node.scaleY();
                      target.rotation = node.rotation();
                      if (target.mindMapMeta?.role === 'node' && slide) {
                        target.mindMapMeta.pinned = true;
                        slide.shapes = recomputeMindMapConnectors(slide.shapes, target.mindMapMeta.mapId);
                      }
                    }
                    return next;
                  });
                }}
                scaleX={shape.scaleX || 1}
                scaleY={shape.scaleY || 1}
                rotation={shape.rotation || 0}
                onMouseEnter={(e) => { 
                  if (tool === 'object_eraser') {
                    const container = e.target.getStage()?.container();
                    if (container) container.style.cursor = 'cell';
                  }
                }}
                onClick={(e) => handleObjectClick(e, shape.id, 'shape')}
                onTap={(e) => handleObjectClick(e, shape.id, 'shape')}
                onDblClick={() => {
                  setSelectedIds([{ id: shape.id, type: 'shape' }]);
                  setTimeout(() => handleEditSelectedObjectLabel(), 50);
                }}
              >
                {/* Visual Highlight indicator using accurate local bounding box */}
                {isSelected && (
                  <Rect 
                    x={lb.x - 4}
                    y={lb.y - 4}
                    width={lb.width + 8}
                    height={lb.height + 8}
                    stroke={shape.isLocked ? '#f59e0b' : shape.groupId ? '#10b981' : '#6366f1'}
                    strokeWidth={1.5}
                    dash={[4, 2]}
                    listening={false}
                  />
                )}

                {shape.type === 'rect' && (
                  <Rect 
                    width={shape.width || 0} 
                    height={shape.height || 0} 
                    fill={shape.fill} 
                    stroke={shape.stroke} 
                    strokeWidth={shape.strokeWidth} 
                  />
                )}
                {shape.type === 'square' && (
                  <Rect 
                    width={shape.width || 0} 
                    height={shape.height || 0} 
                    fill={shape.fill} 
                    stroke={shape.stroke} 
                    strokeWidth={shape.strokeWidth} 
                  />
                )}
                {shape.type === 'circle' && (
                  <Circle 
                    radius={shape.radius || 0} 
                    fill={shape.fill} 
                    stroke={shape.stroke} 
                    strokeWidth={shape.strokeWidth} 
                  />
                )}
                {shape.type === 'ellipse' && (
                  <Ellipse 
                    radiusX={shape.width ? Math.abs(shape.width) / 2 : 30}
                    radiusY={shape.height ? Math.abs(shape.height) / 2 : 20}
                    fill={shape.fill} 
                    stroke={shape.stroke} 
                    strokeWidth={shape.strokeWidth} 
                  />
                )}
                {shape.type === 'triangle' && (
                  Array.isArray(shape.points) && shape.points.length >= 6 ? (
                    <Line
                      points={shape.points}
                      closed={true}
                      fill={shape.fill}
                      stroke={shape.stroke}
                      strokeWidth={shape.strokeWidth}
                    />
                  ) : (
                    <RegularPolygon 
                      sides={3} 
                      radius={shape.radius || 0} 
                      fill={shape.fill} 
                      stroke={shape.stroke} 
                      strokeWidth={shape.strokeWidth} 
                    />
                  )
                )}
                {shape.type === 'pentagon' && (
                  <RegularPolygon 
                    sides={5} 
                    radius={shape.radius || 0} 
                    fill={shape.fill} 
                    stroke={shape.stroke} 
                    strokeWidth={shape.strokeWidth} 
                  />
                )}
                {shape.type === 'polygon' && (
                  Array.isArray(shape.points) && shape.points.length >= 6 ? (
                    <Line
                      points={shape.points}
                      closed={true}
                      fill={shape.fill}
                      stroke={shape.stroke}
                      strokeWidth={shape.strokeWidth}
                    />
                  ) : (
                    <RegularPolygon 
                      sides={6} 
                      radius={shape.radius || 0} 
                      fill={shape.fill} 
                      stroke={shape.stroke} 
                      strokeWidth={shape.strokeWidth} 
                    />
                  )
                )}
                {shape.type === 'star' && (
                  <Star 
                    numPoints={5}
                    innerRadius={(shape.radius || 30) / 2}
                    outerRadius={shape.radius || 30}
                    fill={shape.fill} 
                    stroke={shape.stroke} 
                    strokeWidth={shape.strokeWidth} 
                  />
                )}
                {shape.type === 'geometry' && (
                  <Group>
                    <RegularPolygon 
                      sides={4} 
                      radius={shape.radius || 0} 
                      fill={shape.fill} 
                      stroke={shape.stroke} 
                      strokeWidth={shape.strokeWidth} 
                    />
                    <Line 
                      points={[0, -(shape.radius || 0), 0, (shape.radius || 0)]} 
                      stroke={shape.stroke} 
                      strokeWidth={1} 
                      dash={[4, 4]} 
                    />
                    <Line 
                      points={[-(shape.radius || 0), 0, (shape.radius || 0), 0]} 
                      stroke={shape.stroke} 
                      strokeWidth={1} 
                      dash={[4, 4]} 
                    />
                  </Group>
                )}
                {shape.type === 'line' && (
                  <Line 
                    points={shape.points || [0,0,0,0]}
                    stroke={shape.stroke}
                    strokeWidth={shape.strokeWidth}
                  />
                )}
                {(shape.type === 'ruler' || shape.type === 'ruler-15') && (
                  <Group>
                    <Rect width={240} height={40} fill="#f1f5f9" stroke="#475569" strokeWidth={2} opacity={0.9} cornerRadius={4} />
                    {Array.from({ length: 16 }).map((_, i) => (
                      <Group key={i}>
                        <Line points={[i * 15, 0, i * 15, i % 5 === 0 ? 18 : 10]} stroke="#475569" strokeWidth={1.5} />
                        {i % 5 === 0 && (
                          <Text text={String(i)} x={i * 15 - 4} y={22} fontSize={9} fontStyle="bold" fill="#334155" />
                        )}
                      </Group>
                    ))}
                    <Text text="15 cm Ruler" x={90} y={6} fontSize={8} fontStyle="bold" fill="#94a3b8" />
                  </Group>
                )}
                {shape.type === 'ruler-30' && (
                  <Group>
                    <Rect width={400} height={40} fill="#f1f5f9" stroke="#475569" strokeWidth={2} opacity={0.9} cornerRadius={4} />
                    {Array.from({ length: 31 }).map((_, i) => (
                      <Group key={i}>
                        <Line points={[i * 12.5, 0, i * 12.5, i % 5 === 0 ? 18 : 10]} stroke="#475569" strokeWidth={1.5} />
                        {i % 5 === 0 && (
                          <Text text={String(i)} x={i * 12.5 - 4} y={22} fontSize={9} fontStyle="bold" fill="#334155" />
                        )}
                      </Group>
                    ))}
                    <Text text="30 cm Ruler" x={160} y={6} fontSize={8} fontStyle="bold" fill="#94a3b8" />
                  </Group>
                )}
                {shape.type === 'protractor' && (
                  <Group>
                    <Circle radius={120} angle={180} rotation={180} fill="#f1f5f9" stroke="#475569" strokeWidth={2.5} opacity={0.9} />
                    <Line points={[-120, 0, 120, 0]} stroke="#475569" strokeWidth={2.5} />
                    {Array.from({ length: 19 }).map((_, i) => {
                      const angle = i * 10;
                      const rad = angle * Math.PI / 180;
                      const x1 = -120 * Math.cos(rad);
                      const y1 = -120 * Math.sin(rad);
                      const x2 = -(120 - (i % 3 === 0 ? 16 : 8)) * Math.cos(rad);
                      const y2 = -(120 - (i % 3 === 0 ? 16 : 8)) * Math.sin(rad);
                      return (
                        <Group key={i}>
                          <Line points={[x1, y1, x2, y2]} stroke="#475569" strokeWidth={1.5} />
                          {i % 3 === 0 && (
                            <Text text={String(angle)} x={-95 * Math.cos(rad) - 7} y={-95 * Math.sin(rad) - 4} fontSize={8} fontStyle="bold" fill="#334155" />
                          )}
                        </Group>
                      );
                    })}
                    <Circle radius={6} x={0} y={0} fill="#475569" />
                    <Text text="Protractor" x={-25} y={-45} fontSize={10} fontStyle="bold" fill="#64748b" />
                  </Group>
                )}
                {shape.type === 'compass' && (
                  <Group>
                    {/* Metal leg with sharp point */}
                    <Line points={[0, 0, -25, 90]} stroke="#64748b" strokeWidth={4} lineCap="round" />
                    <Line points={[-25, 90, -28, 100]} stroke="#334155" strokeWidth={1.5} />
                    {/* Pencil leg */}
                    <Line points={[0, 0, 25, 80]} stroke="#cbd5e1" strokeWidth={4} lineCap="round" />
                    <Rect x={22} y={80} width={6} height={15} fill="#f59e0b" stroke="#334155" strokeWidth={1} />
                    <Line points={[25, 95, 25, 102]} stroke="#0f172a" strokeWidth={2} />
                    {/* Adjustment wheel arc */}
                    <Line points={[-15, 40, 15, 40]} stroke="#475569" strokeWidth={2} />
                    <Circle radius={4} x={0} y={40} fill="#94a3b8" />
                    {/* Hinge join */}
                    <Circle radius={8} x={0} y={0} fill="#334155" stroke="#cbd5e1" strokeWidth={2} />
                    <Text text="Compass" x={-22} y={110} fontSize={10} fontStyle="bold" fill="#94a3b8" />
                  </Group>
                )}
                {(shape.type === 'setsquare' || shape.type === 'setsquare-45') && (
                  <Group>
                    <Line points={[0, 0, 0, 150, 150, 150]} closed={true} fill="#f1f5f9" stroke="#475569" strokeWidth={2.5} opacity={0.9} />
                    <Line points={[15, 35, 15, 135, 115, 135]} closed={true} stroke="#94a3b8" strokeWidth={1.5} opacity={0.6} />
                    <Text text="45° Set Square" x={20} y={100} fontSize={9} fontStyle="bold" fill="#475569" />
                  </Group>
                )}
                {shape.type === 'setsquare-30-60' && (
                  <Group>
                    <Line points={[0, 0, 0, 160, 92, 160]} closed={true} fill="#f1f5f9" stroke="#475569" strokeWidth={2.5} opacity={0.9} />
                    <Line points={[15, 30, 15, 145, 70, 145]} closed={true} stroke="#94a3b8" strokeWidth={1.5} opacity={0.6} />
                    <Text text="30°/60° Set Square" x={18} y={110} fontSize={8} fontStyle="bold" fill="#475569" />
                  </Group>
                )}
                {shape.type === 'arrow' && (
                  <Arrow 
                    points={shape.points || [0,0,0,0]} 
                    stroke={shape.stroke} 
                    fill={shape.stroke} 
                    strokeWidth={shape.strokeWidth}
                    pointerLength={shape.strokeWidth * 3}
                    pointerWidth={shape.strokeWidth * 3}
                  />
                )}
                {shape.type === 'text' && (
                  <Text
                    text={shape.text || ''}
                    fontSize={shape.fontSize || 24}
                    fill={shape.fill || '#fff'}
                    fontFamily="mono"
                  />
                )}
                {shape.type === 'divider' && (
                  <Group>
                    <Line points={[0, 0, -30, 110]} stroke="#94a3b8" strokeWidth={5} lineCap="round" />
                    <Line points={[-30, 110, -32, 122]} stroke="#334155" strokeWidth={2} />
                    <Line points={[0, 0, 30, 110]} stroke="#94a3b8" strokeWidth={5} lineCap="round" />
                    <Line points={[30, 110, 32, 122]} stroke="#334155" strokeWidth={2} />
                    <Circle radius={10} x={0} y={0} fill="#334155" stroke="#cbd5e1" strokeWidth={2.5} />
                    <Line points={[-20, 50, 20, 50]} stroke="#64748b" strokeWidth={2} />
                    <Text text="Divider" x={-18} y={130} fontSize={10} fontStyle="bold" fill="#94a3b8" />
                  </Group>
                )}
                {shape.type === 'angle-meter' && (
                  <Group>
                    <Arrow points={[0, 0, 120, 0]} stroke="#818cf8" strokeWidth={3} pointerLength={8} pointerWidth={8} />
                    <Arrow points={[0, 0, 85, -85]} stroke="#818cf8" strokeWidth={3} pointerLength={8} pointerWidth={8} />
                    <Circle radius={35} angle={45} rotation={-45} stroke="#f59e0b" strokeWidth={2} dash={[3, 3]} />
                    <Text text="45° Angle" x={42} y={-25} fontSize={14} fontStyle="bold" fill="#f59e0b" />
                    <Circle radius={5} x={0} y={0} fill="#818cf8" />
                  </Group>
                )}
                {shape.type === 'mindmap_edge' && (
                  <Line
                    points={shape.points || [0, 0, 0, 0]}
                    stroke={shape.stroke}
                    strokeWidth={shape.strokeWidth || 2}
                    tension={
                      shape.mindMapMeta?.connectorStyle === 'elbow' ||
                      shape.mindMapMeta?.connectorStyle === 'straight'
                        ? 0
                        : 0.35
                    }
                    dash={shape.mindMapMeta?.connectorStyle === 'relationship' ? [8, 5] : undefined}
                    lineCap="round"
                    lineJoin="round"
                  />
                )}
                {shape.type === 'mindmap_node' && (() => {
                  const mw = shape.width || 168;
                  const mh = shape.height || 52;
                  const mm = shape.mindMapMeta;
                  const nodeShape = mm?.nodeShape || 'rounded';
                  const textCol = mm?.level === 0 ? '#ffffff' : '#f8fafc';
                  const hasDesc = Boolean(mm?.description);
                  const cy = hasDesc ? mh * 0.2 : mh * 0.28;
                  return (
                    <Group>
                      {(nodeShape === 'rounded' || nodeShape === 'capsule') && (
                        <Rect
                          width={mw}
                          height={mh}
                          cornerRadius={nodeShape === 'capsule' ? Math.round(mh / 2) : 14}
                          fill={shape.fill || '#1e293b'}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth || 2}
                        />
                      )}
                      {nodeShape === 'circle' && (
                        <Circle
                          x={mw / 2}
                          y={mh / 2}
                          radius={Math.max(mw, mh) / 2}
                          fill={shape.fill || '#1e293b'}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth || 2}
                        />
                      )}
                      {nodeShape === 'ellipse' && (
                        <Ellipse
                          x={mw / 2}
                          y={mh / 2}
                          radiusX={mw / 2}
                          radiusY={mh / 2}
                          fill={shape.fill || '#1e293b'}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth || 2}
                        />
                      )}
                      {nodeShape === 'diamond' && (
                        <Line
                          points={[mw / 2, 0, mw, mh / 2, mw / 2, mh, 0, mh / 2]}
                          closed={true}
                          fill={shape.fill || '#1e293b'}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth || 2}
                        />
                      )}
                      {nodeShape === 'hexagon' && (
                        <Line
                          points={[18, 0, mw - 18, 0, mw, mh / 2, mw - 18, mh, 18, mh, 0, mh / 2]}
                          closed={true}
                          fill={shape.fill || '#1e293b'}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth || 2}
                        />
                      )}
                      {nodeShape === 'cloud' && (
                        <Line
                          points={[
                            mw * 0.14, mh * 0.78,
                            mw * 0.04, mh * 0.55,
                            mw * 0.14, mh * 0.25,
                            mw * 0.34, mh * 0.08,
                            mw * 0.52, mh * 0.14,
                            mw * 0.72, mh * 0.08,
                            mw * 0.90, mh * 0.26,
                            mw * 0.97, mh * 0.56,
                            mw * 0.86, mh * 0.80,
                            mw * 0.65, mh * 0.92,
                            mw * 0.35, mh * 0.92
                          ]}
                          closed={true}
                          tension={0.45}
                          fill={shape.fill || '#1e293b'}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth || 2}
                        />
                      )}
                      {nodeShape === 'document' && (
                        <Group>
                          <Line
                            points={[0, 0, mw - 16, 0, mw, 16, mw, mh, 0, mh]}
                            closed={true}
                            fill={shape.fill || '#1e293b'}
                            stroke={shape.stroke}
                            strokeWidth={shape.strokeWidth || 2}
                          />
                          <Line
                            points={[mw - 16, 0, mw - 16, 16, mw, 16]}
                            stroke={shape.stroke}
                            strokeWidth={1.5}
                          />
                        </Group>
                      )}
                      {nodeShape === 'bracket' && (
                        <Group>
                          <Rect width={mw} height={mh} fill="rgba(15, 23, 42, 0.55)" cornerRadius={6} />
                          <Line points={[12, 2, 2, 2, 2, mh - 2, 12, mh - 2]} stroke={shape.stroke} strokeWidth={2.5} lineCap="round" />
                          <Line points={[mw - 12, 2, mw - 2, 2, mw - 2, mh - 2, mw - 12, mh - 2]} stroke={shape.stroke} strokeWidth={2.5} lineCap="round" />
                        </Group>
                      )}
                      <Text
                        text={shape.text || mm?.title || 'Node'}
                        x={10}
                        y={Math.max(8, cy)}
                        width={Math.max(40, mw - 20)}
                        align="center"
                        fontSize={shape.fontSize || 13}
                        fontStyle="bold"
                        fill={textCol}
                      />
                      {hasDesc && (
                        <Text
                          text={String(mm?.description || '').slice(0, 48)}
                          x={10}
                          y={mh * 0.58}
                          width={Math.max(40, mw - 20)}
                          align="center"
                          fontSize={10}
                          fill="#94a3b8"
                        />
                      )}
                      {mm?.collapsed && (
                        <Group x={mw - 10} y={mh / 2}>
                          <Circle radius={8} fill={shape.stroke} />
                          <Text text="+" x={-4} y={-6} fontSize={12} fontStyle="bold" fill="#0f172a" />
                        </Group>
                      )}
                    </Group>
                  );
                })()}
                {(shape.type === 'svg_node' || shape.type === 'mermaid' || shape.type === 'model_3d') && shape.isAnimated && shape.animationSvg ? (
                  <Rect
                    width={shape.width || 540}
                    height={shape.height || 360}
                    fill="rgba(15, 23, 42, 0.01)"
                    stroke={isSelected ? '#38bdf8' : 'rgba(56, 189, 248, 0.25)'}
                    strokeWidth={1}
                  />
                ) : (shape.type === 'svg_node' || shape.type === 'mermaid' || shape.type === 'model_3d') && shape.imageObj ? (
                  <KonvaImage
                    image={shape.imageObj}
                    width={shape.width || 450}
                    height={shape.height || 300}
                  />
                ) : null}
                {shape.text && shape.type !== 'text' && shape.type !== 'svg_node' && shape.type !== 'mermaid' && shape.type !== 'model_3d' && shape.type !== 'mindmap_node' && shape.type !== 'mindmap_edge' && (
                  <Text
                    text={shape.text}
                    x={shape.type === 'rect' || shape.type === 'square' ? Math.min(0, shape.width || 0) + 10 : -50}
                    y={shape.type === 'rect' || shape.type === 'square' ? Math.min(0, shape.height || 0) + Math.max(8, Math.abs(shape.height || 0) / 2 - 12) : -8}
                    width={shape.type === 'rect' || shape.type === 'square' ? Math.max(60, Math.abs(shape.width || 0) - 20) : 100}
                    align="center"
                    fontSize={12}
                    fontStyle="bold"
                    fill={shape.stroke || '#ffffff'}
                  />
                )}
              </Group>
              );
            })}
            
            {/* Fine Inks Rendering (with pressure sensitivity & pen nib dynamics) */}
            {currentSlide.lines.map((line) => {
              const usePressureScene = shouldUsePressureRenderer(line);
              return (
                <Line
                  key={line.id}
                  id={line.id}
                  name="object"
                  x={line.x || 0}
                  y={line.y || 0}
                  points={line.points}
                  stroke={line.color}
                  strokeWidth={line.brushSize}
                  hitStrokeWidth={Math.max(28, (line.brushSize || 3) + 16)}
                  tension={line.tension ?? 0.4}
                  lineCap="round"
                  lineJoin="round"
                  sceneFunc={usePressureScene ? (ctx: any, shape: any) => renderPressureLineScene(ctx, shape, line) : undefined}
                  draggable={tool === 'select' && !line.isLocked}
                  onDragStart={(e: any) => handleObjectDragStart(e, line.id, 'line')}
                  onDragMove={(e: any) => handleObjectDragMove(e, line.id)}
                  onDragEnd={(e: any) => handleObjectDragEnd(e, line.id)}
                  onTransformEnd={(e: any) => {
                    const node = e.target;
                    pushHistory();
                    setSlides(prev => {
                      const next = cloneSlides(prev);
                      const target = next[activeSlideIdx]?.lines.find(l => l.id === line.id);
                      if (target) {
                        target.x = node.x();
                        target.y = node.y();
                        target.scaleX = node.scaleX();
                        target.scaleY = node.scaleY();
                        target.rotation = node.rotation();
                      }
                      return next;
                    });
                  }}
                  scaleX={line.scaleX || 1}
                  scaleY={line.scaleY || 1}
                  rotation={line.rotation || 0}
                  onMouseEnter={(e: any) => { 
                    if (tool === 'object_eraser') {
                      const container = e.target.getStage()?.container();
                      if (container) container.style.cursor = 'cell';
                    }
                  }}
                  onClick={(e: any) => handleObjectClick(e, line.id, 'line')}
                  onTap={(e: any) => handleObjectClick(e, line.id, 'line')}
                />
              );
            })}
            {/* Closed-Loop Lasso Area Eraser Path & Even-Odd Enclosed Region Preview */}
            {areaEraserRayPoints.length >= 2 && (
              <Line
                points={areaEraserRayPoints}
                stroke="#fb7185"
                strokeWidth={Math.max(3, Math.min(8, eraserSize * 0.3))}
                lineCap="round"
                lineJoin="round"
                dash={[8, 5]}
                opacity={0.92}
                listening={false}
              />
            )}
            {areaEraserRayPoints.length >= 8 && (() => {
              const loop = detectLassoLoop(areaEraserRayPoints, Math.max(36, eraserSize));
              const polys =
                loop.polygons && loop.polygons.length > 0
                  ? loop.polygons
                  : loop.polygon && loop.polygon.length >= 3
                  ? [loop.polygon]
                  : [];
              if (loop.isClosed && polys.length > 0) {
                const poly = polys[0];
                const polyFlat = poly.flatMap(p => [p.x, p.y]);
                return (
                  <Line
                    points={polyFlat}
                    closed={true}
                    fill="rgba(251, 113, 133, 0.22)"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    sceneFunc={(ctx: any, shape: any) => {
                      const nativeCtx = ctx._context || ctx;
                      nativeCtx.save();
                      for (const lp of polys) {
                        if (lp.length < 3) continue;
                        nativeCtx.beginPath();
                        nativeCtx.moveTo(lp[0].x, lp[0].y);
                        for (let i = 1; i < lp.length; i++) {
                          nativeCtx.lineTo(lp[i].x, lp[i].y);
                        }
                        nativeCtx.closePath();
                        nativeCtx.fillStyle = 'rgba(251, 113, 133, 0.24)';
                        nativeCtx.fill('evenodd');
                        nativeCtx.lineWidth = shape.strokeWidth() || 2;
                        nativeCtx.strokeStyle = shape.stroke() || '#f43f5e';
                        nativeCtx.stroke();
                      }
                      nativeCtx.restore();
                    }}
                    listening={false}
                  />
                );
              }
              return null;
            })()}


            {/* Active Circular Eraser hover brush outline */}
            {isActivelyErasing && activeEraserPos && (
              <Circle 
                x={activeEraserPos.x}
                y={activeEraserPos.y}
                radius={eraserSize}
                fill={tool === 'object_eraser' ? "rgba(239, 68, 68, 0.25)" : "rgba(148, 163, 184, 0.25)"}
                stroke={tool === 'object_eraser' ? "#ef4444" : "#94a3b8"}
                strokeWidth={1.5}
                listening={false}
              />
            )}

            {/* Rectangular Marquee Selection Box */}
            {marqueeRect && marqueeRect.visible && (
              <Rect
                x={Math.min(marqueeRect.x1, marqueeRect.x2)}
                y={Math.min(marqueeRect.y1, marqueeRect.y2)}
                width={Math.abs(marqueeRect.x2 - marqueeRect.x1)}
                height={Math.abs(marqueeRect.y2 - marqueeRect.y1)}
                fill={selectionMode === 'intersect' ? 'rgba(99, 102, 241, 0.14)' : 'rgba(16, 185, 129, 0.14)'}
                stroke={selectionMode === 'intersect' ? '#6366f1' : '#10b981'}
                strokeWidth={1.5 / stageScale}
                dash={[6 / stageScale, 4 / stageScale]}
                listening={false}
              />
            )}
            
            {/* Transformer for Single & Multi-Object Selection */}
            {selectedIds.length > 0 && tool === 'select' && (
              <Transformer 
                ref={trRef} 
                boundBoxFunc={(oldBox, newBox) => {
                  if (newBox.width < 5 || newBox.height < 5) {
                    return oldBox;
                  }
                  return newBox;
                }}
                padding={8}
                borderStroke="#6366f1"
                anchorStroke="#6366f1"
                anchorFill="#fff"
                anchorSize={8}
                rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
              />
            )}
          </Layer>
        </Stage>

        {/* Live Looping Animated SVG Overlay Layer */}
        <AnimatedSvgOverlay
          shapes={currentSlide.shapes}
          stagePos={stagePos}
          stageScale={stageScale}
        />

        {/* Magic Pen Active Drawing Indicator Overlay */}
        {isMagicPenDrawing && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-slate-900/95 border border-indigo-500/40 text-sky-200 px-5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-3 text-xs sm:text-sm font-semibold z-40 backdrop-blur-md">
            <Sparkles className="w-4 h-4 text-sky-400 animate-spin" style={{ animationDuration: '3s' }} />
            <span>Magic Pen is drawing "{isMagicPenDrawing}"…</span>
          </div>
        )}

        {/* AI Toast Notification */}
        {aiTip && (
          <div className="absolute top-4 right-4 bg-slate-900/95 border border-slate-700 text-slate-100 px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-medium z-40 backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>{aiTip}</span>
          </div>
        )}

        {/* Subtle Empty State Hint */}
        {currentSlide.lines.length === 0 && currentSlide.shapes.length === 0 && (
          <div className="pointer-events-none absolute bottom-16 md:bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-900/85 border border-slate-800 text-[11px] text-slate-300 backdrop-blur-md flex items-center gap-2">
            <span>Slide {activeSlideIdx + 1} ready</span>
            <span className="hidden sm:inline text-slate-500">• Draw, insert 3D/SVG assets, or drag marquee to analyze</span>
          </div>
        )}

        {/* Inline Non-Blocking Text / Label Modal */}
        {textModal.open && (
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <form
              onSubmit={handleCommitTextModal}
              className="w-full max-w-sm bg-slate-900 border border-indigo-500/40 rounded-2xl p-4 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-indigo-300">
                  {textModal.mode === 'create' ? 'Insert Canvas Text' : 'Edit Shape Label / Text'}
                </h4>
                <button
                  type="button"
                  onClick={() => setTextModal({ open: false, mode: 'create', value: '' })}
                  className="text-slate-400 hover:text-white text-xs"
                >
                  ✕
                </button>
              </div>
              <input
                type="text"
                autoFocus
                value={textModal.value}
                onChange={(e) => setTextModal(prev => ({ ...prev, value: e.target.value }))}
                placeholder="Type text or formula..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTextModal({ open: false, mode: 'create', value: '' })}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                >
                  Apply
                </button>
              </div>
            </form>
          </div>
        )}
        {/* Real Interactive Three.js WebGL 3D Studio Modal */}
        {interactive3DScene && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-fadeIn"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setInteractive3DScene(null);
                setActive3DShapeId(null);
              }
            }}
          >
            <div
              className="w-full max-w-4xl bg-slate-900 border border-indigo-500/50 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-scaleUp"
              onClick={(e) => e.stopPropagation()}
            >
              <InteractiveThreeDViewer
                scene={interactive3DScene}
                height="560px"
                interactive={true}
                autoSpinDefault={false}
                initialHiddenPartIds={
                  slides[activeSlideIdx]?.shapes.find(s => s.id === active3DShapeId)?.hiddenPartIds || []
                }
                onClose={() => {
                  setInteractive3DScene(null);
                  setActive3DShapeId(null);
                }}
                onSnapshot={(dataUrl) => {
                  if (!active3DShapeId) return;
                  const img = new Image();
                  img.src = dataUrl;
                  img.onload = () => {
                    pushHistory();
                    setSlides(prev => {
                      const updated = cloneSlides(prev);
                      const target = updated[activeSlideIdx]?.shapes.find(s => s.id === active3DShapeId);
                      if (target) {
                        target.imageObj = img;
                        target.svgRaw = undefined;
                      }
                      return updated;
                    });
                    setAiTip('📸 Updated 3D Whiteboard model preview snapshot!');
                    setInteractive3DScene(null);
                    setActive3DShapeId(null);
                  };
                }}
                onUpdateOnBoard={({ snapshotDataUrl, scene3D, hiddenPartIds, explode, showLabels }) => {
                  if (!active3DShapeId) return;
                  const img = new Image();
                  img.src = snapshotDataUrl;
                  img.onload = () => {
                    pushHistory();
                    setSlides(prev => {
                      const updated = cloneSlides(prev);
                      const target = updated[activeSlideIdx]?.shapes.find(s => s.id === active3DShapeId);
                      if (target) {
                        target.scene3D = scene3D as Scene3DData;
                        target.hiddenPartIds = [...hiddenPartIds];
                        target.explode3D = explode;
                        target.showLabels3D = showLabels;
                        target.imageObj = img;
                        target.svgRaw = undefined;
                      }
                      return updated;
                    });
                    setAiTip('Updated interactive 3D scene & visible parts on Board!');
                    setInteractive3DScene(null);
                    setActive3DShapeId(null);
                  };
                }}
              />
            </div>
          </div>
        )}
        {/* Verified 3D Model Library & Request Hub Modal */}
        <ThreeDLibraryAndRequestModal
          isOpen={threeDHubOpen}
          onClose={() => {
            setThreeDHubOpen(false);
            setThreeDHubUnavailableAlert(false);
          }}
          onSelectVerifiedModel={(scene) => {
            insert3DModelOnBoard(scene, 120, 90);
            setAiTip(`🧊 Verified 3D model loaded: "${scene.title}"`);
          }}
          onFallbackTo2DSvg={async (query) => {
            setAiTip(`🎨 Generating 2D SVG diagram for "${query}"...`);
            try {
              const res = await fetch('/api/ai/svg-diagram', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query })
              });
              const data = await res.json();
              if (data?.svg) {
                const img = new Image();
                img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data.svg);
                img.onload = () => {
                  pushHistory();
                  setSlides(prev => {
                    const updated = cloneSlides(prev);
                    updated[activeSlideIdx].shapes.push({
                      id: `svg_${Date.now()}`,
                      type: 'svg_node',
                      x: 140,
                      y: 100,
                      width: 500,
                      height: 360,
                      stroke: '#38bdf8',
                      strokeWidth: 2,
                      imageObj: img,
                      svgRaw: data.svg
                    });
                    return updated;
                  });
                  setAiTip(`🎨 2D SVG diagram created for "${data.title || query}"!`);
                };
              }
            } catch {
              setAiTip('⚠️ Could not generate 2D SVG diagram.');
            }
          }}
          currentUser={currentUser as any}
          initialTopicQuery={threeDQueryTopic}
          isUnavailableAlert={threeDHubUnavailableAlert}
        />

        {/* Verified Educational Asset Library Dialog ("AI Board") */}
        <WhiteboardAssetDialog
          isOpen={aiAssetDialogOpen}
          onClose={() => setAiAssetDialogOpen(false)}
          initialQuery={assetDialogInitialQuery}
          initialCategory={assetDialogInitialCategory}
          currentUser={currentUser}
          onAdd3DModel={(scene) => {
            insert3DModelOnBoard(scene, 140, 95);
            setAiTip(`🧊 Verified 3D model added: "${scene.title}"`);
          }}
          onAddSvgDiagram={(svgString, title) => {
            insertSvgDiagramOnBoard(svgString, title, 140, 100);
          }}
        />

        {/* Save Multi-Slide Document Modal */}
        <SaveWhiteboardModal
          isOpen={saveDocModalOpen}
          onClose={() => setSaveDocModalOpen(false)}
          onSave={handleSaveDocConfirm}
          slideCount={slides.length}
          initialFileName={cloudDocTitle}
        />

        {/* Cloud & On-Device Whiteboards Browser Modal */}
        <CloudWhiteboardBrowserModal
          isOpen={cloudBrowserOpen}
          onClose={() => setCloudBrowserOpen(false)}
          onSelectDocument={handleSelectCloudDocument}
          onSelectLocalDocument={handleSelectLocalDocument}
          onPromotedLocalToCloud={handlePromotedLocalToCloud}
          currentUser={currentUser}
        />

        {/* Contextual Selection AI Studio Modal */}
        <SelectionAIModal
          isOpen={selectionModalOpen}
          activeTab={selectionModalTab}
          onChangeTab={(tab) => {
            setSelectionModalTab(tab);
            if (tab !== 'ask') {
              const hasTabData =
                (tab === 'animate' && selectionAnimateResult) ||
                (tab === 'mindmap' && selectionMindMapResult) ||
                (tab === 'notes' && selectionNotesResult) ||
                (tab === '3d' && selection3DResult);
              if (!hasTabData && !selectionLoading) {
                runSelectionAIAction(tab);
              }
            }
          }}
          onClose={() => setSelectionModalOpen(false)}
          snapshotDataUrl={selectionSnapshotUrl}
          selectedCount={selectedIds.length}
          loading={selectionLoading}
          error={selectionError}
          askQuestion={selectionAskQuestion}
          onChangeAskQuestion={setSelectionAskQuestion}
          onRunAction={(tab, customPrompt) => runSelectionAIAction(tab, customPrompt)}
          askResult={selectionAskResult}
          animateResult={selectionAnimateResult}
          mindMapResult={selectionMindMapResult}
          notesResult={selectionNotesResult}
          scene3DResult={selection3DResult}
          onInsertAnimation={handleInsertAnimatedDiagram}
          onInsertMindMap={handleInsertMindMapFromSelection}
          onInsertNotes={handleInsertNotesFromSelection}
          onInsert3DScene={handleInsert3DFromSelection}
        />

        {/* VYTRON Unified Immersive Learning Environment (HoloLab + Simulation Sandbox) */}
        <VytronModal
          isOpen={simulationLabOpen}
          onClose={() => setSimulationLabOpen(false)}
          currentUser={currentUser}
          onInsertSnapshotToBoard={(simTitle, dataUrl) => {
            const img = new Image();
            img.src = dataUrl;
            img.onload = () => {
              pushHistory();
              const snapShape: ShapeObj = {
                id: `sim_${Date.now()}`,
                type: 'svg_node',
                x: 150,
                y: 95,
                width: 600,
                height: 360,
                stroke: '#38bdf8',
                strokeWidth: 2,
                text: simTitle,
                imageObj: img,
                svgRaw: dataUrl.startsWith('data:image/svg+xml') ? undefined : undefined
              };
              setSlides(prev => {
                const updated = cloneSlides(prev);
                updated[activeSlideIdx].shapes.push(snapShape);
                return updated;
              });
              setTool('select');
              setSelectedIds([{ id: snapShape.id, type: 'shape' }]);
              setAiTip(`Inserted VYTRON snapshot: "${simTitle}"`);
            };
          }}
        />

        {/* Mind Map Rich Node Editor Modal */}
        {mindMapEditModal.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <form
              onSubmit={handleSaveMindMapNodeEdit}
              className="bg-slate-900 border border-indigo-500/40 rounded-2xl w-full max-w-md shadow-2xl p-5 text-slate-100 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Edit Mind Map Node</h3>
                <button
                  type="button"
                  onClick={() => setMindMapEditModal(prev => ({ ...prev, open: false }))}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-[84px_1fr] gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Icon</label>
                  <input
                    type="text"
                    value={mindMapEditModal.icon}
                    onChange={(e) => setMindMapEditModal(prev => ({ ...prev, icon: e.target.value }))}
                    placeholder="e.g. ⚡"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-sm text-center text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">Node Title</label>
                  <input
                    type="text"
                    autoFocus
                    value={mindMapEditModal.title}
                    onChange={(e) => setMindMapEditModal(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="Topic name..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Subtitle / Description</label>
                <input
                  type="text"
                  value={mindMapEditModal.description}
                  onChange={(e) => setMindMapEditModal(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Key mechanism or concise subtitle..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Detailed Notes</label>
                <textarea
                  rows={2}
                  value={mindMapEditModal.notes}
                  onChange={(e) => setMindMapEditModal(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Supporting explanation or study notes..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Reference Link (optional)</label>
                <input
                  type="url"
                  value={mindMapEditModal.link}
                  onChange={(e) => setMindMapEditModal(prev => ({ ...prev, link: e.target.value }))}
                  placeholder="https://..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMindMapEditModal(prev => ({ ...prev, open: false }))}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white"
                >
                  Save Node
                </button>
              </div>
            </form>
          </div>
        )}

        {/* AI Diagram / Mermaid / SVG Prompt Modal */}
        {aiPromptOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl p-6 text-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-white">AI Diagram & Flowchart Generator</h3>
                <button
                  type="button"
                  onClick={() => setAiPromptOpen(false)}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleGenerateDiagram} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Diagram Mode
                  </label>
                  <select
                    value={aiToolType}
                    onChange={(e) => setAiToolType(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="auto">Auto Detect (SVG / Mermaid / 3D)</option>
                    <option value="svg">Educational SVG Diagram</option>
                    <option value="mermaid">Flowchart / Timeline (Mermaid)</option>
                    <option value="diagram">Editable Shapes Diagram</option>
                    <option value="3d">Verified 3D Model</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Topic or Diagram Description
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={aiPromptQuery}
                    onChange={(e) => setAiPromptQuery(e.target.value)}
                    placeholder="e.g. photosynthesis light reaction flowchart or labeled heart"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAiPromptOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isGeneratingDiagram || !aiPromptQuery.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
                  >
                    {isGeneratingDiagram ? 'Generating…' : 'Generate Diagram'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Magic Pen AI Vector Drawing & 3D Model Modal */}
        {magicPenModal.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl p-6 text-slate-100 relative">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-sky-300">
                  <Sparkles className="w-5 h-5 text-sky-300" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Magic Pen Visual Creation</h3>
                  <p className="text-xs text-slate-400">Generate 2D vector drawings or interactive 3D models with AI</p>
                </div>
              </div>

              {/* Mode Selection Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-4 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMagicPenModal(prev => ({ ...prev, mode: 'auto' }))}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                    magicPenModal.mode === 'auto'
                      ? 'bg-indigo-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Auto-Detect
                </button>
                <button
                  type="button"
                  onClick={() => setMagicPenModal(prev => ({ ...prev, mode: '2d' }))}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                    magicPenModal.mode === '2d'
                      ? 'bg-sky-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  2D Drawing
                </button>
                <button
                  type="button"
                  onClick={() => setMagicPenModal(prev => ({ ...prev, mode: '3d' }))}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                    magicPenModal.mode === '3d'
                      ? 'bg-purple-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  3D Model
                </button>
              </div>

              <form onSubmit={handleMagicDrawSubmit}>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5 uppercase tracking-wider">
                      Subject / Diagram / Concept
                    </label>
                    <input
                      type="text"
                      value={magicPenModal.prompt}
                      onChange={(e) => setMagicPenModal(prev => ({ ...prev, prompt: e.target.value }))}
                      placeholder={
                        magicPenModal.mode === '3d'
                          ? 'e.g. 3D DNA double helix, interactive human heart, Bohr atom'
                          : magicPenModal.mode === '2d'
                          ? 'e.g. plant cell with nucleus and wall, right triangle with trig ratios'
                          : 'e.g. plant cell, right triangle, or 3D DNA helix (auto-detects 3D)'
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      autoFocus
                      disabled={magicPenModal.loading}
                    />
                  </div>

                  {magicPenModal.error && (
                    <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800/60 text-rose-300 text-xs">
                      {magicPenModal.error}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        magicPenAbortRef.current?.abort();
                        magicPenAbortRef.current = null;
                        setMagicPenModal({ open: false, prompt: '', loading: false, error: null, mode: 'auto' });
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800 transition cursor-pointer"
                    >
                      {magicPenModal.loading ? 'Stop Request' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={magicPenModal.loading || !magicPenModal.prompt.trim()}
                      className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      {magicPenModal.loading ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Generating with AI…</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                          <span>
                            {magicPenModal.mode === '3d'
                              ? 'Generate 3D Model'
                              : magicPenModal.mode === '2d'
                              ? 'Generate 2D Drawing'
                              : 'Generate Visual'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}


        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
        />
        <input
          ref={loadDocInputRef}
          type="file"
          accept=".studentos-whiteboard,.json"
          onChange={handleLoadDocFile}
          className="hidden"
        />
        </div>

        {/* Slide Thumbnails Panel */}
        {!isPresentationMode && (
          <SlideThumbnailsPanel
            isOpen={thumbnailsOpen}
            slides={slides}
            currentSlideIndex={activeSlideIdx}
            backgroundColor={backgroundColor}
            onSelectSlide={(idx) => {
              setActiveSlideIdx(idx);
              setSelectedIds([]);
            }}
            onAddSlide={handleAddSlide}
            onDuplicateSlide={(idx) => handleDuplicateSlide(idx)}
            onDeleteSlide={(idx) => handleDeleteSlide(idx)}
            onRenameSlide={handleRenameSlide}
            onClose={() => setThumbnailsOpen(false)}
            isDarkTheme={backgroundColor !== '#ffffff'}
          />
        )}
      </div>

      {/* Bottom-Left Slide Navigation & Dedicated + Slide Overlay (Responsive on mobile) */}
      {!isPresentationMode && (
        <div className="fixed bottom-2 left-2 sm:bottom-3 sm:left-3 z-30 flex items-center gap-1 bg-slate-900/95 border border-slate-700/80 rounded-2xl p-1 shadow-xl backdrop-blur-md max-w-[calc(100vw-16px)] overflow-x-auto text-xs">
          <button
            type="button"
            disabled={activeSlideIdx <= 0}
            onClick={() => {
              setActiveSlideIdx((prev) => Math.max(0, prev - 1));
              setSelectedObj(null);
            }}
            title="Previous Slide"
            className="p-1.5 sm:p-2 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setThumbnailsOpen((prev) => !prev)}
            title="Open Slides Overview"
            className={`px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl text-xs font-mono font-bold transition cursor-pointer whitespace-nowrap ${
              thumbnailsOpen
                ? 'bg-indigo-600 text-white'
                : 'text-slate-200 hover:bg-slate-800'
            }`}
          >
            {activeSlideIdx + 1}/{slides.length}
          </button>
          <button
            type="button"
            disabled={activeSlideIdx >= slides.length - 1}
            onClick={() => {
              setActiveSlideIdx((prev) => Math.min(slides.length - 1, prev + 1));
              setSelectedObj(null);
            }}
            title="Next Slide"
            className="p-1.5 sm:p-2 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="h-5 w-px bg-slate-700/85 mx-0.5" />
          <button
            type="button"
            onClick={handleAddSlide}
            title="Add New Slide"
            className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Slide</span>
          </button>
        </div>
      )}

      {/* Floating Contextual Selection Bar */}
      {!isPresentationMode && (
        <WhiteboardSelectionBar
          selectedIds={selectedIds}
          shapes={currentSlide.shapes}
          lines={currentSlide.lines}
          isRunningAI={isRunningSelectionAI}
          onOpenSelectionAI={openSelectionAIStudio}
          onUpdate3DModel={updateSelected3DModel}
          onOpenOrbit3DStudio={(sh) => {
            if (sh.scene3D) {
              setInteractive3DScene(sh.scene3D as any);
              setActive3DShapeId(sh.id);
            }
          }}
          onToggleAnimationPlayback={handleToggleAnimationPlayback}
          onModifyColor={handleModifyObjectColor}
          onModifyFill={handleModifyObjectFill}
          onModifyThickness={handleModifyObjectThickness}
          onModifyLayer={handleModifyObjectLayer}
          onGroup={handleGroupSelectedObjects}
          onUngroup={handleUngroupSelectedObjects}
          onToggleLock={handleToggleLockSelectedObjects}
          onEditLabel={handleEditSelectedObjectLabel}
          onDuplicate={handleDuplicateSelectedObject}
          onDelete={handleDeleteSelectedObject}
          onMindMapAddChild={handleMindMapAddChild}
          onMindMapAddSibling={handleMindMapAddSibling}
          onMindMapToggleCollapse={handleMindMapToggleCollapse}
          onMindMapChangeNodeShape={handleMindMapChangeNodeShape}
          onMindMapUpdateMapSettings={handleMindMapUpdateMapSettings}
          onMindMapEditNode={handleMindMapOpenEditModal}
        />
      )}
    </div>
  );
};


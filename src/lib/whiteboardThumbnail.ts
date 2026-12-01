/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Fast, Cached Slide Thumbnail & Static Slide Export Renderer.
 * Converts any Slide's shapes, strokes, text, SVGs, animations, and 3D snapshots into
 * a crisp miniature SVG data URL without mounting extra Konva Stages.
 */

import type { ShapeObj, LineObj, Slide } from '../components/Whiteboard2';
import { getElementWorldAABB, getLineWorldPoints } from './whiteboardGeometry';

const thumbnailCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 120;

function esc(val: any): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hashSlideSignature(slide: Slide, backgroundColor: string): string {
  const shapesSig = (slide.shapes || [])
    .map((s) =>
      [
        s.id,
        s.type,
        Math.round(s.x || 0),
        Math.round(s.y || 0),
        Math.round(s.width || 0),
        Math.round(s.height || 0),
        Math.round(s.radius || 0),
        Math.round(s.rotation || 0),
        s.stroke,
        s.fill,
        s.text?.slice(0, 24),
        s.svgRaw ? s.svgRaw.length : 0,
        (s as any).isAnimated ? 1 : 0,
      ].join(':')
    )
    .join('|');
  const linesSig = (slide.lines || [])
    .filter((l) => l.tool !== 'eraser')
    .map((l) => `${l.id}:${l.color}:${l.brushSize}:${l.points.length}:${Math.round(l.points[0] || 0)},${Math.round(l.points[l.points.length - 1] || 0)}:${Math.round(l.rotation || 0)}`)
    .join('|');
  return `${slide.id}::${backgroundColor}::${shapesSig}::${linesSig}`;
}

function computeContentViewport(slide: Slide): { minX: number; minY: number; width: number; height: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const sh of slide.shapes || []) {
    const b = getElementWorldAABB(sh, 'shape');
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }

  for (const ln of slide.lines || []) {
    if (ln.tool === 'eraser') continue;
    const b = getElementWorldAABB(ln, 'line');
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, width: 960, height: 600 };
  }

  const contentW = Math.max(240, maxX - minX);
  const contentH = Math.max(150, maxY - minY);
  const padX = Math.max(40, contentW * 0.12);
  const padY = Math.max(30, contentH * 0.12);

  return {
    minX: Math.min(0, minX - padX),
    minY: Math.min(0, minY - padY),
    width: Math.max(960, maxX + padX - Math.min(0, minX - padX)),
    height: Math.max(600, maxY + padY - Math.min(0, minY - padY)),
  };
}

function renderShapeMiniSvg(sh: ShapeObj): string {
  const rot = sh.rotation || 0;
  const sx = sh.scaleX ?? 1;
  const sy = sh.scaleY ?? 1;
  const transform = `translate(${(sh.x || 0).toFixed(1)}, ${(sh.y || 0).toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${sx.toFixed(2)}, ${sy.toFixed(2)})`;
  const stroke = esc(sh.stroke || '#e2e8f0');
  const fill = esc(sh.fill && sh.fill !== 'transparent' ? sh.fill : 'none');
  const sw = Math.max(1.5, sh.strokeWidth || 2);

  if (sh.type === 'rect' || sh.type === 'square') {
    const rx = Math.min(0, sh.width || 0);
    const ry = Math.min(0, sh.height || 0);
    const w = Math.abs(sh.width || 100);
    const h = Math.abs(sh.height || 80);
    return `<g transform="${transform}"><rect x="${rx}" y="${ry}" width="${w}" height="${h}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />${
      sh.text ? `<text x="${rx + w / 2}" y="${ry + h / 2 + 4}" fill="${stroke}" font-size="13" font-family="sans-serif" font-weight="bold" text-anchor="middle">${esc(sh.text.slice(0, 26))}</text>` : ''
    }</g>`;
  }

  if (sh.type === 'circle' || sh.type === 'triangle' || sh.type === 'pentagon' || sh.type === 'polygon' || sh.type === 'star' || sh.type === 'geometry') {
    if ((sh.type === 'polygon' || sh.type === 'triangle') && Array.isArray(sh.points) && sh.points.length >= 6) {
      const polyPts: string[] = [];
      for (let i = 0; i < sh.points.length - 1; i += 2) {
        polyPts.push(`${sh.points[i].toFixed(1)},${sh.points[i + 1].toFixed(1)}`);
      }
      return `<g transform="${transform}"><polygon points="${polyPts.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" /></g>`;
    }
    const r = Math.max(8, sh.radius || 30);
    if (sh.type === 'circle') {
      return `<g transform="${transform}"><circle cx="0" cy="0" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" /></g>`;
    }
    const sides = sh.type === 'triangle' ? 3 : sh.type === 'pentagon' ? 5 : sh.type === 'polygon' ? 6 : 4;
    const pts: string[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides - Math.PI / 2;
      pts.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`);
    }
    return `<g transform="${transform}"><polygon points="${pts.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" /></g>`;
  }

  if (sh.type === 'ellipse') {
    const rx = Math.abs(sh.width || 60) / 2;
    const ry = Math.abs(sh.height || 40) / 2;
    return `<g transform="${transform}"><ellipse cx="0" cy="0" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" /></g>`;
  }

  if (sh.type === 'line' || sh.type === 'arrow') {
    const pts = Array.isArray(sh.points) && sh.points.length >= 4 ? sh.points : [0, 0, 60, 0];
    const polyPts: string[] = [];
    for (let i = 0; i < pts.length - 1; i += 2) {
      polyPts.push(`${pts[i].toFixed(1)},${pts[i + 1].toFixed(1)}`);
    }
    return `<g transform="${transform}"><polyline points="${polyPts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" /></g>`;
  }

  if (sh.type === 'text') {
    const fs = Math.max(12, Math.min(36, sh.fontSize || 20));
    const lines = String(sh.text || '').split('\n').slice(0, 3);
    return `<g transform="${transform}">${lines
      .map((line, i) => `<text x="0" y="${(i + 1) * fs}" fill="${esc(sh.fill || sh.stroke || '#f8fafc')}" font-size="${fs}" font-family="sans-serif" font-weight="600">${esc(line.slice(0, 32))}</text>`)
      .join('')}</g>`;
  }

  if (sh.type === 'mindmap_node') {
    const w = Math.abs(sh.width || 160);
    const h = Math.abs(sh.height || 58);
    const rx = sh.mindMapMeta?.nodeShape === 'capsule' || sh.mindMapMeta?.nodeShape === 'circle' || sh.mindMapMeta?.nodeShape === 'ellipse' ? Math.round(h / 2) : 10;
    return `<g transform="${transform}"><rect x="0" y="0" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />${
      sh.text ? `<text x="${w / 2}" y="${h / 2 + 4}" fill="#f8fafc" font-size="13" font-family="sans-serif" font-weight="bold" text-anchor="middle">${esc(sh.text.slice(0, 24))}</text>` : ''
    }</g>`;
  }

  if (sh.type === 'mindmap_edge') {
    const pts = Array.isArray(sh.points) && sh.points.length >= 4 ? sh.points : [0, 0, 40, 0];
    const polyPts: string[] = [];
    for (let i = 0; i < pts.length - 1; i += 2) {
      polyPts.push(`${pts[i].toFixed(1)},${pts[i + 1].toFixed(1)}`);
    }
    return `<g transform="${transform}"><polyline points="${polyPts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" /></g>`;
  }

  if (sh.type === 'svg_node' || sh.type === 'mermaid' || sh.type === 'model_3d') {
    const w = Math.abs(sh.width || (sh.type === 'model_3d' ? 540 : 440));
    const h = Math.abs(sh.height || (sh.type === 'model_3d' ? 380 : 300));
    const rawInner = (sh as any).animationSvg || sh.svgRaw || '';
    if (rawInner && rawInner.startsWith('<svg')) {
      const innerSvg = rawInner
        .replace(/^<svg[^>]*>/i, '')
        .replace(/<\/svg>\s*$/i, '')
        .replace(/<animate[\s\S]*?\/>/gi, '')
        .replace(/<animateTransform[\s\S]*?\/>/gi, '')
        .replace(/<animateMotion[\s\S]*?<\/animateMotion>/gi, '');
      const vbMatch = rawInner.match(/viewBox=["']([^"']+)["']/i);
      const vbParts = vbMatch ? vbMatch[1].trim().split(/[\s,]+/).map(Number) : [0, 0, w, h];
      const vbW = vbParts[2] > 0 ? vbParts[2] : w;
      const vbH = vbParts[3] > 0 ? vbParts[3] : h;
      return `<g transform="${transform}"><svg x="0" y="0" width="${w}" height="${h}" viewBox="0 0 ${vbW} ${vbH}">${innerSvg}</svg></g>`;
    }
    const accent = sh.type === 'model_3d' ? '#38bdf8' : '#818cf8';
    return `<g transform="${transform}">
      <rect x="0" y="0" width="${w}" height="${h}" rx="12" fill="#0f172a" stroke="${accent}" stroke-width="3" />
      <text x="${w / 2}" y="${h / 2}" fill="#e2e8f0" font-size="20" font-family="sans-serif" font-weight="bold" text-anchor="middle">${esc((sh.text || (sh.type === 'model_3d' ? '3D Model' : 'Diagram')).slice(0, 28))}</text>
    </g>`;
  }

  // Math instruments
  if (sh.type === 'ruler' || sh.type === 'ruler-15' || sh.type === 'ruler-30') {
    const w = sh.type === 'ruler-30' ? 400 : 240;
    return `<g transform="${transform}"><rect x="0" y="0" width="${w}" height="40" rx="4" fill="#e2e8f0" stroke="#475569" stroke-width="2" /></g>`;
  }
  if (sh.type === 'protractor') {
    return `<g transform="${transform}"><path d="M -120 0 A 120 120 0 0 1 120 0 Z" fill="#e2e8f0" fill-opacity="0.85" stroke="#475569" stroke-width="2" /></g>`;
  }
  if (sh.type === 'setsquare' || sh.type === 'setsquare-45' || sh.type === 'setsquare-30-60') {
    const rw = sh.type === 'setsquare-30-60' ? 92 : 150;
    const rh = sh.type === 'setsquare-30-60' ? 160 : 150;
    return `<g transform="${transform}"><polygon points="0,0 0,${rh} ${rw},${rh}" fill="#e2e8f0" fill-opacity="0.85" stroke="#475569" stroke-width="2" /></g>`;
  }

  return '';
}

function renderLineMiniSvg(ln: LineObj): string {
  if (ln.tool === 'eraser') return '';
  const pts = getLineWorldPoints(ln);
  if (pts.length < 2) return '';
  const pairs: string[] = [];
  for (let i = 0; i < pts.length - 1; i += 2) {
    pairs.push(`${pts[i].toFixed(1)},${pts[i + 1].toFixed(1)}`);
  }
  return `<polyline points="${pairs.join(' ')}" fill="none" stroke="${esc(ln.color || '#ffffff')}" stroke-width="${Math.max(2, ln.brushSize || 3)}" stroke-linecap="round" stroke-linejoin="round" />`;
}

export function renderSlideThumbnailSvg(
  slide: Slide,
  backgroundColor = '#0f172a',
  width = 200,
  height = 124
): string {
  const vp = computeContentViewport(slide);
  const shapesMarkup = (slide.shapes || []).map(renderShapeMiniSvg).join('');
  const linesMarkup = (slide.lines || []).map(renderLineMiniSvg).join('');
  const bg = backgroundColor || '#0f172a';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${vp.minX.toFixed(1)} ${vp.minY.toFixed(1)} ${vp.width.toFixed(1)} ${vp.height.toFixed(1)}" preserveAspectRatio="xMidYMid meet">
    <rect x="${vp.minX.toFixed(1)}" y="${vp.minY.toFixed(1)}" width="${vp.width.toFixed(1)}" height="${vp.height.toFixed(1)}" fill="${esc(bg)}" />
    ${shapesMarkup}
    ${linesMarkup}
  </svg>`;
}

export function getCachedSlideThumbnailDataUrl(
  slide: Slide,
  backgroundColor = '#0f172a'
): string {
  const key = hashSlideSignature(slide, backgroundColor);
  const hit = thumbnailCache.get(key);
  if (hit) return hit;

  const svg = renderSlideThumbnailSvg(slide, backgroundColor);
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  if (thumbnailCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = thumbnailCache.keys().next().value;
    if (oldestKey) thumbnailCache.delete(oldestKey);
  }
  thumbnailCache.set(key, dataUrl);
  return dataUrl;
}

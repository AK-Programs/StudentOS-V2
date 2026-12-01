/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Structured Interactive 3D Educational Scene Schema, Validator & Auto-Repair
 */

export type Primitive3DShape =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'pyramid'
  | 'prism'
  | 'triangular_prism'
  | 'hexagonal_prism'
  | 'capsule'
  | 'torus'
  | 'ring'
  | 'plane'
  | 'dodecahedron'
  | 'icosahedron'
  | 'tube'
  | 'helix';

export interface ValidatedPart3D {
  id: string;
  label: string;
  shape: Primitive3DShape;
  primitive?: Primitive3DShape;
  position: [number, number, number];
  dimensions: [number, number, number];
  rotation: [number, number, number];
  color: string;
  opacity: number;
  description: string;
  wireframe?: boolean;
  glass?: boolean;
  emissive?: string;
}

export interface ValidatedConnection3D {
  fromId: string;
  toId: string;
  label?: string;
  color?: string;
}

export interface ValidatedScene3D {
  id: string;
  title: string;
  subtitle?: string;
  subject: string;
  category?: string;
  sceneType: string;
  summary: string;
  description?: string;
  formulas?: string[];
  educationalNotes?: string[];
  parts: ValidatedPart3D[];
  connections: ValidatedConnection3D[];
  canConvert?: boolean;
}

const VALID_SHAPES = new Set<Primitive3DShape>([
  'box',
  'sphere',
  'cylinder',
  'cone',
  'pyramid',
  'prism',
  'triangular_prism',
  'hexagonal_prism',
  'capsule',
  'torus',
  'ring',
  'plane',
  'dodecahedron',
  'icosahedron',
  'tube',
  'helix',
]);

const SHAPE_ALIASES: Record<string, Primitive3DShape> = {
  cube: 'box',
  cuboid: 'box',
  rect: 'box',
  block: 'box',
  plate: 'plane',
  disc: 'cylinder',
  disk: 'cylinder',
  ball: 'sphere',
  orb: 'sphere',
  atom: 'sphere',
  ellipsoid: 'sphere',
  pill: 'capsule',
  rod: 'cylinder',
  shaft: 'cylinder',
  pipe: 'tube',
  bond: 'tube',
  ring_torus: 'torus',
  donut: 'torus',
  spiral: 'helix',
  coil: 'helix',
  wedge: 'triangular_prism',
  hexagon: 'hexagonal_prism',
  triangle_prism: 'triangular_prism',
};

function clampNumber(val: any, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeHexColor(raw: any, fallback = '#38bdf8'): string {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  const named: Record<string, string> = {
    red: '#ef4444',
    blue: '#3b82f6',
    green: '#22c55e',
    yellow: '#eab308',
    orange: '#f97316',
    purple: '#a855f7',
    pink: '#ec4899',
    cyan: '#06b6d4',
    teal: '#14b8a6',
    white: '#f8fafc',
    gray: '#94a3b8',
    grey: '#94a3b8',
    silver: '#cbd5e1',
    gold: '#f59e0b',
  };
  return named[s.toLowerCase()] || fallback;
}

export function normalize3DShape(rawShape: any): Primitive3DShape {
  const key = String(rawShape || 'box').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_SHAPES.has(key as Primitive3DShape)) return key as Primitive3DShape;
  if (SHAPE_ALIASES[key]) return SHAPE_ALIASES[key];
  return 'box';
}

export function validateAndRepairScene3D(raw: any, fallbackTitle = '3D Educational Model'): ValidatedScene3D {
  const baseObj = raw && typeof raw === 'object' ? raw : {};
  const title = String(baseObj.title || fallbackTitle).trim() || '3D Educational Model';
  const subject = String(baseObj.subject || baseObj.category || 'STEM').trim() || 'STEM';
  const summary = String(baseObj.summary || baseObj.description || baseObj.subtitle || `Interactive 3D structural breakdown of ${title}.`).trim();
  const id = String(baseObj.id || `scene3d_${Date.now().toString(36)}`);

  const rawParts = Array.isArray(baseObj.parts) ? baseObj.parts : [];
  const seenIds = new Set<string>();
  const parts: ValidatedPart3D[] = [];

  const palette = ['#38bdf8', '#818cf8', '#10b981', '#f59e0b', '#f43f5e', '#a855f7', '#06b6d4'];

  rawParts.forEach((p: any, idx: number) => {
    if (!p || typeof p !== 'object') return;
    let partId = String(p.id || `part_${idx + 1}`).trim() || `part_${idx + 1}`;
    while (seenIds.has(partId)) {
      partId = `${partId}_${idx + 1}`;
    }
    seenIds.add(partId);

    const shape = normalize3DShape(p.shape || p.primitive || 'box');
    const posArr = Array.isArray(p.position) ? p.position : [0, 0, 0];
    const dimArr = Array.isArray(p.dimensions) ? p.dimensions : [28, 28, 28];
    const rotArr = Array.isArray(p.rotation) ? p.rotation : [0, 0, 0];

    parts.push({
      id: partId,
      label: String(p.label || p.name || `Component ${idx + 1}`).trim().slice(0, 72),
      shape,
      primitive: shape,
      position: [
        clampNumber(posArr[0], -160, 160, 0),
        clampNumber(posArr[1], -160, 160, 0),
        clampNumber(posArr[2], -160, 160, 0),
      ],
      dimensions: [
        clampNumber(dimArr[0], 4, 160, 26),
        clampNumber(dimArr[1], 4, 160, 26),
        clampNumber(dimArr[2], 4, 160, 26),
      ],
      rotation: [
        clampNumber(rotArr[0], -360, 360, 0),
        clampNumber(rotArr[1], -360, 360, 0),
        clampNumber(rotArr[2], -360, 360, 0),
      ],
      color: normalizeHexColor(p.color, palette[idx % palette.length]),
      opacity: clampNumber(p.opacity ?? 0.94, 0.12, 1, 0.94),
      description: String(p.description || `${String(p.label || 'Component')} of ${title}`).trim().slice(0, 220),
      wireframe: Boolean(p.wireframe),
      glass: Boolean(p.glass),
      ...(p.emissive ? { emissive: normalizeHexColor(p.emissive, palette[idx % palette.length]) } : {}),
    });
  });

  // Auto-repair if zero parts survived validation
  if (parts.length === 0) {
    parts.push(
      {
        id: 'core_body',
        label: `${title} Core`,
        shape: 'box',
        primitive: 'box',
        position: [0, 0, 0],
        dimensions: [56, 36, 42],
        rotation: [0, 0, 0],
        color: '#38bdf8',
        opacity: 0.92,
        description: `Primary structural core of ${title}.`,
      },
      {
        id: 'secondary_node',
        label: 'Active Functional Unit',
        shape: 'sphere',
        primitive: 'sphere',
        position: [0, 34, 0],
        dimensions: [26, 26, 26],
        rotation: [0, 0, 0],
        color: '#10b981',
        opacity: 0.95,
        description: `Key interacting component inside ${title}.`,
      }
    );
  }

  const partIdSet = new Set(parts.map((p) => p.id));
  const rawConnections = Array.isArray(baseObj.connections) ? baseObj.connections : [];
  const connections: ValidatedConnection3D[] = rawConnections
    .filter((c: any) => c && typeof c === 'object' && partIdSet.has(String(c.fromId)) && partIdSet.has(String(c.toId)))
    .map((c: any) => ({
      fromId: String(c.fromId),
      toId: String(c.toId),
      ...(c.label ? { label: String(c.label).slice(0, 48) } : {}),
      color: normalizeHexColor(c.color, '#94a3b8'),
    }));

  return {
    id,
    title,
    subtitle: String(baseObj.subtitle || `${subject} Interactive 3D Model`),
    subject,
    category: String(baseObj.category || subject),
    sceneType: String(baseObj.sceneType || 'science_model'),
    summary,
    description: summary,
    formulas: Array.isArray(baseObj.formulas) ? baseObj.formulas.map(String).slice(0, 8) : [],
    educationalNotes: Array.isArray(baseObj.educationalNotes) ? baseObj.educationalNotes.map(String).slice(0, 8) : [],
    parts,
    connections,
    canConvert: true,
  };
}

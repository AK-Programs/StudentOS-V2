/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Site-Specific 3D World Builder for all 14 Indus Valley Settlements
 * - Dedicated ground plan, terrain, monuments, streets, wells/reservoirs, workshops & farms per site
 *   (Zero shared 6-house cookie-cutter layout)
 * - Larger urban quarters (12–18 structures for cities, distinct craft/rural/fortress plans for regional sites)
 * - Stocked market stalls at every site with active shopper-to-counter trading sequences
 * - 11–18 male & female citizens per site performing site-specific jobs with bespoke non-repetitive dialogue
 */

import * as THREE from 'three';
import type {
  DialogueOption,
  HistoricalSettlement,
  IndusEnvironmentTheme,
  IndusPeriodId,
  TimeOfDayMode,
} from '../../../../lib/simulations/timeTravel/types';

export interface SceneInteractiveTarget {
  kind: 'object' | 'character';
  id: string;
  mesh: THREE.Object3D;
  ringMesh?: THREE.Mesh;
  worldPos?: THREE.Vector3;
}

export interface WallCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface PlaceFlyTarget {
  id: string;
  label: string;
  cameraPosition: [number, number, number];
  targetPosition: [number, number, number];
}

export interface ShopTradeRoute {
  approachPath: Array<[number, number, number]>;
  counterStandPos: [number, number, number];
  counterLookRotY: number;
  counterTopPos: [number, number, number];
  returnPath: Array<[number, number, number]>;
  tradeDurationSec: number;
  exchangeGoodColor: string;
}

export interface ActivityCharacterDef {
  id: string;
  gender: 'male' | 'female';
  roleTitle: string;
  craftOrActivity: string;
  animationState: 'Idle' | 'Walk' | 'Work';
  colorAccent: string;
  position: [number, number, number];
  rotationY?: number;
  waypoints?: Array<[number, number, number]>;
  speed?: number;
  propType?: 'pot' | 'basket' | 'hoe' | 'scroll' | 'bead' | 'none';
  linkedCharacterId?: string;
  greeting?: string;
  dialogueOptions?: DialogueOption[];
  tradeRoute?: ShopTradeRoute;
}

export interface AnimatedActorRef {
  group: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  head?: THREE.Object3D;
  baseY: number;
  phaseOffset: number;
  baseSpeed: number;
  isPedestrian?: boolean;
  waypoints?: THREE.Vector3[];
  waypointIdx?: number;
  walkSpeed?: number;
}

export interface BuiltSettlementScene {
  rootGroup: THREE.Group;
  targets: SceneInteractiveTarget[];
  actors: AnimatedActorRef[];
  boatsAndCarts: THREE.Object3D[];
  potteryWheels: THREE.Object3D[];
  waterMeshes: THREE.Mesh[];
  waterTextures: THREE.Texture[];
  hearthLights: THREE.PointLight[];
  streetLamps: THREE.PointLight[];
  wallColliders: WallCollider[];
  occupiedFootprints: WallCollider[];
  protectedFootprints: WallCollider[];
  activityCharacters: ActivityCharacterDef[];
  placeTargets: PlaceFlyTarget[];
  layoutSignature: string;
  buildingCount: number;
  shopCount: number;
  dispose: () => void;
}

export function resolveWallCollision(
  x: number,
  z: number,
  radius: number,
  colliders: WallCollider[]
): { x: number; z: number; collided: boolean } {
  let nx = x;
  let nz = z;
  let collided = false;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      collided = true;
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        const penLeft = Math.abs(nx - b.minX);
        const penRight = Math.abs(b.maxX - nx);
        const penTop = Math.abs(nz - b.minZ);
        const penBot = Math.abs(b.maxZ - nz);
        const minPen = Math.min(penLeft, penRight, penTop, penBot);
        if (minPen === penLeft) nx = b.minX - radius;
        else if (minPen === penRight) nx = b.maxX + radius;
        else if (minPen === penTop) nz = b.minZ - radius;
        else nz = b.maxZ + radius;
      }
    }
  }
  return { x: nx, z: nz, collided };
}

function makeFallbackDataTexture(hex: string): THREE.DataTexture {
  const c = new THREE.Color(hex);
  const data = new Uint8Array([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

function makeBrickWallTexture(baseHex: string, mortarHex: string, stoneMode = false): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture(baseHex);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const rows = stoneMode ? 8 : 14;
  const cols = stoneMode ? 4 : 7;
  const rh = 256 / rows;
  const cw = 256 / cols;

  const base = new THREE.Color(baseHex);
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? cw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const shade = 0.88 + ((r * 7 + c * 13) % 11) * 0.024;
      const col = base.clone().multiplyScalar(shade);
      ctx.fillStyle = `#${col.getHexString()}`;
      const gap = stoneMode ? 3 : 2;
      ctx.fillRect(c * cw + offset + gap, r * rh + gap, cw - gap * 2, rh - gap * 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeBrickBumpTexture(stoneMode = false): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture('#808080');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, 256, 256);

  const rows = stoneMode ? 8 : 14;
  const cols = stoneMode ? 4 : 7;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 1 ? cw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const shade = 185 + ((r * 17 + c * 29) % 55);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      const gap = stoneMode ? 4 : 3;
      ctx.fillRect(c * cw + offset + gap, r * rh + gap, cw - gap * 2, rh - gap * 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeAwningTexture(stripeA: string, stripeB: string): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture(stripeA);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const w = 128 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
    ctx.fillRect(i * w, 0, w, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignboardTexture(): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture('#3f2e21');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3f2e21';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.strokeStyle = '#f8fafc';
  ctx.fillStyle = '#f8fafc';
  ctx.lineWidth = 4;
  for (let i = 0; i < 10; i++) {
    const cx = 32 + i * 48;
    const cy = 64;
    ctx.beginPath();
    if (i % 4 === 0) {
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.moveTo(cx - 16, cy);
      ctx.lineTo(cx + 16, cy);
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx, cy + 16);
    } else if (i % 4 === 1) {
      ctx.moveTo(cx - 14, cy - 18);
      ctx.lineTo(cx - 10, cy + 18);
      ctx.lineTo(cx + 10, cy + 18);
      ctx.lineTo(cx + 14, cy - 18);
      ctx.moveTo(cx - 18, cy - 18);
      ctx.lineTo(cx + 18, cy - 18);
    } else if (i % 4 === 2) {
      ctx.moveTo(cx, cy - 20);
      ctx.lineTo(cx + 14, cy);
      ctx.lineTo(cx, cy + 20);
      ctx.lineTo(cx - 14, cy);
      ctx.closePath();
    } else {
      ctx.moveTo(cx - 10, cy - 18);
      ctx.lineTo(cx - 10, cy + 18);
      ctx.moveTo(cx + 10, cy - 18);
      ctx.lineTo(cx + 10, cy + 18);
      ctx.moveTo(cx - 14, cy);
      ctx.lineTo(cx + 14, cy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStreetPavementTexture(): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture('#9c7853');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c7853';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 20) {
    for (let x = 0; x < 256; x += 32) {
      const ox = (y / 20) % 2 === 0 ? 0 : 16;
      ctx.fillStyle = (x + y) % 5 === 0 ? '#c2996d' : (x + y) % 3 === 0 ? '#b08458' : '#b88d60';
      ctx.fillRect(x + ox + 2, y + 2, 28, 16);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

function makeEarthTexture(hexA: string, hexB: string, furrowMode: 'none' | 'normal' | 'crisscross' = 'none'): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture(hexA);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hexA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = hexB;
  if (furrowMode === 'crisscross') {
    for (let y = 0; y < 256; y += 44) ctx.fillRect(0, y, 256, 7);
    for (let x = 0; x < 256; x += 14) ctx.fillRect(x, 0, 4, 256);
  } else if (furrowMode === 'normal') {
    for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 256, 5);
  } else {
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillRect(x, y, 5 + (i % 6), 4 + (i % 5));
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function makeWaterRippleTexture(waterHex: string): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture(waterHex);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = waterHex;
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(waterHex);
  const lighter = base.clone().offsetHSL(0, -0.05, 0.14);
  const darker = base.clone().offsetHSL(0, 0.04, -0.1);
  for (let i = 0; i < 36; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.strokeStyle = i % 2 === 0 ? `#${lighter.getHexString()}` : `#${darker.getHexString()}`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 22 + (i % 4) * 6, 7 + (i % 3) * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function makeWaterBumpTexture(): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackDataTexture('#808080');
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    const x = (i * 61) % 256;
    const y = (i * 103) % 256;
    ctx.strokeStyle = i % 2 === 0 ? '#dcdcdc' : '#3a3a3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 26 + (i % 5) * 6, 8 + (i % 3) * 3, 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

const THEME_PALETTES: Record<
  IndusEnvironmentTheme,
  {
    groundHex: string;
    groundAccent: string;
    ridgeHex: string;
    waterHex: string;
    foliageHex: string;
  }
> = {
  indus_alluvial: {
    groundHex: '#bfa171',
    groundAccent: '#9e7e4e',
    ridgeHex: '#8d734f',
    waterHex: '#2589a8',
    foliageHex: '#4f8c39',
  },
  ghaggar_semi_arid: {
    groundHex: '#caa46c',
    groundAccent: '#ab8249',
    ridgeHex: '#967145',
    waterHex: '#2f96a6',
    foliageHex: '#639441',
  },
  kutch_arid_stone: {
    groundHex: '#cbb38a',
    groundAccent: '#a98e64',
    ridgeHex: '#947e5c',
    waterHex: '#2d95ac',
    foliageHex: '#688c42',
  },
  gujarat_estuary: {
    groundHex: '#b8a06e',
    groundAccent: '#8e784b',
    ridgeHex: '#7e6f52',
    waterHex: '#1b7f9e',
    foliageHex: '#44823d',
  },
  himalayan_foothills: {
    groundHex: '#8fa365',
    groundAccent: '#697a45',
    ridgeHex: '#596b54',
    waterHex: '#2a9ab8',
    foliageHex: '#377a32',
  },
  makran_coastal: {
    groundHex: '#c8ab7c',
    groundAccent: '#a38758',
    ridgeHex: '#877153',
    waterHex: '#1d7e9e',
    foliageHex: '#5d8546',
  },
  deccan_frontier: {
    groundHex: '#76614d',
    groundAccent: '#584737',
    ridgeHex: '#4e3f33',
    waterHex: '#27829e',
    foliageHex: '#4f853a',
  },
};

type ShopWaresTheme = 'beads_cloth' | 'grain_pottery' | 'copper_seals' | 'shell_bangles' | 'maritime_goods';

export function buildIndusSettlementScene(
  settlement: HistoricalSettlement,
  period: IndusPeriodId,
  timeOfDay: TimeOfDayMode,
  _selectedObjectId: string | null
): BuiltSettlementScene {
  const rootGroup = new THREE.Group();
  const targets: SceneInteractiveTarget[] = [];
  const actors: AnimatedActorRef[] = [];
  const boatsAndCarts: THREE.Object3D[] = [];
  const potteryWheels: THREE.Object3D[] = [];
  const waterMeshes: THREE.Mesh[] = [];
  const hearthLights: THREE.PointLight[] = [];
  const streetLamps: THREE.PointLight[] = [];
  const wallColliders: WallCollider[] = [];
  const activityCharacters: ActivityCharacterDef[] = [];
  const placeTargets: PlaceFlyTarget[] = [];

  let buildingCount = 0;
  let shopCount = 0;

  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];
  const disposablesTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposablesGeo.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposablesMat.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposablesTex.push(t);
    return t;
  };

  const protectedFootprints: WallCollider[] = [];
  const openPlazaFootprints: WallCollider[] = [];
  const shopReservationFootprints: WallCollider[] = [];
  const shopReservationZones: Array<{
    cx: number;
    cz: number;
    cosR: number;
    sinR: number;
    hw: number;
    hd: number;
    box: WallCollider;
  }> = [];
  const occupiedFootprints: WallCollider[] = [];
  const orientedWaterZones: Array<{
    cx: number;
    cz: number;
    cosR: number;
    sinR: number;
    hw: number;
    hd: number;
    isWater: boolean;
  }> = [];

  const isPointOrBoxInWater = (x: number, z: number, padX = 0.4, padZ = 0.4, includeDry = true): boolean => {
    for (let i = 0; i < orientedWaterZones.length; i++) {
      const zObj = orientedWaterZones[i];
      if (!includeDry && !zObj.isWater) continue;
      const dx = x - zObj.cx;
      const dz = z - zObj.cz;
      const lx = dx * zObj.cosR - dz * zObj.sinR;
      const lz = dx * zObj.sinR + dz * zObj.cosR;
      const boxPadX = padX * Math.abs(zObj.cosR) + padZ * Math.abs(zObj.sinR);
      const boxPadZ = padX * Math.abs(zObj.sinR) + padZ * Math.abs(zObj.cosR);
      if (Math.abs(lx) < zObj.hw + boxPadX && Math.abs(lz) < zObj.hd + boxPadZ) {
        return true;
      }
    }
    return false;
  };

  const boxesOverlap2D = (a: WallCollider, b: WallCollider, pad = 0.45): boolean => {
    return (
      a.minX - pad < b.maxX &&
      a.maxX + pad > b.minX &&
      a.minZ - pad < b.maxZ &&
      a.maxZ + pad > b.minZ
    );
  };

  const pointOverlapsBox2D = (px: number, pz: number, rad: number, b: WallCollider): boolean => {
    const cx = Math.max(b.minX, Math.min(px, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pz, b.maxZ));
    return (px - cx) * (px - cx) + (pz - cz) * (pz - cz) < rad * rad;
  };

  const ELEVATED_DECK_LABELS = new Set([
    'mohenjo-citadel-mound',
    'harappa-mound-f',
    'kalibangan-citadel',
    'banawali-apsidal-citadel',
  ]);

  const isBlockedByProtected = (px: number, pz: number, py: number, rad: number): WallCollider | null => {
    for (let i = 0; i < protectedFootprints.length; i++) {
      const b = protectedFootprints[i];
      if (py >= 1.2 && b.label && ELEVATED_DECK_LABELS.has(b.label)) continue;
      if (pointOverlapsBox2D(px, pz, rad, b)) return b;
    }
    return null;
  };

  const isBlockedByOccupied = (px: number, pz: number, rad: number): WallCollider | null => {
    for (let i = 0; i < occupiedFootprints.length; i++) {
      const b = occupiedFootprints[i];
      if (pointOverlapsBox2D(px, pz, rad, b)) return b;
    }
    return null;
  };

  const isBlockedPoint = (px: number, pz: number, py: number, rad = 0.44): boolean => {
    if (resolveWallCollision(px, pz, rad, wallColliders).collided) return true;
    if (isBlockedByOccupied(px, pz, rad)) return true;
    if (isBlockedByProtected(px, pz, py, rad)) return true;
    if (py <= 0.8 && isPointOrBoxInWater(px, pz, rad, rad, false)) return true;
    return false;
  };

  const registerProtected = (minX: number, maxX: number, minZ: number, maxZ: number, label?: string) => {
    protectedFootprints.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      label,
    });
  };

  const registerOpenPlaza = (minX: number, maxX: number, minZ: number, maxZ: number, label?: string) => {
    openPlazaFootprints.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      label,
    });
  };

  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, label?: string) => {
    wallColliders.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      label,
    });
  };

  const resolveFreePlacement = (
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    checkOccupied = true,
    extraClearCheck?: (x: number, z: number) => boolean
  ): [number, number] => {
    const isClear = (x: number, z: number): boolean => {
      const box: WallCollider = { minX: x - halfW, maxX: x + halfW, minZ: z - halfD, maxZ: z + halfD };
      if (isPointOrBoxInWater(x, z, halfW + 0.4, halfD + 0.4, true)) return false;
      for (let i = 0; i < protectedFootprints.length; i++) {
        if (boxesOverlap2D(box, protectedFootprints[i], 0.55)) return false;
      }
      for (let i = 0; i < openPlazaFootprints.length; i++) {
        if (boxesOverlap2D(box, openPlazaFootprints[i], 0.55)) return false;
      }
      for (let i = 0; i < shopReservationFootprints.length; i++) {
        if (boxesOverlap2D(box, shopReservationFootprints[i], 0.45)) return false;
      }
      if (checkOccupied) {
        for (let i = 0; i < occupiedFootprints.length; i++) {
          if (boxesOverlap2D(box, occupiedFootprints[i], 0.4)) return false;
        }
      }
      if (extraClearCheck && !extraClearCheck(x, z)) return false;
      return true;
    };

    if (isClear(cx, cz)) return [cx, cz];
    for (let ring = 1; ring <= 14; ring++) {
      const rad = ring * 1.8;
      const steps = 12;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const tx = Math.round((cx + Math.cos(ang) * rad) * 2) / 2;
        const tz = Math.round((cz + Math.sin(ang) * rad) * 2) / 2;
        if (Math.abs(tx) <= 44 && Math.abs(tz) <= 44 && isClear(tx, tz)) {
          return [tx, tz];
        }
      }
    }
    return [cx, cz];
  };

  const theme = THEME_PALETTES[settlement.environmentTheme] || THEME_PALETTES.indus_alluvial;
  const densityScale = period === 'early' ? 0.72 : period === 'mature' ? 1.0 : 0.82;
  const wallHeightScale = period === 'early' ? 0.78 : period === 'mature' ? 1.0 : 0.9;

  const groundTex = trackTex(makeEarthTexture(theme.groundHex, theme.groundAccent));
  const bakedBrickTex = trackTex(makeBrickWallTexture('#c26843', '#754129', false));
  const bakedBrickBump = trackTex(makeBrickBumpTexture(false));
  const mudBrickTex = trackTex(makeBrickWallTexture('#ba966a', '#8c6e4b', false));
  const stoneTex = trackTex(makeBrickWallTexture('#b5aa94', '#706757', true));
  const stoneBump = trackTex(makeBrickBumpTexture(true));
  const basaltTex = trackTex(makeBrickWallTexture('#6f6961', '#3f3b36', true));
  const streetTex = trackTex(makeStreetPavementTexture());
  const waterTex = trackTex(makeWaterRippleTexture(theme.waterHex));
  const waterBumpTex = trackTex(makeWaterBumpTexture());
  const waterTextures: THREE.Texture[] = [waterTex, waterBumpTex];
  const awningTexA = trackTex(makeAwningTexture('#d9532f', '#f4e4c1'));
  const awningTexB = trackTex(makeAwningTexture('#1d6f8a', '#f5e7c9'));
  const awningTexC = trackTex(makeAwningTexture('#b45309', '#fef3c7'));

  const groundMat = trackMat(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0.02 }));
  const streetMat = trackMat(new THREE.MeshStandardMaterial({ map: streetTex, roughness: 0.88 }));
  const dirtPathMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9c7c54', roughness: 0.95 }));
  const bakedBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bakedBrickTex,
      bumpMap: bakedBrickBump,
      bumpScale: 0.055,
      roughness: 0.84,
    })
  );
  const mudBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: mudBrickTex,
      bumpMap: bakedBrickBump,
      bumpScale: 0.04,
      roughness: 0.9,
    })
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.065,
      roughness: 0.78,
    })
  );
  const basaltMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: basaltTex,
      bumpMap: stoneBump,
      bumpScale: 0.065,
      roughness: 0.86,
    })
  );
  const plasterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e6d3b3', roughness: 0.86 }));
  const terracottaMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c45c38', roughness: 0.62 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#784b2a', roughness: 0.82 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a2c16', roughness: 0.84 }));
  const copperMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b45309', metalness: 0.6, roughness: 0.35 }));
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: waterTex,
      bumpMap: waterBumpTex,
      bumpScale: 0.035,
      color: '#e0f7fa',
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.86,
    })
  );
  const riverBedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b363d', roughness: 0.95 }));
  const dryBedMat = trackMat(new THREE.MeshStandardMaterial({ color: '#a89068', roughness: 0.96 }));
  const bitumenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#24211f', roughness: 0.72 }));
  const drainStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8f887b', bumpMap: stoneBump, bumpScale: 0.04, roughness: 0.76 }));
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.foliageHex, roughness: 0.86 }));
  const pineMat = trackMat(new THREE.MeshStandardMaterial({ color: '#245836', roughness: 0.88 }));
  const thatchMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b59457', roughness: 0.95 }));

  const primaryWallMat = settlement.architectureStyle.hasStoneWalls
    ? settlement.id === 'surkotada' || settlement.id === 'sutkagendor'
      ? basaltMat
      : stoneMat
    : settlement.architectureStyle.hasBakedBrickDrains && period === 'mature'
    ? bakedBrickMat
    : mudBrickMat;

  const amphoraProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.11, 0.015),
    new THREE.Vector2(0.16, 0.05),
    new THREE.Vector2(0.25, 0.22),
    new THREE.Vector2(0.24, 0.34),
    new THREE.Vector2(0.17, 0.45),
    new THREE.Vector2(0.095, 0.54),
    new THREE.Vector2(0.135, 0.62),
    new THREE.Vector2(0.115, 0.65),
  ];
  const amphoraGeo = trackGeo(new THREE.LatheGeometry(amphoraProfile, 16));

  /* =========================================================================
   * SHARED PRIMITIVE HELPERS (called selectively by each site's bespoke plan!)
   * ========================================================================= */
  const createOpenHouse = (
    rawCx: number,
    rawCz: number,
    w: number,
    d: number,
    h: number,
    doorSide: 'south' | 'north' | 'east' | 'west',
    opts: {
      hasTerrace?: boolean;
      matOverride?: THREE.Material;
      rotY?: number;
      secondStory?: boolean;
      baseY?: number;
      skipProtectedCheck?: boolean;
    } = {}
  ) => {
    const rotAbsCos = opts.rotY ? Math.abs(Math.cos(opts.rotY)) : 1;
    const rotAbsSin = opts.rotY ? Math.abs(Math.sin(opts.rotY)) : 0;
    const halfX = w * 0.5 * rotAbsCos + d * 0.5 * rotAbsSin;
    const halfZ = w * 0.5 * rotAbsSin + d * 0.5 * rotAbsCos;
    const [cx, cz] = opts.skipProtectedCheck
      ? [rawCx, rawCz]
      : resolveFreePlacement(rawCx, rawCz, halfX, halfZ, true);

    occupiedFootprints.push({
      minX: cx - halfX,
      maxX: cx + halfX,
      minZ: cz - halfZ,
      maxZ: cz + halfZ,
      label: 'house',
    });

    buildingCount++;
    const baseY = opts.baseY || 0;
    const mat = opts.matOverride || primaryWallMat;
    const house = new THREE.Group();
    house.position.set(cx, baseY, cz);
    if (opts.rotY) house.rotation.y = opts.rotY;
    const t = 0.36;
    const doorW = 1.48;
    const doorH = Math.min(h * 0.76, 2.25);

    // Stepped stone/brick plinth apron + plastered floor
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.34, 0.16, d + 0.34)), stoneMat);
    plinth.position.y = 0.08;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    house.add(plinth);

    const floorMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.14, d)), plasterMat);
    floorMesh.position.y = 0.19;
    floorMesh.receiveShadow = true;
    house.add(floorMesh);

    // 4 Corner structural brick/stone pilasters for realistic silhouette
    [
      [-w * 0.5 + 0.18, -d * 0.5 + 0.18],
      [w * 0.5 - 0.18, -d * 0.5 + 0.18],
      [-w * 0.5 + 0.18, d * 0.5 - 0.18],
      [w * 0.5 - 0.18, d * 0.5 - 0.18],
    ].forEach(([px, pz]) => {
      const pilaster = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, h + 0.12, 0.46)), mat);
      pilaster.position.set(px, (h + 0.12) * 0.5 + 0.16, pz);
      pilaster.castShadow = true;
      pilaster.receiveShadow = true;
      house.add(pilaster);
    });

    const hearthGlow = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.28, 8, 6)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 1.3 }))
    );
    hearthGlow.position.set(0, 0.28, 0);
    house.add(hearthGlow);

    const hearthLight = new THREE.PointLight('#fb923c', timeOfDay === 'evening' ? 6.0 : 0.6, 10);
    hearthLight.position.set(0, 1.35, 0);
    hearthLights.push(hearthLight);
    house.add(hearthLight);

    const jarMesh = new THREE.Mesh(amphoraGeo, terracottaMat);
    jarMesh.position.set(-w * 0.28, 0.24, -d * 0.25);
    jarMesh.castShadow = true;
    house.add(jarMesh);

    const addSegmentedWall = (side: 'south' | 'north' | 'east' | 'west', hasDoor: boolean) => {
      const isZWall = side === 'south' || side === 'north';
      const span = isZWall ? w : d;
      const offsetPos =
        side === 'north' ? -d * 0.5 + t * 0.5 : side === 'south' ? d * 0.5 - t * 0.5 : side === 'east' ? w * 0.5 - t * 0.5 : -w * 0.5 + t * 0.5;

      if (!hasDoor) {
        const wall = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(isZWall ? span : t, h, isZWall ? t : span)),
          mat
        );
        wall.position.set(isZWall ? 0 : offsetPos, h * 0.5 + 0.22, isZWall ? offsetPos : 0);
        wall.castShadow = true;
        wall.receiveShadow = true;
        house.add(wall);

        if (!opts.rotY) {
          if (isZWall) {
            addCollider(cx - w * 0.5, cx + w * 0.5, cz + offsetPos - t * 0.65, cz + offsetPos + t * 0.65, 'house-wall');
          } else {
            addCollider(cx + offsetPos - t * 0.65, cx + offsetPos + t * 0.65, cz - d * 0.5, cz + d * 0.5, 'house-wall');
          }
        }
      } else {
        const segLen = (span - doorW) * 0.5;
        [-1, 1].forEach((dir) => {
          const seg = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(isZWall ? segLen : t, h, isZWall ? t : segLen)),
            mat
          );
          const centerOffset = dir * (doorW * 0.5 + segLen * 0.5);
          seg.position.set(isZWall ? centerOffset : offsetPos, h * 0.5 + 0.22, isZWall ? offsetPos : centerOffset);
          seg.castShadow = true;
          seg.receiveShadow = true;
          house.add(seg);

          // Timber doorpost trim
          const jamb = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(isZWall ? 0.14 : t + 0.08, doorH, isZWall ? t + 0.08 : 0.14)),
            darkWoodMat
          );
          const jambPos = dir * (doorW * 0.5 - 0.06);
          jamb.position.set(isZWall ? jambPos : offsetPos, doorH * 0.5 + 0.22, isZWall ? offsetPos : jambPos);
          house.add(jamb);

          if (!opts.rotY) {
            if (isZWall) {
              addCollider(
                cx + centerOffset - segLen * 0.5,
                cx + centerOffset + segLen * 0.5,
                cz + offsetPos - t * 0.65,
                cz + offsetPos + t * 0.65,
                'door-jamb'
              );
            } else {
              addCollider(
                cx + offsetPos - t * 0.65,
                cx + offsetPos + t * 0.65,
                cz + centerOffset - segLen * 0.5,
                cz + centerOffset + segLen * 0.5,
                'door-jamb'
              );
            }
          }
        });

        const lintel = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(isZWall ? doorW + 0.36 : t + 0.1, 0.24, isZWall ? t + 0.1 : doorW + 0.36)),
          darkWoodMat
        );
        lintel.position.set(isZWall ? 0 : offsetPos, doorH + 0.24, isZWall ? offsetPos : 0);
        house.add(lintel);

        if (h > doorH + 0.35) {
          const topWallH = h - doorH - 0.15;
          const topWall = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(isZWall ? doorW : t, topWallH, isZWall ? t : doorW)),
            mat
          );
          topWall.position.set(isZWall ? 0 : offsetPos, doorH + 0.32 + topWallH * 0.5, isZWall ? offsetPos : 0);
          topWall.castShadow = true;
          house.add(topWall);
        }

        const doorLeaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, doorH - 0.15, 0.09)), woodMat);
        doorLeaf.position.set(isZWall ? -0.35 : offsetPos, doorH * 0.5 + 0.18, isZWall ? offsetPos : -0.35);
        doorLeaf.rotation.y = (isZWall ? 0.95 : 0.45) + (timeOfDay === 'evening' ? -0.35 : 0);
        house.add(doorLeaf);
      }
    };

    addSegmentedWall('north', doorSide === 'north');
    addSegmentedWall('south', doorSide === 'south');
    addSegmentedWall('east', doorSide === 'east');
    addSegmentedWall('west', doorSide === 'west');

    if (opts.rotY) {
      addCollider(cx - halfX, cx + halfX, cz - halfZ, cz + halfZ, 'angled-house');
    }

    // Physical 3D Brick/Stone Stringcourses & Cornice Ledge for genuine architectural depth
    const lowerCourse = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.16, 0.14, d + 0.16)), stoneMat);
    lowerCourse.position.set(0, 0.26, 0);
    const midBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.14, 0.11, d + 0.14)), bakedBrickMat);
    midBand.position.set(0, h * 0.56 + 0.18, 0);
    const upperCourse = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.22, 0.13, d + 0.22)), stoneMat);
    upperCourse.position.set(0, h + 0.12, 0);
    house.add(lowerCourse, midBand, upperCourse);

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.34, 0.24, d + 0.34)), mudBrickMat);
    roof.position.set(0, h + 0.32, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    house.add(roof);

    // Coping rim & clay roof drainage chute
    const coping = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.42, 0.14, d + 0.42)), stoneMat);
    coping.position.set(0, h + 0.46, 0);
    house.add(coping);
    const roofSpout = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.12, 0.58)), terracottaMat);
    roofSpout.position.set(w * 0.25, h + 0.32, d * 0.5 + 0.28);
    house.add(roofSpout);

    if (opts.hasTerrace) {
      const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.2, 0.44, 0.24)), mat);
      parapet.position.set(0, h + 0.64, -d * 0.46);
      house.add(parapet);
    }

    if (opts.secondStory) {
      const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.56, h * 0.68, d * 0.56)), mat);
      upper.position.set(-w * 0.12, h + 0.44 + h * 0.34, -d * 0.12);
      upper.castShadow = true;
      upper.receiveShadow = true;
      const upperBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.6, 0.11, d * 0.6)), stoneMat);
      upperBand.position.set(-w * 0.12, h + 0.44 + h * 0.64, -d * 0.12);
      const upperRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w * 0.64, 0.2, d * 0.64)), woodMat);
      upperRoof.position.set(-w * 0.12, h + 0.44 + h * 0.68 + 0.1, -d * 0.12);
      house.add(upper, upperBand, upperRoof);
    }

    rootGroup.add(house);
  };

  const createRoundThatchHut = (rawCx: number, rawCz: number, rad: number, h: number) => {
    const [cx, cz] = resolveFreePlacement(rawCx, rawCz, rad + 0.2, rad + 0.2, true);
    occupiedFootprints.push({ minX: cx - rad, maxX: cx + rad, minZ: cz - rad, maxZ: cz + rad, label: 'round-hut' });
    buildingCount++;
    const hut = new THREE.Group();
    hut.position.set(cx, 0, cz);
    const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad, rad + 0.24, 0.24, 18)), plasterMat);
    base.position.y = 0.12;
    const wall = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(rad, rad, h, 18, 1, true, 0.4, Math.PI * 1.78)),
      mudBrickMat
    );
    wall.position.y = h * 0.5 + 0.22;
    wall.castShadow = true;
    wall.receiveShadow = true;
    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(rad + 0.58, 1.4, 18)), thatchMat);
    roof.position.y = h + 0.88;
    roof.castShadow = true;
    const ridgeCap = new THREE.Mesh(amphoraGeo, terracottaMat);
    ridgeCap.scale.set(0.45, 0.45, 0.45);
    ridgeCap.position.set(0, h + 1.5, 0);
    const pot = new THREE.Mesh(amphoraGeo, terracottaMat);
    pot.scale.set(0.8, 0.8, 0.8);
    pot.position.set(rad + 0.35, 0.12, 0.2);
    hut.add(base, wall, roof, ridgeCap, pot);
    rootGroup.add(hut);
    addCollider(cx - rad - 0.1, cx + rad + 0.1, cz - rad - 0.1, cz + rad + 0.1, 'round-hut');
  };

  const createWell = (rawWx: number, rawWz: number, styleMat: THREE.Material = bakedBrickMat) => {
    const [wx, wz] = resolveFreePlacement(rawWx, rawWz, 1.9, 1.9, true);
    occupiedFootprints.push({ minX: wx - 1.8, maxX: wx + 1.8, minZ: wz - 1.8, maxZ: wz + 1.8, label: 'well' });

    const wellGroup = new THREE.Group();
    wellGroup.position.set(wx, 0, wz);

    const wellPavement = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.3, 2.5, 0.16, 20)), stoneMat);
    wellPavement.position.y = 0.08;
    wellPavement.receiveShadow = true;

    const wellProfile = [
      new THREE.Vector2(0.78, 0.15),
      new THREE.Vector2(1.12, 0.15),
      new THREE.Vector2(1.16, 0.92),
      new THREE.Vector2(1.04, 1.04),
      new THREE.Vector2(0.82, 0.98),
      new THREE.Vector2(0.78, 0.15),
    ];
    const wellRim = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(wellProfile, 20)), styleMat);
    wellRim.castShadow = true;
    wellRim.receiveShadow = true;

    const wellWater = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.78, 0.78, 0.1, 16)), waterMat);
    wellWater.position.y = 0.55;
    waterMeshes.push(wellWater);

    [-0.95, 0.95].forEach((px) => {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 2.1, 8)), darkWoodMat);
      post.position.set(px, 1.25, 0);
      post.castShadow = true;
      wellGroup.add(post);
    });
    const crossbar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 8)), darkWoodMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.y = 2.25;
    const rope = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6)), plasterMat);
    rope.position.y = 1.6;
    const bucketPot = new THREE.Mesh(amphoraGeo, terracottaMat);
    bucketPot.scale.set(0.75, 0.75, 0.75);
    bucketPot.position.set(1.3, 0.16, 0.45);
    const secondJar = new THREE.Mesh(amphoraGeo, terracottaMat);
    secondJar.scale.set(0.6, 0.6, 0.6);
    secondJar.position.set(-1.28, 0.16, -0.5);

    wellGroup.add(wellPavement, wellRim, wellWater, crossbar, rope, bucketPot, secondJar);
    rootGroup.add(wellGroup);
    addCollider(wx - 1.35, wx + 1.35, wz - 1.35, wz + 1.35, 'brick-well');
  };

  const createMarketShop = (
    rawSx: number,
    rawSz: number,
    rotY: number,
    awningTex: THREE.Texture,
    waresTheme: ShopWaresTheme,
    namePrefix: string
  ): {
    keeperPos: [number, number, number];
    keeperRotY: number;
    customerStandPos: [number, number, number];
    customerLookRotY: number;
    counterTopPos: [number, number, number];
  } => {
    const cosR = Math.abs(Math.cos(rotY));
    const sinR = Math.abs(Math.sin(rotY));
    const halfX = 2.35 * cosR + 1.65 * sinR;
    const halfZ = 1.65 * cosR + 2.35 * sinR;
    const toWorldAt = (baseX: number, baseZ: number, lx: number, ly: number, lz: number): [number, number, number] => {
      const wx = baseX + lx * Math.cos(rotY) + lz * Math.sin(rotY);
      const wz = baseZ - lx * Math.sin(rotY) + lz * Math.cos(rotY);
      return [Number(wx.toFixed(2)), ly, Number(wz.toFixed(2))];
    };
    const [sx, sz] = resolveFreePlacement(rawSx, rawSz, halfX, halfZ, true, (candX, candZ) => {
      const [custX, , custZ] = toWorldAt(candX, candZ, 0, 0, 2.15);
      return !isBlockedPoint(custX, custZ, 0, 0.55);
    });
    const shopBox: WallCollider = { minX: sx - halfX, maxX: sx + halfX, minZ: sz - halfZ, maxZ: sz + halfZ, label: namePrefix };
    shopReservationFootprints.push(shopBox);
    shopReservationZones.push({
      cx: sx,
      cz: sz,
      cosR: Math.cos(rotY),
      sinR: Math.sin(rotY),
      hw: 2.22,
      hd: 1.5,
      box: shopBox,
    });

    shopCount++;
    const shop = new THREE.Group();
    shop.position.set(sx, 0, sz);
    shop.rotation.y = rotY;

    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.2, 3.2)), stoneMat);
    base.position.y = 0.1;
    base.receiveShadow = true;
    shop.add(base);

    [
      [-1.9, -1.3],
      [1.9, -1.3],
      [-1.9, 1.3],
      [1.9, 1.3],
    ].forEach(([px, pz]) => {
      const pad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.28, 0.38)), stoneMat);
      pad.position.set(px, 0.14, pz);
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.11, pz > 0 ? 2.65 : 2.95, 8)), darkWoodMat);
      post.position.set(px, (pz > 0 ? 2.65 : 2.95) * 0.5, pz);
      post.castShadow = true;
      shop.add(pad, post);
    });

    const awningMat = trackMat(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78, side: THREE.DoubleSide }));
    // Curved draped cloth roof with catenary sag + timber rafters + scalloped valance
    const canopyGeo = trackGeo(new THREE.PlaneGeometry(4.85, 3.75, 10, 6));
    canopyGeo.rotateX(-Math.PI / 2);
    const cPos = canopyGeo.attributes.position;
    for (let vi = 0; vi < cPos.count; vi++) {
      const vx = cPos.getX(vi);
      const vz = cPos.getZ(vi);
      // Slight central bow and edge drape + forward tilt
      const sag = -0.14 * Math.sin(((vx + 2.425) / 4.85) * Math.PI) * 0.35 + 0.08 * Math.cos((vz / 1.875) * Math.PI * 0.5);
      const drapeEdge = Math.abs(vz) > 1.55 ? -0.18 : 0;
      cPos.setY(vi, sag + drapeEdge - vz * 0.11);
    }
    canopyGeo.computeVertexNormals();
    const canopy = new THREE.Mesh(canopyGeo, awningMat);
    canopy.position.set(0, 2.86, 0);
    canopy.castShadow = true;

    // Front cloth curtain valance + timber purlins & tie poles
    const valance = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.75, 0.3)), awningMat);
    valance.position.set(0, 2.44, 1.82);
    const beamF = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 8)), darkWoodMat);
    beamF.rotation.z = Math.PI / 2;
    beamF.position.set(0, 2.58, 1.3);
    const beamB = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 4.2, 8)), darkWoodMat);
    beamB.rotation.z = Math.PI / 2;
    beamB.position.set(0, 2.86, -1.3);
    shop.add(canopy, valance, beamF, beamB);

    const counterBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.9, 0.78)), bakedBrickMat);
    counterBase.position.set(0, 0.55, 0.78);
    counterBase.castShadow = true;
    const counterTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.85, 0.12, 0.98)), woodMat);
    counterTop.position.set(0, 1.02, 0.78);
    counterTop.castShadow = true;
    shop.add(counterBase, counterTop);

    // Back display shelf & side crates
    const crateL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.65, 0.85)), darkWoodMat);
    crateL.position.set(-1.35, 0.5, -0.75);
    const sackR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 10, 8)), plasterMat);
    sackR.scale.set(1.1, 1.35, 1.0);
    sackR.position.set(1.3, 0.58, -0.7);
    shop.add(crateL, sackR);

    // Stocked Counter Goods (ALWAYS populated morning, afternoon, and evening!)
    for (let j = -1; j <= 0; j++) {
      const pot = new THREE.Mesh(amphoraGeo, terracottaMat);
      pot.scale.set(0.68, 0.68, 0.68);
      pot.position.set(-1.3 + j * 0.36, 1.06, 0.78);
      pot.castShadow = true;
      shop.add(pot);
    }

    const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.08, 0.56)), darkWoodMat);
    tray.position.set(-0.15, 1.09, 0.78);
    shop.add(tray);

    if (waresTheme === 'beads_cloth' || waresTheme === 'shell_bangles') {
      const gemPalette =
        waresTheme === 'shell_bangles'
          ? ['#fef3c7', '#fde68a', '#f8fafc', '#fb7185']
          : ['#dc2626', '#2563eb', '#f59e0b', '#14b8a6'];
      for (let b = 0; b < 4; b++) {
        const heap = new THREE.Mesh(
          trackGeo(
            waresTheme === 'shell_bangles'
              ? new THREE.TorusGeometry(0.11, 0.035, 8, 14)
              : new THREE.SphereGeometry(0.11, 8, 8)
          ),
          trackMat(new THREE.MeshStandardMaterial({ color: gemPalette[b], roughness: 0.25 }))
        );
        if (waresTheme === 'shell_bangles') {
          heap.rotation.x = Math.PI / 2;
        } else {
          heap.scale.set(1, 0.65, 1);
        }
        heap.position.set(-0.38 + (b % 2) * 0.38, 1.14, 0.66 + Math.floor(b / 2) * 0.22);
        shop.add(heap);
      }

      ['#e11d48', '#0284c7', '#eab308'].forEach((col, cIdx) => {
        const bolt = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.64, 10)),
          trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }))
        );
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(1.1, 1.15 + cIdx * 0.13, 0.76 - (cIdx % 2) * 0.12);
        shop.add(bolt);
      });
    } else if (waresTheme === 'copper_seals' || waresTheme === 'maritime_goods') {
      for (let i = 0; i < 3; i++) {
        const ingot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.1, 0.2)), copperMat);
        ingot.position.set(-0.4 + i * 0.3, 1.14, 0.74);
        shop.add(ingot);
      }
      const scalePost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.035, 0.45, 6)), copperMat);
      scalePost.position.set(0.9, 1.28, 0.78);
      const scaleBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.03, 0.03)), copperMat);
      scaleBeam.position.set(0.9, 1.48, 0.78);
      const sealPlaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.06, 0.24)), plasterMat);
      sealPlaque.position.set(1.4, 1.09, 0.76);
      shop.add(scalePost, scaleBeam, sealPlaque);
    } else {
      // grain_pottery
      for (let k = 0; k < 3; k++) {
        const grainBowl = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.2, 0.12, 0.16, 12)),
          k === 0 ? terracottaMat : plasterMat
        );
        grainBowl.position.set(-0.4 + k * 0.44, 1.14, 0.76);
        const grainHeap = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.18, 0.16, 10)),
          trackMat(new THREE.MeshStandardMaterial({ color: k === 1 ? '#eab308' : '#d97706', roughness: 0.9 }))
        );
        grainHeap.position.set(-0.4 + k * 0.44, 1.24, 0.76);
        shop.add(grainBowl, grainHeap);
      }
      const stackJar = new THREE.Mesh(amphoraGeo, terracottaMat);
      stackJar.scale.set(0.8, 0.8, 0.8);
      stackJar.position.set(1.25, 1.06, 0.78);
      shop.add(stackJar);
    }

    const lanternLight = new THREE.PointLight('#fb923c', timeOfDay === 'evening' ? 5.6 : 1.0, 11);
    lanternLight.position.set(0, 2.2, 0.8);
    hearthLights.push(lanternLight);
    shop.add(lanternLight);

    rootGroup.add(shop);

    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] =>
      toWorldAt(sx, sz, lx, ly, lz);

    // Solid counter, side posts, and back crates in both wallColliders & occupiedFootprints,
    // keeping the behind-counter keeper pocket (local z around -0.35) unobstructed while sealing the perimeter.
    const addShopSolidBox = (lxMin: number, lxMax: number, lzMin: number, lzMax: number, label: string) => {
      const lcx = (lxMin + lxMax) * 0.5;
      const lcz = (lzMin + lzMax) * 0.5;
      const lhw = (lxMax - lxMin) * 0.5;
      const lhd = (lzMax - lzMin) * 0.5;
      const [wcx, , wcz] = toWorld(lcx, 0, lcz);
      const whx = lhw * cosR + lhd * sinR;
      const whz = lhw * sinR + lhd * cosR;
      const box: WallCollider = {
        minX: Number((wcx - whx).toFixed(2)),
        maxX: Number((wcx + whx).toFixed(2)),
        minZ: Number((wcz - whz).toFixed(2)),
        maxZ: Number((wcz + whz).toFixed(2)),
        label,
      };
      addCollider(box.minX, box.maxX, box.minZ, box.maxZ, label);
      occupiedFootprints.push(box);
    };

    // Counter divided into 4 compact segments so angled stalls (e.g. Banawali) keep tight bounds
    addShopSolidBox(-1.92, -0.96, 0.46, 1.22, `${namePrefix}-counter-1`);
    addShopSolidBox(-0.96, 0.0, 0.46, 1.22, `${namePrefix}-counter-2`);
    addShopSolidBox(0.0, 0.96, 0.46, 1.22, `${namePrefix}-counter-3`);
    addShopSolidBox(0.96, 1.92, 0.46, 1.22, `${namePrefix}-counter-4`);
    // Corner crates / sacks (leaving central keeper aisle around local x=0, z=-0.42 completely clear!)
    addShopSolidBox(-1.92, -1.12, -1.46, -0.82, `${namePrefix}-crate-l`);
    addShopSolidBox(1.12, 1.92, -1.46, -0.82, `${namePrefix}-sack-r`);
    // Four physical corner timber posts (open market stall sides)
    addShopSolidBox(-2.1, -1.7, -1.5, -1.1, `${namePrefix}-post-bl`);
    addShopSolidBox(1.7, 2.1, -1.5, -1.1, `${namePrefix}-post-br`);
    addShopSolidBox(-2.1, -1.7, 1.1, 1.5, `${namePrefix}-post-fl`);
    addShopSolidBox(1.7, 2.1, 1.1, 1.5, `${namePrefix}-post-fr`);

    let customerStandPos = toWorld(0, 0, 2.15);
    if (isBlockedPoint(customerStandPos[0], customerStandPos[2], 0, 0.46)) {
      const localCandidates: Array<[number, number]> = [
        [0, 2.38],
        [-0.75, 2.25],
        [0.75, 2.25],
        [0, 2.68],
        [-1.1, 2.48],
        [1.1, 2.48],
      ];
      for (const [lx, lz] of localCandidates) {
        const cand = toWorld(lx, 0, lz);
        if (!isBlockedPoint(cand[0], cand[2], 0, 0.46)) {
          customerStandPos = cand;
          break;
        }
      }
    }

    return {
      keeperPos: toWorld(0, 0, -0.42),
      keeperRotY: rotY,
      customerStandPos,
      customerLookRotY: rotY + Math.PI,
      counterTopPos: toWorld(0, 1.14, 0.78),
    };
  };

  const createKilnAndWheel = (kx: number, kz: number, extraWheels = 1) => {
    const workshop = new THREE.Group();
    workshop.position.set(kx, 0, kz);

    const kilnDomeProfile = [
      new THREE.Vector2(1.45, 0),
      new THREE.Vector2(1.5, 0.7),
      new THREE.Vector2(1.2, 1.55),
      new THREE.Vector2(0.55, 2.05),
      new THREE.Vector2(0.32, 2.2),
    ];
    const kilnMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(kilnDomeProfile, 16)), bakedBrickMat);
    kilnMesh.castShadow = true;
    kilnMesh.receiveShadow = true;

    const kilnEmbers = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.45, 10, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 1.5 }))
    );
    kilnEmbers.position.set(0, 0.35, 1.25);

    const kilnLight = new THREE.PointLight('#f97316', timeOfDay === 'evening' ? 6.2 : 1.8, 16);
    kilnLight.position.set(0, 1.2, 1.8);
    hearthLights.push(kilnLight);
    workshop.add(kilnMesh, kilnEmbers, kilnLight);

    for (let w = 0; w < extraWheels; w++) {
      const wheelTable = new THREE.Group();
      const relX = 2.7 + w * 2.1;
      const relZ = 0.6 + (w % 2) * 1.1;
      wheelTable.position.set(relX, 0, relZ);
      const wheelPedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.25, 0.32, 0.55, 10)), darkWoodMat);
      wheelPedestal.position.y = 0.27;
      const wheelSpinner = new THREE.Group();
      wheelSpinner.position.y = 0.58;
      const wheelDisk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 16)), stoneMat);
      const wetClayPot = new THREE.Mesh(amphoraGeo, terracottaMat);
      wetClayPot.position.y = 0.05;
      wheelSpinner.add(wheelDisk, wetClayPot);
      potteryWheels.push(wheelSpinner);
      wheelTable.add(wheelPedestal, wheelSpinner);
      workshop.add(wheelTable);
      const wx = kx + relX;
      const wz = kz + relZ;
      addCollider(wx - 0.72, wx + 0.72, wz - 0.72, wz + 0.72, 'pottery-wheel');
      occupiedFootprints.push({ minX: wx - 0.72, maxX: wx + 0.72, minZ: wz - 0.72, maxZ: wz + 0.72, label: 'pottery-wheel' });
    }

    rootGroup.add(workshop);
    addCollider(kx - 1.6, kx + 1.6, kz - 1.6, kz + 1.6, 'pottery-kiln');
    occupiedFootprints.push({ minX: kx - 1.6, maxX: kx + 1.6, minZ: kz - 1.6, maxZ: kz + 1.6, label: 'pottery-kiln' });
  };

  const createTree = (tx: number, tz: number, sc: number, style: 'broad' | 'pine' = 'broad') => {
    const treeGroup = new THREE.Group();
    treeGroup.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 2.8 * sc, 8)), woodMat);
    trunk.position.y = 1.4 * sc;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    if (style === 'pine') {
      for (let tier = 0; tier < 3; tier++) {
        const cone = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry((1.65 - tier * 0.35) * sc, 1.85 * sc, 9)),
          pineMat
        );
        cone.position.y = (2.3 + tier * 1.15) * sc;
        cone.castShadow = true;
        treeGroup.add(cone);
      }
    } else {
      const puffs: Array<[number, number, number, number]> = [
        [0, 3.1 * sc, 0, 1.35 * sc],
        [-0.7 * sc, 2.6 * sc, 0.4 * sc, 1.0 * sc],
        [0.75 * sc, 2.7 * sc, -0.35 * sc, 1.05 * sc],
      ];
      puffs.forEach(([px, py, pz, pr]) => {
        const puff = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(pr, 1)), foliageMat);
        puff.position.set(px, py, pz);
        puff.castShadow = true;
        puff.receiveShadow = true;
        treeGroup.add(puff);
      });
    }
    rootGroup.add(treeGroup);
    addCollider(tx - 0.55, tx + 0.55, tz - 0.55, tz + 0.55, 'tree-trunk');
    occupiedFootprints.push({ minX: tx - 0.55, maxX: tx + 0.55, minZ: tz - 0.55, maxZ: tz + 0.55, label: 'tree-trunk' });
  };

  const createRiverOrSea = (
    cx: number,
    cz: number,
    w: number,
    l: number,
    rotY: number,
    includeBoats: boolean,
    includeGhat = false,
    dry = false
  ) => {
    const riverGrp = new THREE.Group();
    riverGrp.position.set(cx, 0, cz);
    riverGrp.rotation.y = rotY;
    if (!dry) {
      const riverBed = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w + 1.4, l)), riverBedMat);
      riverBed.rotateX(-Math.PI / 2);
      riverBed.position.y = 0.02;
      riverGrp.add(riverBed);
    }
    const ch = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, l)), dry ? dryBedMat : waterMat);
    ch.rotateX(-Math.PI / 2);
    ch.position.y = dry ? 0.04 : 0.14;
    if (!dry) waterMeshes.push(ch);
    riverGrp.add(ch);

    if (includeGhat && !dry) {
      for (let st = 0; st < 4; st++) {
        const ghatStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, 0.28, 1.1)), bakedBrickMat);
        ghatStep.position.set(0, 0.72 - st * 0.18, l * 0.5 - 0.6 - st * 1.1);
        ghatStep.receiveShadow = true;
        riverGrp.add(ghatStep);
      }
    }

    if (includeBoats && !dry) {
      for (let b = 0; b < 2; b++) {
        const boat = new THREE.Group();
        boat.position.set(-7 + b * 14, 0.22, (b === 0 ? 1 : -1) * Math.min(2.5, l * 0.15));
        const hull = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.65, 3.8, 6, 12)), darkWoodMat);
        hull.rotation.z = Math.PI / 2;
        hull.scale.set(0.6, 1.0, 1.35);
        hull.castShadow = true;
        const cargo = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.55, 0.9)), terracottaMat);
        cargo.position.y = 0.45;
        const prow = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 1.1, 8)), woodMat);
        prow.rotation.z = -Math.PI / 2.6;
        prow.position.set(2.3, 0.65, 0);
        boat.add(hull, cargo, prow);
        boatsAndCarts.push(boat);
        riverGrp.add(boat);
      }
    }

    rootGroup.add(riverGrp);
    orientedWaterZones.push({
      cx,
      cz,
      cosR: Math.cos(rotY),
      sinR: Math.sin(rotY),
      hw: w * 0.5,
      hd: l * 0.5,
      isWater: !dry,
    });
  };

  const createField = (
    rawFx: number,
    rawFz: number,
    w: number,
    d: number,
    crisscross = false,
    stalkColor = '#84cc16'
  ) => {
    const [fx, fz] = resolveFreePlacement(rawFx, rawFz, w * 0.5 + 0.4, d * 0.5 + 0.6, true);
    occupiedFootprints.push({
      minX: fx - w * 0.5,
      maxX: fx + w * 0.5,
      minZ: fz - d * 0.5 - 0.6,
      maxZ: fz + d * 0.5,
      label: 'farm-field',
    });
    const farmField = new THREE.Group();
    farmField.position.set(fx, 0, fz);

    const fieldTex = trackTex(makeEarthTexture('#6e4e2e', '#4f371d', crisscross ? 'crisscross' : 'normal'));
    const fieldBed = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, 0.22, d)),
      trackMat(new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.95 }))
    );
    fieldBed.position.y = 0.11;
    fieldBed.receiveShadow = true;

    const irrigTrough = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.18, 0.7)), mudBrickMat);
    irrigTrough.position.set(0, 0.14, -d * 0.5 - 0.35);
    const irrigWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w - 0.4, 0.45)), waterMat);
    irrigWater.rotateX(-Math.PI / 2);
    irrigWater.position.set(0, 0.25, -d * 0.5 - 0.35);
    waterMeshes.push(irrigWater);

    const cols = Math.max(5, Math.floor(w / 1.4));
    const rows = Math.max(4, Math.floor(d / 1.45));
    const total = cols * rows;
    const stalkGeo = trackGeo(new THREE.ConeGeometry(0.15, 0.88, 5));
    const stalkMat = trackMat(new THREE.MeshStandardMaterial({ color: stalkColor, roughness: 0.85 }));
    const cropInst = new THREE.InstancedMesh(stalkGeo, stalkMat, total);
    const dummy = new THREE.Object3D();
    for (let c = 0; c < total; c++) {
      const col = c % cols;
      const row = Math.floor(c / cols);
      const cx = -w * 0.44 + (col / Math.max(1, cols - 1)) * (w * 0.88);
      const cz = -d * 0.42 + (row / Math.max(1, rows - 1)) * (d * 0.84);
      dummy.position.set(cx, 0.56, cz);
      dummy.scale.set(1, 0.8 + ((c * 3) % 5) * 0.1, 1);
      dummy.updateMatrix();
      cropInst.setMatrixAt(c, dummy.matrix);
    }
    cropInst.instanceMatrix.needsUpdate = true;
    cropInst.computeBoundingSphere();

    farmField.add(fieldBed, irrigTrough, irrigWater, cropInst);
    rootGroup.add(farmField);
  };

  const createCoveredDrain = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const grp = new THREE.Group();
    grp.position.set(cx, 0, cz);
    grp.rotation.y = ang;

    const trough = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.2, len)), bakedBrickMat);
    trough.position.y = 0.1;
    const drainWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.45, len)), waterMat);
    drainWater.rotateX(-Math.PI / 2);
    drainWater.position.y = 0.21;
    waterMeshes.push(drainWater);
    grp.add(trough, drainWater);

    for (let d = -len * 0.46; d <= len * 0.46; d += 3.0) {
      const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.1, 1.35)), drainStoneMat);
      slab.position.set(0, 0.26, d);
      slab.castShadow = true;
      grp.add(slab);
    }
    rootGroup.add(grp);
  };

  const addTradePair = (
    idBase: string,
    shopData: ReturnType<typeof createMarketShop>,
    keeperInfo: {
      gender: 'male' | 'female';
      roleTitle: string;
      craft: string;
      greeting: string;
      dialogue: DialogueOption[];
      color: string;
    },
    buyerInfo: {
      gender: 'male' | 'female';
      roleTitle: string;
      craft: string;
      greeting: string;
      dialogue: DialogueOption[];
      color: string;
      approachPath: Array<[number, number, number]>;
      returnPath: Array<[number, number, number]>;
      goodColor: string;
      propType: 'pot' | 'basket' | 'bead';
    }
  ) => {
    activityCharacters.push({
      id: `${idBase}-keeper`,
      gender: keeperInfo.gender,
      roleTitle: keeperInfo.roleTitle,
      craftOrActivity: keeperInfo.craft,
      animationState: 'Work',
      colorAccent: keeperInfo.color,
      position: shopData.keeperPos,
      rotationY: shopData.keeperRotY,
      propType: 'scroll',
      greeting: keeperInfo.greeting,
      dialogueOptions: keeperInfo.dialogue,
    });

    activityCharacters.push({
      id: `${idBase}-buyer`,
      gender: buyerInfo.gender,
      roleTitle: buyerInfo.roleTitle,
      craftOrActivity: buyerInfo.craft,
      animationState: 'Walk',
      colorAccent: buyerInfo.color,
      position: buyerInfo.approachPath[0],
      waypoints: buyerInfo.approachPath,
      speed: 2.3,
      propType: buyerInfo.propType,
      greeting: buyerInfo.greeting,
      dialogueOptions: buyerInfo.dialogue,
      tradeRoute: {
        approachPath: buyerInfo.approachPath,
        counterStandPos: shopData.customerStandPos,
        counterLookRotY: shopData.customerLookRotY,
        counterTopPos: shopData.counterTopPos,
        returnPath: buyerInfo.returnPath,
        tradeDurationSec: 4.5,
        exchangeGoodColor: buyerInfo.goodColor,
      },
    });
  };

  /* =========================================================================
   * BASE GROUND + PERIMETER RIDGES
   * ========================================================================= */
  const basePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(250, 250)), groundMat);
  basePlane.rotateX(-Math.PI / 2);
  basePlane.receiveShadow = true;
  rootGroup.add(basePlane);

  const ridgeMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.ridgeHex, roughness: 0.92 }));
  const ridgeCount = settlement.environmentTheme === 'himalayan_foothills' ? 11 : 7;
  for (let i = 0; i < ridgeCount; i++) {
    const ang = -Math.PI + (i / ridgeCount) * Math.PI * 1.4;
    const dist = 88 + (i % 3) * 10;
    const rad = settlement.environmentTheme === 'himalayan_foothills' ? 26 : 16;
    const hillH =
      settlement.environmentTheme === 'himalayan_foothills'
        ? 18 + (i % 3) * 5
        : settlement.id === 'ganweriwala'
        ? 4 + (i % 2) * 2.5
        : 6 + (i % 2) * 3;
    const hill = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), ridgeMat);
    hill.scale.set(1.25, hillH / rad, 1.0);
    hill.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 18);
    hill.receiveShadow = true;
    rootGroup.add(hill);
  }

  placeTargets.push({
    id: 'whole-city',
    label: 'Whole City',
    cameraPosition: [0, 42, 56],
    targetPosition: [0, 1, 0],
  });

  /* =========================================================================
   * DEDICATED SITE-BY-SITE URBAN & TERRAIN ARCHITECTURES (14 UNIQUE WORLDS!)
   * ========================================================================= */
  let layoutSignature = settlement.id;

  if (settlement.id === 'mohenjo-daro') {
    layoutSignature = 'mohenjo-grid-greatbath-wells-drains';
    // Indus River flowing N-S along the far East flank (x = +42..+60), NOT a generic top horizontal river
    createRiverOrSea(48, 0, 22, 240, 0, true, true);

    // Wide Orthogonal Lower Town Grid Avenues (First Street + HR + VS + DK lanes)
    [
      [4.5, 0, 7.5, 86],
      [21.5, 0, 5.2, 80],
    ].forEach(([sx, sz, w, l]) => {
      const road = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, l)), streetMat);
      road.rotateX(-Math.PI / 2);
      road.position.set(sx, 0.02, sz);
      road.receiveShadow = true;
      rootGroup.add(road);
    });
    [
      [13, 12, 46, 5.5],
      [13, -8, 46, 5.2],
      [6, 26, 44, 4.8],
    ].forEach(([sx, sz, w, l]) => {
      const road = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, l)), streetMat);
      road.rotateX(-Math.PI / 2);
      road.position.set(sx, 0.022, sz);
      road.receiveShadow = true;
      rootGroup.add(road);
    });

    // Three covered baked-brick street drains with inspection caps
    createCoveredDrain(8.2, -32, 8.2, 34);
    createCoveredDrain(-4, 14.5, 32, 14.5);
    createCoveredDrain(-4, -5.5, 32, -5.5);

    // Massive Raised Citadel Mound on West (x = -14, z = -6)
    const citH = 2.4 * wallHeightScale;
    const citadelPlat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, citH, 24)), mudBrickMat);
    citadelPlat.position.set(-14, citH * 0.5, -6);
    citadelPlat.receiveShadow = true;
    citadelPlat.castShadow = true;
    const citadelCoping = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28.4, 0.24, 24.4)), bakedBrickMat);
    citadelCoping.position.set(-14, citH - 0.08, -6);
    rootGroup.add(citadelPlat, citadelCoping);
    registerProtected(-28.5, 0.5, -18.5, 6.5, 'mohenjo-citadel-mound');

    // Perimeter citadel & Great Bath colliders leaving the eastern promenade deck (-5.5..-3.9) clear!
    addCollider(-28, -18.2, -18, 6, 'mohenjo-citadel-west');
    addCollider(-18.1, -3.9, -11.0, -1.0, 'mohenjo-great-bath-basin');
    registerProtected(-18.1, -3.9, -11.0, -1.0, 'mohenjo-great-bath-basin');
    addCollider(-17.4, -4.6, -2.1, -0.3, 'mohenjo-bath-colonnade');
    addCollider(-3.6, -1.4, -11.4, -0.6, 'mohenjo-bath-cubicles');
    addCollider(-18.2, 0, -18, -15.5, 'mohenjo-citadel-north-wall');
    addCollider(-18.2, 0, 3.5, 6, 'mohenjo-citadel-south-wall');
    addCollider(-1.2, 0.2, -18, 6, 'mohenjo-citadel-east-ledge');

    // Monumental Watertight Great Bath: 4-Sided Rim Walls + Coping Molding + Sunken Bitumen Basin + Flight Steps
    const bathGroup = new THREE.Group();
    bathGroup.position.set(-11, citH, -6);

    // Sunken waterproofed bitumen pool floor & apron deck
    const poolFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.6, 0.16, 6.6)), bitumenMat);
    poolFloor.position.set(0, 0.12, 0);
    poolFloor.receiveShadow = true;
    const bathDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.4, 0.22, 10.4)), bakedBrickMat);
    bathDeck.position.set(0, 0.05, 0);
    bathDeck.receiveShadow = true;
    bathGroup.add(poolFloor, bathDeck);

    // 4-sided raised masonry basin rim walls (no overlapping Z-fighting boxes!)
    [
      { x: 0, z: -3.9, w: 14.0, d: 1.8 },
      { x: 0, z: 3.9, w: 14.0, d: 1.8 },
      { x: -6.1, z: 0, w: 1.8, d: 6.2 },
      { x: 6.1, z: 0, w: 1.8, d: 6.2 },
    ].forEach((rw) => {
      const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rw.w, 1.02, rw.d)), bakedBrickMat);
      wall.position.set(rw.x, 0.54, rw.z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rw.w + 0.18, 0.16, rw.d + 0.18)), stoneMat);
      cap.position.set(rw.x, 1.1, rw.z);
      bathGroup.add(wall, cap);
    });

    // Clear rippled turquoise water inside the sunken rim
    const bathWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10.2, 5.8)), waterMat);
    bathWater.rotateX(-Math.PI / 2);
    bathWater.position.set(0, 0.86, 0);
    waterMeshes.push(bathWater);
    bathGroup.add(bathWater);

    // North & South descending staircases with stepped cheeks down into the water
    [-1, 1].forEach((dir) => {
      for (let st = 0; st < 5; st++) {
        const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.18, 0.52)), bakedBrickMat);
        step.position.set(0, 0.96 - st * 0.16, dir * (2.8 - st * 0.42));
        step.castShadow = true;
        step.receiveShadow = true;
        bathGroup.add(step);
      }
      [-1.85, 1.85].forEach((cx) => {
        const cheek = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.72, 2.2)), stoneMat);
        cheek.position.set(cx, 0.68, dir * 2.0);
        bathGroup.add(cheek);
      });
    });

    rootGroup.add(bathGroup);
    for (let px = -16.5; px <= -5.5; px += 2.2) {
      const pBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.22, 0.92)), stoneMat);
      pBase.position.set(px, citH + 0.11, -1.2);
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 2.3 * wallHeightScale, 0.7)), bakedBrickMat);
      pier.position.set(px, citH + 1.15 * wallHeightScale, -1.2);
      pier.castShadow = true;
      const pCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.18, 0.95)), stoneMat);
      pCap.position.set(px, citH + 2.3 * wallHeightScale + 0.08, -1.2);
      rootGroup.add(pBase, pier, pCap);
    }
    // Changing cubicles along east edge of Great Bath
    for (let cb = -10; cb <= -2; cb += 2.6) {
      const cell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 1.9 * wallHeightScale, 2.0)), bakedBrickMat);
      cell.position.set(-2.5, citH + 0.95 * wallHeightScale, cb);
      cell.castShadow = true;
      rootGroup.add(cell);
    }

    // 16 Lower Town Baked-Brick Multi-Room Houses (including 2-story homes & bathing platforms!)
    const mdHouses: Array<[number, number, number, number, number, 'south' | 'north' | 'east' | 'west', boolean]> = [
      [13, 3.5, 6.2, 5.2, 3.3, 'west', true],
      [13, -2.5, 5.8, 4.8, 2.9, 'west', false],
      [28, 4.0, 6.0, 5.0, 3.2, 'west', true],
      [28, -2.5, 5.4, 4.6, 2.7, 'north', false],
      [13, -15.5, 6.0, 5.2, 3.1, 'south', true],
      [28, -15.5, 5.8, 5.0, 2.8, 'south', false],
      [13, 19.5, 6.4, 5.2, 3.4, 'north', true],
      [28, 19.5, 5.6, 4.8, 2.8, 'west', false],
      [-5, 19.5, 5.8, 5.0, 3.0, 'east', false],
      [-14, 19.5, 5.4, 4.8, 2.7, 'east', false],
      [-5, 32.5, 5.6, 4.8, 2.9, 'north', false],
      [13, 32.5, 6.2, 5.0, 3.2, 'north', true],
      [28, 32.5, 5.5, 4.6, 2.7, 'north', false],
      [13, -24.5, 5.8, 4.8, 2.8, 'south', false],
      [28, -24.5, 5.4, 4.6, 2.6, 'west', false],
      [-14, -24.5, 6.0, 5.0, 3.0, 'south', false],
    ];
    mdHouses.slice(0, Math.round(mdHouses.length * densityScale)).forEach(([x, z, w, d, h, door, twoStory], i) => {
      createOpenHouse(x, z, w, d, h * wallHeightScale, door, { hasTerrace: i % 2 === 0, secondStory: twoStory });
    });

    // 4 Cylindrical Brick Wells across different neighborhoods (HR, DK, VS, Street Corner)
    [
      [11, -5],
      [17.5, 16.5],
      [-1.5, 22],
      [25, -11],
    ].forEach(([wx, wz]) => createWell(wx, wz, bakedBrickMat));

    // Stocked Lower Town Market Quarter (2 busy shops on First Street & HR Lane)
    const mdShopA = createMarketShop(1.5, 9.0, 0, awningTexA, 'beads_cloth', 'md-shop-cloth');
    const mdShopB = createMarketShop(18.0, 8.2, -Math.PI * 0.5, awningTexB, 'copper_seals', 'md-shop-seals');

    createKilnAndWheel(-18, 13, 1);
    createField(68, 12, 16, 14, false); // Farms kept out across the river bank!
    [
      [34, 24, 1.15],
      [34, -22, 1.2],
      [-24, 28, 1.05],
      [4, -30, 1.1],
    ].forEach(([tx, tz, sc]) => createTree(tx, tz, sc));

    // Active Shopkeeper + Trading Customer pairs
    addTradePair(
      'md-trade-1',
      mdShopA,
      {
        gender: 'female',
        roleTitle: 'Cloth & Carnelian Merchant (Woman)',
        craft: 'Arranging cotton cloth bolts and carnelian trays on the stall counter',
        greeting: 'I weigh Gujarat carnelian and fine Sindh cotton bundles right here on First Street.',
        dialogue: [
          {
            id: 'md-sh1',
            question: 'What textiles and beads do you sell in Mohenjo-daro?',
            response: 'Customers buy madder-dyed cotton cloth alongside red carnelian, lapis lazuli, and shell ornaments brought up from coastal estuaries.',
            evidenceBasis: 'Dyed cotton fiber fragment preserved on silver jar + imported bead finds at Mohenjo-daro.',
          },
        ],
        color: '#f97316',
      },
      {
        gender: 'female',
        roleTitle: 'DK Quarter Shopper (Woman)',
        craft: 'Walking to the First Street stall to trade sesame grain for woven cloth',
        greeting: 'I just came down DK Lane to trade my basket of sesame seed for dyed cotton cloth and copper pins.',
        dialogue: [
          {
            id: 'md-buy1',
            question: 'How do households buy goods in the Lower Town?',
            response: 'Neighbors walk down planned streets from courtyard houses to trade grain, oil, and pottery at covered market counters.',
            evidenceBasis: 'Neighborhood market clusters and domestic storage jars across DK and HR quarters.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [11.5, 0, 14.5],
          [1.5, 0, 14.5],
        ],
        returnPath: [
          [1.5, 0, 14.5],
          [11.5, 0, 14.5],
          [11.5, 0, 18.0],
        ],
        goodColor: '#dc2626',
        propType: 'basket',
      }
    );

    addTradePair(
      'md-trade-2',
      mdShopB,
      {
        gender: 'male',
        roleTitle: 'Copper & Seal Dealer',
        craft: 'Weighing copper ingots and displaying steatite stamps on the counter',
        greeting: 'Every copper chisel and carved stone seal on my bench is packed for the river barges.',
        dialogue: [
          {
            id: 'md-sh2',
            question: 'Where does the copper on your counter come from?',
            response: 'Smelters bring raw copper ingots overland from the Aravalli hills in Rajasthan and by sea from Magan across the water.',
            evidenceBasis: 'Trace-element copper analyses linking Mohenjo-daro tools to Rajasthan and Omani ores.',
          },
        ],
        color: '#0ea5e9',
      },
      {
        gender: 'male',
        roleTitle: 'Brickyard Foreman',
        craft: 'Walking to the copper stall to barter terracotta jars for bronze chisels',
        greeting: 'My kiln crew needs fresh copper-bronze trowels—we trade fired storage jars at this stall.',
        dialogue: [
          {
            id: 'md-buy2',
            question: 'How do brickmakers and metalworkers trade with each other?',
            response: 'Builders bring fired pottery and grain to exchange for durable copper saws and chisels kept sharp by smiths.',
            evidenceBasis: 'Excavated bronze saws, chisels, and brickworks tools across Mohenjo-daro.',
          },
        ],
        color: '#f59e0b',
        approachPath: [
          [9.5, 0, -2.0],
          [9.5, 0, 8.2],
        ],
        returnPath: [
          [9.5, 0, 8.2],
          [9.5, 0, -2.0],
        ],
        goodColor: '#b45309',
        propType: 'pot',
      }
    );

    // Place-specific workers: Great Bath attendants, drain cleaner, well carriers
    activityCharacters.push(
      {
        id: 'md-bath-attendant',
        gender: 'female',
        roleTitle: 'Great Bath Attendant (Woman)',
        craftOrActivity: 'Pouring clean well water down the Citadel Great Bath steps',
        animationState: 'Work',
        colorAccent: '#38bdf8',
        position: [-4.7, citH, -6.0],
        rotationY: -1.5,
        propType: 'pot',
        greeting: 'Before assembly on the Citadel, visitors step down these bitumen-sealed stairs into clear bath water.',
        dialogueOptions: [
          {
            id: 'md-ba1',
            question: 'Why are there small brick rooms beside the Great Bath?',
            response: 'Those eight private rooms along the eastern aisle held drains and doorways positioned so people could bathe and change in privacy.',
            evidenceBasis: 'Eight drained bathing chambers excavated directly beside the Great Bath.',
          },
        ],
      },
      {
        id: 'md-drain-cleaner',
        gender: 'male',
        roleTitle: 'Street Drain Inspector',
        craftOrActivity: 'Lifting inspection slabs along First Street’s covered brick drain',
        animationState: 'Work',
        colorAccent: '#f59e0b',
        position: [7.1, 0, 1.5],
        rotationY: 1.4,
        propType: 'hoe',
        greeting: 'Removing these flat stone caps lets us scoop out silt so household wastewater flows smoothly into soak-pits.',
        dialogueOptions: [
          {
            id: 'md-dc1',
            question: 'Did every house connect to these street drains?',
            response: 'Most houses drained bathing floors and latrines through terracotta pipes straight into covered brick street channels fitted with silt traps.',
            evidenceBasis: 'Urban sanitation trenches documented throughout Mohenjo-daro Lower Town.',
          },
        ],
      },
      {
        id: 'md-river-porter',
        gender: 'male',
        roleTitle: 'Indus Boat Unloader',
        craftOrActivity: 'Hauling timber and grain sacks up the eastern Indus ghat steps',
        animationState: 'Walk',
        colorAccent: '#10b981',
        position: [33, 0, 2],
        waypoints: [
          [34, 0, 2],
          [24, 0, 12],
          [8, 0, 12],
          [24, 0, 12],
        ],
        speed: 2.35,
        propType: 'basket',
        greeting: 'Wooden barges bring cedar logs from the north and dates up the Indus straight to our eastern ghat!',
        dialogueOptions: [
          {
            id: 'md-rp1',
            question: 'What did boats carry up and down the Indus River?',
            response: 'Boats moved bulk wheat, barley, sesame oil, firewood, heavy cedar beams, and pottery between Punjab and Sindh.',
            evidenceBasis: 'Riverine distribution of identical pottery, Rohri flint, and cedar charcoal.',
          },
        ],
      },
      {
        id: 'md-potter-woman',
        gender: 'female',
        roleTitle: 'DK Potter (Woman)',
        craftOrActivity: 'Throwing red-slip storage amphorae on the courtyard wheel',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [-15.2, 0, 13.6],
        rotationY: -0.9,
        propType: 'pot',
        greeting: 'Every household courtyard stores cool drinking water in red-slipped clay jars fired right here in our kiln.',
        dialogueOptions: [
          {
            id: 'md-pt1',
            question: 'Why did potters move kilns into open lanes late in the city’s history?',
            response: 'In the Late Harappan levels, civic upkeep eased and potters built kilns directly inside formerly wide streets and courtyards.',
            evidenceBasis: 'Late-phase pottery kilns excavated atop earlier HR/DK street pavements.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'great-bath', label: 'Great Bath Citadel', cameraPosition: [4, 14, 4], targetPosition: [-11, 3, -6] },
      { id: 'drains', label: 'Drainage Avenue', cameraPosition: [14, 10, 18], targetPosition: [8, 1, 4] },
      { id: 'market', label: 'Lower Town Market', cameraPosition: [8, 11, 20], targetPosition: [8, 1, 9] },
      { id: 'river-ghat', label: 'Indus River Ghat', cameraPosition: [26, 12, 16], targetPosition: [44, 1, 0] }
    );
  } else if (settlement.id === 'harappa') {
    layoutSignature = 'harappa-moundF-granary-circles-cemetery';
    // Ancient Ravi River curving along NW
    createRiverOrSea(-54, -28, 20, 170, 0.24, true, true);

    // Mound AB Citadel & Mound F Terraces
    const terraceY = 1.9 * wallHeightScale;
    const moundF = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, terraceY, 20)), mudBrickMat);
    moundF.position.set(0, terraceY * 0.5, -10);
    moundF.receiveShadow = true;
    const moundFCoping = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28.4, 0.22, 20.4)), bakedBrickMat);
    moundFCoping.position.set(0, terraceY - 0.08, -10);
    rootGroup.add(moundF, moundFCoping);
    registerProtected(-14.6, 14.6, -20.6, 0.6, 'harappa-mound-f');

    // Outer Mound F retaining rim colliders (leaving ventilated aisles & working deck walkable)
    addCollider(-14.2, -12.8, -20, 0, 'harappa-mound-f-west');
    addCollider(12.8, 14.2, -20, 0, 'harappa-mound-f-east');
    addCollider(-14, 14, -20.2, -18.8, 'harappa-mound-f-north');

    // Great Hall ("Granary") — 2 rows of 6 parallel ventilated baked-brick blocks!
    [-16, -9].forEach((gz) => {
      for (let b = 0; b < 6; b++) {
        const bx = -10.5 + b * 4.2;
        const bay = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.0, 5.0)), bakedBrickMat);
        bay.position.set(bx, terraceY + 1.0, gz);
        bay.castShadow = true;
        bay.receiveShadow = true;
        const bayCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.38, 0.16, 5.18)), stoneMat);
        bayCap.position.set(bx, terraceY + 2.06, gz);
        rootGroup.add(bay, bayCap);
        addCollider(bx - 1.65, bx + 1.65, gz - 2.55, gz + 2.55, 'harappa-granary-bay');
      }
    });

    // 5 Concentric Circular Brick Grain-Pounding Working Platforms (Mound F iconic feature!)
    for (let c = 0; c < 5; c++) {
      const cx = -10 + c * 5.0;
      const cz = -3.2;
      const ring = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 1.85, 0.36, 20)), bakedBrickMat);
      ring.position.set(cx, terraceY + 0.18, cz);
      ring.receiveShadow = true;
      const mortarHole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 12)), darkWoodMat);
      mortarHole.position.set(cx, terraceY + 0.22, cz);
      const wheatPile = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.6, 0.38, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.9 }))
      );
      wheatPile.position.set(cx + 0.85, terraceY + 0.35, cz + 0.4);
      rootGroup.add(ring, mortarHole, wheatPile);
      addCollider(cx - 1.85, cx + 1.85, cz - 1.85, cz + 1.85, 'harappa-pounding-ring');
      addCollider(cx - 0.55, cx + 0.55, cz - 0.55, cz + 0.55, 'harappa-mortar-hole');
    }

    // Mound E Southern Fortified Gateway & Cart Road
    const roadEW = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(66, 6.2)), streetMat);
    roadEW.rotateX(-Math.PI / 2);
    roadEW.position.set(0, 0.02, 8);
    rootGroup.add(roadEW);
    const roadNS = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.5, 58)), streetMat);
    roadNS.rotateX(-Math.PI / 2);
    roadNS.position.set(-10, 0.022, 16);
    rootGroup.add(roadNS);

    // Mound E Perimeter Gatehouse around (-10, 5)
    [-14.5, -5.5].forEach((gx) => {
      const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.5, 3.2 * wallHeightScale, 1.8)), mudBrickMat);
      wall.position.set(gx, 1.6 * wallHeightScale, 4.5);
      wall.castShadow = true;
      rootGroup.add(wall);
      addCollider(gx - 3.3, gx + 3.3, 3.5, 5.5, 'mound-e-gate');
    });

    // Cemetery R-37 / H Edge on South-West
    for (let cm = 0; cm < 6; cm++) {
      const mx = -26 + (cm % 3) * 4.5;
      const mz = 22 + Math.floor(cm / 3) * 4.2;
      const grave = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), mudBrickMat);
      grave.scale.set(1.4, 0.45, 0.95);
      grave.position.set(mx, 0, mz);
      const urn = new THREE.Mesh(amphoraGeo, terracottaMat);
      urn.position.set(mx + 0.8, 0.25, mz + 0.7);
      rootGroup.add(grave, urn);
    }

    // 14 Harappa Lower Terrace Houses & Faience Workshops
    const harHouses: Array<[number, number, number, number, number, 'south' | 'north' | 'east' | 'west']> = [
      [11, 2, 5.6, 4.8, 2.9, 'south'],
      [18.5, 2, 5.2, 4.6, 2.7, 'south'],
      [25, 2, 5.0, 4.6, 2.6, 'west'],
      [11, 14, 5.8, 5.0, 3.0, 'north'],
      [18.5, 14, 5.4, 4.8, 2.8, 'north'],
      [25, 14, 5.0, 4.5, 2.6, 'north'],
      [-2, 15, 5.4, 4.8, 2.9, 'west'],
      [-2, 23, 5.8, 5.0, 3.0, 'west'],
      [11, 23, 5.6, 4.8, 2.8, 'north'],
      [18.5, 23, 5.2, 4.6, 2.7, 'west'],
      [-18, 13, 5.2, 4.6, 2.8, 'east'],
      [-18, -26, 5.4, 4.6, 2.7, 'south'],
      [4, -26, 5.6, 4.8, 2.9, 'south'],
      [14, -26, 5.2, 4.6, 2.7, 'south'],
    ];
    harHouses.slice(0, Math.round(harHouses.length * densityScale)).forEach(([x, z, w, d, h, door], i) => {
      createOpenHouse(x, z, w, d, h * wallHeightScale, door, { hasTerrace: i % 3 === 0 });
    });

    createWell(2, 11.5, bakedBrickMat);
    createWell(22, 8.0, bakedBrickMat);
    createKilnAndWheel(21, -8, 1);
    createField(28, -22, 16, 12, false);

    const harShopA = createMarketShop(4.5, 3.2, 0, awningTexC, 'grain_pottery', 'har-shop-grain');
    const harShopB = createMarketShop(-18.5, 19.5, Math.PI * 0.5, awningTexA, 'beads_cloth', 'har-shop-faience');

    [
      [-24, -10, 1.15],
      [28, 24, 1.2],
      [-2, 32, 1.05],
      [32, -4, 1.1],
    ].forEach(([tx, tz, sc]) => createTree(tx, tz, sc));

    // 3 Grain-Pounding Citizens on Mound F Circles!
    [
      { id: 'har-pounder-1', gender: 'female' as const, x: -10, role: 'Barley Pounder (Woman)' },
      { id: 'har-pounder-2', gender: 'female' as const, x: -5, role: 'Wheat Husker (Woman)' },
      { id: 'har-pounder-3', gender: 'male' as const, x: 5, role: 'Mound F Thresher' },
    ].forEach((p, idx) => {
      activityCharacters.push({
        id: p.id,
        gender: p.gender,
        roleTitle: p.role,
        craftOrActivity: 'Pounding harvested wheat and six-row barley on Mound F brick circles',
        animationState: 'Work',
        colorAccent: '#eab308',
        position: [p.x, terraceY, -1.0],
        rotationY: Math.PI,
        propType: 'hoe',
        greeting: 'We husk winter wheat and six-row barley inside these sunken wooden mortars while the Ravi wind blows off the chaff.',
        dialogueOptions: [
          {
            id: `har-gp-${idx}`,
            question: 'Why are these working circles paved in edge-set baked bricks?',
            response: 'Heavy wooden pestles pound grain all morning—setting bricks tightly on edge keeps the circular floor from breaking apart.',
            evidenceBasis: 'Mound F circular brick working floors with barley/wheat chaff traces excavated at Harappa.',
          },
        ],
      });
    });

    addTradePair(
      'har-trade-1',
      harShopA,
      {
        gender: 'female',
        roleTitle: 'Mound E Grain & Pottery Seller (Woman)',
        craft: 'Measuring barley bowls and stacked red jars at the main boulevard stall',
        greeting: 'Fresh barley meal from Mound F and sturdy jars from our kiln line every shelf on this counter.',
        dialogue: [
          {
            id: 'har-sh1',
            question: 'What foods are traded most here at Harappa?',
            response: 'Winter wheat, six-row barley, sesame, lentils, and cattle dairy move daily between Punjab farms and town workshops.',
            evidenceBasis: 'Harappa paleobotanical and faunal assemblages.',
          },
        ],
        color: '#f59e0b',
      },
      {
        gender: 'male',
        roleTitle: 'Gateway Porter',
        craft: 'Walking from the Mound E gateway to trade highland flint for barley bowls',
        greeting: 'Overland caravans just rolled through Mound E Gate—I am stopping at the stall for roasted barley.',
        dialogue: [
          {
            id: 'har-buy1',
            question: 'How busy was the Mound E gateway?',
            response: 'Deep cart ruts preserved near Harappa’s gates show ox-carts constantly rolling in with raw stone, timber, and grain.',
            evidenceBasis: 'Excavated wheel ruts and weight concentrations at Harappa gateways (HARP).',
          },
        ],
        color: '#38bdf8',
        approachPath: [
          [-10.0, 0, 8.0],
          [4.5, 0, 8.0],
        ],
        returnPath: [
          [4.5, 0, 8.0],
          [-10.0, 0, 8.0],
          [-10.0, 0, 18.0],
        ],
        goodColor: '#eab308',
        propType: 'basket',
      }
    );

    addTradePair(
      'har-trade-2',
      harShopB,
      {
        gender: 'female',
        roleTitle: 'Faience Ornament Trader (Woman)',
        craft: 'Selling glazed blue-green faience bangles and beads',
        greeting: 'Fired steatite and glazed faience gleam bright turquoise once pulled from the workshop furnace.',
        dialogue: [
          {
            id: 'har-sh2',
            question: 'How was faience made at Harappa?',
            response: 'Artisans crushed quartz sand with copper colorant and plant ash, firing miniature bangles and beads at high kiln heat.',
            evidenceBasis: 'Faience kilns and slag recovered in Harappa Mound E/ET craft quarters.',
          },
        ],
        color: '#06b6d4',
      },
      {
        gender: 'female',
        roleTitle: 'Cemetery R-37 Potter (Woman)',
        craft: 'Walking from her courtyard to trade clay vessels for faience beads',
        greeting: 'I fired twenty offering dishes today—now I am trading two pots for turquoise faience beads.',
        dialogue: [
          {
            id: 'har-buy2',
            question: 'Why are painted pots buried at Harappa’s cemeteries?',
            response: 'In Cemetery R-37 and later Cemetery H, families placed wheel-turned jars, bowls, and personal ornaments beside the deceased.',
            evidenceBasis: 'R-37 and Cemetery H funerary excavations at Harappa.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [-13.5, 0, 26.0],
          [-13.5, 0, 19.5],
        ],
        returnPath: [
          [-13.5, 0, 19.5],
          [-13.5, 0, 26.0],
        ],
        goodColor: '#14b8a6',
        propType: 'pot',
      }
    );

    activityCharacters.push(
      {
        id: 'har-thresher-m',
        gender: 'male',
        roleTitle: 'Mound F Grain Pounding Worker',
        craftOrActivity: 'Pounding barley inside brick circular platforms near the Granary',
        animationState: 'Work',
        colorAccent: '#d97706',
        position: [-8.4, terraceY, -12.5],
        rotationY: 0.6,
        propType: 'hoe',
        greeting: 'Barley and wheat chaff fly fast when crews pound grain across Mound F’s circular brick floors.',
        dialogueOptions: [
          {
            id: 'har-th1',
            question: 'What was found in the cracks of Harappa’s brick circles?',
            response: 'Paleobotanists recovered charred grains of wheat and husked barley wedged right between the central mortar hollows.',
            evidenceBasis: 'Circular brick working platforms excavated at Mound F, Harappa.',
          },
        ],
      },
      {
        id: 'har-water-woman',
        gender: 'female',
        roleTitle: 'Mound E Well Carrier (Woman)',
        craftOrActivity: 'Carrying water jars along the main north-south gate avenue',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-7.5, 0, 14.0],
        waypoints: [
          [-7.5, 0, 24.0],
          [-7.5, 0, 7.5],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Lining wells with curved wedge-bricks keeps groundwater sweet even through dry Punjab summers.',
        dialogueOptions: [
          {
            id: 'har-ww1',
            question: 'How did Harappa build deep circular wells?',
            response: 'Masons shaped specialized wedge bricks that lock tightly into rings, resisting earth pressure down into the water table.',
            evidenceBasis: 'Wedge-shaped well bricks documented at Harappa.',
          },
        ],
      },
      {
        id: 'har-carter-east',
        gender: 'male',
        roleTitle: 'Ravi River Boatman',
        craftOrActivity: 'Walking up from the Ravi bank toward the Mound F storehouse',
        animationState: 'Walk',
        colorAccent: '#14b8a6',
        position: [16.0, 0, 6.0],
        waypoints: [
          [28.0, 0, 6.0],
          [11.0, 0, 6.0],
        ],
        speed: 2.2,
        propType: 'basket',
        greeting: 'Flat-bottomed barges bring deodar beams from the foothills straight down the Ravi past Harappa.',
        dialogueOptions: [
          {
            id: 'har-rb1',
            question: 'Why was Harappa’s location beside the Ravi important?',
            response: 'Situated along an active Ravi channel, Harappa linked fertile Punjab plains with Himalayan timber and northern mineral routes.',
            evidenceBasis: 'Geomorphological & charcoal provenance studies at Harappa.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'harappa-granary', label: 'Mound F Circles & Hall', cameraPosition: [0, 14, 10], targetPosition: [0, 2.5, -9] },
      { id: 'mound-e-gate', label: 'Mound E Gateway', cameraPosition: [-12, 10, 18], targetPosition: [-10, 2, 5] },
      { id: 'cemetery-edge', label: 'Cemetery R-37 Edge', cameraPosition: [-22, 10, 34], targetPosition: [-22, 0.5, 24] }
    );
  } else if (settlement.id === 'dholavira') {
    layoutSignature = 'dholavira-stone-tripartite-reservoirs-signboard';
    // NO perennial river! Two seasonal rocky monsoon channels (Mansar North, Manhar South) with stone check-dams!
    [
      { z: -34, rot: 0.08, name: 'mansar-nullah' },
      { z: 34, rot: -0.06, name: 'manhar-nullah' },
    ].forEach((st) => {
      const ch = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(180, 9)), waterMat);
      ch.rotateX(-Math.PI / 2);
      ch.rotation.z = st.rot;
      ch.position.set(0, 0.05, st.z);
      waterMeshes.push(ch);
      const dam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 1.35, 11)), stoneMat);
      dam.position.set(-18, 0.68, st.z);
      dam.castShadow = true;
      rootGroup.add(ch, dam);
      registerProtected(-90, 90, st.z - 5.2, st.z + 5.2, st.name);
      addCollider(-20, -16, st.z - 5.6, st.z + 5.6, `${st.name}-dam`);
    });

    // Tripartite Limestone City: Citadel (Castle + Bailey) at (-14, -4)
    const citH = 2.6 * wallHeightScale;
    const citadelBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, citH, 20)), mudBrickMat);
    citadelBase.position.set(-14, citH * 0.5, -4);
    citadelBase.receiveShadow = true;
    const citadelTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.4, 0.24, 20.4)), stoneMat);
    citadelTrim.position.set(-14, citH - 0.1, -4);
    rootGroup.add(citadelBase, citadelTrim);
    registerProtected(-25.8, -2.2, -14.8, 6.8, 'dholavira-castle');

    const wallH = 3.8 * wallHeightScale;
    // Dressed limestone fortification rampart with stepped horizontal stone courses + corner bastions
    const eastWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, wallH, 20)), stoneMat);
    eastWall.position.set(-3.5, citH + wallH * 0.5, -4);
    const eastCourse1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 0.18, 20.2)), drainStoneMat);
    eastCourse1.position.set(-3.5, citH + wallH * 0.35, -4);
    const eastCourse2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.86, 0.2, 20.3)), stoneMat);
    eastCourse2.position.set(-3.5, citH + wallH - 0.15, -4);
    const northWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, wallH, 1.5)), stoneMat);
    northWall.position.set(-14, citH + wallH * 0.5, 5.5);
    const northCourse1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.2, 0.18, 1.78)), drainStoneMat);
    northCourse1.position.set(-14, citH + wallH * 0.35, 5.5);
    const northCourse2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.3, 0.2, 1.86)), stoneMat);
    northCourse2.position.set(-14, citH + wallH - 0.15, 5.5);
    eastWall.castShadow = true;
    northWall.castShadow = true;
    rootGroup.add(eastWall, eastCourse1, eastCourse2, northWall, northCourse1, northCourse2);
    [
      [-24.2, -13.2],
      [-3.8, -13.2],
      [-24.2, 5.2],
      [-3.8, 5.2],
    ].forEach(([bx, bz]) => {
      const bastion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, wallH * 1.08, 2.6)), stoneMat);
      bastion.position.set(bx, citH + wallH * 0.54, bz);
      bastion.castShadow = true;
      const bBelt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.9, 0.22, 2.9)), drainStoneMat);
      bBelt.position.set(bx, citH + wallH * 0.45, bz);
      const bCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.95, 0.22, 2.95)), stoneMat);
      bCap.position.set(bx, citH + wallH * 1.08, bz);
      rootGroup.add(bastion, bBelt, bCap);
    });
    // Perimeter colliders on Citadel walls (courtyard interior clear if climbed, roads outside unobstructed)
    addCollider(-4.4, -2.6, -14, 6.4, 'dholavira-castle-east-wall');
    addCollider(-25, -2.6, 4.6, 6.4, 'dholavira-castle-north-wall');
    addCollider(-25, -23.2, -14, 6.4, 'dholavira-castle-west-wall');
    addCollider(-25, -2.6, -14, -12.2, 'dholavira-castle-south-wall');

    // Famous 10-Sign White Gypsum Inscription Board mounted at North Gate!
    const signTex = trackTex(makeSignboardTexture());
    const signboard = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(5.6, 1.4, 0.35)),
      trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 }))
    );
    signboard.position.set(-6, citH + wallH + 0.55, 5.5);
    signboard.castShadow = true;
    rootGroup.add(signboard);

    // Ceremonial Ground ("Stadium") open terraced courtyard at (0, 8..16)
    const stadiumFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(18, 12)), streetMat);
    stadiumFloor.rotateX(-Math.PI / 2);
    stadiumFloor.position.set(1, 0.025, 11);
    rootGroup.add(stadiumFloor);
    registerOpenPlaza(-8.2, 10.2, 4.8, 17.2, 'dholavira-stadium');

    // 4 Massive Cascading Stepped Sandstone Water Reservoirs with real 4-sided stone courses & recessed clear basins!
    [
      { rx: 10, rz: -9, w: 14, d: 10 },
      { rx: 10, rz: -21, w: 12, d: 8 },
      { rx: 24, rz: -9, w: 11, d: 12 },
      { rx: -10, rz: 24, w: 15, d: 8 },
    ].forEach((res) => {
      const tankGroup = new THREE.Group();
      tankGroup.position.set(res.rx, 0, res.rz);

      const rimThick = 1.15;
      // Dark stone basin bed under translucent water
      const tankBed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(res.w - 0.6, 0.14, res.d - 0.6)), riverBedMat);
      tankBed.position.set(0, 0.1, 0);
      tankBed.receiveShadow = true;
      tankGroup.add(tankBed);

      // 4-sided dressed sandstone embankment walls + stepped coping stone course
      [
        { x: 0, z: -res.d * 0.5 + rimThick * 0.5, bw: res.w, bd: rimThick },
        { x: 0, z: res.d * 0.5 - rimThick * 0.5, bw: res.w, bd: rimThick },
        { x: -res.w * 0.5 + rimThick * 0.5, z: 0, bw: rimThick, bd: res.d - rimThick * 2 },
        { x: res.w * 0.5 - rimThick * 0.5, z: 0, bw: rimThick, bd: res.d - rimThick * 2 },
      ].forEach((rw) => {
        const bank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rw.bw, 1.35, rw.bd)), stoneMat);
        bank.position.set(rw.x, 0.68, rw.z);
        bank.castShadow = true;
        bank.receiveShadow = true;
        const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rw.bw + 0.18, 0.18, rw.bd + 0.18)), drainStoneMat);
        cap.position.set(rw.x, 1.42, rw.z);
        tankGroup.add(bank, cap);
      });

      const tankWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(res.w - rimThick * 2, res.d - rimThick * 2)), waterMat);
      tankWater.rotateX(-Math.PI / 2);
      tankWater.position.set(0, 1.16, 0);
      waterMeshes.push(tankWater);
      tankGroup.add(tankWater);

      for (let st = 0; st < 5; st++) {
        const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.2, 0.58)), stoneMat);
        step.position.set(-res.w * 0.34 + st * 0.36, 1.24 - st * 0.2, 0);
        tankGroup.add(step);
      }
      rootGroup.add(tankGroup);
      registerProtected(res.rx - res.w * 0.54, res.rx + res.w * 0.54, res.rz - res.d * 0.54, res.rz + res.d * 0.54, 'reservoir');
      addCollider(res.rx - res.w * 0.52, res.rx + res.w * 0.52, res.rz - res.d * 0.52, res.rz + res.d * 0.52, 'reservoir');
    });

    // Stone-lined Middle Town & Lower Town Avenues
    const mainStreet = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.5, 56)), streetMat);
    mainStreet.rotateX(-Math.PI / 2);
    mainStreet.position.set(18, 0.02, 10);
    const crossStreet = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(52, 5.5)), streetMat);
    crossStreet.rotateX(-Math.PI / 2);
    crossStreet.position.set(14, 0.022, 19);
    rootGroup.add(mainStreet, crossStreet);

    // 14 Dressed Limestone & Mud-Brick Middle/Lower Town Houses
    const dhoHouses: Array<[number, number, number, number, number, 'south' | 'north' | 'east' | 'west']> = [
      [11, 2, 5.4, 4.6, 2.9, 'east'],
      [25, 2, 5.2, 4.6, 2.8, 'west'],
      [25, 11, 5.6, 4.8, 3.0, 'west'],
      [11, 13, 5.0, 4.4, 2.7, 'south'],
      [11, 25, 5.6, 4.8, 2.9, 'north'],
      [25, 25, 5.4, 4.6, 2.8, 'north'],
      [33, 2, 5.0, 4.4, 2.6, 'west'],
      [33, 11, 5.2, 4.6, 2.7, 'west'],
      [33, 25, 5.0, 4.4, 2.6, 'north'],
      [3, 25, 5.2, 4.6, 2.7, 'north'],
      [-23, 12, 5.4, 4.8, 2.8, 'east'],
      [-23, 21, 5.0, 4.4, 2.6, 'east'],
      [11, -30, 5.4, 4.6, 2.7, 'south'],
      [24, -22, 5.2, 4.6, 2.7, 'south'],
    ];
    dhoHouses.slice(0, Math.round(dhoHouses.length * densityScale)).forEach(([x, z, w, d, h, door], i) => {
      createOpenHouse(x, z, w, d, h * wallHeightScale, door, {
        matOverride: i % 2 === 0 ? stoneMat : mudBrickMat,
        hasTerrace: i % 3 === 0,
      });
    });

    const dhoShopA = createMarketShop(12.2, 7.5, Math.PI * 0.5, awningTexB, 'shell_bangles', 'dho-shop-shell');
    const dhoShopB = createMarketShop(23.5, 17.0, 0, awningTexA, 'beads_cloth', 'dho-shop-agate');

    [
      [-28, -22, 1.0],
      [38, 18, 1.05],
      [4, -28, 0.95],
      [-26, 28, 1.0],
    ].forEach(([tx, tz, sc]) => createTree(tx, tz, sc));

    addTradePair(
      'dho-trade-1',
      dhoShopA,
      {
        gender: 'female',
        roleTitle: 'Kutch Shell & Stone Trader (Woman)',
        craft: 'Polishing marine conch bangles and agate beads beside the Ceremonial Ground',
        greeting: 'Boats crossing the Rann bring white marine shells and colorful Kutch agates straight to Dholavira’s Middle Town.',
        dialogue: [
          {
            id: 'dho-sh1',
            question: 'What did Dholavira craft and trade in arid Kutch?',
            response: 'Artisans carved marine shells, semi-precious agates, carnelian, and dressed stone beads for both Sindh cities and sea routes.',
            evidenceBasis: 'Bead-making workshops and shell debris excavated in Dholavira’s Middle and Lower Towns.',
          },
        ],
        color: '#06b6d4',
      },
      {
        gender: 'female',
        roleTitle: 'Reservoir Water Carrier (Woman)',
        craft: 'Walking from the Eastern Reservoir to trade fresh drinking water for shell bangles',
        greeting: 'Rain filled our stepped stone tank deep this season—I am picking up shell bangles on my walk home.',
        dialogue: [
          {
            id: 'dho-buy1',
            question: 'How clean was water inside Dholavira’s reservoirs?',
            response: 'Stone inlet channels passed storm runoff through settling basins first so heavy silt sank before reaching the main stepped tanks.',
            evidenceBasis: 'Silt-trap check dams and rock-cut water channels excavated at Dholavira.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [18.0, 0, -2.0],
          [18.0, 0, 7.5],
        ],
        returnPath: [
          [18.0, 0, 7.5],
          [18.0, 0, 19.0],
          [11.0, 0, 21.5],
        ],
        goodColor: '#f8fafc',
        propType: 'pot',
      }
    );

    addTradePair(
      'dho-trade-2',
      dhoShopB,
      {
        gender: 'male',
        roleTitle: 'Quarry Stone & Grain Merchant',
        craft: 'Trading barley sacks, limestone pestles, and copper chisels',
        greeting: 'Dressed limestone blocks built our Citadel ramparts while grain stores kept Kutch caravans fed.',
        dialogue: [
          {
            id: 'dho-sh2',
            question: 'How did builders cut hard Kutch stone so accurately?',
            response: 'Quarriers used heavy bronze chisels, stone hammers, and fine sand abrasives to smooth limestone pillar drums and blocks.',
            evidenceBasis: 'Polished limestone pillar segments and bronze tools recovered at Dholavira.',
          },
        ],
        color: '#f59e0b',
      },
      {
        gender: 'male',
        roleTitle: 'Lower Town Artisan',
        craft: 'Walking along the south street to buy bronze stoneworking tools',
        greeting: 'I need a heavier bronze chisel for the North Gate masonry—copper traders always camp on this street.',
        dialogue: [
          {
            id: 'dho-buy2',
            question: 'Why did Dholavira use three fortified tiers?',
            response: 'Dholavira divided space into Castle & Bailey (Citadel), Middle Town, and Lower Town—each framed by thick stone-and-mud walls.',
            evidenceBasis: 'Tripartite city survey documented by ASI excavations (R.S. Bisht).',
          },
        ],
        color: '#38bdf8',
        approachPath: [
          [32.0, 0, 19.5],
          [23.5, 0, 19.5],
        ],
        returnPath: [
          [23.5, 0, 19.5],
          [18.0, 0, 19.5],
          [18.0, 0, 5.0],
        ],
        goodColor: '#b45309',
        propType: 'bead',
      }
    );

    activityCharacters.push(
      {
        id: 'dho-dam-keeper',
        gender: 'male',
        roleTitle: 'Manhar Check-Dam Engineer',
        craftOrActivity: 'Inspecting stepped stone walls on the Eastern Reservoir',
        animationState: 'Work',
        colorAccent: '#0ea5e9',
        position: [4.2, 0.2, -9.0],
        rotationY: 1.4,
        propType: 'hoe',
        greeting: 'Every monsoon shower fills our check-dams and cascades through sixteen rock-cut tanks around Dholavira.',
        dialogueOptions: [
          {
            id: 'dho-eng1',
            question: 'How long did Dholavira maintain its reservoirs?',
            response: 'Residents kept clearing silt and reinforcing reservoir walls for centuries until severe droughts forced contraction in Stage VI.',
            evidenceBasis: 'Multi-stage hydraulic repairs uncovered across Dholavira Stage III–VI.',
          },
        ],
      },
      {
        id: 'dho-sign-mason',
        gender: 'female',
        roleTitle: 'North Gate Pillar Polisher (Woman)',
        craftOrActivity: 'Smoothing white gypsum paste beside the Citadel North Gate',
        animationState: 'Work',
        colorAccent: '#fb923c',
        position: [-6.0, 0, 7.8],
        rotationY: 3.1,
        propType: 'bead',
        greeting: 'Ten sparkling white gypsum signs gleam high over the North Gate—travelers spot them from across the Ceremonial Ground.',
        dialogueOptions: [
          {
            id: 'dho-sg1',
            question: 'How big are the signs on the Dholavira signboard?',
            response: 'Each of the ten characters measures roughly 37 cm high, inlaid carefully with crystalline white gypsum paste—yet nobody can translate them today.',
            evidenceBasis: 'Excavated 10-sign inscription fragments at Dholavira North Gate.',
          },
        ],
      }
    );

    activityCharacters.push(
      {
        id: 'dho-water-w1',
        gender: 'female',
        roleTitle: 'Reservoir Water Carrier (Woman)',
        craftOrActivity: 'Carrying copper-rimmed water jars across the Middle Town street',
        animationState: 'Walk',
        colorAccent: '#06b6d4',
        position: [17.0, 0, 10.0],
        waypoints: [
          [17.0, 0, 18.0],
          [17.0, 0, -4.0],
        ],
        speed: 2.1,
        propType: 'pot',
        greeting: 'Every household draws drinking water from the stone tanks—even in dusty Kutch summers, the lower basin stays cool.',
        dialogueOptions: [
          {
            id: 'dho-ww1',
            question: 'What fraction of Dholavira was devoted to water storage?',
            response: 'Roughly one-third of the walled area of Dholavira consists of interconnected rock-cut and masonry water reservoirs.',
            evidenceBasis: 'Hydraulic mapping of Dholavira reservoirs by R.S. Bisht (ASI).',
          },
        ],
      },
      {
        id: 'dho-plaza-walker',
        gender: 'male',
        roleTitle: 'Ceremonial Plaza Herald',
        craftOrActivity: 'Walking across the open Ceremonial Ground below the Castle',
        animationState: 'Walk',
        colorAccent: '#f59e0b',
        position: [-2.0, 0, 12.0],
        waypoints: [
          [-6.0, 0, 12.0],
          [8.0, 0, 12.0],
        ],
        speed: 2.0,
        propType: 'scroll',
        greeting: 'Hundreds of citizens can gather on this level plaza below the gleaming Castle gateway and white inscription.',
        dialogueOptions: [
          {
            id: 'dho-ph1',
            question: 'What was the Ceremonial Ground at Dholavira used for?',
            response: 'Archaeologists found an open, leveled stadium-like ground lined with tiered seating between the Castle and Middle Town.',
            evidenceBasis: 'Dholavira Stadium / Ceremonial Ground excavations.',
          },
        ],
      },
      {
        id: 'dho-quarry-man',
        gender: 'male',
        roleTitle: 'Limestone Pillar Carver',
        craftOrActivity: 'Chiseling circular pillar bases near the Bailey rampart',
        animationState: 'Work',
        colorAccent: '#a8a29e',
        position: [-14.0, 0, 10.0],
        rotationY: 0.7,
        propType: 'hoe',
        greeting: 'Fine sandstone and Khadir limestone let our builders polish column bases smooth without needing river clay bricks everywhere.',
        dialogueOptions: [
          {
            id: 'dho-qm1',
            question: 'Why does Dholavira have so much stone compared to Sindh cities?',
            response: 'Sitting on rocky Khadir Island in the Rann of Kutch, Dholavira had abundant local sandstone and limestone right beneath the city.',
            evidenceBasis: 'Turned stone column bases and dressed masonry at Dholavira.',
          },
        ],
      },
      {
        id: 'dho-shell-w2',
        gender: 'female',
        roleTitle: 'Middle Town Bangle Artisan (Woman)',
        craftOrActivity: 'Walking with coiled conch bangles toward the market lane',
        animationState: 'Walk',
        colorAccent: '#ec4899',
        position: [12.0, 0, 6.0],
        waypoints: [
          [6.0, 0, 12.0],
          [16.0, 0, 14.0],
        ],
        speed: 1.9,
        propType: 'bead',
        greeting: 'Shell collectors wading the salty marshes around Khadir bring plump conch shells right into Middle Town workshops.',
        dialogueOptions: [
          {
            id: 'dho-sw1',
            question: 'Was Kutch an island during Mature Harappan times?',
            response: 'Geoarchaeological data indicates higher marine backwaters turned Kutch settlements into coastal hubs accessible by boats.',
            evidenceBasis: 'Rann of Kutch paleoshoreline & shell-working finds at Dholavira.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'dho-reservoirs', label: 'Twin Stone Reservoirs', cameraPosition: [22, 15, 6], targetPosition: [14, 1, -11] },
      { id: 'dho-signboard', label: 'North Gate Signboard', cameraPosition: [-4, 12, 16], targetPosition: [-6, 5, 5] },
      { id: 'dho-ceremonial', label: 'Ceremonial Plaza', cameraPosition: [2, 12, 24], targetPosition: [2, 1, 11] }
    );
  } else if (settlement.id === 'lothal') {
    layoutSignature = 'lothal-dockyard-warehouse-beadfactory';
    // Sabarmati-Bhogavo coastal estuary on East (x = +32..+60) connecting directly into Dock Basin!
    createRiverOrSea(46, 0, 28, 230, 0, true, false);

    // Massive Rectangular Baked-Brick Basin / Dockyard centered around [12.5, 0, -2]
    const basinOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.5, 1.55, 23.0)), bakedBrickMat);
    basinOuter.position.set(12.5, 0.77, -2);
    const basinCoping = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.9, 0.16, 23.4)), stoneMat);
    basinCoping.position.set(12.5, 1.56, -2);
    const basinWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.4, 0.25, 19.8)), waterMat);
    basinWater.position.set(12.5, 1.44, -2);
    waterMeshes.push(basinWater);
    // Spillway lock channel connecting Dock Basin to Eastern Estuary!
    const canal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14, 1.2, 4.0)), bakedBrickMat);
    canal.position.set(26, 0.6, -2);
    const canalWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(14, 2.4)), waterMat);
    canalWater.rotateX(-Math.PI / 2);
    canalWater.position.set(26, 1.22, -2);
    waterMeshes.push(canalWater);
    rootGroup.add(basinOuter, basinCoping, basinWater, canal, canalWater);
    // Perforated stone mooring bollards along West Dock Quay
    [-9, -2, 5].forEach((mz) => {
      const bollard = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.55, 10)), stoneMat);
      bollard.position.set(5.3, 1.82, mz);
      bollard.castShadow = true;
      rootGroup.add(bollard);
    });
    registerProtected(4.2, 20.8, -14.0, 10.0, 'lothal-dock-basin');
    registerProtected(19.0, 33.5, -4.5, 0.5, 'lothal-canal');
    addCollider(4.5, 20.5, -13.8, 9.8, 'lothal-dock-basin');
    addCollider(19.0, 33.0, -4.2, 0.2, 'lothal-canal');

    // Boats inside the Dockyard!
    [-6.5, 2.5].forEach((bz, bi) => {
      const dockBoat = new THREE.Group();
      dockBoat.position.set(12.5 + (bi === 0 ? -1.5 : 1.5), 1.48, bz);
      dockBoat.rotation.y = Math.PI * 0.5;
      const hull = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.55, 3.2, 6, 10)), darkWoodMat);
      hull.rotation.z = Math.PI / 2;
      hull.scale.set(0.55, 1.0, 1.3);
      const crate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.55, 0.85)), terracottaMat);
      crate.position.y = 0.42;
      dockBoat.add(hull, crate);
      boatsAndCarts.push(dockBoat);
      rootGroup.add(dockBoat);
    });

    // Raised Acropolis & 16/64-Block Warehouse Plinths at [-8, 0, -5]
    const acroY = 2.0 * wallHeightScale;
    const acro = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14, acroY, 13)), mudBrickMat);
    acro.position.set(-8, acroY * 0.5, -5);
    const acroCoping = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.3, 0.2, 13.3)), bakedBrickMat);
    acroCoping.position.set(-8, acroY - 0.08, -5);
    rootGroup.add(acro, acroCoping);
    registerProtected(-15.5, -0.5, -12.0, 2.0, 'lothal-acropolis');
    addCollider(-15, -1, -11.5, 1.5, 'lothal-acropolis');

    for (let bx = 0; bx < 4; bx++) {
      for (let bz = 0; bz < 4; bz++) {
        const blk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.85, 1.6)), bakedBrickMat);
        blk.position.set(-11 + bx * 2.1, acroY + 0.42, -8 + bz * 2.1);
        blk.castShadow = true;
        rootGroup.add(blk);
      }
    }

    // Main Town Streets running along Dock Quay & Bead Quarter
    const quayRoad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.2, 64)), streetMat);
    quayRoad.rotateX(-Math.PI / 2);
    quayRoad.position.set(1.5, 0.02, 4);
    const beadLane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(46, 5.5)), streetMat);
    beadLane.rotateX(-Math.PI / 2);
    beadLane.position.set(-8, 0.022, 13);
    rootGroup.add(quayRoad, beadLane);

    // 11 Lower Town Houses & Lapidary Bead Factory Workshops
    const lotHouses: Array<[number, number, number, number, number, 'south' | 'north' | 'east' | 'west']> = [
      [-10, 6.5, 6.4, 4.8, 2.8, 'south'], // Bead Factory compound near [-7, 6]
      [-18, 6.5, 5.4, 4.6, 2.7, 'south'],
      [-10, 19.5, 5.6, 4.8, 2.8, 'north'],
      [-18, 19.5, 5.2, 4.6, 2.7, 'north'],
      [-26, 6.5, 5.2, 4.6, 2.7, 'east'],
      [-26, 19.5, 5.4, 4.6, 2.7, 'north'],
      [10, 19.5, 5.4, 4.8, 2.8, 'north'],
      [18, 19.5, 5.2, 4.6, 2.7, 'north'],
      [-10, -17.5, 5.6, 4.6, 2.8, 'south'],
      [-18, -17.5, 5.2, 4.6, 2.7, 'south'],
      [10, -21.5, 5.4, 4.6, 2.7, 'south'],
    ];
    lotHouses.slice(0, Math.round(lotHouses.length * densityScale)).forEach(([x, z, w, d, h, door], i) => {
      createOpenHouse(x, z, w, d, h * wallHeightScale, door, { hasTerrace: i % 2 === 0 });
    });

    createKilnAndWheel(-5.5, 4.2, 1); // Carnelian bead roasting furnace & craft yard near [-7, 6]
    createWell(-2.0, -15.5, bakedBrickMat);
    createField(-26, -12, 12, 10, false);

    const lotShopA = createMarketShop(2.8, 15.5, Math.PI, awningTexA, 'beads_cloth', 'lot-shop-carnelian');
    const lotShopB = createMarketShop(-2.2, 4.5, Math.PI * 0.5, awningTexB, 'maritime_goods', 'lot-shop-port');

    addTradePair(
      'lot-trade-1',
      lotShopA,
      {
        gender: 'female',
        roleTitle: 'Carnelian Bead Merchant (Woman)',
        craft: 'Stringing fiery red carnelian beads and etched agate stones at the bead lane stall',
        greeting: 'Over eight hundred red carnelian beads left our Lothal roasting pots this season—each bored fine enough for long necklaces!',
        dialogue: [
          {
            id: 'lot-sh1',
            question: 'How do pale Gujarat stones turn deep red here at Lothal?',
            response: 'Lapidaries pack yellow-brown agate pebbles inside clay pots buried in glowing embers—slow heat oxidizes the iron inside into vivid crimson.',
            evidenceBasis: 'Lothal bead factory roasting furnace and jars filled with heat-treated carnelian.',
          },
        ],
        color: '#fb7185',
      },
      {
        gender: 'male',
        roleTitle: 'Gulf Ship Provisioner',
        craft: 'Walking from the dock quay to buy sealed carnelian crates for sea export',
        greeting: 'Our boat leaves the estuary on high tide—I need sealed jars of etched carnelian beads ready before dusk.',
        dialogue: [
          {
            id: 'lot-buy1',
            question: 'How were trade goods protected on boats leaving Lothal?',
            response: 'Packers wrapped baskets in reed mats and woven cloth, tied them with cord, and pressed damp clay sealings stamped with seals onto the knots.',
            evidenceBasis: '65 fire-baked clay sealings preserving cloth/reed impressions inside Lothal’s warehouse.',
          },
        ],
        color: '#0ea5e9',
        approachPath: [
          [1.5, 0, -2.0],
          [1.5, 0, 12.2],
        ],
        returnPath: [
          [1.5, 0, 12.2],
          [1.5, 0, -2.0],
        ],
        goodColor: '#dc2626',
        propType: 'bead',
      }
    );

    addTradePair(
      'lot-trade-2',
      lotShopB,
      {
        gender: 'female',
        roleTitle: 'Quayside Copper & Shell Trader (Woman)',
        craft: 'Selling bronze fish-hooks, conch spoons, and stamped packages beside the quay',
        greeting: 'Fishermen and carpenters stop right along the dock quay for bronze hooks, shell ladles, and sesame oil.',
        dialogue: [
          {
            id: 'lot-sh2',
            question: 'What proof links Lothal to trade across the Arabian Sea?',
            response: 'A circular Persian Gulf–style "Dilmun" seal turned up right at Lothal alongside ivory rods and etched carnelian prized in Mesopotamia.',
            evidenceBasis: 'Excavated Persian Gulf seal and imported bronze objects at Lothal.',
          },
        ],
        color: '#14b8a6',
      },
      {
        gender: 'female',
        roleTitle: 'Estuary Basket Maker (Woman)',
        craft: 'Carrying woven shipping baskets to trade at the quayside counter',
        greeting: 'Warehouse clerks need stout reed baskets to pack clay sealings—I trade them here for bronze needles.',
        dialogue: [
          {
            id: 'lot-buy2',
            question: 'Did boats actually dock inside the great brick basin?',
            response: 'Archaeologists still debate that! One view sees a tidal dockyard filled through the estuary inlet; another argues it stored clean freshwater.',
            evidenceBasis: 'Debate between S.R. Rao (dockyard) and hydrological reservoir models.',
          },
        ],
        color: '#f59e0b',
        approachPath: [
          [-10.0, 0, 13.0],
          [1.5, 0, 13.0],
          [1.5, 0, 4.5],
        ],
        returnPath: [
          [1.5, 0, 4.5],
          [1.5, 0, 13.0],
          [-10.0, 0, 13.0],
        ],
        goodColor: '#d97706',
        propType: 'basket',
      }
    );

    activityCharacters.push(
      {
        id: 'lot-boat-loader',
        gender: 'male',
        roleTitle: 'Basin Quay Loader',
        craftOrActivity: 'Checking cargo ropes and mooring stones along the baked-brick basin edge',
        animationState: 'Work',
        colorAccent: '#38bdf8',
        position: [3.8, 0, -3.5],
        rotationY: 1.5,
        propType: 'basket',
        greeting: 'Look at that tall baked-brick basin wall and spillway gate—some call it our boat dock while farmers rely on its fresh water!',
        dialogueOptions: [
          {
            id: 'lot-bl1',
            question: 'Why are circular stones with holes found near the Lothal basin?',
            response: 'Excavators found perforated stone discs near the basin walls, interpreted by dockyard supporters as mooring anchors for vessels.',
            evidenceBasis: 'Perforated stone objects documented near the Lothal basin wall.',
          },
        ],
      },
      {
        id: 'lot-bead-driller',
        gender: 'female',
        roleTitle: 'Lapidary Micro-Driller (Woman)',
        craftOrActivity: 'Boring carnelian beads with fine stone drills in the factory courtyard',
        animationState: 'Work',
        colorAccent: '#e11d48',
        position: [-7.5, 0, 9.2],
        rotationY: 0.3,
        propType: 'bead',
        greeting: 'It takes days of patient bow-drilling with hard green stone bits to bore straight through one red carnelian cylinder.',
        dialogueOptions: [
          {
            id: 'lot-bd1',
            question: 'Why did beads never shatter while drilling?',
            response: 'We drip water and fine abrasive grit constantly onto the tip and switch drills partway from each end so both holes meet cleanly in the middle.',
            evidenceBasis: 'Broken bead blanks showing bi-polar drilling marks excavated at Lothal.',
          },
        ],
      }
    );

    activityCharacters.push(
      {
        id: 'lot-quay-w',
        gender: 'female',
        roleTitle: 'Estuary Salt & Fish Carrier (Woman)',
        craftOrActivity: 'Walking along the Lower Town dockside quay with a woven basket',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [2.0, 0, 12.5],
        waypoints: [
          [-2.0, 0, 12.5],
          [5.0, 0, 8.0],
        ],
        speed: 2.1,
        propType: 'basket',
        greeting: 'Boats coming in off the Gulf of Khambhat bring dried fish, shell, and copper ingots right up to Lothal’s east wall.',
        dialogueOptions: [
          {
            id: 'lot-qw1',
            question: 'What kind of seals connected Lothal to the Persian Gulf?',
            response: 'Excavators uncovered a distinctive round Dilmun-style Gulf seal at Lothal alongside classic square Indus steatite seals.',
            evidenceBasis: 'Persian Gulf button/Dilmun seal discovered at Lothal (S.R. Rao).',
          },
        ],
      },
      {
        id: 'lot-kiln-tender',
        gender: 'male',
        roleTitle: 'Carnelian Heating Kiln Stoker',
        craftOrActivity: 'Roasting pale chalcedony pebbles slowly until they turn fiery red',
        animationState: 'Work',
        colorAccent: '#f97316',
        position: [-4.0, 0, 10.5],
        rotationY: -1.1,
        propType: 'hoe',
        greeting: 'Raw agate starts dull brownish-yellow—gentle baking over rice husk and dung fires turns it deep crimson carnelian.',
        dialogueOptions: [
          {
            id: 'lot-kt1',
            question: 'Did lapidaries heat stone before chipping beads?',
            response: 'Yes—controlled low-temperature heating both deepened iron-oxide color to bright red and made stone easier to flake cleanly.',
            evidenceBasis: 'Circular bead-baking furnace & half-baked nodules excavated at Lothal.',
          },
        ],
      },
      {
        id: 'lot-clerk-m',
        gender: 'male',
        roleTitle: 'Warehouse Clay Sealing Clerk',
        craftOrActivity: 'Checking baked clay jar sealings along the central street',
        animationState: 'Walk',
        colorAccent: '#eab308',
        position: [-0.5, 0, -2.0],
        waypoints: [
          [-0.5, 0, -10.0],
          [-0.5, 0, 10.0],
        ],
        speed: 2.0,
        propType: 'scroll',
        greeting: 'Over sixty terracotta sealings tumbled into the burnt warehouse ash—preserving reed mat and cord marks on their backs.',
        dialogueOptions: [
          {
            id: 'lot-cm1',
            question: 'How did clay sealings protect trade bundles?',
            response: 'Merchants pressed wet clay lumps over knotted cords sealing bales, then stamped them with carved steatite seals as tamper proof.',
            evidenceBasis: '65+ burnt clay sealings recovered inside Lothal Acropolis warehouse.',
          },
        ],
      },
      {
        id: 'lot-weaver-w',
        gender: 'female',
        roleTitle: 'Acropolis Dyer & Spinner (Woman)',
        craftOrActivity: 'Carrying dyed yarn bundles toward the Lower Town houses',
        animationState: 'Walk',
        colorAccent: '#a855f7',
        position: [1.0, 0, -10.0],
        waypoints: [
          [1.0, 0, -2.0],
          [-2.0, 0, 6.0],
        ],
        speed: 1.9,
        propType: 'pot',
        greeting: 'Cotton bales packed near the warehouse wait for fair winds down the Sabarmati toward coastal ports.',
        dialogueOptions: [
          {
            id: 'lot-ww1',
            question: 'Did Gujarat Indus towns grow both cotton and rice?',
            response: 'Plant impressions and phytoliths from Lothal and Rangpur show cultivation of drought-hardy millets, barley, cotton, and local rice husks.',
            evidenceBasis: 'Rice-husk impressions on terracotta & archaeobotanical finds at Lothal.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'lothal-dock', label: 'Dock / Brick Basin', cameraPosition: [26, 15, 8], targetPosition: [12.5, 1, -2] },
      { id: 'lothal-warehouse', label: 'Acropolis Warehouse', cameraPosition: [-16, 11, 6], targetPosition: [-8, 3, -5] },
      { id: 'lothal-beads', label: 'Bead Factory', cameraPosition: [-15, 9, 16], targetPosition: [-8, 1, 7] }
    );
  } else if (settlement.id === 'kalibangan') {
    layoutSignature = 'kalibangan-crisscross-field-7altars-mudbrick';
    // Ancient Ghaggar seasonal channel NW
    createRiverOrSea(-40, -34, 15, 190, 0.38, true, false);

    // Bipartite Parallelogram Mud-Brick City: Citadel West + Lower Town Grid East
    const citH = 2.0 * wallHeightScale;
    const citBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, citH, 22)), mudBrickMat);
    citBase.position.set(-10, citH * 0.5, -5);
    const citCoping = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.4, 0.2, 22.4)), bakedBrickMat);
    citCoping.position.set(-10, citH - 0.08, -5);
    rootGroup.add(citBase, citCoping);
    registerProtected(-18.6, -1.4, -16.6, 6.6, 'kalibangan-citadel');

    // Perimeter citadel walls + 7-altar plinth colliders (leaving attendant's eastern platform lane clear!)
    addCollider(-18.2, -16.4, -16, 6, 'kalibangan-citadel-west');
    addCollider(-18, -2, -16.2, -14.4, 'kalibangan-citadel-north');
    addCollider(-18, -2, 4.4, 6.2, 'kalibangan-citadel-south');
    addCollider(-3.0, -1.8, -16, 6, 'kalibangan-citadel-east-ledge');
    addCollider(-7.9, -4.1, -12.5, 2.5, 'kalibangan-altars');

    // Row of 7 Rectangular Clay-Lined Fire Altars on Citadel Platform around [-6, 2.5, -5]!
    const altarPlat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.55, 14.5)), mudBrickMat);
    altarPlat.position.set(-6, citH + 0.28, -5);
    rootGroup.add(altarPlat);
    for (let a = 0; a < 7; a++) {
      const az = -10.5 + a * 1.85;
      const pit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.45, 1.15)), bakedBrickMat);
      pit.position.set(-6, citH + 0.72, az);
      const ember = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.28, 8, 6)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 1.7 }))
      );
      ember.position.set(-6, citH + 0.96, az);
      const stele = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 0.65, 8)), terracottaMat);
      stele.position.set(-5.6, citH + 1.05, az);
      rootGroup.add(pit, ember, stele);
    }

    // Lower Town Cardinally Gridded Mud-Brick Streets
    const mainNS = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.2, 54)), streetMat);
    mainNS.rotateX(-Math.PI / 2);
    mainNS.position.set(2.5, 0.02, -3);
    const crossEW = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(42, 5.2)), streetMat);
    crossEW.rotateX(-Math.PI / 2);
    crossEW.position.set(11, 0.022, -4);
    rootGroup.add(mainNS, crossEW);

    // 12 Mud-Brick Lower Town Dwellings (distinct sun-dried mud-brick material!)
    const kalHouses: Array<[number, number, number, number, number, 'south' | 'north' | 'east' | 'west']> = [
      [10, -11, 5.6, 4.8, 2.7, 'south'],
      [18, -11, 5.2, 4.6, 2.6, 'south'],
      [25, -11, 5.0, 4.6, 2.5, 'south'],
      [10, 2, 5.4, 4.8, 2.8, 'north'],
      [18, 2, 5.0, 4.4, 2.6, 'north'],
      [25, 2, 5.0, 4.4, 2.5, 'north'],
      [10, -19, 5.2, 4.6, 2.6, 'south'],
      [18, -19, 5.0, 4.4, 2.5, 'south'],
      [-6, 13, 5.4, 4.6, 2.6, 'east'],
      [-14, 13, 5.0, 4.4, 2.5, 'east'],
      [-6, 21, 5.2, 4.6, 2.6, 'east'],
      [-23, -8, 5.0, 4.4, 2.5, 'east'],
    ];
    kalHouses.slice(0, Math.round(kalHouses.length * densityScale)).forEach(([x, z, w, d, h, door]) => {
      createOpenHouse(x, z, w, d, h * wallHeightScale, door, { matOverride: mudBrickMat });
    });

    // World's Earliest Criss-Cross Ploughed Agricultural Field outside southern rampart at [12, 0, 14]!
    createField(14, 15, 22, 15, true, '#84cc16');

    createWell(-2.5, -13, bakedBrickMat);
    createKilnAndWheel(-22, 6, 1);

    const kalShopA = createMarketShop(2.5, 4.5, Math.PI * 0.5, awningTexC, 'grain_pottery', 'kal-shop-mustard');
    const kalShopB = createMarketShop(15.5, -1.2, 0, awningTexA, 'beads_cloth', 'kal-shop-bangles');

    addTradePair(
      'kal-trade-1',
      kalShopA,
      {
        gender: 'female',
        roleTitle: 'Chickpea & Mustard Stall Seller (Woman)',
        craft: 'Selling mustard seeds, chickpea sacks, and clay pots along the main street',
        greeting: 'Two harvests grow together in our southern criss-cross field—chickpea low in narrow rows, tall mustard in the wide lanes!',
        dialogue: [
          {
            id: 'kal-sh1',
            question: 'What crops grow in Kalibangan’s ploughed field?',
            response: 'Farmers sow quick low-growing chickpeas along the tight north-south furrows and tall mustard plants along the wide east-west tracks.',
            evidenceBasis: 'Excavated dual-spacing plough furrows (~30 cm × ~1.9 m) preserved in Trench KLB-3.',
          },
        ],
        color: '#10b981',
      },
      {
        gender: 'female',
        roleTitle: 'Ghaggar Plough Harvester (Woman)',
        craft: 'Walking from the ploughed field to trade fresh mustard stalks at the stall',
        greeting: 'I harvested mustard bundles along the wide furrows this morning and brought them up to trade for copper knives.',
        dialogue: [
          {
            id: 'kal-buy1',
            question: 'Why did Kalibangan build homes mostly of mud brick?',
            response: 'Along the semi-arid Ghaggar margin, baked bricks were reserved carefully for wells, bathing floors, and drains while homes rose in sun-dried mud brick.',
            evidenceBasis: 'Kalibangan Period II architectural surveys contrasting with flooded Sindh towns.',
          },
        ],
        color: '#84cc16',
        approachPath: [
          [7.5, 0, 8.5],
          [5.0, 0, 4.5],
        ],
        returnPath: [
          [5.0, 0, 4.5],
          [7.5, 0, 8.5],
          [11.0, 0, 12.0],
        ],
        goodColor: '#eab308',
        propType: 'basket',
      }
    );

    addTradePair(
      'kal-trade-2',
      kalShopB,
      {
        gender: 'male',
        roleTitle: 'Copper & Bangle Trader',
        craft: 'Displaying copper bull figurines and shell bangles',
        greeting: 'Caravans crossing northern Rajasthan bring Aravalli copper rods right to Kalibangan’s Lower Town stalls.',
        dialogue: [
          {
            id: 'kal-sh2',
            question: 'Where did Kalibangan acquire copper tools?',
            response: 'Nearby Khetri copper mines in Rajasthan supplied smiths along the Ghaggar valley with copper blades, chisels, and pins.',
            evidenceBasis: 'High copper tool counts and Aravalli ore signatures.',
          },
        ],
        color: '#f59e0b',
      },
      {
        gender: 'male',
        roleTitle: 'Lower Town Builder',
        craft: 'Walking down the cross-street to trade pots for copper chisels',
        greeting: 'I am picking up copper chisels from the stall to trim our courtyard drain slabs.',
        dialogue: [
          {
            id: 'kal-buy2',
            question: 'Did Kalibangan have street drains like Mohenjo-daro?',
            response: 'Kalibangan used baked bricks and hollowed wooden troughs mainly for house soak-jars and short bathing drains rather than citywide street sewers.',
            evidenceBasis: 'Lower Town soak-pit jars and selective baked-brick drains excavated at Kalibangan.',
          },
        ],
        color: '#38bdf8',
        approachPath: [
          [10.0, 0, -4.0],
          [15.5, 0, -4.0],
        ],
        returnPath: [
          [15.5, 0, -4.0],
          [10.0, 0, -4.0],
        ],
        goodColor: '#b45309',
        propType: 'pot',
      }
    );

    // Criss-cross Field Farmers & Citadel Altar Attendant
    [
      { x: 9.5, z: 13.5, g: 'male' as const, r: 'Ox-Plough Driver' },
      { x: 16.5, z: 16.5, g: 'female' as const, r: 'Furrow Sower (Woman)' },
    ].forEach((f, i) => {
      activityCharacters.push({
        id: `kal-field-worker-${i}`,
        gender: f.g,
        roleTitle: f.r,
        craftOrActivity: 'Cultivating perpendicular double-crop furrows in the southern field',
        animationState: 'Work',
        colorAccent: '#22c55e',
        position: [f.x, 0.2, f.z],
        rotationY: i === 0 ? 0.2 : -1.2,
        propType: 'hoe',
        greeting: 'Cutting furrows north-south then east-west lets two separate crops flourish in the same moisture!',
        dialogueOptions: [
          {
            id: `kal-fw-${i}`,
            question: 'How old are these criss-cross furrows at Kalibangan?',
            response: 'Dating back to the Early Harappan Period I (~2800 BCE), they remain the oldest preserved ploughed field discovered anywhere in the world.',
            evidenceBasis: 'Period I ploughed field sealed below Mature Kalibangan strata.',
          },
        ],
      });
    });

    activityCharacters.push({
      id: 'kal-altar-keeper',
      gender: 'male',
      roleTitle: 'Citadel Fire-Altar Attendant',
      craftOrActivity: 'Tending embers inside the seven clay-lined altars on the southern Citadel',
      animationState: 'Work',
      colorAccent: '#f97316',
      position: [-3.5, citH, -5.0],
      rotationY: -1.5,
      propType: 'pot',
      greeting: 'Seven clay-lined altars sit in a north-south row beside our Citadel bathing well—quite unlike Mohenjo-daro’s Great Bath!',
      dialogueOptions: [
        {
          id: 'kal-alt1',
          question: 'Why are these seven clay pits found here at Kalibangan?',
          response: 'Each pit holds charcoal, ash, and a central baked clay stele; scholars interpret them as civic ritual fire altars.',
          evidenceBasis: 'Southern Citadel Sector excavated by B.B. Lal & B.K. Thapar.',
        },
      ],
    });

    activityCharacters.push(
      {
        id: 'kal-brick-mason',
        gender: 'male',
        roleTitle: 'Sun-Dried Mudbrick Layer',
        craftOrActivity: 'Patrolling the Lower Town mudbrick houses along the central lane',
        animationState: 'Walk',
        colorAccent: '#d97706',
        position: [-0.5, 0, 6.0],
        waypoints: [
          [-0.5, 0, 16.0],
          [-0.5, 0, -14.0],
        ],
        speed: 2.0,
        propType: 'hoe',
        greeting: 'Here in arid northern Rajasthan, baked bricks stay reserved for drains and wells while mud-brick homes keep summer heat out.',
        dialogueOptions: [
          {
            id: 'kal-bm1',
            question: 'Why did Kalibangan use mostly sun-dried mud bricks instead of baked bricks?',
            response: 'Lower rainfall and scarce firewood along the Ghaggar made sun-dried mud-brick walls practical, reserving kiln-fired bricks for drains and ritual pits.',
            evidenceBasis: 'Architectural survey of Kalibangan Lower Town (KLB-2).',
          },
        ],
      },
      {
        id: 'kal-water-w',
        gender: 'female',
        roleTitle: 'Ghaggar Well Water Carrier (Woman)',
        craftOrActivity: 'Carrying water pitchers between the Lower Town street and southern homes',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-0.8, 0, -6.0],
        waypoints: [
          [-0.8, 0, -18.0],
          [-0.8, 0, 6.0],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Our brick well draws water steadily beneath the dry riverbed sand—even when seasonal monsoon floods vanish.',
        dialogueOptions: [
          {
            id: 'kal-ww1',
            question: 'What ended urban life at Kalibangan around 1900 BCE?',
            response: 'Geoarchaeological cores show the Ghaggar-Hakra river system gradually lost Himalayan tributaries and dried into seasonal pools.',
            evidenceBasis: 'Ghaggar paleochannel sediment & Kalibangan stratigraphic abandonment studies.',
          },
        ],
      },
      {
        id: 'kal-wheel-potter',
        gender: 'female',
        roleTitle: 'Sothi-Siswal Slip Painter (Woman)',
        craftOrActivity: 'Brushing black and white bands onto sun-drying terracotta jars',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [-14.0, 0, 12.0],
        rotationY: 0.9,
        propType: 'pot',
        greeting: 'Even before Mature Harappan tall jars arrived, Kalibangan families painted cheerful black bands and floral motifs on thin red wares.',
        dialogueOptions: [
          {
            id: 'kal-wp1',
            question: 'Were there two distinct periods beneath Kalibangan?',
            response: 'Yes—excavations uncovered Early Harappan Sothi-Siswal fortified town levels ruined by an ancient earthquake beneath the Mature city.',
            evidenceBasis: 'Faulted walls at Period I Kalibangan (B.B. Lal).',
          },
        ],
      },
      {
        id: 'kal-bangle-maker',
        gender: 'male',
        roleTitle: 'Copper Chisel & Bangle Smith',
        craftOrActivity: 'Inspecting raw camel-pack copper tools along the east field path',
        animationState: 'Walk',
        colorAccent: '#f59e0b',
        position: [12.0, 0, 6.0],
        waypoints: [
          [4.0, 0, 6.0],
          [20.0, 0, 6.0],
        ],
        speed: 2.2,
        propType: 'basket',
        greeting: 'Khetri copper mines lie close to the south—flat axes, blades, and pins come right up into Kalibangan workshops.',
        dialogueOptions: [
          {
            id: 'kal-bm2',
            question: 'Where did Kalibangan source copper metal?',
            response: 'Metallurgical trace elements link copper objects across northern Rajasthan and Haryana directly to the Khetri copper belt.',
            evidenceBasis: 'Copper-ore provenance analyses comparing Kalibangan and Ganeshwar-Khetri.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'kalibangan-field', label: 'Ploughed Field', cameraPosition: [22, 13, 28], targetPosition: [14, 0.5, 15] },
      { id: 'kalibangan-altars', label: '7 Fire Altars', cameraPosition: [2, 12, 5], targetPosition: [-6, 2.5, -5] }
    );
  } else if (settlement.id === 'rakhigarhi') {
    layoutSignature = 'rakhigarhi-multimound-bangle-pottery-eastern';
    // Seasonal Chautang/Drishadvati bend across far North
    createRiverOrSea(0, -38, 220, 14, -0.08, true, true);

    // Multi-Mound Elevation Plinths (RGR-1, RGR-2, RGR-4/7) — low brick-curbed earthen plinths flush under quarters
    const m1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 0.16, 20)), mudBrickMat);
    m1.position.set(-14, 0.08, -8);
    m1.receiveShadow = true;
    const m2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26, 0.14, 22)), mudBrickMat);
    m2.position.set(16, 0.07, 4);
    m2.receiveShadow = true;
    rootGroup.add(m1, m2);

    // Planned Haryana Avenues & Eastern Heartland Covered Brick Drains
    const aveNS = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.2, 66)), streetMat);
    aveNS.rotateX(-Math.PI / 2);
    aveNS.position.set(2, 0.15, 4);
    const aveEW = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(58, 6.0)), streetMat);
    aveEW.rotateX(-Math.PI / 2);
    aveEW.position.set(4, 0.155, 4);
    rootGroup.add(aveNS, aveEW);
    createCoveredDrain(4.8, -24, 4.8, 30);

    // Dedicated Pottery & Bangle Production Quarter near [-7, 0.16, -4] (2 kilns + 3 spinning wheels + drying benches!)
    createKilnAndWheel(-14, -10, 2);
    createKilnAndWheel(-12, -2, 1);
    registerProtected(-16.2, -7.2, -12.2, -7.5, 'rak-kiln-1');
    registerProtected(-14.2, -8.5, -4.2, 0.5, 'rak-kiln-2');

    // Bangle Polishing & Jewelry Bench right at [-7, 0.16, -4]
    const bBench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.78, 1.4)), bakedBrickMat);
    bBench.position.set(-7, 0.16 + 0.39, -4);
    bBench.castShadow = true;
    for (let s = 0; s < 5; s++) {
      const bangleStack = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.18, 0.05, 8, 16)),
        s % 2 === 0 ? terracottaMat : plasterMat
      );
      bangleStack.rotation.x = Math.PI / 2;
      bangleStack.position.set(-8.4 + s * 0.7, 0.16 + 0.84, -4);
      rootGroup.add(bangleStack);
    }
    rootGroup.add(bBench);
    registerProtected(-9.4, -4.6, -5.2, -2.8, 'bangle-bench');
    addCollider(-9.2, -4.8, -5.0, -3.0, 'bangle-bench');

    // 16 Sprawling Multi-Mound Houses
    const rakHouses: Array<[number, number, number, number, number, 'south' | 'north' | 'east' | 'west']> = [
      [11, -7, 6.0, 5.0, 2.9, 'south'],
      [19, -7, 5.6, 4.8, 2.7, 'south'],
      [27, -7, 5.2, 4.6, 2.6, 'west'],
      [11, 11, 6.2, 5.2, 3.0, 'north'],
      [19, 11, 5.8, 4.8, 2.8, 'north'],
      [27, 11, 5.2, 4.6, 2.6, 'north'],
      [11, 19, 5.6, 4.8, 2.8, 'west'],
      [19, 19, 5.4, 4.6, 2.7, 'north'],
      [-7, 12, 5.8, 4.8, 2.9, 'east'],
      [-15, 12, 5.4, 4.6, 2.7, 'north'],
      [-7, 20, 5.6, 4.8, 2.8, 'east'],
      [-15, 20, 5.2, 4.6, 2.6, 'north'],
      [-23, 12, 5.0, 4.6, 2.6, 'east'],
      [-7, -20, 5.4, 4.6, 2.7, 'south'],
      [11, -18, 5.6, 4.8, 2.8, 'south'],
      [19, -18, 5.2, 4.6, 2.6, 'south'],
    ];
    rakHouses.slice(0, Math.round(rakHouses.length * densityScale)).forEach(([x, z, w, d, h, door], i) => {
      createOpenHouse(x, z, w, d, h * wallHeightScale, door, {
        matOverride: i % 3 === 0 ? bakedBrickMat : mudBrickMat,
        hasTerrace: i % 2 === 0,
      });
    });

    createWell(8.5, 26, bakedBrickMat);
    createWell(-19, -15, bakedBrickMat);
    createField(28, 24, 15, 12, false);

    const rakShopA = createMarketShop(0.2, 11.2, Math.PI * 0.5, awningTexA, 'shell_bangles', 'rak-shop-bangles');
    const rakShopB = createMarketShop(15.5, 1.5, 0, awningTexC, 'grain_pottery', 'rak-shop-pottery');

    addTradePair(
      'rak-trade-1',
      rakShopA,
      {
        gender: 'female',
        roleTitle: 'Bangle & Jewelry Vendor (Woman)',
        craft: 'Arranging terracotta, faience, and shell bangles on the RGR-4 street stall',
        greeting: 'Hundreds of terracotta and shell bangles are polished daily across Rakhigarhi’s workshop mounds.',
        dialogue: [
          {
            id: 'rak-sh1',
            question: 'Why are so many clay and shell bangles found at Rakhigarhi?',
            response: 'People of every neighborhood wore dozens of stacked terracotta, faience, and shell bangles forged in specialized workshop mounds.',
            evidenceBasis: 'Extensive bangle hoards and lapidary debitage recovered at Rakhigarhi RGR-2 & RGR-4.',
          },
        ],
        color: '#f59e0b',
      },
      {
        gender: 'female',
        roleTitle: 'Haryana Courtyard Shopper (Woman)',
        craft: 'Walking down RGR-4 avenue to trade wheat jars for polished bangles',
        greeting: 'I came over from the eastern mound to trade baked pots for shell bangles at this stall.',
        dialogue: [
          {
            id: 'rak-buy1',
            question: 'How big was Rakhigarhi across Haryana?',
            response: 'Connected residential and craft mounds spread across more than 300 hectares along the ancient Drishadvati floodplain.',
            evidenceBasis: 'ASI & Deccan College mound boundary surveys at Rakhigarhi.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [2.0, 0, 22.0],
          [2.0, 0, 11.2],
        ],
        returnPath: [
          [2.0, 0, 11.2],
          [2.0, 0, 22.0],
          [-4.0, 0, 22.0],
        ],
        goodColor: '#fef3c7',
        propType: 'pot',
      }
    );

    addTradePair(
      'rak-trade-2',
      rakShopB,
      {
        gender: 'male',
        roleTitle: 'Eastern Grain & Amphora Merchant',
        craft: 'Selling barley bowls and painted storage jars on the cross street',
        greeting: 'Fresh winter barley and red-slip storage jars sit ready for caravans traveling between Haryana and Rajasthan.',
        dialogue: [
          {
            id: 'rak-sh2',
            question: 'Did Rakhigarhi exist before the Mature Harappan cities?',
            response: 'Yes! Deep trenches reveal Early Sothi-Siswal farming villages here centuries before planned brick streets expanded.',
            evidenceBasis: 'Stratified Sothi-Siswal and Mature Harappan phases at Rakhigarhi.',
          },
        ],
        color: '#38bdf8',
      },
      {
        gender: 'male',
        roleTitle: 'Drishadvati Drain Mason',
        craft: 'Walking from the south avenue to pick up drinking jars',
        greeting: 'After capping two house drains along RGR-4, I am stopping at the pottery stall for a cool water jar.',
        dialogue: [
          {
            id: 'rak-buy2',
            question: 'How were drains built in Rakhigarhi compared to western cities?',
            response: 'Even this far east in Haryana, homes connected bathing floors into covered baked-brick street drains built just like Mohenjo-daro.',
            evidenceBasis: 'Covered brick drains exposed in RGR-4 trenches.',
          },
        ],
        color: '#10b981',
        approachPath: [
          [5.0, 0, -10.0],
          [5.0, 0, 4.0],
          [15.5, 0, 4.0],
        ],
        returnPath: [
          [15.5, 0, 4.0],
          [5.0, 0, 4.0],
          [5.0, 0, -10.0],
        ],
        goodColor: '#c45c38',
        propType: 'basket',
      }
    );

    // 3 Potters & Bangle Polishers actively working in the Rakhigarhi Craft Quarter!
    activityCharacters.push(
      {
        id: 'rak-potter-1',
        gender: 'female',
        roleTitle: 'Master Potter (Woman)',
        craftOrActivity: 'Throwing red-slip jars on spinning sandstone wheels beside twin kilns',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [-10.8, 0.16, -7.8],
        rotationY: -0.9,
        propType: 'pot',
        greeting: 'Twin kilns stay firing all afternoon so Rakhigarhi’s markets never run out of storage jars and goblets!',
        dialogueOptions: [
          {
            id: 'rak-p1',
            question: 'What pottery styles were made in Rakhigarhi?',
            response: 'Potters crafted perforated jars, tall dish-on-stand bowls, goblets, and regional Sothi-Siswal painted ceramics.',
            evidenceBasis: 'Diagnostic ceramic repertoire recovered at Rakhigarhi.',
          },
        ],
      },
      {
        id: 'rak-bangle-polisher',
        gender: 'female',
        roleTitle: 'Bangle Polisher (Woman)',
        craftOrActivity: 'Grooving and polishing shell & terracotta bangles on sandstone blocks',
        animationState: 'Work',
        colorAccent: '#ec4899',
        position: [-7.0, 0.16, -2.2],
        rotationY: 3.1,
        propType: 'bead',
        greeting: 'Smooth sandstone blocks grind away rough clay seams until each bangle gleams around the wrist.',
        dialogueOptions: [
          {
            id: 'rak-bp1',
            question: 'Where did marine shells come from for landlocked Haryana?',
            response: 'Caravans hauled conch shells hundreds of kilometers inland from Gujarat’s coast along the Ghaggar and Aravalli corridors.',
            evidenceBasis: 'Marine *Turbinella pyrum* shell bangles found at inland Rakhigarhi.',
          },
        ],
      }
    );

    activityCharacters.push(
      {
        id: 'rak-drain-mason',
        gender: 'male',
        roleTitle: 'Covered Street Drain Caretaker',
        craftOrActivity: 'Clearing silt traps along the brick street drain',
        animationState: 'Work',
        colorAccent: '#64748b',
        position: [3.2, 0, 10.0],
        rotationY: 1.2,
        propType: 'hoe',
        greeting: 'Silt catch-basins spaced down Rakhigarhi’s street drains keep wastewater flowing freely without clogging!',
        dialogueOptions: [
          {
            id: 'rak-dm1',
            question: 'How large was Mature Harappan Rakhigarhi?',
            response: 'Spanning several adjacent mounds across roughly 300+ hectares, Rakhigarhi ranks among the largest cities of the entire Indus world.',
            evidenceBasis: 'Amarendra Nath & Vasant Shinde multi-mound surveys at Rakhigarhi.',
          },
        ],
      },
      {
        id: 'rak-street-walker-m',
        gender: 'male',
        roleTitle: 'Grain Podium Porter',
        craftOrActivity: 'Carrying lentil and barley sacks across the eastern avenue',
        animationState: 'Walk',
        colorAccent: '#eab308',
        position: [4.2, 0, -14.0],
        waypoints: [
          [4.2, 0, -22.0],
          [4.2, 0, 12.0],
        ],
        speed: 2.3,
        propType: 'basket',
        greeting: 'Surrounding black-loam Haryana fields feed thousands across these mounds—wheat, barley, peas, and oilseeds!',
        dialogueOptions: [
          {
            id: 'rak-sw1',
            question: 'What crops sustained Rakhigarhi’s large population?',
            response: 'Archaeobotany from Rakhigarhi reveals multi-season farming of winter wheat and barley alongside summer pulses and millets.',
            evidenceBasis: 'Macro-botanical remains from Rakhigarhi Mound RGR-4.',
          },
        ],
      },
      {
        id: 'rak-water-w2',
        gender: 'female',
        roleTitle: 'Northern River Water Carrier (Woman)',
        craftOrActivity: 'Walking south from the Drishadvati bathing steps carrying water jars',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-2.0, 0, -18.0],
        waypoints: [
          [-2.0, 0, -26.0],
          [-2.0, 0, -4.0],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Morning trips to the northern channel steps give weavers fresh water for soaking cotton and softening potter’s clay.',
        dialogueOptions: [
          {
            id: 'rak-ww2',
            question: 'Did Rakhigarhi sit near an ancient river?',
            response: 'Rakhigarhi grew beside the paleo-Drishadvati (Chautang) channel on the fertile alluvial plains of northern Haryana.',
            evidenceBasis: 'Haryana paleochannel mapping around Hisar and Rakhigarhi.',
          },
        ],
      },
      {
        id: 'rak-terracotta-w',
        gender: 'female',
        roleTitle: 'Figurine & Toy Sculptor (Woman)',
        craftOrActivity: 'Drying painted humped bull figurines beside the pottery yard',
        animationState: 'Work',
        colorAccent: '#f97316',
        position: [-14.2, 0.16, -4.5],
        rotationY: 0.4,
        propType: 'bead',
        greeting: 'Children around RGR-2 never tire of miniature carts with spinning clay wheels and painted humped cattle.',
        dialogueOptions: [
          {
            id: 'rak-tf1',
            question: 'What figurines are common in Rakhigarhi houses?',
            response: 'Excavators uncovered hundreds of terracotta bull figurines, animal rattles, bird whistles, and wheeled cart frames.',
            evidenceBasis: 'Terracotta corpus documented in ASI Rakhigarhi reports.',
          },
        ],
      },
      {
        id: 'rak-east-stroller',
        gender: 'male',
        roleTitle: 'Mound RGR-6 Survey Scout',
        craftOrActivity: 'Walking east along the cross-avenue toward the farm plains',
        animationState: 'Walk',
        colorAccent: '#22c55e',
        position: [12.0, 0, 4.0],
        waypoints: [
          [6.0, 0, 4.0],
          [22.0, 0, 4.0],
        ],
        speed: 2.1,
        propType: 'scroll',
        greeting: 'Rakhigarhi isn’t one single block—seven distinct mounds each hold workshops, homes, drains, and ancient cemeteries.',
        dialogueOptions: [
          {
            id: 'rak-es1',
            question: 'Have burials been excavated at Rakhigarhi?',
            response: 'Yes—Cemetery RGR-7 yielded north-south extended burials accompanied by pottery vessels, shell bangles, and agate beads.',
            evidenceBasis: 'Vasant Shinde / Deccan College excavations at RGR-7.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'rak-avenue', label: 'Planned Drain Street', cameraPosition: [14, 12, 18], targetPosition: [3, 1, 4] },
      { id: 'rak-craft', label: 'Pottery & Bangle Yard', cameraPosition: [-15, 11, 6], targetPosition: [-9, 1.5, -6] },
      { id: 'rak-fields', label: 'Eastern Plains', cameraPosition: [36, 12, 34], targetPosition: [28, 1, 24] }
    );
  } else if (settlement.id === 'chanhudaro') {
    layoutSignature = 'chanhudaro-unfortified-bead-shell-workshops';
    // NO CITADEL WALL! Unfortified industrial craft settlement beside Indus oxbow channel on West!
    createRiverOrSea(-44, 0, 20, 210, 0.12, true, false);

    const craftMain = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.0, 62)), streetMat);
    craftMain.rotateX(-Math.PI / 2);
    craftMain.position.set(0, 0.02, 2);
    const lapidaryCross = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(48, 5.8)), streetMat);
    lapidaryCross.rotateX(-Math.PI / 2);
    lapidaryCross.position.set(0, 0.022, 3);
    rootGroup.add(craftMain, lapidaryCross);

    // Central Carnelian Bow-Drill Factory Courtyard at [1, 1.2, -1] (multiple drilling benches & kilns!)
    for (let b = 0; b < 3; b++) {
      const bench = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.78, 1.2)), bakedBrickMat);
      bench.position.set(0.5 + b * 3.5, 0.39, -2.5);
      bench.castShadow = true;
      const redBeads = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.24, 10, 8)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.2 }))
      );
      redBeads.scale.set(1.5, 0.5, 1.2);
      redBeads.position.set(0.5 + b * 3.5, 0.85, -2.5);
      rootGroup.add(bench, redBeads);
      addCollider(-1 + b * 3.5, 2 + b * 3.5, -3.2, -1.8, 'drill-bench');
    }
    registerProtected(-1.2, 9.4, -3.5, -1.5, 'cha-drill-yard');

    // Shell-Sawing Yard around [-7, 0, 5.5]
    const shellTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.72, 1.3)), woodMat);
    shellTable.position.set(-7, 0.36, 5.5);
    shellTable.castShadow = true;
    const shellPile = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.65, 0.5, 10)), plasterMat);
    shellPile.position.set(-7, 0.82, 5.5);
    rootGroup.add(shellTable, shellPile);
    registerProtected(-9.0, -5.0, 4.5, 6.5, 'cha-shell-yard');
    addCollider(-8.7, -5.3, 4.7, 6.3, 'shell-bench');

    // 13 Dense Unfortified Craft Houses & Workshops
    const chaHouses: Array<[number, number, number, number, number, 'south' | 'north' | 'east' | 'west']> = [
      [-12, -5, 5.4, 4.6, 2.8, 'east'],
      [-20, -5, 5.0, 4.4, 2.6, 'south'],
      [14, -5, 5.6, 4.8, 2.8, 'south'],
      [22, -5, 5.2, 4.6, 2.7, 'south'],
      [-14, 11, 5.6, 4.8, 2.8, 'north'],
      [-22, 11, 5.0, 4.4, 2.6, 'north'],
      [10, 11, 5.6, 4.8, 2.9, 'north'],
      [18, 11, 5.4, 4.6, 2.7, 'north'],
      [10, 19, 5.2, 4.6, 2.7, 'west'],
      [-10, 19, 5.4, 4.6, 2.8, 'east'],
      [-10, -14, 5.2, 4.6, 2.7, 'east'],
      [10, -14, 5.4, 4.6, 2.8, 'west'],
      [18, -14, 5.0, 4.4, 2.6, 'south'],
    ];
    chaHouses.slice(0, Math.round(chaHouses.length * densityScale)).forEach(([x, z, w, d, h, door]) => {
      createOpenHouse(x, z, w, d, h * wallHeightScale, door);
    });

    createCoveredDrain(-1.8, -22, -1.8, 26);
    createKilnAndWheel(-14, -18, 2);
    registerProtected(-16.2, -9.2, -20.0, -15.8, 'cha-kiln-yard');
    createWell(-2.5, 14, bakedBrickMat);
    createWell(22, 4, bakedBrickMat);

    const chaShopA = createMarketShop(4.8, 8.2, -Math.PI * 0.5, awningTexA, 'beads_cloth', 'cha-shop-carnelian');
    const chaShopB = createMarketShop(-4.8, -8.5, Math.PI * 0.5, awningTexB, 'shell_bangles', 'cha-shop-shell');

    addTradePair(
      'cha-trade-1',
      chaShopA,
      {
        gender: 'female',
        roleTitle: 'Bead Factory Stall Keeper (Woman)',
        craft: 'Sorting bored carnelian barrels and banded agate ornaments',
        greeting: 'Every workshop on this street runs bow-drills from dawn till dusk—even coastal traders dock nearby for our finished beads!',
        dialogue: [
          {
            id: 'cha-sh1',
            question: 'What makes Chanhudaro’s stone drills special?',
            response: 'Our craftsmen fit tiny cylinders of ultra-hard green Ernestite stone onto bow-drills so they can bore straight through 8 cm agate beads.',
            evidenceBasis: 'Ernestite micro-drills and unfinished carnelian blanks excavated by Mackay at Chanhudaro.',
          },
        ],
        color: '#ec4899',
      },
      {
        gender: 'male',
        roleTitle: 'Sindh River Merchant',
        craft: 'Walking from the workshop lane to buy packed trays of red carnelian beads',
        greeting: 'Barges bound for Mohenjo-daro wait on the river—I am trading copper wire for fifty drilled carnelian beads.',
        dialogue: [
          {
            id: 'cha-buy1',
            question: 'Why are no thick citadel walls built around Chanhudaro?',
            response: 'Unlike Mohenjo-daro or Dholavira, Chanhudaro functioned as an unfortified specialist artisan town devoted to craft manufacturing.',
            evidenceBasis: 'Absence of defensive citadel mound noted in Chanhudaro excavations.',
          },
        ],
        color: '#38bdf8',
        approachPath: [
          [0.0, 0, 20.0],
          [0.0, 0, 8.2],
        ],
        returnPath: [
          [0.0, 0, 8.2],
          [0.0, 0, 20.0],
        ],
        goodColor: '#dc2626',
        propType: 'bead',
      }
    );

    addTradePair(
      'cha-trade-2',
      chaShopB,
      {
        gender: 'female',
        roleTitle: 'Shell Bangle Vendor (Woman)',
        craft: 'Stacking white cut-shell rings and carved ladles on the stall counter',
        greeting: 'Bronze saws slice clean white spirals out of conch shells hauled from the southern sea coast.',
        dialogue: [
          {
            id: 'cha-sh2',
            question: 'What else besides beads did Chanhudaro manufacture?',
            response: 'Workshops produced conch-shell ladles, terracotta toy carts, bronze tools, and square steatite seals.',
            evidenceBasis: 'Shell cores, bronze saws, and seal blanks excavated in Mackay’s trenches.',
          },
        ],
        color: '#14b8a6',
      },
      {
        gender: 'female',
        roleTitle: 'Copper Smith’s Apprentice (Woman)',
        craft: 'Walking from the kiln yard to trade bronze saws for shell rings',
        greeting: 'Our bronze saw teeth stayed sharp all morning—now I am exchanging a new blade for finished shell bangles.',
        dialogue: [
          {
            id: 'cha-buy2',
            question: 'How close did the workshops cooperate?',
            response: 'Bead drillers, bronze smiths, and shell carvers worked side by side across neighboring courtyards, sharing kilns and drains.',
            evidenceBasis: 'Multi-craft workshop concentration across Chanhudaro Mound II.',
          },
        ],
        color: '#f59e0b',
        approachPath: [
          [-10.0, 0, -18.0],
          [0.0, 0, -18.0],
          [0.0, 0, -8.5],
        ],
        returnPath: [
          [0.0, 0, -8.5],
          [0.0, 0, -18.0],
          [-10.0, 0, -18.0],
        ],
        goodColor: '#f8fafc',
        propType: 'basket',
      }
    );

    activityCharacters.push(
      {
        id: 'cha-driller-w1',
        gender: 'female',
        roleTitle: 'Agate Bead Driller (Woman)',
        craftOrActivity: 'Spinning an Ernestite bow-drill on red carnelian cylinders',
        animationState: 'Work',
        colorAccent: '#e11d48',
        position: [2.0, 0, -0.5],
        rotationY: 3.1,
        propType: 'bead',
        greeting: 'Bow-drilling takes hours for one long barrel bead—one slip cracks weeks of shaping!',
        dialogueOptions: [
          {
            id: 'cha-dr1',
            question: 'Where did those long carnelian beads end up?',
            response: 'Wealthy elites wore them across Indus cities, and long etched Indus beads even reached royal burials in distant Ur in Mesopotamia.',
            evidenceBasis: 'Distinctive Indus bi-polar drilled carnelian beads found in Mesopotamia.',
          },
        ],
      },
      {
        id: 'cha-shell-cutter',
        gender: 'male',
        roleTitle: 'Conch Shell Sawyer',
        craftOrActivity: 'Sawing white marine shells with a toothed copper saw',
        animationState: 'Work',
        colorAccent: '#06b6d4',
        position: [-7.0, 0, 7.2],
        rotationY: 3.1,
        propType: 'hoe',
        greeting: 'Every conch spiral becomes three or four gleaming white bangles once cut with a toothed bronze blade.',
        dialogueOptions: [
          {
            id: 'cha-sc1',
            question: 'How do archaeologists know bronze saws cut these shells?',
            response: 'Discarded shell cores preserve straight, narrow kerf cuts matching excavated toothed bronze blades.',
            evidenceBasis: 'Excavated *Turbinella pyrum* shell cores and bronze saws.',
          },
        ],
      }
    );

    activityCharacters.push(
      {
        id: 'cha-knapper-m',
        gender: 'male',
        roleTitle: 'Agate Flake Knapper',
        craftOrActivity: 'Chipping rough Ratanpur agate nodules into rectangular bead blanks',
        animationState: 'Work',
        colorAccent: '#f59e0b',
        position: [-2.0, 0, -6.0],
        rotationY: -0.5,
        propType: 'hoe',
        greeting: 'Careful indirect percussion with a copper punch turns rough agate cobbles into smooth hexagonal blanks.',
        dialogueOptions: [
          {
            id: 'cha-kn1',
            question: 'Why are Chanhudaro floors littered with stone chips?',
            response: 'Ernest Mackay excavated entire Chanhudaro neighborhoods packed with thousands of rejected agate flakes, drills, and unfinished beads.',
            evidenceBasis: 'Mackay 1935–36 Chanhudaro Bead Maker’s House excavation.',
          },
        ],
      },
      {
        id: 'cha-polisher-w',
        gender: 'female',
        roleTitle: 'Grooved-Sandstone Polisher (Woman)',
        craftOrActivity: 'Grinding rough carnelian cylinders glossy smooth',
        animationState: 'Work',
        colorAccent: '#ec4899',
        position: [6.0, 0, -6.0],
        rotationY: 2.4,
        propType: 'bead',
        greeting: 'After drilling, we rub every bead back and forth inside grooved wet sandstone until the orange carnelian shines like glass.',
        dialogueOptions: [
          {
            id: 'cha-pw1',
            question: 'How long did making one luxury carnelian necklace take?',
            response: 'Experimental craft studies estimate sawing, pecking, bi-polar drilling, and polishing a 36-bead belt could take over 400 work-days.',
            evidenceBasis: 'Experimental Indus lapidary craft time estimates (Kenoyer).',
          },
        ],
      },
      {
        id: 'cha-metal-m',
        gender: 'male',
        roleTitle: 'Bronze Razor & Hook Caster',
        craftOrActivity: 'Carrying finished bronze tools across the unfortified lane',
        animationState: 'Walk',
        colorAccent: '#fb923c',
        position: [0.0, 0, -14.0],
        waypoints: [
          [0.0, 0, -20.0],
          [0.0, 0, 8.0],
        ],
        speed: 2.1,
        propType: 'basket',
        greeting: 'No towering citadel wall hems us in here—our bronze razors, fishhooks, and model carts head straight to waiting river boats.',
        dialogueOptions: [
          {
            id: 'cha-mm1',
            question: 'Why did Chanhudaro lack heavy fortification walls?',
            response: 'Unlike fortified capitals, Chanhudaro functioned as an open specialized industrial town focused on mass bead, seal, and copper craft.',
            evidenceBasis: 'Absence of city citadel wall in Chanhudaro plans.',
          },
        ],
      },
      {
        id: 'cha-river-w',
        gender: 'female',
        roleTitle: 'Oxbow Water Carrier (Woman)',
        craftOrActivity: 'Hauling cooling water jars up from the western Indus channel',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-14.0, 0, 1.5],
        waypoints: [
          [-22.0, 0, 1.5],
          [-6.0, 0, 1.5],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Bow-drillers constantly shout for cold water—if the stone tip overheats, red carnelian snaps clean in half.',
        dialogueOptions: [
          {
            id: 'cha-rw1',
            question: 'Did Chanhudaro also carve steatite seals?',
            response: 'Yes—excavators uncovered finished unicorn seals alongside unfinished steatite blocks showing sawing and engraving stages.',
            evidenceBasis: 'Unfinished steatite seal atelier excavated at Chanhudaro.',
          },
        ],
      },
      {
        id: 'cha-etcher-w',
        gender: 'female',
        roleTitle: 'Etched Bead Painter (Woman)',
        craftOrActivity: 'Brushing white alkali plant paste onto carnelian eye-beads',
        animationState: 'Work',
        colorAccent: '#a855f7',
        position: [12.0, 0, 4.0],
        rotationY: -1.8,
        propType: 'bead',
        greeting: 'Painting soda-ash plant paste onto carnelian and baking it fuses crisp white rings permanently onto red stone.',
        dialogueOptions: [
          {
            id: 'cha-ew1',
            question: 'What are Indus etched carnelian beads?',
            response: 'Artisans drew alkaline carbonate paste designs on carnelian and heated them so snowy white patterns chemically bonded into the surface.',
            evidenceBasis: 'Etched carnelian beads with alkali decoration from Chanhudaro.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'cha-drills', label: 'Bead Drill Courtyards', cameraPosition: [12, 10, 12], targetPosition: [2, 1, -2] },
      { id: 'cha-shell', label: 'Shell Workshop', cameraPosition: [-14, 9, 14], targetPosition: [-7, 1, 5] }
    );
  } else if (settlement.id === 'banawali') {
    layoutSignature = 'banawali-dshaped-radial-spokes-apsidal';
    // Northern Rangoi / Ghaggar channel
    createRiverOrSea(0, -39, 200, 14, 0.05, true, false);

    // 6 Radial Spoke Streets fanning out from central Plaza (0,0) — completely breaking orthogonal grid!
    for (let s = 0; s < 3; s++) {
      const road = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.2, 68)), streetMat);
      road.rotateX(-Math.PI / 2);
      road.rotation.z = (s * Math.PI) / 3;
      road.position.set(0, 0.02 + s * 0.002, 0);
      road.receiveShadow = true;
      rootGroup.add(road);
    }
    const radialPlaza = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.8, 7.8, 0.06, 24)), streetMat);
    radialPlaza.position.set(0, 0.03, 0);
    rootGroup.add(radialPlaza);
    registerOpenPlaza(-8.0, 8.0, -8.0, 8.0, 'banawali-radial-plaza');

    // Semi-elliptical D-shaped outer fortification wall segments + Apsidal Inner Citadel!
    for (let seg = 0; seg < 14; seg++) {
      const ang = (seg / 14) * Math.PI * 2;
      if (Math.abs(ang - Math.PI * 0.5) < 0.25 || Math.abs(ang - Math.PI * 1.5) < 0.25) continue; // road gaps
      const rx = 28 * Math.cos(ang);
      const rz = 24 * Math.sin(ang);
      const rotY = -ang + Math.PI * 0.5;
      const segWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 2.8 * wallHeightScale, 1.5)), mudBrickMat);
      segWall.position.set(rx, 1.4 * wallHeightScale, rz);
      segWall.rotation.y = rotY;
      segWall.castShadow = true;
      rootGroup.add(segWall);
      const cosR = Math.abs(Math.cos(rotY));
      const sinR = Math.abs(Math.sin(rotY));
      const hx = 5.25 * cosR + 0.75 * sinR;
      const hz = 0.75 * cosR + 5.25 * sinR;
      registerProtected(rx - hx, rx + hx, rz - hz, rz + hz, 'banawali-oval-wall');
      addCollider(rx - hx, rx + hx, rz - hz, rz + hz, 'banawali-oval-wall');
    }

    // Apsidal Inner Citadel & Ritual Hall at [0, 0, -13]
    const citY = 1.8 * wallHeightScale;
    const innerCit = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.5, 9.2, citY, 18)), mudBrickMat);
    innerCit.position.set(0, citY * 0.5, -13);
    const innerCitCoping = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.65, 8.75, 0.18, 18)), bakedBrickMat);
    innerCitCoping.position.set(0, citY - 0.06, -13);
    rootGroup.add(innerCit, innerCitCoping);
    registerProtected(-9.4, 9.4, -22.4, -3.6, 'banawali-apsidal-citadel');
    // Perimeter colliders around the apsidal citadel rim (interior terrace open for attendant!)
    addCollider(-9.0, -5.8, -21, -5, 'banawali-citadel-west');
    addCollider(5.8, 9.0, -21, -5, 'banawali-citadel-east');
    addCollider(-6.2, 6.2, -21.5, -18.2, 'banawali-citadel-north');
    addCollider(-6.2, 6.2, -6.8, -4.4, 'banawali-citadel-south');

    // 11 Wedge-Aligned Radial Courtyard Houses
    const radialAngles = [0.22, 0.58, 0.95, 1.38, 1.85, 2.32, 2.75, 3.18, 3.65, 5.72, 6.08];
    radialAngles.slice(0, Math.round(radialAngles.length * densityScale)).forEach((ang, idx) => {
      const r = idx % 2 === 0 ? 15.8 : 21.8;
      const hx = Math.cos(ang) * r;
      const hz = Math.sin(ang) * r;
      createOpenHouse(hx, hz, 5.0, 4.4, 2.7 * wallHeightScale, 'north', {
        rotY: -ang + Math.PI * 0.5,
        matOverride: mudBrickMat,
      });
    });

    createKilnAndWheel(-14, -22, 1); // Fired terracotta plough models
    createWell(10, -2, bakedBrickMat);
    createField(28, 22, 14, 12, false);

    const banShopA = createMarketShop(4.8, 5.5, -Math.PI * 0.35, awningTexC, 'grain_pottery', 'ban-shop-barley');
    const banShopB = createMarketShop(-6.5, 2.5, Math.PI * 0.35, awningTexA, 'beads_cloth', 'ban-shop-gold');

    addTradePair(
      'ban-trade-1',
      banShopA,
      {
        gender: 'female',
        roleTitle: 'Barley & Terracotta Merchant (Woman)',
        craft: 'Selling high-grade barley sacks and miniature clay plough models',
        greeting: 'Radiating streets meet right here at our central plaza—stop by for Ghaggar barley and fired clay figurines!',
        dialogue: [
          {
            id: 'ban-sh1',
            question: 'Why are Banawali’s streets arranged like wheel spokes?',
            response: 'Instead of rigid grid blocks, builders laid curved outer ramparts and radial streets converging toward the inner apsidal wall.',
            evidenceBasis: 'R.S. Bisht excavations documenting Banawali’s radial town plan.',
          },
        ],
        color: '#f59e0b',
      },
      {
        gender: 'male',
        roleTitle: 'Haryana Barley Farmer',
        craft: 'Walking along the southeast spoke lane to trade barley for clay pots',
        greeting: 'Barley thrives in these northern Ghaggar fields—I am carrying a fresh basket up the spoke road to market.',
        dialogue: [
          {
            id: 'ban-buy1',
            question: 'What crops stood out in Banawali’s excavations?',
            response: 'Storage rooms at Banawali yielded remarkably rich quantities of high-quality barley alongside wheat and pulses.',
            evidenceBasis: 'Paleobotanical barley concentrations excavated in Banawali merchant houses.',
          },
        ],
        color: '#84cc16',
        approachPath: [
          [14.0, 0, 14.0],
          [5.5, 0, 7.5],
        ],
        returnPath: [
          [5.5, 0, 7.5],
          [14.0, 0, 14.0],
        ],
        goodColor: '#eab308',
        propType: 'basket',
      }
    );

    addTradePair(
      'ban-trade-2',
      banShopB,
      {
        gender: 'male',
        roleTitle: 'Touchstone & Gold Bead Jeweler',
        craft: 'Testing gold purity streaks on a dark basalt touchstone',
        greeting: 'Goldsmiths rub ornaments across this smooth black stone to verify gold color before sealing a trade.',
        dialogue: [
          {
            id: 'ban-sh2',
            question: 'How do archaeologists know jewelers tested gold here?',
            response: 'A smooth basalt touchstone bearing actual ancient gold streak marks was discovered inside a Banawali merchant’s house.',
            evidenceBasis: 'Gold-streaked basalt touchstone excavated at Banawali.',
          },
        ],
        color: '#eab308',
      },
      {
        gender: 'female',
        roleTitle: 'Plough-Model Potter (Woman)',
        craft: 'Walking across the radial hub to trade lapis and terracotta models',
        greeting: 'Parents buy miniature terracotta ploughs and toy ox-carts here while farmers inspect our apsidal kiln.',
        dialogue: [
          {
            id: 'ban-buy2',
            question: 'Why did potters sculpt miniature clay ploughs at Banawali?',
            response: 'Even though real wooden ploughs decayed in soil, tiny clay models show us the exact curved beam and share used by farmers.',
            evidenceBasis: 'Complete terracotta ard-plough models recovered at Banawali.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [-2.0, 0, 10.0],
          [-4.8, 0, 3.8],
        ],
        returnPath: [
          [-4.8, 0, 3.8],
          [-2.0, 0, 10.0],
        ],
        goodColor: '#2563eb',
        propType: 'pot',
      }
    );

    activityCharacters.push(
      {
        id: 'ban-spoken-walker-m',
        gender: 'male',
        roleTitle: 'D-Shaped Rampart Watchman',
        craftOrActivity: 'Patrolling down the central southern spoke street into the hub',
        animationState: 'Walk',
        colorAccent: '#f59e0b',
        position: [0.0, 0, 14.0],
        waypoints: [
          [0.0, 0, 22.0],
          [0.0, 0, 2.0],
        ],
        speed: 2.0,
        propType: 'scroll',
        greeting: 'All six spoke streets meet right here at our central hub—quite a contrast from Mohenjo-daro’s square grid!',
        dialogueOptions: [
          {
            id: 'ban-sw1',
            question: 'Why does Banawali have a D-shaped outer wall and radial streets?',
            response: 'Builders curved Banawali’s outer fortification around an older Early Harappan mound, letting lanes radiate outward like wheel spokes.',
            evidenceBasis: 'R.S. Bisht excavations establishing Banawali Period I–II layout.',
          },
        ],
      },
      {
        id: 'ban-barley-w',
        gender: 'female',
        roleTitle: 'High-Grade Barley Harvester (Woman)',
        craftOrActivity: 'Winnowing golden barley ears beside the eastern spoke plaza',
        animationState: 'Work',
        colorAccent: '#84cc16',
        position: [11.0, 0, 7.0],
        rotationY: -1.0,
        propType: 'basket',
        greeting: 'Banawali barley grows plump and dense along the Rangoi floodplains—merchants trade bags of it for mustard and sesame.',
        dialogueOptions: [
          {
            id: 'ban-bw1',
            question: 'What special barley remains were excavated at Banawali?',
            response: 'Archaeobotanical analysis recovered unusually high quantities of well-preserved six-row barley alongside charred sesame and mustard.',
            evidenceBasis: 'Excavated charred barley stockpiles at Banawali.',
          },
        ],
      },
      {
        id: 'ban-apsidal-attendant',
        gender: 'male',
        roleTitle: 'Apsidal Brick Keeper',
        craftOrActivity: 'Maintaining the curved apsidal brick shrine platform inside the Citadel',
        animationState: 'Work',
        colorAccent: '#ea580c',
        position: [0.0, citY, -12.0],
        rotationY: 0.2,
        propType: 'pot',
        greeting: 'Right inside our elevated apsidal Citadel sits a curved U-shaped brick room with a central hearth pit.',
        dialogueOptions: [
          {
            id: 'ban-aa1',
            question: 'What is unique about Banawali’s apsidal brick structure?',
            response: 'Rare among Harappan cities, Banawali features an apsidal mud-brick enclosure containing ash and fired ritual pits.',
            evidenceBasis: 'Banawali Citadel apsidal structure documented by ASI.',
          },
        ],
      },
      {
        id: 'ban-water-w2',
        gender: 'female',
        roleTitle: 'Northern Channel Carrier (Woman)',
        craftOrActivity: 'Carrying water jars along the eastern radial lane',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-9.0, 0, 5.5],
        waypoints: [
          [-15.0, 0, 8.5],
          [-2.0, 0, 2.0],
        ],
        speed: 1.9,
        propType: 'pot',
        greeting: 'Dry winds blow across Haryana by late afternoon, so every courtyard keeps covered clay jars filled from the moat and channel.',
        dialogueOptions: [
          {
            id: 'ban-ww2',
            question: 'Did Banawali have a moat outside its fortified walls?',
            response: 'Excavations revealed traces of an outer water-filled ditch reinforcing Banawali’s curved fortification wall.',
            evidenceBasis: 'Outer fortification trench & ditch sections at Banawali.',
          },
        ],
      },
      {
        id: 'ban-lapis-trader-m',
        gender: 'male',
        roleTitle: 'Shortughai Lapis Messenger',
        craftOrActivity: 'Walking across the radial market hub holding blue lapis stone beads',
        animationState: 'Walk',
        colorAccent: '#2563eb',
        position: [7.0, 0, 4.0],
        waypoints: [
          [14.0, 0, 8.0],
          [2.0, 0, 1.5],
        ],
        speed: 2.1,
        propType: 'bead',
        greeting: 'Deep royal blue lapis comes all the way from mountainous Badakhshan before reaching Banawali’s jewelry stalls.',
        dialogueOptions: [
          {
            id: 'ban-lt1',
            question: 'Why are marine shells and Badakhshan lapis both found in Haryana?',
            response: 'Even mid-sized towns like Banawali were plugged into the vast Harappan exchange web stretching from Afghanistan to the Arabian Sea.',
            evidenceBasis: 'Lapis lazuli, carnelian, and marine shell ornaments found at Banawali.',
          },
        ],
      },
      {
        id: 'ban-mother-child-w',
        gender: 'female',
        roleTitle: 'Mother-Goddess Clay Modeler (Woman)',
        craftOrActivity: 'Shaping pinched terracotta figurines in the southern courtyard',
        animationState: 'Work',
        colorAccent: '#ec4899',
        position: [-7.0, 0, 14.0],
        rotationY: 0.7,
        propType: 'pot',
        greeting: 'Every household keeps cheerful painted clay bulls, rattles, and pinched figurines on small wall shelves.',
        dialogueOptions: [
          {
            id: 'ban-mc1',
            question: 'How common are clay figurines at Banawali?',
            response: 'Excavators recovered abundant terracotta female figurines, miniature carts, and bull models across both Period I and Period II houses.',
            evidenceBasis: 'Banawali terracotta assemblage in ASI reports.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'ban-radial', label: 'Radial Spoke Hub', cameraPosition: [18, 18, 22], targetPosition: [0, 1, 0] },
      { id: 'ban-citadel', label: 'Apsidal Citadel', cameraPosition: [12, 13, 4], targetPosition: [0, 2, -13] }
    );
  } else if (settlement.id === 'ganweriwala') {
    layoutSignature = 'ganweriwala-cautious-twin-mounds-dry-hakra';
    // Dry / seasonal cracked Cholistan Hakra Paleochannel (dry sand + small pools, NOT a lush blue river!)
    createRiverOrSea(0, -34, 210, 16, 0.04, false, false, true);

    // Broad unexcavated twin desert mounds separated by sandy saddle
    const mWest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 1.5, 18)), mudBrickMat);
    mWest.position.set(-14, 0.75, -5);
    const mEast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 1.35, 18)), mudBrickMat);
    mEast.position.set(16, 0.68, -4);
    rootGroup.add(mWest, mEast);
    registerProtected(-26.5, -1.5, -14.5, 4.5, 'gan-mound-west');
    registerProtected(3.5, 28.5, -13.5, 5.5, 'gan-mound-east');
    addCollider(-26, -2, -14, 4, 'gan-mound-west');
    addCollider(4, 28, -13, 5, 'gan-mound-east');

    // Modest sandy caravan track between the two mounds
    const sandyTrack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8, 66)), dirtPathMat);
    sandyTrack.rotateX(-Math.PI / 2);
    sandyTrack.position.set(1, 0.02, 4);
    rootGroup.add(sandyTrack);

    // Honest sparse surface-guided mud-brick rest compounds (6 modest structures across twin saddles, zero invented Bath!)
    (
      [
        [-10, 10, 5.0, 4.4, 2.3, 'east'],
        [11, 10, 5.2, 4.4, 2.3, 'west'],
        [-12, 18, 4.8, 4.2, 2.2, 'east'],
        [12, 18, 4.8, 4.2, 2.2, 'west'],
        [-5, -18, 5.0, 4.2, 2.2, 'south'],
        [10, -18, 4.8, 4.2, 2.2, 'south'],
      ] as Array<[number, number, number, number, number, 'north' | 'south' | 'east' | 'west']>
    )
      .slice(0, Math.round(6 * densityScale))
      .forEach(([x, z, w, d, h, door]) => createOpenHouse(x, z, w, d, h * wallHeightScale, door, { matOverride: mudBrickMat }));

    const ganShop = createMarketShop(4.8, 4.5, -Math.PI * 0.5, awningTexC, 'copper_seals', 'gan-caravan-stall');
    [
      [-26, 16, 0.9],
      [28, 12, 0.85],
    ].forEach(([tx, tz, sc]) => createTree(tx, tz, sc));

    addTradePair(
      'gan-trade-1',
      ganShop,
      {
        gender: 'male',
        roleTitle: 'Cholistan Caravan Merchant',
        craft: 'Trading Rohri flint blades and pottery vessels at the Hakra wayside stall',
        greeting: 'Most of Ganweriwala still lies hidden beneath Cholistan sand—caravans pause at our twin mounds for blades and water.',
        dialogue: [
          {
            id: 'gan-sh1',
            question: 'What artifacts appear on the surface of Ganweriwala’s mounds?',
            response: 'Surveys find baked-brick fragments, triangular terracotta cakes, Rohri chert blades, and red-slipped sherds.',
            evidenceBasis: 'Surface collections by Rafique Mughal across Cholistan.',
          },
        ],
        color: '#fbbf24',
      },
      {
        gender: 'female',
        roleTitle: 'Hakra Water & Crate Carrier (Woman)',
        craft: 'Walking between the twin mounds to trade pottery jars at the caravan stall',
        greeting: 'With the Hakra channel mostly dry this season, caravans bring water skin jars across from the western wells.',
        dialogue: [
          {
            id: 'gan-buy1',
            question: 'Why does Ganweriwala look less built-up here than Mohenjo-daro?',
            response: 'Archaeologists have only dug small test trenches here, so we carefully avoid inventing unverified palaces or baths!',
            evidenceBasis: 'Academic caution for unexcavated twin-mound Ganweriwala.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [-2.0, 0, 16.0],
          [1.8, 0, 4.5],
        ],
        returnPath: [
          [1.8, 0, 4.5],
          [-2.0, 0, 16.0],
        ],
        goodColor: '#c45c38',
        propType: 'pot',
      }
    );

    activityCharacters.push(
      {
        id: 'gan-survey-w1',
        gender: 'female',
        roleTitle: 'Hakra Water Basin Keeper (Woman)',
        craftOrActivity: 'Carrying water jars across the sandy saddle between the twin mounds',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-2.0, 0, 6.0],
        waypoints: [
          [-2.0, 0, 18.0],
          [-2.0, 0, -6.0],
        ],
        speed: 1.9,
        propType: 'pot',
        greeting: 'Even where sand dunes drift across the dry Hakra bed today, surface sherds hint at large neighborhoods still sleeping underground.',
        dialogueOptions: [
          {
            id: 'gan-sw1',
            question: 'Why has Ganweriwala only been lightly tested?',
            response: 'Situated deep in the Cholistan Desert, Ganweriwala saw surface surveys by M.R. Mughal and small test trenches, leaving most streets unexcavated.',
            evidenceBasis: 'Cholistan desert surface survey & limited soundings at Ganweriwala.',
          },
        ],
      },
      {
        id: 'gan-potter-w',
        gender: 'female',
        roleTitle: 'Cholistan Kiln Potter (Woman)',
        craftOrActivity: 'Stacking painted terracotta storage jars beside the sandy lane',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [-6.0, 0, 14.0],
        rotationY: 1.1,
        propType: 'pot',
        greeting: 'Surface pottery scattered across both mounds matches classic Harappan perforated jars and goblets point for point!',
        dialogueOptions: [
          {
            id: 'gan-pw1',
            question: 'What surface clues show Ganweriwala was an urban center?',
            response: 'Mound area (~80 hectares), terracotta seals, copper tools, baked bricks, and typical Mature Harappan pottery span both twin mounds.',
            evidenceBasis: 'M.R. Mughal surface survey metrics at Ganweriwala.',
          },
        ],
      },
      {
        id: 'gan-flint-knapper',
        gender: 'male',
        roleTitle: 'Rohri Chert Blade Maker',
        craftOrActivity: 'Trimming golden-tan Rohri flint blades from conical cores',
        animationState: 'Work',
        colorAccent: '#f59e0b',
        position: [7.0, 0, 14.0],
        rotationY: -0.9,
        propType: 'hoe',
        greeting: 'Long razor-sharp flint blades chipped from Sindh hills travel halfway between Mohenjo-daro and Harappa right through here.',
        dialogueOptions: [
          {
            id: 'gan-fk1',
            question: 'Where did golden chert stone blades come from?',
            response: 'High-grade banded chert was quarried around the Rohri Hills in Sindh and distributed across Indus cities for cutting and scraping.',
            evidenceBasis: 'Rohri Hills chert blade cores and blades across Indus sites.',
          },
        ],
      },
      {
        id: 'gan-herder-m',
        gender: 'male',
        roleTitle: 'Pastoral Dune Shepherd',
        craftOrActivity: 'Walking the dry Hakra channel path toward the caravan rest stalls',
        animationState: 'Walk',
        colorAccent: '#84cc16',
        position: [3.0, 0, -10.0],
        waypoints: [
          [-10.0, 0, -10.0],
          [12.0, 0, -10.0],
        ],
        speed: 2.0,
        propType: 'basket',
        greeting: 'Notice how we left the river channel dry sand with small pools here—without full digging, no one invents stone baths where evidence stops!',
        dialogueOptions: [
          {
            id: 'gan-hm1',
            question: 'Why does the Time Machine flag Ganweriwala as cautious?',
            response: 'Because Ganweriwala lacks full horizontal excavation, we keep its streets modest and honestly mark what remains untested.',
            evidenceBasis: 'Cautious archaeological reconstruction policy for unexcavated Cholistan mounds.',
          },
        ],
      },
      {
        id: 'gan-seal-guard',
        gender: 'male',
        roleTitle: 'Mound Saddle Sentinel',
        craftOrActivity: 'Patrolling the open central track between the western and eastern mounds',
        animationState: 'Walk',
        colorAccent: '#38bdf8',
        position: [0.5, 0, -2.0],
        waypoints: [
          [0.5, 0, 10.0],
          [0.5, 0, -12.0],
        ],
        speed: 2.1,
        propType: 'scroll',
        greeting: 'Standing midway between Harappa and Mohenjo-daro, travelers rest along the Hakra corridor before crossing the desert.',
        dialogueOptions: [
          {
            id: 'gan-sg1',
            question: 'Why is Ganweriwala’s spacing between Harappa and Mohenjo-daro notable?',
            response: 'Geographers note Ganweriwala lies almost equidistant (~400 km) between Mohenjo-daro and Harappa along the old Hakra course.',
            evidenceBasis: 'Regional settlement spacing studies across the Indus-Hakra plain.',
          },
        ],
      },
      {
        id: 'gan-grain-w',
        gender: 'female',
        roleTitle: 'Desert Millet Grinder (Woman)',
        craftOrActivity: 'Cleaning millet grain on a stone saddle-quern near the south huts',
        animationState: 'Work',
        colorAccent: '#ec4899',
        position: [-4.0, 0, 20.0],
        rotationY: 0.4,
        propType: 'basket',
        greeting: 'Hardy desert millet feeds caravan drovers cleanly even in years when winter rains barely moisten the Hakra silt.',
        dialogueOptions: [
          {
            id: 'gan-gw1',
            question: 'Did Cholistan towns rely on winter floods?',
            response: 'Settlement clustering along paleochannels indicates communities depended heavily on seasonal Hakra inundation and monsoon runoff.',
            evidenceBasis: 'Cholistan settlement distribution relative to Hakra paleochannels.',
          },
        ],
      },
      {
        id: 'gan-cart-driver',
        gender: 'male',
        roleTitle: 'Salt & Flint Driver',
        craftOrActivity: 'Checking leather water bags along the western saddle path',
        animationState: 'Walk',
        colorAccent: '#d97706',
        position: [-14.0, 0, 6.0],
        waypoints: [
          [-20.0, 0, 6.0],
          [-6.0, 0, 6.0],
        ],
        speed: 2.0,
        propType: 'basket',
        greeting: 'Packs of salt, bitumen, and pottery move faster across flat sandy silt once the summer floods recede.',
        dialogueOptions: [
          {
            id: 'gan-cd1',
            question: 'What kind of bricks appear in Cholistan test pits?',
            response: 'Small test trenches and surface erosion reveal baked brick fragments alongside sun-dried mud-brick wall footings.',
            evidenceBasis: 'Surface & 2007 sounding records at Ganweriwala.',
          },
        ],
      },
      {
        id: 'gan-bead-w',
        gender: 'female',
        roleTitle: 'Terracotta Bangle Weaver (Woman)',
        craftOrActivity: 'Stringing red clay bangles outside the eastern rest house',
        animationState: 'Work',
        colorAccent: '#a855f7',
        position: [15.0, 0, 14.0],
        rotationY: -1.4,
        propType: 'bead',
        greeting: 'Simple fired terracotta bangles outnumber expensive carnelian beads ten to one out here in the desert towns.',
        dialogueOptions: [
          {
            id: 'gan-bw1',
            question: 'What ornaments are most common on Cholistan surfaces?',
            response: 'Thousands of terracotta bangle fragments, terracotta cakes, and small faience shards litter the mound slopes.',
            evidenceBasis: 'Cholistan survey artifact counts.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'gan-mounds', label: 'Twin Desert Mounds', cameraPosition: [22, 16, 22], targetPosition: [0, 1.5, -4] },
      { id: 'gan-hakra', label: 'Dry Hakra Channel', cameraPosition: [14, 10, -14], targetPosition: [0, 0.5, -34] }
    );
  } else if (settlement.id === 'surkotada') {
    layoutSignature = 'surkotada-stone-rubble-bastions-garrison';
    // NO RIVER — Compact Kutch rocky corridor transit fortress!
    const surDeckY = 0.24;
    const rockyMound = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(36, surDeckY, 26)), basaltMat);
    rockyMound.position.set(0, surDeckY * 0.5, 0);
    rockyMound.receiveShadow = true;
    rootGroup.add(rockyMound);

    // Heavy Stone-Rubble Perimeter Walls + 4 Rectangular Corner Bastions!
    const wH = 3.4 * wallHeightScale;
    [
      [0, -12, 34, 1.6],
      [0, 12, 34, 1.6],
      [-16.5, 0, 1.6, 24],
      [16.5, 0, 1.6, 24],
    ].forEach(([wx, wz, ww, wd]) => {
      if (wz === 12) {
        // South Gate opening in center
        [-9.5, 9.5].forEach((sx) => {
          const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13, wH, 1.6)), basaltMat);
          wall.position.set(sx, surDeckY + wH * 0.5, 12);
          wall.castShadow = true;
          rootGroup.add(wall);
          registerProtected(sx - 6.6, sx + 6.6, 11.0, 13.0, 'surkotada-rampart');
          addCollider(sx - 6.5, sx + 6.5, 11.2, 12.8, 'surkotada-rampart');
        });
      } else {
        const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(ww, wH, wd)), basaltMat);
        wall.position.set(wx, surDeckY + wH * 0.5, wz);
        wall.castShadow = true;
        rootGroup.add(wall);
        registerProtected(wx - ww * 0.5 - 0.2, wx + ww * 0.5 + 0.2, wz - wd * 0.5 - 0.2, wz + wd * 0.5 + 0.2, 'surkotada-rampart');
        addCollider(wx - ww * 0.5, wx + ww * 0.5, wz - wd * 0.5, wz + wd * 0.5, 'surkotada-rampart');
      }
    });

    // 4 Corner Rectangular Bastions
    [
      [-16.5, -12],
      [16.5, -12],
      [-16.5, 12],
      [16.5, 12],
    ].forEach(([bx, bz]) => {
      const bast = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, wH * 1.25, 3.8)), basaltMat);
      bast.position.set(bx, surDeckY + wH * 0.62, bz);
      bast.castShadow = true;
      rootGroup.add(bast);
      registerProtected(bx - 2.0, bx + 2.0, bz - 2.0, bz + 2.0, 'surkotada-bastion');
      addCollider(bx - 1.9, bx + 1.9, bz - 1.9, bz + 1.9, 'surkotada-bastion');
    });

    // Internal Citadel Divider & Compact Garrison Storage Rooms (elevated cleanly on courtyard deck)
    (
      [
        [-8, -4, 5.2, 4.4, 2.5, 'south'],
        [-8, 5, 5.2, 4.4, 2.5, 'east'],
        [7, -4, 5.2, 4.4, 2.5, 'south'],
        [7, 5, 5.2, 4.4, 2.5, 'west'],
        [18, 17, 5.0, 4.2, 2.4, 'west'],
        [-18, 17, 5.0, 4.2, 2.4, 'east'],
      ] as Array<[number, number, number, number, number, 'north' | 'south' | 'east' | 'west']>
    )
      .slice(0, Math.round(6 * densityScale))
      .forEach(([x, z, w, d, h, door], idx) =>
        createOpenHouse(x, z, w, d, h * wallHeightScale, door, {
          matOverride: stoneMat,
          baseY: idx < 4 ? surDeckY : 0,
          skipProtectedCheck: idx < 4,
        })
      );

    const surShop = createMarketShop(4.8, 17.5, 0, awningTexC, 'copper_seals', 'sur-caravan-post');
    addTradePair(
      'sur-trade-1',
      surShop,
      {
        gender: 'male',
        roleTitle: 'Kutch Gatekeeper & Provisioner',
        craft: 'Logging stone weights and copper bars outside Surkotada’s south bastion',
        greeting: 'Travelers crossing Kutch check their packs at our stone gatehouse before taking the eastern road to Lothal.',
        dialogue: [
          {
            id: 'sur-sh1',
            question: 'Why is Surkotada shaped like a compact twin fortress?',
            response: 'Built atop a rocky outcrop (~1.4 hectares), its stone-rubble bastions controlled overland caravan passage into mainland Gujarat.',
            evidenceBasis: 'J.P. Joshi 1970–72 excavations at Surkotada.',
          },
        ],
        color: '#fb923c',
      },
      {
        gender: 'female',
        roleTitle: 'Caravan Pack Handler (Woman)',
        craft: 'Walking out the stone gateway to trade grain rations for copper pins',
        greeting: 'Crossing rocky Kutch takes sturdy leather water bags and bronze pins—we restock right outside the bastion.',
        dialogue: [
          {
            id: 'sur-buy1',
            question: 'Did Surkotada use mud brick inside its stone walls?',
            response: 'Builders laid compact mud-brick cores inside thick jackets of basalt and sandstone rubble quarried from this very ridge.',
            evidenceBasis: 'Dual mud-brick and stone rubble ramparts documented at Surkotada.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [0.0, 0, 8.0],
          [0.0, 0, 19.5],
          [4.8, 0, 19.5],
        ],
        returnPath: [
          [4.8, 0, 19.5],
          [0.0, 0, 19.5],
          [0.0, 0, 8.0],
        ],
        goodColor: '#b45309',
        propType: 'basket',
      }
    );

    activityCharacters.push(
      {
        id: 'sur-mason-m',
        gender: 'male',
        roleTitle: 'Basalt Rubble Wall Mason',
        craftOrActivity: 'Chiseling rough local sandstone blocks outside the bastion wall',
        animationState: 'Work',
        colorAccent: '#a8a29e',
        position: [-12.0, 0, 14.3],
        rotationY: 0.6,
        propType: 'hoe',
        greeting: 'Tight mud-brick blocks sit inside tough rocky stone-rubble jackets so even heavy Kutch winds can’t wear our fort down!',
        dialogueOptions: [
          {
            id: 'sur-mm1',
            question: 'How big was Surkotada compared to Dholavira?',
            response: 'Surkotada was a compact ~1.4-hectare fortified station designed to watch the overland trail rather than house tens of thousands.',
            evidenceBasis: 'Comparative Gujarat Harappan settlement size surveys.',
          },
        ],
      },
      {
        id: 'sur-water-w',
        gender: 'female',
        roleTitle: 'Rock Cistern Carrier (Woman)',
        craftOrActivity: 'Walking with red water jars along the south caravan road',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-6.0, 0, 14.6],
        waypoints: [
          [-14.0, 0, 14.6],
          [8.0, 0, 14.6],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Storing sweet rainwater in plastered rock pits before dry winter sets in keeps guards and pack donkeys supplied.',
        dialogueOptions: [
          {
            id: 'sur-ww1',
            question: 'What pottery change appears in Surkotada’s later levels?',
            response: 'In Period IC, classic Harappan wares mix with white-painted black-and-red wares typical of regional Ahar/Saurashtra groups.',
            evidenceBasis: 'Surkotada Period IA–IC ceramic sequence (ASI).',
          },
        ],
      },
      {
        id: 'sur-bones-scholar-note',
        gender: 'female',
        roleTitle: 'Pack-Animal Herder (Woman)',
        craftOrActivity: 'Feeding wild ass and donkey pack trains outside the east gate',
        animationState: 'Work',
        colorAccent: '#84cc16',
        position: [13.0, 0, 14.4],
        rotationY: -1.2,
        propType: 'basket',
        greeting: 'Tough wild Kutch donkeys carry heavy saddlebags straight across salt flats where spoked ox-carts would bog down.',
        dialogueOptions: [
          {
            id: 'sur-he1',
            question: 'What pack-animal bones sparked debate at Surkotada?',
            response: 'Isolated equid teeth from Surkotada led to scholarly debate over whether they belonged to wild ass (*Equus hemionus*), donkey, or early horse.',
            evidenceBasis: 'Sandor Bokonyi / Richard Meadow equid morphology debate at Surkotada.',
          },
        ],
      },
      {
        id: 'sur-guard-west',
        gender: 'male',
        roleTitle: 'Corner Bastion Lookout',
        craftOrActivity: 'Walking along the rocky south parapet path',
        animationState: 'Walk',
        colorAccent: '#f97316',
        position: [0.0, 0, 15.6],
        waypoints: [
          [-10.0, 0, 15.6],
          [10.0, 0, 15.6],
        ],
        speed: 2.0,
        propType: 'scroll',
        greeting: 'From our four corner bastions we spot rising dust plumes from arriving Gujarat caravans kilometers away.',
        dialogueOptions: [
          {
            id: 'sur-gw1',
            question: 'Why did Surkotada have corner bastions?',
            response: 'Square projecting stone bastions reinforced weak corners and monitored traffic along the narrow overland corridor into mainland Gujarat.',
            evidenceBasis: 'Surkotada citadel & residential bastions plan.',
          },
        ],
      },
      {
        id: 'sur-potter-w',
        gender: 'female',
        roleTitle: 'Cemetery Urn Maker (Woman)',
        craftOrActivity: 'Polishing large grey and red burial pots beside the east room',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [12.0, 0, 21.0],
        rotationY: 2.5,
        propType: 'pot',
        greeting: 'Unlike extended graves at Harappa, families near Surkotada sometimes covered cremated remains under tall stone slabs and pots.',
        dialogueOptions: [
          {
            id: 'sur-pw1',
            question: 'What burial style was documented near Surkotada?',
            response: 'Excavators uncovered pot burials containing post-cremation bone fragments tucked under heavy stone capstones outside the fort.',
            evidenceBasis: 'Surkotada cemetery trench finds (J.P. Joshi).',
          },
        ],
      },
      {
        id: 'sur-copper-scout',
        gender: 'male',
        roleTitle: 'Caravan Guard',
        craftOrActivity: 'Patrolling between the west store and south marketplace',
        animationState: 'Walk',
        colorAccent: '#38bdf8',
        position: [-10.0, 0, 19.0],
        waypoints: [
          [-12.0, 0, 22.0],
          [2.0, 0, 22.0],
        ],
        speed: 2.1,
        propType: 'basket',
        greeting: 'Agate beads heading out of Lothal pass right past Surkotada’s basalt gates on their journey up to Sindh.',
        dialogueOptions: [
          {
            id: 'sur-cs1',
            question: 'Did Surkotada use standard Indus weights and seals?',
            response: 'Yes—steatite script seals, cubical chert weights, and classic painted Harappan pottery appear right from Period IA.',
            evidenceBasis: 'Excavated Indus seals & stone weights at Surkotada.',
          },
        ],
      },
      {
        id: 'sur-bead-w',
        gender: 'female',
        roleTitle: 'Kutch Shell Stringer (Woman)',
        craftOrActivity: 'Drilling tiny white shell disc beads outside the west doorway',
        animationState: 'Work',
        colorAccent: '#ec4899',
        position: [-12.0, 0, 21.0],
        rotationY: 0.9,
        propType: 'bead',
        greeting: 'Travelers swap small shell necklaces and steatite beads for fresh dates and goatsmilk cheese before heading east.',
        dialogueOptions: [
          {
            id: 'sur-bw1',
            question: 'Was Surkotada near shallow sea channels too?',
            response: 'Yes—Higher ancient Little Rann waters meant Surkotada sat close to seasonal backwaters linking Kutch islands to Saurashtra.',
            evidenceBasis: 'Little Rann paleogeographic studies around Surkotada.',
          },
        ],
      },
      {
        id: 'sur-storekeeper',
        gender: 'male',
        roleTitle: 'Ration Jar Counter',
        craftOrActivity: 'Inspecting barley jars near the central stone ramp',
        animationState: 'Work',
        colorAccent: '#eab308',
        position: [0.0, 0, 22.5],
        rotationY: 3.1,
        propType: 'pot',
        greeting: 'Keeping clean records of barley rations inside our citadel storerooms keeps the garrison ready year-round.',
        dialogueOptions: [
          {
            id: 'sur-sk1',
            question: 'Why are Surkotada rooms built tightly around courtyards?',
            response: 'Tight stone-walled room clusters sheltered families and provisions cleanly inside the compact hilltop fort.',
            evidenceBasis: 'Surkotada residential enclosure plan.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'sur-bastion', label: 'Stone Bastions', cameraPosition: [22, 14, 24], targetPosition: [0, 2.5, 0] },
      { id: 'sur-gate', label: 'South Caravan Gate', cameraPosition: [6, 10, 28], targetPosition: [2, 1, 14] }
    );
  } else if (settlement.id === 'sutkagendor') {
    layoutSignature = 'sutkagendor-makran-bedrock-coast-inlet';
    // Ancient Arabian Sea coastal inlet along far West (x = -46..-26)!
    createRiverOrSea(-42, 0, 26, 220, 0, true, false);

    // Massive Battered Sloping Stone Citadel Rampart anchored onto rocky Makran ridge around [0, 0, -3]
    const bedrock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 1.8, 20)), basaltMat);
    bedrock.position.set(2, 0.9, -4);
    rootGroup.add(bedrock);
    registerProtected(-12.5, 16.5, -14.5, 6.5, 'sut-bedrock');

    const slopeWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 3.6 * wallHeightScale, 2.6)), stoneMat);
    slopeWall.position.set(2, 1.8 + 1.8 * wallHeightScale, -12);
    const westWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 3.6 * wallHeightScale, 18)), stoneMat);
    westWall.position.set(-9.5, 1.8 + 1.8 * wallHeightScale, -4);
    slopeWall.castShadow = true;
    westWall.castShadow = true;
    rootGroup.add(slopeWall, westWall);
    [-9.5, 2, 13.5].forEach((bx) => {
      const buttress = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 2.6 * wallHeightScale, 1.4)), stoneMat);
      buttress.position.set(bx, 1.8 + 1.3 * wallHeightScale, -10.5);
      buttress.castShadow = true;
      rootGroup.add(buttress);
    });
    addCollider(-10.5, 14.5, -13.6, -9.6, 'sut-north-rampart');
    addCollider(-11.2, -7.8, -13.5, 5.5, 'sut-west-rampart');

    // Modest coastal relay sheds in sandy lower terrace
    (
      [
        [-8, 10, 5.2, 4.4, 2.4, 'east'],
        [4, 10, 5.2, 4.4, 2.4, 'west'],
        [14, 10, 5.0, 4.2, 2.3, 'north'],
        [-8, 19, 5.0, 4.2, 2.3, 'north'],
        [4, 19, 5.0, 4.2, 2.3, 'north'],
      ] as Array<[number, number, number, number, number, 'north' | 'south' | 'east' | 'west']>
    )
      .slice(0, Math.round(5 * densityScale))
      .forEach(([x, z, w, d, h, door]) => createOpenHouse(x, z, w, d, h * wallHeightScale, door, { matOverride: stoneMat }));

    const sutShop = createMarketShop(11.5, 3.5, -Math.PI * 0.5, awningTexB, 'maritime_goods', 'sut-coastal-depot');
    addTradePair(
      'sut-trade-1',
      sutShop,
      {
        gender: 'male',
        roleTitle: 'Makran Anchorage Quartermaster',
        craft: 'Supplying coastal sailors with dried dates, water jars, and copper hooks',
        greeting: 'Sailing boats hugging the Makran cliffs toward Oman put in below our stone ridge for fresh water and grain.',
        dialogue: [
          {
            id: 'sut-sh1',
            question: 'Why did ships need an Indus outpost on the barren Makran coast?',
            response: 'Ancient boats stayed close to shore—Makran outposts provided sheltered anchorages, freshwater wells, and rations on voyages toward the Gulf.',
            evidenceBasis: 'George Dales Makran coastal geomorphological & survey findings.',
          },
        ],
        color: '#34d399',
      },
      {
        gender: 'female',
        roleTitle: 'Coastal Water & Jar Carrier (Woman)',
        craft: 'Walking from the lower compound to trade dates for clay water amphorae',
        greeting: 'Sturdy red Harappan water jars survive rocky sea swells—every captain loads extra before heading west.',
        dialogue: [
          {
            id: 'sut-buy1',
            question: 'Where is the Arabian Sea relative to Sutkagendor today?',
            response: 'Four millennia of tectonic uplift and river siltation pushed the sea nearly 50 km south, leaving this coastal wall far inland today.',
            evidenceBasis: 'Paleocoastline reconstructions of the Dasht plain.',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [-2.0, 0, 14.0],
          [-2.0, 0, 3.5],
          [9.0, 0, 3.5],
        ],
        returnPath: [
          [9.0, 0, 3.5],
          [-2.0, 0, 3.5],
          [-2.0, 0, 14.0],
        ],
        goodColor: '#38bdf8',
        propType: 'pot',
      }
    );

    activityCharacters.push(
      {
        id: 'sut-harbor-lookout',
        gender: 'male',
        roleTitle: 'Makran Cliff Signalman',
        craftOrActivity: 'Walking the open terrace below the battered stone rampart',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-10.0, 0, 4.0],
        waypoints: [
          [-18.0, 0, 4.0],
          [8.0, 0, 4.0],
        ],
        speed: 2.0,
        propType: 'scroll',
        greeting: 'Five thousand years ago, Arabian Sea waters lapped right beneath these Makran cliffs before silt pushed the shoreline southward!',
        dialogueOptions: [
          {
            id: 'sut-hl1',
            question: 'Why is Sutkagendor far inland from the ocean today?',
            response: 'Coastal uplift and river sedimentation along the Dasht River valley shifted the Makran shoreline over 50 kilometers southward since the Bronze Age.',
            evidenceBasis: 'George Dales 1960 Makran coastal survey.',
          },
        ],
      },
      {
        id: 'sut-net-mender-w',
        gender: 'female',
        roleTitle: 'Coastal Net & Basket Weaver (Woman)',
        craftOrActivity: 'Knotting palm-fiber fishing nets along the western inlet beach',
        animationState: 'Work',
        colorAccent: '#14b8a6',
        position: [-20.0, 0, 8.0],
        rotationY: -1.5,
        propType: 'basket',
        greeting: 'Strong palm-fiber cords mend both fishing nets and ship rigging when coastal boats moor below our ridge.',
        dialogueOptions: [
          {
            id: 'sut-nm1',
            question: 'What marine shells appear in Makran Indus sites?',
            response: 'Shells used for bangles and inlays alongside dried fish bones show everyday coastal harvesting at western outposts.',
            evidenceBasis: 'Makran coastal archaeological surveys (Sutkagendor & Sotka Koh).',
          },
        ],
      },
      {
        id: 'sut-water-w2',
        gender: 'female',
        roleTitle: 'Dasht Oasis Water Carrier (Woman)',
        craftOrActivity: 'Walking between the lower stone huts carrying terracotta water flasks',
        animationState: 'Walk',
        colorAccent: '#38bdf8',
        position: [-2.0, 0, 14.5],
        waypoints: [
          [-12.0, 0, 14.5],
          [12.0, 0, 14.5],
        ],
        speed: 1.9,
        propType: 'pot',
        greeting: 'Out here on the arid Makran coast, sweet well water is worth more to passing mariners than a basket of copper.',
        dialogueOptions: [
          {
            id: 'sut-ww2',
            question: 'Why did sailors stop along the Makran shore?',
            response: 'Bronze Age boats followed coastlines closely and had to put ashore regularly for fresh water, firewood, and calm night anchorages.',
            evidenceBasis: 'Ancient Arabian Sea littoral voyaging reconstructions.',
          },
        ],
      },
      {
        id: 'sut-bangle-maker',
        gender: 'female',
        roleTitle: 'Coastal Shell Polisher (Woman)',
        craftOrActivity: 'Rubbing clam and conch shells smooth outside the lower huts',
        animationState: 'Work',
        colorAccent: '#ec4899',
        position: [12.0, 0, 16.0],
        rotationY: 2.3,
        propType: 'bead',
        greeting: 'Sailors trade red carnelian beads up the coast for copper tools, lapis, and cool water skins.',
        dialogueOptions: [
          {
            id: 'sut-bm1',
            question: 'What Indus items were excavated at Sutkagendor?',
            response: 'Trenches by Aurel Stein and George Dales revealed painted Indus pottery, copper arrowheads, shell bangles, and mud-brick terraces.',
            evidenceBasis: 'Stein 1928 & Dales 1960 excavations at Sutkagendor.',
          },
        ],
      },
      {
        id: 'sut-date-packer',
        gender: 'male',
        roleTitle: 'Omani Date & Dried Fish Packer',
        craftOrActivity: 'Storing sealed date baskets along the sandy quay track',
        animationState: 'Walk',
        colorAccent: '#d97706',
        position: [2.0, 0, 6.0],
        waypoints: [
          [2.0, 0, 15.0],
          [2.0, 0, 1.0],
        ],
        speed: 2.0,
        propType: 'basket',
        greeting: 'Black bitumen-coated reed baskets survive rolling sea spray cleanly when captains sail westward toward Oman.',
        dialogueOptions: [
          {
            id: 'sut-dp1',
            question: 'How did Indus ships waterproof their baskets and hulls?',
            response: 'Bitumen-impregnated reed mats bearing barnacle scars discovered in Oman confirm ancient reed-plank boats were caulked with pitch.',
            evidenceBasis: 'Bitumen boat fragments excavated at Ras al-Jinz (Oman).',
          },
        ],
      },
      {
        id: 'sut-stone-repairer',
        gender: 'male',
        roleTitle: 'Bedrock Terrace Mason',
        craftOrActivity: 'Fitting sloping stone wall blocks onto the dark Makran ridge',
        animationState: 'Work',
        colorAccent: '#78716c',
        position: [-4.0, 0, 6.0],
        rotationY: 3.1,
        propType: 'hoe',
        greeting: 'Notice how our thick stone rampart sits right atop jagged bedrock—built to shrug off sea gales and desert raiders alike.',
        dialogueOptions: [
          {
            id: 'sut-sr1',
            question: 'How thick are the stone citadel walls at Sutkagendor?',
            response: 'George Dales measured battered mud-and-stone walls over 7 meters thick at the base anchored straight onto natural rock.',
            evidenceBasis: 'Dales architectural section of Sutkagendor citadel wall.',
          },
        ],
      },
      {
        id: 'sut-sailor-m',
        gender: 'male',
        roleTitle: 'Western Gulf Navigator',
        craftOrActivity: 'Walking toward the inlet beach checking wooden boat oars',
        animationState: 'Walk',
        colorAccent: '#06b6d4',
        position: [-14.0, 0, 15.0],
        waypoints: [
          [-22.0, 0, 15.0],
          [-8.0, 0, 15.0],
        ],
        speed: 2.2,
        propType: 'basket',
        greeting: 'Wait for gentle winter northeast monsoon winds and boats skim smoothly west along Iran toward the Gulf!',
        dialogueOptions: [
          {
            id: 'sut-sm1',
            question: 'Why does Sutkagendor count as the westernmost Indus post?',
            response: 'Located near Pakistan’s western border in Balochistan, it marks the western frontier of Harappan coastal outposts.',
            evidenceBasis: 'Geographic distribution of Harappan settlements.',
          },
        ],
      },
      {
        id: 'sut-cautious-potter',
        gender: 'female',
        roleTitle: 'Borderland Terracotta Potter (Woman)',
        craftOrActivity: 'Setting out red Harappan dishes beside the lower coastal lane',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [-14.0, 0, 21.0],
        rotationY: 0.4,
        propType: 'pot',
        greeting: 'Even way out here on the Makran borderland, our potters turn familiar Indus dish-on-stand bowls by hand and wheel.',
        dialogueOptions: [
          {
            id: 'sut-cp1',
            question: 'Why are inner neighborhoods at Sutkagendor lightly sketched?',
            response: 'Heavy erosion and limited trench openings mean large parts of the lower town plan remain unmapped, shown cautiously here.',
            evidenceBasis: 'Limited extent of Sutkagendor lower-town excavations.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'sut-citadel', label: 'Makran Stone Citadel', cameraPosition: [18, 13, 18], targetPosition: [0, 3, -4] },
      { id: 'sut-coast', label: 'Ancient Sea Inlet', cameraPosition: [-20, 12, 16], targetPosition: [-40, 1, 0] }
    );
  } else if (settlement.id === 'alamgirpur') {
    layoutSignature = 'alamgirpur-hindon-late-wattle-daub-village';
    // Lush eastern Hindon river on East (x = +34..+52) — NO brick citadel or stone fortress!
    createRiverOrSea(42, 0, 18, 220, -0.08, true, false);
    const dirtLane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.2, 54)), dirtPathMat);
    dirtLane.rotateX(-Math.PI / 2);
    dirtLane.rotation.z = 0.22;
    dirtLane.position.set(0, 0.02, 2);
    rootGroup.add(dirtLane);

    // Blend of 5 circular wattle-and-daub huts & 4 small mud-brick Late Harappan homes (rural transformation!)
    createRoundThatchHut(-10, -4, 2.3, 2.0);
    createRoundThatchHut(-14, 5, 2.1, 1.9);
    createRoundThatchHut(10, -8, 2.2, 2.0);
    createRoundThatchHut(13, 11, 2.3, 2.0);
    createRoundThatchHut(-6, 16, 2.1, 1.9);

    (
      [
        [-5, 2, 4.8, 4.2, 2.2, 'east'],
        [6, 1, 5.0, 4.2, 2.3, 'west'],
        [8, -17, 4.6, 4.0, 2.2, 'south'],
        [-12, -14, 4.8, 4.0, 2.2, 'east'],
      ] as Array<[number, number, number, number, number, 'north' | 'south' | 'east' | 'west']>
    )
      .slice(0, Math.round(4 * densityScale))
      .forEach(([x, z, w, d, h, door]) => createOpenHouse(x, z, w, d, h, door, { matOverride: mudBrickMat }));

    createKilnAndWheel(3, -10, 1);
    registerProtected(1.0, 7.2, -12.0, -8.0, 'ala-kiln');
    createField(20, 4, 12, 11, false, '#65a30d');
    [
      [-20, 14, 1.2],
      [24, -18, 1.25],
      [-22, -20, 1.15],
      [26, 20, 1.2],
    ].forEach(([tx, tz, sc]) => createTree(tx, tz, sc));

    const alaShop = createMarketShop(1.5, 8.5, 0, awningTexA, 'beads_cloth', 'ala-cloth-pottery');
    addTradePair(
      'ala-trade-1',
      alaShop,
      {
        gender: 'female',
        roleTitle: 'Hindon Cloth & Pottery Weaver (Woman)',
        craft: 'Displaying woven cotton cloth and red dish-on-stand bowls',
        greeting: 'Cities to the west grew quieter, yet here beside the Hindon River our looms and pottery wheels keep spinning!',
        dialogue: [
          {
            id: 'ala-sh1',
            question: 'How do archaeologists know people wove cotton cloth at Alamgirpur?',
            response: 'Wet pottery bases pressed onto coarsely woven cloth before firing preserved clear fabric thread impressions right in the fired clay.',
            evidenceBasis: 'Cloth-impressed pottery troughs excavated at Alamgirpur.',
          },
        ],
        color: '#a855f7',
      },
      {
        gender: 'female',
        roleTitle: 'Doab Rice & Barley Harvester (Woman)',
        craft: 'Walking from the eastern huts to trade grain for dish-on-stand bowls',
        greeting: 'We grow barley, rice, and pulses along the Hindon floodwater—no giant stone walls needed in our village.',
        dialogue: [
          {
            id: 'ala-buy1',
            question: 'What changed in Late Harappan Doab villages like Alamgirpur?',
            response: 'People built lighter mud-brick and thatched wattle-and-daub homes, keeping familiar dish-on-stand pottery while dropping square seals.',
            evidenceBasis: '2008 Alamgirpur Cambridge/BHU stratigraphic re-excavations.',
          },
        ],
        color: '#84cc16',
        approachPath: [
          [12.0, 0, 4.0],
          [1.5, 0, 10.6],
        ],
        returnPath: [
          [1.5, 0, 10.6],
          [12.0, 0, 4.0],
        ],
        goodColor: '#e11d48',
        propType: 'basket',
      }
    );

    activityCharacters.push(
      {
        id: 'ala-thatcher-m',
        gender: 'male',
        roleTitle: 'Reed Hut Thatcher',
        craftOrActivity: 'Binding dry river reed bundles for round wattle-and-daub roofs',
        animationState: 'Work',
        colorAccent: '#84cc16',
        position: [-10.0, 0, 10.0],
        rotationY: 0.9,
        propType: 'hoe',
        greeting: 'Round thatched huts stay cool under humid Ganga-Yamuna breezes and spring up cleanly between monsoon floods!',
        dialogueOptions: [
          {
            id: 'ala-tm1',
            question: 'Why do both round huts and mud-brick rooms appear at Alamgirpur?',
            response: 'Excavations recorded post-hole circular wattle-and-daub structures alongside modest mud-brick walls in the Late Harappan village.',
            evidenceBasis: 'Alamgirpur Late Harappan architectural levels (ASI / BHU-Cambridge).',
          },
        ],
      },
      {
        id: 'ala-rice-farmer-m',
        gender: 'male',
        roleTitle: 'Doab Rice & Barley Cultivator',
        craftOrActivity: 'Tending damp green rice plots east of the huts',
        animationState: 'Work',
        colorAccent: '#22c55e',
        position: [17.0, 0, 5.0],
        rotationY: -1.4,
        propType: 'hoe',
        greeting: 'Up here near the Hindon River, monsoon rains let families harvest summer rice alongside winter wheat and barley.',
        dialogueOptions: [
          {
            id: 'ala-rf1',
            question: 'What crops did archaeologists recover at Alamgirpur?',
            response: 'Flotation samples yielded barley, wheat, rice, horsegram, and green-gram pulses typical of multi-season Doab agriculture.',
            evidenceBasis: '2008 Alamgirpur archaeobotanical flotation results.',
          },
        ],
      },
      {
        id: 'ala-water-w',
        gender: 'female',
        roleTitle: 'Hindon River Water Carrier (Woman)',
        craftOrActivity: 'Walking between the river bank and village hearth with water jars',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-8.0, 0, -4.0],
        waypoints: [
          [-18.0, 0, -4.0],
          [2.0, 0, -4.0],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Notice no towering baked-brick drains or square unicorn seals here—Late Harappan families lived in quieter river villages.',
        dialogueOptions: [
          {
            id: 'ala-ww1',
            question: 'How did daily village life change in Late Harappan times?',
            response: 'Long-distance seal administration and planned urban drains declined after 1900 BCE while rural farming villages expanded eastward.',
            evidenceBasis: 'Mature-to-Late Harappan ruralization pattern in Upper Ganga-Yamuna Doab.',
          },
        ],
      },
      {
        id: 'ala-kiln-potter-m',
        gender: 'male',
        roleTitle: 'Late Harappan Kiln Master',
        craftOrActivity: 'Stoking a gentle red-ware pottery kiln north of the huts',
        animationState: 'Work',
        colorAccent: '#f97316',
        position: [1.5, 0, -10.5],
        rotationY: 0.4,
        propType: 'pot',
        greeting: 'Our tall dish-on-stand stems carry on old Harappan shapes, mixed now with local painted red pottery styles.',
        dialogueOptions: [
          {
            id: 'ala-kp1',
            question: 'Does Alamgirpur pottery stay purely Harappan?',
            response: 'Yes and no: Harappan dish-on-stands and perforated jars persist alongside regional Late Harappan/OCP decorative traits.',
            evidenceBasis: 'Alamgirpur Period I ceramic typology.',
          },
        ],
      },
      {
        id: 'ala-cotton-spinner-w',
        gender: 'female',
        roleTitle: 'Spindle-Whorl Spinner (Woman)',
        craftOrActivity: 'Walking down the village path spinning cotton thread',
        animationState: 'Walk',
        colorAccent: '#a855f7',
        position: [0.0, 0, 14.0],
        waypoints: [
          [0.0, 0, 20.0],
          [0.0, 0, 4.0],
        ],
        speed: 1.9,
        propType: 'bead',
        greeting: 'Baked clay spindle whorls spin cotton yarn crisp and even before mothers weave rough sacks and cloths.',
        dialogueOptions: [
          {
            id: 'ala-cs1',
            question: 'What weaving evidence came from Alamgirpur?',
            response: 'Teracotta spindle whorls and distinct woven-cloth impressions stamped onto wet pottery troughs confirmed local textile work.',
            evidenceBasis: 'Excavated textile impressions & spindle whorls at Alamgirpur.',
          },
        ],
      },
      {
        id: 'ala-terracotta-w',
        gender: 'female',
        roleTitle: 'Terracotta Cake Baker (Woman)',
        craftOrActivity: 'Pressing triangular clay hearth cakes beside the mud-brick doorway',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [1.0, 0, 2.0],
        rotationY: 1.8,
        propType: 'pot',
        greeting: 'Triangular clay cakes hold heat cleanly in cooking hearths just as our grandmothers taught back in older towns to the west.',
        dialogueOptions: [
          {
            id: 'ala-tw1',
            question: 'What are Indus triangular terracotta cakes?',
            response: 'Triangular baked clay pieces appear across Harappan sites—commonly used for hearth heat retention, floor paving, or craft furnaces.',
            evidenceBasis: 'Triangular terracotta cakes found in Alamgirpur trenches.',
          },
        ],
      },
      {
        id: 'ala-cattle-m',
        gender: 'male',
        roleTitle: 'Doab Zebu Herdsman',
        craftOrActivity: 'Walking the eastern grazing trail carrying green fodder',
        animationState: 'Walk',
        colorAccent: '#eab308',
        position: [11.0, 0, -4.0],
        waypoints: [
          [14.0, 0, -14.0],
          [14.0, 0, 10.0],
        ],
        speed: 2.0,
        propType: 'basket',
        greeting: 'Lush grass along the Hindon keeps humped cattle fat all winter—plenty of milk and butter for the village!',
        dialogueOptions: [
          {
            id: 'ala-cm1',
            question: 'Why does Alamgirpur mark the eastern edge of Indus settlement?',
            response: 'Located near Meerut beside the Hindon tributary of the Yamuna, it stands as the easternmost major Harappan horizon site.',
            evidenceBasis: 'Geographic survey of Harappan eastern extension.',
          },
        ],
      },
      {
        id: 'ala-bead-w',
        gender: 'female',
        roleTitle: 'Faience Pendant Collector (Woman)',
        craftOrActivity: 'Showing blue-green faience and steatite beads by the south hut',
        animationState: 'Work',
        colorAccent: '#06b6d4',
        position: [-5.5, 0, 19.0],
        rotationY: 0.5,
        propType: 'bead',
        greeting: 'A few cherished turquoise faience bangles and agate beads still reach our village along river footpaths from the west.',
        dialogueOptions: [
          {
            id: 'ala-bw1',
            question: 'Did small personal ornaments continue in Late Harappan villages?',
            response: 'Yes—steatite micro-beads, faience bangles, and copper pins appear modestly even after grand urban trade declined.',
            evidenceBasis: 'Alamgirpur Period I small finds.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'ala-village', label: 'Hindon Village Huts', cameraPosition: [18, 12, 20], targetPosition: [0, 1, 2] },
      { id: 'ala-fields', label: 'Doab River Plots', cameraPosition: [28, 11, 18], targetPosition: [22, 1, 4] }
    );
  } else if (settlement.id === 'manda') {
    layoutSignature = 'manda-chenab-foothill-deodar-timber-pines';
    // Fast rushing snowmelt Chenab River along East + Pine conifer forest!
    createRiverOrSea(38, 0, 20, 230, -0.15, true, false);

    // Cobble-retaining foothill terrace (flush 0.22m stone terrace under all outpost cabins & log yard)
    const manTerraceY = 0.22;
    const t1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, manTerraceY, 27)), stoneMat);
    t1.position.set(-4, manTerraceY * 0.5, -2.5);
    t1.receiveShadow = true;
    rootGroup.add(t1);

    // Stacked Deodar Cedar Timber Yards & River Log Piles around [5..17, 0.22, -5.2]
    for (let stack = 0; stack < 3; stack++) {
      for (let row = 0; row < 4; row++) {
        const log = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.24, 4.8, 8)), darkWoodMat);
        log.rotation.z = Math.PI * 0.5;
        log.position.set(5.5 + stack * 5.2, manTerraceY + 0.24 + (row > 2 ? 0.35 : 0), -5.2 + (row % 3) * 0.52);
        log.castShadow = true;
        rootGroup.add(log);
      }
      const lx = 5.5 + stack * 5.2;
      addCollider(lx - 2.5, lx + 2.5, -5.6, -3.7, 'manda-log-pile');
    }
    registerProtected(2.8, 19.0, -6.2, -3.4, 'manda-timber-yard');

    // 5 Modest River-Cobble Outpost Buildings cleanly seated on cobble terrace
    (
      [
        [-8, -5, 5.2, 4.4, 2.5, 'south'],
        [-15, -5, 4.8, 4.2, 2.4, 'east'],
        [-6, 8, 5.4, 4.4, 2.5, 'north'],
        [4, 8, 5.0, 4.2, 2.4, 'north'],
        [-14, 8, 4.8, 4.2, 2.4, 'east'],
      ] as Array<[number, number, number, number, number, 'north' | 'south' | 'east' | 'west']>
    )
      .slice(0, Math.round(5 * densityScale))
      .forEach(([x, z, w, d, h, door]) =>
        createOpenHouse(x, z, w, d, h * wallHeightScale, door, {
          matOverride: stoneMat,
          baseY: manTerraceY,
          skipProtectedCheck: true,
        })
      );

    // Himalayan Pine Trees!
    [
      [-26, -18, 1.35],
      [-28, 6, 1.25],
      [-22, 22, 1.2],
      [18, -22, 1.3],
      [22, 18, 1.15],
      [-8, -24, 1.3],
    ].forEach(([tx, tz, sc]) => createTree(tx, tz, sc, 'pine'));

    const manShop = createMarketShop(1.5, 15.5, 0, awningTexB, 'copper_seals', 'man-timber-post');
    addTradePair(
      'man-trade-1',
      manShop,
      {
        gender: 'male',
        roleTitle: 'Chenab Timber & Copper Factor',
        craft: 'Measuring cedar log rafts and mountain copper pins',
        greeting: 'Snowmelt waters rush down the Chenab right past Manda—our mountain timber keeps lowland city roofs strong!',
        dialogue: [
          {
            id: 'man-sh1',
            question: 'What did Manda trade southward down the Chenab?',
            response: 'Rot-resistant Himalayan deodar cedar beams, pine timber, and mountain minerals moved downstream toward Harappa and Sindh.',
            evidenceBasis: 'Identification of Himalayan *Cedrus deodara* wood charcoal at Harappa and Mohenjo-daro.',
          },
        ],
        color: '#60a5fa',
      },
      {
        gender: 'female',
        roleTitle: 'Foothill Potter (Woman)',
        craft: 'Walking from the cobble terrace to trade red storage jars for copper pins',
        greeting: 'Even up here in the pine foothills, we shape red Harappan jars and pin our cloaks with double-spiral copper pins.',
        dialogue: [
          {
            id: 'man-buy1',
            question: 'What small finds proved Manda belonged to the Indus network?',
            response: 'Excavators uncovered classic Harappan red wares, triangular terracotta cakes, a spiral-headed copper pin, and an unfinished seal.',
            evidenceBasis: 'J.P. Joshi 1976–77 trench finds at Manda (Akhnoor).',
          },
        ],
        color: '#ec4899',
        approachPath: [
          [-6.0, 0, 12.0],
          [1.5, 0, 17.6],
        ],
        returnPath: [
          [1.5, 0, 17.6],
          [-6.0, 0, 12.0],
        ],
        goodColor: '#b45309',
        propType: 'pot',
      }
    );

    activityCharacters.push(
      {
        id: 'man-logger-m',
        gender: 'male',
        roleTitle: 'Deodar Cedar Feller',
        craftOrActivity: 'Hauling trimmed pine & cedar logs toward the river timber stack',
        animationState: 'Walk',
        colorAccent: '#d97706',
        position: [12.0, 0, 3.0],
        waypoints: [
          [20.0, 0, 3.0],
          [4.0, 0, 3.0],
        ],
        speed: 2.0,
        propType: 'hoe',
        greeting: 'Thick fragrant Himalayan cedar logs grow straight up those misty ridges—tie them into rafts and the Chenab shoots them south!',
        dialogueOptions: [
          {
            id: 'man-lm1',
            question: 'How do we know lowland cities used wood from foothills like Manda?',
            response: 'Microscopic wood-charcoal identification at Harappa and Mohenjo-daro matched highland Himalayan *Cedrus deodara* and pine species.',
            evidenceBasis: 'Archaeobotanical timber identification in Indus urban sites.',
          },
        ],
      },
      {
        id: 'man-water-w',
        gender: 'female',
        roleTitle: 'Chenab Snowmelt Water Carrier (Woman)',
        craftOrActivity: 'Carrying chilly mountain river water across the lower cobble terrace',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [-4.0, 0, 14.0],
        waypoints: [
          [-16.0, 0, 14.0],
          [10.0, 0, 14.0],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Mind the cold spray when spring snow melts off the Pir Panjal! Manda’s Chenab bends thunder louder than any lowland canal.',
        dialogueOptions: [
          {
            id: 'man-ww1',
            question: 'Why did Indus communities place an outpost at Akhnoor (Manda)?',
            response: 'Sitting right where the Chenab exits the Himalayan foothills onto the plains, Manda controlled timber rafting at the river mouth.',
            evidenceBasis: 'J.P. Joshi 1976–77 survey of Manda’s foothill position.',
          },
        ],
      },
      {
        id: 'man-cobble-mason',
        gender: 'male',
        roleTitle: 'River-Cobble Terrace Builder',
        craftOrActivity: 'Packing smooth rounded Chenab river cobbles into terrace walls',
        animationState: 'Work',
        colorAccent: '#78716c',
        position: [-12.0, manTerraceY, 2.0],
        rotationY: 0.8,
        propType: 'hoe',
        greeting: 'Why bake mud bricks up here on rocky slopes when the roaring Chenab piles up sturdy rounded cobbles right at our doorstep?',
        dialogueOptions: [
          {
            id: 'man-cm1',
            question: 'What material did builders use at Manda?',
            response: 'Excavations recorded wall foundations built from abundant local Chenab river pebbles and boulders bound in mud mortar.',
            evidenceBasis: 'Manda Period I river-cobble architecture.',
          },
        ],
      },
      {
        id: 'man-spiral-smith',
        gender: 'male',
        roleTitle: 'Double-Spiral Pin Coppersmith',
        craftOrActivity: 'Coiling copper cloak-pin tips near the timber yard',
        animationState: 'Work',
        colorAccent: '#f97316',
        position: [12.0, 0, 13.0],
        rotationY: -1.3,
        propType: 'bead',
        greeting: 'Northern highland travelers trade copper wire pins with twin spiral coils—sturdy enough to pin thick mountain wool cloaks!',
        dialogueOptions: [
          {
            id: 'man-ss1',
            question: 'Why is the Manda double-spiral copper pin famous?',
            response: 'Double-spiral copper pins echo northern Eurasian and Central Asian metal traditions, showing Manda’s foothill crossroads role.',
            evidenceBasis: 'Double-spiral-headed copper pin excavated at Manda.',
          },
        ],
      },
      {
        id: 'man-herder-w',
        gender: 'female',
        roleTitle: 'Mountain Wool Spinner (Woman)',
        craftOrActivity: 'Walking between the pine clearing and cobble quarters spinning wool',
        animationState: 'Walk',
        colorAccent: '#ec4899',
        position: [-18.0, 0, 12.0],
        waypoints: [
          [-22.0, 0, 18.0],
          [-16.0, 0, 2.0],
        ],
        speed: 1.9,
        propType: 'basket',
        greeting: 'Cool foothill nights call for thick woolen shawls—quite different from steamy cotton days down in Sindh!',
        dialogueOptions: [
          {
            id: 'man-hw1',
            question: 'Why are there pine trees here at Manda instead of desert scrub?',
            response: 'Sitting in the Himalayan foothills of Jammu, Manda lies in a cooler sub-montane conifer and river-valley zone.',
            evidenceBasis: 'Physiography of Akhnoor foothill belt.',
          },
        ],
      },
      {
        id: 'man-grain-w',
        gender: 'female',
        roleTitle: 'Terrace Millet Cleaner (Woman)',
        craftOrActivity: 'Sorting dried barley and lentils near the west terrace hut',
        animationState: 'Work',
        colorAccent: '#84cc16',
        position: [-18.0, 0, 4.0],
        rotationY: 0.4,
        propType: 'basket',
        greeting: 'Rafters paddling south carry timber logs and return with dried wheat, terracotta dishes, and tiny carnelian beads.',
        dialogueOptions: [
          {
            id: 'man-gw1',
            question: 'Was Manda excavated over a large area?',
            response: 'No—only vertical test trenches were dug due to later historic fort walls on top, so Manda is modeled cautiously as a small outpost.',
            evidenceBasis: 'Cautious archaeological constraint note for Manda.',
          },
        ],
      },
      {
        id: 'man-seal-walker',
        gender: 'male',
        roleTitle: 'Timber Tally Checker',
        craftOrActivity: 'Walking the open cobble square noting stacked cedar beams',
        animationState: 'Walk',
        colorAccent: '#38bdf8',
        position: [0.0, 0, 2.0],
        waypoints: [
          [-8.0, 0, 2.0],
          [8.0, 0, 2.0],
        ],
        speed: 2.0,
        propType: 'scroll',
        greeting: 'Even one unfinished grey stone seal turned up in our trenches—proving Harappan traders kept tallies up at this northern gate!',
        dialogueOptions: [
          {
            id: 'man-sw1',
            question: 'Why does Manda mark the northern boundary of Indus outposts?',
            response: 'Located near Akhnoor in Jammu & Kashmir, Manda (alongside Shortughai further northwest) anchors the northernmost Harappan reach.',
            evidenceBasis: 'Harappan northernmost site distribution.',
          },
        ],
      },
      {
        id: 'man-pine-resin-w',
        gender: 'female',
        roleTitle: 'Pine-Resin Gatherer (Woman)',
        craftOrActivity: 'Collecting sticky pine pitch for waterproofing log rafts',
        animationState: 'Work',
        colorAccent: '#a855f7',
        position: [18.0, 0, -10.0],
        rotationY: -1.6,
        propType: 'pot',
        greeting: 'Sticky pine resin from the hillside forest helps caulk seams and secure copper blades tightly onto wooden handles.',
        dialogueOptions: [
          {
            id: 'man-pr1',
            question: 'What pottery layers lie above the Harappan levels at Manda?',
            response: 'Upper strata transition into Painted Grey Ware and later Kushan remains, showing long strategic reuse of the Chenab overlook.',
            evidenceBasis: 'Three-period stratigraphy at Manda (ASI).',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'man-terrace', label: 'Deodar Timber Yard', cameraPosition: [18, 12, 16], targetPosition: [6, 1.5, -4] },
      { id: 'man-chenab', label: 'Chenab Foothills', cameraPosition: [16, 14, 24], targetPosition: [30, 1, 0] }
    );
  } else {
    // DAIMABAD (Deccan dark-basalt soil riverbank village along Pravara River!)
    layoutSignature = 'daimabad-deccan-blacksoil-late-bronze-village';
    createRiverOrSea(0, -37, 210, 16, -0.1, true, false);

    // Rural curved footpath
    const lane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.5, 52)), dirtPathMat);
    lane.rotateX(-Math.PI / 2);
    lane.position.set(0, 0.02, 2);
    rootGroup.add(lane);

    // Exhibition Plinth for the Debated 4-Piece Bronze Hoard at [-5, 0.9, 3]
    const bronzePlinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.9, 2.4)), basaltMat);
    bronzePlinth.position.set(-5, 0.45, 3);
    bronzePlinth.castShadow = true;
    const bronzeCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.14, 2.6)), stoneMat);
    bronzeCap.position.set(-5, 0.92, 3);
    const miniChariot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.55, 0.65)), copperMat);
    miniChariot.position.set(-5.6, 1.24, 3);
    const miniAnimal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.5, 0.42)), copperMat);
    miniAnimal.position.set(-4.3, 1.2, 3);
    rootGroup.add(bronzePlinth, bronzeCap, miniChariot, miniAnimal);
    registerProtected(-7.2, -2.8, 1.4, 4.6, 'bronze-plinth');
    addCollider(-6.8, -3.2, 1.7, 4.3, 'bronze-plinth');

    // Blend of 5 Deccan lime-floored mud-brick dwellings + 3 round rural huts!
    (
      [
        [5, -3, 5.2, 4.4, 2.4, 'west'],
        [13, -3, 5.0, 4.2, 2.3, 'south'],
        [6, 10, 5.4, 4.6, 2.4, 'west'],
        [14, 10, 5.0, 4.2, 2.3, 'north'],
        [-11, -6, 5.2, 4.4, 2.4, 'east'],
      ] as Array<[number, number, number, number, number, 'north' | 'south' | 'east' | 'west']>
    )
      .slice(0, Math.round(5 * densityScale))
      .forEach(([x, z, w, d, h, door]) => createOpenHouse(x, z, w, d, h, door, { matOverride: mudBrickMat }));

    createRoundThatchHut(-11, 7, 2.3, 2.0);
    createRoundThatchHut(-15, 15, 2.2, 1.9);
    createRoundThatchHut(12, -16, 2.4, 2.0);

    createField(22, 12, 13, 11, false, '#65a30d');
    [
      [-22, 16, 1.3],
      [25, -16, 1.35],
      [-24, -18, 1.2],
    ].forEach(([tx, tz, sc]) => createTree(tx, tz, sc));

    const daiShop = createMarketShop(0.2, 15.5, 0, awningTexA, 'grain_pottery', 'dai-deccan-stall');
    addTradePair(
      'dai-trade-1',
      daiShop,
      {
        gender: 'female',
        roleTitle: 'Pravara Grain & Pottery Keeper (Woman)',
        craft: 'Trading black-soil barley, sorghum, and late red Harappan bowls',
        greeting: 'Here on the Deccan black soil, Late Harappan families farm sorghum and barley beside indigenous Pravara villagers.',
        dialogue: [
          {
            id: 'dai-sh1',
            question: 'How does Daimabad link the Indus world to southern India?',
            response: 'Daimabad shows Late Harappan pottery and mud-brick traditions extending all the way south to the Godavari basin around 1800–1500 BCE.',
            evidenceBasis: 'S.A. Sali stratified Phase II Late Harappan excavations at Daimabad.',
          },
        ],
        color: '#f97316',
      },
      {
        gender: 'male',
        roleTitle: 'Deccan Copper Craftsman',
        craft: 'Walking from the basalt courtyard to trade bowls at the village stall',
        greeting: 'People still come to admire those four solid-cast bronze sculptures uncovered nearby—though scholars debate their exact date.',
        dialogue: [
          {
            id: 'dai-buy1',
            question: 'Why is the famous bronze chariot hoard debated?',
            response: 'Farmers found the heavy bronze chariot, elephant, buffalo, and rhino outside a controlled dig trench, leaving their exact century open to debate.',
            evidenceBasis: 'Chance 1974 discovery context & arsenical copper tests.',
          },
        ],
        color: '#38bdf8',
        approachPath: [
          [-2.0, 0, 5.0],
          [0.2, 0, 17.6],
        ],
        returnPath: [
          [0.2, 0, 17.6],
          [-2.0, 0, 5.0],
        ],
        goodColor: '#b45309',
        propType: 'pot',
      }
    );

    activityCharacters.push(
      {
        id: 'dai-river-w',
        gender: 'female',
        roleTitle: 'Pravara Water Carrier (Woman)',
        craftOrActivity: 'Walking from the Pravara River bank with dark burnished water pots',
        animationState: 'Walk',
        colorAccent: '#0ea5e9',
        position: [0.0, 0, -12.0],
        waypoints: [
          [0.0, 0, -24.0],
          [0.0, 0, 6.0],
        ],
        speed: 2.0,
        propType: 'pot',
        greeting: 'Soft morning light turns the dark Deccan basalt soil rich chocolate brown beside the Pravara River.',
        dialogueOptions: [
          {
            id: 'dai-rw1',
            question: 'How does Daimabad’s landscape differ from Sindh cities?',
            response: 'Situated in Maharashtra’s Ahmadnagar district on volcanic Deccan black cotton soil, it sits hundreds of kilometers south of the Indus plain.',
            evidenceBasis: 'Deccan Chalcolithic ecological setting of Daimabad.',
          },
        ],
      },
      {
        id: 'dai-sorghum-farmer-m',
        gender: 'male',
        roleTitle: 'Black-Soil Sorghum & Millet Grower',
        craftOrActivity: 'Hoeing dark moisture-rich furrows in the southeastern plot',
        animationState: 'Work',
        colorAccent: '#84cc16',
        position: [20.0, 0, 12.0],
        rotationY: -1.2,
        propType: 'hoe',
        greeting: 'Volcanic black soil grips monsoon moisture tightly for months—perfect for sorghum, barley, lentils, and grass pea!',
        dialogueOptions: [
          {
            id: 'dai-sf1',
            question: 'What Late Harappan crops grew in the northern Deccan?',
            response: 'Archaeobotanical samples at Daimabad show winter barley alongside summer millets, horsegram, and hyacinth bean.',
            evidenceBasis: 'S.A. Sali / Vishnu-Mittre archaeobotanical data at Daimabad.',
          },
        ],
      },
      {
        id: 'dai-lime-mason-m',
        gender: 'male',
        roleTitle: 'Lime-Plaster Hut Builder',
        craftOrActivity: 'Troweling crisp white lime plaster onto a round thatch hut floor',
        animationState: 'Work',
        colorAccent: '#e2e8f0',
        position: [-9.0, 0, 12.0],
        rotationY: 0.7,
        propType: 'hoe',
        greeting: 'White lime-plastered mud floors keep creeping insects out and reflect warm hearth light at night!',
        dialogueOptions: [
          {
            id: 'dai-lm1',
            question: 'Why are both round huts and rectangular mud-brick rooms shown at Daimabad?',
            response: 'Phase II–V trenches uncovered rectangular Late Harappan mud-brick foundations transitioning alongside round Deccan Chalcolithic huts.',
            evidenceBasis: 'Daimabad Phase I–V architectural plans (S.A. Sali).',
          },
        ],
      },
      {
        id: 'dai-potter-w2',
        gender: 'female',
        roleTitle: 'Red & Jorwe Potter (Woman)',
        craftOrActivity: 'Polishing red-washed bowls outside the eastern mud-brick courtyard',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [10.0, 0, 3.0],
        rotationY: -2.0,
        propType: 'pot',
        greeting: 'Earlier pots carry Harappan red slip and tall dishes-on-stand, while younger daughters paint crisp geometric Jorwe lines!',
        dialogueOptions: [
          {
            id: 'dai-pw2',
            question: 'What pottery traditions meet at Daimabad?',
            response: 'Daimabad preserves five cultural phases tracking Late Harappan pottery evolving through Savalda, Malwa, and Jorwe Deccan traditions.',
            evidenceBasis: 'Daimabad five-phase ceramic stratigraphy.',
          },
        ],
      },
      {
        id: 'dai-walker-m',
        gender: 'male',
        roleTitle: 'Godavari Valley Trader',
        craftOrActivity: 'Walking north along the central footpath carrying copper ore samples',
        animationState: 'Walk',
        colorAccent: '#f59e0b',
        position: [-0.5, 0, 10.0],
        waypoints: [
          [-0.5, 0, 20.0],
          [-0.5, 0, -4.0],
        ],
        speed: 2.1,
        propType: 'basket',
        greeting: 'Traders travel north across the Narmada and Tapi valleys carrying Deccan timber, chalcedony, and copper bangles.',
        dialogueOptions: [
          {
            id: 'dai-wm1',
            question: 'Did Daimabad display Harappan script or seals?',
            response: 'Two Indus-style terracotta seals and inscribed sherds with faint script marks turned up in Late Harappan Phase II deposits.',
            evidenceBasis: 'Inscribed potsherds and terracotta sealings in Daimabad Phase II.',
          },
        ],
      },
      {
        id: 'dai-spinner-w',
        gender: 'female',
        roleTitle: 'Deccan Flax & Cotton Spinner (Woman)',
        craftOrActivity: 'Spinning coarse thread outside the southern thatch hut',
        animationState: 'Work',
        colorAccent: '#a855f7',
        position: [-12.0, 0, 16.0],
        rotationY: 1.1,
        propType: 'bead',
        greeting: 'Flax fibers soaked gently in the river weave sturdy linen cloth well suited to sunny Deccan afternoons.',
        dialogueOptions: [
          {
            id: 'dai-sw1',
            question: 'Did textile traces survive in Deccan burials?',
            response: 'Tiny mineralized flax and cotton fiber threads preserved inside copper bead necklaces in Deccan Chalcolithic sites prove weaving!',
            evidenceBasis: 'Mineralized textile threads on Chalcolithic copper beads.',
          },
        ],
      },
      {
        id: 'dai-herder-w',
        gender: 'female',
        roleTitle: 'Riverbank Cattle Tender (Woman)',
        craftOrActivity: 'Walking east across the clearing toward the grazing fields',
        animationState: 'Walk',
        colorAccent: '#22c55e',
        position: [12.0, 0, -10.0],
        waypoints: [
          [4.0, 0, -10.0],
          [18.0, 0, -6.0],
        ],
        speed: 1.9,
        propType: 'basket',
        greeting: 'Humped cattle graze comfortably beneath shady babul trees along the river bends all afternoon.',
        dialogueOptions: [
          {
            id: 'dai-hw1',
            question: 'How is the southernmost Indus site represented honestly?',
            response: 'Daimabad shows Late Harappan village life cautiously without inventing monumental urban baths or grid avenues lacking archaeological proof.',
            evidenceBasis: 'Cautious Deccan frontier reconstruction principles.',
          },
        ],
      },
      {
        id: 'dai-scholar-visitor',
        gender: 'male',
        roleTitle: 'Bronze Hoard Witness',
        craftOrActivity: 'Examining the heavy cast-bronze bull chariot beside the basalt plinth',
        animationState: 'Idle',
        colorAccent: '#fb923c',
        position: [-2.6, 0, 2.5],
        rotationY: -1.5,
        propType: 'scroll',
        greeting: 'Heavy solid-cast copper and arsenical bronze sculptures weigh over sixty kilos combined—no ordinary village trinket!',
        dialogueOptions: [
          {
            id: 'dai-sv1',
            question: 'What are the four Daimabad bronzes?',
            response: 'The chance hoard includes a two-wheeled bull-drawn chariot with rider, a water buffalo, an elephant, and a rhinoceros on wheeled platforms.',
            evidenceBasis: 'Daimabad bronze hoard housed at Chhatrapati Shivaji Maharaj Vastu Sangrahalaya / ASI.',
          },
        ],
      }
    );

    placeTargets.push(
      { id: 'dai-village', label: 'Deccan Village', cameraPosition: [18, 12, 20], targetPosition: [4, 1, 2] },
      { id: 'dai-bronze', label: 'Bronze Hoard Marker', cameraPosition: [-15, 9, 14], targetPosition: [-5, 1.5, 3] }
    );
  }

  /* =========================================================================
   * INTERACTIVE CHECKPOINT MARKERS
   * ========================================================================= */
  settlement.interactiveObjects.forEach((obj) => {
    const [ax, ay, az] = obj.anchorPosition;
    const markerGroup = new THREE.Group();
    markerGroup.position.set(ax, ay, az);
    markerGroup.userData = { targetKind: 'object', targetId: obj.id };

    const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 0.85, 12)), plasterMat);
    plinth.position.y = 0.42;
    plinth.userData = { targetKind: 'object', targetId: obj.id };

    const tapZone = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1.5, 8, 8)),
      trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
    );
    tapZone.position.y = 0.8;
    tapZone.userData = { targetKind: 'object', targetId: obj.id };

    markerGroup.add(plinth, tapZone);
    rootGroup.add(markerGroup);

    targets.push({
      kind: 'object',
      id: obj.id,
      mesh: markerGroup,
      worldPos: new THREE.Vector3(ax, ay + 1.5, az),
    });
  });

  /* =========================================================================
   * SETTLEMENT-DEFINED HISTORICAL SPEAKERS (grounded in indusValleyData.ts)
   * ========================================================================= */
  const inferCharGender = (title: string, craft: string): 'male' | 'female' => {
    const t = `${title} ${craft}`.toLowerCase();
    if (/\bwoman\b|\(woman\)|\bmother\b/.test(t)) return 'female';
    if (/\bman\b|\(man\)/.test(t)) return 'male';
    return /bead|potter|weaver|textile|spinner|water|shell/.test(t) ? 'female' : 'male';
  };

  settlement.characters.forEach((char, idx) => {
    const [cx, cy, cz] = char.anchorPosition;
    const gender = inferCharGender(char.roleTitle, char.craftOrActivity);
    const isEvening = timeOfDay === 'evening';
    activityCharacters.push({
      id: char.id,
      gender,
      roleTitle: char.roleTitle,
      craftOrActivity: char.craftOrActivity,
      animationState: isEvening ? 'Idle' : idx === 0 ? 'Idle' : 'Work',
      colorAccent: char.colorAccent,
      position: [cx, cy, cz],
      rotationY: idx % 2 === 0 ? 0.4 : -0.4,
      propType: 'scroll',
      linkedCharacterId: char.id,
      greeting: char.greeting,
      dialogueOptions: char.dialogueOptions,
    });
  });

  /* =========================================================================
   * UNIVERSAL SPAWN, SPACING & WALK PATH COLLISION VALIDATION
   * Guarantee:
   * - Zero actors spawn inside wallColliders, occupiedFootprints, protectedFootprints, or water.
   * - Minimum >= 0.85m (strictly >= 0.8m) spacing between any two placed people.
   * - Trade paths stay on open ground and terminate cleanly in front of the shop counter.
   * ========================================================================= */
  const MIN_PERSON_SPACING = 0.9;

  const isTooCloseToSpots = (
    px: number,
    pz: number,
    spots: Array<[number, number, number]>,
    minDist = MIN_PERSON_SPACING
  ): boolean => {
    const minSq = minDist * minDist;
    for (let i = 0; i < spots.length; i++) {
      const dx = px - spots[i][0];
      const dz = pz - spots[i][2];
      if (dx * dx + dz * dz < minSq) return true;
    }
    return false;
  };

  const isInsideShopReservation = (px: number, pz: number, rad = 0.38): WallCollider | null => {
    for (let i = 0; i < shopReservationZones.length; i++) {
      const z = shopReservationZones[i];
      const dx = px - z.cx;
      const dz = pz - z.cz;
      const lx = dx * z.cosR - dz * z.sinR;
      const lz = dx * z.sinR + dz * z.cosR;
      if (Math.abs(lx) < z.hw + rad && Math.abs(lz) < z.hd + rad) {
        return z.box;
      }
    }
    return null;
  };

  const findClearSpawn = (
    px: number,
    py: number,
    pz: number,
    occupiedPeopleSpots: Array<[number, number, number]> = [],
    minSpacing = MIN_PERSON_SPACING,
    avoidShopInterior = false
  ): [number, number, number] => {
    const isSpotValid = (cx: number, cz: number, testY = py): boolean => {
      if (isBlockedPoint(cx, cz, testY, 0.46)) return false;
      if (avoidShopInterior && isInsideShopReservation(cx, cz, 0.35)) return false;
      if (occupiedPeopleSpots.length > 0 && isTooCloseToSpots(cx, cz, occupiedPeopleSpots, minSpacing)) {
        return false;
      }
      return true;
    };

    if (isSpotValid(px, pz, py)) return [px, py, pz];

    // If elevated citadel deck worker, try small adjustments on deck first, then street fallback if full
    const maxR = py >= 1.2 ? 12.0 : 46.0;
    const stepR = py >= 1.2 ? 0.45 : 0.6;
    for (let r = stepR; r <= maxR; r += stepR) {
      const angleSteps = r > 8 ? 28 : 18;
      for (let a = 0; a < angleSteps; a++) {
        const ang = (a / angleSteps) * Math.PI * 2;
        const cx = Number((px + Math.cos(ang) * r).toFixed(2));
        const cz = Number((pz + Math.sin(ang) * r).toFixed(2));
        if (Math.abs(cx) <= 50 && Math.abs(cz) <= 50 && isSpotValid(cx, cz, py)) {
          return [cx, py, cz];
        }
      }
    }
    if (py >= 1.2) {
      for (let r = 1.0; r <= 48.0; r += 0.75) {
        const angleSteps = r > 10 ? 28 : 18;
        for (let a = 0; a < angleSteps; a++) {
          const ang = (a / angleSteps) * Math.PI * 2;
          const cx = Number((px + Math.cos(ang) * r).toFixed(2));
          const cz = Number((pz + Math.sin(ang) * r).toFixed(2));
          if (Math.abs(cx) <= 50 && Math.abs(cz) <= 50 && isSpotValid(cx, cz, 0)) {
            return [cx, 0, cz];
          }
        }
      }
    }
    // Global open-street grid scan fallback sorted by distance from (px, pz), keeping >= 0.82m spacing and zero building overlap
    let bestSpot: [number, number, number] | null = null;
    let bestDistSq = Infinity;
    const targetY = py >= 1.2 ? 0 : py;
    for (let gx = -44; gx <= 44; gx += 1.4) {
      for (let gz = -44; gz <= 44; gz += 1.4) {
        if (!isBlockedPoint(gx, gz, targetY, 0.46) &&
            (!avoidShopInterior || !isInsideShopReservation(gx, gz, 0.35)) &&
            !isTooCloseToSpots(gx, gz, occupiedPeopleSpots, Math.max(0.82, minSpacing))) {
          const dSq = (gx - px) * (gx - px) + (gz - pz) * (gz - pz);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestSpot = [Number(gx.toFixed(2)), targetY, Number(gz.toFixed(2))];
          }
        }
      }
    }
    if (bestSpot) return bestSpot;
    return [px, py, pz];
  };

  const segmentFirstHit = (
    p1: [number, number, number],
    p2: [number, number, number],
    avoidShopInterior = true
  ): WallCollider | null => {
    const dist = Math.hypot(p2[0] - p1[0], p2[2] - p1[2]);
    const steps = Math.max(2, Math.ceil(dist / 0.32));
    const py = Math.min(p1[1], p2[1]);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = p1[0] + (p2[0] - p1[0]) * t;
      const sz = p1[2] + (p2[2] - p1[2]) * t;
      for (let ci = 0; ci < wallColliders.length; ci++) {
        const b = wallColliders[ci];
        if (pointOverlapsBox2D(sx, sz, 0.38, b)) return b;
      }
      const occHit = isBlockedByOccupied(sx, sz, 0.38);
      if (occHit) return occHit;
      const protHit = isBlockedByProtected(sx, sz, py, 0.38);
      if (protHit) return protHit;
      if (avoidShopInterior) {
        const shopHit = isInsideShopReservation(sx, sz, 0.32);
        if (shopHit) return shopHit;
      }
      if (py <= 0.8 && isPointOrBoxInWater(sx, sz, 0.38, 0.38, false)) {
        return { minX: sx - 1.5, maxX: sx + 1.5, minZ: sz - 1.5, maxZ: sz + 1.5, label: 'water' };
      }
    }
    return null;
  };

  const findGridDetour = (
    p1: [number, number, number],
    p2: [number, number, number]
  ): Array<[number, number, number]> => {
    const py = p1[1];
    const step = 0.75;
    const minGX = Math.floor(Math.min(p1[0], p2[0]) / step) - 18;
    const maxGX = Math.ceil(Math.max(p1[0], p2[0]) / step) + 18;
    const minGZ = Math.floor(Math.min(p1[2], p2[2]) / step) - 18;
    const maxGZ = Math.ceil(Math.max(p1[2], p2[2]) / step) + 18;

    const toCell = (v: number) => Math.round(v / step);
    const sgx = toCell(p1[0]);
    const sgz = toCell(p1[2]);
    const egx = toCell(p2[0]);
    const egz = toCell(p2[2]);

    const key = (gx: number, gz: number) => `${gx},${gz}`;

    const gScore = new Map<string, number>();
    const cameFrom = new Map<string, string>();
    const coords = new Map<string, [number, number]>();
    const open: Array<{ k: string; gx: number; gz: number; f: number }> = [];
    const closed = new Set<string>();

    // Seed all immediately reachable clear cells within ~2 cells of p1 so non-grid-aligned starts never fail
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const ngx = sgx + dx;
        const ngz = sgz + dz;
        const nx = Number((ngx * step).toFixed(2));
        const nz = Number((ngz * step).toFixed(2));
        if (isBlockedPoint(nx, nz, py, 0.42)) continue;
        if (isInsideShopReservation(nx, nz, 0.34)) continue;
        if (segmentFirstHit(p1, [nx, py, nz])) continue;
        const k = key(ngx, ngz);
        const g = Math.hypot(nx - p1[0], nz - p1[2]);
        gScore.set(k, g);
        coords.set(k, [ngx, ngz]);
        open.push({ k, gx: ngx, gz: ngz, f: g + Math.hypot(p2[0] - nx, p2[2] - nz) });
      }
    }

    const dirs: Array<[number, number, number]> = [
      [1, 0, step],
      [-1, 0, step],
      [0, 1, step],
      [0, -1, step],
      [1, 1, step * 1.414],
      [1, -1, step * 1.414],
      [-1, 1, step * 1.414],
      [-1, -1, step * 1.414],
    ];

    let expanded = 0;
    let foundKey: string | null = null;

    while (open.length > 0 && expanded < 3200) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const cur = open.splice(bestIdx, 1)[0];
      if (closed.has(cur.k)) continue;
      const cx = Number((cur.gx * step).toFixed(2));
      const cz = Number((cur.gz * step).toFixed(2));
      if (
        (cur.gx === egx && cur.gz === egz) ||
        (Math.hypot(cx - p2[0], cz - p2[2]) <= 1.6 && !segmentFirstHit([cx, py, cz], p2))
      ) {
        if (!segmentFirstHit([cx, py, cz], p2)) {
          foundKey = cur.k;
          break;
        }
      }
      closed.add(cur.k);
      expanded++;

      const curG = gScore.get(cur.k) ?? Infinity;

      for (const [dx, dz, cost] of dirs) {
        const ngx = cur.gx + dx;
        const ngz = cur.gz + dz;
        if (ngx < minGX || ngx > maxGX || ngz < minGZ || ngz > maxGZ) continue;
        const nk = key(ngx, ngz);
        if (closed.has(nk)) continue;
        const nx = Number((ngx * step).toFixed(2));
        const nz = Number((ngz * step).toFixed(2));
        if (isBlockedPoint(nx, nz, py, 0.42)) continue;
        if (isInsideShopReservation(nx, nz, 0.34)) continue;
        if (segmentFirstHit([cx, py, cz], [nx, py, nz])) continue;

        const tentG = curG + cost;
        if (tentG < (gScore.get(nk) ?? Infinity)) {
          cameFrom.set(nk, cur.k);
          coords.set(nk, [ngx, ngz]);
          gScore.set(nk, tentG);
          const f = tentG + Math.hypot(p2[0] - nx, p2[2] - nz);
          open.push({ k: nk, gx: ngx, gz: ngz, f });
        }
      }
    }

    if (!foundKey) return [];
    const rawPts: Array<[number, number, number]> = [];
    let walkK: string | undefined = foundKey;
    while (walkK) {
      const c = coords.get(walkK);
      if (c) rawPts.push([Number((c[0] * step).toFixed(2)), py, Number((c[1] * step).toFixed(2))]);
      walkK = cameFrom.get(walkK);
    }
    rawPts.reverse();

    // String-pull / smooth unnecessary intermediate grid steps
    const full = [p1, ...rawPts, p2];
    const smoothed: Array<[number, number, number]> = [];
    let anchor = 0;
    while (anchor < full.length - 1) {
      let farthest = anchor + 1;
      for (let j = full.length - 1; j > anchor + 1; j--) {
        if (!segmentFirstHit(full[anchor], full[j])) {
          farthest = j;
          break;
        }
      }
      if (farthest < full.length - 1) {
        smoothed.push(full[farthest]);
      }
      anchor = farthest;
    }
    return smoothed;
  };

  const sanitizeSegment = (
    p1: [number, number, number],
    p2: [number, number, number],
    depth = 0
  ): Array<[number, number, number]> => {
    const hitCollider = segmentFirstHit(p1, p2);
    if (!hitCollider) return [];
    if (depth >= 2) return findGridDetour(p1, p2);

    const pad = 0.95;
    const rawCorners: Array<[number, number, number]> = [
      [Number((hitCollider.minX - pad).toFixed(2)), p1[1], Number((hitCollider.minZ - pad).toFixed(2))],
      [Number((hitCollider.maxX + pad).toFixed(2)), p1[1], Number((hitCollider.minZ - pad).toFixed(2))],
      [Number((hitCollider.minX - pad).toFixed(2)), p1[1], Number((hitCollider.maxZ + pad).toFixed(2))],
      [Number((hitCollider.maxX + pad).toFixed(2)), p1[1], Number((hitCollider.maxZ + pad).toFixed(2))],
    ];
    const corners = rawCorners.filter(
      (c) => !isBlockedPoint(c[0], c[2], p1[1], 0.42) && !isInsideShopReservation(c[0], c[2], 0.34)
    );

    // Try 1-corner detour where BOTH sub-segments are immediately clear first
    let bestPath: Array<[number, number, number]> | null = null;
    let bestLen = Infinity;
    for (const c of corners) {
      if (!segmentFirstHit(p1, c) && !segmentFirstHit(c, p2)) {
        const len = Math.hypot(c[0] - p1[0], c[2] - p1[2]) + Math.hypot(p2[0] - c[0], p2[2] - c[2]);
        if (len < bestLen) {
          bestLen = len;
          bestPath = [c];
        }
      }
    }
    if (bestPath) return bestPath;

    // Otherwise try 2-corner detour around opposing sides of the collider
    for (let i = 0; i < corners.length; i++) {
      for (let j = 0; j < corners.length; j++) {
        if (i === j) continue;
        const c1 = corners[i];
        const c2 = corners[j];
        if (!segmentFirstHit(p1, c1) && !segmentFirstHit(c1, c2) && !segmentFirstHit(c2, p2)) {
          const len =
            Math.hypot(c1[0] - p1[0], c1[2] - p1[2]) +
            Math.hypot(c2[0] - c1[0], c2[2] - c1[2]) +
            Math.hypot(p2[0] - c2[0], p2[2] - c2[2]);
          if (len < bestLen) {
            bestLen = len;
            bestPath = [c1, c2];
          }
        }
      }
    }
    if (bestPath) return bestPath;

    return findGridDetour(p1, p2);
  };

  const sanitizeWaypointLoop = (
    pts: Array<[number, number, number]>,
    closedLoop = true,
    avoidShopInterior = true
  ): Array<[number, number, number]> => {
    if (pts.length < 2) return pts;
    const cleanPts = pts.map(([x, y, z]) => findClearSpawn(x, y, z, [], MIN_PERSON_SPACING, avoidShopInterior));
    const out: Array<[number, number, number]> = [cleanPts[0]];
    for (let i = 0; i < cleanPts.length - 1; i++) {
      const mid = sanitizeSegment(cleanPts[i], cleanPts[i + 1]);
      out.push(...mid, cleanPts[i + 1]);
    }
    if (closedLoop && cleanPts.length >= 2) {
      const closeMid = sanitizeSegment(cleanPts[cleanPts.length - 1], cleanPts[0]);
      out.push(...closeMid);
    }
    return out;
  };

  // 1) Reserve validated shop counter standing spots first so static citizens don't stand where buyers stop
  const reservedTradeCounterSpots: Array<[number, number, number]> = [];
  activityCharacters.forEach((ac) => {
    if (ac.tradeRoute) {
      const [cx, cy, cz] = ac.tradeRoute.counterStandPos;
      const cleanCounterPos = findClearSpawn(cx, cy, cz, reservedTradeCounterSpots, MIN_PERSON_SPACING, true);
      ac.tradeRoute.counterStandPos = cleanCounterPos;
      reservedTradeCounterSpots.push(cleanCounterPos);
    }
  });

  // 2) Place every person clear of occupiedFootprints, protectedFootprints, wallColliders, water, and >= 0.9m apart
  const placedPersonSpots: Array<[number, number, number]> = [...reservedTradeCounterSpots];
  activityCharacters.forEach((ac) => {
    const isShopKeeper = Boolean(ac.id.endsWith('-keeper') && !ac.tradeRoute && !ac.waypoints);
    ac.position = findClearSpawn(
      ac.position[0],
      ac.position[1],
      ac.position[2],
      placedPersonSpots,
      MIN_PERSON_SPACING,
      !isShopKeeper
    );
    placedPersonSpots.push(ac.position);

    const startSpot: [number, number, number] = [ac.position[0], ac.position[1], ac.position[2]];

    if (ac.waypoints && ac.waypoints.length >= 2) {
      ac.waypoints = sanitizeWaypointLoop([startSpot, ...ac.waypoints.slice(1)], true, true);
    }
    if (ac.tradeRoute) {
      const filteredApproach = ac.tradeRoute.approachPath
        .slice(1)
        .filter((wp) => !isInsideShopReservation(wp[0], wp[2], 0.35));
      const approachSeed: Array<[number, number, number]> = [
        startSpot,
        ...filteredApproach,
        ac.tradeRoute.counterStandPos,
      ];
      const cleanApproach = sanitizeWaypointLoop(approachSeed, false, true);
      ac.tradeRoute.approachPath =
        cleanApproach.length > 1 ? cleanApproach.slice(0, -1) : [startSpot];

      const filteredReturn = ac.tradeRoute.returnPath.filter(
        (wp) => !isInsideShopReservation(wp[0], wp[2], 0.35)
      );
      const returnSeed: Array<[number, number, number]> = [
        ac.tradeRoute.counterStandPos,
        ...filteredReturn,
      ];
      const cleanReturn = sanitizeWaypointLoop(returnSeed, false, true);
      const retPts: Array<[number, number, number]> =
        cleanReturn.length > 1 ? cleanReturn.slice(1) : [startSpot];
      const closeDetour = sanitizeSegment(retPts[retPts.length - 1], ac.tradeRoute.approachPath[0]);
      ac.tradeRoute.returnPath = [...retPts, ...closeDetour];
    }
  });

  /* =========================================================================
   * CREATE ANIMATED ACTOR TRACKS (matching count of activityCharacters)
   * ========================================================================= */
  activityCharacters.forEach((ac, idx) => {
    const placeholder = new THREE.Group();
    placeholder.position.set(...ac.position);
    actors.push({
      group: placeholder,
      leftArm: new THREE.Group(),
      rightArm: new THREE.Group(),
      leftLeg: new THREE.Group(),
      rightLeg: new THREE.Group(),
      head: new THREE.Object3D(),
      baseY: ac.position[1],
      phaseOffset: idx * 1.4,
      baseSpeed: ac.speed || 2.3,
      isPedestrian: ac.animationState === 'Walk',
      walkSpeed: ac.speed || 2.3,
    });
  });

  const dispose = () => {
    disposablesGeo.forEach((g) => g.dispose());
    disposablesMat.forEach((m) => m.dispose());
    disposablesTex.forEach((t) => t.dispose());
  };

  return {
    rootGroup,
    targets,
    actors,
    boatsAndCarts,
    potteryWheels,
    waterMeshes,
    waterTextures,
    hearthLights,
    streetLamps,
    wallColliders,
    occupiedFootprints,
    protectedFootprints,
    activityCharacters,
    placeTargets,
    layoutSignature,
    buildingCount,
    shopCount,
    dispose,
  };
}

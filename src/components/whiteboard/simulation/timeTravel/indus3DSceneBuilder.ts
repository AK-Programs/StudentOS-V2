/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Site-Specific Storybook 3D World Builder for all 14 Indus Valley Settlements
 * - Unique layouts & monuments per site:
 *   * Mohenjo-daro: Great Bath with descending stairs, colonnade & covered drains
 *   * Harappa: Mound F parallel granary blocks, 3 circular threshing platforms & R-37 cemetery mounds/urns
 *   * Dholavira: Twin limestone reservoirs + Northern Gate with 10-sign Indus Signboard
 *   * Lothal: Tidal dockyard basin, 64-block warehouse & bead craft quarter
 *   * Kalibangan: Criss-cross ploughed field & 7 brick fire altars
 *   * Banawali: Radial spoke streets converging on citadel plaza
 * - Real open-door houses with doorway corridors (colliders only on walls, never doorways)
 * - Market stalls with striped awnings & visible wares
 * - Time-of-Day activity schedules (morning / afternoon / evening)
 * - Male & Female citizens with dedicated daily roles
 */

import * as THREE from 'three';
import type {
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
  hearthLights: THREE.PointLight[];
  streetLamps: THREE.PointLight[];
  wallColliders: WallCollider[];
  activityCharacters: ActivityCharacterDef[];
  placeTargets: PlaceFlyTarget[];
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

function makeBrickWallTexture(baseHex: string, mortarHex: string, stoneMode = false): THREE.CanvasTexture {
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

function makeAwningTexture(stripeA: string, stripeB: string): THREE.CanvasTexture {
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

function makeSignboardTexture(): THREE.CanvasTexture {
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

function makeStreetPavementTexture(): THREE.CanvasTexture {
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

function makeEarthTexture(hexA: string, hexB: string, furrowPattern = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hexA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = hexB;
  if (furrowPattern) {
    for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 256, 5);
    for (let x = 0; x < 256; x += 48) ctx.fillRect(x, 0, 4, 256);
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

const THEME_PALETTES: Record<
  IndusEnvironmentTheme,
  {
    groundHex: string;
    groundAccent: string;
    ridgeHex: string;
    waterHex: string;
    foliageHex: string;
    hasRiver: boolean;
  }
> = {
  indus_alluvial: {
    groundHex: '#bfa171',
    groundAccent: '#9e7e4e',
    ridgeHex: '#8d734f',
    waterHex: '#2589a8',
    foliageHex: '#4f8c39',
    hasRiver: true,
  },
  ghaggar_semi_arid: {
    groundHex: '#caa46c',
    groundAccent: '#ab8249',
    ridgeHex: '#967145',
    waterHex: '#2f96a6',
    foliageHex: '#639441',
    hasRiver: true,
  },
  kutch_arid_stone: {
    groundHex: '#cbb38a',
    groundAccent: '#a98e64',
    ridgeHex: '#947e5c',
    waterHex: '#2d95ac',
    foliageHex: '#688c42',
    hasRiver: false,
  },
  gujarat_estuary: {
    groundHex: '#b8a06e',
    groundAccent: '#8e784b',
    ridgeHex: '#7e6f52',
    waterHex: '#1b7f9e',
    foliageHex: '#44823d',
    hasRiver: true,
  },
  himalayan_foothills: {
    groundHex: '#8fa365',
    groundAccent: '#697a45',
    ridgeHex: '#596b54',
    waterHex: '#2a9ab8',
    foliageHex: '#377a32',
    hasRiver: true,
  },
  makran_coastal: {
    groundHex: '#c8ab7c',
    groundAccent: '#a38758',
    ridgeHex: '#877153',
    waterHex: '#1d7e9e',
    foliageHex: '#5d8546',
    hasRiver: true,
  },
  deccan_frontier: {
    groundHex: '#9a7b56',
    groundAccent: '#755a3b',
    ridgeHex: '#66503c',
    waterHex: '#27829e',
    foliageHex: '#4f853a',
    hasRiver: true,
  },
};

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

  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, label?: string) => {
    wallColliders.push({
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
      label,
    });
  };

  const theme = THEME_PALETTES[settlement.environmentTheme] || THEME_PALETTES.indus_alluvial;
  const densityScale = period === 'early' ? 0.65 : period === 'mature' ? 1.0 : 0.78;
  const wallHeightScale = period === 'early' ? 0.75 : period === 'mature' ? 1.0 : 0.88;

  const groundTex = trackTex(makeEarthTexture(theme.groundHex, theme.groundAccent));
  const bakedBrickTex = trackTex(makeBrickWallTexture('#c26843', '#754129', false));
  const mudBrickTex = trackTex(makeBrickWallTexture('#ba966a', '#8c6e4b', false));
  const stoneTex = trackTex(makeBrickWallTexture('#b5aa94', '#706757', true));
  const streetTex = trackTex(makeStreetPavementTexture());
  const awningTexA = trackTex(makeAwningTexture('#d9532f', '#f4e4c1'));
  const awningTexB = trackTex(makeAwningTexture('#1d6f8a', '#f5e7c9'));

  const groundMat = trackMat(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.94, metalness: 0.02 }));
  const streetMat = trackMat(new THREE.MeshStandardMaterial({ map: streetTex, roughness: 0.88 }));
  const bakedBrickMat = trackMat(new THREE.MeshStandardMaterial({ map: bakedBrickTex, roughness: 0.84 }));
  const mudBrickMat = trackMat(new THREE.MeshStandardMaterial({ map: mudBrickTex, roughness: 0.9 }));
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.8 }));
  const plasterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e6d3b3', roughness: 0.86 }));
  const terracottaMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c45c38', roughness: 0.68 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#784b2a', roughness: 0.82 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4a2c16', roughness: 0.84 }));
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: theme.waterHex,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.9,
    })
  );
  const bitumenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2b2826', roughness: 0.72 }));
  const drainStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8f887b', roughness: 0.76 }));
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.foliageHex, roughness: 0.86 }));

  const primaryWallMat = settlement.architectureStyle.hasStoneWalls
    ? stoneMat
    : settlement.architectureStyle.hasBakedBrickDrains && period === 'mature'
    ? bakedBrickMat
    : mudBrickMat;

  const amphoraProfile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.14, 0.02),
    new THREE.Vector2(0.24, 0.22),
    new THREE.Vector2(0.21, 0.42),
    new THREE.Vector2(0.1, 0.56),
    new THREE.Vector2(0.13, 0.64),
  ];
  const amphoraGeo = trackGeo(new THREE.LatheGeometry(amphoraProfile, 12));

  const createOpenHouse = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    doorSide: 'south' | 'north' | 'east' | 'west',
    hasTerraceStair: boolean
  ) => {
    const house = new THREE.Group();
    house.position.set(cx, 0, cz);
    const t = 0.36;
    const doorW = 1.45;
    const doorH = Math.min(h * 0.76, 2.25);

    const floorMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.18, d)), plasterMat);
    floorMesh.position.y = 0.09;
    floorMesh.receiveShadow = true;
    house.add(floorMesh);

    const hearthGlow = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.32, 8, 6)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 1.4 }))
    );
    hearthGlow.position.set(0, 0.22, 0);
    house.add(hearthGlow);

    const hearthLight = new THREE.PointLight('#fb923c', timeOfDay === 'evening' ? 6.4 : 0.7, 10);
    hearthLight.position.set(0, 1.3, 0);
    hearthLights.push(hearthLight);
    house.add(hearthLight);

    const jarMesh = new THREE.Mesh(amphoraGeo, terracottaMat);
    jarMesh.position.set(-w * 0.28, 0.18, -d * 0.25);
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
          primaryWallMat
        );
        wall.position.set(isZWall ? 0 : offsetPos, h * 0.5 + 0.18, isZWall ? offsetPos : 0);
        wall.castShadow = true;
        wall.receiveShadow = true;
        house.add(wall);

        const winShutter = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(isZWall ? 0.72 : t + 0.06, 0.52, isZWall ? t + 0.06 : 0.72)),
          darkWoodMat
        );
        winShutter.position.set(isZWall ? 0 : offsetPos, h * 0.58 + 0.18, isZWall ? offsetPos : 0);
        house.add(winShutter);

        if (isZWall) {
          addCollider(cx - w * 0.5, cx + w * 0.5, cz + offsetPos - t * 0.6, cz + offsetPos + t * 0.6, 'house-wall');
        } else {
          addCollider(cx + offsetPos - t * 0.6, cx + offsetPos + t * 0.6, cz - d * 0.5, cz + d * 0.5, 'house-wall');
        }
      } else {
        const segLen = (span - doorW) * 0.5;
        [-1, 1].forEach((dir) => {
          const seg = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(isZWall ? segLen : t, h, isZWall ? t : segLen)),
            primaryWallMat
          );
          const centerOffset = dir * (doorW * 0.5 + segLen * 0.5);
          seg.position.set(isZWall ? centerOffset : offsetPos, h * 0.5 + 0.18, isZWall ? offsetPos : centerOffset);
          seg.castShadow = true;
          seg.receiveShadow = true;
          house.add(seg);

          if (isZWall) {
            addCollider(
              cx + centerOffset - segLen * 0.5,
              cx + centerOffset + segLen * 0.5,
              cz + offsetPos - t * 0.6,
              cz + offsetPos + t * 0.6,
              'door-jamb'
            );
          } else {
            addCollider(
              cx + offsetPos - t * 0.6,
              cx + offsetPos + t * 0.6,
              cz + centerOffset - segLen * 0.5,
              cz + centerOffset + segLen * 0.5,
              'door-jamb'
            );
          }
        });

        const lintel = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(isZWall ? doorW + 0.3 : t + 0.08, 0.22, isZWall ? t + 0.08 : doorW + 0.3)),
          darkWoodMat
        );
        lintel.position.set(isZWall ? 0 : offsetPos, doorH + 0.22, isZWall ? offsetPos : 0);
        house.add(lintel);

        if (h > doorH + 0.35) {
          const topWallH = h - doorH - 0.15;
          const topWall = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(isZWall ? doorW : t, topWallH, isZWall ? t : doorW)),
            primaryWallMat
          );
          topWall.position.set(isZWall ? 0 : offsetPos, doorH + 0.28 + topWallH * 0.5, isZWall ? offsetPos : 0);
          topWall.castShadow = true;
          house.add(topWall);
        }

        const doorLeaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, doorH - 0.15, 0.08)), woodMat);
        doorLeaf.position.set(isZWall ? -0.35 : offsetPos, doorH * 0.5 + 0.15, isZWall ? offsetPos : -0.35);
        doorLeaf.rotation.y = (isZWall ? 0.95 : 0.45) + (timeOfDay === 'evening' ? -0.45 : 0);
        house.add(doorLeaf);
      }
    };

    addSegmentedWall('north', doorSide === 'north');
    addSegmentedWall('south', doorSide === 'south');
    addSegmentedWall('east', doorSide === 'east');
    addSegmentedWall('west', doorSide === 'west');

    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.36, 0.24, d + 0.36)), mudBrickMat);
    roof.position.set(0, h + 0.26, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    house.add(roof);

    for (let b = -1; b <= 1; b++) {
      const beam = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, w + 0.65, 6)), darkWoodMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.set(0, h + 0.14, b * (d * 0.32));
      house.add(beam);
    }

    if (hasTerraceStair) {
      const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.2, 0.42, 0.24)), primaryWallMat);
      parapet.position.set(0, h + 0.52, -d * 0.48);
      house.add(parapet);
    }

    rootGroup.add(house);
  };

  const createMarketShop = (sx: number, sz: number, rotY: number, awningTex: THREE.CanvasTexture, namePrefix: string) => {
    const shop = new THREE.Group();
    shop.position.set(sx, 0, sz);
    shop.rotation.y = rotY;

    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.18, 3.2)), stoneMat);
    base.position.y = 0.09;
    base.receiveShadow = true;
    shop.add(base);

    [[-1.8, -1.3], [1.8, -1.3], [-1.8, 1.3], [1.8, 1.3]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.12, pz > 0 ? 2.6 : 2.9, 8)), darkWoodMat);
      post.position.set(px, (pz > 0 ? 2.6 : 2.9) * 0.5, pz);
      post.castShadow = true;
      shop.add(post);
    });

    const awningMat = trackMat(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72, side: THREE.DoubleSide }));
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 0.1, 3.5)), awningMat);
    canopy.position.set(0, 2.75, 0);
    canopy.rotation.x = 0.14;
    canopy.castShadow = true;
    shop.add(canopy);

    const counterBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.88, 0.75)), bakedBrickMat);
    counterBase.position.set(0, 0.54, 0.75);
    counterBase.castShadow = true;
    const counterTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.12, 0.9)), woodMat);
    counterTop.position.set(0, 1.0, 0.75);
    counterTop.castShadow = true;
    shop.add(counterBase, counterTop);

    const waresScale = timeOfDay === 'evening' ? 0.65 : 1.0;
    for (let j = -1; j <= 0; j++) {
      const pot = new THREE.Mesh(amphoraGeo, terracottaMat);
      pot.scale.set(0.65 * waresScale, 0.65 * waresScale, 0.65 * waresScale);
      pot.position.set(-1.1 + j * 0.4, 1.06, 0.75);
      pot.castShadow = true;
      shop.add(pot);
    }

    const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.08, 0.5)), darkWoodMat);
    tray.position.set(0, 1.08, 0.75);
    shop.add(tray);

    if (timeOfDay !== 'evening') {
      const beadColors = ['#ef4444', '#2563eb', '#f59e0b', '#14b8a6'];
      for (let b = 0; b < 4; b++) {
        const beadPile = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(0.11, 8, 8)),
          trackMat(new THREE.MeshStandardMaterial({ color: beadColors[b], roughness: 0.25 }))
        );
        beadPile.scale.set(1, 0.65, 1);
        beadPile.position.set(-0.18 + (b % 2) * 0.34, 1.13, 0.65 + Math.floor(b / 2) * 0.2);
        shop.add(beadPile);
      }

      ['#e11d48', '#0ea5e9', '#f59e0b'].forEach((col, cIdx) => {
        const bolt = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.58, 10)),
          trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }))
        );
        bolt.rotation.z = Math.PI / 2;
        bolt.position.set(1.1, 1.14 + cIdx * 0.12, 0.75 - (cIdx % 2) * 0.12);
        shop.add(bolt);
      });
    }

    const lanternLight = new THREE.PointLight('#fb923c', timeOfDay === 'evening' ? 5.2 : 0.9, 10);
    lanternLight.position.set(0, 2.2, 0.8);
    hearthLights.push(lanternLight);
    shop.add(lanternLight);

    rootGroup.add(shop);
    addCollider(sx - 2.1, sx + 2.1, sz - 1.5, sz + 1.5, namePrefix);
  };

  const basePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(210, 210)), groundMat);
  basePlane.rotateX(-Math.PI / 2);
  basePlane.receiveShadow = true;
  rootGroup.add(basePlane);

  placeTargets.push({
    id: 'whole-city',
    label: 'Whole City',
    cameraPosition: [0, 34, 46],
    targetPosition: [0, 1, 0],
  });

  if (settlement.id === 'banawali') {
    for (let s = 0; s < 3; s++) {
      const road = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.6, 56)), streetMat);
      road.rotateX(-Math.PI / 2);
      road.rotation.z = (s * Math.PI) / 3;
      road.position.set(0, 0.02 + s * 0.002, 0);
      road.receiveShadow = true;
      rootGroup.add(road);
    }
    const radialPlaza = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.2, 7.2, 0.06, 24)), streetMat);
    radialPlaza.position.set(0, 0.03, 0);
    radialPlaza.receiveShadow = true;
    rootGroup.add(radialPlaza);
  } else {
    const nsBoulevard = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.4, 62)), streetMat);
    nsBoulevard.rotateX(-Math.PI / 2);
    nsBoulevard.position.set(0, 0.02, 0);
    nsBoulevard.receiveShadow = true;
    rootGroup.add(nsBoulevard);

    const ewStreet = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 6.2)), streetMat);
    ewStreet.rotateX(-Math.PI / 2);
    ewStreet.position.set(0, 0.022, 5);
    ewStreet.receiveShadow = true;
    rootGroup.add(ewStreet);
  }

  if (settlement.architectureStyle.hasBakedBrickDrains && period !== 'early') {
    const drainTrough = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 0.2, 54)), bakedBrickMat);
    drainTrough.position.set(3.9, 0.1, 0);
    rootGroup.add(drainTrough);

    const drainWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 54)), waterMat);
    drainWater.rotateX(-Math.PI / 2);
    drainWater.position.set(3.9, 0.21, 0);
    waterMeshes.push(drainWater);
    rootGroup.add(drainWater);

    for (let dz = -24; dz <= 24; dz += 3.2) {
      const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.1, 1.4)), drainStoneMat);
      cap.position.set(3.9, 0.26, dz);
      cap.castShadow = true;
      rootGroup.add(cap);
    }
  }

  const ridgeMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.ridgeHex, roughness: 0.92 }));
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI + (i / 8) * Math.PI;
    const dist = 74 + (i % 2) * 10;
    const rad = settlement.environmentTheme === 'himalayan_foothills' ? 24 : 16;
    const hillH = settlement.environmentTheme === 'himalayan_foothills' ? 16 + (i % 3) * 4 : 6 + (i % 2) * 3;
    const hill = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), ridgeMat);
    hill.scale.set(1.2, hillH / rad, 1.0);
    hill.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 16);
    hill.receiveShadow = true;
    rootGroup.add(hill);
  }

  if (theme.hasRiver) {
    const channelW = settlement.environmentTheme === 'ghaggar_semi_arid' && period === 'late' ? 9 : 18;
    const riverMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(210, channelW)), waterMat);
    riverMesh.rotateX(-Math.PI / 2);
    riverMesh.position.set(0, 0.08, -36);
    waterMeshes.push(riverMesh);
    rootGroup.add(riverMesh);

    for (let st = 0; st < 4; st++) {
      const ghatStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 0.28, 1.2)), bakedBrickMat);
      ghatStep.position.set(0, 0.72 - st * 0.18, -24.5 - st * 1.15);
      ghatStep.receiveShadow = true;
      rootGroup.add(ghatStep);
    }
    addCollider(-14, 14, -29.5, -24.0, 'river-ghat');

    for (let b = 0; b < 2; b++) {
      const boat = new THREE.Group();
      boat.position.set(-8 + b * 16, 0.22, -32.5 - b * 3.5);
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
      rootGroup.add(boat);
    }

    placeTargets.push({
      id: 'river-ghat',
      label: 'River Ghat',
      cameraPosition: [6, 10, -14],
      targetPosition: [0, 1, -30],
    });
  }

  const treeCoords: Array<[number, number, number]> = [
    [-22, 18, 1.15],
    [22, 15, 1.05],
    [-20, -18, 1.25],
    [23, -2, 0.95],
    [22, -21, 1.1],
    [-14, 24, 1.0],
  ];
  treeCoords.forEach(([tx, tz, sc]) => {
    const treeGroup = new THREE.Group();
    treeGroup.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 2.8 * sc, 8)), woodMat);
    trunk.position.y = 1.4 * sc;
    trunk.castShadow = true;
    treeGroup.add(trunk);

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
    rootGroup.add(treeGroup);
    addCollider(tx - 0.55, tx + 0.55, tz - 0.55, tz + 0.55, 'tree-trunk');
  });

  const arch = settlement.architectureStyle;

  if (arch.hasCitadel) {
    const citadelH = (settlement.cautiousReconstruction ? 1.5 : 2.2) * wallHeightScale;
    const citadelPlat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21, citadelH, 16)), mudBrickMat);
    citadelPlat.position.set(-14, citadelH * 0.5, -7);
    citadelPlat.receiveShadow = true;
    citadelPlat.castShadow = true;
    rootGroup.add(citadelPlat);

    const wallH = (arch.hasStoneWalls ? 3.8 : 2.8) * wallHeightScale;
    const northWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21.4, wallH, 1.2)), primaryWallMat);
    northWall.position.set(-14, citadelH + wallH * 0.5, 1.0);
    northWall.castShadow = true;
    rootGroup.add(northWall);

    [-3.8, -0.8].forEach((gz) => {
      const bastion = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.25, wallH * 1.25, 12)), primaryWallMat);
      bastion.position.set(-3.4, citadelH + wallH * 0.62, gz - 4.5);
      bastion.castShadow = true;
      rootGroup.add(bastion);
    });

    if (settlement.id === 'dholavira') {
      const signTex = trackTex(makeSignboardTexture());
      const signboard = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.32, 1.35, 5.2)),
        trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }))
      );
      signboard.position.set(-3.1, citadelH + wallH + 0.45, -6.8);
      signboard.castShadow = true;
      rootGroup.add(signboard);
    }

    addCollider(-24.5, -3.5, -15, 1.6, 'citadel-platform');

    const gateLamp = new THREE.PointLight('#f59e0b', timeOfDay === 'evening' ? 6.5 : 1.1, 16);
    gateLamp.position.set(-3.5, citadelH + wallH + 0.4, -6.5);
    streetLamps.push(gateLamp);
    rootGroup.add(gateLamp);

    placeTargets.push({
      id: 'citadel-gate',
      label: settlement.id === 'dholavira' ? 'Signboard Gate' : 'Citadel Gate',
      cameraPosition: [5, 11, -3],
      targetPosition: [-8, 3, -7],
    });
  }

  if (arch.hasGreatBath) {
    const deckY = 2.2 * wallHeightScale;
    const bathOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 0.9, 9.0)), bakedBrickMat);
    bathOuter.position.set(-13, deckY + 0.45, -7);
    bathOuter.receiveShadow = true;

    const poolLining = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.75, 5.8)), bitumenMat);
    poolLining.position.set(-13, deckY + 0.48, -7);

    const waterPool = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 0.25, 5.4)), waterMat);
    waterPool.position.set(-13, deckY + 0.78, -7);
    waterMeshes.push(waterPool);
    rootGroup.add(bathOuter, poolLining, waterPool);

    [-1, 1].forEach((dir) => {
      for (let st = 0; st < 4; st++) {
        const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.18, 0.55)), bakedBrickMat);
        step.position.set(-13, deckY + 0.78 - st * 0.16, -7 + dir * (2.6 - st * 0.5));
        rootGroup.add(step);
      }
    });

    for (let px = -18; px <= -8; px += 2.5) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 2.2 * wallHeightScale, 0.7)), bakedBrickMat);
      pier.position.set(px, deckY + 1.1 * wallHeightScale, -2.7);
      pier.castShadow = true;
      rootGroup.add(pier);
    }

    placeTargets.push({
      id: 'great-bath',
      label: 'Great Bath',
      cameraPosition: [-4, 11, 2],
      targetPosition: [-13, 3, -7],
    });
  }

  if (settlement.id === 'harappa') {
    const deckY = 2.2 * wallHeightScale;
    [-17, -10.5].forEach((gx) => {
      for (let b = 0; b < 3; b++) {
        const granBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 2.1, 2.6)), bakedBrickMat);
        granBlock.position.set(gx, deckY + 1.05, -12 + b * 4.4);
        granBlock.castShadow = true;
        granBlock.receiveShadow = true;
        rootGroup.add(granBlock);
      }
    });

    [-5.5, -2.0, 1.5].forEach((cz) => {
      const plat = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.6, 0.35, 18)), bakedBrickMat);
      plat.position.set(-14, deckY + 0.18, cz + 7.5);
      plat.receiveShadow = true;
      rootGroup.add(plat);
      const centerHole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 12)), darkWoodMat);
      centerHole.position.set(-14, deckY + 0.22, cz + 7.5);
      rootGroup.add(centerHole);
    });

    for (let c = 0; c < 4; c++) {
      const mound = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), mudBrickMat);
      mound.scale.set(1.3, 0.45, 0.9);
      mound.position.set(-22 + c * 3.4, 0, 22);
      rootGroup.add(mound);
      const urn = new THREE.Mesh(amphoraGeo, terracottaMat);
      urn.position.set(-22 + c * 3.4, 0.3, 22.8);
      rootGroup.add(urn);
    }

    placeTargets.push({
      id: 'harappa-granary',
      label: 'Citadel Granary',
      cameraPosition: [-3, 12, 4],
      targetPosition: [-14, 3, -6],
    });
  }

  if (arch.hasReservoirs) {
    [
      { rx: 11.5, rz: -14.5, w: 12.5, d: 9.2 },
      { rx: 11.5, rz: -3.5, w: 10.5, d: 7.4 },
    ].forEach((res) => {
      const tankFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(res.w, 1.35, res.d)), stoneMat);
      tankFrame.position.set(res.rx, 0.67, res.rz);
      tankFrame.receiveShadow = true;
      const tankWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(res.w - 2.1, 0.28, res.d - 2.0)), waterMat);
      tankWater.position.set(res.rx, 1.2, res.rz);
      waterMeshes.push(tankWater);
      rootGroup.add(tankFrame, tankWater);

      for (let st = 0; st < 3; st++) {
        const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.22, 0.55)), stoneMat);
        step.position.set(res.rx - res.w * 0.35 + st * 0.4, 1.15 - st * 0.2, res.rz);
        rootGroup.add(step);
      }
      addCollider(res.rx - res.w * 0.52, res.rx + res.w * 0.52, res.rz - res.d * 0.52, res.rz + res.d * 0.52, 'reservoir');
    });

    placeTargets.push({
      id: 'dholavira-reservoirs',
      label: 'Twin Reservoirs',
      cameraPosition: [22, 11, 4],
      targetPosition: [11.5, 1, -10],
    });
  }

  if (arch.hasDockyardBasin) {
    const basinOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 1.5, 17)), bakedBrickMat);
    basinOuter.position.set(14, 0.75, -10);
    const basinWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.8, 0.25, 14.5)), waterMat);
    basinWater.position.set(14, 1.38, -10);
    waterMeshes.push(basinWater);
    rootGroup.add(basinOuter, basinWater);
    addCollider(7.5, 20.5, -18.8, -1.2, 'dockyard-basin');

    const whBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 1.2, 7.2)), mudBrickMat);
    whBase.position.set(-14, 2.8, -6);
    rootGroup.add(whBase);
    for (let bx = 0; bx < 4; bx++) {
      for (let bz = 0; bz < 4; bz++) {
        const blk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.65, 1.3)), bakedBrickMat);
        blk.position.set(-16.2 + bx * 1.48, 3.65, -8.2 + bz * 1.48);
        blk.castShadow = true;
        rootGroup.add(blk);
      }
    }

    placeTargets.push({
      id: 'lothal-dock',
      label: 'Dock Basin',
      cameraPosition: [24, 12, 3],
      targetPosition: [14, 1, -10],
    });
  }

  if (settlement.id === 'kalibangan') {
    const altarPlat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 0.6, 3.6)), mudBrickMat);
    altarPlat.position.set(-13, 2.5, -5.5);
    rootGroup.add(altarPlat);
    for (let a = 0; a < 7; a++) {
      const altar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.55, 1.1)), bakedBrickMat);
      altar.position.set(-18.5 + a * 1.85, 3.05, -5.5);
      const ember = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.28, 8, 6)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 1.6 }))
      );
      ember.position.set(-18.5 + a * 1.85, 3.35, -5.5);
      const stele = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 0.65, 8)), terracottaMat);
      stele.position.set(-18.5 + a * 1.85, 3.45, -5.1);
      rootGroup.add(altar, ember, stele);
    }

    placeTargets.push({
      id: 'kalibangan-altars',
      label: '7 Fire Altars',
      cameraPosition: [-4, 10, 4],
      targetPosition: [-13, 3, -5.5],
    });
  }

  const houses: Array<{ x: number; z: number; w: number; d: number; h: number; door: 'south' | 'north' | 'east' | 'west' }> = [
    { x: 9.5, z: 11.5, w: 5.4, d: 4.8, h: 3.1 * wallHeightScale, door: 'north' },
    { x: 16.5, z: 11.5, w: 5.0, d: 4.6, h: 2.6 * wallHeightScale, door: 'north' },
    { x: 9.5, z: -2.0, w: 5.2, d: 4.6, h: 2.9 * wallHeightScale, door: 'south' },
    { x: -8.5, z: 12.0, w: 5.2, d: 4.8, h: 3.0 * wallHeightScale, door: 'north' },
    { x: -16.0, z: 12.0, w: 4.8, d: 4.6, h: 2.5 * wallHeightScale, door: 'east' },
    { x: -8.5, z: 19.5, w: 5.4, d: 4.6, h: 2.8 * wallHeightScale, door: 'east' },
  ];
  const activeHouseCount = Math.max(3, Math.round(houses.length * densityScale));
  for (let i = 0; i < activeHouseCount; i++) {
    const cfg = houses[i];
    if ((settlement.id === 'lothal' || settlement.id === 'dholavira') && cfg.x > 6 && cfg.z < 2) continue;
    createOpenHouse(cfg.x, cfg.z, cfg.w, cfg.d, cfg.h, cfg.door, i % 2 === 0);
  }

  if (settlement.id !== 'dholavira' && settlement.id !== 'lothal') {
    createMarketShop(7.5, 0.2, -Math.PI * 0.5, awningTexA, 'market-stall-east');
  }
  createMarketShop(-7.5, 0.4, Math.PI * 0.5, awningTexB, 'market-stall-west');

  const beadBench = new THREE.Group();
  beadBench.position.set(6.2, 0, 17.5);
  const benchTable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.72, 1.1)), woodMat);
  benchTable.position.y = 0.36;
  benchTable.castShadow = true;
  const gemTray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.1, 0.6)), darkWoodMat);
  gemTray.position.set(0, 0.77, 0);
  const redGems = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.15, 8, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.2 }))
  );
  redGems.scale.set(1.6, 0.5, 1.2);
  redGems.position.set(-0.2, 0.83, 0);
  beadBench.add(benchTable, gemTray, redGems);
  rootGroup.add(beadBench);
  addCollider(4.8, 7.6, 16.8, 18.2, 'bead-bench');

  placeTargets.push({
    id: 'market',
    label: 'Market Quarter',
    cameraPosition: [2, 11, 16],
    targetPosition: [-2, 1, 2],
  });

  const wellX = 0;
  const wellZ = 14.5;
  const wellGroup = new THREE.Group();
  wellGroup.position.set(wellX, 0, wellZ);

  const wellPavement = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 2.8, 0.16, 20)), stoneMat);
  wellPavement.position.y = 0.08;
  wellPavement.receiveShadow = true;

  const wellProfile = [
    new THREE.Vector2(0.85, 0.15),
    new THREE.Vector2(1.22, 0.15),
    new THREE.Vector2(1.25, 0.95),
    new THREE.Vector2(1.12, 1.05),
    new THREE.Vector2(0.88, 1.02),
    new THREE.Vector2(0.85, 0.15),
  ];
  const wellRim = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(wellProfile, 20)), bakedBrickMat);
  wellRim.castShadow = true;
  wellRim.receiveShadow = true;

  const wellWater = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.84, 0.84, 0.1, 16)), waterMat);
  wellWater.position.y = 0.55;
  waterMeshes.push(wellWater);

  [-1.0, 1.0].forEach((px) => {
    const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 2.3, 8)), darkWoodMat);
    post.position.set(px, 1.35, 0);
    post.castShadow = true;
    wellGroup.add(post);
  });
  const crossbar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 8)), darkWoodMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.y = 2.42;
  const rope = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 6)), plasterMat);
  rope.position.y = 1.7;
  const bucketPot = new THREE.Mesh(amphoraGeo, terracottaMat);
  bucketPot.scale.set(0.75, 0.75, 0.75);
  bucketPot.position.set(1.35, 0.16, 0.6);

  wellGroup.add(wellPavement, wellRim, wellWater, crossbar, rope, bucketPot);
  rootGroup.add(wellGroup);
  addCollider(wellX - 1.35, wellX + 1.35, wellZ - 1.35, wellZ + 1.35, 'community-well');

  const kilnX = -11.5;
  const kilnZ = -17.5;
  const workshop = new THREE.Group();
  workshop.position.set(kilnX, 0, kilnZ);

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

  const wheelTable = new THREE.Group();
  wheelTable.position.set(2.8, 0, 0.6);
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

  workshop.add(kilnMesh, kilnEmbers, kilnLight, wheelTable);
  rootGroup.add(workshop);
  addCollider(kilnX - 1.6, kilnX + 1.6, kilnZ - 1.6, kilnZ + 1.6, 'pottery-kiln');

  const farmX = 14.5;
  const farmZ = 19.5;
  const farmField = new THREE.Group();
  farmField.position.set(farmX, 0, farmZ);

  const fieldTex = trackTex(makeEarthTexture('#6e4e2e', '#4f371d', true));
  const fieldBed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.5, 0.22, 8.5)),
    trackMat(new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.95 }))
  );
  fieldBed.position.y = 0.11;
  fieldBed.receiveShadow = true;

  const irrigTrough = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 0.18, 0.7)), mudBrickMat);
  irrigTrough.position.set(0, 0.14, -4.5);
  const irrigWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10.2, 0.45)), waterMat);
  irrigWater.rotateX(-Math.PI / 2);
  irrigWater.position.set(0, 0.25, -4.5);
  waterMeshes.push(irrigWater);

  const stalkGeo = trackGeo(new THREE.ConeGeometry(0.16, 0.85, 5));
  const stalkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.85 }));
  const cropInst = new THREE.InstancedMesh(stalkGeo, stalkMat, 48);
  const dummy = new THREE.Object3D();
  for (let c = 0; c < 48; c++) {
    const cx = -4.2 + (c % 8) * 1.2;
    const cz = -3.2 + Math.floor(c / 8) * 1.25;
    dummy.position.set(cx, 0.56, cz);
    dummy.scale.set(1, 0.85 + (c % 3) * 0.2, 1);
    dummy.updateMatrix();
    cropInst.setMatrixAt(c, dummy.matrix);
  }
  cropInst.instanceMatrix.needsUpdate = true;
  cropInst.computeBoundingSphere();

  farmField.add(fieldBed, irrigTrough, irrigWater, cropInst);
  rootGroup.add(farmField);

  placeTargets.push({
    id: 'fields',
    label: 'Fields',
    cameraPosition: [25, 11, 29],
    targetPosition: [14.5, 0.6, 19.5],
  });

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

  const inferCharGender = (title: string, craft: string): 'male' | 'female' => {
    const t = `${title} ${craft}`.toLowerCase();
    return /bead|potter|weaver|textile|spinner|water|woman|mother|shell/.test(t) ? 'female' : 'male';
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
    });
  });

  if (timeOfDay === 'morning') {
    activityCharacters.push(
      {
        id: `${settlement.id}-worker-well-woman`,
        gender: 'female',
        roleTitle: 'Water Carrier (Woman)',
        craftOrActivity: 'Drawing fresh morning water at the baked-brick well',
        animationState: 'Work',
        colorAccent: '#ec4899',
        position: [1.7, 0, 14.2],
        rotationY: -1.4,
        propType: 'pot',
        linkedCharacterId: settlement.characters[0]?.id,
      },
      {
        id: `${settlement.id}-worker-trader`,
        gender: 'female',
        roleTitle: 'Cloth & Carnelian Trader (Woman)',
        craftOrActivity: 'Unrolling dyed cloth & sorting carnelian beads at morning stall',
        animationState: 'Work',
        colorAccent: '#f97316',
        position: [-5.7, 0, 0.4],
        rotationY: 1.5,
        propType: 'basket',
        linkedCharacterId: settlement.characters[0]?.id,
      },
      {
        id: `${settlement.id}-worker-potter`,
        gender: 'female',
        roleTitle: 'Master Potter (Woman)',
        craftOrActivity: 'Throwing red-slip jars at the spinning wheel',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [-8.7, 0, -15.6],
        rotationY: -0.9,
        propType: 'pot',
        linkedCharacterId: settlement.characters[settlement.characters.length - 1]?.id,
      },
      {
        id: `${settlement.id}-worker-farmer`,
        gender: 'male',
        roleTitle: 'Wheat & Barley Cultivator',
        craftOrActivity: 'Clearing morning irrigation channels along the fields',
        animationState: 'Work',
        colorAccent: '#84cc16',
        position: [12.8, 0, 17.8],
        rotationY: 0.6,
        propType: 'hoe',
        linkedCharacterId: settlement.characters[0]?.id,
      }
    );
  } else if (timeOfDay === 'afternoon') {
    activityCharacters.push(
      {
        id: `${settlement.id}-worker-trader`,
        gender: 'female',
        roleTitle: 'Cloth & Carnelian Trader (Woman)',
        craftOrActivity: 'Weighing carnelian & lapis beads on stone weights',
        animationState: 'Work',
        colorAccent: '#f97316',
        position: [-5.7, 0, 0.4],
        rotationY: 1.5,
        propType: 'basket',
        linkedCharacterId: settlement.characters[0]?.id,
      },
      {
        id: `${settlement.id}-worker-beadmaker`,
        gender: 'female',
        roleTitle: 'Lapidary Bead Maker (Woman)',
        craftOrActivity: 'Drilling agate & red carnelian beads at the workshop bench',
        animationState: 'Work',
        colorAccent: '#e11d48',
        position: [6.2, 0, 16.3],
        rotationY: 0.1,
        propType: 'bead',
        linkedCharacterId: settlement.characters[settlement.characters.length - 1]?.id,
      },
      {
        id: `${settlement.id}-worker-potter`,
        gender: 'female',
        roleTitle: 'Master Potter (Woman)',
        craftOrActivity: 'Shaping amphorae beside the firing beehive kiln',
        animationState: 'Work',
        colorAccent: '#ef4444',
        position: [-8.7, 0, -15.6],
        rotationY: -0.9,
        propType: 'pot',
        linkedCharacterId: settlement.characters[settlement.characters.length - 1]?.id,
      },
      {
        id: `${settlement.id}-worker-farmer-woman`,
        gender: 'female',
        roleTitle: 'Grain Harvester (Woman)',
        craftOrActivity: 'Tending afternoon wheat stalks & irrigation furrows',
        animationState: 'Work',
        colorAccent: '#84cc16',
        position: [13.0, 0, 18.6],
        rotationY: 0.5,
        propType: 'hoe',
        linkedCharacterId: settlement.characters[0]?.id,
      },
      {
        id: `${settlement.id}-worker-farmer`,
        gender: 'male',
        roleTitle: 'Field Cultivator',
        craftOrActivity: 'Irrigating barley plots with a wooden hoe',
        animationState: 'Work',
        colorAccent: '#65a30d',
        position: [16.5, 0, 20.5],
        rotationY: -0.8,
        propType: 'hoe',
        linkedCharacterId: settlement.characters[0]?.id,
      }
    );
  } else {
    activityCharacters.push(
      {
        id: `${settlement.id}-worker-trader-evening`,
        gender: 'female',
        roleTitle: 'Shopkeeper Packing Wares (Woman)',
        craftOrActivity: 'Packing unsold bead trays at dusk before heading home',
        animationState: 'Walk',
        colorAccent: '#f97316',
        position: [-5.5, 0, 1.5],
        waypoints: [
          [-5.5, 0, 1.5],
          [-4.2, 0, 9.0],
          [-8.5, 0, 9.0],
          [-8.5, 0, 11.4],
          [-4.2, 0, 9.0],
        ],
        speed: 2.2,
        propType: 'basket',
        linkedCharacterId: settlement.characters[0]?.id,
      },
      {
        id: `${settlement.id}-worker-farmer-evening`,
        gender: 'female',
        roleTitle: 'Returning Harvester (Woman)',
        craftOrActivity: 'Walking home along the boulevard with evening grain basket',
        animationState: 'Walk',
        colorAccent: '#84cc16',
        position: [11.5, 0, 16.0],
        waypoints: [
          [11.5, 0, 16.0],
          [9.5, 0, 8.2],
          [9.5, 0, 10.6],
          [4.5, 0, 8.2],
        ],
        speed: 2.25,
        propType: 'basket',
        linkedCharacterId: settlement.characters[0]?.id,
      },
      {
        id: `${settlement.id}-worker-well-evening`,
        gender: 'female',
        roleTitle: 'Evening Water Carrier (Woman)',
        craftOrActivity: 'Carrying final clay water jar toward courtyard home',
        animationState: 'Idle',
        colorAccent: '#06b6d4',
        position: [1.6, 0, 13.4],
        rotationY: -1.1,
        propType: 'pot',
        linkedCharacterId: settlement.characters[0]?.id,
      }
    );
  }

  const walkingPaths: Array<{
    id: string;
    gender: 'male' | 'female';
    role: string;
    color: string;
    waypoints: Array<[number, number, number]>;
    speed: number;
    prop: 'pot' | 'basket' | 'hoe' | 'scroll' | 'bead' | 'none';
  }> = [
    {
      id: `${settlement.id}-walker-1`,
      gender: 'female',
      role: 'Water Carrier (Woman)',
      color: '#ec4899',
      waypoints: [
        [-2.0, 0, 12.0],
        [-2.0, 0, 5.2],
        [4.8, 0, 5.2],
        [4.8, 0, 13.5],
        [-1.0, 0, 12.0],
      ],
      speed: 2.4,
      prop: 'pot',
    },
    {
      id: `${settlement.id}-walker-2`,
      gender: 'male',
      role: 'Grain Porter',
      color: '#f59e0b',
      waypoints: [
        [-2.2, 0, -21.0],
        [-2.2, 0, 4.6],
        [3.6, 0, 4.6],
        [3.6, 0, -21.0],
      ],
      speed: 2.45,
      prop: 'basket',
    },
    {
      id: `${settlement.id}-walker-3`,
      gender: 'female',
      role: 'Market Shopper (Woman)',
      color: '#14b8a6',
      waypoints: [
        [2.0, 0, 6.2],
        [9.5, 0, 6.2],
        [9.5, 0, 8.8],
        [2.0, 0, 8.8],
      ],
      speed: 2.3,
      prop: 'basket',
    },
  ];

  const maxWalkers = timeOfDay === 'evening' ? 1 : 3;
  walkingPaths.slice(0, maxWalkers).forEach((wp, idx) => {
    activityCharacters.push({
      id: wp.id,
      gender: wp.gender,
      roleTitle: wp.role,
      craftOrActivity:
        timeOfDay === 'evening'
          ? 'Walking home through evening lanes'
          : 'Walking ancient Indus streets & doorways',
      animationState: 'Walk',
      colorAccent: wp.color,
      position: wp.waypoints[0],
      waypoints: wp.waypoints,
      speed: wp.speed,
      propType: wp.prop,
      linkedCharacterId: settlement.characters[idx % settlement.characters.length]?.id,
    });
  });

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
    hearthLights,
    streetLamps,
    wallColliders,
    activityCharacters,
    placeTargets,
    dispose,
  };
}

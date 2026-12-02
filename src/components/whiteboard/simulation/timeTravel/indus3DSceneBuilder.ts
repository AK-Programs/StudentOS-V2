/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Procedural Storybook 3D World Builder for Indus Valley Settlements (all 14 sites)
 * Warm, rounded, miniature-diorama style:
 * - Multi-wall Houses with real open Doorways, timber lintels, ajar doors, framed windows & Lathe amphorae
 * - Market Shops with striped awnings, counters, bead trays, rolled cloth & stacked pottery
 * - Round Brick Well with timber pulley & water pot
 * - Domed Beehive Pottery Kiln + Spinning Potter's Wheel
 * - Agricultural Farm Plots with irrigation channels & instanced wheat/barley crops
 * - Stepped River Wharf (Ghat) & Curved Wooden Riverboats
 * - Axis-aligned Wall Colliders so walking characters NEVER pass through walls & enter only via doorways
 * - Clean resource disposal & zero external asset dependencies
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

export interface ActivityCharacterDef {
  id: string;
  roleTitle: string;
  craftOrActivity: string;
  animationState: 'Idle' | 'Walk' | 'Work';
  colorAccent: string;
  position: [number, number, number];
  rotationY?: number;
  waypoints?: Array<[number, number, number]>;
  speed?: number;
  propType?: 'pot' | 'basket' | 'hoe' | 'scroll' | 'none';
  linkedCharacterId?: string; // If linked to a clickable settlement character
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
  dispose: () => void;
}

// Resolve 2D circle-vs-AABB collision so pedestrians slide along walls and never walk through them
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
        // Push out along shortest penetration axis
        const penLeft = Math.abs(nx - b.minX);
        const penRight = Math.abs(b.maxX - nx);
        const penTop = Math.abs(nz - b.minZ);
        const penBot = Math.abs(b.maxZ - nz);
        const m = Math.min(penLeft, penRight, penTop, penBot);
        if (m === penLeft) nx = b.minX - radius;
        else if (m === penRight) nx = b.maxX + radius;
        else if (m === penTop) nz = b.minZ - radius;
        else nz = b.maxZ + radius;
      }
    }
  }

  return { x: nx, z: nz, collided };
}

function makeProceduralBrickTexture(primaryHex: string, mortarHex: string, toneVariance = 16): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const baseColor = new THREE.Color(primaryHex);
  const rows = 10;
  const cols = 5;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offsetX = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const jitter = ((r * 19 + c * 37) % 7) - 3;
      const rr = Math.min(255, Math.max(0, Math.round(baseColor.r * 255 + jitter * toneVariance * 0.35)));
      const gg = Math.min(255, Math.max(0, Math.round(baseColor.g * 255 + jitter * toneVariance * 0.28)));
      const bb = Math.min(255, Math.max(0, Math.round(baseColor.b * 255 + jitter * toneVariance * 0.22)));
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(c * colW + offsetX + 2, r * rowH + 2, colW - 4, rowH - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function makeAwningStripeTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const w = 128 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * w, 0, w, 128);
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
      ctx.fillStyle = ((x + y) % 5 === 0) ? '#c2996d' : ((x + y) % 3 === 0) ? '#b08458' : '#b88d60';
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
    foliageHex: '#4d7c0f',
    hasRiver: true,
  },
  kutch_arid_stone: {
    groundHex: '#cbb289',
    groundAccent: '#ab926b',
    ridgeHex: '#8c837a',
    waterHex: '#0ea5e9',
    foliageHex: '#65a30d',
    hasRiver: false,
  },
  gujarat_estuary: {
    groundHex: '#baa071',
    groundAccent: '#987c4f',
    ridgeHex: '#7d6b52',
    waterHex: '#1d7894',
    foliageHex: '#4d7c0f',
    hasRiver: true,
  },
  ghaggar_semi_arid: {
    groundHex: '#c6a774',
    groundAccent: '#a58756',
    ridgeHex: '#907655',
    waterHex: '#2a85a1',
    foliageHex: '#65a30d',
    hasRiver: true,
  },
  makran_coastal: {
    groundHex: '#c4ab82',
    groundAccent: '#a18964',
    ridgeHex: '#6e6963',
    waterHex: '#0284c7',
    foliageHex: '#5f7a2c',
    hasRiver: true,
  },
  himalayan_foothills: {
    groundHex: '#899864',
    groundAccent: '#6b7a4a',
    ridgeHex: '#59687c',
    waterHex: '#0ea5e9',
    foliageHex: '#15803d',
    hasRiver: true,
  },
  deccan_frontier: {
    groundHex: '#7d6858',
    groundAccent: '#625042',
    ridgeHex: '#57534e',
    waterHex: '#2589a8',
    foliageHex: '#4d7c0f',
    hasRiver: true,
  },
};

export function buildIndusSettlementScene(
  settlement: HistoricalSettlement,
  period: IndusPeriodId,
  timeOfDay: TimeOfDayMode,
  selectedObjectId: string | null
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

  const texturesToDispose: THREE.Texture[] = [];
  const geosToDispose: THREE.BufferGeometry[] = [];
  const matsToDispose: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geosToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    matsToDispose.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texturesToDispose.push(t);
    return t;
  };

  const addCollider = (minX: number, maxX: number, minZ: number, maxZ: number, label?: string) => {
    wallColliders.push({ minX, maxX, minZ, maxZ, label });
  };

  const theme = THEME_PALETTES[settlement.environmentTheme];
  const densityScale = period === 'early' ? 0.74 : period === 'mature' ? 1.0 : 0.65;
  const wallHeightScale = period === 'early' ? 0.8 : period === 'mature' ? 1.0 : 0.78;

  // Materials (Warm, Storybook 3D palette)
  const groundTex = trackTex(makeEarthTexture(theme.groundHex, theme.groundAccent));
  const streetTex = trackTex(makeStreetPavementTexture());
  const bakedBrickTex = trackTex(makeProceduralBrickTexture('#c96b47', '#e5d4be', 18));
  const mudBrickTex = trackTex(makeProceduralBrickTexture('#caa77d', '#a68761', 14));
  const stoneTex = trackTex(makeProceduralBrickTexture('#a8a296', '#7d776d', 20));
  const cobbleTex = trackTex(makeProceduralBrickTexture('#847d78', '#615c58', 22));
  const awningTexA = trackTex(makeAwningStripeTexture('#dc2626', '#fef3c7'));
  const awningTexB = trackTex(makeAwningStripeTexture('#0284c7', '#fef3c7'));

  const groundMat = trackMat(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 }));
  const streetMat = trackMat(new THREE.MeshStandardMaterial({ map: streetTex, roughness: 0.85 }));
  const bakedBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: period === 'mature' ? bakedBrickTex : mudBrickTex,
      roughness: 0.78,
    })
  );
  const mudBrickMat = trackMat(new THREE.MeshStandardMaterial({ map: mudBrickTex, roughness: 0.86 }));
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.82 }));
  const primaryWallMat = settlement.architectureStyle.hasStoneWalls
    ? stoneMat
    : settlement.cautiousReconstruction
    ? mudBrickMat
    : period === 'mature'
    ? bakedBrickMat
    : mudBrickMat;

  const drainStoneMat = trackMat(new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.8 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7c4a26', roughness: 0.78 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4e2c15', roughness: 0.84 }));
  const plasterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#efe3ce', roughness: 0.82 }));
  const warmRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d89b65', roughness: 0.8 }));
  const terracottaMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c85a32', roughness: 0.65 }));
  const interiorFloorMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8f6944', roughness: 0.9 }));
  const bitumenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.45, metalness: 0.15 }));
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: theme.waterHex,
      roughness: 0.08,
      metalness: 0.12,
      transmission: 0.35,
      transparent: true,
      opacity: 0.88,
    })
  );
  const brassHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );

  // Reusable LatheGeometry for Terracotta Amphora Pots
  const potProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.26, 0.22),
    new THREE.Vector2(0.24, 0.42),
    new THREE.Vector2(0.12, 0.56),
    new THREE.Vector2(0.15, 0.64),
    new THREE.Vector2(0.11, 0.64),
  ];
  const amphoraGeo = trackGeo(new THREE.LatheGeometry(potProfile, 14));

  // Helper: Build Real Architectural 3D House with Open Doorway, Windows, Roof, & Interior Floor
  const doorwayTargets: Array<{ outside: [number, number, number]; inside: [number, number, number] }> = [];

  const createOpenHouse = (
    hx: number,
    hz: number,
    w: number,
    d: number,
    h: number,
    doorSide: 'south' | 'north' | 'east' | 'west',
    hasUpperTerrace = true
  ) => {
    const group = new THREE.Group();
    const wallT = 0.36;
    const doorW = 1.45;
    const doorH = Math.min(h - 0.5, 2.05);

    // Raised stone/brick foundation plinth
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.35, 0.22, d + 0.35)), stoneMat);
    plinth.position.y = 0.11;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    group.add(plinth);

    // Warm interior earthen/tile floor
    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w - wallT * 2, 0.06, d - wallT * 2)), interiorFloorMat);
    floor.position.y = 0.24;
    floor.receiveShadow = true;
    group.add(floor);

    // Solid side & back walls + split doorway front wall with real opening
    // Compute world rotation so doorway always faces doorSide cleanly
    const rotY =
      doorSide === 'south'
        ? 0
        : doorSide === 'north'
        ? Math.PI
        : doorSide === 'east'
        ? Math.PI / 2
        : -Math.PI / 2;
    group.rotation.y = rotY;
    group.position.set(hx, 0, hz);

    // Local coordinates: Front is +Z (doorSide), Back is -Z, Left is -X, Right is +X
    const localW = doorSide === 'east' || doorSide === 'west' ? d : w;
    const localD = doorSide === 'east' || doorSide === 'west' ? w : d;

    // Back Wall (-Z)
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(localW, h, wallT)), primaryWallMat);
    backWall.position.set(0, 0.22 + h * 0.5, -localD * 0.5 + wallT * 0.5);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    group.add(backWall);

    // Left & Right Side Walls with framed window cutouts
    [-1, 1].forEach((sideSign) => {
      const sx = sideSign * (localW * 0.5 - wallT * 0.5);
      // Lower apron below window
      const lowerApron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, h * 0.42, localD - wallT * 2)), primaryWallMat);
      lowerApron.position.set(sx, 0.22 + h * 0.21, 0);
      lowerApron.castShadow = true;
      lowerApron.receiveShadow = true;
      group.add(lowerApron);

      // Upper header above window
      const upperHeader = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, h * 0.26, localD - wallT * 2)), primaryWallMat);
      upperHeader.position.set(sx, 0.22 + h * 0.87, 0);
      upperHeader.castShadow = true;
      group.add(upperHeader);

      // Corner piers flanking the window
      [-1, 1].forEach((zSign) => {
        const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, h * 0.34, localD * 0.26)), primaryWallMat);
        pier.position.set(sx, 0.22 + h * 0.58, zSign * (localD * 0.31));
        pier.castShadow = true;
        group.add(pier);
      });

      // Timber window sill & lattice bars
      const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT + 0.14, 0.1, localD * 0.34)), darkWoodMat);
      sill.position.set(sx, 0.22 + h * 0.42, 0);
      group.add(sill);

      for (let bar = -1; bar <= 1; bar += 1) {
        const vBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, h * 0.32, 6)), darkWoodMat);
        vBar.position.set(sx, 0.22 + h * 0.58, bar * 0.28);
        group.add(vBar);
      }
    });

    // Front Wall (+Z) with Open Doorway in center!
    const jambW = (localW - doorW) * 0.5;
    if (jambW > 0.1) {
      [-1, 1].forEach((xSign) => {
        const jamb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(jambW, h, wallT)), primaryWallMat);
        jamb.position.set(xSign * (doorW * 0.5 + jambW * 0.5), 0.22 + h * 0.5, localD * 0.5 - wallT * 0.5);
        jamb.castShadow = true;
        jamb.receiveShadow = true;
        group.add(jamb);
      });
    }

    // Timber Door Lintel & Upper Wall above Doorway
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW + 0.4, 0.18, wallT + 0.12)), darkWoodMat);
    lintel.position.set(0, 0.22 + doorH + 0.08, localD * 0.5 - wallT * 0.5);
    lintel.castShadow = true;
    group.add(lintel);

    const transomH = Math.max(0.25, h - doorH - 0.16);
    const transom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW, transomH, wallT)), primaryWallMat);
    transom.position.set(0, 0.22 + doorH + 0.16 + transomH * 0.5, localD * 0.5 - wallT * 0.5);
    transom.castShadow = true;
    group.add(transom);

    // Carved Wooden Door (swung open inward 65 deg so opening is clear & inviting!)
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-doorW * 0.48, 0.22, localD * 0.5 - wallT * 0.5);
    doorPivot.rotation.y = 1.05; // Swung inward
    const doorLeaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW * 0.88, doorH - 0.05, 0.09)), woodMat);
    doorLeaf.position.set(doorW * 0.44, (doorH - 0.05) * 0.5, 0);
    doorLeaf.castShadow = true;
    doorPivot.add(doorLeaf);
    group.add(doorPivot);

    // Front Porch Step
    const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW + 0.5, 0.16, 0.65)), stoneMat);
    step.position.set(0, 0.08, localD * 0.5 + 0.25);
    step.receiveShadow = true;
    group.add(step);

    // Soft interior hearth point light glowing gently from inside doorway
    const roomLight = new THREE.PointLight('#fb923c', timeOfDay === 'evening' ? 3.2 : 0.7, 7);
    roomLight.position.set(0, 1.6, 0);
    hearthLights.push(roomLight);
    group.add(roomLight);

    // Rooftop rafters, beveled timber canopy & terrace parapet
    const roofDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(localW + 0.3, 0.2, localD + 0.3)), warmRoofMat);
    roofDeck.position.set(0, 0.22 + h + 0.1, 0);
    roofDeck.castShadow = true;
    roofDeck.receiveShadow = true;
    group.add(roofDeck);

    // Overhanging wooden roof beams
    for (let bx = -localW * 0.38; bx <= localW * 0.38; bx += 0.9) {
      const rafter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, localD + 0.65, 6)), darkWoodMat);
      rafter.rotation.x = Math.PI / 2;
      rafter.position.set(bx, 0.22 + h + 0.02, 0);
      group.add(rafter);
    }

    if (hasUpperTerrace) {
      // Rounded clay terrace parapet rail
      const railF = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(localW, 0.38, 0.22)), plasterMat);
      railF.position.set(0, 0.22 + h + 0.38, localD * 0.45);
      const railB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(localW, 0.38, 0.22)), plasterMat);
      railB.position.set(0, 0.22 + h + 0.38, -localD * 0.45);
      group.add(railF, railB);
    }

    // Porch terracotta storage jar beside doorway
    const porchJar = new THREE.Mesh(amphoraGeo, terracottaMat);
    porchJar.position.set(doorW * 0.85, 0.22, localD * 0.5 + 0.3);
    porchJar.castShadow = true;
    group.add(porchJar);

    rootGroup.add(group);

    // Register exact wall bounding box colliders in world coordinates leaving the DOORWAY OPEN!
    const halfW = w * 0.5;
    const halfD = d * 0.5;
    if (doorSide === 'south') {
      addCollider(hx - halfW, hx + halfW, hz - halfD, hz - halfD + 0.45, 'house-back');
      addCollider(hx - halfW, hx - halfW + 0.45, hz - halfD, hz + halfD, 'house-west');
      addCollider(hx + halfW - 0.45, hx + halfW, hz - halfD, hz + halfD, 'house-east');
      // Front wall split around doorway!
      addCollider(hx - halfW, hx - doorW * 0.45, hz + halfD - 0.45, hz + halfD, 'house-front-L');
      addCollider(hx + doorW * 0.45, hx + halfW, hz + halfD - 0.45, hz + halfD, 'house-front-R');
      doorwayTargets.push({ outside: [hx, 0, hz + halfD + 1.4], inside: [hx, 0.22, hz] });
    } else if (doorSide === 'north') {
      addCollider(hx - halfW, hx + halfW, hz + halfD - 0.45, hz + halfD, 'house-back');
      addCollider(hx - halfW, hx - halfW + 0.45, hz - halfD, hz + halfD, 'house-west');
      addCollider(hx + halfW - 0.45, hx + halfW, hz - halfD, hz + halfD, 'house-east');
      addCollider(hx - halfW, hx - doorW * 0.45, hz - halfD, hz - halfD + 0.45, 'house-front-L');
      addCollider(hx + doorW * 0.45, hx + halfW, hz - halfD, hz - halfD + 0.45, 'house-front-R');
      doorwayTargets.push({ outside: [hx, 0, hz - halfD - 1.4], inside: [hx, 0.22, hz] });
    } else if (doorSide === 'east') {
      addCollider(hx - halfW, hx - halfW + 0.45, hz - halfD, hz + halfD, 'house-back');
      addCollider(hx - halfW, hx + halfW, hz - halfD, hz - halfD + 0.45, 'house-north');
      addCollider(hx - halfW, hx + halfW, hz + halfD - 0.45, hz + halfD, 'house-south');
      addCollider(hx + halfW - 0.45, hx + halfW, hz - halfD, hz - doorW * 0.45, 'house-front-N');
      addCollider(hx + halfW - 0.45, hx + halfW, hz + doorW * 0.45, hz + halfD, 'house-front-S');
      doorwayTargets.push({ outside: [hx + halfW + 1.4, 0, hz], inside: [hx, 0.22, hz] });
    } else {
      addCollider(hx + halfW - 0.45, hx + halfW, hz - halfD, hz + halfD, 'house-back');
      addCollider(hx - halfW, hx + halfW, hz - halfD, hz - halfD + 0.45, 'house-north');
      addCollider(hx - halfW, hx + halfW, hz + halfD - 0.45, hz + halfD, 'house-south');
      addCollider(hx - halfW, hx - halfW + 0.45, hz - halfD, hz - doorW * 0.45, 'house-front-N');
      addCollider(hx - halfW, hx - halfW + 0.45, hz + doorW * 0.45, hz + halfD, 'house-front-S');
      doorwayTargets.push({ outside: [hx - halfW - 1.4, 0, hz], inside: [hx, 0.22, hz] });
    }
  };

  // Helper: Build Market Shop Stall with Striped Awning, Counter, Goods (Jars, Beads, Cloth, Scales)
  const createMarketShop = (sx: number, sz: number, rotY: number, awningTex: THREE.CanvasTexture, namePrefix: string) => {
    const shop = new THREE.Group();
    shop.position.set(sx, 0, sz);
    shop.rotation.y = rotY;

    // Stone floor platform
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.18, 3.2)), stoneMat);
    base.position.y = 0.09;
    base.receiveShadow = true;
    shop.add(base);

    // 4 Timber canopy posts
    [
      [-1.8, -1.3],
      [1.8, -1.3],
      [-1.8, 1.3],
      [1.8, 1.3],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.12, pz > 0 ? 2.6 : 2.9, 8)), darkWoodMat);
      post.position.set(px, (pz > 0 ? 2.6 : 2.9) * 0.5, pz);
      post.castShadow = true;
      shop.add(post);
    });

    // Sloped Striped Fabric Awning Canopy
    const awningMat = trackMat(new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72, side: THREE.DoubleSide }));
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 0.1, 3.5)), awningMat);
    canopy.position.set(0, 2.75, 0);
    canopy.rotation.x = 0.14;
    canopy.castShadow = true;
    shop.add(canopy);

    // Brick & Timber Shop Counter in Front
    const counterBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.88, 0.75)), bakedBrickMat);
    counterBase.position.set(0, 0.54, 0.75);
    counterBase.castShadow = true;
    const counterTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.12, 0.9)), woodMat);
    counterTop.position.set(0, 1.0, 0.75);
    counterTop.castShadow = true;
    shop.add(counterBase, counterTop);

    // Visible Wares on Counter: Pottery amphorae, Carnelian Bead Tray, Dyed Cloth Bolts, Balance Scale
    for (let j = -1; j <= 0; j++) {
      const pot = new THREE.Mesh(amphoraGeo, terracottaMat);
      pot.scale.set(0.65, 0.65, 0.65);
      pot.position.set(-1.1 + j * 0.4, 1.06, 0.75);
      pot.castShadow = true;
      shop.add(pot);
    }

    // Wooden tray with bright carnelian & turquoise lapis beads
    const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.08, 0.5)), darkWoodMat);
    tray.position.set(0.0, 1.08, 0.75);
    shop.add(tray);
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

    // Rolled bolts of colorful cotton cloth
    ['#e11d48', '#0ea5e9', '#f59e0b'].forEach((col, cIdx) => {
      const bolt = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.58, 10)),
        trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }))
      );
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(1.1, 1.14 + cIdx * 0.12, 0.75 - (cIdx % 2) * 0.12);
      shop.add(bolt);
    });

    // Chert weights & brass pan scale on counter
    const scalePole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.03, 0.45, 6)), brassHighlightMat);
    scalePole.position.set(0.55, 1.28, 0.75);
    const scaleBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.03, 0.03)), brassHighlightMat);
    scaleBeam.position.set(0.55, 1.48, 0.75);
    shop.add(scalePole, scaleBeam);

    // Extra Grain Sacks stacked beside stall
    for (let s = 0; s < 2; s++) {
      const sack = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.24, 0.28, 6, 10)), plasterMat);
      sack.position.set(-1.55 + s * 0.45, 0.4, 1.2);
      sack.castShadow = true;
      shop.add(sack);
    }

    // Warm shop lantern
    const lanternLight = new THREE.PointLight('#fb923c', timeOfDay === 'evening' ? 4.8 : 0.9, 10);
    lanternLight.position.set(0, 2.2, 0.8);
    hearthLights.push(lanternLight);
    shop.add(lanternLight);

    rootGroup.add(shop);
    addCollider(sx - 2.1, sx + 2.1, sz - 1.5, sz + 1.5, namePrefix);
  };

  // 1. Regional Ground Plain (Rounded terrain feel)
  const basePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(190, 190)), groundMat);
  basePlane.rotateX(-Math.PI / 2);
  basePlane.receiveShadow = true;
  rootGroup.add(basePlane);

  // 2. Main Paved Boulevards, Sidewalk Curbs & Covered Brick Drains
  const nsBoulevard = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(7.2, 60)), streetMat);
  nsBoulevard.rotateX(-Math.PI / 2);
  nsBoulevard.position.set(0, 0.02, 0);
  nsBoulevard.receiveShadow = true;
  rootGroup.add(nsBoulevard);

  const ewStreet = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(58, 6.2)), streetMat);
  ewStreet.rotateX(-Math.PI / 2);
  ewStreet.position.set(0, 0.022, 5);
  ewStreet.receiveShadow = true;
  rootGroup.add(ewStreet);

  // Street Drainage Channel + Water Shimmer + Inspection Stone Slabs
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

  // 3. Horizon Rolling Hills (Soft Storybook Domes instead of sharp cones)
  const ridgeMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.ridgeHex, roughness: 0.92 }));
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI + (i / 8) * Math.PI;
    const dist = 68 + (i % 2) * 10;
    const rad = settlement.environmentTheme === 'himalayan_foothills' ? 22 : 16;
    const hillH = settlement.environmentTheme === 'himalayan_foothills' ? 14 + (i % 3) * 4 : 6 + (i % 2) * 3;
    const hill = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), ridgeMat);
    hill.scale.set(1.2, hillH / rad, 1.0);
    hill.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist - 14);
    hill.receiveShadow = true;
    rootGroup.add(hill);
  }

  // 4. River Channel, Stepped Brick Landing Ghat & Boats
  if (theme.hasRiver) {
    const channelW = settlement.environmentTheme === 'ghaggar_semi_arid' && period === 'late' ? 9 : 18;
    const riverMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(190, channelW)), waterMat);
    riverMesh.rotateX(-Math.PI / 2);
    riverMesh.position.set(0, 0.08, -36);
    waterMeshes.push(riverMesh);
    rootGroup.add(riverMesh);

    // Stepped Brick Landing Ghat descending into water
    for (let st = 0; st < 4; st++) {
      const ghatStep = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 0.28, 1.2)), bakedBrickMat);
      ghatStep.position.set(0, 0.72 - st * 0.18, -24.5 - st * 1.15);
      ghatStep.receiveShadow = true;
      ghatStep.castShadow = true;
      rootGroup.add(ghatStep);
    }

    // Timber Mooring Bollards
    [-10, -3.5, 3.5, 10].forEach((bx) => {
      const bollard = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.85, 8)), darkWoodMat);
      bollard.position.set(bx, 0.85, -24.2);
      bollard.castShadow = true;
      rootGroup.add(bollard);
    });

    // Curved Wooden Harappan Cargo Riverboats (Composite multi-part hulls + reed cabins + oars)
    [-11, 8].forEach((bx, bIdx) => {
      const boat = new THREE.Group();
      // Tapered rounded keel hull
      const hull = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(1.05, 4.6, 6, 12)), woodMat);
      hull.rotation.z = Math.PI / 2;
      hull.scale.set(0.55, 1.0, 1.0);
      hull.castShadow = true;

      // Arched woven matting cabin
      const cabin = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.85, 0.92, 2.4, 10, 1, false, 0, Math.PI)),
        plasterMat
      );
      cabin.rotation.z = Math.PI / 2;
      cabin.position.set(-0.2, 0.45, 0);
      cabin.castShadow = true;

      // Cargo terracotta jars on deck
      const deckPot = new THREE.Mesh(amphoraGeo, terracottaMat);
      deckPot.position.set(1.6, 0.35, 0.25);

      // Long steering oar
      const oar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.9, 6)), darkWoodMat);
      oar.position.set(-3.0, 0.4, 0.7);
      oar.rotation.z = 0.65;

      boat.add(hull, cabin, deckPot, oar);
      boat.position.set(bx, 0.22, -31.5 - bIdx * 2.5);
      boatsAndCarts.push(boat);
      rootGroup.add(boat);
    });
  }

  // 5. Rounded Storybook Trees (Multi-clump Peepal Canopies + Palms)
  const treePositions: Array<[number, number]> = [
    [-21, -20],
    [-24, 2],
    [-20, 18],
    [22, -18],
    [24, 10],
    [20, 22],
    [-12, -23],
    [13, -23],
    [-5, 24],
    [6, 24],
  ];
  const foliageMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.foliageHex, roughness: 0.82 }));
  treePositions.forEach(([tx, tz], i) => {
    const treeGroup = new THREE.Group();
    treeGroup.position.set(tx, 0, tz);
    const sc = 0.85 + (i % 3) * 0.2;

    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 2.8 * sc, 8)), woodMat);
    trunk.position.y = 1.4 * sc;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    // 3 overlapping rounded foliage puffs for warm storybook silhouettes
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

  // 6. Citadel Platform, Ramparts & Great Bath
  const arch = settlement.architectureStyle;

  if (arch.hasCitadel) {
    const citadelH = (settlement.cautiousReconstruction ? 1.5 : 2.2) * wallHeightScale;
    const citadelPlat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21, citadelH, 16)), mudBrickMat);
    citadelPlat.position.set(-14, citadelH * 0.5, -7);
    citadelPlat.receiveShadow = true;
    citadelPlat.castShadow = true;
    rootGroup.add(citadelPlat);

    // Fortified brick walls with gateway opening on the East side facing main boulevard
    const wallH = (arch.hasStoneWalls ? 3.8 : 2.8) * wallHeightScale;
    const northWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21.4, wallH, 1.2)), primaryWallMat);
    northWall.position.set(-14, citadelH + wallH * 0.5, 1.0);
    northWall.castShadow = true;
    rootGroup.add(northWall);

    // Twin Rounded Gate Bastions facing the street
    [-3.8, -0.8].forEach((gz) => {
      const bastion = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.25, wallH * 1.25, 12)), primaryWallMat);
      bastion.position.set(-3.4, citadelH + wallH * 0.62, gz - 4.5);
      bastion.castShadow = true;
      rootGroup.add(bastion);
    });

    addCollider(-24.5, -3.5, -15, 1.6, 'citadel-platform');

    const gateLamp = new THREE.PointLight('#f59e0b', timeOfDay === 'evening' ? 6.0 : 1.1, 16);
    gateLamp.position.set(-3.5, citadelH + wallH + 0.4, -6.5);
    streetLamps.push(gateLamp);
    rootGroup.add(gateLamp);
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

    // Descending brick staircases
    [-1, 1].forEach((dir) => {
      for (let st = 0; st < 4; st++) {
        const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.18, 0.55)), bakedBrickMat);
        step.position.set(-13, deckY + 0.78 - st * 0.16, -7 + dir * (2.6 - st * 0.5));
        rootGroup.add(step);
      }
    });

    // Colonnade piers with timber eaves
    for (let px = -18; px <= -8; px += 2.5) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 2.2 * wallHeightScale, 0.7)), bakedBrickMat);
      pier.position.set(px, deckY + 1.1 * wallHeightScale, -2.7);
      pier.castShadow = true;
      rootGroup.add(pier);
    }
  }

  if (arch.hasReservoirs) {
    const tankFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12, 1.3, 9)), stoneMat);
    tankFrame.position.set(11, 0.65, -13);
    tankFrame.receiveShadow = true;
    const tankWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.8, 0.28, 7.0)), waterMat);
    tankWater.position.set(11, 1.16, -13);
    waterMeshes.push(tankWater);
    rootGroup.add(tankFrame, tankWater);
    addCollider(4.8, 17.2, -17.6, -8.4, 'reservoir');
  }

  if (arch.hasDockyardBasin) {
    const basinOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 1.5, 17)), bakedBrickMat);
    basinOuter.position.set(14, 0.75, -10);
    const basinWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.8, 0.25, 14.5)), waterMat);
    basinWater.position.set(14, 1.38, -10);
    waterMeshes.push(basinWater);
    rootGroup.add(basinOuter, basinWater);
    addCollider(7.5, 20.5, -18.8, -1.2, 'dockyard-basin');
  }

  // 7. Lower Town Multi-Room Open Houses (With Real Doorways, Windows, & Roofs)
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
    if (settlement.id === 'lothal' && cfg.x > 6 && cfg.z < 2) continue;
    createOpenHouse(cfg.x, cfg.z, cfg.w, cfg.d, cfg.h, cfg.door, i % 2 === 0);
  }

  // 8. Market Stalls (Shops with Striped Awnings, Counters, Pottery, Beads & Cloth)
  createMarketShop(7.5, 0.2, -Math.PI * 0.5, awningTexA, 'market-stall-east');
  createMarketShop(-7.5, 0.4, Math.PI * 0.5, awningTexB, 'market-stall-west');

  // 9. Round Baked-Brick Community Well with Timber Pulley & Hanging Bucket/Pot
  const wellX = 0;
  const wellZ = 14.5;
  const wellGroup = new THREE.Group();
  wellGroup.position.set(wellX, 0, wellZ);

  const wellPavement = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 2.8, 0.16, 20)), stoneMat);
  wellPavement.position.y = 0.08;
  wellPavement.receiveShadow = true;

  // Rounded brick parapet ring via LatheGeometry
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

  // Wooden A-frame Pulley Over Well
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

  // 10. Pottery Workshop: Domed Brick Beehive Kiln + Spinning Potter's Wheel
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

  const kilnLight = new THREE.PointLight('#f97316', timeOfDay === 'evening' ? 5.8 : 1.8, 16);
  kilnLight.position.set(0, 1.2, 1.8);
  hearthLights.push(kilnLight);

  // Throwing wheel beside kiln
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

  // 11. Agricultural Farm Field with Sprouting Wheat/Barley & Irrigation Channel
  const farmX = 14.5;
  const farmZ = 18.5;
  const farmField = new THREE.Group();
  farmField.position.set(farmX, 0, farmZ);

  const fieldTex = trackTex(makeEarthTexture('#6e4e2e', '#4f371d', true));
  const fieldBed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.5, 0.22, 8.5)),
    trackMat(new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.95 }))
  );
  fieldBed.position.y = 0.11;
  fieldBed.receiveShadow = true;

  // Irrigation trough running along edge of farm
  const irrigTrough = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 0.18, 0.7)), mudBrickMat);
  irrigTrough.position.set(0, 0.14, -4.5);
  const irrigWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10.2, 0.45)), waterMat);
  irrigWater.rotateX(-Math.PI / 2);
  irrigWater.position.set(0, 0.25, -4.5);
  waterMeshes.push(irrigWater);

  // Sprouting Crop Stalks (InstancedMesh)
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

  // 12. Interactive Archaeological Artifact Targets
  settlement.interactiveObjects.forEach((obj) => {
    const [ax, ay, az] = obj.anchorPosition;
    const isSelected = obj.id === selectedObjectId;

    const beaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color:
          obj.evidenceStatus === 'archaeologically_supported'
            ? '#38bdf8'
            : obj.evidenceStatus === 'historically_informed_reconstruction'
            ? '#f59e0b'
            : '#f43f5e',
        emissive: isSelected ? '#fb923c' : '#0284c7',
        emissiveIntensity: isSelected ? 0.95 : 0.4,
        roughness: 0.28,
      })
    );

    const markerGroup = new THREE.Group();
    markerGroup.position.set(ax, ay, az);
    markerGroup.userData = { targetKind: 'object', targetId: obj.id };

    const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 0.85, 12)), plasterMat);
    plinth.position.y = 0.42;
    plinth.userData = { targetKind: 'object', targetId: obj.id };

    const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.48, 0)), beaconMat);
    crystal.position.y = 1.48;
    crystal.userData = { targetKind: 'object', targetId: obj.id };

    const haloRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.85, 1.15, 24)),
      isSelected ? brassHighlightMat : beaconMat
    );
    haloRing.rotateX(-Math.PI / 2);
    haloRing.position.y = 0.08;
    haloRing.userData = { targetKind: 'object', targetId: obj.id };

    const tapZone = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1.6, 10, 8)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    tapZone.position.y = 1.1;
    tapZone.userData = { targetKind: 'object', targetId: obj.id };

    markerGroup.add(plinth, crystal, haloRing, tapZone);
    rootGroup.add(markerGroup);

    targets.push({
      kind: 'object',
      id: obj.id,
      mesh: markerGroup,
      ringMesh: haloRing,
      worldPos: new THREE.Vector3(ax, ay + 1.5, az),
    });
  });

  // 13. Populate Rich Living Townspeople + Activity Workers + Named Guide Characters
  // Named Settlement Guide Characters (clickable for full historical dialogue!)
  settlement.characters.forEach((char, idx) => {
    const [cx, cy, cz] = char.anchorPosition;
    activityCharacters.push({
      id: char.id,
      roleTitle: char.roleTitle,
      craftOrActivity: char.craftOrActivity,
      animationState: idx === 0 ? 'Idle' : 'Work',
      colorAccent: char.colorAccent,
      position: [cx, cy, cz],
      rotationY: idx % 2 === 0 ? 0.4 : -0.4,
      propType: 'scroll',
      linkedCharacterId: char.id,
    });
  });

  // Townspeople performing visible daily work:
  // A. Shop Trader behind East Market Counter
  activityCharacters.push({
    id: `${settlement.id}-worker-trader`,
    roleTitle: 'Marketplace Bead & Spice Trader',
    craftOrActivity: 'Weighing carnelian beads & cloth at market stall',
    animationState: 'Work',
    colorAccent: '#dc2626',
    position: [8.6, 0.18, 0.2],
    rotationY: -Math.PI * 0.5,
    propType: 'basket',
    linkedCharacterId: settlement.characters[0]?.id,
  });

  // B. Farmer tending crops by Irrigation Field
  activityCharacters.push({
    id: `${settlement.id}-worker-farmer`,
    roleTitle: 'Barley & Wheat Cultivator',
    craftOrActivity: 'Tending irrigated grain furrows',
    animationState: 'Work',
    colorAccent: '#65a30d',
    position: [12.5, 0.22, 16.5],
    rotationY: 0.6,
    propType: 'hoe',
    linkedCharacterId: settlement.characters[1]?.id || settlement.characters[0]?.id,
  });

  // C. Potter shaping vessels at spinning wheel by Beehive Kiln
  activityCharacters.push({
    id: `${settlement.id}-worker-potter`,
    roleTitle: 'Master Terracotta Potter',
    craftOrActivity: 'Throwing red-slip jars on stone wheel',
    animationState: 'Work',
    colorAccent: '#ea580c',
    position: [kilnX + 2.8, 0, kilnZ + 1.5],
    rotationY: Math.PI,
    propType: 'pot',
    linkedCharacterId: settlement.characters[0]?.id,
  });

  // D. Citizen drawing water at the Brick Community Well
  activityCharacters.push({
    id: `${settlement.id}-worker-well`,
    roleTitle: 'Civic Water Bearer',
    craftOrActivity: 'Drawing fresh groundwater from brick well',
    animationState: 'Work',
    colorAccent: '#0284c7',
    position: [wellX + 1.65, 0.16, wellZ],
    rotationY: -Math.PI * 0.5,
    propType: 'pot',
    linkedCharacterId: settlement.characters[1]?.id || settlement.characters[0]?.id,
  });

  // E. Strolling Citizens walking along clear street lanes & entering houses ONLY through doors!
  const doorA = doorwayTargets[0];
  const walkingPaths: Array<{
    id: string;
    role: string;
    color: string;
    waypoints: Array<[number, number, number]>;
    speed: number;
    prop: 'pot' | 'basket' | 'none';
  }> = [
    {
      id: `${settlement.id}-walker-1`,
      role: 'Neighborhood Water Carrier',
      color: '#0ea5e9',
      waypoints: [
        [1.4, 0, -18],
        [1.4, 0, 4],
        [1.4, 0, 14],
        [-1.4, 0, 14],
        [-1.4, 0, 4],
        [-1.4, 0, -18],
      ],
      speed: 1.55,
      prop: 'pot',
    },
    {
      id: `${settlement.id}-walker-2`,
      role: 'Street Grain Merchant',
      color: '#f59e0b',
      waypoints: [
        [14, 0, 5.2],
        [3.0, 0, 5.2],
        [-5.2, 0, 5.2],
        [-5.2, 0, 6.2],
        [3.0, 0, 6.2],
        [14, 0, 6.2],
      ],
      speed: 1.45,
      prop: 'basket',
    },
    {
      id: `${settlement.id}-walker-3`,
      role: 'Homeowner Entering Doorway',
      color: '#ec4899',
      waypoints: doorA
        ? [
            [1.0, 0, 6.2],
            doorA.outside,
            doorA.inside,
            doorA.outside,
            [1.0, 0, 6.2],
          ]
        : [
            [2.0, 0, 6.0],
            [8.0, 0, 6.0],
            [8.0, 0, 10.0],
            [2.0, 0, 10.0],
          ],
      speed: 1.3,
      prop: 'none',
    },
    {
      id: `${settlement.id}-walker-4`,
      role: 'Wharf Inspector',
      color: '#10b981',
      waypoints: [
        [-6, 0.72, -23.5],
        [0, 0.72, -23.5],
        [6, 0.72, -23.5],
        [0, 0.72, -23.5],
      ],
      speed: 1.35,
      prop: 'scroll',
    },
  ];

  walkingPaths.forEach((wp, idx) => {
    activityCharacters.push({
      id: wp.id,
      roleTitle: wp.role,
      craftOrActivity: 'Walking ancient Indus streets & courtyards',
      animationState: 'Walk',
      colorAccent: wp.color,
      position: wp.waypoints[0],
      waypoints: wp.waypoints,
      speed: wp.speed,
      propType: wp.prop,
      linkedCharacterId: settlement.characters[idx % settlement.characters.length]?.id,
    });
  });

  // Populate lightweight `actors` refs for test & legacy compatibility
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
      baseSpeed: ac.speed || 1.5,
      isPedestrian: ac.animationState === 'Walk',
      waypoints: ac.waypoints?.map((w) => new THREE.Vector3(...w)),
      waypointIdx: 0,
      walkSpeed: ac.speed || 1.4,
    });
  });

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
    dispose: () => {
      geosToDispose.forEach((g) => g.dispose());
      matsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Procedural Three.js World Builder for Indus Valley Settlements (all 14 sites)
 * Follows Veylentra Three.js rules:
 * - Procedural CanvasTexture brickwork/limestone/soil/water with SRGBColorSpace
 * - InstancedMesh for crops, palm/pine trees, and scattered mud bricks
 * - Environment-specific landforms + period density adaptation (Early / Mature / Late)
 * - Articulated daily-life artisan figures & interactive object anchors
 * - Clean resource disposal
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
}

export interface AnimatedActorRef {
  group: THREE.Group;
  armGroup: THREE.Group;
  baseY: number;
  phaseOffset: number;
  baseSpeed: number;
}

export interface BuiltSettlementScene {
  rootGroup: THREE.Group;
  targets: SceneInteractiveTarget[];
  actors: AnimatedActorRef[];
  boatsAndCarts: THREE.Object3D[];
  waterMeshes: THREE.Mesh[];
  hearthLights: THREE.PointLight[];
  dispose: () => void;
}

function makeProceduralBrickTexture(primaryHex: string, mortarHex: string, toneVariance = 16): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const baseColor = new THREE.Color(primaryHex);
  const rows = 8;
  const cols = 4;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offsetX = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const jitter = ((r * 17 + c * 31) % 7) - 3;
      const rr = Math.min(255, Math.max(0, Math.round(baseColor.r * 255 + jitter * toneVariance * 0.3)));
      const gg = Math.min(255, Math.max(0, Math.round(baseColor.g * 255 + jitter * toneVariance * 0.25)));
      const bb = Math.min(255, Math.max(0, Math.round(baseColor.b * 255 + jitter * toneVariance * 0.2)));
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

function makeEarthTexture(hexA: string, hexB: string, furrowPattern = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hexA;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = hexB;
  if (furrowPattern) {
    for (let y = 0; y < 256; y += 16) {
      ctx.fillRect(0, y, 256, 5);
    }
    for (let x = 0; x < 256; x += 48) {
      ctx.fillRect(x, 0, 4, 256);
    }
  } else {
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillRect(x, y, 4 + (i % 6), 3 + (i % 5));
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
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
    groundHex: '#9c7f57',
    groundAccent: '#7d623f',
    ridgeHex: '#786245',
    waterHex: '#1b6b88',
    foliageHex: '#3f6212',
    hasRiver: true,
  },
  kutch_arid_stone: {
    groundHex: '#b39977',
    groundAccent: '#947c5d',
    ridgeHex: '#78716c',
    waterHex: '#0e7490',
    foliageHex: '#4d6b23',
    hasRiver: false,
  },
  gujarat_estuary: {
    groundHex: '#9a7d56',
    groundAccent: '#7a5f3c',
    ridgeHex: '#6c5a45',
    waterHex: '#155e75',
    foliageHex: '#365314',
    hasRiver: true,
  },
  ghaggar_semi_arid: {
    groundHex: '#ab8c5c',
    groundAccent: '#8c6e42',
    ridgeHex: '#80684a',
    waterHex: '#24758c',
    foliageHex: '#4d7c0f',
    hasRiver: true,
  },
  makran_coastal: {
    groundHex: '#a8906e',
    groundAccent: '#857054',
    ridgeHex: '#57534e',
    waterHex: '#0369a1',
    foliageHex: '#576832',
    hasRiver: true,
  },
  himalayan_foothills: {
    groundHex: '#6d784f',
    groundAccent: '#545e3b',
    ridgeHex: '#475569',
    waterHex: '#0284c7',
    foliageHex: '#14532d',
    hasRiver: true,
  },
  deccan_frontier: {
    groundHex: '#5c4d42',
    groundAccent: '#463930',
    ridgeHex: '#44403c',
    waterHex: '#1d6b87',
    foliageHex: '#3f6212',
    hasRiver: true,
  },
};

function createCharacterFigure(colorHex: string): { group: THREE.Group; armGroup: THREE.Group } {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: '#8d5b3e', roughness: 0.78 });
  const clothMat = new THREE.MeshStandardMaterial({ color: '#e7dfd1', roughness: 0.88 });
  const accentMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72 });

  const lowerWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.9, 10), clothMat);
  lowerWrap.position.y = 0.45;
  lowerWrap.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.7, 10), skinMat);
  torso.position.y = 1.25;
  torso.castShadow = true;

  const shawl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.46, 10, 1, false, 0, Math.PI * 1.4), accentMat);
  shawl.position.y = 1.32;
  shawl.rotation.y = 0.5;
  shawl.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), skinMat);
  head.position.y = 1.82;
  head.castShadow = true;

  const turban = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 8, 14), accentMat);
  turban.position.y = 1.92;
  turban.rotation.x = Math.PI / 2;

  const armGroup = new THREE.Group();
  armGroup.position.set(0.26, 1.45, 0);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.44, 4, 8), skinMat);
  rightArm.position.set(0.06, -0.22, 0.14);
  rightArm.rotation.x = -0.6;
  armGroup.add(rightArm);

  group.add(lowerWrap, torso, shawl, head, turban, armGroup);
  return { group, armGroup };
}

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
  const waterMeshes: THREE.Mesh[] = [];
  const hearthLights: THREE.PointLight[] = [];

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

  const theme = THEME_PALETTES[settlement.environmentTheme];
  const densityScale = period === 'early' ? 0.68 : period === 'mature' ? 1.0 : 0.56;
  const wallHeightScale = period === 'early' ? 0.72 : period === 'mature' ? 1.0 : 0.65;

  // Materials matching geology & chronology
  const groundTex = trackTex(makeEarthTexture(theme.groundHex, theme.groundAccent));
  const bakedBrickTex = trackTex(makeProceduralBrickTexture('#b95d3e', '#d6c1a8', 18));
  const mudBrickTex = trackTex(makeProceduralBrickTexture('#b69771', '#917452', 14));
  const stoneTex = trackTex(makeProceduralBrickTexture('#9b9588', '#6e685e', 20));
  const cobbleTex = trackTex(makeProceduralBrickTexture('#78716c', '#57534e', 24));

  const groundMat = trackMat(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.96 }));
  const bakedBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: period === 'mature' ? bakedBrickTex : mudBrickTex,
      roughness: 0.85,
    })
  );
  const mudBrickMat = trackMat(new THREE.MeshStandardMaterial({ map: mudBrickTex, roughness: 0.92 }));
  const stoneMat = trackMat(new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.88 }));
  const primaryWallMat = settlement.architectureStyle.hasStoneWalls
    ? stoneMat
    : settlement.cautiousReconstruction
    ? mudBrickMat
    : period === 'mature'
    ? bakedBrickMat
    : mudBrickMat;
  const drainStoneMat = trackMat(new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.82 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.86 }));
  const plasterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d8c7ab', roughness: 0.9 }));
  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: theme.waterHex,
      roughness: 0.12,
      metalness: 0.1,
      transmission: 0.25,
      transparent: true,
      opacity: 0.88,
    })
  );
  const brassHighlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#f97316',
      emissiveIntensity: 0.7,
      roughness: 0.3,
    })
  );

  // 1. Regional Ground Plain & Topographic Horizon Ridges
  const basePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(170, 170)), groundMat);
  basePlane.rotateX(-Math.PI / 2);
  basePlane.receiveShadow = true;
  rootGroup.add(basePlane);

  const ridgeMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.ridgeHex, roughness: 0.95 }));
  if (
    settlement.environmentTheme === 'kutch_arid_stone' ||
    settlement.environmentTheme === 'himalayan_foothills' ||
    settlement.environmentTheme === 'makran_coastal'
  ) {
    const hillCount = settlement.environmentTheme === 'himalayan_foothills' ? 7 : 5;
    for (let i = 0; i < hillCount; i++) {
      const ang = -Math.PI + (i / hillCount) * Math.PI;
      const dist = 58 + (i % 2) * 10;
      const radius = settlement.environmentTheme === 'himalayan_foothills' ? 16 : 12;
      const height = settlement.environmentTheme === 'himalayan_foothills' ? 15 + (i % 3) * 5 : 6 + (i % 2) * 3;
      const hill = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(radius, height, 6)), ridgeMat);
      hill.position.set(Math.cos(ang) * dist, height * 0.42, Math.sin(ang) * dist - 14);
      hill.receiveShadow = true;
      rootGroup.add(hill);
    }
  }

  // 2. River / Coastal / Paleochannel Hydrology
  if (theme.hasRiver) {
    const channelW = settlement.environmentTheme === 'ghaggar_semi_arid' && period === 'late' ? 7 : 14;
    const riverMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(170, channelW)), waterMat);
    riverMesh.rotateX(-Math.PI / 2);
    riverMesh.position.set(0, 0.08, -32);
    waterMeshes.push(riverMesh);
    rootGroup.add(riverMesh);

    // Silt embankment edge
    const bankMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(170, 0.6, 3.2)),
      trackMat(new THREE.MeshStandardMaterial({ color: theme.groundAccent, roughness: 0.95 }))
    );
    bankMesh.position.set(0, 0.3, -24.5);
    bankMesh.receiveShadow = true;
    rootGroup.add(bankMesh);

    if (period !== 'late' || settlement.id === 'lothal') {
      const skiff = new THREE.Group();
      const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 0.55, 1.8)), woodMat);
      hull.castShadow = true;
      const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 0.9, 1.3)), plasterMat);
      cabin.position.set(-0.4, 0.65, 0);
      skiff.add(hull, cabin);
      skiff.position.set(-14, 0.35, -31.5);
      boatsAndCarts.push(skiff);
      rootGroup.add(skiff);
    }
  }

  // 3. Instanced Regional Foliage (Acacia / Palm / Pine / Scrub)
  const treeCount = settlement.environmentTheme === 'kutch_arid_stone' || settlement.environmentTheme === 'makran_coastal' ? 22 : 34;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 2.8, 6));
  const canopyGeo =
    settlement.environmentTheme === 'himalayan_foothills'
      ? trackGeo(new THREE.ConeGeometry(1.5, 4.4, 7))
      : trackGeo(new THREE.DodecahedronGeometry(1.4, 0));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, woodMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(
    canopyGeo,
    trackMat(new THREE.MeshStandardMaterial({ color: theme.foliageHex, roughness: 0.9 })),
    treeCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.14;
    const rad = 28 + (i % 5) * 6.5;
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;
    const sc = 0.75 + (i % 4) * 0.22;
    dummy.position.set(tx, 1.4 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.y = i * 0.7;
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      tx,
      (settlement.environmentTheme === 'himalayan_foothills' ? 3.5 : 2.9) * sc,
      tz
    );
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i, dummy.matrix);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  rootGroup.add(trunkInst, canopyInst);

  // 4. Settlement Core Architecture (Adapted per site flags & period)
  const arch = settlement.architectureStyle;

  // Raised Citadel Mound / Platform
  if (arch.hasCitadel) {
    const citadelH = (settlement.cautiousReconstruction ? 1.6 : 2.6) * wallHeightScale;
    const citadelPlat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20, citadelH, 16)), mudBrickMat);
    citadelPlat.position.set(-4, citadelH * 0.5, -5);
    citadelPlat.receiveShadow = true;
    citadelPlat.castShadow = true;
    rootGroup.add(citadelPlat);

    // Fortified Perimeter Walls & Gate Bastions
    const wallH = (arch.hasStoneWalls ? 4.2 : 3.2) * wallHeightScale;
    const northWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20.6, wallH, 1.2)), primaryWallMat);
    northWall.position.set(-4, citadelH + wallH * 0.5, 3.0);
    northWall.castShadow = true;
    const westWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, wallH, 16.4)), primaryWallMat);
    westWall.position.set(-14.2, citadelH + wallH * 0.5, -5);
    westWall.castShadow = true;
    rootGroup.add(northWall, westWall);

    // Pair of Gatehouse Pillars at North Gate
    [-6.8, -1.2].forEach((gx) => {
      const bastion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, wallH * 1.18, 2.2)), primaryWallMat);
      bastion.position.set(gx, citadelH + wallH * 0.59, 3.2);
      bastion.castShadow = true;
      rootGroup.add(bastion);
    });
  }

  // Monumental Features Specific to Historic Sites
  if (arch.hasGreatBath) {
    const deckY = 2.6 * wallHeightScale;
    const bathOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 0.9, 8)), bakedBrickMat);
    bathOuter.position.set(-2, deckY + 0.45, -6);
    const waterPool = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.8, 0.22, 4.8)), waterMat);
    waterPool.position.set(-2, deckY + 0.88, -6);
    waterMeshes.push(waterPool);
    rootGroup.add(bathOuter, waterPool);

    // Colonnade brick piers around Great Bath
    for (let px = -6.5; px <= 2.5; px += 3) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 2.1 * wallHeightScale, 0.7)), bakedBrickMat);
      pier.position.set(px, deckY + 1.05 * wallHeightScale, -1.6);
      pier.castShadow = true;
      rootGroup.add(pier);
    }
  }

  if (arch.hasReservoirs) {
    // Dholavira Stepped Sandstone Reservoirs
    const tankFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13, 1.3, 9.5)), stoneMat);
    tankFrame.position.set(3, 0.65, -7);
    tankFrame.receiveShadow = true;
    const tankWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5, 0.25, 7.2)), waterMat);
    tankWater.position.set(3, 1.15, -7);
    waterMeshes.push(tankWater);
    rootGroup.add(tankFrame, tankWater);

    // Stepped embankment ledges
    for (let st = 0; st < 3; st++) {
      const stepLedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.8 - st * 0.6, 0.28, 0.7)), stoneMat);
      stepLedge.position.set(3, 1.15 - st * 0.22, -3.7 - st * 0.65);
      rootGroup.add(stepLedge);
    }
  }

  if (arch.hasDockyardBasin) {
    // Lothal Monumental Baked-Brick Rectangular Basin
    const basinOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.5, 1.6, 20)), bakedBrickMat);
    basinOuter.position.set(11, 0.8, -2);
    const basinWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.6, 0.25, 17.2)), waterMat);
    basinWater.position.set(11, 1.48, -2);
    waterMeshes.push(basinWater);
    rootGroup.add(basinOuter, basinWater);

    // Small wooden craft resting along Lothal basin rim
    const harborBoat = new THREE.Group();
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.55, 5.2)), woodMat);
    hull.castShadow = true;
    harborBoat.add(hull);
    harborBoat.position.set(11, 1.65, -3);
    boatsAndCarts.push(harborBoat);
    rootGroup.add(harborBoat);
  }

  if (arch.hasPloughedField) {
    // Kalibangan Criss-Cross Ploughed Field Block
    const fieldTex = trackTex(makeEarthTexture('#6e4e2e', '#4b331b', true));
    const fieldMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(12, 0.24, 10)),
      trackMat(new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.97 }))
    );
    fieldMesh.position.set(10, 0.12, 9);
    fieldMesh.receiveShadow = true;
    rootGroup.add(fieldMesh);

    // Instanced sprouting crops along dual furrows
    const stalkGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.75, 5));
    const stalkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.88 }));
    const cropInst = new THREE.InstancedMesh(stalkGeo, stalkMat, 36);
    for (let c = 0; c < 36; c++) {
      const gx = 5.2 + (c % 6) * 1.9;
      const gz = 5.2 + Math.floor(c / 6) * 1.5;
      dummy.position.set(gx, 0.52, gz);
      dummy.scale.set(1, 0.85 + (c % 3) * 0.2, 1);
      dummy.updateMatrix();
      cropInst.setMatrixAt(c, dummy.matrix);
    }
    cropInst.instanceMatrix.needsUpdate = true;
    cropInst.computeBoundingSphere();
    rootGroup.add(cropInst);
  }

  if (arch.hasFireAltars) {
    // Row of clay fire altars on low platform
    for (let f = 0; f < 5; f++) {
      const altarBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.65, 1.2)), plasterMat);
      altarBox.position.set(-7.5 + f * 1.5, 2.35 * wallHeightScale, -5);
      const ember = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.2, 8)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 0.8 }))
      );
      ember.position.set(-7.5 + f * 1.5, 2.72 * wallHeightScale, -5);
      rootGroup.add(altarBox, ember);
    }
  }

  if (arch.hasGranaryPlatform) {
    if (settlement.id === 'harappa') {
      // Harappa Mound F Concentric Brick Working Circles
      [-3, 1.8, 6.6].forEach((cx) => {
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.65, 0.32, 8, 18)), bakedBrickMat);
        ring.rotateX(Math.PI / 2);
        ring.position.set(cx, 0.35, -7);
        ring.receiveShadow = true;
        rootGroup.add(ring);
      });
    } else {
      // Warehouse / Great Hall Mud-Brick Grid Blocks (Lothal & Mohenjo-daro)
      for (let gx = -9; gx <= -5; gx += 2.2) {
        for (let gz = -7; gz <= -3; gz += 2.2) {
          const blk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 1.4, 1.7)), mudBrickMat);
          blk.position.set(gx, 2.2, gz);
          blk.castShadow = true;
          rootGroup.add(blk);
        }
      }
    }
  }

  // Lower Town Blocks (Adapted by radial vs grid vs cautious open-trench style)
  if (arch.hasLowerTown) {
    const blockCount = settlement.cautiousReconstruction
      ? 4
      : Math.max(4, Math.round(9 * densityScale));

    const radialOffsets: Array<[number, number, number]> = arch.hasRadialStreets
      ? [
          [7, 7, 0.4],
          [11, 1, 0.05],
          [7, -7, -0.4],
          [-2, 11, 1.4],
          [12, 9, 0.55],
          [-9, 10, -1.1],
        ]
      : [
          [7, 6, 0],
          [13, 6, 0],
          [7, 12, 0],
          [-6, 10, 0],
          [-12, 10, 0],
          [1, 12, 0],
          [14, -4, 0],
          [-9, -12, 0],
          [12, 12, 0],
        ];

    for (let i = 0; i < Math.min(blockCount, radialOffsets.length); i++) {
      const [bx, bz, rotY] = radialOffsets[i];
      if (settlement.id === 'lothal' && bx > 5 && bz < 4) continue; // preserve Lothal basin footprint
      const bw = settlement.cautiousReconstruction ? 3.8 : 4.4;
      const bh = (settlement.cautiousReconstruction ? 1.8 : 2.6 + (i % 2) * 0.9) * wallHeightScale;
      const house = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, bh, 3.8)), primaryWallMat);
      house.position.set(bx, bh * 0.5, bz);
      house.rotation.y = rotY;
      house.castShadow = true;
      house.receiveShadow = true;
      rootGroup.add(house);

      // Timber roof beams & courtyard parapet
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw + 0.3, 0.16, 4.1)), woodMat);
      beam.position.set(bx, bh + 0.08, bz);
      beam.rotation.y = rotY;
      rootGroup.add(beam);
    }
  }

  // Covered Brick Street Drains
  if (arch.hasBakedBrickDrains && period !== 'early') {
    const channel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 0.25, 1.15)), bakedBrickMat);
    channel.position.set(-2, 0.12, 7.2);
    rootGroup.add(channel);
    for (let dx = -12; dx <= 8; dx += 2.1) {
      const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.14, 1.3)), drainStoneMat);
      cap.position.set(dx, 0.3, 7.2);
      rootGroup.add(cap);
    }
  }

  // Craft Courtyard Kilns & Potter Wheels
  if (arch.hasCraftWorkshops) {
    const kiln = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.4, 1.5, 12)), bakedBrickMat);
    kiln.position.set(-7, 0.75, 6);
    kiln.castShadow = true;
    rootGroup.add(kiln);

    // Glow hearth light inside workshop
    const pLight = new THREE.PointLight('#fb923c', timeOfDay === 'evening' ? 4.5 : 1.4, 18);
    pLight.position.set(-7, 2.2, 6);
    hearthLights.push(pLight);
    rootGroup.add(pLight);
  }

  // 5. Interactive Artifact / Monument Pick Targets (Explicitly clickable & highlightable)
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
        emissive: isSelected ? '#fb923c' : '#0ea5e9',
        emissiveIntensity: isSelected ? 0.9 : 0.35,
        roughness: 0.35,
      })
    );

    const markerGroup = new THREE.Group();
    markerGroup.position.set(ax, ay, az);
    markerGroup.userData = { targetKind: 'object', targetId: obj.id };

    const plinthPedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.68, 0.9, 10)), plasterMat);
    plinthPedestal.position.y = 0.45;
    plinthPedestal.userData = { targetKind: 'object', targetId: obj.id };

    const artifactCrystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.48, 0)), beaconMat);
    artifactCrystal.position.y = 1.45;
    artifactCrystal.userData = { targetKind: 'object', targetId: obj.id };

    const haloRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.85, 1.12, 24)),
      isSelected ? brassHighlightMat : beaconMat
    );
    haloRing.rotateX(-Math.PI / 2);
    haloRing.position.y = 0.08;
    haloRing.userData = { targetKind: 'object', targetId: obj.id };

    // Invisible generous tap-hitbox sphere for reliable touch selection
    const tapZone = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1.55, 10, 8)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    tapZone.position.y = 1.1;
    tapZone.userData = { targetKind: 'object', targetId: obj.id };

    markerGroup.add(plinthPedestal, artifactCrystal, haloRing, tapZone);
    rootGroup.add(markerGroup);

    targets.push({
      kind: 'object',
      id: obj.id,
      mesh: markerGroup,
      ringMesh: haloRing,
    });
  });

  // 6. Living Animated Characters (Dialogue-Enabled Role Guides)
  settlement.characters.forEach((char, idx) => {
    const { group, armGroup } = createCharacterFigure(char.colorAccent);
    const [cx, cy, cz] = char.anchorPosition;
    group.position.set(cx, cy, cz);
    group.userData = { targetKind: 'character', targetId: char.id };

    group.traverse((child) => {
      child.userData = { targetKind: 'character', targetId: char.id };
    });

    const feetRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.55, 0.72, 20)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: char.colorAccent,
          emissive: char.colorAccent,
          emissiveIntensity: 0.4,
        })
      )
    );
    feetRing.rotateX(-Math.PI / 2);
    feetRing.position.y = 0.06;
    feetRing.userData = { targetKind: 'character', targetId: char.id };
    group.add(feetRing);

    rootGroup.add(group);
    actors.push({
      group,
      armGroup,
      baseY: cy,
      phaseOffset: idx * 1.9,
      baseSpeed: timeOfDay === 'evening' ? 1.4 : timeOfDay === 'morning' ? 2.4 : 2.0,
    });
    targets.push({
      kind: 'character',
      id: char.id,
      mesh: group,
      ringMesh: feetRing,
    });
  });

  return {
    rootGroup,
    targets,
    actors,
    boatsAndCarts,
    waterMeshes,
    hearthLights,
    dispose: () => {
      geosToDispose.forEach((g) => g.dispose());
      matsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}

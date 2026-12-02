/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Procedural Three.js World Builder for Indus Valley Settlements (all 14 sites)
 * Upgraded Ancient City & Human Population System:
 * - Articulated Human Characters (hips, torso, draped shawl, head, legs, arms, sandals/bangles)
 * - Walking Pedestrians with sinusoidal leg/arm stride kinematics following street networks
 * - Realistic Ancient City: North-South boulevards, cross-streets, drains, multi-room houses,
 *   colonnaded Great Bath with sunken pool & steps, citadel ramparts & gateway bastions,
 *   wharves, boats, and date palm / peepal trees.
 * - Distinct Morning / Afternoon / Evening atmospheric lighting & hearth glows
 * - Zero external 404 dependencies; 100% procedural CanvasTextures and Three.js PBR materials.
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
  // For walking pedestrians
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
  waterMeshes: THREE.Mesh[];
  hearthLights: THREE.PointLight[];
  streetLamps: THREE.PointLight[];
  dispose: () => void;
}

// Procedural Brick Texture with fine mortar joints and tonal variation
function makeProceduralBrickTexture(primaryHex: string, mortarHex: string, toneVariance = 18): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const baseColor = new THREE.Color(primaryHex);
  const rows = 12;
  const cols = 6;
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
      ctx.fillRect(c * colW + offsetX + 1.5, r * rowH + 1.5, colW - 3, rowH - 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

// Procedural Paved Street Pavers Texture
function makeStreetPavementTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#785b3b';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 32) {
      const ox = (y / 16) % 2 === 0 ? 0 : 16;
      ctx.fillStyle = ((x + y) % 5 === 0) ? '#a67c52' : ((x + y) % 3 === 0) ? '#8c6540' : '#946d45';
      ctx.fillRect(x + ox + 1, y + 1, 30, 14);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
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
    for (let i = 0; i < 480; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillRect(x, y, 4 + (i % 6), 3 + (i % 5));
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

/**
 * Creates a fully articulated 3D Human Character:
 * - Hips / Pelvis with lower dhoti garment
 * - Two articulated legs (left & right thigh/calf/foot) capable of walking strides
 * - Torso with draped Harappan shawl (Priest-King style across left shoulder)
 * - Two articulated arms (left & right upper/forearm/hand with bangles)
 * - Sculpted head with fillet headband / jewel or turban
 */
function createArticulatedHumanFigure(
  clothingColorHex: string,
  skinToneHex = '#8d583c',
  hasHeadband = true,
  hasBangles = true,
  hasTurban = false
): {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Object3D;
} {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: skinToneHex, roughness: 0.76 });
  const clothMat = new THREE.MeshStandardMaterial({ color: '#f3ece2', roughness: 0.86 });
  const sashMat = new THREE.MeshStandardMaterial({ color: clothingColorHex, roughness: 0.72 });
  const goldBronzeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.85, roughness: 0.28 });

  // 1. Pelvis / Hips (Y = 0.88)
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.24), clothMat);
  pelvis.position.y = 0.88;
  pelvis.castShadow = true;
  group.add(pelvis);

  // 2. Left Leg Group (pivot at hip y = 0.82, x = -0.1)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.11, 0.82, 0);

  const leftThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.42, 8), clothMat);
  leftThigh.position.y = -0.21;
  leftThigh.castShadow = true;

  const leftCalf = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.38, 8), skinMat);
  leftCalf.position.y = -0.58;
  leftCalf.castShadow = true;

  const leftFoot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.2), clothMat);
  leftFoot.position.set(0, -0.79, 0.05);
  leftFoot.castShadow = true;

  leftLeg.add(leftThigh, leftCalf, leftFoot);
  group.add(leftLeg);

  // 3. Right Leg Group (pivot at hip y = 0.82, x = 0.1)
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.11, 0.82, 0);

  const rightThigh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.42, 8), clothMat);
  rightThigh.position.y = -0.21;
  rightThigh.castShadow = true;

  const rightCalf = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.38, 8), skinMat);
  rightCalf.position.y = -0.58;
  rightCalf.castShadow = true;

  const rightFoot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.2), clothMat);
  rightFoot.position.set(0, -0.79, 0.05);
  rightFoot.castShadow = true;

  rightLeg.add(rightThigh, rightCalf, rightFoot);
  group.add(rightLeg);

  // 4. Torso & Draped Harappan Shawl (Y = 1.22)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.24), skinMat);
  torso.position.y = 1.22;
  torso.castShadow = true;

  // Shawl draped over left shoulder across right chest
  const shawlDrape = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.25, 0.44, 10, 1, false, 0, Math.PI * 1.5),
    sashMat
  );
  shawlDrape.position.set(0, 1.24, 0);
  shawlDrape.rotation.y = 0.6;
  shawlDrape.castShadow = true;

  // Waist sash belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.26), sashMat);
  belt.position.y = 0.98;
  group.add(torso, shawlDrape, belt);

  // 5. Neck & Head (Y = 1.74)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 8), skinMat);
  neck.position.y = 1.51;

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.72, 0);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.26), skinMat);
  skull.castShadow = true;
  headGroup.add(skull);

  // Hair bun / Chignon at back of head
  const hairMat = new THREE.MeshStandardMaterial({ color: '#27201c', roughness: 0.9 });
  const chignon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), hairMat);
  chignon.position.set(0, 0.04, -0.16);
  headGroup.add(chignon);

  if (hasHeadband) {
    // Priest-King Fillet Ribbon with round forehead medallion
    const fillet = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 6, 16), sashMat);
    fillet.position.set(0, 0.06, 0);
    fillet.rotation.x = Math.PI / 2;

    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), goldBronzeMat);
    medallion.position.set(0, 0.06, 0.14);
    medallion.rotation.x = Math.PI / 2;
    headGroup.add(fillet, medallion);
  } else if (hasTurban) {
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.065, 8, 16), sashMat);
    turban.position.set(0, 0.12, 0);
    turban.rotation.x = Math.PI / 2;
    headGroup.add(turban);
  }

  group.add(neck, headGroup);

  // 6. Left Arm Group (pivot at shoulder y = 1.4, x = -0.25)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.25, 1.4, 0);

  const leftUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.32, 8), skinMat);
  leftUpperArm.position.y = -0.16;
  leftUpperArm.castShadow = true;

  const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.3, 8), skinMat);
  leftForearm.position.y = -0.44;
  leftForearm.castShadow = true;

  const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.06), skinMat);
  leftHand.position.y = -0.62;

  leftArm.add(leftUpperArm, leftForearm, leftHand);

  // 7. Right Arm Group (pivot at shoulder y = 1.4, x = 0.25)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.25, 1.4, 0);

  const rightUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.32, 8), skinMat);
  rightUpperArm.position.y = -0.16;
  rightUpperArm.castShadow = true;

  if (hasBangles) {
    // Stack of Harappan shell/bronze bangles on right arm
    for (let b = 0; b < 3; b++) {
      const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.012, 6, 12), goldBronzeMat);
      bangle.position.set(0, -0.22 - b * 0.04, 0);
      bangle.rotation.x = Math.PI / 2;
      rightArm.add(bangle);
    }
  }

  const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.3, 8), skinMat);
  rightForearm.position.y = -0.44;
  rightForearm.castShadow = true;

  const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.06), skinMat);
  rightHand.position.y = -0.62;

  rightArm.add(rightUpperArm, rightForearm, rightHand);

  group.add(leftArm, rightArm);

  return { group, leftArm, rightArm, leftLeg, rightLeg, head: headGroup };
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
  const streetLamps: THREE.PointLight[] = [];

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
  const densityScale = period === 'early' ? 0.72 : period === 'mature' ? 1.0 : 0.6;
  const wallHeightScale = period === 'early' ? 0.75 : period === 'mature' ? 1.0 : 0.7;

  // Materials matching geology & chronology
  const groundTex = trackTex(makeEarthTexture(theme.groundHex, theme.groundAccent));
  const streetTex = trackTex(makeStreetPavementTexture());
  const bakedBrickTex = trackTex(makeProceduralBrickTexture('#b95d3e', '#d6c1a8', 20));
  const mudBrickTex = trackTex(makeProceduralBrickTexture('#b69771', '#917452', 15));
  const stoneTex = trackTex(makeProceduralBrickTexture('#9b9588', '#6e685e', 22));
  const cobbleTex = trackTex(makeProceduralBrickTexture('#78716c', '#57534e', 24));

  const groundMat = trackMat(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95 }));
  const streetMat = trackMat(new THREE.MeshStandardMaterial({ map: streetTex, roughness: 0.88 }));
  const bakedBrickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: period === 'mature' ? bakedBrickTex : mudBrickTex,
      roughness: 0.84,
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
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5c3820', roughness: 0.86 }));
  const plasterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ded1bb', roughness: 0.88 }));
  const bitumenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.45, metalness: 0.2 }));

  const waterMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: theme.waterHex,
      roughness: 0.12,
      metalness: 0.15,
      transmission: 0.35,
      transparent: true,
      opacity: 0.9,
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

  // 1. Regional Ground Plain (Main Landmass)
  const basePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(180, 180)), groundMat);
  basePlane.rotateX(-Math.PI / 2);
  basePlane.receiveShadow = true;
  rootGroup.add(basePlane);

  // 2. Main Urban Street Grid (Paved Boulevards & Gutters)
  // North-South Boulevard (Z: -28 to +28, X: 0, width 8m)
  const nsBoulevard = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8, 56)), streetMat);
  nsBoulevard.rotateX(-Math.PI / 2);
  nsBoulevard.position.set(0, 0.02, 0);
  nsBoulevard.receiveShadow = true;
  rootGroup.add(nsBoulevard);

  // East-West Cross Street (X: -28 to +28, Z: 4, width 6m)
  const ewStreet = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(56, 6)), streetMat);
  ewStreet.rotateX(-Math.PI / 2);
  ewStreet.position.set(0, 0.022, 4);
  ewStreet.receiveShadow = true;
  rootGroup.add(ewStreet);

  // Raised Curbs & Covered Street Drains
  [-4.1, 4.1].forEach((cx) => {
    const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 0.18, 56)), bakedBrickMat);
    curb.position.set(cx, 0.09, 0);
    curb.receiveShadow = true;
    rootGroup.add(curb);
  });

  // Covered Drainage Inspection Sumps along the main street
  for (let sz = -22; sz <= 22; sz += 8) {
    const sumpLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 0.12, 1.2)), drainStoneMat);
    sumpLid.position.set(4.8, 0.08, sz);
    sumpLid.receiveShadow = true;
    rootGroup.add(sumpLid);
  }

  // 3. Topographic Horizon Ridges / Hills
  const ridgeMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.ridgeHex, roughness: 0.95 }));
  if (
    settlement.environmentTheme === 'kutch_arid_stone' ||
    settlement.environmentTheme === 'himalayan_foothills' ||
    settlement.environmentTheme === 'makran_coastal'
  ) {
    const hillCount = settlement.environmentTheme === 'himalayan_foothills' ? 8 : 6;
    for (let i = 0; i < hillCount; i++) {
      const ang = -Math.PI + (i / hillCount) * Math.PI;
      const dist = 62 + (i % 2) * 12;
      const radius = settlement.environmentTheme === 'himalayan_foothills' ? 18 : 14;
      const height = settlement.environmentTheme === 'himalayan_foothills' ? 16 + (i % 3) * 6 : 7 + (i % 2) * 4;
      const hill = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(radius, height, 7)), ridgeMat);
      hill.position.set(Math.cos(ang) * dist, height * 0.42, Math.sin(ang) * dist - 16);
      hill.receiveShadow = true;
      rootGroup.add(hill);
    }
  }

  // 4. River / Coastal Embankment & Riverboats
  if (theme.hasRiver) {
    const channelW = settlement.environmentTheme === 'ghaggar_semi_arid' && period === 'late' ? 8 : 16;
    const riverMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(180, channelW)), waterMat);
    riverMesh.rotateX(-Math.PI / 2);
    riverMesh.position.set(0, 0.08, -34);
    waterMeshes.push(riverMesh);
    rootGroup.add(riverMesh);

    // Stone / baked-brick landing wharf & quay steps
    const wharf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(28, 0.6, 4.5)), bakedBrickMat);
    wharf.position.set(0, 0.3, -25.5);
    wharf.receiveShadow = true;
    wharf.castShadow = true;
    rootGroup.add(wharf);

    // Wooden mooring bollards along wharf
    [-10, -4, 4, 10].forEach((bx) => {
      const bollard = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.65, 8)), woodMat);
      bollard.position.set(bx, 0.85, -24.2);
      bollard.castShadow = true;
      rootGroup.add(bollard);
    });

    // Moored Cargo Riverboats with woven matting cabins and steering oars
    const boatXPositions = [-9, 7];
    boatXPositions.forEach((bx, bIdx) => {
      const skiff = new THREE.Group();
      // Hull with tapered bow & stern
      const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.4, 0.7, 2.2)), woodMat);
      hull.castShadow = true;
      // Woven arched reed canopy
      const canopy = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.0, 1.0, 2.8, 8, 1, false, 0, Math.PI)), plasterMat);
      canopy.position.set(0.3, 0.65, 0);
      canopy.rotation.z = Math.PI / 2;
      // Steering oar
      const oar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6)), woodMat);
      oar.position.set(3.2, 0.4, 0.8);
      oar.rotation.z = -0.5;
      skiff.add(hull, canopy, oar);
      skiff.position.set(bx, 0.36, -30.5 + bIdx * 2);
      boatsAndCarts.push(skiff);
      rootGroup.add(skiff);
    });
  }

  // 5. Instanced Foliage (Peepal Trees, Date Palms & Riverbank Rushes)
  const treeCount = 28;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.32, 3.2, 7));
  const canopyGeo =
    settlement.environmentTheme === 'himalayan_foothills'
      ? trackGeo(new THREE.ConeGeometry(1.8, 4.6, 7))
      : trackGeo(new THREE.DodecahedronGeometry(1.65, 1));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, woodMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(
    canopyGeo,
    trackMat(new THREE.MeshStandardMaterial({ color: theme.foliageHex, roughness: 0.85 })),
    treeCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + (i % 4) * 0.12;
    const rad = 26 + (i % 6) * 7.0;
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;
    const sc = 0.8 + (i % 3) * 0.25;
    dummy.position.set(tx, 1.6 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.y = i * 0.6;
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, (settlement.environmentTheme === 'himalayan_foothills' ? 3.8 : 3.2) * sc, tz);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i, dummy.matrix);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  rootGroup.add(trunkInst, canopyInst);

  // 6. Architecture & Monumental Features
  const arch = settlement.architectureStyle;

  // Citadel Platform & Ramparts
  if (arch.hasCitadel) {
    const citadelH = (settlement.cautiousReconstruction ? 1.8 : 2.8) * wallHeightScale;
    const citadelPlat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, citadelH, 18)), mudBrickMat);
    citadelPlat.position.set(-6, citadelH * 0.5, -6);
    citadelPlat.receiveShadow = true;
    citadelPlat.castShadow = true;
    rootGroup.add(citadelPlat);

    // Stone / brick fortified perimeter rampart
    const wallH = (arch.hasStoneWalls ? 4.4 : 3.4) * wallHeightScale;
    const northWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22.4, wallH, 1.4)), primaryWallMat);
    northWall.position.set(-6, citadelH + wallH * 0.5, 3.2);
    northWall.castShadow = true;
    const westWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, wallH, 18.4)), primaryWallMat);
    westWall.position.set(-17.2, citadelH + wallH * 0.5, -6);
    westWall.castShadow = true;
    rootGroup.add(northWall, westWall);

    // Citadel Gateway Bastions
    [-8.8, -3.2].forEach((gx) => {
      const bastion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, wallH * 1.2, 2.5)), primaryWallMat);
      bastion.position.set(gx, citadelH + wallH * 0.6, 3.4);
      bastion.castShadow = true;
      rootGroup.add(bastion);
    });

    // Street torch / lamp at gateway
    const gateLamp = new THREE.PointLight('#f59e0b', timeOfDay === 'evening' ? 5.5 : 1.2, 14);
    gateLamp.position.set(-6, citadelH + wallH * 0.8, 4.5);
    streetLamps.push(gateLamp);
    rootGroup.add(gateLamp);
  }

  // The Great Bath (Mohenjo-daro)
  if (arch.hasGreatBath) {
    const deckY = 2.8 * wallHeightScale;
    // Outer colonnade deck
    const bathOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13, 1.1, 9.5)), bakedBrickMat);
    bathOuter.position.set(-5, deckY + 0.55, -7);
    bathOuter.receiveShadow = true;
    bathOuter.castShadow = true;

    // Sunken water pool with bitumen waterproofing lining
    const poolLining = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 0.9, 6.2)), bitumenMat);
    poolLining.position.set(-5, deckY + 0.48, -7);

    const waterPool = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.25, 5.8)), waterMat);
    waterPool.position.set(-5, deckY + 0.85, -7);
    waterMeshes.push(waterPool);
    rootGroup.add(bathOuter, poolLining, waterPool);

    // North & South Staircases descending into the bath
    [-1, 1].forEach((dir) => {
      for (let st = 0; st < 4; st++) {
        const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.2, 0.55)), bakedBrickMat);
        step.position.set(-5, deckY + 0.85 - st * 0.18, -7 + dir * (2.8 - st * 0.55));
        step.castShadow = true;
        rootGroup.add(step);
      }
    });

    // Colonnaded brick piers around the perimeter
    for (let px = -10.2; px <= 0.2; px += 2.6) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 2.4 * wallHeightScale, 0.8)), bakedBrickMat);
      pier.position.set(px, deckY + 1.2 * wallHeightScale, -2.4);
      pier.castShadow = true;
      rootGroup.add(pier);
    }
  }

  // Dholavira Stepped Reservoirs
  if (arch.hasReservoirs) {
    const tankFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14, 1.4, 10.5)), stoneMat);
    tankFrame.position.set(4, 0.7, -7);
    tankFrame.receiveShadow = true;
    const tankWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.4, 0.3, 8.2)), waterMat);
    tankWater.position.set(4, 1.25, -7);
    waterMeshes.push(tankWater);
    rootGroup.add(tankFrame, tankWater);

    // Stepped sandstone ledges
    for (let st = 0; st < 3; st++) {
      const stepLedge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.5 - st * 0.7, 0.3, 0.75)), stoneMat);
      stepLedge.position.set(4, 1.25 - st * 0.24, -3.4 - st * 0.7);
      rootGroup.add(stepLedge);
    }
  }

  // Lothal Dockyard Basin
  if (arch.hasDockyardBasin) {
    const basinOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.5, 1.8, 22)), bakedBrickMat);
    basinOuter.position.set(12, 0.9, -2);
    const basinWater = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.4, 0.28, 19.2)), waterMat);
    basinWater.position.set(12, 1.62, -2);
    waterMeshes.push(basinWater);
    rootGroup.add(basinOuter, basinWater);

    // Moored basin vessel
    const harborBoat = new THREE.Group();
    const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.65, 5.8)), woodMat);
    hull.castShadow = true;
    harborBoat.add(hull);
    harborBoat.position.set(12, 1.82, -3);
    boatsAndCarts.push(harborBoat);
    rootGroup.add(harborBoat);
  }

  // Kalibangan Ploughed Field
  if (arch.hasPloughedField) {
    const fieldTex = trackTex(makeEarthTexture('#6e4e2e', '#4b331b', true));
    const fieldMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(13, 0.26, 11)),
      trackMat(new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.97 }))
    );
    fieldMesh.position.set(11, 0.13, 10);
    fieldMesh.receiveShadow = true;
    rootGroup.add(fieldMesh);

    // Sprouting crops
    const stalkGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.8, 5));
    const stalkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.88 }));
    const cropInst = new THREE.InstancedMesh(stalkGeo, stalkMat, 40);
    for (let c = 0; c < 40; c++) {
      const gx = 5.6 + (c % 8) * 1.5;
      const gz = 5.4 + Math.floor(c / 8) * 1.8;
      dummy.position.set(gx, 0.54, gz);
      dummy.scale.set(1, 0.85 + (c % 3) * 0.2, 1);
      dummy.updateMatrix();
      cropInst.setMatrixAt(c, dummy.matrix);
    }
    cropInst.instanceMatrix.needsUpdate = true;
    cropInst.computeBoundingSphere();
    rootGroup.add(cropInst);
  }

  // Fire Altars
  if (arch.hasFireAltars) {
    for (let f = 0; f < 5; f++) {
      const altarBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 0.7, 1.3)), plasterMat);
      altarBox.position.set(-8.5 + f * 1.6, 2.45 * wallHeightScale, -5);
      const ember = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.3, 0.36, 0.22, 8)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#f97316', emissiveIntensity: 0.9 }))
      );
      ember.position.set(-8.5 + f * 1.6, 2.85 * wallHeightScale, -5);
      rootGroup.add(altarBox, ember);
    }
  }

  // Lower Town Multi-Room Houses with Courtyards & Wooden Rafters
  if (arch.hasLowerTown) {
    const houseConfigs: Array<{ x: number; z: number; w: number; d: number; stories: number }> = [
      { x: 8, z: 8, w: 5.2, d: 4.8, stories: 2 },
      { x: 15, z: 8, w: 4.8, d: 4.6, stories: 1 },
      { x: 8, z: 15, w: 5.4, d: 4.8, stories: 2 },
      { x: 15, z: 15, w: 4.6, d: 5.0, stories: 1 },
      { x: -8, z: 12, w: 5.0, d: 4.4, stories: 2 },
      { x: -14, z: 12, w: 4.4, d: 4.2, stories: 1 },
      { x: -8, z: 18, w: 4.8, d: 4.6, stories: 1 },
      { x: 15, z: -5, w: 5.2, d: 4.4, stories: 2 },
      { x: -14, z: -14, w: 4.6, d: 4.6, stories: 1 },
    ];

    const activeCount = Math.min(houseConfigs.length, Math.round(houseConfigs.length * densityScale));
    for (let i = 0; i < activeCount; i++) {
      const cfg = houseConfigs[i];
      if (settlement.id === 'lothal' && cfg.x > 5 && cfg.z < 6) continue; // preserve dockyard space
      const h = (cfg.stories === 2 ? 3.8 : 2.2) * wallHeightScale;

      // House main brick structure
      const houseMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cfg.w, h, cfg.d)), primaryWallMat);
      houseMesh.position.set(cfg.x, h * 0.5, cfg.z);
      houseMesh.castShadow = true;
      houseMesh.receiveShadow = true;
      rootGroup.add(houseMesh);

      // Wooden roof beams protruding from top
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cfg.w + 0.4, 0.16, cfg.d + 0.4)), woodMat);
      beam.position.set(cfg.x, h + 0.08, cfg.z);
      beam.castShadow = true;
      rootGroup.add(beam);

      // Courtyard light well / terrace parapet
      const parapet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cfg.w - 0.2, 0.35, cfg.d - 0.2)), primaryWallMat);
      parapet.position.set(cfg.x, h + 0.32, cfg.z);
      rootGroup.add(parapet);

      // Domestic clay jar on roof terrace
      const roofJar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.14, 0.42, 8)), mudBrickMat);
      roofJar.position.set(cfg.x + cfg.w * 0.3, h + 0.4, cfg.z + cfg.d * 0.3);
      rootGroup.add(roofJar);
    }
  }

  // Craft Courtyard Workshops & Kilns
  if (arch.hasCraftWorkshops) {
    const kiln = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.2, 1.5, 1.6, 12)), bakedBrickMat);
    kiln.position.set(-8, 0.8, 7.5);
    kiln.castShadow = true;
    rootGroup.add(kiln);

    // Glowing kiln hearth light
    const pLight = new THREE.PointLight('#f97316', timeOfDay === 'evening' ? 5.5 : 1.8, 16);
    pLight.position.set(-8, 2.2, 7.5);
    hearthLights.push(pLight);
    rootGroup.add(pLight);
  }

  // 7. Interactive Artifact Targets (Clickable Markers)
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
        roughness: 0.3,
      })
    );

    const markerGroup = new THREE.Group();
    markerGroup.position.set(ax, ay, az);
    markerGroup.userData = { targetKind: 'object', targetId: obj.id };

    const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.7, 0.9, 10)), plasterMat);
    plinth.position.y = 0.45;
    plinth.userData = { targetKind: 'object', targetId: obj.id };

    const crystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.52, 0)), beaconMat);
    crystal.position.y = 1.48;
    crystal.userData = { targetKind: 'object', targetId: obj.id };

    const haloRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.85, 1.15, 24)),
      isSelected ? brassHighlightMat : beaconMat
    );
    haloRing.rotateX(-Math.PI / 2);
    haloRing.position.y = 0.08;
    haloRing.userData = { targetKind: 'object', targetId: obj.id };

    // Tap zone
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

  // 8. Living Population System:
  // A. Named Guide Characters (Interactive Dialogue Roles)
  settlement.characters.forEach((char, idx) => {
    const { group, leftArm, rightArm, leftLeg, rightLeg, head } = createArticulatedHumanFigure(
      char.colorAccent,
      char.roleTitle.includes('Priest') ? '#93583c' : '#7c4c34',
      char.roleTitle.includes('Priest') || char.roleTitle.includes('Official'),
      true,
      char.roleTitle.includes('Trader') || char.roleTitle.includes('Captain')
    );

    const [cx, cy, cz] = char.anchorPosition;
    group.position.set(cx, cy, cz);
    group.userData = { targetKind: 'character', targetId: char.id, characterName: char.name, roleTitle: char.roleTitle };

    group.traverse((child) => {
      child.userData = { targetKind: 'character', targetId: char.id };
    });

    // Glowing interaction disc at feet
    const feetRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.65, 0.88, 24)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: char.colorAccent,
          emissive: char.colorAccent,
          emissiveIntensity: 0.6,
          roughness: 0.3,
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
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      head,
      baseY: cy,
      phaseOffset: idx * 1.8,
      baseSpeed: 1.8,
      isPedestrian: false,
    });
    targets.push({
      kind: 'character',
      id: char.id,
      mesh: group,
      ringMesh: feetRing,
      worldPos: new THREE.Vector3(cx, cy + 2.0, cz),
    });
  });

  // B. Walking Pedestrians: Real animated ancient citizens walking along street networks!
  // Pre-configured walking patrol loops across the street grid and quayside
  const pedestrianRoutes: Array<{
    waypoints: Array<[number, number, number]>;
    clothColor: string;
    speed: number;
    hasPotOnHead?: boolean;
  }> = [
    // Route 1: North-South Boulevard Pedestrian (Walking south, then returning north)
    {
      waypoints: [
        [0.8, 0, -20],
        [0.8, 0, 0],
        [0.8, 0, 18],
        [-0.8, 0, 18],
        [-0.8, 0, 0],
        [-0.8, 0, -20],
      ],
      clothColor: '#38bdf8',
      speed: 1.3,
      hasPotOnHead: true,
    },
    // Route 2: East-West Cross Street Merchant (walking west toward Great Bath/Citadel)
    {
      waypoints: [
        [18, 0, 4],
        [4, 0, 4],
        [-12, 0, 4],
        [-12, 0, 5],
        [4, 0, 5],
        [18, 0, 5],
      ],
      clothColor: '#f59e0b',
      speed: 1.4,
    },
    // Route 3: Riverside Quay Porter (walking between wharf and lower town warehouse)
    {
      waypoints: [
        [-6, 0.3, -24],
        [0, 0.3, -24],
        [6, 0.3, -24],
        [6, 0, -14],
        [0, 0, -14],
        [-6, 0, -14],
      ],
      clothColor: '#10b981',
      speed: 1.25,
      hasPotOnHead: true,
    },
    // Route 4: Citadel Rampart Sentry (patrolling northern ramparts)
    {
      waypoints: [
        [-14, 2.8 * wallHeightScale, 3.2],
        [-6, 2.8 * wallHeightScale, 3.2],
        [2, 2.8 * wallHeightScale, 3.2],
        [-6, 2.8 * wallHeightScale, 3.2],
      ],
      clothColor: '#ef4444',
      speed: 1.1,
    },
    // Route 5: Courtyard Artisan strolling near the brick drains and craft kilns
    {
      waypoints: [
        [-4, 0, 8],
        [-8, 0, 8],
        [-8, 0, 14],
        [-4, 0, 14],
      ],
      clothColor: '#ec4899',
      speed: 1.2,
    },
    // Route 6: Domestic water carrier walking to well / reservoir
    {
      waypoints: [
        [10, 0, -6],
        [4, 0, -6],
        [4, 0, 0],
        [10, 0, 0],
      ],
      clothColor: '#8b5cf6',
      speed: 1.35,
      hasPotOnHead: true,
    },
  ];

  pedestrianRoutes.forEach((route, pIdx) => {
    const { group, leftArm, rightArm, leftLeg, rightLeg, head } = createArticulatedHumanFigure(
      route.clothColor,
      '#825036',
      false,
      false,
      pIdx % 2 === 0
    );

    // Optional terracotta pot carried on head
    if (route.hasPotOnHead) {
      const pot = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 0.12, 0.36, 8)),
        trackMat(new THREE.MeshStandardMaterial({ color: '#b95d3e', roughness: 0.88 }))
      );
      pot.position.y = 1.98;
      pot.castShadow = true;
      group.add(pot);
    }

    const startPos = route.waypoints[0];
    group.position.set(...startPos);
    rootGroup.add(group);

    const wpVectors = route.waypoints.map((w) => new THREE.Vector3(...w));

    actors.push({
      group,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      head,
      baseY: startPos[1],
      phaseOffset: pIdx * 2.3,
      baseSpeed: route.speed,
      isPedestrian: true,
      waypoints: wpVectors,
      waypointIdx: 0,
      walkSpeed: route.speed,
    });
  });

  return {
    rootGroup,
    targets,
    actors,
    boatsAndCarts,
    waterMeshes,
    hearthLights,
    streetLamps,
    dispose: () => {
      geosToDispose.forEach((g) => g.dispose());
      matsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}

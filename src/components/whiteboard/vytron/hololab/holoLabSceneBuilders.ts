/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VYTRON HoloLab — Genuine Three.js 3D Scene Builders
 * Constructs modular, raycast-selectable, explode-capable 3D models
 * for all 14 modules across Biology, Chemistry, Physics, Astronomy,
 * Geography & Earth Science, and Mathematics.
 */

import * as THREE from 'three';
import type { HoloLabModule, HoloLabSceneType } from './holoLabTypes';

export interface HoloLabExplodablePart {
  partId: string;
  group: THREE.Group;
  basePosition: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface BuiltHoloLabScene {
  rootGroup: THREE.Group;
  explodableParts: HoloLabExplodablePart[];
  interactiveMeshes: THREE.Object3D[];
  setInsidePart: (partId: string | null) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
): THREE.Texture {
  if (typeof document === 'undefined') {
    const data = new Uint8Array([148, 163, 184, 255]);
    const fallback = new THREE.DataTexture(data, 1, 1);
    fallback.needsUpdate = true;
    return fallback;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHoloLabScene(
  moduleDef: HoloLabModule,
  variantId?: string
): BuiltHoloLabScene {
  const rootGroup = new THREE.Group();
  const disposablesGeo: THREE.BufferGeometry[] = [];
  const disposablesMat: THREE.Material[] = [];
  const disposablesTex: THREE.Texture[] = [];
  const explodableParts: HoloLabExplodablePart[] = [];
  const interactiveMeshes: THREE.Object3D[] = [];
  const animCallbacks: Array<(dt: number, elapsed: number) => void> = [];
  const openableHandlers: Array<{ partIds: string[]; apply: (openAmt: number) => void }> = [];
  let activeInsidePartId: string | null = null;
  let smoothOpenProgress = 0;

  const registerOpenable = (partIds: string[], apply: (openAmt: number) => void) => {
    openableHandlers.push({ partIds, apply });
  };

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

  // Register a part group linked to module metadata
  const createPartGroup = (partId: string, basePos: [number, number, number] = [0, 0, 0]): THREE.Group => {
    const meta = moduleDef.parts.find((p) => p.id === partId);
    const group = new THREE.Group();
    group.position.set(...basePos);
    group.userData = { partId };
    rootGroup.add(group);
    explodableParts.push({
      partId,
      group,
      basePosition: new THREE.Vector3(...basePos),
      explodeOffset: new THREE.Vector3(...(meta?.explodeOffset || [0, 0, 0])),
    });
    return group;
  };

  // Attach mesh with tagged partId + base emissive cache for crisp selection highlight
  const addPartMesh = (
    parent: THREE.Object3D,
    partId: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0]
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = {
      partId,
      baseEmissive: (mat as THREE.MeshStandardMaterial).emissive
        ? (mat as THREE.MeshStandardMaterial).emissive.clone()
        : new THREE.Color(0x000000),
      baseEmissiveIntensity: (mat as THREE.MeshStandardMaterial).emissiveIntensity || 0,
    };
    parent.add(mesh);
    interactiveMeshes.push(mesh);
    return mesh;
  };

  // Helper to build a 3D arrow (shaft + cone tip) from start to end
  const addVectorArrow = (
    parent: THREE.Object3D,
    partId: string,
    from: THREE.Vector3,
    to: THREE.Vector3,
    colorHex: string,
    radius = 0.075
  ) => {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = Math.max(0.2, dir.length());
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const sub = new THREE.Group();
    sub.position.copy(from);
    sub.quaternion.copy(quat);

    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.3,
        metalness: 0.2,
        emissive: colorHex,
        emissiveIntensity: 0.16,
      })
    );
    const shaftLen = Math.max(0.1, len - 0.34);
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(radius, radius, shaftLen, 16)), mat);
    shaft.position.y = shaftLen * 0.5;
    shaft.userData = { partId, baseEmissive: new THREE.Color(colorHex), baseEmissiveIntensity: 0.16 };

    const head = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(radius * 2.4, 0.38, 18)), mat);
    head.position.y = shaftLen + 0.17;
    head.userData = { partId, baseEmissive: new THREE.Color(colorHex), baseEmissiveIntensity: 0.16 };

    sub.add(shaft, head);
    parent.add(sub);
    interactiveMeshes.push(shaft, head);
  };

  const sceneType: HoloLabSceneType = moduleDef.sceneType;

  // ===========================================================================
  // 1. BIOLOGY — HUMAN HEART
  // ===========================================================================
  if (sceneType === 'bio_heart') {
    const oxyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.42, metalness: 0.08 })
    );
    const oxyBrightMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.38, metalness: 0.08 })
    );
    const deoxyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.44, metalness: 0.08 })
    );
    const deoxyLightMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.42, metalness: 0.08 })
    );
    const septumMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.52, metalness: 0.05 })
    );

    // Right Atrium (patient right = viewer left -X)
    const raG = createPartGroup('right_atrium');
    addPartMesh(raG, 'right_atrium', trackGeo(new THREE.SphereGeometry(0.82, 24, 20)), deoxyLightMat, [-1.05, 0.72, 0.15]);
    // Superior Vena Cava inflow tube
    const svcCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.18, 2.35, -0.05),
      new THREE.Vector3(-1.12, 1.55, 0.08),
      new THREE.Vector3(-1.05, 0.95, 0.15),
    ]);
    addPartMesh(raG, 'right_atrium', trackGeo(new THREE.TubeGeometry(svcCurve, 18, 0.25, 14, false)), deoxyMat);

    // Right Ventricle (tapered organic cone/lathe)
    const rvG = createPartGroup('right_ventricle');
    const rvPts = [
      new THREE.Vector2(0.02, -1.35),
      new THREE.Vector2(0.45, -0.9),
      new THREE.Vector2(0.85, -0.2),
      new THREE.Vector2(0.75, 0.45),
      new THREE.Vector2(0.05, 0.52),
    ];
    addPartMesh(rvG, 'right_ventricle', trackGeo(new THREE.LatheGeometry(rvPts, 24)), deoxyMat, [-0.62, -0.45, 0.22], [0, 0, -0.22]);

    // Left Atrium
    const laG = createPartGroup('left_atrium');
    addPartMesh(laG, 'left_atrium', trackGeo(new THREE.SphereGeometry(0.78, 24, 20)), oxyBrightMat, [0.95, 0.78, -0.15]);
    // Pulmonary veins entering left atrium
    [-0.12, 0.22].forEach((dz) => {
      addPartMesh(
        laG,
        'left_atrium',
        trackGeo(new THREE.CylinderGeometry(0.14, 0.15, 0.95, 14)),
        oxyMat,
        [1.65, 0.85 + dz * 0.6, dz],
        [0, 0, Math.PI * 0.46]
      );
    });

    // Left Ventricle (thicker apex muscle)
    const lvG = createPartGroup('left_ventricle');
    const lvPts = [
      new THREE.Vector2(0.02, -1.6),
      new THREE.Vector2(0.55, -1.1),
      new THREE.Vector2(0.95, -0.25),
      new THREE.Vector2(0.88, 0.5),
      new THREE.Vector2(0.06, 0.56),
    ];
    addPartMesh(lvG, 'left_ventricle', trackGeo(new THREE.LatheGeometry(lvPts, 26)), oxyMat, [0.58, -0.45, 0.12], [0, 0, 0.22]);

    // Interventricular Septum
    const sepG = createPartGroup('septum');
    addPartMesh(sepG, 'septum', trackGeo(new THREE.BoxGeometry(0.32, 1.85, 1.15)), septumMat, [0, -0.55, 0.16], [0, 0, 0.05]);

    // Aortic Arch
    const aortaG = createPartGroup('aorta');
    const aortaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.35, 0.45, 0.08),
      new THREE.Vector3(0.45, 1.55, 0.05),
      new THREE.Vector3(0.1, 2.25, -0.05),
      new THREE.Vector3(-0.35, 2.05, -0.4),
      new THREE.Vector3(-0.3, 0.85, -0.68),
    ]);
    addPartMesh(aortaG, 'aorta', trackGeo(new THREE.TubeGeometry(aortaCurve, 32, 0.28, 16, false)), oxyMat);
    // 3 Superior branches off aortic arch
    [-0.18, 0.08, 0.34].forEach((bx) => {
      addPartMesh(
        aortaG,
        'aorta',
        trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 0.65, 12)),
        oxyBrightMat,
        [bx, 2.48, -0.08],
        [0, 0, -bx * 0.4]
      );
    });

    // Pulmonary Trunk branching beneath Aortic Arch
    const pulG = createPartGroup('pulmonary_artery');
    const pulMain = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42, 0.25, 0.48),
      new THREE.Vector3(-0.35, 1.2, 0.45),
      new THREE.Vector3(-0.1, 1.65, 0.25),
    ]);
    const pulLeft = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.1, 1.65, 0.25),
      new THREE.Vector3(0.65, 1.62, 0.15),
      new THREE.Vector3(1.35, 1.48, 0.05),
    ]);
    const pulRight = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.1, 1.65, 0.25),
      new THREE.Vector3(-0.85, 1.62, 0.2),
      new THREE.Vector3(-1.45, 1.48, 0.1),
    ]);
    const pulMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6366f1', roughness: 0.4, metalness: 0.08 }));
    addPartMesh(pulG, 'pulmonary_artery', trackGeo(new THREE.TubeGeometry(pulMain, 18, 0.22, 14, false)), pulMat);
    addPartMesh(pulG, 'pulmonary_artery', trackGeo(new THREE.TubeGeometry(pulLeft, 16, 0.15, 12, false)), pulMat);
    addPartMesh(pulG, 'pulmonary_artery', trackGeo(new THREE.TubeGeometry(pulRight, 16, 0.15, 12, false)), pulMat);

    // Animated pulse + arterial tracer sphere along aorta
    const pulseSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.11, 12, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fca5a5', emissive: '#ef4444', emissiveIntensity: 1.5 }))
    );
    aortaG.add(pulseSphere);

    // Register outer chamber transparency when zoomed inside any heart chamber/septum
    const heartFadeMats = [oxyMat, oxyBrightMat, deoxyMat, deoxyLightMat];
    registerOpenable(
      ['right_atrium', 'right_ventricle', 'left_atrium', 'left_ventricle', 'septum', 'aorta', 'pulmonary_artery'],
      (openAmt) => {
        heartFadeMats.forEach((m) => {
          m.transparent = openAmt > 0.02;
          m.opacity = 1 - openAmt * 0.52;
        });
      }
    );

    animCallbacks.push((_dt, elapsed) => {
      const beat = 1 + Math.pow(Math.max(0, Math.sin(elapsed * 4.2)), 6) * 0.045;
      rvG.scale.setScalar(beat);
      lvG.scale.setScalar(beat);
      const t = (elapsed * 0.35) % 1;
      aortaCurve.getPoint(t, pulseSphere.position);
    });
  }

  // ===========================================================================
  // 2. BIOLOGY — EUKARYOTIC CELL (ANIMAL & PLANT CELL VARIANTS + OPENABLE SHELLS)
  // ===========================================================================
  else if (sceneType === 'bio_cell') {
    const isPlantCell = variantId === 'plant_cell';
    const memG = createPartGroup('plasma_membrane');
    const memMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isPlantCell ? '#10b981' : '#38bdf8',
        roughness: 0.25,
        metalness: 0.05,
        transmission: 0.35,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
      })
    );
    // Cutaway bowl hemisphere + cytosol floor disc
    addPartMesh(
      memG,
      'plasma_membrane',
      trackGeo(new THREE.SphereGeometry(2.55, 36, 24, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54)),
      memMat
    );
    const cytoMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isPlantCell ? '#064e3b' : '#0f2942',
        roughness: 0.75,
        transparent: true,
        opacity: 0.62,
      })
    );
    addPartMesh(memG, 'plasma_membrane', trackGeo(new THREE.CylinderGeometry(2.48, 2.42, 0.14, 36)), cytoMat, [0, 0.24, 0]);

    // Rigid Hexagonal Cellulose Cell Wall for Plant Cell (fades/lowers cleanly when zoomed inside)
    let cellWallMat: THREE.MeshStandardMaterial | null = null;
    if (isPlantCell) {
      cellWallMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#15803d',
          roughness: 0.55,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        })
      );
      addPartMesh(
        memG,
        'plasma_membrane',
        trackGeo(new THREE.CylinderGeometry(2.82, 2.82, 1.05, 6, 1, true)),
        cellWallMat,
        [0, 0.18, 0]
      );
    }

    // Radial Microtubule Cytoskeleton Filaments
    const microMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        roughness: 0.3,
        emissive: '#38bdf8',
        emissiveIntensity: 0.3,
        transparent: true,
        opacity: 0.55,
      })
    );
    for (let m = 0; m < 8; m++) {
      const mang = (m / 8) * Math.PI * 2;
      const mfil = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 2.8, 6)), microMat);
      mfil.position.set(Math.cos(mang) * 1.25, 0.32, Math.sin(mang) * 1.25);
      mfil.rotation.x = Math.PI * 0.5;
      mfil.rotation.z = -mang;
      memG.add(mfil);
    }

    // Nucleus + Openable Outer Envelope Dome + Glowing Nucleolus + Chromatin + 8 Nuclear Pores
    const nucG = createPartGroup('nucleus');
    const nucCenter: [number, number, number] = isPlantCell ? [0.42, 0.55, 0.15] : [0, 0.55, 0];
    const nucInnerGrp = new THREE.Group();
    nucInnerGrp.position.set(...nucCenter);
    nucG.add(nucInnerGrp);

    const nucMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#7e22ce', roughness: 0.4, side: THREE.DoubleSide })
    );
    const nucLidMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#9333ea',
        roughness: 0.35,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
    );
    const nucleolusMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f0abfc', emissive: '#d946ef', emissiveIntensity: 0.8, roughness: 0.3 })
    );
    // Lower/back nuclear bowl
    addPartMesh(
      nucInnerGrp,
      'nucleus',
      trackGeo(new THREE.SphereGeometry(0.76, 28, 22, 0, Math.PI * 2, Math.PI * 0.38, Math.PI * 0.62)),
      nucMat
    );
    // Openable upper nuclear cap that hinges open when zooming inside Nucleus
    const nucCapPivot = new THREE.Group();
    nucInnerGrp.add(nucCapPivot);
    const nucCap = addPartMesh(
      nucCapPivot,
      'nucleus',
      trackGeo(new THREE.SphereGeometry(0.77, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.42)),
      nucLidMat
    );
    addPartMesh(nucInnerGrp, 'nucleus', trackGeo(new THREE.SphereGeometry(0.28, 20, 16)), nucleolusMat);

    // Internal Chromatin Double-Helix Loop inside Nucleus
    const dnaHelixMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#c084fc', emissive: '#a855f7', emissiveIntensity: 0.55, roughness: 0.3 })
    );
    const dnaKnot = new THREE.Mesh(trackGeo(new THREE.TorusKnotGeometry(0.22, 0.032, 48, 8, 2, 3)), dnaHelixMat);
    dnaKnot.position.set(0, 0.05, 0.12);
    nucInnerGrp.add(dnaKnot);

    // 8 Visible Octagonal Nuclear Pore Complexes around the outer envelope
    const poreMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f0abfc', emissive: '#c026d3', emissiveIntensity: 0.75 })
    );
    for (let p = 0; p < 8; p++) {
      const pang = (p / 8) * Math.PI * 2;
      const py = ((p % 3) - 1) * 0.22;
      const pr = Math.sqrt(Math.max(0.1, 0.76 * 0.76 - py * py));
      const pore = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.068, 0.022, 6, 8)), poreMat);
      pore.position.set(Math.cos(pang) * pr, py, Math.sin(pang) * pr);
      pore.lookAt(0, py, 0);
      pore.userData = { partId: 'nucleus' };
      nucInnerGrp.add(pore);
      interactiveMeshes.push(pore);
    }

    // Active mRNA Messenger Transcripts emerging from Nuclear Pores to Rough ER
    const mrnaParticles: THREE.Mesh[] = [];
    const mrnaMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 1.4 })
    );
    for (let r = 0; r < 4; r++) {
      const mrna = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 8, 8)), mrnaMat);
      nucG.add(mrna);
      mrnaParticles.push(mrna);
    }

    // Mitochondria (ATP Powerhouse with Openable Outer Cap exposing Inner Cristae Folds)
    const mitoG = createPartGroup('mitochondrion');
    const mitoOuterMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#ea580c',
        roughness: 0.35,
        emissive: '#9a3412',
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.92,
      })
    );
    const cristaeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.35, emissive: '#f59e0b', emissiveIntensity: 0.55 })
    );
    const mitoCaps: THREE.Mesh[] = [];
    [
      [1.45, 0.48, 0.85, 0.4],
      [1.15, 0.42, -1.15, -0.75],
    ].forEach(([mx, my, mz, rot]) => {
      // Lower half-boat outer membrane
      addPartMesh(
        mitoG,
        'mitochondrion',
        trackGeo(new THREE.CapsuleGeometry(0.27, 0.68, 12, 18)),
        mitoOuterMat,
        [mx, my - 0.04, mz],
        [Math.PI * 0.5, rot, 0.2]
      );
      // Openable upper outer shell hood
      const hood = addPartMesh(
        mitoG,
        'mitochondrion',
        trackGeo(new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
        mitoOuterMat,
        [mx, my + 0.08, mz],
        [0, rot, 0]
      );
      hood.scale.set(1.0, 0.72, 1.55);
      mitoCaps.push(hood);

      // Zig-zag / folded inner cristae ribs inside
      for (let k = -2; k <= 2; k++) {
        addPartMesh(
          mitoG,
          'mitochondrion',
          trackGeo(new THREE.TorusGeometry(0.21, 0.036, 8, 16)),
          cristaeMat,
          [mx + k * 0.12, my + 0.1, mz],
          [Math.PI * 0.42, rot, (k % 2) * 0.28]
        );
      }
    });

    // Active ATP Synthesis Streaming Particles
    const atpParticles: THREE.Mesh[] = [];
    const atpMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#eab308', emissiveIntensity: 1.8 })
    );
    for (let a = 0; a < 8; a++) {
      const atp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.05, 8, 8)), atpMat);
      mitoG.add(atp);
      atpParticles.push(atp);
    }

    // Rough ER folded sheets with Ribosome Translation Studs
    const erG = createPartGroup('endoplasmic_reticulum');
    const erMat = trackMat(new THREE.MeshStandardMaterial({ color: '#14b8a6', roughness: 0.42, metalness: 0.08 }));
    for (let r = 0; r < 4; r++) {
      const radius = 1.05 + r * 0.17;
      addPartMesh(
        erG,
        'endoplasmic_reticulum',
        trackGeo(new THREE.TorusGeometry(radius, 0.072, 10, 26, Math.PI * 0.82)),
        erMat,
        [nucCenter[0] - 0.1, 0.42 + (r % 2) * 0.12, nucCenter[2]],
        [Math.PI * 0.5, 0, Math.PI * 0.58 + r * 0.08]
      );
    }
    const erRiboMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#5eead4', emissive: '#0d9488', emissiveIntensity: 0.55 })
    );
    for (let s = 0; s < 18; s++) {
      const sang = Math.PI * 0.6 + (s / 18) * Math.PI * 0.82;
      const srad = 1.12 + (s % 3) * 0.17;
      const ribo = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 6, 6)), erRiboMat);
      ribo.position.set(nucCenter[0] - 0.1 + Math.cos(sang) * srad, 0.48 + (s % 2) * 0.12, nucCenter[2] + Math.sin(sang) * srad);
      ribo.userData = { partId: 'endoplasmic_reticulum' };
      erG.add(ribo);
      interactiveMeshes.push(ribo);
    }

    // Dedicated Free & Bound 80S Ribosomes Polysome Clusters
    const riboG = createPartGroup('ribosomes');
    const ribo60Mat = trackMat(new THREE.MeshStandardMaterial({ color: '#2dd4bf', emissive: '#14b8a6', emissiveIntensity: 0.45, roughness: 0.35 }));
    const ribo40Mat = trackMat(new THREE.MeshStandardMaterial({ color: '#99f6e4', emissive: '#2dd4bf', emissiveIntensity: 0.5, roughness: 0.35 }));
    const mRnaThreadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.25, 0.46, 1.05),
      new THREE.Vector3(-0.75, 0.54, 1.25),
      new THREE.Vector3(-0.25, 0.48, 1.38),
    ]);
    addPartMesh(
      riboG,
      'ribosomes',
      trackGeo(new THREE.TubeGeometry(mRnaThreadCurve, 20, 0.022, 8, false)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.9 }))
    );
    [0.12, 0.38, 0.64, 0.9].forEach((t) => {
      const pt = mRnaThreadCurve.getPoint(t);
      addPartMesh(riboG, 'ribosomes', trackGeo(new THREE.SphereGeometry(0.082, 12, 10)), ribo60Mat, [pt.x, pt.y + 0.04, pt.z]);
      addPartMesh(riboG, 'ribosomes', trackGeo(new THREE.SphereGeometry(0.056, 10, 8)), ribo40Mat, [pt.x, pt.y - 0.045, pt.z]);
    });

    // Golgi Apparatus curved cisternae stack + Active Vesicle Trafficking
    const golG = createPartGroup('golgi_apparatus');
    const golMat = trackMat(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.38 }));
    for (let g = 0; g < 5; g++) {
      addPartMesh(
        golG,
        'golgi_apparatus',
        trackGeo(new THREE.TorusGeometry(0.55 + g * 0.1, 0.055, 10, 20, Math.PI * 0.72)),
        golMat,
        [-1.05, 0.46 + (g - 2) * 0.06, -1.0],
        [Math.PI * 0.5, 0, -Math.PI * 0.35]
      );
    }
    const golgiVesicles: THREE.Mesh[] = [];
    const vesMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#eab308', emissiveIntensity: 0.9 })
    );
    for (let v = 0; v < 5; v++) {
      const ves = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 10, 8)), vesMat);
      golG.add(ves);
      golgiVesicles.push(ves);
    }

    // Lysosome & Peroxisome (Openable Outer Membrane revealing digestive enzyme granules)
    const lysoG = createPartGroup('lysosome');
    const lysoMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#db2777',
        roughness: 0.35,
        emissive: '#be185d',
        emissiveIntensity: 0.3,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
    );
    addPartMesh(
      lysoG,
      'lysosome',
      trackGeo(new THREE.SphereGeometry(0.28, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)),
      lysoMat,
      [0.55, 0.35, -1.1]
    );
    const lysoLid = addPartMesh(
      lysoG,
      'lysosome',
      trackGeo(new THREE.SphereGeometry(0.285, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48)),
      lysoMat,
      [0.55, 0.35, -1.1]
    );
    const churnCore = addPartMesh(
      lysoG,
      'lysosome',
      trackGeo(new THREE.DodecahedronGeometry(0.13, 0)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#f472b6', emissive: '#f43f5e', emissiveIntensity: 0.9 })),
      [0.55, 0.35, -1.1]
    );

    // Plant Cell Large Central Vacuole + Openable Chloroplasts with Thylakoid Grana Stacks
    const chlG = createPartGroup('chloroplast');
    const chlTopLids: THREE.Group[] = [];
    const chlPositions: Array<[number, number, number, number]> = isPlantCell
      ? [
          [1.55, 0.44, -0.25, 0.35],
          [-1.55, 0.44, 0.15, -0.5],
        ]
      : [[1.55, 0.44, -0.25, 0.35]];

    const chlShellMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#16a34a',
        roughness: 0.28,
        emissive: '#14532d',
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    const granaMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#15803d', emissiveIntensity: 0.45, roughness: 0.35 })
    );
    const lamellaMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#86efac', roughness: 0.4 })
    );

    chlPositions.forEach(([cx, cy, cz, crot], cIdx) => {
      const pod = new THREE.Group();
      pod.position.set(cx, cy, cz);
      pod.rotation.y = crot;
      chlG.add(pod);
      // Reference showcase chloroplast scaled down cleanly in Animal mode unless plant mode selected
      if (!isPlantCell && cIdx === 0) {
        pod.scale.setScalar(0.82);
      }

      // Lower bowl outer envelope
      const bowl = addPartMesh(
        pod,
        'chloroplast',
        trackGeo(new THREE.SphereGeometry(0.46, 22, 14, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52)),
        chlShellMat
      );
      bowl.scale.set(1.25, 0.72, 0.85);

      // Upper openable chloroplast lid that hinges upward when zoomed inside
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.02, -0.34);
      pod.add(lidPivot);
      const lidMesh = addPartMesh(
        lidPivot,
        'chloroplast',
        trackGeo(new THREE.SphereGeometry(0.465, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
        chlShellMat,
        [0, -0.02, 0.34]
      );
      lidMesh.scale.set(1.25, 0.72, 0.85);
      chlTopLids.push(lidPivot);

      // 3 Stacks of Thylakoid Grana Discs inside + Stroma Lamellae Bridges
      [-0.24, 0, 0.24].forEach((gx, gi) => {
        for (let disc = 0; disc < 5; disc++) {
          addPartMesh(
            pod,
            'chloroplast',
            trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.036, 14)),
            granaMat,
            [gx, -0.06 + disc * 0.048, (gi % 2 === 0 ? 1 : -1) * 0.06]
          );
        }
      });
      addPartMesh(pod, 'chloroplast', trackGeo(new THREE.BoxGeometry(0.56, 0.02, 0.045)), lamellaMat, [0, 0.04, 0]);
    });

    const vacG = createPartGroup('central_vacuole');
    const vacMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#06b6d4',
        roughness: 0.14,
        transmission: 0.45,
        transparent: true,
        opacity: isPlantCell ? 0.58 : 0.32,
        side: THREE.DoubleSide,
      })
    );
    const vacPos: [number, number, number] = isPlantCell ? [-0.65, 0.58, -0.25] : [-0.65, 0.35, -0.25];
    const vacMesh = addPartMesh(
      vacG,
      'central_vacuole',
      trackGeo(new THREE.SphereGeometry(isPlantCell ? 0.72 : 0.24, 24, 18)),
      vacMat,
      vacPos
    );
    vacMesh.scale.set(1.25, 0.78, 1.0);
    // Mineral crystal druse inclusion inside vacuole
    addPartMesh(
      vacG,
      'central_vacuole',
      trackGeo(new THREE.OctahedronGeometry(isPlantCell ? 0.14 : 0.06, 0)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#38bdf8', emissiveIntensity: 0.4 })),
      vacPos
    );

    // Register openable lids & membranes across bio_cell
    registerOpenable(['plasma_membrane', 'nucleus', 'mitochondrion', 'endoplasmic_reticulum', 'ribosomes', 'golgi_apparatus', 'lysosome', 'chloroplast', 'central_vacuole'], (openAmt) => {
      memMat.opacity = 0.68 * (1 - openAmt * 0.65);
      if (cellWallMat) cellWallMat.opacity = 0.78 * (1 - openAmt * 0.68);
    });
    registerOpenable(['nucleus'], (openAmt) => {
      nucCapPivot.rotation.x = -openAmt * 1.45;
      nucCapPivot.position.y = openAmt * 0.42;
      nucLidMat.opacity = 0.88 - openAmt * 0.45;
      void nucCap;
    });
    registerOpenable(['mitochondrion'], (openAmt) => {
      mitoOuterMat.opacity = 0.92 - openAmt * 0.62;
      mitoCaps.forEach((cap) => {
        cap.position.y = 0.56 + openAmt * 0.42;
      });
    });
    registerOpenable(['lysosome'], (openAmt) => {
      lysoLid.position.y = 0.35 + openAmt * 0.38;
      lysoMat.opacity = 0.88 - openAmt * 0.52;
    });
    registerOpenable(['chloroplast'], (openAmt) => {
      chlTopLids.forEach((lid) => {
        lid.rotation.x = -openAmt * 1.55;
      });
    });
    registerOpenable(['central_vacuole'], (openAmt) => {
      vacMat.opacity = (isPlantCell ? 0.58 : 0.32) * (1 - openAmt * 0.48);
    });

    // Continuous Real-Time Biological Functions Loop
    animCallbacks.push((_dt, elapsed) => {
      const pulse = 0.35 + 0.35 * Math.sin(elapsed * 4.8);
      cristaeMat.emissiveIntensity = pulse;
      atpParticles.forEach((p, idx) => {
        const offset = idx * 0.78;
        const phase = ((elapsed * 0.85 + offset) % 3.0) / 3.0;
        const originX = idx % 2 === 0 ? 1.45 : 1.15;
        const originY = 0.48;
        const originZ = idx % 2 === 0 ? 0.85 : -1.15;
        const spreadAngle = (idx / 8) * Math.PI * 2;
        p.position.set(
          originX + Math.cos(spreadAngle) * (phase * 1.1),
          originY + Math.sin(phase * Math.PI) * 0.25,
          originZ + Math.sin(spreadAngle) * (phase * 1.1)
        );
        p.scale.setScalar(0.7 + (1 - phase) * 0.6);
      });

      mrnaParticles.forEach((m, idx) => {
        const phase = ((elapsed * 0.55 + idx * 0.8) % 2.5) / 2.5;
        const startX = nucCenter[0];
        const startY = 0.55;
        const startZ = nucCenter[2] + 0.45;
        const targetX = -0.85;
        const targetY = 0.45;
        const targetZ = 0.65;
        m.position.set(
          startX + (targetX - startX) * phase + Math.sin(phase * Math.PI) * 0.12,
          startY + (targetY - startY) * phase,
          startZ + (targetZ - startZ) * phase
        );
      });

      golgiVesicles.forEach((v, idx) => {
        const phase = ((elapsed * 0.65 + idx * 0.62) % 3.2) / 3.2;
        const startX = -1.1;
        const startY = 0.5;
        const startZ = -0.9;
        const endX = -1.95;
        const endY = 0.3;
        const endZ = -1.55;
        v.position.set(
          startX + (endX - startX) * phase,
          startY + (endY - startY) * phase + Math.sin(phase * Math.PI) * 0.1,
          startZ + (endZ - startZ) * phase
        );
        v.scale.setScalar(0.7 + Math.sin(phase * Math.PI) * 0.5);
      });

      dnaKnot.rotation.y = elapsed * 0.45;
      churnCore.rotation.x = elapsed * 1.2;
      churnCore.rotation.y = elapsed * 0.9;
    });
  }

  // ===========================================================================
  // 3. BIOLOGY — PLANT ROOT, STEM & LEAF VASCULAR (WITH OPENABLE CHLOROPLAST)
  // ===========================================================================
  else if (sceneType === 'bio_plant') {
    const rootG = createPartGroup('root_system');
    const rootMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 }));
    addPartMesh(rootG, 'root_system', trackGeo(new THREE.ConeGeometry(0.42, 2.2, 14)), rootMat, [0, -1.65, 0], [Math.PI, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPartMesh(
        rootG,
        'root_system',
        trackGeo(new THREE.CylinderGeometry(0.06, 0.02, 1.35, 10)),
        rootMat,
        [Math.cos(a) * 0.55, -1.35 - (i % 3) * 0.32, Math.sin(a) * 0.55],
        [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]
      );
    }

    // Xylem upward water conduits + internal spiral lignin rings
    const xylG = createPartGroup('xylem_vessels');
    const xylMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0ea5e9',
        roughness: 0.3,
        emissive: '#0284c7',
        emissiveIntensity: 0.2,
        transparent: true,
        opacity: 0.88,
      })
    );
    const ligninMat = trackMat(new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.4 }));
    [
      [-0.14, 0],
      [0.12, -0.14],
      [0.04, 0.14],
    ].forEach(([xx, xz]) => {
      addPartMesh(xylG, 'xylem_vessels', trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 2.8, 12)), xylMat, [xx, 0.85, xz]);
    });
    for (let ring = 0; ring < 6; ring++) {
      addPartMesh(xylG, 'xylem_vessels', trackGeo(new THREE.TorusGeometry(0.075, 0.014, 6, 12)), ligninMat, [-0.14, -0.2 + ring * 0.42, 0], [Math.PI * 0.5, 0, 0]);
    }

    // Phloem sugar conduits + sieve plates
    const phlG = createPartGroup('phloem_tubes');
    const phlMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#f59e0b',
        roughness: 0.35,
        emissive: '#b45309',
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0.88,
      })
    );
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      addPartMesh(phlG, 'phloem_tubes', trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 2.7, 10)), phlMat, [Math.cos(a) * 0.34, 0.85, Math.sin(a) * 0.34]);
    }

    // Leaf Canopy + Openable Mesophyll Chloroplast showing stacked thylakoid grana inside!
    const leafG = createPartGroup('leaf_canopy');
    const leafMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#22c55e',
        roughness: 0.42,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.85, 0.55, 1.85, 0.1);
    leafShape.quadraticCurveTo(0.85, -0.5, 0, 0);
    const leafGeo = trackGeo(new THREE.ExtrudeGeometry(leafShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 }));
    [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang, idx) => {
      addPartMesh(leafG, 'leaf_canopy', leafGeo, leafMat, [0, 1.85 + idx * 0.18, 0], [0.22, ang, -0.15]);
    });

    // Openable Magnified Mesophyll Chloroplast Pod mounted on upper leaf
    const plantChlPod = new THREE.Group();
    plantChlPod.position.set(0.95, 2.02, 0);
    leafG.add(plantChlPod);
    const pChlShellMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#16a34a', roughness: 0.25, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    const pChlBowl = addPartMesh(
      plantChlPod,
      'leaf_canopy',
      trackGeo(new THREE.SphereGeometry(0.36, 20, 12, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52)),
      pChlShellMat
    );
    pChlBowl.scale.set(1.25, 0.72, 0.85);
    const pChlLidPivot = new THREE.Group();
    pChlLidPivot.position.set(0, 0.02, -0.26);
    plantChlPod.add(pChlLidPivot);
    const pChlLid = addPartMesh(
      pChlLidPivot,
      'leaf_canopy',
      trackGeo(new THREE.SphereGeometry(0.365, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      pChlShellMat,
      [0, -0.02, 0.26]
    );
    pChlLid.scale.set(1.25, 0.72, 0.85);
    const pGranaMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#86efac', emissive: '#22c55e', emissiveIntensity: 0.5, roughness: 0.3 })
    );
    [-0.18, 0, 0.18].forEach((gx) => {
      for (let d = 0; d < 4; d++) {
        addPartMesh(plantChlPod, 'leaf_canopy', trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 12)), pGranaMat, [gx, -0.04 + d * 0.042, 0]);
      }
    });

    registerOpenable(['xylem_vessels'], (openAmt) => {
      xylMat.opacity = 0.88 - openAmt * 0.5;
    });
    registerOpenable(['phloem_tubes'], (openAmt) => {
      phlMat.opacity = 0.88 - openAmt * 0.5;
    });
    registerOpenable(['leaf_canopy'], (openAmt) => {
      leafMat.opacity = 0.92 - openAmt * 0.48;
      pChlLidPivot.rotation.x = -openAmt * 1.55;
    });

    // Animated rising water droplets inside xylem
    const dropMat = trackMat(new THREE.MeshStandardMaterial({ color: '#7dd3fc', emissive: '#38bdf8', emissiveIntensity: 0.9 }));
    const droplets = [0, 1, 2].map((idx) => {
      const m = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 10, 8)), dropMat);
      m.position.set(-0.14, -0.4 + idx * 0.9, 0);
      xylG.add(m);
      return m;
    });
    animCallbacks.push((_dt, elapsed) => {
      droplets.forEach((d, idx) => {
        d.position.y = -0.4 + ((elapsed * 0.9 + idx * 0.85) % 2.4);
      });
    });
  }

  // ===========================================================================
  // 4. CHEMISTRY — VSEPR MOLECULAR GEOMETRY
  // ===========================================================================
  else if (sceneType === 'chem_vsepr') {
    const geom = variantId || 'ch4';
    const centerColor = geom === 'h2o' ? '#ef4444' : geom === 'nh3' ? '#3b82f6' : '#334155';
    const ligandColor = geom === 'co2' ? '#ef4444' : '#f1f5f9';
    const ligandRadius = geom === 'co2' ? 0.42 : 0.32;

    const cG = createPartGroup('central_atom');
    addPartMesh(
      cG,
      'central_atom',
      trackGeo(new THREE.SphereGeometry(0.55, 28, 22)),
      trackMat(new THREE.MeshStandardMaterial({ color: centerColor, roughness: 0.25, metalness: 0.2 })),
      [0, 0, 0]
    );

    let ligandDirs: THREE.Vector3[] = [];
    let loneDirs: THREE.Vector3[] = [];
    let isDoubleBond = false;

    if (geom === 'h2o') {
      const half = THREE.MathUtils.degToRad(52.25);
      ligandDirs = [
        new THREE.Vector3(Math.sin(half), -Math.cos(half), 0),
        new THREE.Vector3(-Math.sin(half), -Math.cos(half), 0),
      ];
      loneDirs = [
        new THREE.Vector3(0, 0.72, 0.68).normalize(),
        new THREE.Vector3(0, 0.72, -0.68).normalize(),
      ];
    } else if (geom === 'nh3') {
      const tilt = THREE.MathUtils.degToRad(68);
      ligandDirs = [0, 1, 2].map((i) => {
        const a = (i * Math.PI * 2) / 3;
        return new THREE.Vector3(Math.sin(tilt) * Math.cos(a), -Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
      });
      loneDirs = [new THREE.Vector3(0, 1, 0)];
    } else if (geom === 'co2') {
      isDoubleBond = true;
      ligandDirs = [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(1, 0, 0)];
    } else {
      // CH4 Tetrahedral
      ligandDirs = [
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0.9428, -0.3333, 0),
        new THREE.Vector3(-0.4714, -0.3333, 0.8165),
        new THREE.Vector3(-0.4714, -0.3333, -0.8165),
      ];
    }

    const ligG = createPartGroup('ligand_atoms');
    const ligMat = trackMat(new THREE.MeshStandardMaterial({ color: ligandColor, roughness: 0.28, metalness: 0.1 }));
    const bondG = createPartGroup('covalent_bonds');
    const bondMat = trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.3, metalness: 0.35 }));

    const bondDist = 1.85;
    ligandDirs.forEach((d) => {
      const pos = d.clone().multiplyScalar(bondDist);
      addPartMesh(ligG, 'ligand_atoms', trackGeo(new THREE.SphereGeometry(ligandRadius, 22, 18)), ligMat, [pos.x, pos.y, pos.z]);

      const mid = d.clone().multiplyScalar(bondDist * 0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      const e = new THREE.Euler().setFromQuaternion(q);
      if (isDoubleBond) {
        [-0.085, 0.085].forEach((off) => {
          addPartMesh(
            bondG,
            'covalent_bonds',
            trackGeo(new THREE.CylinderGeometry(0.065, 0.065, bondDist * 0.82, 14)),
            bondMat,
            [mid.x, mid.y + off, mid.z],
            [e.x, e.y, e.z]
          );
        });
      } else {
        addPartMesh(
          bondG,
          'covalent_bonds',
          trackGeo(new THREE.CylinderGeometry(0.085, 0.085, bondDist * 0.82, 16)),
          bondMat,
          [mid.x, mid.y, mid.z],
          [e.x, e.y, e.z]
        );
      }
    });

    const lpG = createPartGroup('lone_pairs');
    const lpMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#c084fc',
        emissive: '#9333ea',
        emissiveIntensity: 0.35,
        roughness: 0.2,
        transparent: true,
        opacity: 0.58,
      })
    );
    loneDirs.forEach((d) => {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      const e = new THREE.Euler().setFromQuaternion(q);
      const lp = addPartMesh(
        lpG,
        'lone_pairs',
        trackGeo(new THREE.SphereGeometry(0.45, 20, 16)),
        lpMat,
        [d.x * 1.15, d.y * 1.15, d.z * 1.15],
        [e.x, e.y, e.z]
      );
      lp.scale.set(0.8, 1.35, 0.8);
    });
  }

  // ===========================================================================
  // 5. CHEMISTRY — QUANTUM ATOM & ORBITALS
  // ===========================================================================
  else if (sceneType === 'chem_atom') {
    const nucG = createPartGroup('nucleus_cluster');
    const pMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.3, emissive: '#991b1b', emissiveIntensity: 0.25 }));
    const nMat = trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.35 }));
    const offsets: Array<[number, number, number]> = [
      [0.11, 0.09, 0],
      [-0.11, -0.09, 0.04],
      [0, 0.12, -0.1],
      [0.09, -0.1, 0.09],
      [-0.1, 0.08, -0.09],
      [0, -0.12, -0.08],
    ];
    offsets.forEach(([ox, oy, oz], i) => {
      addPartMesh(nucG, 'nucleus_cluster', trackGeo(new THREE.SphereGeometry(0.14, 14, 12)), i % 2 === 0 ? pMat : nMat, [ox, oy, oz]);
    });

    const sG = createPartGroup('s_orbital');
    const sMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.18,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    addPartMesh(sG, 's_orbital', trackGeo(new THREE.SphereGeometry(1.18, 30, 22)), sMat);

    const pG = createPartGroup('p_orbitals');
    const pOrbMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.22,
        roughness: 0.25,
        transparent: true,
        opacity: 0.5,
      })
    );
    // px, py, pz paired dumbbell lobes
    const axes: Array<[number, number, number]> = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    axes.forEach(([ax, ay, az]) => {
      const m = addPartMesh(pG, 'p_orbitals', trackGeo(new THREE.SphereGeometry(0.55, 20, 16)), pOrbMat, [ax * 1.25, ay * 1.25, az * 1.25]);
      m.scale.set(ax ? 1.55 : 0.72, ay ? 1.55 : 0.72, az ? 1.55 : 0.72);
    });

    const eG = createPartGroup('valence_electrons');
    const orbitMat = trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 }));
    const eMat = trackMat(new THREE.MeshStandardMaterial({ color: '#67e8f9', emissive: '#06b6d4', emissiveIntensity: 1.2 }));
    const electrons: Array<{ mesh: THREE.Mesh; radius: number; tilt: THREE.Euler; speed: number; phase: number }> = [];
    [
      { r: 2.35, tilt: [0.55, 0.2, 0] as [number, number, number], speed: 1.4, phase: 0 },
      { r: 2.35, tilt: [-0.55, 0.4, 1.05] as [number, number, number], speed: 1.65, phase: 2.1 },
      { r: 2.35, tilt: [1.1, -0.35, -0.6] as [number, number, number], speed: 1.25, phase: 4.2 },
    ].forEach((cfg) => {
      addPartMesh(eG, 'valence_electrons', trackGeo(new THREE.TorusGeometry(cfg.r, 0.018, 8, 64)), orbitMat, [0, 0, 0], cfg.tilt);
      const em = addPartMesh(eG, 'valence_electrons', trackGeo(new THREE.SphereGeometry(0.12, 14, 12)), eMat);
      electrons.push({ mesh: em, radius: cfg.r, tilt: new THREE.Euler(...cfg.tilt), speed: cfg.speed, phase: cfg.phase });
    });

    animCallbacks.push((_dt, elapsed) => {
      electrons.forEach((el) => {
        const ang = elapsed * el.speed + el.phase;
        const v = new THREE.Vector3(Math.cos(ang) * el.radius, Math.sin(ang) * el.radius, 0).applyEuler(el.tilt);
        el.mesh.position.copy(v);
      });
    });
  }

  // ===========================================================================
  // 6. PHYSICS — DC ELECTRIC CIRCUIT
  // ===========================================================================
  else if (sceneType === 'phys_circuit') {
    const batG = createPartGroup('battery_cell');
    addPartMesh(
      batG,
      'battery_cell',
      trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 1.25, 24)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.4 })),
      [-2.1, 0.65, 0]
    );
    addPartMesh(
      batG,
      'battery_cell',
      trackGeo(new THREE.CylinderGeometry(0.47, 0.47, 0.35, 24)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.7 })),
      [-2.1, 1.1, 0]
    );
    addPartMesh(
      batG,
      'battery_cell',
      trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.2, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.25, metalness: 0.8 })),
      [-2.1, 1.35, 0]
    );

    // Copper loop rails
    const wireG = createPartGroup('copper_conductors');
    const copMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.25, metalness: 0.85 }));
    const railPath = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-2.1, 0.2, 0),
        new THREE.Vector3(-2.1, 0.2, 1.5),
        new THREE.Vector3(2.1, 0.2, 1.5),
        new THREE.Vector3(2.1, 0.2, -1.5),
        new THREE.Vector3(-2.1, 0.2, -1.5),
        new THREE.Vector3(-2.1, 0.2, 0),
      ],
      true
    );
    addPartMesh(wireG, 'copper_conductors', trackGeo(new THREE.TubeGeometry(railPath, 64, 0.065, 12, true)), copMat);

    // Color-coded Resistor on rear rail (z = -1.5)
    const resG = createPartGroup('resistor_coil');
    const resTex = trackTex(
      makeCanvasTex(256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, 0, w, h);
        const bands = ['#ef4444', '#7e22ce', '#f59e0b', '#eab308'];
        bands.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.fillRect(45 + i * 42, 0, 18, h);
        });
      })
    );
    addPartMesh(
      resG,
      'resistor_coil',
      trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 1.25, 20)),
      trackMat(new THREE.MeshStandardMaterial({ map: resTex, roughness: 0.4 })),
      [0, 0.35, -1.5],
      [0, 0, Math.PI * 0.5]
    );

    // Load Lamp on right rail (x = +2.1)
    const bulbG = createPartGroup('load_bulb');
    addPartMesh(
      bulbG,
      'load_bulb',
      trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.38, 20)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.8, roughness: 0.3 })),
      [2.1, 0.38, 0]
    );
    addPartMesh(
      bulbG,
      'load_bulb',
      trackGeo(new THREE.SphereGeometry(0.55, 24, 20)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#fef9c3',
          emissive: '#facc15',
          emissiveIntensity: 0.7,
          roughness: 0.15,
          transparent: true,
          opacity: 0.72,
        })
      ),
      [2.1, 1.05, 0]
    );

    // Front Knife Switch
    const swG = createPartGroup('knife_switch');
    addPartMesh(
      swG,
      'knife_switch',
      trackGeo(new THREE.BoxGeometry(0.95, 0.18, 0.42)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 })),
      [0, 0.15, 1.5]
    );
    addPartMesh(
      swG,
      'knife_switch',
      trackGeo(new THREE.BoxGeometry(0.75, 0.08, 0.12)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', metalness: 0.6, roughness: 0.25 })),
      [0, 0.34, 1.5],
      [0, 0, 0.12]
    );

    // Animated drifting electrons along the copper loop
    const eMat = trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 1.4 }));
    const driftCharges = Array.from({ length: 12 }, (_, idx) => {
      const m = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 10, 8)), eMat);
      wireG.add(m);
      return { mesh: m, phase: idx / 12 };
    });
    animCallbacks.push((_dt, elapsed) => {
      driftCharges.forEach((dc) => {
        const t = (dc.phase + elapsed * 0.12) % 1;
        railPath.getPointAt(t, dc.mesh.position);
      });
    });
  }

  // ===========================================================================
  // 7. PHYSICS — 3D BAR MAGNET & DIPOLE FIELD LINES
  // ===========================================================================
  else if (sceneType === 'phys_magnetism') {
    const nG = createPartGroup('north_pole');
    addPartMesh(
      nG,
      'north_pole',
      trackGeo(new THREE.BoxGeometry(1.5, 0.7, 0.7)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35, metalness: 0.35 })),
      [-0.75, 0, 0]
    );

    const sG = createPartGroup('south_pole');
    addPartMesh(
      sG,
      'south_pole',
      trackGeo(new THREE.BoxGeometry(1.5, 0.7, 0.7)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.35, metalness: 0.35 })),
      [0.75, 0, 0]
    );

    // 3D Dipole Flux Tubes wrapped radially around X axis
    const fluxG = createPartGroup('flux_loops');
    const fluxMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.45, roughness: 0.25 })
    );
    const pulseMat = trackMat(new THREE.MeshStandardMaterial({ color: '#a5f3fc', emissive: '#22d3ee', emissiveIntensity: 1.5 }));
    const fieldCurves: THREE.CatmullRomCurve3[] = [];
    for (let ring = 0; ring < 6; ring++) {
      const phi = (ring / 6) * Math.PI * 2;
      [1.35, 2.25].forEach((rad) => {
        const cy = Math.cos(phi) * rad;
        const cz = Math.sin(phi) * rad;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-1.5, Math.cos(phi) * 0.18, Math.sin(phi) * 0.18),
          new THREE.Vector3(-1.9, cy * 0.65, cz * 0.65),
          new THREE.Vector3(0, cy, cz),
          new THREE.Vector3(1.9, cy * 0.65, cz * 0.65),
          new THREE.Vector3(1.5, Math.cos(phi) * 0.18, Math.sin(phi) * 0.18),
        ]);
        fieldCurves.push(curve);
        addPartMesh(fluxG, 'flux_loops', trackGeo(new THREE.TubeGeometry(curve, 32, 0.028, 8, false)), fluxMat);
      });
    }

    const tracers = fieldCurves.slice(0, 6).map((c, idx) => {
      const sp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 10, 8)), pulseMat);
      fluxG.add(sp);
      return { curve: c, mesh: sp, phase: idx * 0.17 };
    });

    // Test Compass Probes
    const compG = createPartGroup('compass_probes');
    const compMat = trackMat(new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.5 }));
    [
      [0, 1.55, 0],
      [0, -1.55, 0],
      [-2.3, 0, 0.8],
      [2.3, 0, -0.8],
    ].forEach(([px, py, pz]) => {
      addPartMesh(compG, 'compass_probes', trackGeo(new THREE.OctahedronGeometry(0.22, 0)), compMat, [px, py, pz], [0, 0, Math.PI * 0.5]);
    });

    animCallbacks.push((_dt, elapsed) => {
      tracers.forEach((tr) => {
        tr.curve.getPointAt((elapsed * 0.28 + tr.phase) % 1, tr.mesh.position);
      });
    });
  }

  // ===========================================================================
  // 8. PHYSICS — LIGHT PRISM REFRACTION & LENS OPTICS
  // ===========================================================================
  else if (sceneType === 'phys_optics') {
    const emG = createPartGroup('light_emitter');
    addPartMesh(
      emG,
      'light_emitter',
      trackGeo(new THREE.CylinderGeometry(0.25, 0.3, 0.9, 18)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.3 })),
      [-3.1, 0.35, 0],
      [0, 0, Math.PI * 0.5]
    );
    addPartMesh(
      emG,
      'light_emitter',
      trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.35, 14)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e2e8f0', emissiveIntensity: 1.4 })),
      [-1.7, 0.35, 0],
      [0, 0, Math.PI * 0.5]
    );

    const prismG = createPartGroup('glass_prism');
    const tri = new THREE.Shape();
    tri.moveTo(-0.95, -0.75);
    tri.lineTo(0.95, -0.75);
    tri.lineTo(0, 1.05);
    tri.closePath();
    const prismGeo = trackGeo(new THREE.ExtrudeGeometry(tri, { depth: 1.35, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03 }));
    prismGeo.center();
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        roughness: 0.08,
        metalness: 0.05,
        transmission: 0.75,
        transparent: true,
        opacity: 0.68,
        ior: 1.52,
      })
    );
    addPartMesh(prismG, 'glass_prism', prismGeo, glassMat, [-0.15, 0.25, 0]);

    const rayG = createPartGroup('spectrum_rays');
    const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];
    colors.forEach((col, i) => {
      const tilt = 0.04 - i * 0.065;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.45, 0.35, 0),
        new THREE.Vector3(0.42, 0.25 - i * 0.03, 0),
        new THREE.Vector3(3.15, 0.25 + tilt * 5.2, 0),
      ]);
      addPartMesh(
        rayG,
        'spectrum_rays',
        trackGeo(new THREE.TubeGeometry(curve, 18, 0.028, 8, false)),
        trackMat(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.15 }))
      );
    });

    const lensG = createPartGroup('converging_lens');
    const lensMesh = addPartMesh(lensG, 'converging_lens', trackGeo(new THREE.SphereGeometry(0.95, 24, 20)), glassMat, [3.2, -0.1, 0]);
    lensMesh.scale.set(0.24, 1.15, 1.0);
  }

  // ===========================================================================
  // 9. ASTRONOMY — HELIOCENTRIC SOLAR SYSTEM
  // ===========================================================================
  else if (sceneType === 'astro_solar_system') {
    const sunG = createPartGroup('sun_star');
    addPartMesh(
      sunG,
      'sun_star',
      trackGeo(new THREE.SphereGeometry(1.05, 32, 24)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.6, roughness: 0.2 }))
    );

    const earthG = createPartGroup('earth_system');
    const ringMat = trackMat(new THREE.MeshBasicMaterial({ color: '#334155', side: THREE.DoubleSide }));
    addPartMesh(earthG, 'earth_system', trackGeo(new THREE.RingGeometry(2.28, 2.32, 64)), ringMat, [0, 0, 0], [Math.PI * 0.5, 0, 0]);
    const earthPivot = new THREE.Group();
    earthG.add(earthPivot);
    const earthTex = trackTex(
      makeCanvasTex(256, 128, (ctx, w, h) => {
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(85, 55, 28, 0, Math.PI * 2);
        ctx.arc(175, 68, 22, 0, Math.PI * 2);
        ctx.fill();
      })
    );
    const earthMesh = addPartMesh(
      earthPivot,
      'earth_system',
      trackGeo(new THREE.SphereGeometry(0.34, 24, 18)),
      trackMat(new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.45 })),
      [2.3, 0, 0],
      [0, 0, THREE.MathUtils.degToRad(23.4)]
    );
    const moonMesh = addPartMesh(
      earthPivot,
      'earth_system',
      trackGeo(new THREE.SphereGeometry(0.11, 12, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 })),
      [2.85, 0.08, 0]
    );

    // Asteroid Belt
    const beltG = createPartGroup('asteroid_belt');
    const astMat = trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 }));
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * Math.PI * 2;
      const r = 3.15 + ((i * 7) % 5) * 0.08;
      addPartMesh(beltG, 'asteroid_belt', trackGeo(new THREE.DodecahedronGeometry(0.065, 0)), astMat, [Math.cos(a) * r, ((i % 3) - 1) * 0.05, Math.sin(a) * r]);
    }

    // Jupiter
    const jupG = createPartGroup('jupiter_giant');
    addPartMesh(jupG, 'jupiter_giant', trackGeo(new THREE.RingGeometry(4.18, 4.22, 72)), ringMat, [0, 0, 0], [Math.PI * 0.5, 0, 0]);
    const jupPivot = new THREE.Group();
    jupG.add(jupPivot);
    const jupTex = trackTex(
      makeCanvasTex(256, 128, (ctx, w, h) => {
        const bands = ['#fde68a', '#fb923c', '#d97706', '#fed7aa', '#ea580c'];
        bands.forEach((b, i) => {
          ctx.fillStyle = b;
          ctx.fillRect(0, (i / bands.length) * h, w, h / bands.length + 1);
        });
      })
    );
    addPartMesh(
      jupPivot,
      'jupiter_giant',
      trackGeo(new THREE.SphereGeometry(0.62, 26, 20)),
      trackMat(new THREE.MeshStandardMaterial({ map: jupTex, roughness: 0.5 })),
      [-4.2, 0, 0]
    );

    // Saturn & Tilted Rings
    const satG = createPartGroup('saturn_rings');
    addPartMesh(satG, 'saturn_rings', trackGeo(new THREE.RingGeometry(5.58, 5.62, 84)), ringMat, [0, 0, 0], [Math.PI * 0.5, 0, 0]);
    const satPivot = new THREE.Group();
    satG.add(satPivot);
    const satHolder = new THREE.Group();
    satHolder.position.set(5.6, 0, 0);
    satHolder.rotation.z = THREE.MathUtils.degToRad(26.7);
    satPivot.add(satHolder);
    addPartMesh(
      satHolder,
      'saturn_rings',
      trackGeo(new THREE.SphereGeometry(0.5, 24, 18)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.48 }))
    );
    addPartMesh(
      satHolder,
      'saturn_rings',
      trackGeo(new THREE.RingGeometry(0.68, 1.18, 42)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fef3c7', side: THREE.DoubleSide, transparent: true, opacity: 0.78 })),
      [0, 0, 0],
      [Math.PI * 0.5, 0, 0]
    );

    animCallbacks.push((_dt, elapsed) => {
      earthPivot.rotation.y = elapsed * 0.55;
      earthMesh.rotation.y = elapsed * 1.6;
      moonMesh.position.set(2.3 + Math.cos(elapsed * 2.5) * 0.56, 0.08, Math.sin(elapsed * 2.5) * 0.56);
      beltG.rotation.y = elapsed * 0.14;
      jupPivot.rotation.y = elapsed * 0.25;
      satPivot.rotation.y = elapsed * 0.15;
    });
  }

  // ===========================================================================
  // 10. ASTRONOMY — PLANETARY INTERNAL CUTAWAY & 12. EARTH LAYERS
  // ===========================================================================
  else if (sceneType === 'astro_planet_interior' || sceneType === 'earth_layers') {
    const isEarth = sceneType === 'earth_layers';
    const ids = isEarth
      ? ['earth_inner_core', 'earth_outer_core', 'earth_mantle', 'earth_crust']
      : ['inner_iron_core', 'liquid_outer_core', 'silicate_mantle', 'planetary_crust'];

    const cInner = createPartGroup(ids[0]);
    addPartMesh(
      cInner,
      ids[0],
      trackGeo(new THREE.SphereGeometry(0.62, 24, 18)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.9, roughness: 0.2 }))
    );

    const cOuter = createPartGroup(ids[1]);
    const outerCoreMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.35, roughness: 0.35, transparent: true, opacity: 1, side: THREE.DoubleSide })
    );
    addPartMesh(
      cOuter,
      ids[1],
      trackGeo(new THREE.SphereGeometry(1.18, 28, 22, 0, Math.PI * 1.5)),
      outerCoreMat
    );

    const mantleG = createPartGroup(ids[2]);
    const mantleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: isEarth ? '#dc2626' : '#b91c1c', roughness: 0.58, transparent: true, opacity: 1, side: THREE.DoubleSide })
    );
    addPartMesh(
      mantleG,
      ids[2],
      trackGeo(new THREE.SphereGeometry(1.92, 30, 24, 0, Math.PI * 1.5)),
      mantleMat
    );

    const crustG = createPartGroup(ids[3]);
    const surfTex = trackTex(
      makeCanvasTex(256, 128, (ctx, w, h) => {
        ctx.fillStyle = isEarth ? '#0284c7' : '#38bdf8';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = isEarth ? '#22c55e' : '#78716c';
        ctx.fillRect(30, 20, 65, 45);
        ctx.fillRect(145, 50, 75, 50);
      })
    );
    const crustMat = trackMat(
      new THREE.MeshStandardMaterial({ map: surfTex, roughness: 0.55, transparent: true, opacity: 1, side: THREE.DoubleSide })
    );
    addPartMesh(
      crustG,
      ids[3],
      trackGeo(new THREE.SphereGeometry(2.15, 32, 24, 0, Math.PI * 1.5)),
      crustMat
    );

    registerOpenable(ids, (openAmt) => {
      crustMat.opacity = 1 - openAmt * 0.72;
      mantleMat.opacity = 1 - openAmt * 0.52;
      outerCoreMat.opacity = 1 - openAmt * 0.35;
    });
  }

  // ===========================================================================
  // 11. EARTH SCIENCE — TECTONIC SUBDUCTION & VOLCANO CROSS-SECTION
  // ===========================================================================
  else if (sceneType === 'earth_volcano_plates') {
    // Subducting Oceanic Plate dipping left->right
    const ocG = createPartGroup('oceanic_plate');
    const ocPlate = addPartMesh(
      ocG,
      'oceanic_plate',
      trackGeo(new THREE.BoxGeometry(3.6, 0.42, 3.0)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.65 })),
      [-1.7, -0.55, 0],
      [0, 0, -0.45]
    );
    ocPlate.updateMatrix();
    addPartMesh(
      ocG,
      'oceanic_plate',
      trackGeo(new THREE.BoxGeometry(2.8, 0.16, 3.0)),
      trackMat(new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.18, transparent: true, opacity: 0.72 })),
      [-2.3, 0.12, 0]
    );

    // Continental Slab on right
    const contG = createPartGroup('continental_plate');
    addPartMesh(
      contG,
      'continental_plate',
      trackGeo(new THREE.BoxGeometry(3.2, 1.05, 3.0)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.78 })),
      [1.2, -0.2, 0]
    );

    // Magma Chamber + Central Vertical Conduit Pipe
    const magG = createPartGroup('magma_chamber');
    const magMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 1.15, roughness: 0.3 })
    );
    const magChamber = addPartMesh(magG, 'magma_chamber', trackGeo(new THREE.SphereGeometry(0.68, 22, 16)), magMat, [0.9, -0.5, 0.6]);
    magChamber.scale.set(1.4, 0.65, 1.1);
    addPartMesh(magG, 'magma_chamber', trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 2.25, 14)), magMat, [0.9, 0.55, 0.45]);

    // Stratovolcano Cone + Plume
    const volG = createPartGroup('volcano_cone');
    addPartMesh(
      volG,
      'volcano_cone',
      trackGeo(new THREE.ConeGeometry(1.45, 1.65, 22, 1, false, 0, Math.PI * 1.6)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.82, side: THREE.DoubleSide })),
      [0.9, 1.15, 0.25]
    );
    const plume = addPartMesh(
      volG,
      'volcano_cone',
      trackGeo(new THREE.DodecahedronGeometry(0.45, 1)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', transparent: true, opacity: 0.72, roughness: 0.9 })),
      [0.9, 2.45, 0.25]
    );
    animCallbacks.push((_dt, elapsed) => {
      plume.position.y = 2.35 + Math.sin(elapsed * 2.1) * 0.14;
      plume.scale.setScalar(1 + Math.sin(elapsed * 1.7) * 0.09);
    });
  }

  // ===========================================================================
  // 13. MATHEMATICS — PLATONIC SOLIDS & EULER TOPOLOGY
  // ===========================================================================
  else if (sceneType === 'math_platonic') {
    const solidId = variantId || 'icosahedron';
    const baseGeo =
      solidId === 'tetrahedron'
        ? trackGeo(new THREE.TetrahedronGeometry(1.55))
        : solidId === 'hexahedron'
        ? trackGeo(new THREE.BoxGeometry(1.9, 1.9, 1.9))
        : solidId === 'octahedron'
        ? trackGeo(new THREE.OctahedronGeometry(1.6))
        : solidId === 'dodecahedron'
        ? trackGeo(new THREE.DodecahedronGeometry(1.5))
        : trackGeo(new THREE.IcosahedronGeometry(1.55));

    const faceG = createPartGroup('poly_faces');
    addPartMesh(
      faceG,
      'poly_faces',
      baseGeo,
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#6366f1',
          roughness: 0.22,
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide,
        })
      )
    );

    const edgeG = createPartGroup('poly_edges');
    const edgeGeo = trackGeo(new THREE.EdgesGeometry(baseGeo));
    const lineMat = trackMat(new THREE.LineBasicMaterial({ color: '#38bdf8' }));
    const wireSegments = new THREE.LineSegments(edgeGeo, lineMat);
    wireSegments.userData = { partId: 'poly_edges' };
    edgeG.add(wireSegments);
    // Invisible thin cylinder struts or wireframe wrapper mesh so clicking edges hits raycaster easily
    addPartMesh(
      edgeG,
      'poly_edges',
      baseGeo,
      trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.85 }))
    );

    // Deduplicate unique vertex coordinates from geometry buffer
    const vertG = createPartGroup('poly_vertices');
    const posAttr = baseGeo.attributes.position;
    const uniqueVerts: THREE.Vector3[] = [];
    for (let i = 0; i < posAttr.count; i++) {
      const v = new THREE.Vector3(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
      if (!uniqueVerts.some((u) => u.distanceToSquared(v) < 0.001)) uniqueVerts.push(v);
    }
    const vMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.45, roughness: 0.25 }));
    const vSphere = trackGeo(new THREE.SphereGeometry(0.11, 14, 12));
    uniqueVerts.forEach((v) => addPartMesh(vertG, 'poly_vertices', vSphere, vMat, [v.x, v.y, v.z]));

    const insG = createPartGroup('inscribed_sphere');
    addPartMesh(
      insG,
      'inscribed_sphere',
      trackGeo(new THREE.SphereGeometry(0.75, 24, 18)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.3, metalness: 0.25, transparent: true, opacity: 0.8 }))
    );
  }

  // ===========================================================================
  // 14. MATHEMATICS — 3D VECTORS & CROSS PRODUCT
  // ===========================================================================
  else if (sceneType === 'math_vectors') {
    const axesG = createPartGroup('coord_axes');
    const origin = new THREE.Vector3(0, 0, 0);
    addVectorArrow(axesG, 'coord_axes', origin, new THREE.Vector3(2.8, 0, 0), '#ef4444', 0.032);
    addVectorArrow(axesG, 'coord_axes', origin, new THREE.Vector3(0, 2.8, 0), '#22c55e', 0.032);
    addVectorArrow(axesG, 'coord_axes', origin, new THREE.Vector3(0, 0, 2.8), '#3b82f6', 0.032);

    const vecA = new THREE.Vector3(2.35, 0.5, 0.25);
    const vecB = new THREE.Vector3(0.45, 0.28, 2.15);
    const cross = new THREE.Vector3().crossVectors(vecA, vecB).normalize().multiplyScalar(2.65);

    const aG = createPartGroup('vector_a');
    addVectorArrow(aG, 'vector_a', origin, vecA, '#f59e0b', 0.07);

    const bG = createPartGroup('vector_b');
    addVectorArrow(bG, 'vector_b', origin, vecB, '#06b6d4', 0.07);

    const cG = createPartGroup('cross_product');
    addVectorArrow(cG, 'cross_product', origin, cross, '#ec4899', 0.085);

    const planeG = createPartGroup('spanned_plane');
    const planeGeo = trackGeo(new THREE.BufferGeometry());
    const p0 = origin;
    const p1 = vecA;
    const p2 = new THREE.Vector3().addVectors(vecA, vecB);
    const p3 = vecB;
    const verts = new Float32Array([
      p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z,
      p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z,
    ]);
    planeGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    planeGeo.computeVertexNormals();
    addPartMesh(
      planeG,
      'spanned_plane',
      planeGeo,
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#8b5cf6',
          roughness: 0.25,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
        })
      )
    );
  }

  // ===========================================================================
  // 15. BIOLOGY — DNA DOUBLE HELIX & REPLICATION FORK
  // ===========================================================================
  else if (sceneType === 'bio_dna') {
    const heliG = createPartGroup('helicase_enzyme');
    const leadG = createPartGroup('leading_strand');
    const lagG = createPartGroup('lagging_strand');
    const baseG = createPartGroup('base_pairs');

    // Hexameric Helicase Unwinding Ring Motor
    const heliMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.35, emissive: '#059669', emissiveIntensity: 0.45 })
    );
    const heliRing = addPartMesh(heliG, 'helicase_enzyme', trackGeo(new THREE.TorusGeometry(0.55, 0.16, 12, 24)), heliMat, [0, 0.2, 0], [Math.PI * 0.5, 0, 0]);
    // 6 subunit wedge teeth
    for (let h = 0; h < 6; h++) {
      const hang = (h / 6) * Math.PI * 2;
      addPartMesh(
        heliG,
        'helicase_enzyme',
        trackGeo(new THREE.ConeGeometry(0.12, 0.35, 8)),
        heliMat,
        [Math.cos(hang) * 0.55, 0.2, Math.sin(hang) * 0.55],
        [0, -hang, Math.PI * 0.5]
      );
    }

    // Double Helix Curves: Unzipped branches and parent helical trunk
    const leadPts: THREE.Vector3[] = [];
    const lagPts: THREE.Vector3[] = [];
    const height = 4.2;
    const turns = 2.4;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const y = -height * 0.5 + t * height;
      const angle = t * turns * Math.PI * 2;
      const forkFactor = Math.max(0, (y - 0.2) / (height * 0.5));
      const spreadX = forkFactor * 1.35;

      leadPts.push(new THREE.Vector3(Math.cos(angle) * 0.75 - spreadX, y, Math.sin(angle) * 0.75));
      lagPts.push(new THREE.Vector3(Math.cos(angle + Math.PI) * 0.75 + spreadX, y, Math.sin(angle + Math.PI) * 0.75));
    }
    const leadCurve = new THREE.CatmullRomCurve3(leadPts);
    const lagCurve = new THREE.CatmullRomCurve3(lagPts);

    const leadMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.35, metalness: 0.1 }));
    const lagMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6366f1', roughness: 0.35, metalness: 0.1 }));
    addPartMesh(leadG, 'leading_strand', trackGeo(new THREE.TubeGeometry(leadCurve, 48, 0.08, 12, false)), leadMat);
    addPartMesh(lagG, 'lagging_strand', trackGeo(new THREE.TubeGeometry(lagCurve, 48, 0.08, 12, false)), lagMat);

    // Watson-Crick Base Pair Rungs bridging the strands
    const atMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.3 }));
    const gcMat = trackMat(new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#db2777', emissiveIntensity: 0.3 }));
    for (let r = 0; r <= 28; r++) {
      const t = r / 28;
      const p1 = leadCurve.getPoint(t * 0.65);
      const p2 = lagCurve.getPoint(t * 0.65);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const len = p1.distanceTo(p2);
      const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

      const rungMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, len, 8)), r % 2 === 0 ? atMat : gcMat);
      rungMesh.position.copy(mid);
      rungMesh.quaternion.copy(quat);
      rungMesh.userData = { partId: 'base_pairs' };
      baseG.add(rungMesh);
      interactiveMeshes.push(rungMesh);
    }

    animCallbacks.push((_dt, elapsed) => {
      heliRing.rotation.z = elapsed * 1.6;
    });
  }

  // ===========================================================================
  // 16. BIOLOGY — SYNAPSE & ACTION POTENTIAL
  // ===========================================================================
  else if (sceneType === 'bio_synapse') {
    const preG = createPartGroup('presynaptic_terminal');
    const vesG = createPartGroup('synaptic_vesicles');
    const cleftG = createPartGroup('synaptic_cleft');
    const postG = createPartGroup('postsynaptic_receptors');

    // Presynaptic Bouton Terminal (Cutaway Hemisphere Bulb)
    const preMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#0284c7', roughness: 0.3, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    addPartMesh(
      preG,
      'presynaptic_terminal',
      trackGeo(new THREE.SphereGeometry(1.65, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.6)),
      preMat,
      [0, 1.45, 0],
      [Math.PI, 0, 0]
    );

    // Axon Shaft arriving from above
    addPartMesh(
      preG,
      'presynaptic_terminal',
      trackGeo(new THREE.CylinderGeometry(0.38, 0.42, 1.8, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.4 })),
      [0, 2.6, 0]
    );

    // Synaptic Vesicles (ACh / Glutamate Quantum Packets)
    const vesMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.8, roughness: 0.25 })
    );
    const vesicleMeshes: THREE.Mesh[] = [];
    for (let v = 0; v < 14; v++) {
      const vAng = (v / 14) * Math.PI * 2;
      const vRad = 0.35 + (v % 3) * 0.32;
      const vMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 10, 8)), vesMat);
      vMesh.position.set(Math.cos(vAng) * vRad, 0.95 + (v % 4) * 0.22, Math.sin(vAng) * vRad);
      vMesh.userData = { partId: 'synaptic_vesicles' };
      vesG.add(vMesh);
      vesicleMeshes.push(vMesh);
      interactiveMeshes.push(vMesh);
    }

    // Synaptic Cleft Plane (20nm gap)
    const cleftMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#ec4899', roughness: 0.4, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    addPartMesh(cleftG, 'synaptic_cleft', trackGeo(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 28)), cleftMat, [0, 0, 0]);

    // Postsynaptic Plate & Receptors
    const postPlateMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 }));
    addPartMesh(postG, 'postsynaptic_receptors', trackGeo(new THREE.CylinderGeometry(1.6, 1.55, 0.22, 28)), postPlateMat, [0, -0.65, 0]);

    const recMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.6, roughness: 0.3 })
    );
    for (let r = 0; r < 7; r++) {
      const rang = (r / 7) * Math.PI * 2;
      const rrad = 0.55 + (r % 2) * 0.45;
      const rec = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.32, 10)), recMat);
      rec.position.set(Math.cos(rang) * rrad, -0.42, Math.sin(rang) * rrad);
      rec.userData = { partId: 'postsynaptic_receptors' };
      postG.add(rec);
      interactiveMeshes.push(rec);
    }

    // Diffusing Neurotransmitter Sparks in Cleft
    const diffParticles: THREE.Mesh[] = [];
    const diffMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#eab308', emissiveIntensity: 1.5 })
    );
    for (let d = 0; d < 8; d++) {
      const dp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 6, 6)), diffMat);
      cleftG.add(dp);
      diffParticles.push(dp);
    }

    animCallbacks.push((_dt, elapsed) => {
      diffParticles.forEach((p, idx) => {
        const phase = ((elapsed * 0.9 + idx * 0.35) % 1.6) / 1.6;
        const ang = (idx / 8) * Math.PI * 2;
        p.position.set(Math.cos(ang) * (phase * 1.1), 0.1 - phase * 0.5, Math.sin(ang) * (phase * 1.1));
        p.scale.setScalar(0.7 + Math.sin(phase * Math.PI) * 0.5);
      });
    });
  }

  // ===========================================================================
  // 17. CHEMISTRY — CRYSTALLINE SOLIDS & UNIT CELLS
  // ===========================================================================
  else if (sceneType === 'chem_crystal') {
    const latG = createPartGroup('unit_cell_lattice');
    const catG = createPartGroup('cation_sites');
    const aniG = createPartGroup('anion_sites');
    const polyG = createPartGroup('coordination_polyhedra');

    // Unit Cell Wireframe Cage
    const boxGeo = trackGeo(new THREE.BoxGeometry(2.4, 2.4, 2.4));
    const edgeGeo = trackGeo(new THREE.EdgesGeometry(boxGeo));
    const wireMat = trackMat(new THREE.LineBasicMaterial({ color: '#38bdf8', linewidth: 2 }));
    const cage = new THREE.LineSegments(edgeGeo, wireMat);
    cage.userData = { partId: 'unit_cell_lattice' };
    latG.add(cage);
    addPartMesh(latG, 'unit_cell_lattice', boxGeo, trackMat(new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.25 })));

    // FCC Na+ / Cation Spheres (8 corners + 6 face centers)
    const catMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#7e22ce', emissiveIntensity: 0.35, roughness: 0.25 })
    );
    const catCoords: Array<[number, number, number]> = [
      // 8 corners
      [-1.2, -1.2, -1.2], [1.2, -1.2, -1.2], [-1.2, 1.2, -1.2], [1.2, 1.2, -1.2],
      [-1.2, -1.2, 1.2], [1.2, -1.2, 1.2], [-1.2, 1.2, 1.2], [1.2, 1.2, 1.2],
      // 6 face centers
      [0, 0, -1.2], [0, 0, 1.2], [0, -1.2, 0], [0, 1.2, 0], [-1.2, 0, 0], [1.2, 0, 0],
    ];
    catCoords.forEach(([cx, cy, cz]) => {
      addPartMesh(catG, 'cation_sites', trackGeo(new THREE.SphereGeometry(0.24, 16, 12)), catMat, [cx, cy, cz]);
    });

    // Anion Sites (12 edges + 1 body center)
    const aniMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.3, roughness: 0.25 })
    );
    const aniCoords: Array<[number, number, number]> = [
      [0, 0, 0], // Center
      // 12 edges
      [0, -1.2, -1.2], [0, 1.2, -1.2], [0, -1.2, 1.2], [0, 1.2, 1.2],
      [-1.2, 0, -1.2], [1.2, 0, -1.2], [-1.2, 0, 1.2], [1.2, 0, 1.2],
      [-1.2, -1.2, 0], [1.2, -1.2, 0], [-1.2, 1.2, 0], [1.2, 1.2, 0],
    ];
    aniCoords.forEach(([ax, ay, az]) => {
      addPartMesh(aniG, 'anion_sites', trackGeo(new THREE.SphereGeometry(0.26, 16, 12)), aniMat, [ax, ay, az]);
    });

    // Central Octahedral Coordination Polyhedron
    const octGeo = trackGeo(new THREE.OctahedronGeometry(1.2));
    const polyMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#f59e0b', roughness: 0.2, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    addPartMesh(polyG, 'coordination_polyhedra', octGeo, polyMat);
  }

  // =========================================================================
  // 18. CHEMISTRY — DANIELL GALVANIC CELL
  // =========================================================================
  else if (sceneType === 'chem_galvanic') {
    const znG = createPartGroup('zinc_anode');
    const cuG = createPartGroup('copper_cathode');
    const saltG = createPartGroup('salt_bridge');
    const voltG = createPartGroup('voltmeter_circuit');

    // Beakers (glass cylinders)
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#cbd5e1', roughness: 0.1, transmission: 0.85, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    [-1.6, 1.6].forEach((bx) => {
      const beaker = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.85, 0.85, 1.8, 24, 1, true)), glassMat);
      beaker.position.set(bx, 0.9, 0);
      rootGroup.add(beaker);
    });

    // Solutions: Clear ZnSO4 on left, Blue CuSO4 on right
    const znSol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 20)), trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.55 })));
    znSol.position.set(-1.6, 0.7, 0);
    const cuSol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 20)), trackMat(new THREE.MeshStandardMaterial({ color: '#0284c7', transparent: true, opacity: 0.65 })));
    cuSol.position.set(1.6, 0.7, 0);
    rootGroup.add(znSol, cuSol);

    // Zinc Anode Bar
    const znMat = trackMat(new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.35 }));
    addPartMesh(znG, 'zinc_anode', trackGeo(new THREE.BoxGeometry(0.35, 1.9, 0.18)), znMat, [-1.6, 1.1, 0]);

    // Copper Cathode Bar
    const cuMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f97316', metalness: 0.85, roughness: 0.3 }));
    addPartMesh(cuG, 'copper_cathode', trackGeo(new THREE.BoxGeometry(0.35, 1.9, 0.18)), cuMat, [1.6, 1.1, 0]);

    // U-shaped Salt Bridge
    const saltMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#a855f7', roughness: 0.2, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    const uCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.95, 0.6, 0),
      new THREE.Vector3(-0.95, 1.7, 0),
      new THREE.Vector3(0, 1.9, 0),
      new THREE.Vector3(0.95, 1.7, 0),
      new THREE.Vector3(0.95, 0.6, 0),
    ]);
    addPartMesh(saltG, 'salt_bridge', trackGeo(new THREE.TubeGeometry(uCurve, 24, 0.12, 12, false)), saltMat);

    // External Circuit Wire + Voltmeter
    const wireMat = trackMat(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 }));
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.6, 2.05, 0),
      new THREE.Vector3(-1.6, 2.7, 0),
      new THREE.Vector3(0, 2.7, 0),
      new THREE.Vector3(1.6, 2.7, 0),
      new THREE.Vector3(1.6, 2.05, 0),
    ]);
    addPartMesh(voltG, 'voltmeter_circuit', trackGeo(new THREE.TubeGeometry(wireCurve, 28, 0.04, 8, false)), wireMat);

    // Voltmeter Case displaying 1.10 V
    const meterMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }));
    addPartMesh(voltG, 'voltmeter_circuit', trackGeo(new THREE.BoxGeometry(0.75, 0.55, 0.3)), meterMat, [0, 2.7, 0]);
    const screenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 1.2 }));
    addPartMesh(voltG, 'voltmeter_circuit', trackGeo(new THREE.PlaneGeometry(0.6, 0.38)), screenMat, [0, 2.7, 0.16]);

    // Animated Electron Stream travelling from Zn to Cu
    const electronSpheres: THREE.Mesh[] = [];
    const elecMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#eab308', emissiveIntensity: 1.8 }));
    for (let e = 0; e < 5; e++) {
      const el = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.045, 6, 6)), elecMat);
      voltG.add(el);
      electronSpheres.push(el);
    }

    animCallbacks.push((_dt, elapsed) => {
      electronSpheres.forEach((el, idx) => {
        const t = ((elapsed * 0.45 + idx * 0.2) % 1.0);
        wireCurve.getPoint(t, el.position);
      });
    });
  }

  // =========================================================================
  // 19. PHYSICS — YOUNG'S DOUBLE-SLIT & WAVE INTERFERENCE
  // =========================================================================
  else if (sceneType === 'phys_wave') {
    const srcG = createPartGroup('coherent_source');
    const slitG = createPartGroup('double_slit_aperture');
    const waveG = createPartGroup('diffraction_wavefronts');
    const detG = createPartGroup('interference_detector');

    // Laser Emitter Box
    const laserMat = trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 }));
    addPartMesh(srcG, 'coherent_source', trackGeo(new THREE.BoxGeometry(0.9, 0.9, 1.4)), laserMat, [-2.6, 0.5, 0]);
    const lensMat = trackMat(new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#16a34a', emissiveIntensity: 1.6 }));
    addPartMesh(srcG, 'coherent_source', trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.2, 16)), lensMat, [-2.1, 0.5, 0], [0, 0, Math.PI * 0.5]);

    // Barrier Plate with Dual Micro-Slits
    const plateMat = trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6 }));
    addPartMesh(slitG, 'double_slit_aperture', trackGeo(new THREE.BoxGeometry(0.12, 2.4, 3.2)), plateMat, [-0.6, 0.5, 0]);

    // Expanding Diffracting Wave Crests (Torus segments propagating toward detector)
    const waveMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#38bdf8', roughness: 0.2, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    const waveMeshes: THREE.Mesh[] = [];
    [-0.32, 0.32].forEach((sz) => {
      for (let w = 1; w <= 4; w++) {
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(w * 0.55, 0.035, 8, 24, Math.PI)), waveMat);
        ring.position.set(-0.55, 0.5, sz);
        ring.rotation.y = -Math.PI * 0.5;
        ring.userData = { partId: 'diffraction_wavefronts' };
        waveG.add(ring);
        waveMeshes.push(ring);
        interactiveMeshes.push(ring);
      }
    });

    // Interference Detector Screen with Green Interference Fringes
    const detTex = trackTex(
      makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 9; i++) {
          const x = (i / 8) * w;
          const grad = ctx.createLinearGradient(x - 14, 0, x + 14, 0);
          grad.addColorStop(0, 'rgba(34,197,94,0)');
          grad.addColorStop(0.5, 'rgba(34,197,94,0.95)');
          grad.addColorStop(1, 'rgba(34,197,94,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(x - 14, 0, 28, h);
        }
      })
    );
    const screenMat = trackMat(new THREE.MeshStandardMaterial({ map: detTex, roughness: 0.4 }));
    addPartMesh(detG, 'interference_detector', trackGeo(new THREE.BoxGeometry(0.1, 2.4, 3.2)), screenMat, [2.5, 0.5, 0]);

    animCallbacks.push((_dt, elapsed) => {
      waveMeshes.forEach((m, idx) => {
        const baseRad = 0.4 + ((idx % 4) + 1) * 0.55;
        const offset = (elapsed * 0.8) % 0.55;
        m.scale.setScalar((baseRad + offset) / baseRad);
      });
    });
  }

  // =========================================================================
  // 20. PHYSICS — SPACETIME CURVATURE & GEODESIC ORBITS
  // =========================================================================
  else if (sceneType === 'phys_gravity') {
    const starG = createPartGroup('central_mass');
    const funG = createPartGroup('spacetime_funnel');
    const satG = createPartGroup('orbiting_satellite');
    const vecG = createPartGroup('gravitational_vector');

    // Central Glowing Star
    const starMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#ea580c', emissiveIntensity: 1.4, roughness: 0.3 })
    );
    addPartMesh(starG, 'central_mass', trackGeo(new THREE.SphereGeometry(0.72, 24, 20)), starMat, [0, -0.15, 0]);

    // Warped 3D Spacetime Funnel Mesh
    const funGeo = trackGeo(new THREE.CylinderGeometry(3.0, 0.45, 1.6, 32, 10, true));
    const funMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#6366f1', wireframe: true, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    addPartMesh(funG, 'spacetime_funnel', funGeo, funMat, [0, -0.65, 0]);

    // Orbiting Satellite Test Body
    const satMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.6, roughness: 0.3 })
    );
    const satMesh = addPartMesh(satG, 'orbiting_satellite', trackGeo(new THREE.SphereGeometry(0.15, 14, 10)), satMat, [1.8, 0.2, 0]);

    // Dynamic Gravitational Acceleration Arrow
    const gravArrow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.8 }))
    );
    gravArrow.userData = { partId: 'gravitational_vector' };
    vecG.add(gravArrow);
    interactiveMeshes.push(gravArrow);

    animCallbacks.push((_dt, elapsed) => {
      // Keplerian orbit with periapsis acceleration
      const a = 1.9;
      const b = 1.35;
      const ang = elapsed * 1.5;
      const sx = Math.cos(ang) * a;
      const sz = Math.sin(ang) * b;
      const sy = -0.15 + (Math.hypot(sx, sz) / a) * 0.35;
      satMesh.position.set(sx, sy, sz);

      gravArrow.position.set(sx * 0.75, sy, sz * 0.75);
      gravArrow.lookAt(0, -0.15, 0);
    });
  }

  // =========================================================================
  // 21. ASTRONOMY — KERR ROTATING BLACK HOLE & ACCRETION DISK
  // =========================================================================
  else if (sceneType === 'astro_black_hole') {
    const ehG = createPartGroup('event_horizon');
    const accG = createPartGroup('accretion_disk');
    const phG = createPartGroup('photon_sphere');
    const jetG = createPartGroup('relativistic_jets');

    // Pitch Black Event Horizon
    const ehMat = trackMat(new THREE.MeshBasicMaterial({ color: '#000000' }));
    addPartMesh(ehG, 'event_horizon', trackGeo(new THREE.SphereGeometry(0.85, 32, 24)), ehMat);

    // Relativistic Accretion Disk (Doppler-beamed gradient)
    const diskTex = trackTex(
      makeCanvasTex(256, 256, (ctx, w, h) => {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 45, w * 0.5, h * 0.5, 128);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.18, '#38bdf8');
        grad.addColorStop(0.45, '#f97316');
        grad.addColorStop(0.85, '#dc2626');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      })
    );
    const diskMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: diskTex,
        roughness: 0.2,
        emissive: '#f97316',
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      })
    );
    const diskMesh = addPartMesh(accG, 'accretion_disk', trackGeo(new THREE.RingGeometry(0.95, 2.9, 48)), diskMat, [0, 0, 0], [Math.PI * 0.45, 0, 0]);

    // Photon Sphere Einstein Halo Ring
    const phMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 1.6, roughness: 0.2 })
    );
    addPartMesh(phG, 'photon_sphere', trackGeo(new THREE.TorusGeometry(1.28, 0.035, 12, 48)), phMat, [0, 0, 0], [Math.PI * 0.45, 0, 0]);

    // Collimated Relativistic Plasma Jets (North & South poles)
    const jetMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#9333ea', emissiveIntensity: 1.8, transparent: true, opacity: 0.75 })
    );
    [1, -1].forEach((dir) => {
      addPartMesh(
        jetG,
        'relativistic_jets',
        trackGeo(new THREE.ConeGeometry(0.42, 3.4, 16, 1, true)),
        jetMat,
        [0, dir * 1.9, 0],
        [dir === 1 ? 0 : Math.PI, 0, 0]
      );
    });

    animCallbacks.push((_dt, elapsed) => {
      diskMesh.rotation.z = elapsed * 1.2;
    });
  }

  // =========================================================================
  // 22. ASTRONOMY — STELLAR ANATOMY & NUCLEAR FUSION CORE
  // =========================================================================
  else if (sceneType === 'astro_star') {
    const coreG = createPartGroup('fusion_core');
    const radG = createPartGroup('radiative_zone');
    const convG = createPartGroup('convective_cells');
    const flareG = createPartGroup('photosphere_flares');

    // Superheated Fusion Core
    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fef08a', emissiveIntensity: 2.2, roughness: 0.2 })
    );
    addPartMesh(coreG, 'fusion_core', trackGeo(new THREE.SphereGeometry(0.75, 24, 18)), coreMat);

    // Radiative Diffusion Shell
    const radMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#f59e0b', roughness: 0.3, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    addPartMesh(radG, 'radiative_zone', trackGeo(new THREE.SphereGeometry(1.35, 28, 20, 0, Math.PI * 1.6)), radMat);

    // Convective Granulation Outer Shell (opens/fades to reveal radiative & fusion core)
    const convMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.5, transparent: true, opacity: 1, side: THREE.DoubleSide })
    );
    const convShell = addPartMesh(convG, 'convective_cells', trackGeo(new THREE.SphereGeometry(1.95, 32, 24, 0, Math.PI * 1.6)), convMat);

    registerOpenable(['fusion_core', 'radiative_zone', 'convective_cells', 'photosphere_flares'], (openAmt) => {
      convMat.opacity = 1 - openAmt * 0.65;
      radMat.opacity = 0.65 * (1 - openAmt * 0.5);
      convShell.position.x = -openAmt * 0.45;
    });

    // Magnetic Coronal Prominence Loops
    const loopMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.5 })
    );
    for (let l = 0; l < 4; l++) {
      const lang = (l / 4) * Math.PI * 2;
      const loop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.55, 0.05, 8, 20, Math.PI * 0.85)), loopMat);
      loop.position.set(Math.cos(lang) * 1.85, 0.35 + (l % 2) * 0.45, Math.sin(lang) * 1.85);
      loop.lookAt(0, 0, 0);
      loop.userData = { partId: 'photosphere_flares' };
      flareG.add(loop);
      interactiveMeshes.push(loop);
    }

    animCallbacks.push((_dt, elapsed) => {
      coreMat.emissiveIntensity = 2.0 + Math.sin(elapsed * 5.0) * 0.4;
    });
  }

  // =========================================================================
  // 23. EARTH SCIENCE — ATMOSPHERIC HYDROLOGIC WATER CYCLE
  // =========================================================================
  else if (sceneType === 'earth_water_cycle') {
    const ocG = createPartGroup('ocean_evaporation');
    const cldG = createPartGroup('cloud_condensation');
    const rainG = createPartGroup('orographic_precipitation');
    const rivG = createPartGroup('surface_runoff_river');
    const aqG = createPartGroup('groundwater_aquifer');

    // Ocean Basin
    const oceanMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#0284c7', roughness: 0.15, transparent: true, opacity: 0.85 })
    );
    addPartMesh(ocG, 'ocean_evaporation', trackGeo(new THREE.BoxGeometry(2.4, 0.6, 3.2)), oceanMat, [-1.7, -0.4, 0]);

    // Rising Evaporation Vapor Spheres
    const vapMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#7dd3fc', emissiveIntensity: 0.8, transparent: true, opacity: 0.65 })
    );
    const vaporMeshes: THREE.Mesh[] = [];
    for (let vp = 0; vp < 6; vp++) {
      const v = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 8, 8)), vapMat);
      ocG.add(v);
      vaporMeshes.push(v);
    }

    // Cumulus Clouds
    const cldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }));
    [-0.8, 0.4].forEach((cx, idx) => {
      const cMesh = addPartMesh(cldG, 'cloud_condensation', trackGeo(new THREE.DodecahedronGeometry(0.55, 1)), cldMat, [cx, 2.1 + (idx % 2) * 0.2, 0.1]);
      cMesh.scale.set(1.4, 0.65, 0.9);
    });

    // Mountain Range & Rain Shadow
    const mntMat = trackMat(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.8 }));
    addPartMesh(rainG, 'orographic_precipitation', trackGeo(new THREE.ConeGeometry(1.6, 2.2, 5)), mntMat, [1.1, 0.5, 0]);

    // Falling Raindrops
    const rainMat = trackMat(new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 1.2 }));
    const rainMeshes: THREE.Mesh[] = [];
    for (let r = 0; r < 6; r++) {
      const rm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6)), rainMat);
      rainG.add(rm);
      rainMeshes.push(rm);
    }

    // Runoff River Ribbon
    const rivCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.1, 0.8, 0),
      new THREE.Vector3(0.4, 0.2, 0.4),
      new THREE.Vector3(-0.5, 0.05, 0.2),
      new THREE.Vector3(-1.0, -0.1, 0),
    ]);
    const rivMat = trackMat(new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.4 }));
    addPartMesh(rivG, 'surface_runoff_river', trackGeo(new THREE.TubeGeometry(rivCurve, 20, 0.09, 8, false)), rivMat);

    // Subterranean Aquifer Strata
    const aqMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 }));
    addPartMesh(aqG, 'groundwater_aquifer', trackGeo(new THREE.BoxGeometry(2.4, 0.8, 3.2)), aqMat, [0.8, -0.9, 0]);

    animCallbacks.push((_dt, elapsed) => {
      vaporMeshes.forEach((v, idx) => {
        const phase = ((elapsed * 0.6 + idx * 0.3) % 1.5) / 1.5;
        v.position.set(-1.7 + (idx % 3) * 0.4 - 0.4, -0.1 + phase * 1.9, (idx % 2) * 0.6 - 0.3);
      });
      rainMeshes.forEach((rm, idx) => {
        const phase = ((elapsed * 1.8 + idx * 0.25) % 1.0);
        rm.position.set(0.6 + (idx % 3) * 0.35, 1.6 - phase * 1.4, (idx % 2) * 0.4 - 0.2);
      });
    });
  }

  // =========================================================================
  // 24. MATHEMATICS — 3D SURFACE CALCULUS
  // =========================================================================
  else if (sceneType === 'math_surfaces') {
    const surfG = createPartGroup('surface_mesh');
    const tanG = createPartGroup('tangent_plane');
    const gradG = createPartGroup('gradient_vector');
    const normG = createPartGroup('normal_vector');

    // Generate Parametric Hyperbolic Saddle Surface: z = 0.5 * (x^2 - y^2)
    const size = 3.2;
    const segments = 24;
    const planeGeo = trackGeo(new THREE.PlaneGeometry(size, size, segments, segments));
    const posAttr = planeGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      // z = 0.35 * (x^2 - y^2)
      const z = 0.32 * (x * x - y * y);
      posAttr.setZ(i, z);
    }
    planeGeo.computeVertexNormals();

    const surfMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: '#6366f1', roughness: 0.25, side: THREE.DoubleSide })
    );
    const surfMesh = addPartMesh(surfG, 'surface_mesh', planeGeo, surfMat, [0, 0, 0], [-Math.PI * 0.5, 0, 0]);

    // Tangent Plane at (x0, y0)
    const tanPlane = addPartMesh(
      tanG,
      'tangent_plane',
      trackGeo(new THREE.PlaneGeometry(1.4, 1.4)),
      trackMat(new THREE.MeshPhysicalMaterial({ color: '#38bdf8', roughness: 0.2, transparent: true, opacity: 0.55, side: THREE.DoubleSide })),
      [0.6, 0.4, 0.6],
      [-Math.PI * 0.5, 0, 0]
    );

    // Gradient Vector Arrow (green) & Normal Vector (pink)
    const gradArrow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.8 }))
    );
    gradArrow.userData = { partId: 'gradient_vector' };
    gradG.add(gradArrow);
    interactiveMeshes.push(gradArrow);

    const normArrow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#db2777', emissiveIntensity: 0.8 }))
    );
    normArrow.userData = { partId: 'normal_vector' };
    normG.add(normArrow);
    interactiveMeshes.push(normArrow);

    animCallbacks.push((_dt, elapsed) => {
      const x0 = Math.cos(elapsed * 0.6) * 0.7;
      const y0 = Math.sin(elapsed * 0.6) * 0.7;
      const z0 = 0.32 * (x0 * x0 - y0 * y0);
      tanPlane.position.set(x0, z0 + 0.05, y0);

      gradArrow.position.set(x0, z0 + 0.1, y0);
      gradArrow.rotation.set(0, -elapsed * 0.6, Math.PI * 0.5);

      normArrow.position.set(x0, z0 + 0.5, y0);
    });
  }

  return {
    rootGroup,
    explodableParts,
    interactiveMeshes,
    setInsidePart: (partId: string | null) => {
      activeInsidePartId = partId;
    },
    update: (dt, elapsed) => {
      const targetOpen = activeInsidePartId ? 1 : 0;
      smoothOpenProgress = THREE.MathUtils.damp(smoothOpenProgress, targetOpen, 7.5, dt);
      for (let i = 0; i < openableHandlers.length; i++) {
        const h = openableHandlers[i];
        const matches =
          activeInsidePartId === '__zoom__' ||
          (activeInsidePartId !== null && h.partIds.includes(activeInsidePartId));
        h.apply(matches ? smoothOpenProgress : 0);
      }
      animCallbacks.forEach((cb) => cb(dt, elapsed));
    },
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      disposablesTex.forEach((t) => t.dispose());
    },
  };
}

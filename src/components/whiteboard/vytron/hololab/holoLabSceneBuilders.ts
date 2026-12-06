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
    animCallbacks.push((_dt, elapsed) => {
      const beat = 1 + Math.pow(Math.max(0, Math.sin(elapsed * 4.2)), 6) * 0.045;
      rvG.scale.setScalar(beat);
      lvG.scale.setScalar(beat);
      const t = (elapsed * 0.35) % 1;
      aortaCurve.getPoint(t, pulseSphere.position);
    });
  }

  // ===========================================================================
  // 2. BIOLOGY — EUKARYOTIC CELL
  // ===========================================================================
  else if (sceneType === 'bio_cell') {
    const memG = createPartGroup('plasma_membrane');
    const memMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.25,
        metalness: 0.05,
        transmission: 0.35,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    // Cutaway bowl hemisphere + cytosol floor disc
    addPartMesh(
      memG,
      'plasma_membrane',
      trackGeo(new THREE.SphereGeometry(2.55, 36, 24, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)),
      memMat
    );
    const cytoMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0f2942', roughness: 0.75, transparent: true, opacity: 0.65 })
    );
    addPartMesh(memG, 'plasma_membrane', trackGeo(new THREE.CylinderGeometry(2.5, 2.42, 0.14, 36)), cytoMat, [0, 0.24, 0]);

    // Nucleus + glowing Nucleolus
    const nucG = createPartGroup('nucleus');
    const nucMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#7e22ce', roughness: 0.4, side: THREE.DoubleSide })
    );
    const nucleolusMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f0abfc', emissive: '#d946ef', emissiveIntensity: 0.65, roughness: 0.3 })
    );
    addPartMesh(
      nucG,
      'nucleus',
      trackGeo(new THREE.SphereGeometry(0.86, 28, 22, 0, Math.PI * 1.65)),
      nucMat,
      [0, 0.55, 0]
    );
    addPartMesh(nucG, 'nucleus', trackGeo(new THREE.SphereGeometry(0.32, 20, 16)), nucleolusMat, [0, 0.55, 0]);

    // Mitochondria (2 pill capsules with cristae baffles)
    const mitoG = createPartGroup('mitochondrion');
    const mitoMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.35, emissive: '#9a3412', emissiveIntensity: 0.2 })
    );
    const cristaeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#fdba74', roughness: 0.45 }));
    [
      [1.45, 0.48, 0.85, 0.4],
      [1.25, 0.42, -1.1, -0.75],
    ].forEach(([mx, my, mz, rot]) => {
      addPartMesh(mitoG, 'mitochondrion', trackGeo(new THREE.CapsuleGeometry(0.28, 0.68, 12, 18)), mitoMat, [mx, my, mz], [Math.PI * 0.5, rot, 0.2]);
      for (let k = -1; k <= 1; k++) {
        addPartMesh(
          mitoG,
          'mitochondrion',
          trackGeo(new THREE.TorusGeometry(0.24, 0.04, 8, 16)),
          cristaeMat,
          [mx + k * 0.16, my + 0.14, mz],
          [Math.PI * 0.4, rot, 0]
        );
      }
    });

    // Rough ER folded sheets
    const erG = createPartGroup('endoplasmic_reticulum');
    const erMat = trackMat(new THREE.MeshStandardMaterial({ color: '#14b8a6', roughness: 0.42, metalness: 0.08 }));
    for (let r = 0; r < 4; r++) {
      const radius = 1.12 + r * 0.19;
      addPartMesh(
        erG,
        'endoplasmic_reticulum',
        trackGeo(new THREE.TorusGeometry(radius, 0.075, 10, 26, Math.PI * 0.88)),
        erMat,
        [-0.1, 0.42 + (r % 2) * 0.12, 0],
        [Math.PI * 0.5, 0, Math.PI * 0.58 + r * 0.08]
      );
    }

    // Golgi Apparatus curved cisternae stack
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
    // Budding vesicles
    const vesSphere = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.09, 12, 10)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#eab308', emissiveIntensity: 0.5 }))
    );
    golG.add(vesSphere);
    animCallbacks.push((_dt, elapsed) => {
      vesSphere.position.set(-1.35 + Math.sin(elapsed * 1.8) * 0.35, 0.55 + Math.cos(elapsed * 2.2) * 0.08, -1.25 + Math.cos(elapsed * 1.4) * 0.25);
    });
  }

  // ===========================================================================
  // 3. BIOLOGY — PLANT ROOT, STEM & LEAF VASCULAR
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

    // Xylem upward water conduits
    const xylG = createPartGroup('xylem_vessels');
    const xylMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.3, emissive: '#0284c7', emissiveIntensity: 0.2 })
    );
    [
      [-0.14, 0],
      [0.12, -0.14],
      [0.04, 0.14],
    ].forEach(([xx, xz]) => {
      addPartMesh(xylG, 'xylem_vessels', trackGeo(new THREE.CylinderGeometry(0.085, 0.095, 2.8, 12)), xylMat, [xx, 0.85, xz]);
    });

    // Phloem sugar conduits (outer ring bundles)
    const phlG = createPartGroup('phloem_tubes');
    const phlMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, emissive: '#b45309', emissiveIntensity: 0.18 })
    );
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      addPartMesh(phlG, 'phloem_tubes', trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 2.7, 10)), phlMat, [Math.cos(a) * 0.34, 0.85, Math.sin(a) * 0.34]);
    }

    // Leaf Canopy + Stomatal undersides
    const leafG = createPartGroup('leaf_canopy');
    const leafMat = trackMat(new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.42, side: THREE.DoubleSide }));
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    leafShape.quadraticCurveTo(0.85, 0.55, 1.85, 0.1);
    leafShape.quadraticCurveTo(0.85, -0.5, 0, 0);
    const leafGeo = trackGeo(new THREE.ExtrudeGeometry(leafShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 }));
    [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang, idx) => {
      addPartMesh(leafG, 'leaf_canopy', leafGeo, leafMat, [0, 1.85 + idx * 0.18, 0], [0.22, ang, -0.15]);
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
    addPartMesh(
      cOuter,
      ids[1],
      trackGeo(new THREE.SphereGeometry(1.18, 28, 22, 0, Math.PI * 1.5)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.35, roughness: 0.35, side: THREE.DoubleSide }))
    );

    const mantleG = createPartGroup(ids[2]);
    addPartMesh(
      mantleG,
      ids[2],
      trackGeo(new THREE.SphereGeometry(1.92, 30, 24, 0, Math.PI * 1.5)),
      trackMat(new THREE.MeshStandardMaterial({ color: isEarth ? '#dc2626' : '#b91c1c', roughness: 0.58, side: THREE.DoubleSide }))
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
    addPartMesh(
      crustG,
      ids[3],
      trackGeo(new THREE.SphereGeometry(2.15, 32, 24, 0, Math.PI * 1.5)),
      trackMat(new THREE.MeshStandardMaterial({ map: surfTex, roughness: 0.55, side: THREE.DoubleSide }))
    );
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

  return {
    rootGroup,
    explodableParts,
    interactiveMeshes,
    update: (dt, elapsed) => {
      animCallbacks.forEach((cb) => cb(dt, elapsed));
    },
    dispose: () => {
      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      disposablesTex.forEach((t) => t.dispose());
    },
  };
}

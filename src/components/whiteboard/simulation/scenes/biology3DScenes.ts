/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Three.js Scene Builders for ALL 10 Biology Simulations
 */

import * as THREE from 'three';
import {
  type BuiltSim3DScene,
  createFloorGrid,
  createLabelSprite,
  createRodBetween,
  positionRodBetween,
} from './sceneTypes';

export const BIOLOGY_SIM_IDS = [
  'human-heart',
  'respiratory-system',
  'digestive-system',
  'nervous-system',
  'human-brain',
  'cell-organelles',
  'cell-division',
  'photosynthesis',
  'skeletal-muscular',
  'dna-replication',
] as const;

export function buildBiology3DScene(simId: string): BuiltSim3DScene | null {
  switch (simId) {
    case 'human-heart': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const heartGroup = new THREE.Group();
      heartGroup.position.y = 3.2;

      const oxyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.25, roughness: 0.35 });
      const deoxyMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1e3a8a, emissiveIntensity: 0.25, roughness: 0.35 });

      const leftVentricle = new THREE.Mesh(new THREE.SphereGeometry(1.35, 24, 24), oxyMat);
      leftVentricle.scale.set(0.95, 1.3, 0.9);
      leftVentricle.position.set(0.7, -0.45, 0);

      const rightVentricle = new THREE.Mesh(new THREE.SphereGeometry(1.18, 24, 24), deoxyMat);
      rightVentricle.scale.set(0.9, 1.25, 0.85);
      rightVentricle.position.set(-0.7, -0.35, 0.15);

      const leftAtrium = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 20), oxyMat);
      leftAtrium.position.set(0.75, 1.0, -0.1);

      const rightAtrium = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 20), deoxyMat);
      rightAtrium.position.set(-0.78, 1.0, 0.1);

      const aorta = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.26, 12, 24, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.35 })
      );
      aorta.position.set(0.1, 1.55, 0);

      const venaCava = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.6, 12), deoxyMat);
      venaCava.position.set(-1.1, 1.9, 0.1);

      heartGroup.add(leftVentricle, rightVentricle, leftAtrium, rightAtrium, aorta, venaCava);
      root.add(heartGroup);

      // Circulating blood cells
      const bloodCells: THREE.Mesh[] = [];
      for (let i = 0; i < 18; i++) {
        const isOxy = i % 2 === 0;
        const c = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          isOxy ? oxyMat : deoxyMat
        );
        bloodCells.push(c);
        root.add(c);
      }

      const lbl = createLabelSprite('4-Chamber Heart', '#4c0519', '#fda4af');
      lbl.position.set(0, 6.2, 0);
      root.add(lbl);

      return {
        root,
        defaultCameraPos: [0, 4.2, 9.2],
        defaultTarget: [0, 3.2, 0],
        update: ({ visualState, elapsedSec }) => {
          const phase = Number(visualState.phase ?? 0);
          const strokeMul = Number(visualState.strokeVolMl ?? 70) / 70;
          const atrialPulse = 1 + 0.12 * Math.exp(-Math.pow((phase - 0.1) / 0.08, 2));
          const ventPulse = 1 - 0.16 * strokeMul * Math.exp(-Math.pow((phase - 0.28) / 0.12, 2));
          leftAtrium.scale.setScalar(atrialPulse);
          rightAtrium.scale.setScalar(atrialPulse);
          leftVentricle.scale.set(0.95 * ventPulse, 1.3 * ventPulse, 0.9 * ventPulse);
          rightVentricle.scale.set(0.9 * ventPulse, 1.25 * ventPulse, 0.85 * ventPulse);
          heartGroup.rotation.y = Math.sin(elapsedSec * 0.45) * 0.25;

          const speed = Math.max(0.6, Number(visualState.bpm ?? 72) / 72);
          for (let i = 0; i < bloodCells.length; i++) {
            const ang = (i / bloodCells.length) * Math.PI * 2 + elapsedSec * speed * 1.4;
            const rad = 2.6 + (i % 2) * 0.65;
            bloodCells[i].position.set(
              Math.cos(ang) * rad,
              3.2 + Math.sin(ang * 2) * 1.25,
              Math.sin(ang) * rad * 0.65
            );
          }
        },
      };
    }

    case 'respiratory-system': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const trachea = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 2.8, 16),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
      );
      trachea.position.set(0, 5.2, 0);
      root.add(trachea);

      const bronchusL = createRodBetween(0.18, 0xcbd5e1);
      const bronchusR = createRodBetween(0.18, 0xcbd5e1);
      positionRodBetween(bronchusL, 0, 4.1, 0, -1.4, 3.2, 0);
      positionRodBetween(bronchusR, 0, 4.1, 0, 1.4, 3.2, 0);
      root.add(bronchusL, bronchusR);

      const lungMat = new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0x9d174d,
        emissiveIntensity: 0.18,
        roughness: 0.4,
        transparent: true,
        opacity: 0.86,
      });
      const leftLung = new THREE.Mesh(new THREE.SphereGeometry(1.35, 24, 24), lungMat);
      leftLung.position.set(-1.55, 2.7, 0);
      const rightLung = new THREE.Mesh(new THREE.SphereGeometry(1.42, 24, 24), lungMat);
      rightLung.position.set(1.55, 2.7, 0);
      root.add(leftLung, rightLung);

      const diaphragm = new THREE.Mesh(
        new THREE.SphereGeometry(2.8, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, side: THREE.DoubleSide })
      );
      diaphragm.position.set(0, 0.8, 0);
      root.add(diaphragm);

      return {
        root,
        defaultCameraPos: [0, 3.8, 9.2],
        defaultTarget: [0, 3.0, 0],
        update: ({ visualState }) => {
          const bp = Number(visualState.breathPhase ?? 0.5);
          const tidalFactor = Number(visualState.tidalMl ?? 500) / 500;
          const expand = 0.85 + bp * 0.34 * Math.min(1.8, tidalFactor);
          leftLung.scale.set(expand * 0.9, expand * 1.25, expand * 0.8);
          rightLung.scale.set(expand * 0.95, expand * 1.25, expand * 0.82);
          diaphragm.position.y = 0.95 - bp * 0.48;
        },
      };
    }

    case 'digestive-system': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const pts = [
        new THREE.Vector3(0, 6.2, 0),
        new THREE.Vector3(0, 4.4, 0.2),
        new THREE.Vector3(0.95, 3.5, 0.4),
        new THREE.Vector3(-0.7, 2.7, -0.3),
        new THREE.Vector3(0.8, 2.1, 0.4),
        new THREE.Vector3(-0.85, 1.5, 0.2),
        new THREE.Vector3(0.7, 0.9, -0.2),
        new THREE.Vector3(0, 0.3, 0),
      ];
      const tractCurve = new THREE.CatmullRomCurve3(pts);
      const tractMesh = new THREE.Mesh(
        new THREE.TubeGeometry(tractCurve, 64, 0.34, 14, false),
        new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.45, transparent: true, opacity: 0.68 })
      );
      root.add(tractMesh);

      const stomach = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 20, 20),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.25, transparent: true, opacity: 0.72 })
      );
      stomach.scale.set(1.2, 0.9, 0.85);
      stomach.position.set(0.9, 3.5, 0.35);
      root.add(stomach);

      const bolus = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 18, 18),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 })
      );
      root.add(bolus);

      return {
        root,
        defaultCameraPos: [0, 3.8, 9.4],
        defaultTarget: [0, 3.1, 0],
        update: ({ visualState }) => {
          const prog = Math.max(0, Math.min(1, Number(visualState.progressMin ?? 60) / 240));
          const pos = tractCurve.getPointAt(prog);
          bolus.position.copy(pos);
        },
      };
    }

    case 'nervous-system': {
      const root = new THREE.Group();
      root.add(createFloorGrid(24, 24));

      // Neuron Soma
      const soma = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.15, 2),
        new THREE.MeshStandardMaterial({ color: 0x818cf8, emissive: 0x4f46e5, emissiveIntensity: 0.35, roughness: 0.35 })
      );
      soma.position.set(-7.5, 2.2, 0);
      root.add(soma);

      // Branching Dendrites
      const dendriteEnds = [
        [-9.8, 3.6, 0.8], [-9.6, 1.1, 1.1], [-9.5, 3.4, -1.2], [-9.2, 0.9, -1.0], [-8.8, 4.1, 0],
      ];
      for (const end of dendriteEnds) {
        const d = createRodBetween(0.08, 0xa5b4fc);
        positionRodBetween(d, -7.5, 2.2, 0, end[0], end[1], end[2]);
        root.add(d);
      }

      // Axon shaft
      const axon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 14.5, 16),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
      );
      axon.rotation.z = Math.PI / 2;
      axon.position.set(0.5, 2.2, 0);
      root.add(axon);

      // Myelin Sheaths
      const sheaths: THREE.Mesh[] = [];
      const sheathMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.35, transparent: true, opacity: 0.85 });
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.4, 8, 16), sheathMat);
        s.rotation.z = Math.PI / 2;
        s.position.set(-4.5 + i * 2.5, 2.2, 0);
        sheaths.push(s);
        root.add(s);
      }

      // Action potential glowing ring
      const pulseRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.65, 0.14, 12, 24),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.9 })
      );
      pulseRing.rotation.y = Math.PI / 2;
      root.add(pulseRing);

      return {
        root,
        defaultCameraPos: [0, 5.2, 13.5],
        defaultTarget: [-0.5, 2.2, 0],
        update: ({ visualState }) => {
          const myelinated = Boolean(visualState.myelinated ?? true);
          sheaths.forEach((s) => { s.visible = myelinated; });
          const fired = Boolean(visualState.fired ?? true);
          pulseRing.visible = fired;
          const pct = Number(visualState.axonPosPct ?? 0) / 100;
          pulseRing.position.set(-6.4 + pct * 14.0, 2.2, 0);
        },
      };
    }

    case 'human-brain': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const brainGroup = new THREE.Group();
      brainGroup.position.y = 3.2;

      const lobes: Record<string, THREE.Mesh> = {};
      const makeLobe = (key: string, color: number, pos: [number, number, number], scale: [number, number, number]) => {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(1, 24, 24),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.12, roughness: 0.45 })
        );
        m.position.set(...pos);
        m.scale.set(...scale);
        lobes[key] = m;
        brainGroup.add(m);
      };

      makeLobe('frontal', 0x38bdf8, [0, 0.45, 1.15], [1.45, 1.15, 1.2]);
      makeLobe('parietal', 0xa855f7, [0, 1.05, -0.35], [1.42, 0.95, 1.15]);
      makeLobe('temporal', 0xf59e0b, [0, -0.25, 0.1], [1.65, 0.72, 1.1]);
      makeLobe('occipital', 0x10b981, [0, 0.25, -1.55], [1.25, 0.85, 0.85]);
      makeLobe('cerebellum', 0xf43f5e, [0, -0.95, -1.2], [1.2, 0.65, 0.7]);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.26, 1.5, 14),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
      );
      stem.position.set(0, -1.55, -0.45);
      brainGroup.add(stem);
      root.add(brainGroup);

      return {
        root,
        defaultCameraPos: [5.5, 4.8, 7.2],
        defaultTarget: [0, 3.0, 0],
        update: ({ visualState, elapsedSec }) => {
          const active = String(visualState.activeLobe ?? 'frontal');
          const load = Number(visualState.taskLoad ?? 65) / 100;
          const hz = Number(visualState.meta?.hz ?? 18);
          brainGroup.rotation.y = elapsedSec * 0.28;
          Object.entries(lobes).forEach(([k, mesh]) => {
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (k === active) {
              const pulse = 0.45 + 0.4 * load * (0.5 + 0.5 * Math.sin(elapsedSec * hz * 0.4));
              mat.emissiveIntensity = pulse;
            } else {
              mat.emissiveIntensity = 0.08;
            }
          });
        },
      };
    }

    case 'cell-organelles': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const cellGroup = new THREE.Group();
      cellGroup.position.y = 3.0;

      const animalWall = new THREE.Mesh(
        new THREE.SphereGeometry(3.2, 28, 28),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, roughness: 0.2, depthWrite: false })
      );
      const plantWall = new THREE.Mesh(
        new THREE.CylinderGeometry(3.35, 3.35, 2.2, 6),
        new THREE.MeshStandardMaterial({ color: 0x10b981, transparent: true, opacity: 0.22, wireframe: false, roughness: 0.4, depthWrite: false })
      );
      cellGroup.add(animalWall, plantWall);

      const organelles: Record<string, THREE.Object3D> = {};
      const nucleus = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x6366f1, emissive: 0x4338ca, emissiveIntensity: 0.3 })
      );
      organelles.nucleus = nucleus;
      cellGroup.add(nucleus);

      const mito = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.4, 0.95, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.3 })
      );
      mito.position.set(1.75, 0.35, 0.7);
      mito.rotation.z = 0.6;
      organelles.mitochondria = mito;
      cellGroup.add(mito);

      const golgi = new THREE.Mesh(
        new THREE.TorusGeometry(0.65, 0.16, 12, 20, Math.PI * 1.3),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.25 })
      );
      golgi.position.set(-1.65, -0.35, 0.8);
      organelles.golgi = golgi;
      cellGroup.add(golgi);

      const riboGrp = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const rb = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 })
        );
        rb.position.set(Math.cos(i) * 1.4, Math.sin(i * 1.7) * 1.2, Math.sin(i) * 1.2);
        riboGrp.add(rb);
      }
      organelles.ribosome = riboGrp;
      cellGroup.add(riboGrp);

      const chloroplast = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.45, 0.85, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.35 })
      );
      chloroplast.position.set(-1.55, 0.85, -0.9);
      chloroplast.rotation.x = 0.7;
      organelles.chloroplast = chloroplast;
      cellGroup.add(chloroplast);

      root.add(cellGroup);

      return {
        root,
        defaultCameraPos: [0, 4.8, 10.2],
        defaultTarget: [0, 3.0, 0],
        update: ({ visualState, elapsedSec }) => {
          const isPlant = visualState.cellType === 'plant';
          animalWall.visible = !isPlant;
          plantWall.visible = isPlant;
          chloroplast.visible = isPlant;
          cellGroup.rotation.y = elapsedSec * 0.22;

          const focus = String(visualState.focusOrganelle ?? 'mitochondria');
          Object.entries(organelles).forEach(([key, obj]) => {
            const pulse = key === focus ? 1 + 0.16 * Math.sin(elapsedSec * 5) : 1;
            obj.scale.setScalar(pulse);
          });
        },
      };
    }

    case 'cell-division': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const cells: THREE.Mesh[] = [];
      const nuclei: THREE.Mesh[] = [];
      const cellMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25, roughness: 0.2, depthWrite: false });
      const nucMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.4 });
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(new THREE.SphereGeometry(1.5, 24, 24), cellMat);
        const n = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16), nucMat);
        cells.push(c);
        nuclei.push(n);
        root.add(c, n);
      }

      return {
        root,
        defaultCameraPos: [0, 5.2, 10.5],
        defaultTarget: [0, 2.5, 0],
        update: ({ visualState }) => {
          const mode = String(visualState.mode ?? 'mitosis');
          const count = Math.max(1, Math.min(4, Number(visualState.daughterCells ?? 1)));
          const phaseIdx = Number(visualState.phaseIdx ?? 0);
          const sep = count === 1 ? Math.min(1.1, phaseIdx * 0.35) : count === 2 ? 2.2 : 2.6;

          for (let i = 0; i < 4; i++) {
            const active = i < count || (count === 1 && i < 2);
            cells[i].visible = active;
            nuclei[i].visible = active;
            if (!active) continue;

            if (count === 1) {
              const x = i === 0 ? -sep * 0.45 : sep * 0.45;
              cells[i].position.set(x, 2.5, 0);
              cells[i].scale.setScalar(1.1);
              nuclei[i].position.set(x * 1.4, 2.5, 0);
            } else if (count === 2 || mode === 'mitosis') {
              const x = i === 0 ? -sep : sep;
              cells[i].position.set(x, 2.5, 0);
              cells[i].scale.setScalar(0.95);
              nuclei[i].position.set(x, 2.5, 0);
            } else {
              const ang = (i / 4) * Math.PI * 2;
              cells[i].position.set(Math.cos(ang) * sep, 2.5, Math.sin(ang) * sep);
              cells[i].scale.setScalar(0.75);
              nuclei[i].position.set(Math.cos(ang) * sep, 2.5, Math.sin(ang) * sep);
            }
          }
        },
      };
    }

    case 'photosynthesis': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      // Leaf / Chloroplast tray
      const leaf = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.2, 0.45, 24),
        new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.6 })
      );
      leaf.position.y = 0.25;
      root.add(leaf);

      // Grana thylakoid stacks
      for (let i = -1; i <= 1; i++) {
        for (let s = 0; s < 4; s++) {
          const disc = new THREE.Mesh(
            new THREE.CylinderGeometry(0.85, 0.85, 0.22, 18),
            new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x065f46, emissiveIntensity: 0.3 })
          );
          disc.position.set(i * 2.1, 0.65 + s * 0.3, (i % 2) * 0.8);
          root.add(disc);
        }
      }

      // Glowing Sun Orb
      const sunMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.85 });
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 20), sunMat);
      sun.position.set(-4.2, 6.2, -2.0);
      root.add(sun);

      // Rising O2 & Glucose bubbles
      const bubbles: THREE.Mesh[] = [];
      const bMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55 });
      for (let i = 0; i < 16; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), bMat);
        bubbles.push(b);
        root.add(b);
      }

      return {
        root,
        defaultCameraPos: [0, 5.8, 11.2],
        defaultTarget: [0, 2.2, 0],
        update: ({ visualState, elapsedSec }) => {
          const light = Number(visualState.lightIntensity ?? 75) / 100;
          const rate = Math.max(5, Number(visualState.rate ?? 50)) / 50;
          sun.scale.setScalar(0.65 + light * 0.65);
          sunMat.emissiveIntensity = 0.2 + light * 1.1;

          for (let i = 0; i < bubbles.length; i++) {
            const yProg = ((elapsedSec * 0.45 * rate + i / bubbles.length) % 1);
            const ang = i * 1.7;
            bubbles[i].position.set(
              Math.cos(ang) * 2.2,
              0.9 + yProg * 4.8,
              Math.sin(ang) * 1.8
            );
            bubbles[i].scale.setScalar(0.6 + (1 - yProg) * 0.5);
          }
        },
      };
    }

    case 'skeletal-muscular': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      // Shoulder anchor & vertical Humerus bone
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
      shoulder.position.set(-2.5, 5.2, 0);
      const humerus = createRodBetween(0.28, 0xf1f5f9);
      positionRodBetween(humerus, -2.5, 5.2, 0, -2.5, 1.5, 0);
      const elbow = shoulder.clone();
      elbow.position.set(-2.5, 1.5, 0);
      root.add(shoulder, humerus, elbow);

      // Pivoting Forearm + Dumbbell
      const forearmPivot = new THREE.Group();
      forearmPivot.position.set(-2.5, 1.5, 0);
      const radiusUlna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.26, 3.6, 14),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
      );
      radiusUlna.rotation.z = -Math.PI / 2;
      radiusUlna.position.x = 1.8;
      forearmPivot.add(radiusUlna);

      const dumbbell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 1.4, 18),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.3 })
      );
      dumbbell.rotation.x = Math.PI / 2;
      dumbbell.position.set(3.6, 0, 0);
      forearmPivot.add(dumbbell);
      root.add(forearmPivot);

      // Bicep muscle belly
      const bicep = createRodBetween(0.35, 0xf43f5e);
      root.add(bicep);

      return {
        root,
        defaultCameraPos: [0, 4.2, 10.2],
        defaultTarget: [-0.8, 2.8, 0],
        update: ({ visualState }) => {
          const deg = Math.max(15, Math.min(155, Number(visualState.flexAngleDeg ?? 90)));
          const mass = Math.max(1, Number(visualState.dumbbellKg ?? 8));
          const rad = ((90 - deg) * Math.PI) / 180;
          forearmPivot.rotation.z = rad;
          dumbbell.scale.setScalar(0.65 + Math.min(0.85, mass * 0.03));

          const insertX = -2.5 + Math.cos(rad) * 1.1;
          const insertY = 1.5 + Math.sin(rad) * 1.1;
          positionRodBetween(bicep, -2.15, 4.8, 0.15, insertX, insertY, 0.15);
          const bulge = 1 + ((155 - deg) / 140) * 0.55;
          bicep.scale.x = bulge;
          bicep.scale.z = bulge;
        },
      };
    }

    case 'dna-replication': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const dnaGroup = new THREE.Group();
      dnaGroup.position.y = 0.8;
      const baseColors: Record<string, number> = { A: 0x38bdf8, T: 0xf43f5e, G: 0x10b981, C: 0xf59e0b };
      const pairCount = 12;
      const nodesL: THREE.Mesh[] = [];
      const nodesR: THREE.Mesh[] = [];
      const rungL: THREE.Mesh[] = [];
      const rungR: THREE.Mesh[] = [];

      const sphGeo = new THREE.SphereGeometry(0.24, 14, 14);
      const backMatL = new THREE.MeshStandardMaterial({ color: 0x818cf8, roughness: 0.3 });
      const backMatR = new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.3 });

      for (let i = 0; i < pairCount; i++) {
        const nl = new THREE.Mesh(sphGeo, backMatL);
        const nr = new THREE.Mesh(sphGeo, backMatR);
        const rl = createRodBetween(0.08, 0x38bdf8);
        const rr = createRodBetween(0.08, 0xf59e0b);
        nodesL.push(nl);
        nodesR.push(nr);
        rungL.push(rl);
        rungR.push(rr);
        dnaGroup.add(nl, nr, rl, rr);
      }
      root.add(dnaGroup);

      return {
        root,
        defaultCameraPos: [0, 5.0, 10.5],
        defaultTarget: [0, 3.6, 0],
        update: ({ visualState, elapsedSec }) => {
          const seq = String(visualState.templateStr ?? 'ATGGCTAGCCTA');
          const comp = String(visualState.complementary ?? 'TACCGATCGGAT');
          const unzipFrac = Math.max(0, Math.min(1, Number(visualState.unzipPct ?? 40) / 100));
          dnaGroup.rotation.y = elapsedSec * 0.45;

          for (let i = 0; i < pairCount; i++) {
            const y = i * 0.55;
            const frac = i / (pairCount - 1);
            const openAmt = frac > 1 - unzipFrac ? (frac - (1 - unzipFrac)) * 2.2 : 0;
            const twist = i * 0.52;
            const rad = 1.15 + openAmt;
            const lx = Math.cos(twist) * rad;
            const lz = Math.sin(twist) * rad;
            const rx = -Math.cos(twist) * rad;
            const rz = -Math.sin(twist) * rad;
            nodesL[i].position.set(lx, y, lz);
            nodesR[i].position.set(rx, y, rz);

            const bL = seq[i % seq.length] || 'A';
            const bR = comp[i % comp.length] || 'T';
            (rungL[i].material as THREE.MeshStandardMaterial).color.setHex(baseColors[bL] || 0x38bdf8);
            (rungR[i].material as THREE.MeshStandardMaterial).color.setHex(baseColors[bR] || 0xf43f5e);

            if (openAmt > 0.22) {
              positionRodBetween(rungL[i], lx, y, lz, lx * 0.38, y, lz * 0.38);
              positionRodBetween(rungR[i], rx, y, rz, rx * 0.38, y, rz * 0.38);
            } else {
              positionRodBetween(rungL[i], lx, y, lz, 0, y, 0);
              positionRodBetween(rungR[i], rx, y, rz, 0, y, 0);
            }
          }
        },
      };
    }

    default:
      return null;
  }
}

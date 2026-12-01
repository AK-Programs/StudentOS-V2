/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Three.js Scene Builders for ALL 10 Chemistry Simulations
 * (Including live 3D Bohr Atom visualizer synced to the 118-Element Periodic Table)
 */

import * as THREE from 'three';
import { buildElectronConfiguration } from '../../../../lib/simulations/engines/chemistryEngines';
import {
  type BuiltSim3DScene,
  createFloorGrid,
  createLabelSprite,
  createRodBetween,
  positionRodBetween,
} from './sceneTypes';

export const CHEMISTRY_SIM_IDS = [
  'atomic-structure',
  'electron-configuration',
  'periodic-table',
  'molecular-bonding',
  'chemical-reactions',
  'balancing-equations',
  'acids-bases-ph',
  'gas-laws',
  'reaction-rates',
  'states-of-matter',
] as const;

export function buildChemistry3DScene(simId: string): BuiltSim3DScene | null {
  switch (simId) {
    case 'atomic-structure':
    case 'electron-configuration':
    case 'periodic-table': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const atomGroup = new THREE.Group();
      atomGroup.position.y = 3.2;

      const nucleus = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.68, 2),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.25 })
      );
      atomGroup.add(nucleus);

      // Up to 7 shell rings & up to 118 reusable electron spheres
      const rings: THREE.Mesh[] = [];
      const ringGeo = new THREE.TorusGeometry(1, 0.024, 8, 48);
      const ringMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x1e293b });
      for (let s = 0; s < 7; s++) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2 + (s % 3 - 1) * 0.22;
        ring.rotation.y = (s % 2) * 0.25;
        rings.push(ring);
        atomGroup.add(ring);
      }

      const electrons: THREE.Mesh[] = [];
      const eGeo = new THREE.SphereGeometry(0.14, 12, 12);
      const eMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75 });
      for (let i = 0; i < 118; i++) {
        const e = new THREE.Mesh(eGeo, eMat);
        electrons.push(e);
        atomGroup.add(e);
      }

      // Extra p-orbital lobes for electron-configuration view
      const lobeGroup = new THREE.Group();
      if (simId === 'electron-configuration') {
        const lobeGeo = new THREE.SphereGeometry(0.45, 14, 14);
        const lobeMat = new THREE.MeshStandardMaterial({ color: 0x10b981, transparent: true, opacity: 0.28, depthWrite: false });
        const dirs: [number, number, number][] = [
          [1.2, 0, 0], [-1.2, 0, 0], [0, 1.2, 0], [0, -1.2, 0], [0, 0, 1.2], [0, 0, -1.2],
        ];
        dirs.forEach(([x, y, z]) => {
          const lobe = new THREE.Mesh(lobeGeo, lobeMat);
          lobe.position.set(x, y, z);
          lobe.scale.set(x !== 0 ? 1.5 : 0.75, y !== 0 ? 1.5 : 0.75, z !== 0 ? 1.5 : 0.75);
          lobeGroup.add(lobe);
        });
        atomGroup.add(lobeGroup);
      }

      root.add(atomGroup);

      return {
        root,
        defaultCameraPos: [0, 5.2, 10.5],
        defaultTarget: [0, 3.2, 0],
        update: ({ visualState, elapsedSec }) => {
          const z = Number(visualState.z ?? visualState.selectedElem?.z ?? 6);
          const shells: number[] =
            visualState.shells ||
            visualState.cfg?.shells ||
            buildElectronConfiguration(z).shells;

          nucleus.scale.setScalar(0.65 + Math.min(0.6, z * 0.008));
          atomGroup.rotation.y = elapsedSec * 0.2;

          let eCursor = 0;
          for (let sIdx = 0; sIdx < rings.length; sIdx++) {
            const count = shells[sIdx] || 0;
            const ring = rings[sIdx];
            ring.visible = count > 0;
            if (count <= 0) continue;
            const rad = 1.35 + sIdx * 0.62;
            ring.scale.set(rad, rad, 1);
            const tiltX = (sIdx % 3 - 1) * 0.28;
            const speed = 1.6 - sIdx * 0.16;
            for (let k = 0; k < count && eCursor < electrons.length; k++) {
              const ang = (k / count) * Math.PI * 2 + elapsedSec * speed;
              const ex = Math.cos(ang) * rad;
              const ey = Math.sin(ang) * rad * Math.sin(tiltX);
              const ez = Math.sin(ang) * rad * Math.cos(tiltX);
              electrons[eCursor].visible = true;
              electrons[eCursor].position.set(ex, ey, ez);
              eCursor++;
            }
          }
          for (let i = eCursor; i < electrons.length; i++) {
            electrons[i].visible = false;
          }
        },
      };
    }

    case 'molecular-bonding': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const molGroup = new THREE.Group();
      molGroup.position.y = 3.2;

      const atomMeshes: THREE.Mesh[] = [];
      const bondRods: THREE.Mesh[] = [];
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.65, 24, 24),
          new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25, metalness: 0.15 })
        );
        atomMeshes.push(m);
        molGroup.add(m);
      }
      for (let i = 0; i < 12; i++) {
        const b = createRodBetween(0.11, 0xcbd5e1);
        bondRods.push(b);
        molGroup.add(b);
      }
      root.add(molGroup);

      return {
        root,
        defaultCameraPos: [0, 4.4, 8.8],
        defaultTarget: [0, 3.2, 0],
        update: ({ visualState, elapsedSec }) => {
          const pair = String(visualState.pair ?? 'H2O');
          molGroup.rotation.y = elapsedSec * 0.5;
          molGroup.rotation.x = Math.sin(elapsedSec * 0.4) * 0.2;

          let atoms: Array<{ pos: [number, number, number]; color: number; r: number }> = [];
          let edges: Array<[number, number]> = [];

          if (pair === 'CO2') {
            atoms = [
              { pos: [0, 0, 0], color: 0x475569, r: 0.72 },
              { pos: [-2.1, 0, 0], color: 0xef4444, r: 0.78 },
              { pos: [2.1, 0, 0], color: 0xef4444, r: 0.78 },
            ];
            edges = [[0, 1], [0, 2]];
          } else if (pair === 'CH4') {
            atoms = [
              { pos: [0, 0, 0], color: 0x334155, r: 0.75 },
              { pos: [0, 1.85, 0], color: 0xf8fafc, r: 0.48 },
              { pos: [1.74, -0.62, 0], color: 0xf8fafc, r: 0.48 },
              { pos: [-0.87, -0.62, 1.51], color: 0xf8fafc, r: 0.48 },
              { pos: [-0.87, -0.62, -1.51], color: 0xf8fafc, r: 0.48 },
            ];
            edges = [[0, 1], [0, 2], [0, 3], [0, 4]];
          } else if (pair === 'NaCl') {
            const s = 1.25;
            atoms = [
              { pos: [-s, -s, -s], color: 0xa855f7, r: 0.56 },
              { pos: [s, -s, -s], color: 0x10b981, r: 0.78 },
              { pos: [-s, s, -s], color: 0x10b981, r: 0.78 },
              { pos: [s, s, -s], color: 0xa855f7, r: 0.56 },
              { pos: [-s, -s, s], color: 0x10b981, r: 0.78 },
              { pos: [s, -s, s], color: 0xa855f7, r: 0.56 },
              { pos: [-s, s, s], color: 0xa855f7, r: 0.56 },
              { pos: [s, s, s], color: 0x10b981, r: 0.78 },
            ];
            edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
          } else {
            // H2O bent 104.5°
            const rad = (52.25 * Math.PI) / 180;
            atoms = [
              { pos: [0, 0.45, 0], color: 0xef4444, r: 0.85 },
              { pos: [-Math.sin(rad) * 1.9, 0.45 - Math.cos(rad) * 1.9, 0], color: 0xf8fafc, r: 0.52 },
              { pos: [Math.sin(rad) * 1.9, 0.45 - Math.cos(rad) * 1.9, 0], color: 0xf8fafc, r: 0.52 },
            ];
            edges = [[0, 1], [0, 2]];
          }

          atomMeshes.forEach((m, idx) => {
            const spec = atoms[idx];
            m.visible = Boolean(spec);
            if (!spec) return;
            m.position.set(...spec.pos);
            m.scale.setScalar(spec.r / 0.65);
            (m.material as THREE.MeshStandardMaterial).color.setHex(spec.color);
          });

          bondRods.forEach((b, idx) => {
            const ed = edges[idx];
            b.visible = Boolean(ed);
            if (!ed) return;
            const a = atoms[ed[0]].pos;
            const c = atoms[ed[1]].pos;
            positionRodBetween(b, a[0], a[1], a[2], c[0], c[1], c[2]);
          });
        },
      };
    }

    case 'chemical-reactions': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      // Activation energy barrier curve made of 25 3D step pillars
      const barrierSteps: THREE.Mesh[] = [];
      const stepMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
      for (let i = 0; i < 25; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1, 2.2), stepMat);
        barrierSteps.push(s);
        root.add(s);
      }

      const reactantOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 20, 20),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45 })
      );
      const productGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 20, 20),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5, transparent: true, opacity: 0.4 })
      );
      root.add(reactantOrb, productGlow);

      return {
        root,
        defaultCameraPos: [0, 5.2, 11.5],
        defaultTarget: [0, 2.4, 0],
        update: ({ visualState }) => {
          const meta = visualState.meta || { ea: 150, deltaH: -400 };
          const prog = Math.max(0, Math.min(1, Number(visualState.clampedProg ?? 50) / 100));

          const heightFn = (x: number) => {
            const barrier = Math.exp(-Math.pow((x - 0.45) / 0.14, 2)) * (meta.ea / 85);
            const endOffset = (meta.deltaH / 500);
            const base = x < 0.45 ? 2.2 : 2.2 + endOffset * Math.min(1, (x - 0.45) / 0.35);
            return Math.max(0.4, base + barrier);
          };

          for (let i = 0; i < barrierSteps.length; i++) {
            const xf = i / (barrierSteps.length - 1);
            const h = heightFn(xf);
            barrierSteps[i].scale.set(1, h, 1);
            barrierSteps[i].position.set(-6 + xf * 12, h * 0.5, 0);
          }

          const orbY = heightFn(prog) + 0.65;
          const orbX = -6 + prog * 12;
          reactantOrb.position.set(orbX, orbY, 0);
          productGlow.position.set(orbX, orbY, 0);
          (reactantOrb.material as THREE.MeshStandardMaterial).color.setHex(prog > 0.45 ? 0x10b981 : 0x38bdf8);
        },
      };
    }

    case 'balancing-equations': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const fulcrum = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 2.4, 16),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5 })
      );
      fulcrum.position.set(0, 1.2, 0);
      root.add(fulcrum);

      const beamGroup = new THREE.Group();
      beamGroup.position.set(0, 2.4, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.22, 0.55), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6 }));
      const panL = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.5, 0.18, 24), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      panL.position.set(-4.2, 0.22, 0);
      const panR = panL.clone();
      panR.position.set(4.2, 0.22, 0);
      beamGroup.add(beam, panL, panR);

      // Stacks representing LHS vs RHS total atom count
      const leftBalls: THREE.Mesh[] = [];
      const rightBalls: THREE.Mesh[] = [];
      const bGeo = new THREE.SphereGeometry(0.28, 14, 14);
      const lMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.3 });
      const rMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.3 });
      for (let i = 0; i < 20; i++) {
        const lb = new THREE.Mesh(bGeo, lMat);
        const rb = new THREE.Mesh(bGeo, rMat);
        leftBalls.push(lb);
        rightBalls.push(rb);
        beamGroup.add(lb, rb);
      }

      const lblL = createLabelSprite('Reactants', '#0c4a6e', '#7dd3fc');
      const lblR = createLabelSprite('Products', '#064e3b', '#6ee7b7');
      lblL.position.set(-4.2, -0.75, 0);
      lblR.position.set(4.2, -0.75, 0);
      beamGroup.add(lblL, lblR);
      root.add(beamGroup);

      return {
        root,
        defaultCameraPos: [0, 4.8, 11.2],
        defaultTarget: [0, 2.5, 0],
        update: ({ visualState }) => {
          const leftTotal = (visualState.leftCounts || [4, 2]).reduce((a: number, b: number) => a + b, 0);
          const rightTotal = (visualState.rightCounts || [4, 2]).reduce((a: number, b: number) => a + b, 0);
          const diff = Math.max(-6, Math.min(6, leftTotal - rightTotal));
          beamGroup.rotation.z = diff * 0.045;

          leftBalls.forEach((b, i) => {
            b.visible = i < leftTotal;
            if (b.visible) {
              const col = i % 4;
              const row = Math.floor(i / 4);
              b.position.set(-4.95 + col * 0.5, 0.58 + row * 0.52, ((i % 2) - 0.5) * 0.45);
            }
          });
          rightBalls.forEach((b, i) => {
            b.visible = i < rightTotal;
            if (b.visible) {
              const col = i % 4;
              const row = Math.floor(i / 4);
              b.position.set(3.45 + col * 0.5, 0.58 + row * 0.52, ((i % 2) - 0.5) * 0.45);
            }
          });
        },
      };
    }

    case 'acids-bases-ph': {
      const root = new THREE.Group();
      root.add(createFloorGrid(16, 16));

      // Glass Beaker
      const beakerGlass = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.1, 3.6, 28, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.24, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false })
      );
      beakerGlass.position.set(0, 1.85, 0);
      root.add(beakerGlass);

      const liquidMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.35, transparent: true, opacity: 0.82 });
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(1.98, 1.98, 1, 28), liquidMat);
      root.add(liquid);

      // Burette above beaker
      const burette = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.16, 3.6, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.5 })
      );
      burette.position.set(0, 5.7, 0);
      root.add(burette);

      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
      );
      root.add(drop);

      return {
        root,
        defaultCameraPos: [0, 4.4, 9.2],
        defaultTarget: [0, 2.5, 0],
        update: ({ visualState, elapsedSec }) => {
          const ph = Math.max(0, Math.min(14, Number(visualState.ph ?? 7)));
          const baseMl = Number(visualState.baseVolMl ?? 25);
          const liqH = 1.2 + (baseMl / 60) * 1.9;
          liquid.scale.set(1, liqH, 1);
          liquid.position.set(0, liqH * 0.5 + 0.08, 0);

          // Universal indicator pH color mapping: 0=red -> 7=green -> 14=indigo/violet
          const hue = ph <= 7 ? (ph / 7) * 0.35 : 0.35 + ((ph - 7) / 7) * 0.42;
          liquidMat.color.setHSL(hue, 0.85, 0.52);
          liquidMat.emissive.setHSL(hue, 0.85, 0.26);

          const fall = (elapsedSec * 1.8) % 1;
          drop.visible = baseMl > 0;
          drop.position.set(0, 3.9 - fall * (3.9 - liqH), 0);
        },
      };
    }

    case 'gas-laws':
    case 'reaction-rates':
    case 'states-of-matter': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      // Chamber walls (wireframe box)
      const chamber = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 5.6, 5.6),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, wireframe: true })
      );
      chamber.position.set(0, 2.8, 0);
      root.add(chamber);

      const piston = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 0.35, 5.5),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.25 })
      );
      piston.visible = simId === 'gas-laws';
      root.add(piston);

      const catPlate = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.22, 5.2),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.55 })
      );
      catPlate.position.set(0, 0.12, 0);
      catPlate.visible = simId === 'reaction-rates';
      root.add(catPlate);

      const particles: THREE.Mesh[] = [];
      const pGeo = new THREE.SphereGeometry(0.24, 14, 14);
      for (let i = 0; i < 27; i++) {
        const col = simId === 'reaction-rates' ? (i % 2 === 0 ? 0x38bdf8 : 0xf59e0b) : simId === 'states-of-matter' ? 0x38bdf8 : 0xf43f5e;
        const p = new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.25 }));
        particles.push(p);
        root.add(p);
      }

      return {
        root,
        defaultCameraPos: [5.8, 5.4, 9.2],
        defaultTarget: [0, 2.6, 0],
        update: ({ visualState, elapsedSec }) => {
          let maxY = 5.2;
          let speedMul = 1.0;

          if (simId === 'gas-laws') {
            const volL = Math.max(2, Math.min(40, Number(visualState.volumeL ?? 20)));
            maxY = 1.4 + (volL / 40) * 4.0;
            piston.position.set(0, maxY + 0.18, 0);
            speedMul = Number(visualState.rmsSpeedFactor ?? 1) * 1.5;
          } else if (simId === 'reaction-rates') {
            catPlate.visible = Boolean(visualState.catalyst);
            const tempK = Number(visualState.tempK ?? 320);
            speedMul = 0.7 + ((tempK - 240) / 160) * 2.2;
          } else {
            const phase = String(visualState.phase ?? 'Liquid');
            speedMul = Number(visualState.kineticScale ?? 1) * 1.3;
            if (phase.includes('Solid')) {
              // 3x3x3 vibrating crystal lattice
              for (let i = 0; i < 27; i++) {
                const ix = (i % 3) - 1;
                const iy = Math.floor(i / 3) % 3;
                const iz = Math.floor(i / 9) - 1;
                const jx = Math.sin(elapsedSec * 12 + i) * 0.08 * speedMul;
                const jy = Math.cos(elapsedSec * 14 + i * 2) * 0.08 * speedMul;
                particles[i].position.set(ix * 0.85 + jx, 0.9 + iy * 0.85 + jy, iz * 0.85);
              }
              return;
            } else if (phase.includes('Liquid')) {
              maxY = 2.4;
            } else {
              maxY = 5.2;
            }
          }

          for (let i = 0; i < particles.length; i++) {
            const seed = i * 1.91;
            const px = Math.sin(elapsedSec * speedMul * (0.9 + (i % 4) * 0.25) + seed) * 2.35;
            const pz = Math.cos(elapsedSec * speedMul * (0.8 + (i % 3) * 0.3) + seed * 1.3) * 2.35;
            const py = 0.35 + ((Math.sin(elapsedSec * speedMul * (1.1 + (i % 5) * 0.2) + seed * 2.1) + 1) * 0.5) * (maxY - 0.65);
            particles[i].position.set(px, py, pz);
          }
        },
      };
    }

    default:
      return null;
  }
}

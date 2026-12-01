/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Three.js Scene Builders for ALL 10 Mathematics Simulations
 */

import * as THREE from 'three';
import {
  type BuiltSim3DScene,
  createFloorGrid,
  createLabelSprite,
  createRodBetween,
  createVectorArrow,
  orientVectorArrow,
  positionRodBetween,
} from './sceneTypes';

export const MATH_SIM_IDS = [
  'geometry-2d-3d',
  'polynomial-explorer',
  'linear-quadratic',
  'trigonometry-visualizer',
  'coordinate-geometry',
  'calculus-differentiation',
  'calculus-integration',
  'probability-statistics',
  'vectors-operations',
  'matrices-transformations',
] as const;

export function buildMath3DScene(simId: string): BuiltSim3DScene | null {
  switch (simId) {
    case 'geometry-2d-3d': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const mat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.2,
        roughness: 0.25,
        metalness: 0.25,
        transparent: true,
        opacity: 0.86,
      });
      const wireMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, wireframe: true, transparent: true, opacity: 0.28 });

      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28), mat);
      cyl.add(new THREE.Mesh(new THREE.CylinderGeometry(1.01, 1.01, 1.01, 16), wireMat));

      const sph = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 28), mat);
      sph.add(new THREE.Mesh(new THREE.SphereGeometry(1.01, 16, 16), wireMat));

      const cone = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 28), mat);
      cone.add(new THREE.Mesh(new THREE.ConeGeometry(1.01, 1.01, 16), wireMat));

      const cube = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat);
      cube.add(new THREE.Mesh(new THREE.BoxGeometry(2.02, 2.02, 2.02), wireMat));

      const holder = new THREE.Group();
      holder.add(cyl, sph, cone, cube);
      root.add(holder);

      return {
        root,
        defaultCameraPos: [5.6, 5.2, 8.8],
        defaultTarget: [0, 2.4, 0],
        update: ({ visualState, elapsedSec }) => {
          const solid = String(visualState.solid ?? 'cylinder');
          const r = Math.max(0.5, Number(visualState.r ?? 5)) * 0.42;
          const h = Math.max(0.5, Number(visualState.h ?? 10)) * 0.42;

          cyl.visible = solid === 'cylinder';
          sph.visible = solid === 'sphere';
          cone.visible = solid === 'cone';
          cube.visible = solid === 'cube';

          holder.rotation.y = elapsedSec * 0.35;

          if (cyl.visible) {
            cyl.scale.set(r, h, r);
            cyl.position.y = h * 0.5 + 0.1;
          } else if (sph.visible) {
            sph.scale.setScalar(r);
            sph.position.y = r + 0.2;
          } else if (cone.visible) {
            cone.scale.set(r, h, r);
            cone.position.y = h * 0.5 + 0.1;
          } else if (cube.visible) {
            cube.scale.setScalar(r * 0.85);
            cube.position.y = r * 0.85 + 0.1;
          }
        },
      };
    }

    case 'polynomial-explorer':
    case 'linear-quadratic': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      const axisX = createRodBetween(0.05, 0x64748b);
      const axisY = createRodBetween(0.05, 0x64748b);
      positionRodBetween(axisX, -8, 3, 0, 8, 3, 0);
      positionRodBetween(axisY, 0, 0, 0, 0, 7, 0);
      root.add(axisX, axisY);

      const ptsCount = 36;
      const curveNodes: THREE.Mesh[] = [];
      const curveSegs: THREE.Mesh[] = [];
      const sphGeo = new THREE.SphereGeometry(0.14, 12, 12);
      const nodeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55 });
      for (let i = 0; i < ptsCount; i++) {
        const n = new THREE.Mesh(sphGeo, nodeMat);
        curveNodes.push(n);
        root.add(n);
        if (i > 0) {
          const seg = createRodBetween(0.075, 0x38bdf8);
          curveSegs.push(seg);
          root.add(seg);
        }
      }

      const vertexMarker = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 18, 18),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7 })
      );
      root.add(vertexMarker);

      return {
        root,
        defaultCameraPos: [0, 4.8, 11.8],
        defaultTarget: [0, 3.0, 0],
        update: ({ visualState }) => {
          const data: Array<{ x: number; y?: number; parabola?: number }> = Array.isArray(visualState.data) ? visualState.data : [];
          const count = Math.min(ptsCount, data.length || ptsCount);
          const xs: number[] = [];
          const ys: number[] = [];

          for (let i = 0; i < ptsCount; i++) {
            if (i >= count) {
              curveNodes[i].visible = false;
              if (i > 0) curveSegs[i - 1].visible = false;
              continue;
            }
            const pt = data[i];
            const rawY = simId === 'linear-quadratic' ? Number(pt?.parabola ?? 0) : Number(pt?.y ?? 0);
            const sx = (Number(pt?.x ?? (i - 18) * 0.25)) * 1.1;
            const sy = 3.0 + Math.max(-2.6, Math.min(3.8, rawY * 0.22));
            xs.push(sx);
            ys.push(sy);
            curveNodes[i].visible = true;
            curveNodes[i].position.set(sx, sy, 0);
            if (i > 0) {
              curveSegs[i - 1].visible = true;
              positionRodBetween(curveSegs[i - 1], xs[i - 1], ys[i - 1], 0, sx, sy, 0);
            }
          }

          if (simId === 'linear-quadratic') {
            vertexMarker.visible = true;
            const vx = Number(visualState.vertexX ?? 0) * 1.1;
            const vy = 3.0 + Math.max(-2.6, Math.min(3.8, Number(visualState.vertexY ?? 0) * 0.22));
            vertexMarker.position.set(vx, vy, 0);
          } else {
            vertexMarker.visible = false;
          }
        },
      };
    }

    case 'trigonometry-visualizer': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      const unitRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.05, 12, 48),
        new THREE.MeshStandardMaterial({ color: 0x475569 })
      );
      unitRing.position.set(-3.2, 3.2, 0);
      root.add(unitRing);

      const radiusRod = createRodBetween(0.07, 0x38bdf8);
      const sinRod = createRodBetween(0.08, 0x10b981);
      const cosRod = createRodBetween(0.08, 0xf59e0b);
      const projRod = createRodBetween(0.04, 0x94a3b8);
      const pointOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x38bdf8, emissiveIntensity: 0.7 })
      );
      root.add(radiusRod, sinRod, cosRod, projRod, pointOrb);

      // 3D trailing sine wave ribbon
      const waveNodes: THREE.Mesh[] = [];
      const wGeo = new THREE.SphereGeometry(0.12, 10, 10);
      const wMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.55 });
      for (let i = 0; i < 36; i++) {
        const w = new THREE.Mesh(wGeo, wMat);
        waveNodes.push(w);
        root.add(w);
      }

      return {
        root,
        defaultCameraPos: [1.5, 4.8, 11.2],
        defaultTarget: [0.5, 3.1, 0],
        update: ({ visualState }) => {
          const rad = Number(visualState.rad ?? 0);
          const freq = Number(visualState.freq ?? 1);
          const amp = Number(visualState.amp ?? 1);
          const r = 2.6 * Math.min(1.4, Math.max(0.5, amp));
          unitRing.scale.setScalar(Math.min(1.4, Math.max(0.5, amp)));
          const cx = -3.2;
          const cy = 3.2;
          const px = cx + Math.cos(freq * rad) * r;
          const py = cy + Math.sin(freq * rad) * r;
          pointOrb.position.set(px, py, 0);
          positionRodBetween(radiusRod, cx, cy, 0, px, py, 0);
          positionRodBetween(cosRod, cx, cy, 0, px, cy, 0);
          positionRodBetween(sinRod, px, cy, 0, px, py, 0);
          positionRodBetween(projRod, px, py, 0, 0.2, py, 0);

          for (let i = 0; i < waveNodes.length; i++) {
            const x = 0.2 + i * 0.22;
            const y = cy + Math.sin(freq * (rad - i * 0.18)) * r;
            waveNodes[i].position.set(x, y, 0);
          }
        },
      };
    }

    case 'coordinate-geometry': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const axisX = createRodBetween(0.05, 0x64748b);
      const axisY = createRodBetween(0.05, 0x64748b);
      positionRodBetween(axisX, -7, 3.2, 0, 7, 3.2, 0);
      positionRodBetween(axisY, 0, 0.2, 0, 0, 6.8, 0);
      root.add(axisX, axisY);

      const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 18), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 }));
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 18), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5 }));
      const mid = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.6 }));
      const seg = createRodBetween(0.09, 0x38bdf8);
      const rise = createRodBetween(0.04, 0xf43f5e);
      const run = createRodBetween(0.04, 0xa855f7);
      root.add(p1, p2, mid, seg, rise, run);

      return {
        root,
        defaultCameraPos: [0, 4.8, 10.8],
        defaultTarget: [0, 3.2, 0],
        update: ({ visualState }) => {
          const sc = 0.65;
          const x1 = Number(visualState.x1 ?? -3) * sc;
          const y1 = 3.2 + Number(visualState.y1 ?? -2) * sc;
          const x2 = Number(visualState.x2 ?? 4) * sc;
          const y2 = 3.2 + Number(visualState.y2 ?? 5) * sc;
          const mx = (x1 + x2) * 0.5;
          const my = (y1 + y2) * 0.5;

          p1.position.set(x1, y1, 0);
          p2.position.set(x2, y2, 0);
          mid.position.set(mx, my, 0);
          positionRodBetween(seg, x1, y1, 0, x2, y2, 0);
          positionRodBetween(run, x1, y1, 0, x2, y1, 0);
          positionRodBetween(rise, x2, y1, 0, x2, y2, 0);
        },
      };
    }

    case 'calculus-differentiation': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      const ptsCount = 32;
      const nodes: THREE.Mesh[] = [];
      const segs: THREE.Mesh[] = [];
      const nGeo = new THREE.SphereGeometry(0.12, 10, 10);
      const nMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 });
      for (let i = 0; i < ptsCount; i++) {
        const m = new THREE.Mesh(nGeo, nMat);
        nodes.push(m);
        root.add(m);
        if (i > 0) {
          const s = createRodBetween(0.07, 0x38bdf8);
          segs.push(s);
          root.add(s);
        }
      }

      const pt0 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.7 }));
      const ptH = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7 }));
      const tangentRod = createRodBetween(0.08, 0x10b981);
      const secantRod = createRodBetween(0.06, 0xf59e0b);
      root.add(pt0, ptH, tangentRod, secantRod);

      return {
        root,
        defaultCameraPos: [0, 4.8, 11.2],
        defaultTarget: [0, 3.0, 0],
        update: ({ visualState }) => {
          const data: Array<{ x: number; fx: number; tangent: number }> = Array.isArray(visualState.data) ? visualState.data : [];
          const xs: number[] = [];
          const ys: number[] = [];
          for (let i = 0; i < ptsCount; i++) {
            const pt = data[i];
            if (!pt) {
              nodes[i].visible = false;
              if (i > 0) segs[i - 1].visible = false;
              continue;
            }
            const sx = pt.x * 1.4;
            const sy = 3.0 + Math.max(-2.6, Math.min(3.8, pt.fx * 0.45));
            xs.push(sx);
            ys.push(sy);
            nodes[i].visible = true;
            nodes[i].position.set(sx, sy, 0);
            if (i > 0) {
              segs[i - 1].visible = true;
              positionRodBetween(segs[i - 1], xs[i - 1], ys[i - 1], 0, sx, sy, 0);
            }
          }

          const x0 = Number(visualState.x0 ?? 1.2);
          const y0 = Number(visualState.y0 ?? 0);
          const h = Math.max(0.02, Number(visualState.h ?? 0.5));
          const exactSlope = Number(visualState.exactSlope ?? 1);
          const secSlope = Number(visualState.secantSlope ?? 1);

          const p0x = x0 * 1.4;
          const p0y = 3.0 + Math.max(-2.6, Math.min(3.8, y0 * 0.45));
          pt0.position.set(p0x, p0y, 0);

          const phx = (x0 + h) * 1.4;
          const phy = 3.0 + Math.max(-2.6, Math.min(3.8, (y0 + secSlope * h) * 0.45));
          ptH.position.set(phx, phy, 0);

          positionRodBetween(tangentRod, p0x - 2.6, p0y - exactSlope * 2.6 * 0.45, 0, p0x + 2.6, p0y + exactSlope * 2.6 * 0.45, 0);
          positionRodBetween(secantRod, p0x - 2.4, p0y - secSlope * 2.4 * 0.45, 0.15, p0x + 2.4, p0y + secSlope * 2.4 * 0.45, 0.15);
        },
      };
    }

    case 'calculus-integration':
    case 'probability-statistics': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      const maxBars = 42;
      const bars: THREE.Mesh[] = [];
      const barGeo = new THREE.BoxGeometry(1, 1, 1.2);
      for (let i = 0; i < maxBars; i++) {
        const col = new THREE.Color().setHSL(0.54 - (i / maxBars) * 0.18, 0.85, 0.54);
        const m = new THREE.Mesh(
          barGeo,
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.3 })
        );
        bars.push(m);
        root.add(m);
      }

      return {
        root,
        defaultCameraPos: [0, 5.6, 11.8],
        defaultTarget: [0, 2.4, 0],
        update: ({ visualState }) => {
          const data: any[] = Array.isArray(visualState.data) ? visualState.data : [];
          const n = Math.min(maxBars, data.length);
          const span = 12.0;
          const barW = Math.max(0.16, (span / Math.max(1, n)) * 0.82);

          for (let i = 0; i < maxBars; i++) {
            if (i >= n) {
              bars[i].visible = false;
              continue;
            }
            bars[i].visible = true;
            const rawVal = simId === 'calculus-integration' ? Number(data[i].riemann ?? 1) : Number(data[i].binomialPct ?? 1) * 0.22;
            const h = Math.max(0.15, Math.min(6.2, rawVal * 0.85));
            const x = -span * 0.5 + ((i + 0.5) / n) * span;
            bars[i].scale.set(barW, h, 1);
            bars[i].position.set(x, h * 0.5, 0);
          }
        },
      };
    }

    case 'vectors-operations': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      const axisX = createRodBetween(0.04, 0x475569);
      const axisY = createRodBetween(0.04, 0x475569);
      const axisZ = createRodBetween(0.04, 0x475569);
      positionRodBetween(axisX, -6, 0.2, 0, 6, 0.2, 0);
      positionRodBetween(axisY, 0, 0, 0, 0, 6.5, 0);
      positionRodBetween(axisZ, 0, 0.2, -6, 0, 0.2, 6);
      root.add(axisX, axisY, axisZ);

      const vecA = createVectorArrow(0x38bdf8, 0.09);
      const vecB = createVectorArrow(0xf59e0b, 0.09);
      const vecR = createVectorArrow(0x10b981, 0.11);
      const vecCross = createVectorArrow(0xf43f5e, 0.08);
      const tipAB = createRodBetween(0.035, 0x94a3b8);
      const lblA = createLabelSprite('A', '#0c4a6e', '#7dd3fc');
      const lblB = createLabelSprite('B', '#78350f', '#fde68a');
      const lblR = createLabelSprite('A + B', '#064e3b', '#6ee7b7');
      root.add(vecA.group, vecB.group, vecR.group, vecCross.group, tipAB, lblA, lblB, lblR);

      return {
        root,
        defaultCameraPos: [5.5, 5.2, 9.8],
        defaultTarget: [0.5, 2.2, 0],
        update: ({ visualState }) => {
          const s = 0.65;
          const ax = Number(visualState.ax ?? 4) * s;
          const ay = Number(visualState.ay ?? 2) * s;
          const bx = Number(visualState.bx ?? -1) * s;
          const by = Number(visualState.by ?? 5) * s;
          const rx = Number(visualState.rx ?? 3) * s;
          const ry = Number(visualState.ry ?? 7) * s;
          const crossZ = Number(visualState.crossZ ?? 10) * 0.25;

          const oy = 0.25;
          orientVectorArrow(vecA, 0, oy, 0, ax, ay, 0, 7);
          orientVectorArrow(vecB, 0, oy, 0, bx, by, 0, 7);
          orientVectorArrow(vecR, 0, oy, 0, rx, ry, 0, 8.5);
          orientVectorArrow(vecCross, 0, oy, 0, 0, 0, crossZ, 5.5);

          positionRodBetween(tipAB, ax, oy + ay, 0, rx, oy + ry, 0);
          lblA.position.set(ax, oy + ay + 0.4, 0.2);
          lblB.position.set(bx, oy + by + 0.4, 0.2);
          lblR.position.set(rx, oy + ry + 0.55, 0.2);
        },
      };
    }

    case 'matrices-transformations': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      // Unit square reference frame
      const unitFrame = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.1, 0),
          new THREE.Vector3(2, 0.1, 0),
          new THREE.Vector3(2, 2.1, 0),
          new THREE.Vector3(0, 2.1, 0),
        ]),
        new THREE.LineBasicMaterial({ color: 0x64748b })
      );
      root.add(unitFrame);

      // Transformed parallelogram quad
      const quadGeo = new THREE.BufferGeometry();
      const verts = new Float32Array(12);
      quadGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      quadGeo.setIndex([0, 1, 2, 0, 2, 3]);
      const quadMat = new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x7e22ce,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      });
      const quadMesh = new THREE.Mesh(quadGeo, quadMat);
      root.add(quadMesh);

      const basisI = createVectorArrow(0x38bdf8, 0.09);
      const basisJ = createVectorArrow(0xf59e0b, 0.09);
      root.add(basisI.group, basisJ.group);

      return {
        root,
        defaultCameraPos: [1.5, 4.8, 10.2],
        defaultTarget: [1.0, 2.0, 0],
        update: ({ visualState }) => {
          const sc = 2.0;
          const m00 = Number(visualState.m00 ?? 1.2) * sc;
          const m10 = Number(visualState.m10 ?? -0.4) * sc;
          const m01 = Number(visualState.m01 ?? 0.5) * sc;
          const m11 = Number(visualState.m11 ?? 1.1) * sc;

          const oy = 0.25;
          orientVectorArrow(basisI, 0, oy, 0, m00, m10, 0, 7);
          orientVectorArrow(basisJ, 0, oy, 0, m01, m11, 0, 7);

          const posAttr = quadGeo.getAttribute('position') as THREE.BufferAttribute;
          posAttr.setXYZ(0, 0, oy, 0);
          posAttr.setXYZ(1, m00, oy + m10, 0);
          posAttr.setXYZ(2, m00 + m01, oy + m10 + m11, 0);
          posAttr.setXYZ(3, m01, oy + m11, 0);
          posAttr.needsUpdate = true;
          quadGeo.computeVertexNormals();
        },
      };
    }

    default:
      return null;
  }
}

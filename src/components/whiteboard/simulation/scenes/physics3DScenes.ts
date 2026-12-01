/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Three.js Scene Builders for ALL 11 Physics Simulations
 * (Complementing VehicleMotion3DStage for Physics)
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

export const PHYSICS_SIM_IDS = [
  'newtons-laws',
  'projectile-motion',
  'free-fall',
  'inclined-plane',
  'pulley-system',
  'collision-momentum',
  'circular-motion',
  'simple-harmonic-motion',
  'wave-propagation',
  'electric-circuits',
  'work-energy-power',
] as const;

export function buildPhysics3DScene(simId: string, vs: Record<string, any>): BuiltSim3DScene | null {
  switch (simId) {
    case 'newtons-laws': {
      const root = new THREE.Group();
      root.add(createFloorGrid(28, 28));

      const track = new THREE.Mesh(
        new THREE.BoxGeometry(22, 0.25, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.2 })
      );
      track.position.y = 0.125;
      root.add(track);

      // Distance posts along track
      for (let x = -9; x <= 9; x += 3) {
        const marker = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.4, 0.1),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8 })
        );
        marker.position.set(x, 0.45, -1.75);
        root.add(marker);
      }

      const block = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 1.4, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.3 })
      );
      block.castShadow = true;
      root.add(block);

      const forceArrow = createVectorArrow(0x10b981, 0.08);
      const frictionArrow = createVectorArrow(0xf59e0b, 0.07);
      const label = createLabelSprite('Block m', '#0f172a', '#38bdf8');
      root.add(forceArrow.group, frictionArrow.group, label);

      return {
        root,
        defaultCameraPos: [0, 5.8, 12.5],
        defaultTarget: [0, 1.2, 0],
        update: ({ visualState }) => {
          const mass = Math.max(1, Number(visualState.mass ?? 10));
          const disp = Number(visualState.disp ?? 0);
          const force = Number(visualState.force ?? 0);
          const effective = Number(visualState.effectiveForce ?? 0);
          const friction = force - effective;
          const scale = Math.min(1.65, 0.75 + mass * 0.028);
          block.scale.set(scale, scale, scale);
          const posX = -8 + ((disp * 0.35) % 16);
          block.position.set(posX, 0.25 + 0.7 * scale, 0);
          label.position.set(posX, block.position.y + 1.45 * scale, 0);
          orientVectorArrow(forceArrow, posX, block.position.y, 0, force * 0.045, 0, 0, 5.5);
          orientVectorArrow(frictionArrow, posX, block.position.y + 0.45, 0, -friction * 0.045, 0, 0, 4.2);
        },
      };
    }

    case 'projectile-motion': {
      const root = new THREE.Group();
      root.add(createFloorGrid(32, 32));

      // Cannon base + barrel
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.85, 0.5, 16),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 })
      );
      base.position.set(-9, 0.25, 0);
      root.add(base);

      const cannonPivot = new THREE.Group();
      cannonPivot.position.set(-9, 0.65, 0);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.36, 2.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.3 })
      );
      barrel.rotation.z = -Math.PI / 2;
      barrel.position.x = 0.85;
      cannonPivot.add(barrel);
      root.add(cannonPivot);

      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.25 })
      );
      ball.castShadow = true;
      root.add(ball);

      const vArrow = createVectorArrow(0x10b981, 0.06);
      root.add(vArrow.group);

      // Trajectory dots (30 reusable spheres)
      const trailDots: THREE.Mesh[] = [];
      const dotGeo = new THREE.SphereGeometry(0.11, 10, 10);
      const dotMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 });
      for (let i = 0; i < 30; i++) {
        const d = new THREE.Mesh(dotGeo, dotMat);
        trailDots.push(d);
        root.add(d);
      }

      return {
        root,
        defaultCameraPos: [0, 6.2, 16],
        defaultTarget: [0, 2.5, 0],
        update: ({ visualState }) => {
          const maxR = Math.max(20, Number(visualState.maxRange ?? 60));
          const maxH = Math.max(10, Number(visualState.maxHeight ?? 20));
          const scale = Math.min(18 / maxR, 8 / Math.max(maxH, Number(visualState.h0 ?? 0) + 5));
          const originX = -9;
          const h0 = Number(visualState.h0 ?? 0);
          const angleRad = (Number(visualState.angleDeg ?? 45) * Math.PI) / 180;
          cannonPivot.position.set(originX, 0.65 + h0 * scale, 0);
          cannonPivot.rotation.z = angleRad;

          const x = Number(visualState.x ?? 0);
          const y = Number(visualState.y ?? 0);
          const vx = Number(visualState.vx ?? 10);
          const vy0 = Number(visualState.vy0 ?? 10);
          const g = Number(visualState.g ?? 9.81);
          const curT = Number(visualState.currentT ?? 0);
          const totalT = Math.max(0.2, Number(visualState.totalFlightTime ?? 3));

          const bx = originX + x * scale;
          const by = 0.42 + y * scale;
          ball.position.set(bx, by, 0);

          const vy = vy0 - g * curT;
          orientVectorArrow(vArrow, bx, by, 0, vx * 0.14, vy * 0.14, 0, 3.2);

          for (let i = 0; i < trailDots.length; i++) {
            const ti = (i / (trailDots.length - 1)) * totalT;
            const xi = originX + vx * ti * scale;
            const yi = 0.25 + Math.max(0, h0 + vy0 * ti - 0.5 * g * ti * ti) * scale;
            trailDots[i].position.set(xi, yi, 0);
          }
        },
      };
    }

    case 'free-fall': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 11, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.35 })
      );
      tower.position.set(-2.6, 5.5, 0);
      root.add(tower);

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.25, 0.5),
        new THREE.MeshStandardMaterial({ color: 0x475569 })
      );
      arm.position.set(-1.3, 10.8, 0);
      root.add(arm);

      for (let y = 2; y <= 10; y += 2) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.75, 0.04, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0x334155 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, y, 0);
        root.add(ring);
      }

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.6, 1.8, 0.25, 24),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.25 })
      );
      pad.position.set(0, 0.125, 0);
      root.add(pad);

      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.65, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.25, metalness: 0.25 })
      );
      sphere.castShadow = true;
      root.add(sphere);

      const velArrow = createVectorArrow(0x38bdf8, 0.07);
      const dragArrow = createVectorArrow(0xf59e0b, 0.06);
      root.add(velArrow.group, dragArrow.group);

      return {
        root,
        defaultCameraPos: [7.5, 6.8, 12.5],
        defaultTarget: [0, 5.0, 0],
        update: ({ visualState }) => {
          const h0 = Math.max(10, Number(visualState.h0 ?? 100));
          const y = Math.max(0, Number(visualState.y ?? h0));
          const v = Number(visualState.v ?? 0);
          const drag = Number(visualState.airDrag ?? 0);
          const mass = Math.max(0.5, Number(visualState.mass ?? 5));
          const sc = 0.72 + Math.min(0.75, mass * 0.035);
          sphere.scale.setScalar(sc);
          const py = 0.75 + (y / h0) * 9.5;
          sphere.position.set(0, py, 0);
          orientVectorArrow(velArrow, 0, py - 0.65 * sc, 0, 0, -v * 0.09, 0, 3.6);
          orientVectorArrow(dragArrow, 0, py + 0.65 * sc, 0, 0, drag * v * 0.04, 0, 2.8);
        },
      };
    }

    case 'inclined-plane': {
      const root = new THREE.Group();
      root.add(createFloorGrid(24, 24));

      const wedgeGroup = new THREE.Group();
      const baseBeam = new THREE.Mesh(
        new THREE.BoxGeometry(10, 0.22, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x334155 })
      );
      baseBeam.position.set(0, 0.11, 0);
      root.add(baseBeam);

      const rampPivot = new THREE.Group();
      rampPivot.position.set(-4.5, 0.22, 0);
      const rampBoard = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.24, 3.0),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.25 })
      );
      rampBoard.position.set(4.8, 0, 0);
      rampPivot.add(rampBoard);

      const block = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.05, 1.5),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
      );
      rampPivot.add(block);
      wedgeGroup.add(rampPivot);
      root.add(wedgeGroup);

      const supportPost = createRodBetween(0.14, 0x38bdf8);
      root.add(supportPost);

      const normalArrow = createVectorArrow(0x818cf8, 0.06);
      const slideArrow = createVectorArrow(0x10b981, 0.06);
      const frictionArrow = createVectorArrow(0xf43f5e, 0.06);
      root.add(normalArrow.group, slideArrow.group, frictionArrow.group);

      return {
        root,
        defaultCameraPos: [0, 5.8, 13.5],
        defaultTarget: [0, 2.2, 0],
        update: ({ visualState }) => {
          const deg = Math.max(5, Math.min(75, Number(visualState.thetaDeg ?? 30)));
          const rad = (deg * Math.PI) / 180;
          rampPivot.rotation.z = rad;

          const topX = -4.5 + 9.2 * Math.cos(rad);
          const topY = 0.22 + 9.2 * Math.sin(rad);
          positionRodBetween(supportPost, topX, 0.15, 0, topX, topY, 0);

          const s = Math.min(8.5, Math.max(0.5, Number(visualState.s ?? 2) * 0.8));
          const along = 8.4 - s;
          block.position.set(along, 0.65, 0);

          const bx = -4.5 + along * Math.cos(rad) - 0.65 * Math.sin(rad);
          const by = 0.22 + along * Math.sin(rad) + 0.65 * Math.cos(rad);

          const normalF = Number(visualState.normalForce ?? 80);
          const netF = Number(visualState.netForce ?? 30);
          const fricF = Number(visualState.frictionForce ?? 15);

          orientVectorArrow(normalArrow, bx, by, 0, -Math.sin(rad) * normalF * 0.025, Math.cos(rad) * normalF * 0.025, 0, 3.2);
          orientVectorArrow(slideArrow, bx, by, 0, -Math.cos(rad) * netF * 0.035, -Math.sin(rad) * netF * 0.035, 0, 3.2);
          orientVectorArrow(frictionArrow, bx, by, 0, Math.cos(rad) * fricF * 0.035, Math.sin(rad) * fricF * 0.035, 0, 2.6);
        },
      };
    }

    case 'pulley-system': {
      const root = new THREE.Group();
      root.add(createFloorGrid(18, 18));

      // Gantry frame
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 10, 12), new THREE.MeshStandardMaterial({ color: 0x475569 }));
      postL.position.set(-3.2, 5, 0);
      const postR = postL.clone();
      postR.position.set(3.2, 5, 0);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 0.6), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      topBeam.position.set(0, 10, 0);
      root.add(postL, postR, topBeam);

      // Rotating spoked pulley wheel
      const wheelGrp = new THREE.Group();
      wheelGrp.position.set(0, 8.8, 0);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(1.1, 0.14, 14, 32),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.55, roughness: 0.25 })
      );
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.45, 16),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7 })
      );
      hub.rotation.x = Math.PI / 2;
      wheelGrp.add(rim, hub);
      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.09, 0.09), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
        spoke.rotation.z = (i * Math.PI) / 4;
        wheelGrp.add(spoke);
      }
      root.add(wheelGrp);

      const ropeL = createRodBetween(0.05, 0xe2e8f0);
      const ropeR = createRodBetween(0.05, 0xe2e8f0);
      root.add(ropeL, ropeR);

      const m1Box = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.3, 1.3),
        new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.35 })
      );
      const m2Box = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.3, 1.3),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
      );
      const lbl1 = createLabelSprite('m₁', '#064e3b', '#6ee7b7');
      const lbl2 = createLabelSprite('m₂', '#78350f', '#fde68a');
      root.add(m1Box, m2Box, lbl1, lbl2);

      return {
        root,
        defaultCameraPos: [0, 5.8, 13.5],
        defaultTarget: [0, 5.0, 0],
        update: ({ visualState }) => {
          const offset = Number(visualState.offset ?? 0);
          const m1 = Math.max(1, Number(visualState.m1 ?? 8));
          const m2 = Math.max(1, Number(visualState.m2 ?? 5));
          const s1 = 0.72 + Math.min(0.65, m1 * 0.035);
          const s2 = 0.72 + Math.min(0.65, m2 * 0.035);
          m1Box.scale.setScalar(s1);
          m2Box.scale.setScalar(s2);

          const y1 = Math.max(1.2, Math.min(7.2, 4.4 - offset * 1.1));
          const y2 = Math.max(1.2, Math.min(7.2, 4.4 + offset * 1.1));
          m1Box.position.set(-1.1, y1, 0);
          m2Box.position.set(1.1, y2, 0);
          lbl1.position.set(-1.1, y1 - 1.1, 0.7);
          lbl2.position.set(1.1, y2 - 1.1, 0.7);

          positionRodBetween(ropeL, -1.1, 8.8, 0, -1.1, y1 + 0.6 * s1, 0);
          positionRodBetween(ropeR, 1.1, 8.8, 0, 1.1, y2 + 0.6 * s2, 0);
          wheelGrp.rotation.z = offset * 1.15;
        },
      };
    }

    case 'collision-momentum': {
      const root = new THREE.Group();
      root.add(createFloorGrid(26, 26));

      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(20, 0.35, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4 })
      );
      rail.position.y = 0.175;
      root.add(rail);

      const cart1 = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.15, 1.5),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
      );
      const cart2 = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 1.15, 1.5),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 })
      );
      const p1Arrow = createVectorArrow(0x38bdf8, 0.07);
      const p2Arrow = createVectorArrow(0xf59e0b, 0.07);
      root.add(cart1, cart2, p1Arrow.group, p2Arrow.group);

      return {
        root,
        defaultCameraPos: [0, 5.2, 13.5],
        defaultTarget: [0, 1.0, 0],
        update: ({ visualState }) => {
          const m1 = Math.max(0.5, Number(visualState.m1 ?? 4));
          const m2 = Math.max(0.5, Number(visualState.m2 ?? 6));
          const s1 = 0.75 + Math.min(0.65, m1 * 0.045);
          const s2 = 0.75 + Math.min(0.65, m2 * 0.045);
          cart1.scale.setScalar(s1);
          cart2.scale.setScalar(s2);

          const x1 = Math.max(-8.5, Math.min(8.5, Number(visualState.pos1 ?? -3) * 1.35));
          const x2 = Math.max(-8.5, Math.min(8.5, Number(visualState.pos2 ?? 3) * 1.35));
          cart1.position.set(x1, 0.35 + 0.57 * s1, 0);
          cart2.position.set(x2, 0.35 + 0.57 * s2, 0);

          const v1 = visualState.collided ? Number(visualState.v1Final ?? 0) : Number(visualState.u1 ?? 0);
          const v2 = visualState.collided ? Number(visualState.v2Final ?? 0) : Number(visualState.u2 ?? 0);
          orientVectorArrow(p1Arrow, x1, cart1.position.y + 0.9, 0, v1 * 0.35, 0, 0, 3.6);
          orientVectorArrow(p2Arrow, x2, cart2.position.y + 0.9, 0, v2 * 0.35, 0, 0, 3.6);
        },
      };
    }

    case 'circular-motion': {
      const root = new THREE.Group();
      root.add(createFloorGrid(22, 22));

      const pivot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.45, 1.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6 })
      );
      pivot.position.y = 0.6;
      root.add(pivot);

      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.035, 10, 64),
        new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x1e293b })
      );
      orbitRing.rotation.x = Math.PI / 2;
      orbitRing.position.y = 0.9;
      root.add(orbitRing);

      const tether = createRodBetween(0.05, 0x94a3b8);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.3, roughness: 0.25 })
      );
      const vArrow = createVectorArrow(0x10b981, 0.07);
      const fcArrow = createVectorArrow(0xf43f5e, 0.07);
      root.add(tether, orb, vArrow.group, fcArrow.group);

      return {
        root,
        defaultCameraPos: [0, 9.5, 10.5],
        defaultTarget: [0, 0.8, 0],
        update: ({ visualState }) => {
          const r = Math.min(7.5, Math.max(1.8, Number(visualState.radius ?? 5) * 0.85));
          const ang = Number(visualState.angle ?? 0);
          orbitRing.scale.set(r, r, 1);
          const ox = Math.cos(ang) * r;
          const oz = Math.sin(ang) * r;
          orb.position.set(ox, 0.9, oz);
          positionRodBetween(tether, 0, 0.9, 0, ox, 0.9, oz);

          const speed = Number(visualState.speed ?? 8);
          const fc = Number(visualState.fc ?? 20);
          orientVectorArrow(vArrow, ox, 0.9, oz, -Math.sin(ang) * speed * 0.28, 0, Math.cos(ang) * speed * 0.28, 3.8);
          orientVectorArrow(fcArrow, ox, 0.9, oz, -Math.cos(ang) * Math.min(3.5, fc * 0.08), 0, -Math.sin(ang) * Math.min(3.5, fc * 0.08), 3.5);
        },
      };
    }

    case 'simple-harmonic-motion': {
      const root = new THREE.Group();
      root.add(createFloorGrid(22, 22));

      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 4.2, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
      );
      wall.position.set(-7.5, 2.1, 0);
      root.add(wall);

      const eqMarker = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.1, 3.0),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.4 })
      );
      eqMarker.position.set(1.0, 0.05, 0);
      root.add(eqMarker);

      // 3D Helical Spring made of 16 connected coil segments
      const springGroup = new THREE.Group();
      const coilGeo = new THREE.TorusGeometry(0.48, 0.07, 10, 22);
      const coilMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.65, roughness: 0.25 });
      const coils: THREE.Mesh[] = [];
      for (let i = 0; i < 14; i++) {
        const c = new THREE.Mesh(coilGeo, coilMat);
        c.rotation.y = Math.PI / 2;
        c.rotation.x = i % 2 === 0 ? 0.25 : -0.25;
        coils.push(c);
        springGroup.add(c);
      }
      root.add(springGroup);

      const block = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 1.8, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.3, metalness: 0.25 })
      );
      block.castShadow = true;
      const vArrow = createVectorArrow(0x38bdf8, 0.07);
      root.add(block, vArrow.group);

      return {
        root,
        defaultCameraPos: [0, 5.2, 12.5],
        defaultTarget: [0, 1.3, 0],
        update: ({ visualState }) => {
          const amp = Math.max(0.2, Number(visualState.amplitude ?? 1.5));
          const x = Number(visualState.x ?? 0);
          const v = Number(visualState.v ?? 0);
          const mass = Math.max(0.4, Number(visualState.mass ?? 2));
          const sc = 0.75 + Math.min(0.65, mass * 0.08);
          block.scale.setScalar(sc);

          const blockX = 1.0 + (x / amp) * 3.8;
          block.position.set(blockX, 0.9 * sc, 0);

          const wallRightX = -7.2;
          const blockLeftX = blockX - 0.9 * sc;
          const span = Math.max(1.2, blockLeftX - wallRightX);
          for (let i = 0; i < coils.length; i++) {
            const frac = (i + 0.5) / coils.length;
            coils[i].position.set(wallRightX + frac * span, 0.9 * sc, 0);
          }

          orientVectorArrow(vArrow, blockX, block.position.y + 1.2 * sc, 0, v * 0.45, 0, 0, 3.6);
        },
      };
    }

    case 'wave-propagation': {
      const root = new THREE.Group();
      root.add(createFloorGrid(24, 24));

      const beads: THREE.Mesh[] = [];
      const stems: THREE.Mesh[] = [];
      const beadGeo = new THREE.SphereGeometry(0.24, 16, 16);
      const stemGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 8);
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x334155 });

      for (let i = 0; i < 42; i++) {
        const hueColor = new THREE.Color().setHSL(0.54 + (i / 42) * 0.16, 0.85, 0.58);
        const bead = new THREE.Mesh(
          beadGeo,
          new THREE.MeshStandardMaterial({ color: hueColor, emissive: hueColor, emissiveIntensity: 0.3, roughness: 0.25 })
        );
        const x = -9.5 + (i / 41) * 19;
        bead.position.set(x, 2.6, 0);
        beads.push(bead);
        root.add(bead);

        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.position.set(x, 1.3, 0);
        stems.push(stem);
        root.add(stem);
      }

      return {
        root,
        defaultCameraPos: [0, 5.2, 13.5],
        defaultTarget: [0, 2.5, 0],
        update: ({ visualState }) => {
          const freq = Number(visualState.freq ?? 1.5);
          const amp = Number(visualState.amp ?? 1.8);
          const wl = Math.max(1, Number(visualState.wavelength ?? 6));
          const mode = String(visualState.mode ?? 'traveling');
          const t = Number(visualState.t ?? 0);
          const k = (2 * Math.PI) / wl;
          const omega = 2 * Math.PI * freq;

          for (let i = 0; i < beads.length; i++) {
            const x = i * 0.45;
            const yVal =
              mode === 'standing'
                ? 2 * amp * Math.sin(k * x) * Math.cos(omega * t)
                : amp * Math.sin(k * x - omega * t);
            const py = 2.8 + Math.max(-2.2, Math.min(2.6, yVal * 0.85));
            beads[i].position.y = py;
            stems[i].scale.set(1, Math.max(0.1, py), 1);
            stems[i].position.y = py * 0.5;
          }
        },
      };
    }

    case 'electric-circuits': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      // Circuit board chassis
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(13.5, 0.3, 8.5),
        new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.75 })
      );
      board.position.y = 0.15;
      root.add(board);

      // Battery cell on left
      const battery = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 2.2, 20),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.45, roughness: 0.3 })
      );
      battery.position.set(-4.8, 1.4, 0);
      root.add(battery);
      const battLabel = createLabelSprite('V Source', '#451a03', '#fde68a');
      battLabel.position.set(-4.8, 2.95, 0);
      root.add(battLabel);

      // Outer loop copper wire frame
      const wireMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.75, roughness: 0.25 });
      const topWire = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.12, 0.12), wireMat);
      topWire.position.set(0, 0.65, -2.8);
      const botWire = topWire.clone();
      botWire.position.set(0, 0.65, 2.8);
      const leftWire = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 5.6), wireMat);
      leftWire.position.set(-4.8, 0.65, 0);
      const rightWire = leftWire.clone();
      rightWire.position.set(4.8, 0.65, 0);
      const midBranch = leftWire.clone();
      midBranch.position.set(0.5, 0.65, 0);
      root.add(topWire, botWire, leftWire, rightWire, midBranch);

      // Resistor coils R1 & R2
      const r1Mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 1.9, 16),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35 })
      );
      r1Mesh.rotation.z = Math.PI / 2;
      const r2Mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 1.9, 16),
        new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.35 })
      );
      r2Mesh.rotation.z = Math.PI / 2;
      const r1Lbl = createLabelSprite('R₁', '#064e3b', '#6ee7b7');
      const r2Lbl = createLabelSprite('R₂', '#3b0764', '#e9d5ff');
      root.add(r1Mesh, r2Mesh, r1Lbl, r2Lbl);

      // Moving charge carriers (electrons)
      const electrons: THREE.Mesh[] = [];
      const eGeo = new THREE.SphereGeometry(0.18, 12, 12);
      const eMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.85 });
      for (let i = 0; i < 16; i++) {
        const em = new THREE.Mesh(eGeo, eMat);
        electrons.push(em);
        root.add(em);
      }

      return {
        root,
        defaultCameraPos: [0, 8.8, 10.5],
        defaultTarget: [0, 0.8, 0],
        update: ({ visualState, elapsedSec }) => {
          const isParallel = visualState.topology === 'parallel';
          midBranch.visible = isParallel;
          if (isParallel) {
            r1Mesh.rotation.set(0, Math.PI / 2, Math.PI / 2);
            r1Mesh.position.set(0.5, 0.9, 0);
            r2Mesh.rotation.set(0, Math.PI / 2, Math.PI / 2);
            r2Mesh.position.set(4.8, 0.9, 0);
            r1Lbl.position.set(0.5, 2.0, 0);
            r2Lbl.position.set(4.8, 2.0, 0);
          } else {
            r1Mesh.rotation.set(0, 0, Math.PI / 2);
            r1Mesh.position.set(-1.5, 0.9, -2.8);
            r2Mesh.rotation.set(0, 0, Math.PI / 2);
            r2Mesh.position.set(2.2, 0.9, -2.8);
            r1Lbl.position.set(-1.5, 2.0, -2.8);
            r2Lbl.position.set(2.2, 2.0, -2.8);
          }

          const current = Math.min(8, Math.max(0.2, Number(visualState.totalCurrent ?? 1)));
          for (let i = 0; i < electrons.length; i++) {
            const p = ((i / electrons.length) + elapsedSec * current * 0.14) % 1;
            const seg = p * 4;
            let ex = 0;
            let ez = 0;
            if (seg < 1) {
              ex = -4.8 + seg * 9.6;
              ez = -2.8;
            } else if (seg < 2) {
              ex = 4.8;
              ez = -2.8 + (seg - 1) * 5.6;
            } else if (seg < 3) {
              ex = 4.8 - (seg - 2) * 9.6;
              ez = 2.8;
            } else {
              ex = -4.8;
              ez = 2.8 - (seg - 3) * 5.6;
            }
            electrons[i].position.set(ex, 0.72, ez);
          }
        },
      };
    }

    case 'work-energy-power': {
      const root = new THREE.Group();
      root.add(createFloorGrid(20, 20));

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.15, 9.5, 12),
        new THREE.MeshStandardMaterial({ color: 0x334155 })
      );
      shaft.position.set(-2.2, 4.75, 0);
      root.add(shaft);

      const weight = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.25 })
      );
      weight.position.set(-2.2, 5, 0);
      root.add(weight);

      // Live 3D PE & KE glowing energy bar columns
      const peBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1, 1.4),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 })
      );
      const keBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35 })
      );
      const peLbl = createLabelSprite('Potential (PE)', '#0c4a6e', '#7dd3fc');
      const keLbl = createLabelSprite('Kinetic (KE)', '#78350f', '#fde68a');
      peLbl.position.set(1.5, 8.8, 0);
      keLbl.position.set(3.8, 8.8, 0);
      root.add(peBar, keBar, peLbl, keLbl);

      return {
        root,
        defaultCameraPos: [2.5, 6.2, 13.5],
        defaultTarget: [0.5, 4.2, 0],
        update: ({ visualState }) => {
          const maxH = Math.max(1, Number(visualState.height ?? 18));
          const curH = Math.max(0, Number(visualState.curH ?? maxH * 0.5));
          const totalE = Math.max(1, Number(visualState.totalEnergy ?? 1000));
          const pe = Number(visualState.pe ?? totalE * 0.5);
          const ke = Number(visualState.ke ?? totalE * 0.5);

          weight.position.y = 0.8 + (curH / maxH) * 8.0;

          const peH = Math.max(0.2, (pe / totalE) * 7.8);
          const keH = Math.max(0.2, (ke / totalE) * 7.8);
          peBar.scale.set(1, peH, 1);
          peBar.position.set(1.5, peH * 0.5, 0);
          keBar.scale.set(1, keH, 1);
          keBar.position.set(3.8, keH * 0.5, 0);
        },
      };
    }

    default:
      return null;
  }
}

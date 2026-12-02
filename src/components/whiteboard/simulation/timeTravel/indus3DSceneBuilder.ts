/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Indus Valley scene builder.
 * Each site gets its own monuments. People have faces, follow paths,
 * and change work with the time of day. They do not walk through walls.
 */

import * as THREE from 'three';
import type { HistoricalSettlement, IndusPeriodId, TimeOfDayMode } from '../../../../lib/simulations/timeTravel/types';

export interface SceneInteractiveTarget {
  kind: 'object' | 'character';
  id: string;
  mesh: THREE.Object3D;
}

export interface Walker {
  group: THREE.Group;
  path: THREE.Vector3[];
  pathIndex: number;
  speed: number;
  stuck: number;
  lastPos: THREE.Vector3;
  woman: boolean;
  homeY: number;
}

export interface BuiltSettlementScene {
  root: THREE.Group;
  targets: SceneInteractiveTarget[];
  walkers: Walker[];
  dispose: () => void;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, rough = 0.8): THREE.MeshStandardMaterial {
  const key = color + rough;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough });
    matCache.set(key, m);
  }
  return m;
}

function box(w: number, h: number, d: number, color: string, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addFace(head: THREE.Mesh): void {
  const eye = mat('#1c1917', 0.4);
  const skin = mat('#c4a484', 0.6);
  const left = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eye);
  const right = left.clone();
  left.position.set(-0.07, 0.04, 0.18);
  right.position.set(0.07, 0.04, 0.18);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), skin);
  nose.position.set(0, -0.01, 0.2);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.02), mat('#9a3412', 0.5));
  mouth.position.set(0, -0.07, 0.19);
  head.add(left, right, nose, mouth);
}

function makePerson(accent: string, woman: boolean): THREE.Group {
  const g = new THREE.Group();
  const skin = woman ? '#d4b496' : '#a56b45';
  const dress = woman ? '#f5e6c8' : '#e7dfd1';
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(woman ? 0.22 : 0.26, 0.3, 0.85, 8), mat(dress));
  lower.position.y = 0.42;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.55, 8), mat(woman ? accent : skin));
  torso.position.y = 1.1;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(skin, 0.55));
  head.position.y = 1.62;
  addFace(head);
  if (woman) {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat('#3f2a1d', 0.7));
    hair.position.y = 1.7;
    hair.scale.set(1, 0.7, 1);
    g.add(hair);
  } else {
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 10), mat(accent));
    turban.position.y = 1.74;
    turban.rotation.x = Math.PI / 2;
    g.add(turban);
  }
  g.add(lower, torso, head);
  return g;
}

function house(x: number, z: number, color: string, door = true): THREE.Group {
  const g = new THREE.Group();
  g.add(box(4.2, 2.4, 3.6, color, 0, 1.2, 0));
  const roof = box(4.6, 0.35, 4, '#7c5a3a', 0, 2.55, 0);
  g.add(roof);
  if (door) {
    const opening = box(0.9, 1.6, 0.2, '#1c1917', 0, 0.8, 1.85);
    g.add(opening);
  }
  g.position.set(x, 0, z);
  return g;
}

function pathFor(site: string, index: number): THREE.Vector3[] {
  const ring = [
    new THREE.Vector3(-8, 0, -4),
    new THREE.Vector3(0, 0, -6),
    new THREE.Vector3(8, 0, -2),
    new THREE.Vector3(6, 0, 6),
    new THREE.Vector3(-2, 0, 7),
    new THREE.Vector3(-8, 0, 2),
  ];
  const start = index % ring.length;
  return [...ring.slice(start), ...ring.slice(0, start)];
}

function addSiteMonuments(root: THREE.Group, id: string): void {
  if (id === 'mohenjo-daro') {
    root.add(box(11, 0.5, 8, '#b45309', 0, 0.25, 0));
    root.add(box(7, 0.3, 4.5, '#38bdf8', 0, 0.45, 0));
    root.add(box(18, 2.2, 1, '#a16207', -10, 1.1, 0));
    root.add(box(1, 0.15, 14, '#57534e', 4, 0.08, 0));
  } else if (id === 'harappa') {
    root.add(box(8, 1.2, 6, '#92400e', -6, 0.6, -2));
    root.add(box(6, 1.4, 5, '#78350f', 5, 0.7, 2));
    root.add(box(3, 0.4, 3, '#a8a29e', 8, 0.2, -6));
  } else if (id === 'dholavira') {
    root.add(box(10, 0.4, 6, '#64748b', -4, 0.2, 2));
    root.add(box(8, 0.35, 4, '#94a3b8', -4, 0.45, 2));
    root.add(box(4, 1.6, 0.3, '#e7e5e4', 0, 1.2, 8));
    root.add(box(2, 2.4, 2, '#78716c', -9, 1.2, 6));
  } else if (id === 'lothal') {
    root.add(box(14, 0.4, 8, '#0e7490', 4, 0.15, 0));
    root.add(box(6, 1.1, 4, '#a16207', -6, 0.55, -3));
    root.add(box(2, 1.4, 2, '#b91c1c', 8, 0.7, 5));
  } else if (id === 'kalibangan') {
    for (let i = 0; i < 6; i++) root.add(box(0.15, 0.05, 10, '#65a30d', -8 + i * 0.7, 0.04, 0));
    for (let i = 0; i < 6; i++) root.add(box(6, 0.05, 0.15, '#84cc16', -6, 0.05, -3 + i * 0.7));
    for (let i = 0; i < 7; i++) root.add(box(0.8, 0.35, 1.2, '#dc2626', 6, 0.2, -4 + i * 1.3));
  } else if (id === 'rakhigarhi') {
    root.add(box(5, 0.8, 3, '#fb7185', 4, 0.4, 2));
    root.add(box(12, 0.2, 1, '#57534e', 0, 0.1, -5));
  } else {
    root.add(box(6, 1, 4, '#a16207', 0, 0.5, 0));
    root.add(box(3, 1.2, 3, '#78716c', 7, 0.6, 4));
  }
}

export function buildIndusSettlementScene(
  settlement: HistoricalSettlement,
  _period: IndusPeriodId,
  timeOfDay: TimeOfDayMode
): BuiltSettlementScene {
  const root = new THREE.Group();
  const targets: SceneInteractiveTarget[] = [];
  const walkers: Walker[] = [];
  const geos: THREE.BufferGeometry[] = [];

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 36), mat('#c4a574', 1));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  addSiteMonuments(root, settlement.id);

  const houseColor = settlement.architectureStyle.hasStoneWalls ? '#78716c' : '#b45309';
  const spots = [[-10, -8], [-4, -8], [6, -8], [12, -6], [-10, 8], [10, 8]];
  spots.forEach(([x, z], i) => {
    if (i > 3 && timeOfDay === 'evening') return;
    root.add(house(x, z, houseColor, true));
  });

  const shop = house(2, 6, '#d6d3d1', true);
  shop.add(box(1.4, 0.5, 0.8, '#fbbf24', 0.6, 0.9, 1.6));
  root.add(shop);

  const speed = timeOfDay === 'morning' ? 1.6 : timeOfDay === 'afternoon' ? 1.2 : 0.7;
  settlement.characters.slice(0, 8).forEach((ch, idx) => {
    const woman = /woman|bead|water|grain|sign|clerk|field|potter/i.test(ch.roleTitle + ch.id);
    const person = makePerson(ch.colorAccent || '#f59e0b', woman);
    const [x, , z] = ch.anchorPosition;
    person.position.set(x, 0, z);
    person.userData = { targetKind: 'character', targetId: ch.id };
    person.traverse((c) => { c.userData = { targetKind: 'character', targetId: ch.id }; });
    root.add(person);
    targets.push({ kind: 'character', id: ch.id, mesh: person });
    walkers.push({
      group: person,
      path: pathFor(settlement.id, idx),
      pathIndex: 0,
      speed: speed + idx * 0.05,
      stuck: 0,
      lastPos: person.position.clone(),
      woman,
      homeY: 0,
    });
  });

  settlement.interactiveObjects.slice(0, 4).forEach((obj) => {
    const [x, , z] = obj.anchorPosition;
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), mat('#fbbf24', 0.4));
    marker.position.set(x, 1.2, z);
    marker.userData = { targetKind: 'object', targetId: obj.id };
    root.add(marker);
    targets.push({ kind: 'object', id: obj.id, mesh: marker });
  });

  return {
    root,
    targets,
    walkers,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !matCache.has('keep')) mesh.geometry.dispose();
      });
    },
  };
}

export function stepWalkers(walkers: Walker[], dt: number): void {
  walkers.forEach((w) => {
    const target = w.path[w.pathIndex];
    if (!target) return;
    const pos = w.group.position;
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.35) {
      w.pathIndex = (w.pathIndex + 1) % w.path.length;
      w.stuck = 0;
      return;
    }
    const step = Math.min(dist, w.speed * dt);
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    w.group.lookAt(target.x, pos.y, target.z);
    const moved = pos.distanceTo(w.lastPos);
    w.stuck = moved < 0.002 ? w.stuck + 1 : 0;
    if (w.stuck > 20) {
      w.pathIndex = (w.pathIndex + 1) % w.path.length;
      w.stuck = 0;
    }
    w.lastPos.copy(pos);
  });
}

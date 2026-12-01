/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared Three.js helpers, pre-allocated math utilities, and scene builder types
 * for all 41 Veylentra 3D Interactive STEM Simulations.
 */

import * as THREE from 'three';

export interface SimSceneUpdateArgs {
  visualState: Record<string, any>;
  params: Record<string, any>;
  elapsedSec: number;
  deltaSec: number;
}

export interface BuiltSim3DScene {
  root: THREE.Group;
  defaultCameraPos: [number, number, number];
  defaultTarget: [number, number, number];
  update: (args: SimSceneUpdateArgs) => void;
}

export type Sim3DSceneBuilder = (initialVisualState: Record<string, any>, initialParams: Record<string, any>) => BuiltSim3DScene;

// Reusable scratch math objects (never allocate inside requestAnimationFrame update loops)
const _upVec = new THREE.Vector3(0, 1, 0);
const _dirVec = new THREE.Vector3();
const _midVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export interface VectorArrow3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  head: THREE.Mesh;
}

export function createVectorArrow(colorHex: number, radius = 0.08): VectorArrow3D {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.2,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 10), mat);
  shaft.position.y = 0.5;
  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.4, 0.42, 12), mat);
  head.position.y = 1.15;
  group.add(shaft, head);
  return { group, shaft, head };
}

export function orientVectorArrow(
  arrow: VectorArrow3D,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxLength = 6
): void {
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.04) {
    arrow.group.visible = false;
    return;
  }
  arrow.group.visible = true;
  const clampedLen = Math.min(maxLength, Math.max(0.45, len));
  const shaftLen = Math.max(0.15, clampedLen - 0.38);
  arrow.group.position.set(ox, oy, oz);
  _dirVec.set(dx / len, dy / len, dz / len);
  _quat.setFromUnitVectors(_upVec, _dirVec);
  arrow.group.quaternion.copy(_quat);
  arrow.shaft.scale.set(1, shaftLen, 1);
  arrow.shaft.position.y = shaftLen * 0.5;
  arrow.head.position.y = shaftLen + 0.19;
}

export function createRodBetween(radius = 0.05, colorHex = 0x94a3b8): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius, radius, 1, 10);
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.4 });
  return new THREE.Mesh(geo, mat);
}

export function positionRodBetween(
  rod: THREE.Mesh,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
): void {
  _dirVec.set(bx - ax, by - ay, bz - az);
  const len = _dirVec.length();
  if (len < 0.005) {
    rod.visible = false;
    return;
  }
  rod.visible = true;
  _midVec.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
  rod.position.copy(_midVec);
  _dirVec.divideScalar(len);
  rod.quaternion.setFromUnitVectors(_upVec, _dirVec);
  rod.scale.set(1, len, 1);
}

export function createLabelSprite(text: string, bgHex = '#0f172a', textHex = '#e2e8f0'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.roundRect(6, 6, 244, 60, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = textHex;
    ctx.font = 'bold 28px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 14), 128, 37);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.9, 0.54, 1);
  return sprite;
}

export function createFloorGrid(size = 24, divisions = 24): THREE.Group {
  const grp = new THREE.Group();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.92, metalness: 0.08 })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.02;
  plane.receiveShadow = true;
  const grid = new THREE.GridHelper(size, divisions, 0x334155, 0x172033);
  grp.add(plane, grid);
  return grp;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj: any) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of materials) {
      if (!mat) continue;
      for (const val of Object.values(mat)) {
        if (val && typeof (val as any).dispose === 'function') {
          (val as any).dispose();
        }
      }
      if (typeof mat.dispose === 'function') mat.dispose();
    }
  });
}

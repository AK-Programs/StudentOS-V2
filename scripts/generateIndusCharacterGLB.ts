/**
 * Procedural Rigged GLTF/GLB Generator for Indus Valley Citizens (Male & Female)
 * Produces:
 *   - /public/models/indus_male.glb
 *   - /public/models/indus_female.glb
 *   - /public/models/indus_character.glb (backwards-compat fallback)
 * Each model features an 11-bone humanoid Skeleton, detailed face (eyes with sclera/pupils,
 * eyebrows, nose, mouth), culturally distinct attire, and Idle / Walk / Work AnimationClips.
 *
 * Run with: npx tsx scripts/generateIndusCharacterGLB.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

if (typeof (globalThis as any).FileReader === 'undefined') {
  (globalThis as any).FileReader = class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onload: (() => void) | null = null;
    onloadend: (() => void) | null = null;
    onerror: ((err: unknown) => void) | null = null;

    readAsArrayBuffer(blob: Blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          this.onload?.();
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }

    readAsDataURL(blob: Blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          const mime = blob.type || 'application/octet-stream';
          this.result = `data:${mime};base64,${b64}`;
          this.onload?.();
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
  };
}

function tagBonePart(
  rawGeo: THREE.BufferGeometry,
  boneIdxA: number,
  colorHex: string,
  boneIdxB = 0,
  weightB = 0
): THREE.BufferGeometry {
  const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  const posAttr = geo.getAttribute('position');
  const count = posAttr.count;
  const col = new THREE.Color(colorHex);

  const colors = new Float32Array(count * 3);
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const wA = 1.0 - weightB;
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;

    skinIndices[i * 4] = boneIdxA;
    skinIndices[i * 4 + 1] = boneIdxB;
    skinIndices[i * 4 + 2] = 0;
    skinIndices[i * 4 + 3] = 0;

    skinWeights[i * 4] = wA;
    skinWeights[i * 4 + 1] = weightB;
    skinWeights[i * 4 + 2] = 0;
    skinWeights[i * 4 + 3] = 0;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeights, 4));
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  geo.deleteAttribute('uv');
  return geo;
}

function buildRigSkeleton(): { hips: THREE.Bone; bones: THREE.Bone[] } {
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.88, 0);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.14, 0);
  hips.add(spine);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.44, 0);
  spine.add(head);

  const armL = new THREE.Bone();
  armL.name = 'ArmL';
  armL.position.set(-0.24, 0.30, 0);
  spine.add(armL);

  const forearmL = new THREE.Bone();
  forearmL.name = 'ForearmL';
  forearmL.position.set(0, -0.26, 0);
  armL.add(forearmL);

  const armR = new THREE.Bone();
  armR.name = 'ArmR';
  armR.position.set(0.24, 0.30, 0);
  spine.add(armR);

  const forearmR = new THREE.Bone();
  forearmR.name = 'ForearmR';
  forearmR.position.set(0, -0.26, 0);
  armR.add(forearmR);

  const thighL = new THREE.Bone();
  thighL.name = 'ThighL';
  thighL.position.set(-0.10, -0.04, 0);
  hips.add(thighL);

  const shinL = new THREE.Bone();
  shinL.name = 'ShinL';
  shinL.position.set(0, -0.38, 0);
  thighL.add(shinL);

  const thighR = new THREE.Bone();
  thighR.name = 'ThighR';
  thighR.position.set(0.10, -0.04, 0);
  hips.add(thighR);

  const shinR = new THREE.Bone();
  shinR.name = 'ShinR';
  shinR.position.set(0, -0.38, 0);
  thighR.add(shinR);

  return {
    hips,
    bones: [hips, spine, head, armL, forearmL, armR, forearmR, thighL, shinL, thighR, shinR],
  };
}

function addFacialDetails(
  parts: THREE.BufferGeometry[],
  skinColor: string,
  lipColor: string,
  headY: number,
  isMale: boolean
) {
  const neckGeo = new THREE.CylinderGeometry(isMale ? 0.068 : 0.056, isMale ? 0.08 : 0.066, 0.14, 10);
  neckGeo.translate(0, headY - 0.19, 0);
  parts.push(tagBonePart(neckGeo, 2, skinColor, 1, 0.35));

  const headGeo = new THREE.SphereGeometry(0.172, 18, 16);
  headGeo.scale(isMale ? 0.96 : 0.91, 1.08, 0.98);
  headGeo.translate(0, headY, 0);
  parts.push(tagBonePart(headGeo, 2, skinColor));

  [-0.16, 0.16].forEach((ex) => {
    const ear = new THREE.SphereGeometry(0.03, 8, 8);
    ear.scale(0.55, 1.1, 0.7);
    ear.translate(ex, headY - 0.01, -0.01);
    parts.push(tagBonePart(ear, 2, skinColor));
  });

  [-0.056, 0.056].forEach((ex) => {
    const sclera = new THREE.SphereGeometry(0.026, 10, 10);
    sclera.scale(1.15, 0.88, 0.55);
    sclera.translate(ex, headY + 0.022, 0.146);
    parts.push(tagBonePart(sclera, 2, '#f8fafc'));

    const pupil = new THREE.SphereGeometry(0.016, 8, 8);
    pupil.scale(1.0, 1.0, 0.6);
    pupil.translate(ex, headY + 0.022, 0.157);
    parts.push(tagBonePart(pupil, 2, '#1c1512'));

    const brow = new THREE.BoxGeometry(0.055, 0.013, 0.018);
    brow.rotateZ(ex < 0 ? 0.08 : -0.08);
    brow.translate(ex, headY + 0.055, 0.15);
    parts.push(tagBonePart(brow, 2, '#241a15'));
  });

  const noseBridge = new THREE.BoxGeometry(0.024, 0.052, 0.036);
  noseBridge.rotateX(-0.18);
  noseBridge.translate(0, headY - 0.002, 0.166);
  parts.push(tagBonePart(noseBridge, 2, skinColor));

  const noseTip = new THREE.SphereGeometry(0.018, 8, 8);
  noseTip.translate(0, headY - 0.025, 0.174);
  parts.push(tagBonePart(noseTip, 2, skinColor));

  const mouth = new THREE.CapsuleGeometry(0.012, 0.042, 4, 8);
  mouth.rotateZ(Math.PI / 2);
  mouth.translate(0, headY - 0.068, 0.156);
  parts.push(tagBonePart(mouth, 2, lipColor));
}

function buildAnimationClips(): THREE.AnimationClip[] {
  const qIdentity = new THREE.Quaternion();
  const qHeadLeft = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, 0.14, 0));
  const qHeadRight = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.02, -0.14, 0));
  const qArmIdleA = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0.06));
  const qArmIdleB = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0, 0.08));

  const idleClip = new THREE.AnimationClip('Idle', 2.4, [
    new THREE.QuaternionKeyframeTrack('Head.quaternion', [0, 0.8, 1.6, 2.4], [
      ...qIdentity.toArray(),
      ...qHeadLeft.toArray(),
      ...qHeadRight.toArray(),
      ...qIdentity.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ArmL.quaternion', [0, 1.2, 2.4], [
      ...qArmIdleA.toArray(),
      ...qArmIdleB.toArray(),
      ...qArmIdleA.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ArmR.quaternion', [0, 1.2, 2.4], [
      ...qArmIdleB.toArray(),
      ...qArmIdleA.toArray(),
      ...qArmIdleB.toArray(),
    ]),
  ]);

  const walkTimes = [0, 0.28, 0.56, 0.84, 1.12];
  const legFwd = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0, 0));
  const legBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0));
  const armFwd = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, 0, 0.06));
  const armBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.38, 0, 0.06));
  const kneeBend = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, 0, 0));

  const walkClip = new THREE.AnimationClip('Walk', 1.12, [
    new THREE.QuaternionKeyframeTrack('ThighL.quaternion', walkTimes, [
      ...legFwd.toArray(),
      ...qIdentity.toArray(),
      ...legBack.toArray(),
      ...qIdentity.toArray(),
      ...legFwd.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ThighR.quaternion', walkTimes, [
      ...legBack.toArray(),
      ...qIdentity.toArray(),
      ...legFwd.toArray(),
      ...qIdentity.toArray(),
      ...legBack.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ShinL.quaternion', walkTimes, [
      ...qIdentity.toArray(),
      ...kneeBend.toArray(),
      ...qIdentity.toArray(),
      ...qIdentity.toArray(),
      ...qIdentity.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ShinR.quaternion', walkTimes, [
      ...qIdentity.toArray(),
      ...qIdentity.toArray(),
      ...qIdentity.toArray(),
      ...kneeBend.toArray(),
      ...qIdentity.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ArmL.quaternion', walkTimes, [
      ...armBack.toArray(),
      ...qIdentity.toArray(),
      ...armFwd.toArray(),
      ...qIdentity.toArray(),
      ...armBack.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ArmR.quaternion', walkTimes, [
      ...armFwd.toArray(),
      ...qIdentity.toArray(),
      ...armBack.toArray(),
      ...qIdentity.toArray(),
      ...armFwd.toArray(),
    ]),
  ]);

  const qWorkDown = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, 0.15, 0));
  const qWorkUp = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, -0.1, 0));
  const qForearmWork = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, 0));
  const qSpineLean = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0, 0));

  const workClip = new THREE.AnimationClip('Work', 1.4, [
    new THREE.QuaternionKeyframeTrack('Spine.quaternion', [0, 0.7, 1.4], [
      ...qIdentity.toArray(),
      ...qSpineLean.toArray(),
      ...qIdentity.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ArmR.quaternion', [0, 0.7, 1.4], [
      ...qWorkUp.toArray(),
      ...qWorkDown.toArray(),
      ...qWorkUp.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ArmL.quaternion', [0, 0.7, 1.4], [
      ...qWorkDown.toArray(),
      ...qWorkUp.toArray(),
      ...qWorkDown.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ForearmR.quaternion', [0, 1.4], [
      ...qForearmWork.toArray(),
      ...qForearmWork.toArray(),
    ]),
    new THREE.QuaternionKeyframeTrack('ForearmL.quaternion', [0, 1.4], [
      ...qForearmWork.toArray(),
      ...qForearmWork.toArray(),
    ]),
  ]);

  return [idleClip, walkClip, workClip];
}

function buildMaleGeometryParts(): THREE.BufferGeometry[] {
  const skin = '#9c6244';
  const parts: THREE.BufferGeometry[] = [];

  const pelvisGeo = new THREE.CapsuleGeometry(0.19, 0.14, 6, 12);
  pelvisGeo.scale(1.12, 0.9, 0.86);
  pelvisGeo.translate(0, 0.84, 0);
  parts.push(tagBonePart(pelvisGeo, 0, '#f3ebd8'));

  const beltGeo = new THREE.TorusGeometry(0.198, 0.038, 8, 18);
  beltGeo.rotateX(Math.PI / 2);
  beltGeo.translate(0, 0.94, 0);
  parts.push(tagBonePart(beltGeo, 0, '#d97706'));

  const torsoGeo = new THREE.CapsuleGeometry(0.185, 0.26, 6, 12);
  torsoGeo.scale(1.16, 1.0, 0.84);
  torsoGeo.translate(0, 1.16, 0);
  parts.push(tagBonePart(torsoGeo, 1, skin, 0, 0.2));

  const shawlGeo = new THREE.CylinderGeometry(0.215, 0.235, 0.34, 14, 1, false, 0.2, Math.PI * 1.45);
  shawlGeo.rotateY(0.45);
  shawlGeo.translate(0, 1.18, 0);
  parts.push(tagBonePart(shawlGeo, 1, '#e8dfd1'));

  addFacialDetails(parts, skin, '#733e2b', 1.63, true);

  const beardGeo = new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44);
  beardGeo.scale(0.92, 0.95, 0.95);
  beardGeo.translate(0, 1.615, 0.025);
  parts.push(tagBonePart(beardGeo, 2, '#241a15'));

  const hairCap = new THREE.SphereGeometry(0.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  hairCap.rotateX(-0.22);
  hairCap.translate(0, 1.64, -0.01);
  parts.push(tagBonePart(hairCap, 2, '#241a15'));

  const hairBun = new THREE.SphereGeometry(0.068, 10, 10);
  hairBun.translate(0, 1.60, -0.17);
  parts.push(tagBonePart(hairBun, 2, '#241a15'));

  const headbandGeo = new THREE.TorusGeometry(0.166, 0.018, 6, 18);
  headbandGeo.rotateX(Math.PI / 2 - 0.12);
  headbandGeo.translate(0, 1.69, 0);
  parts.push(tagBonePart(headbandGeo, 2, '#f59e0b'));

  const upperArmL = new THREE.CapsuleGeometry(0.054, 0.16, 5, 10);
  upperArmL.translate(-0.24, 1.24, 0);
  parts.push(tagBonePart(upperArmL, 3, skin));

  const lowerArmL = new THREE.CapsuleGeometry(0.046, 0.17, 5, 10);
  lowerArmL.translate(-0.24, 0.99, 0);
  parts.push(tagBonePart(lowerArmL, 4, skin));

  const handL = new THREE.SphereGeometry(0.048, 8, 8);
  handL.translate(-0.24, 0.85, 0);
  parts.push(tagBonePart(handL, 4, skin));

  const upperArmR = new THREE.CapsuleGeometry(0.054, 0.16, 5, 10);
  upperArmR.translate(0.24, 1.24, 0);
  parts.push(tagBonePart(upperArmR, 5, skin));

  const bangleGeo = new THREE.TorusGeometry(0.052, 0.012, 6, 12);
  bangleGeo.rotateX(Math.PI / 2);
  bangleGeo.translate(0.24, 1.07, 0);
  parts.push(tagBonePart(bangleGeo, 6, '#f5f0e6'));

  const lowerArmR = new THREE.CapsuleGeometry(0.046, 0.17, 5, 10);
  lowerArmR.translate(0.24, 0.99, 0);
  parts.push(tagBonePart(lowerArmR, 6, skin));

  const handR = new THREE.SphereGeometry(0.048, 8, 8);
  handR.translate(0.24, 0.85, 0);
  parts.push(tagBonePart(handR, 6, skin));

  [-0.1, 0.1].forEach((lx, sideIdx) => {
    const thighBone = sideIdx === 0 ? 7 : 9;
    const shinBone = sideIdx === 0 ? 8 : 10;

    const thighGeo = new THREE.CapsuleGeometry(0.068, 0.24, 5, 10);
    thighGeo.translate(lx, 0.62, 0);
    parts.push(tagBonePart(thighGeo, thighBone, '#f3ebd8'));

    const shinGeo = new THREE.CapsuleGeometry(0.052, 0.26, 5, 10);
    shinGeo.translate(lx, 0.24, 0);
    parts.push(tagBonePart(shinGeo, shinBone, skin));

    const footGeo = new THREE.CapsuleGeometry(0.05, 0.08, 4, 8);
    footGeo.rotateX(Math.PI / 2);
    footGeo.translate(lx, 0.05, 0.05);
    parts.push(tagBonePart(footGeo, shinBone, '#78482c'));
  });

  return parts;
}

function buildFemaleGeometryParts(): THREE.BufferGeometry[] {
  const skin = '#a86d4c';
  const parts: THREE.BufferGeometry[] = [];

  const skirtTop = new THREE.CylinderGeometry(0.18, 0.28, 0.56, 16);
  skirtTop.translate(0, 0.66, 0);
  parts.push(tagBonePart(skirtTop, 0, '#c84b31'));

  const skirtHem = new THREE.TorusGeometry(0.275, 0.022, 6, 18);
  skirtHem.rotateX(Math.PI / 2);
  skirtHem.translate(0, 0.39, 0);
  parts.push(tagBonePart(skirtHem, 0, '#f59e0b'));

  const beltGeo = new THREE.TorusGeometry(0.182, 0.032, 8, 18);
  beltGeo.rotateX(Math.PI / 2);
  beltGeo.translate(0, 0.94, 0);
  parts.push(tagBonePart(beltGeo, 0, '#fbbf24'));

  const torsoGeo = new THREE.CapsuleGeometry(0.155, 0.25, 6, 12);
  torsoGeo.scale(0.98, 1.0, 0.78);
  torsoGeo.translate(0, 1.16, 0);
  parts.push(tagBonePart(torsoGeo, 1, '#e11d48', 0, 0.2));

  const sariDrape = new THREE.CylinderGeometry(0.175, 0.195, 0.32, 14, 1, false, -0.3, Math.PI * 1.25);
  sariDrape.rotateZ(0.18);
  sariDrape.translate(0, 1.18, 0);
  parts.push(tagBonePart(sariDrape, 1, '#fef3c7'));

  const necklace = new THREE.TorusGeometry(0.125, 0.022, 6, 16);
  necklace.rotateX(Math.PI / 2 + 0.18);
  necklace.translate(0, 1.38, 0.04);
  parts.push(tagBonePart(necklace, 1, '#dc2626'));

  addFacialDetails(parts, skin, '#a33b3b', 1.61, false);

  const hairCap = new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairCap.rotateX(-0.2);
  hairCap.translate(0, 1.63, -0.01);
  parts.push(tagBonePart(hairCap, 2, '#1f1612'));

  const braid = new THREE.CapsuleGeometry(0.048, 0.22, 5, 8);
  braid.rotateX(0.18);
  braid.translate(0, 1.48, -0.17);
  parts.push(tagBonePart(braid, 2, '#1f1612'));

  const fanCrest = new THREE.CylinderGeometry(0.17, 0.09, 0.09, 10, 1, false, -0.9, 1.8);
  fanCrest.rotateX(0.28);
  fanCrest.translate(0, 1.77, -0.02);
  parts.push(tagBonePart(fanCrest, 2, '#b45309'));

  [-0.145, 0.145].forEach((rx) => {
    const rosette = new THREE.CylinderGeometry(0.042, 0.042, 0.022, 10);
    rosette.rotateZ(Math.PI / 2);
    rosette.translate(rx, 1.68, 0.03);
    parts.push(tagBonePart(rosette, 2, '#fbbf24'));
  });

  const upperArmL = new THREE.CapsuleGeometry(0.044, 0.16, 5, 10);
  upperArmL.translate(-0.21, 1.24, 0);
  parts.push(tagBonePart(upperArmL, 3, skin));

  const lowerArmL = new THREE.CapsuleGeometry(0.038, 0.17, 5, 10);
  lowerArmL.translate(-0.21, 0.99, 0);
  parts.push(tagBonePart(lowerArmL, 4, skin));

  for (let b = 0; b < 4; b++) {
    const bangle = new THREE.TorusGeometry(0.046, 0.009, 6, 12);
    bangle.rotateX(Math.PI / 2);
    bangle.translate(-0.21, 0.92 + b * 0.032, 0);
    parts.push(tagBonePart(bangle, 4, '#f8fafc'));
  }

  const handL = new THREE.SphereGeometry(0.042, 8, 8);
  handL.translate(-0.21, 0.85, 0);
  parts.push(tagBonePart(handL, 4, skin));

  const upperArmR = new THREE.CapsuleGeometry(0.044, 0.16, 5, 10);
  upperArmR.translate(0.21, 1.24, 0);
  parts.push(tagBonePart(upperArmR, 5, skin));

  const lowerArmR = new THREE.CapsuleGeometry(0.038, 0.17, 5, 10);
  lowerArmR.translate(0.21, 0.99, 0);
  parts.push(tagBonePart(lowerArmR, 6, skin));

  for (let b = 0; b < 3; b++) {
    const bangle = new THREE.TorusGeometry(0.046, 0.009, 6, 12);
    bangle.rotateX(Math.PI / 2);
    bangle.translate(0.21, 0.92 + b * 0.032, 0);
    parts.push(tagBonePart(bangle, 6, '#f8fafc'));
  }

  const handR = new THREE.SphereGeometry(0.042, 8, 8);
  handR.translate(0.21, 0.85, 0);
  parts.push(tagBonePart(handR, 6, skin));

  [-0.085, 0.085].forEach((lx, sideIdx) => {
    const thighBone = sideIdx === 0 ? 7 : 9;
    const shinBone = sideIdx === 0 ? 8 : 10;

    const thighGeo = new THREE.CapsuleGeometry(0.056, 0.22, 5, 10);
    thighGeo.translate(lx, 0.60, 0);
    parts.push(tagBonePart(thighGeo, thighBone, '#c84b31'));

    const shinGeo = new THREE.CapsuleGeometry(0.044, 0.26, 5, 10);
    shinGeo.translate(lx, 0.23, 0);
    parts.push(tagBonePart(shinGeo, shinBone, skin));

    const anklet = new THREE.TorusGeometry(0.048, 0.011, 6, 12);
    anklet.rotateX(Math.PI / 2);
    anklet.translate(lx, 0.11, 0);
    parts.push(tagBonePart(anklet, shinBone, '#fbbf24'));

    const footGeo = new THREE.CapsuleGeometry(0.044, 0.07, 4, 8);
    footGeo.rotateX(Math.PI / 2);
    footGeo.translate(lx, 0.045, 0.045);
    parts.push(tagBonePart(footGeo, shinBone, '#78482c'));
  });

  return parts;
}

async function exportModel(
  outPath: string,
  parts: THREE.BufferGeometry[],
  meshName: string,
  animations: THREE.AnimationClip[]
) {
  const mergedGeo = mergeGeometries(parts, false);
  mergedGeo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.05,
  });

  const { hips, bones } = buildRigSkeleton();
  const skinnedMesh = new THREE.SkinnedMesh(mergedGeo, mat);
  skinnedMesh.name = meshName;
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;

  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.add(hips);
  skinnedMesh.bind(skeleton);

  const rootScene = new THREE.Scene();
  rootScene.name = `${meshName}Root`;
  rootScene.add(skinnedMesh);

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      rootScene,
      (res) => resolve(res as ArrayBuffer),
      (err) => reject(err),
      { binary: true, animations }
    );
  });

  fs.writeFileSync(outPath, Buffer.from(glbBuffer));
  console.log(`Generated ${outPath} (${glbBuffer.byteLength} bytes)`);
}

async function generate() {
  const outDir = path.resolve(process.cwd(), 'public/models');
  fs.mkdirSync(outDir, { recursive: true });
  const animations = buildAnimationClips();

  const maleParts = buildMaleGeometryParts();
  await exportModel(path.join(outDir, 'indus_male.glb'), maleParts, 'IndusMaleMesh', animations);
  await exportModel(path.join(outDir, 'indus_character.glb'), maleParts, 'IndusCharacterMesh', animations);

  const femaleParts = buildFemaleGeometryParts();
  await exportModel(path.join(outDir, 'indus_female.glb'), femaleParts, 'IndusFemaleMesh', animations);
}

generate().catch((e) => {
  console.error(e);
  process.exit(1);
});

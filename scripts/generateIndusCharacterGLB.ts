/**
 * Generates a real rigged binary .glb character model (`public/models/indus_character.glb`)
 * with hierarchical Three.js Bones, SkinnedMesh with skinIndices/skinWeights,
 * warm storybook proportions, and 3 AnimationClips: Idle, Walk, Work.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Polyfill FileReader in Node for GLTFExporter binary blob handling
if (typeof (globalThis as any).FileReader === 'undefined') {
  (globalThis as any).FileReader = class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onloadend: (() => void) | null = null;
    onload: (() => void) | null = null;
    readAsArrayBuffer(blob: Blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        this.onloadend?.();
        this.onload?.();
      });
    }
    readAsDataURL(blob: Blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        this.onloadend?.();
        this.onload?.();
      });
    }
  };
}

function tagBonePart(
  geo: THREE.BufferGeometry,
  boneIndex: number,
  colorHex: string,
  secondaryBoneIndex?: number,
  blendWeight = 0
): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  const count = nonIndexed.attributes.position.count;

  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const colors = new Float32Array(count * 3);
  const col = new THREE.Color(colorHex);

  const w0 = secondaryBoneIndex !== undefined ? 1 - blendWeight : 1;
  const w1 = secondaryBoneIndex !== undefined ? blendWeight : 0;

  for (let i = 0; i < count; i++) {
    skinIndices[i * 4 + 0] = boneIndex;
    skinIndices[i * 4 + 1] = secondaryBoneIndex ?? 0;
    skinIndices[i * 4 + 2] = 0;
    skinIndices[i * 4 + 3] = 0;

    skinWeights[i * 4 + 0] = w0;
    skinWeights[i * 4 + 1] = w1;
    skinWeights[i * 4 + 2] = 0;
    skinWeights[i * 4 + 3] = 0;

    colors[i * 3 + 0] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  nonIndexed.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndices, 4));
  nonIndexed.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeights, 4));
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return nonIndexed;
}

async function generate() {
  // Bone Hierarchy (Indices 0..10):
  // 0: Hips (root at y=0.84)
  // 1: Spine (y=0.22 relative to Hips)
  // 2: Head (y=0.44 relative to Spine)
  // 3: ArmL (x=-0.24, y=0.30 relative to Spine)
  // 4: ForearmL (y=-0.26 relative to ArmL)
  // 5: ArmR (x=0.24, y=0.30 relative to Spine)
  // 6: ForearmR (y=-0.26 relative to ArmR)
  // 7: ThighL (x=-0.10, y=-0.04 relative to Hips)
  // 8: ShinL (y=-0.38 relative to ThighL)
  // 9: ThighR (x=0.10, y=-0.04 relative to Hips)
  // 10: ShinR (y=-0.38 relative to ThighR)

  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.84, 0);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.22, 0);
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

  const bones = [hips, spine, head, armL, forearmL, armR, forearmR, thighL, shinL, thighR, shinR];

  // Build smooth storybook geometry positioned in world/bind pose (feet at y=0, total height ~1.76m)
  const parts: THREE.BufferGeometry[] = [];

  // Pelvis / Dhoti wrap (Bone 0)
  const pelvisGeo = new THREE.CapsuleGeometry(0.19, 0.14, 6, 12);
  pelvisGeo.scale(1.1, 0.9, 0.85);
  pelvisGeo.translate(0, 0.84, 0);
  parts.push(tagBonePart(pelvisGeo, 0, '#f3ebd8'));

  // Waist Sash (Bone 0)
  const beltGeo = new THREE.TorusGeometry(0.195, 0.038, 8, 18);
  beltGeo.rotateX(Math.PI / 2);
  beltGeo.translate(0, 0.94, 0);
  parts.push(tagBonePart(beltGeo, 0, '#d97706'));

  // Torso tunic (Bone 1)
  const torsoGeo = new THREE.CapsuleGeometry(0.18, 0.26, 6, 12);
  torsoGeo.scale(1.12, 1.0, 0.82);
  torsoGeo.translate(0, 1.16, 0);
  parts.push(tagBonePart(torsoGeo, 1, '#9c6244', 0, 0.2));

  // Draped Harappan Shawl across chest & left shoulder (Bone 1)
  const shawlGeo = new THREE.CylinderGeometry(0.21, 0.23, 0.34, 14, 1, false, 0.2, Math.PI * 1.45);
  shawlGeo.rotateY(0.45);
  shawlGeo.translate(0, 1.18, 0);
  parts.push(tagBonePart(shawlGeo, 1, '#e8dfd1'));

  // Neck (Bone 1 -> 2)
  const neckGeo = new THREE.CylinderGeometry(0.068, 0.08, 0.14, 10);
  neckGeo.translate(0, 1.44, 0);
  parts.push(tagBonePart(neckGeo, 2, '#9c6244', 1, 0.35));

  // Head - friendly rounded storybook sphere-oval (Bone 2)
  const headGeo = new THREE.SphereGeometry(0.175, 16, 14);
  headGeo.scale(0.95, 1.08, 0.98);
  headGeo.translate(0, 1.63, 0);
  parts.push(tagBonePart(headGeo, 2, '#9c6244'));

  // Stylized Eyes + Nose bridge for friendly clarity (Bone 2)
  const eyeL = new THREE.SphereGeometry(0.022, 8, 8);
  eyeL.translate(-0.06, 1.65, 0.155);
  parts.push(tagBonePart(eyeL, 2, '#1e1b18'));

  const eyeR = new THREE.SphereGeometry(0.022, 8, 8);
  eyeR.translate(0.06, 1.65, 0.155);
  parts.push(tagBonePart(eyeR, 2, '#1e1b18'));

  // Hair cap & back bun (Bone 2)
  const hairCap = new THREE.SphereGeometry(0.182, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairCap.rotateX(-0.22);
  hairCap.translate(0, 1.64, -0.01);
  parts.push(tagBonePart(hairCap, 2, '#29201b'));

  const hairBun = new THREE.SphereGeometry(0.072, 10, 10);
  hairBun.translate(0, 1.60, -0.17);
  parts.push(tagBonePart(hairBun, 2, '#29201b'));

  // Headband fillet & gold ornament (Bone 2)
  const headbandGeo = new THREE.TorusGeometry(0.165, 0.018, 6, 18);
  headbandGeo.rotateX(Math.PI / 2 - 0.12);
  headbandGeo.translate(0, 1.69, 0);
  parts.push(tagBonePart(headbandGeo, 2, '#f59e0b'));

  // Left Upper Arm (Bone 3)
  const upperArmL = new THREE.CapsuleGeometry(0.052, 0.16, 5, 10);
  upperArmL.translate(-0.24, 1.24, 0);
  parts.push(tagBonePart(upperArmL, 3, '#9c6244'));

  // Left Forearm & Hand (Bone 4)
  const lowerArmL = new THREE.CapsuleGeometry(0.045, 0.17, 5, 10);
  lowerArmL.translate(-0.24, 0.99, 0);
  parts.push(tagBonePart(lowerArmL, 4, '#9c6244'));

  const handL = new THREE.SphereGeometry(0.048, 8, 8);
  handL.translate(-0.24, 0.85, 0);
  parts.push(tagBonePart(handL, 4, '#9c6244'));

  // Right Upper Arm (Bone 5)
  const upperArmR = new THREE.CapsuleGeometry(0.052, 0.16, 5, 10);
  upperArmR.translate(0.24, 1.24, 0);
  parts.push(tagBonePart(upperArmR, 5, '#9c6244'));

  // Right Forearm, Shell Bangles & Hand (Bone 6)
  const bangleGeo = new THREE.TorusGeometry(0.052, 0.012, 6, 12);
  bangleGeo.rotateX(Math.PI / 2);
  bangleGeo.translate(0.24, 1.07, 0);
  parts.push(tagBonePart(bangleGeo, 6, '#f5f0e6'));

  const lowerArmR = new THREE.CapsuleGeometry(0.045, 0.17, 5, 10);
  lowerArmR.translate(0.24, 0.99, 0);
  parts.push(tagBonePart(lowerArmR, 6, '#9c6244'));

  const handR = new THREE.SphereGeometry(0.048, 8, 8);
  handR.translate(0.24, 0.85, 0);
  parts.push(tagBonePart(handR, 6, '#9c6244'));

  // Left Thigh & Draped Fold (Bone 7)
  const thighLGeo = new THREE.CapsuleGeometry(0.068, 0.24, 5, 10);
  thighLGeo.translate(-0.10, 0.62, 0);
  parts.push(tagBonePart(thighLGeo, 7, '#f3ebd8'));

  // Left Shin & Sandal Foot (Bone 8)
  const shinLGeo = new THREE.CapsuleGeometry(0.052, 0.26, 5, 10);
  shinLGeo.translate(-0.10, 0.24, 0);
  parts.push(tagBonePart(shinLGeo, 8, '#9c6244'));

  const footLGeo = new THREE.CapsuleGeometry(0.05, 0.08, 4, 8);
  footLGeo.rotateX(Math.PI / 2);
  footLGeo.translate(-0.10, 0.05, 0.05);
  parts.push(tagBonePart(footLGeo, 8, '#78482c'));

  // Right Thigh (Bone 9)
  const thighRGeo = new THREE.CapsuleGeometry(0.068, 0.24, 5, 10);
  thighRGeo.translate(0.10, 0.62, 0);
  parts.push(tagBonePart(thighRGeo, 9, '#f3ebd8'));

  // Right Shin & Sandal Foot (Bone 10)
  const shinRGeo = new THREE.CapsuleGeometry(0.052, 0.26, 5, 10);
  shinRGeo.translate(0.10, 0.24, 0);
  parts.push(tagBonePart(shinRGeo, 10, '#9c6244'));

  const footRGeo = new THREE.CapsuleGeometry(0.05, 0.08, 4, 8);
  footRGeo.rotateX(Math.PI / 2);
  footRGeo.translate(0.10, 0.05, 0.05);
  parts.push(tagBonePart(footRGeo, 10, '#78482c'));

  const mergedGeo = mergeGeometries(parts, false);
  mergedGeo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });

  const skinnedMesh = new THREE.SkinnedMesh(mergedGeo, mat);
  skinnedMesh.name = 'IndusCharacterMesh';
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;

  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.add(hips);
  skinnedMesh.bind(skeleton);

  // Create AnimationClips (Idle, Walk, Work)
  // 1. Idle Animation (2.0s subtle breathing & head look)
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
    new THREE.QuaternionKeyframeTrack('ArmR.quaternion', [0, 1.2, 2.4], [
      ...qArmIdleA.toArray(),
      ...qArmIdleB.toArray(),
      ...qArmIdleA.toArray(),
    ]),
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.2, 2.4], [
      0, 0.84, 0,
      0, 0.855, 0,
      0, 0.84, 0,
    ]),
  ]);

  // 2. Walk Animation (0.9s crisp stride cycle)
  const walkTimes = [0, 0.225, 0.45, 0.675, 0.9];
  const legFwd = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0, 0));
  const legBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, 0, 0));
  const kneeBend = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, 0, 0));
  const armFwd = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, 0, 0.06));
  const armBack = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.38, 0, 0.06));

  const walkClip = new THREE.AnimationClip('Walk', 0.9, [
    new THREE.VectorKeyframeTrack('Hips.position', walkTimes, [
      0, 0.84, 0,
      0, 0.88, 0,
      0, 0.84, 0,
      0, 0.88, 0,
      0, 0.84, 0,
    ]),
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

  // 3. Work Animation (1.4s crafting / trading / farming motion)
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

  const rootScene = new THREE.Scene();
  rootScene.name = 'IndusCharacterRoot';
  rootScene.add(skinnedMesh);

  const outDir = path.resolve(process.cwd(), 'public/models');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'indus_character.glb');

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      rootScene,
      (res) => resolve(res as ArrayBuffer),
      (err) => reject(err),
      { binary: true, animations: [idleClip, walkClip, workClip] }
    );
  });

  fs.writeFileSync(outPath, Buffer.from(glbBuffer));
  console.log(`Generated ${outPath} (${glbBuffer.byteLength} bytes)`);
}

generate().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Calibrated GLB Asset Loader for 3D Vehicle & Train Simulation
 * - Uses single shared Three.js runtime (DRACOLoader + KTX2Loader + MeshoptDecoder)
 * - Calibrates every GLB's local forward axis to +Z, grounds wheels flush at y = 0,
 *   centers XZ bounding box at (0, 0), and scales length to match physics dimensions.
 * - Extracts wheel spin nodes & front-wheel steering pivots cleanly.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { VehicleKind } from './engines/vehicleDynamicsEngine';

export type VehicleAssetRole = VehicleKind | 'train_coach';

export interface VehicleModelConfig {
  role: VehicleAssetRole;
  label: string;
  urlDesktop: string;
  urlMobile: string;
  localForwardAxis: '+Z' | '-Z' | '+X' | '-X';
  calibrationYawRad: number; // Rotation applied to align raw GLB forward axis onto canonical +Z
  targetLengthM: number;
  license: string;
  attribution: string;
}

export const VEHICLE_MODEL_CONFIGS: Record<VehicleAssetRole, VehicleModelConfig> = {
  sedan: {
    role: 'sedan',
    label: 'Family Sedan GT',
    urlDesktop: '/models/vehicles/family-sedan-lod1.glb',
    urlMobile: '/models/vehicles/family-sedan-lod2.glb',
    localForwardAxis: '+Z',
    calibrationYawRad: 0,
    targetLengthM: 4.9,
    license: 'CC0 1.0',
    attribution: 'Tevy Project (family-sedan)',
  },
  sports: {
    role: 'sports',
    label: 'Hypercar RS',
    urlDesktop: '/models/vehicles/hypercar.glb',
    urlMobile: '/models/vehicles/hypercar.glb',
    localForwardAxis: '+Z',
    calibrationYawRad: 0,
    targetLengthM: 4.7,
    license: 'CC BY 4.0',
    attribution: 'drcollect/collect-cars (hypercar.glb)',
  },
  truck: {
    role: 'truck',
    label: 'Heavy Pickup Hauler',
    urlDesktop: '/models/vehicles/pickup-truck-lod1.glb',
    urlMobile: '/models/vehicles/pickup-truck-lod2.glb',
    localForwardAxis: '+Z',
    calibrationYawRad: 0,
    targetLengthM: 5.5,
    license: 'CC0 1.0',
    attribution: 'Tevy Project (pickup-truck)',
  },
  ev: {
    role: 'ev',
    label: 'Electric GT Prototype',
    urlDesktop: '/models/vehicles/electric-gt-lod1.glb',
    urlMobile: '/models/vehicles/electric-gt-lod2.glb',
    localForwardAxis: '+Z',
    calibrationYawRad: 0,
    targetLengthM: 4.7,
    license: 'CC0 1.0',
    attribution: 'Tevy Project (electric-gt)',
  },
  train: {
    role: 'train',
    label: 'Diesel-Electric Locomotive',
    urlDesktop: '/models/vehicles/diesel-locomotive-lod1.glb',
    urlMobile: '/models/vehicles/diesel-locomotive-lod2.glb',
    localForwardAxis: '+Z',
    calibrationYawRad: 0,
    targetLengthM: 15.6,
    license: 'CC0 1.0',
    attribution: 'Tevy Project (diesel-locomotive)',
  },
  train_coach: {
    role: 'train_coach',
    label: 'Passenger Rail Coach',
    urlDesktop: '/models/vehicles/passenger-coach-lod1.glb',
    urlMobile: '/models/vehicles/passenger-coach-lod2.glb',
    localForwardAxis: '+Z',
    calibrationYawRad: 0,
    targetLengthM: 14.4,
    license: 'CC0 1.0',
    attribution: 'Tevy Project (passenger-coach)',
  },
};

export interface CalibratedVehicleRig {
  root: THREE.Group;
  spinWheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  steeringWheel: THREE.Object3D | null;
  config: VehicleModelConfig;
}

const templateCache = new Map<string, Promise<THREE.Group>>();
let dracoLoaderSingleton: DRACOLoader | null = null;
let ktx2LoaderSingleton: KTX2Loader | null = null;

function preferMobileLod(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 820 ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
  );
}

function getLoaderForRenderer(renderer: THREE.WebGLRenderer): GLTFLoader {
  const loader = new GLTFLoader();
  if (!dracoLoaderSingleton) {
    dracoLoaderSingleton = new DRACOLoader();
    dracoLoaderSingleton.setDecoderPath('/draco/gltf/');
  }
  loader.setDRACOLoader(dracoLoaderSingleton);

  if (!ktx2LoaderSingleton) {
    ktx2LoaderSingleton = new KTX2Loader();
    ktx2LoaderSingleton.setTranscoderPath('/basis/');
    ktx2LoaderSingleton.detectSupport(renderer);
  }
  loader.setKTX2Loader(ktx2LoaderSingleton);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

function loadRawTemplate(url: string, renderer: THREE.WebGLRenderer): Promise<THREE.Group> {
  const cached = templateCache.get(url);
  if (cached) return cached;

  const loader = getLoaderForRenderer(renderer);
  const promise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const sceneRoot = gltf.scene || new THREE.Group();
        resolve(sceneRoot);
      },
      undefined,
      (err) => {
        templateCache.delete(url);
        reject(err instanceof Error ? err : new Error(`Failed loading GLB: ${url}`));
      }
    );
  });
  templateCache.set(url, promise);
  return promise;
}

function findOrWrapFrontSteerPivot(wheelObj: THREE.Object3D, existingSteer: THREE.Object3D | null): THREE.Object3D {
  if (existingSteer) return existingSteer;
  const parent = wheelObj.parent;
  if (!parent) return wheelObj;
  const pivot = new THREE.Group();
  pivot.name = `${wheelObj.name}_steer_pivot`;
  pivot.position.copy(wheelObj.position);
  wheelObj.position.set(0, 0, 0);
  parent.add(pivot);
  pivot.add(wheelObj);
  return pivot;
}

/**
 * Instantiates a calibrated Three.js vehicle/train rig whose nose ALWAYS faces local +Z
 * and whose tires sit cleanly on y = 0.
 */
export async function loadCalibratedVehicleRig(
  role: VehicleAssetRole,
  renderer: THREE.WebGLRenderer,
  targetLengthOverrideM?: number
): Promise<CalibratedVehicleRig> {
  const config = VEHICLE_MODEL_CONFIGS[role];
  const url = preferMobileLod() ? config.urlMobile : config.urlDesktop;
  const template = await loadRawTemplate(url, renderer);
  const clonedRaw = template.clone(true);

  const calibratedPivot = new THREE.Group();
  calibratedPivot.name = `calibrated_${role}`;

  // Wrap cloned model inside orientation correction group so local forward is ALWAYS +Z
  const orientationGroup = new THREE.Group();
  orientationGroup.rotation.y = config.calibrationYawRad;
  orientationGroup.add(clonedRaw);
  orientationGroup.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(orientationGroup);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const desiredLength = targetLengthOverrideM ?? config.targetLengthM;
  const currentLength = Math.max(0.5, rawSize.z);
  const uniformScale = desiredLength / currentLength;

  orientationGroup.scale.setScalar(uniformScale);
  orientationGroup.position.set(
    -rawCenter.x * uniformScale,
    -rawBox.min.y * uniformScale,
    -rawCenter.z * uniformScale
  );

  clonedRaw.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });

  calibratedPivot.add(orientationGroup);
  calibratedPivot.updateMatrixWorld(true);

  // Discover wheels & steering nodes cleanly across tevy and collect-cars naming conventions
  const spinWheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Object3D[] = [];
  let steeringWheel: THREE.Object3D | null = null;

  const steerFL = clonedRaw.getObjectByName('steer_FL') || null;
  const steerFR = clonedRaw.getObjectByName('steer_FR') || null;

  // 1. Standard tevy car wheel names: wheel_FL, wheel_FR, wheel_RL, wheel_RR
  const tevyWheelNames = ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'];
  tevyWheelNames.forEach((wName) => {
    const node = clonedRaw.getObjectByName(wName);
    if (!node) return;
    spinWheels.push(node);
    if (wName === 'wheel_FL') {
      frontSteerPivots.push(findOrWrapFrontSteerPivot(node, steerFL));
    } else if (wName === 'wheel_FR') {
      frontSteerPivots.push(findOrWrapFrontSteerPivot(node, steerFR));
    }
  });

  // 2. Train wheelsets: wheelset_1 .. wheelset_8
  for (let i = 1; i <= 8; i++) {
    const ws = clonedRaw.getObjectByName(`wheelset_${i}`);
    if (ws) spinWheels.push(ws);
  }

  // 3. collect-cars Hypercar wheel parts (Hypercar_Wheel_FL_*, FR, RL, RR)
  if (spinWheels.length === 0 && role === 'sports') {
    const cornerPrefixes = ['FL', 'FR', 'RL', 'RR'] as const;
    cornerPrefixes.forEach((corner) => {
      const matching: THREE.Object3D[] = [];
      clonedRaw.traverse((obj) => {
        if (obj.name.startsWith(`Hypercar_Wheel_${corner}_`)) {
          matching.push(obj);
        }
      });
      if (matching.length > 0) {
        const wBox = new THREE.Box3();
        matching.forEach((m) => wBox.expandByObject(m));
        const center = new THREE.Vector3();
        wBox.getCenter(center);

        const cornerSpin = new THREE.Group();
        cornerSpin.name = `hypercar_wheel_${corner}`;
        cornerSpin.position.copy(center);
        matching.forEach((part) => {
          part.position.sub(center);
          cornerSpin.add(part);
        });
        clonedRaw.add(cornerSpin);
        spinWheels.push(cornerSpin);

        if (corner === 'FL' || corner === 'FR') {
          const steerGroup = new THREE.Group();
          steerGroup.name = `hypercar_steer_${corner}`;
          steerGroup.position.copy(cornerSpin.position);
          cornerSpin.position.set(0, 0, 0);
          clonedRaw.add(steerGroup);
          steerGroup.add(cornerSpin);
          frontSteerPivots.push(steerGroup);
        }
      }
    });
  }

  steeringWheel = clonedRaw.getObjectByName('steering_wheel') || null;

  return {
    root: calibratedPivot,
    spinWheels,
    frontSteerPivots,
    steeringWheel,
    config,
  };
}

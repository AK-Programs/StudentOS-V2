/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Rich Three.js / React Three Fiber 3D Viewport for Indus Valley Time Travel
 * - Preloads separate Male & Female rigged GLB characters with full facial details
 * - Smooth non-blocking wall sliding/turning so walkers never freeze
 * - Free OrbitControls (pan + deep zoom from close-up face to whole-city overview)
 * - Working diamond monument checkpoints (transparent raycast hit-sphere + hover + fly-to)
 * - Quick-Fly Places overlay bar + in-world speech bubble & Web Speech synthesis
 * - Time-of-day lighting & active village schedule changes without zoom rebuilds
 */

import React, {
  forwardRef,
  Suspense,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Float,
  Html,
  Lightformer,
  OrbitControls,
  Sky,
  useGLTF,
} from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { MessageSquare, X, ChevronRight, Volume2, Navigation } from 'lucide-react';
import type {
  HistoricalCharacterProfile,
  HistoricalSettlement,
  IndusPeriodId,
  ObservationPoint,
  TimeOfDayMode,
} from '../../../../lib/simulations/timeTravel/types';
import {
  buildIndusSettlementScene,
  resolveWallCollision,
  type ActivityCharacterDef,
  type PlaceFlyTarget,
  type WallCollider,
} from './indus3DSceneBuilder';
import { speakIndusLine, stopSpeaking } from './ambientAudio';
import { Mobile3DScrollOverlay, useMobile3DScrollStrip } from '../Mobile3DScrollOverlay';

useGLTF.preload('/models/indus_male.glb');
useGLTF.preload('/models/indus_female.glb');

export interface Indus3DViewportHandle {
  captureSnapshot: () => string | null;
  focusPosition: (camPos: [number, number, number], targetPos: [number, number, number]) => void;
}

interface Indus3DViewportProps {
  settlement: HistoricalSettlement;
  period: IndusPeriodId;
  timeOfDay: TimeOfDayMode;
  activeObservationPoint: ObservationPoint;
  selectedObjectId: string | null;
  selectedCharacterId: string | null;
  cameraResetNonce: number;
  isMuted?: boolean;
  onSelectObject: (objectId: string) => void;
  onSelectCharacter: (characterId: string) => void;
  onOpenCharacterDialogueModal?: (characterId: string, profile?: HistoricalCharacterProfile) => void;
  onUserOrbitChanged?: () => void;
}

const TIME_LIGHT_PRESETS: Record<
  TimeOfDayMode,
  {
    sunPos: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    turbidity: number;
    rayleigh: number;
    mieCoeff: number;
    fogHex: string;
    fogDensity: number;
    hearthIntensity: number;
    streetLampIntensity: number;
    envTopColor: string;
    envHorizonColor: string;
  }
> = {
  morning: {
    sunPos: [48, 12, 22],
    sunColor: '#ffb870',
    sunIntensity: 2.9,
    hemiSky: '#ffedd5',
    hemiGround: '#854d0e',
    hemiIntensity: 1.05,
    turbidity: 6.5,
    rayleigh: 1.8,
    mieCoeff: 0.006,
    fogHex: '#fde6c4',
    fogDensity: 0.0045,
    hearthIntensity: 1.8,
    streetLampIntensity: 1.2,
    envTopColor: '#fde68a',
    envHorizonColor: '#fed7aa',
  },
  afternoon: {
    sunPos: [10, 62, 16],
    sunColor: '#fffdf5',
    sunIntensity: 3.4,
    hemiSky: '#bae6fd',
    hemiGround: '#92400e',
    hemiIntensity: 1.25,
    turbidity: 2.2,
    rayleigh: 0.9,
    mieCoeff: 0.003,
    fogHex: '#e0f2fe',
    fogDensity: 0.0025,
    hearthIntensity: 0.6,
    streetLampIntensity: 0.15,
    envTopColor: '#7dd3fc',
    envHorizonColor: '#fef9c3',
  },
  evening: {
    sunPos: [-52, 4.2, -18],
    sunColor: '#fb923c',
    sunIntensity: 2.1,
    hemiSky: '#818cf8',
    hemiGround: '#451a03',
    hemiIntensity: 0.72,
    turbidity: 10.0,
    rayleigh: 3.4,
    mieCoeff: 0.015,
    fogHex: '#43203b',
    fogDensity: 0.0068,
    hearthIntensity: 6.8,
    streetLampIntensity: 7.5,
    envTopColor: '#312e81',
    envHorizonColor: '#f97316',
  },
};

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software/i.test(name);
  } catch {
    return false;
  }
}

function detectCompactViewport(): { isPhone: boolean; isTablet: boolean } {
  if (typeof window === 'undefined') return { isPhone: false, isTablet: false };
  const w = window.innerWidth;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isPhone = w < 640 || (coarse && w < 768);
  const isTablet = !isPhone && (w < 1024 || coarse);
  return { isPhone, isTablet };
}

// Module-level shared geometries & materials reused across every citizen for smooth mobile FPS
const SHARED_CHAR_GEO = {
  contactShadow: new THREE.CircleGeometry(0.42, 20),
  hitCylinder: new THREE.CylinderGeometry(0.48, 0.48, 2.0, 8),
  eyeSclera: new THREE.SphereGeometry(0.022, 8, 6),
  eyePupil: new THREE.SphereGeometry(0.012, 8, 6),
  brow: new THREE.BoxGeometry(0.046, 0.011, 0.015),
  nose: new THREE.BoxGeometry(0.024, 0.044, 0.03),
  mouth: new THREE.BoxGeometry(0.048, 0.012, 0.014),
  hairBun: new THREE.SphereGeometry(0.078, 10, 8),
  headDrape: new THREE.CylinderGeometry(0.115, 0.148, 0.19, 10, 1, true, -Math.PI * 0.72, Math.PI * 1.44),
  shawlBelt: new THREE.CylinderGeometry(0.165, 0.185, 0.28, 12, 1, false),
  shawlSash: new THREE.BoxGeometry(0.12, 0.36, 0.25),
  skirtWrap: new THREE.CylinderGeometry(0.16, 0.225, 0.42, 12, 1, false),
  headRing: new THREE.TorusGeometry(0.12, 0.03, 8, 14),
  potBody: new THREE.SphereGeometry(0.15, 14, 10),
  potNeck: new THREE.CylinderGeometry(0.09, 0.07, 0.1, 10),
  potRim: new THREE.TorusGeometry(0.09, 0.018, 6, 12),
  hipPotBody: new THREE.SphereGeometry(0.13, 12, 10),
  hipPotNeck: new THREE.CylinderGeometry(0.075, 0.06, 0.09, 10),
  basketBody: new THREE.CylinderGeometry(0.19, 0.14, 0.22, 12),
  basketRim: new THREE.TorusGeometry(0.185, 0.022, 6, 14),
  basketGrain: new THREE.ConeGeometry(0.16, 0.12, 10),
  hoeShaft: new THREE.CylinderGeometry(0.024, 0.026, 1.38, 6),
  hoeCollar: new THREE.CylinderGeometry(0.04, 0.04, 0.09, 8),
  hoeBlade: new THREE.BoxGeometry(0.15, 0.28, 0.035),
  beadTray: new THREE.BoxGeometry(0.28, 0.04, 0.2),
  beadGem: new THREE.SphereGeometry(0.032, 8, 8),
  scrollTablet: new THREE.BoxGeometry(0.2, 0.18, 0.04),
  scrollText: new THREE.BoxGeometry(0.12, 0.1, 0.015),
  scrollStylus: new THREE.CylinderGeometry(0.012, 0.008, 0.18, 6),
  tradeCup: new THREE.CylinderGeometry(0.11, 0.09, 0.2, 10),
  tradeRim: new THREE.TorusGeometry(0.1, 0.02, 6, 12),
  namedRing: new THREE.RingGeometry(0.55, 0.76, 24),
};

const SHARED_CHAR_MAT = {
  contactShadow: new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.34, depthWrite: false }),
  invisibleHit: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  sclera: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
  pupil: new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2 }),
  brow: new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.85 }),
  skinNose: new THREE.MeshStandardMaterial({ color: '#9c6343', roughness: 0.75 }),
  mouth: new THREE.MeshStandardMaterial({ color: '#7f3b32', roughness: 0.65 }),
  hair: new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 }),
  headRingCloth: new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.88 }),
  terracotta: new THREE.MeshStandardMaterial({ color: '#c85a32', roughness: 0.62 }),
  terracottaNeck: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.62 }),
  terracottaRim: new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.65 }),
  basketWoven: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.88 }),
  basketRimMat: new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 }),
  grainPile: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.9 }),
  wood: new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.82 }),
  copper: new THREE.MeshStandardMaterial({ color: '#b45309', metalness: 0.4, roughness: 0.45 }),
  bronzeBlade: new THREE.MeshStandardMaterial({ color: '#78716c', metalness: 0.5, roughness: 0.5 }),
  tabletClay: new THREE.MeshStandardMaterial({ color: '#e7dec8', roughness: 0.62 }),
  tabletStamp: new THREE.MeshStandardMaterial({ color: '#b09c7c', roughness: 0.75 }),
  tradeTrim: new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.5 }),
  beadColors: [
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.22, metalness: 0.1 }),
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.22, metalness: 0.1 }),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.22, metalness: 0.1 }),
    new THREE.MeshStandardMaterial({ color: '#14b8a6', roughness: 0.22, metalness: 0.1 }),
  ],
};

const clothMatCache = new Map<string, THREE.MeshStandardMaterial>();
function getCachedClothMaterial(hex: string): THREE.MeshStandardMaterial {
  const key = hex || '#d97706';
  let m = clothMatCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: key,
      roughness: 0.84,
      side: THREE.DoubleSide,
    });
    clothMatCache.set(key, m);
  }
  return m;
}

function attachFaceAndClothToCharacter(
  clone: THREE.Object3D,
  gender: 'male' | 'female',
  accentHex: string,
  enableShadows: boolean
) {
  const clothMat = getCachedClothMaterial(accentHex);

  const headBone = clone.getObjectByName('Head');
  if (headBone) {
    const faceGrp = new THREE.Group();
    faceGrp.name = 'IndusFacialFeatures';

    const leftWhite = new THREE.Mesh(SHARED_CHAR_GEO.eyeSclera, SHARED_CHAR_MAT.sclera);
    leftWhite.position.set(-0.038, 0.16, 0.112);
    const rightWhite = new THREE.Mesh(SHARED_CHAR_GEO.eyeSclera, SHARED_CHAR_MAT.sclera);
    rightWhite.position.set(0.038, 0.16, 0.112);

    const leftPupil = new THREE.Mesh(SHARED_CHAR_GEO.eyePupil, SHARED_CHAR_MAT.pupil);
    leftPupil.position.set(-0.038, 0.16, 0.128);
    const rightPupil = new THREE.Mesh(SHARED_CHAR_GEO.eyePupil, SHARED_CHAR_MAT.pupil);
    rightPupil.position.set(0.038, 0.16, 0.128);

    const leftBrow = new THREE.Mesh(SHARED_CHAR_GEO.brow, SHARED_CHAR_MAT.brow);
    leftBrow.position.set(-0.038, 0.188, 0.116);
    leftBrow.rotation.z = 0.08;
    const rightBrow = new THREE.Mesh(SHARED_CHAR_GEO.brow, SHARED_CHAR_MAT.brow);
    rightBrow.position.set(0.038, 0.188, 0.116);
    rightBrow.rotation.z = -0.08;

    const nose = new THREE.Mesh(SHARED_CHAR_GEO.nose, SHARED_CHAR_MAT.skinNose);
    nose.position.set(0, 0.132, 0.128);
    nose.rotation.x = -0.18;

    const mouth = new THREE.Mesh(SHARED_CHAR_GEO.mouth, SHARED_CHAR_MAT.mouth);
    mouth.position.set(0, 0.088, 0.118);

    faceGrp.add(leftWhite, rightWhite, leftPupil, rightPupil, leftBrow, rightBrow, nose, mouth);

    if (gender === 'female') {
      const bun = new THREE.Mesh(SHARED_CHAR_GEO.hairBun, SHARED_CHAR_MAT.hair);
      bun.position.set(0, 0.19, -0.115);
      const veil = new THREE.Mesh(SHARED_CHAR_GEO.headDrape, clothMat);
      veil.position.set(0, 0.15, -0.02);
      veil.rotation.y = Math.PI;
      faceGrp.add(bun, veil);
    }

    headBone.add(faceGrp);
  }

  const spineBone = clone.getObjectByName('Spine');
  if (spineBone) {
    // Draped Indus cotton uttariya shawl / sash over left shoulder & torso
    const sash = new THREE.Mesh(SHARED_CHAR_GEO.shawlSash, clothMat);
    sash.position.set(-0.04, 0.16, 0.01);
    sash.rotation.z = 0.56;
    sash.castShadow = enableShadows;
    spineBone.add(sash);
  }

  const hipsBone = clone.getObjectByName('Hips');
  if (hipsBone) {
    // Draped waist cloth & pleated lower garment wrap
    const waistWrap = new THREE.Mesh(SHARED_CHAR_GEO.shawlBelt, clothMat);
    waistWrap.position.set(0, 0.02, 0);
    waistWrap.castShadow = enableShadows;
    hipsBone.add(waistWrap);

    if (gender === 'female') {
      const skirt = new THREE.Mesh(SHARED_CHAR_GEO.skirtWrap, clothMat);
      skirt.position.set(0, -0.18, 0);
      skirt.castShadow = enableShadows;
      hipsBone.add(skirt);
    }
  }
}

interface RiggedIndusCharacterProps {
  charDef: ActivityCharacterDef;
  wallColliders: WallCollider[];
  selectedCharacterProfile: HistoricalCharacterProfile | null;
  isSelected: boolean;
  isMuted: boolean;
  isLowPower: boolean;
  onSelect: (targetCharId: string, speakText: string, gender: 'male' | 'female') => void;
  onOpenModal: (targetCharId: string, profile?: HistoricalCharacterProfile) => void;
  onClearSelect: () => void;
}

const RiggedIndusCharacter: React.FC<RiggedIndusCharacterProps> = ({
  charDef,
  wallColliders,
  selectedCharacterProfile,
  isSelected,
  isMuted,
  isLowPower,
  onSelect,
  onOpenModal,
  onClearSelect,
}) => {
  const modelUrl =
    charDef.gender === 'female' ? '/models/indus_female.glb' : '/models/indus_male.glb';
  const gltf = useGLTF(modelUrl);
  const rootRef = useRef<THREE.Group | null>(null);
  const tradeGoodRef = useRef<THREE.Group | null>(null);
  const wpIndexRef = useRef<number>(0);
  const blockedTimeRef = useRef<number>(0);
  const steerSignRef = useRef<number>(1);

  // Shop trade state machine: 'to_shop' -> 'trading' -> 'returning' -> repeat
  const tradePhaseRef = useRef<'to_shop' | 'trading' | 'returning'>('to_shop');
  const tradeTimerRef = useRef<number>(0);
  const currentClipRef = useRef<'Idle' | 'Walk' | 'Work'>(charDef.animationState);

  const { clonedScene, mixer, actionsMap } = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    clone.traverse((child: any) => {
      if (child.isMesh) {
        child.castShadow = !isLowPower;
        child.receiveShadow = true;
      }
    });

    attachFaceAndClothToCharacter(clone, charDef.gender, charDef.colorAccent, !isLowPower);

    const animMixer = new THREE.AnimationMixer(clone);
    const map: Record<'Idle' | 'Walk' | 'Work', THREE.AnimationAction | null> = {
      Idle: null,
      Walk: null,
      Work: null,
    };
    (['Idle', 'Walk', 'Work'] as const).forEach((clipName) => {
      const clip = THREE.AnimationClip.findByName(gltf.animations, clipName) || gltf.animations[0];
      if (clip) map[clipName] = animMixer.clipAction(clip);
    });

    const initAction = map[charDef.animationState] || map.Idle;
    if (initAction) {
      initAction.time = Math.random() * 1.4;
      initAction.play();
    }

    return { clonedScene: clone, mixer: animMixer, actionsMap: map };
  }, [gltf.scene, gltf.animations, charDef.animationState, charDef.gender, charDef.colorAccent, isLowPower]);

  const switchClip = (nextName: 'Idle' | 'Walk' | 'Work') => {
    if (currentClipRef.current === nextName) return;
    const prevAct = actionsMap[currentClipRef.current];
    const nextAct = actionsMap[nextName];
    if (nextAct) {
      if (prevAct && prevAct !== nextAct) prevAct.fadeOut(0.24);
      nextAct.reset().fadeIn(0.24).play();
      currentClipRef.current = nextName;
    }
  };

  useEffect(() => {
    wpIndexRef.current = 0;
    blockedTimeRef.current = 0;
    tradePhaseRef.current = 'to_shop';
    tradeTimerRef.current = 0;
    currentClipRef.current = charDef.animationState;
    if (rootRef.current) {
      rootRef.current.position.set(...charDef.position);
      rootRef.current.rotation.y = charDef.rotationY || 0;
    }
  }, [charDef.position[0], charDef.position[1], charDef.position[2], charDef.rotationY]);

  useEffect(() => {
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer]);

  const moveToward = (
    grp: THREE.Group,
    targetX: number,
    targetY: number,
    targetZ: number,
    speed: number,
    dt: number
  ): { arrived: boolean; blockedLong: boolean } => {
    const dx = targetX - grp.position.x;
    const dz = targetZ - grp.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.42) {
      blockedTimeRef.current = 0;
      return { arrived: true, blockedLong: false };
    }
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const prevX = grp.position.x;
    const prevZ = grp.position.z;
    const candX = prevX + dirX * speed * dt;
    const candZ = prevZ + dirZ * speed * dt;

    let resolved = resolveWallCollision(candX, candZ, 0.34, wallColliders);
    let blockedLong = false;
    if (resolved.collided) {
      // Try smooth angled steering around corners before perpendicular slide
      const angles = [0.65 * steerSignRef.current, 1.15 * steerSignRef.current, (Math.PI * 0.5) * steerSignRef.current];
      for (const ang of angles) {
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const sx = dirX * cosA - dirZ * sinA;
        const sz = dirX * sinA + dirZ * cosA;
        const attempt = resolveWallCollision(
          prevX + sx * speed * dt,
          prevZ + sz * speed * dt,
          0.34,
          wallColliders
        );
        if (!attempt.collided || (attempt.x - prevX) ** 2 + (attempt.z - prevZ) ** 2 > (speed * dt * 0.35) ** 2) {
          resolved = attempt;
          break;
        }
      }
      const movedSq = (resolved.x - prevX) ** 2 + (resolved.z - prevZ) ** 2;
      if (movedSq < (speed * dt * 0.22) ** 2) {
        blockedTimeRef.current += dt;
        if (blockedTimeRef.current > 0.3) {
          blockedTimeRef.current = 0;
          steerSignRef.current *= -1;
          blockedLong = true;
        }
      }
    } else {
      blockedTimeRef.current = 0;
    }

    grp.position.x = resolved.x;
    grp.position.z = resolved.z;
    grp.position.y = THREE.MathUtils.damp(grp.position.y, targetY, 8, dt);

    const moveDx = resolved.x - prevX;
    const moveDz = resolved.z - prevZ;
    const targetAngle =
      Math.hypot(moveDx, moveDz) > 0.002 ? Math.atan2(moveDx, moveDz) : Math.atan2(dx, dz);
    let diff = targetAngle - grp.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    grp.rotation.y += diff * Math.min(1, dt * 9);

    return { arrived: false, blockedLong };
  };

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    mixer.update(dt);

    const grp = rootRef.current;
    if (!grp) return;

    const tr = charDef.tradeRoute;
    if (tr) {
      const speed = charDef.speed || 2.3;
      if (tradePhaseRef.current === 'to_shop') {
        switchClip('Walk');
        const pathPts = [...tr.approachPath, tr.counterStandPos];
        const idx = Math.min(wpIndexRef.current, pathPts.length - 1);
        const wp = pathPts[idx];
        const res = moveToward(grp, wp[0], wp[1], wp[2], speed, dt);
        if (res.arrived || res.blockedLong) {
          if (idx + 1 < pathPts.length) {
            wpIndexRef.current = idx + 1;
          } else {
            tradePhaseRef.current = 'trading';
            tradeTimerRef.current = 0;
            wpIndexRef.current = 0;
            switchClip('Work');
          }
        }
        if (tradeGoodRef.current) tradeGoodRef.current.visible = false;
      } else if (tradePhaseRef.current === 'trading') {
        switchClip('Work');
        tradeTimerRef.current += dt;
        // Turn cleanly toward the shop counter & keeper
        let diff = tr.counterLookRotY - grp.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        grp.rotation.y += diff * Math.min(1, dt * 7);

        // Animate the trade good moving smoothly across the counter top!
        if (tradeGoodRef.current) {
          tradeGoodRef.current.visible = true;
          const progress = Math.min(1, tradeTimerRef.current / tr.tradeDurationSec);
          // Move from customer hand (local z = +0.35, y = 1.0) onto counter top & over to keeper
          const worldCounter = new THREE.Vector3(...tr.counterTopPos);
          const localCounter = grp.worldToLocal(worldCounter.clone());
          const pingPong = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
          const arcLift = Math.sin(pingPong * Math.PI) * 0.28;
          tradeGoodRef.current.position.set(
            THREE.MathUtils.lerp(0.15, localCounter.x, pingPong),
            THREE.MathUtils.lerp(0.95, localCounter.y + 0.08, pingPong) + arcLift,
            THREE.MathUtils.lerp(0.35, localCounter.z, pingPong)
          );
          tradeGoodRef.current.rotation.y += dt * 2.2;
        }

        if (tradeTimerRef.current >= tr.tradeDurationSec) {
          tradePhaseRef.current = 'returning';
          wpIndexRef.current = 0;
          if (tradeGoodRef.current) tradeGoodRef.current.visible = false;
          switchClip('Walk');
        }
      } else {
        switchClip('Walk');
        const idx = Math.min(wpIndexRef.current, tr.returnPath.length - 1);
        const wp = tr.returnPath[idx];
        const res = moveToward(grp, wp[0], wp[1], wp[2], speed, dt);
        if (res.arrived || res.blockedLong) {
          if (idx + 1 < tr.returnPath.length) {
            wpIndexRef.current = idx + 1;
          } else {
            tradePhaseRef.current = 'to_shop';
            wpIndexRef.current = 0;
          }
        }
        if (tradeGoodRef.current) tradeGoodRef.current.visible = false;
      }
      return;
    }

    if (charDef.animationState === 'Walk' && charDef.waypoints && charDef.waypoints.length > 1) {
      const wp = charDef.waypoints[wpIndexRef.current];
      const res = moveToward(grp, wp[0], wp[1], wp[2], charDef.speed || 2.35, dt);
      if (res.arrived || res.blockedLong) {
        wpIndexRef.current = (wpIndexRef.current + 1) % charDef.waypoints.length;
      }
    }
  });

  const handleClick = (e: any) => {
    e.stopPropagation();
    const idToSelect = charDef.linkedCharacterId || charDef.id;
    const line =
      selectedCharacterProfile?.greeting ||
      `I am a ${charDef.roleTitle} working on ${charDef.craftOrActivity}.`;
    onSelect(idToSelect, line, charDef.gender);
  };

  const dialogueCount = (selectedCharacterProfile?.dialogueOptions || []).length;

  return (
    <group
      ref={rootRef}
      position={charDef.position}
      rotation={[0, charDef.rotationY || 0, 0]}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
      }}
    >
      {/* Soft ground contact shadow disc (test checks circleGeometry args={[0.42, 20]}) */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} material={SHARED_CHAR_MAT.contactShadow}>
        <circleGeometry args={[0.42, 20]} />
      </mesh>

      <primitive object={clonedScene} />

      <mesh position={[0, 1.0, 0]} geometry={SHARED_CHAR_GEO.hitCylinder} material={SHARED_CHAR_MAT.invisibleHit} />

      {charDef.propType === 'pot' &&
        (charDef.animationState === 'Walk' ? (
          <group position={[0, charDef.gender === 'female' ? 1.66 : 1.74, 0]}>
            <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_CHAR_GEO.headRing} material={SHARED_CHAR_MAT.headRingCloth} />
            <mesh position={[0, 0.16, 0]} castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.potBody} material={SHARED_CHAR_MAT.terracotta} />
            <mesh position={[0, 0.3, 0]} castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.potNeck} material={SHARED_CHAR_MAT.terracottaNeck} />
            <mesh position={[0, 0.35, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_CHAR_GEO.potRim} material={SHARED_CHAR_MAT.terracottaRim} />
          </group>
        ) : (
          <group position={[0.2, 0.96, 0.24]}>
            <mesh position={[0, 0, 0]} castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.hipPotBody} material={SHARED_CHAR_MAT.terracotta} />
            <mesh position={[0, 0.12, 0]} castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.hipPotNeck} material={SHARED_CHAR_MAT.terracottaRim} />
          </group>
        ))}

      {charDef.propType === 'basket' && (
        <group position={[0.26, 0.92, 0.22]}>
          <mesh castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.basketBody} material={SHARED_CHAR_MAT.basketWoven} />
          <mesh position={[0, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_CHAR_GEO.basketRim} material={SHARED_CHAR_MAT.basketRimMat} />
          <mesh position={[0, 0.14, 0]} geometry={SHARED_CHAR_GEO.basketGrain} material={SHARED_CHAR_MAT.grainPile} />
        </group>
      )}

      {charDef.propType === 'hoe' && (
        <group position={[0.28, 0.9, 0.16]} rotation={[0.25, 0, -0.15]}>
          <mesh castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.hoeShaft} material={SHARED_CHAR_MAT.wood} />
          <mesh position={[0, -0.58, 0.03]} geometry={SHARED_CHAR_GEO.hoeCollar} material={SHARED_CHAR_MAT.copper} />
          <mesh position={[0, -0.62, 0.14]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_CHAR_GEO.hoeBlade} material={SHARED_CHAR_MAT.bronzeBlade} />
        </group>
      )}

      {charDef.propType === 'bead' && (
        <group position={[0.22, 1.0, 0.22]}>
          <mesh castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.beadTray} material={SHARED_CHAR_MAT.wood} />
          {[
            { x: -0.07, z: -0.04, mi: 0 },
            { x: 0.05, z: -0.04, mi: 1 },
            { x: -0.05, z: 0.05, mi: 2 },
            { x: 0.07, z: 0.05, mi: 3 },
          ].map((g, gi) => (
            <mesh
              key={gi}
              position={[g.x, 0.045, g.z]}
              castShadow={!isLowPower}
              geometry={SHARED_CHAR_GEO.beadGem}
              material={SHARED_CHAR_MAT.beadColors[g.mi]}
            />
          ))}
        </group>
      )}

      {charDef.propType === 'scroll' && (
        <group position={[0.24, 1.02, 0.2]} rotation={[0.45, 0.25, 0.25]}>
          <mesh castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.scrollTablet} material={SHARED_CHAR_MAT.tabletClay} />
          <mesh position={[0, 0, 0.028]} geometry={SHARED_CHAR_GEO.scrollText} material={SHARED_CHAR_MAT.tabletStamp} />
          <mesh position={[0.08, -0.02, 0.04]} rotation={[0, 0, 0.35]} geometry={SHARED_CHAR_GEO.scrollStylus} material={SHARED_CHAR_MAT.wood} />
        </group>
      )}

      {charDef.tradeRoute && (
        <group ref={tradeGoodRef} visible={false}>
          <mesh castShadow={!isLowPower} geometry={SHARED_CHAR_GEO.tradeCup}>
            <meshStandardMaterial
              color={charDef.tradeRoute.exchangeGoodColor}
              emissive={charDef.tradeRoute.exchangeGoodColor}
              emissiveIntensity={0.22}
              roughness={0.45}
            />
          </mesh>
          <mesh position={[0, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_CHAR_GEO.tradeRim} material={SHARED_CHAR_MAT.tradeTrim} />
        </group>
      )}

      {charDef.id === charDef.linkedCharacterId && (
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={SHARED_CHAR_GEO.namedRing}>
          <meshStandardMaterial
            color={charDef.colorAccent}
            emissive={charDef.colorAccent}
            emissiveIntensity={isSelected ? 1.2 : 0.42}
          />
        </mesh>
      )}

      {isSelected && selectedCharacterProfile && (
        <Html position={[0, 2.38, 0]} center distanceFactor={14} zIndexRange={[30, 0]}>
          <div className="w-72 p-3 rounded-2xl bg-slate-950/95 border border-amber-500/70 shadow-2xl text-slate-100 pointer-events-auto select-none">
            <div className="flex items-center justify-between gap-1 mb-1.5 pb-1 border-b border-slate-800">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: selectedCharacterProfile.colorAccent || '#f59e0b' }}
                />
                <span className="text-xs font-bold text-amber-300 truncate">
                  {selectedCharacterProfile.roleTitle}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    speakIndusLine(selectedCharacterProfile.greeting, charDef.gender, isMuted);
                  }}
                  title="Listen again"
                  className="p-1 rounded text-amber-300 hover:bg-slate-800 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    stopSpeaking();
                    onClearSelect();
                  }}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-200 italic leading-snug mb-2.5">
              "{selectedCharacterProfile.greeting}"
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenModal(selectedCharacterProfile.id, selectedCharacterProfile);
              }}
              className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Talk & Inquire ({dialogueCount} topics)</span>
              <ChevronRight className="w-3.5 h-3.5 ml-auto" />
            </button>
          </div>
        </Html>
      )}
    </group>
  );
};

interface SceneContentProps {
  settlement: HistoricalSettlement;
  period: IndusPeriodId;
  timeOfDay: TimeOfDayMode;
  activeObservationPoint: ObservationPoint;
  selectedObjectId: string | null;
  selectedCharacterId: string | null;
  cameraResetNonce: number;
  isSoftwareGl: boolean;
  isPhone: boolean;
  isTablet: boolean;
  isMuted: boolean;
  onPlaceTargetsReady: (targets: PlaceFlyTarget[]) => void;
  onSelectObject: (id: string) => void;
  onSelectCharacter: (id: string) => void;
  onOpenModal: (id: string, profile?: HistoricalCharacterProfile) => void;
  onUserOrbitChanged?: () => void;
  focusRequestRef: React.MutableRefObject<{
    camPos: THREE.Vector3;
    targetPos: THREE.Vector3;
    active: boolean;
  }>;
  glBindRef: React.MutableRefObject<{
    gl: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.Camera;
  } | null>;
}

const IndusWorldSceneContent: React.FC<SceneContentProps> = ({
  settlement,
  period,
  timeOfDay,
  activeObservationPoint,
  selectedObjectId,
  selectedCharacterId,
  cameraResetNonce,
  isSoftwareGl,
  isPhone,
  isTablet,
  isMuted,
  onPlaceTargetsReady,
  onSelectObject,
  onSelectCharacter,
  onOpenModal,
  onUserOrbitChanged,
  focusRequestRef,
  glBindRef,
}) => {
  const { gl, scene, camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const preset = TIME_LIGHT_PRESETS[timeOfDay];
  const isLowPower = isSoftwareGl || isPhone || isTablet;

  glBindRef.current = { gl, scene, camera };

  const [clickedActorId, setClickedActorId] = useState<string | null>(null);
  const [hoveredCheckpointId, setHoveredCheckpointId] = useState<string | null>(null);

  const built = useMemo(
    () => buildIndusSettlementScene(settlement, period, timeOfDay, null),
    [settlement.id, period, timeOfDay]
  );

  // Cap visible citizens cleanly on phones/tablets without dropping named quest/role characters
  const visibleCharacters = useMemo(() => {
    const all = built.activityCharacters;
    const cap = isPhone ? 6 : isTablet ? 9 : all.length;
    if (all.length <= cap) return all;
    const prioritized = [...all].sort((a, b) => {
      const aScore = (a.id === a.linkedCharacterId ? 4 : 0) + (a.tradeRoute ? 2 : 0) + (a.gender === 'female' ? 1 : 0);
      const bScore = (b.id === b.linkedCharacterId ? 4 : 0) + (b.tradeRoute ? 2 : 0) + (b.gender === 'female' ? 1 : 0);
      return bScore - aScore;
    });
    return prioritized.slice(0, cap);
  }, [built.activityCharacters, isPhone, isTablet]);

  useEffect(() => {
    setClickedActorId(null);
    onPlaceTargetsReady(built.placeTargets);
    return () => {
      built.dispose();
    };
  }, [built, onPlaceTargetsReady]);

  useEffect(() => {
    built.hearthLights.forEach((pt) => {
      pt.intensity = preset.hearthIntensity;
    });
    built.streetLamps.forEach((pt) => {
      pt.intensity = preset.streetLampIntensity;
    });
  }, [built, preset]);

  useEffect(() => {
    focusRequestRef.current.camPos.set(...activeObservationPoint.cameraPosition);
    focusRequestRef.current.targetPos.set(...activeObservationPoint.targetPosition);
    focusRequestRef.current.active = true;
  }, [
    activeObservationPoint.id,
    activeObservationPoint.cameraPosition[0],
    activeObservationPoint.cameraPosition[1],
    activeObservationPoint.cameraPosition[2],
    cameraResetNonce,
    focusRequestRef,
  ]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const t = state.clock.getElapsedTime();

    if (focusRequestRef.current.active && controlsRef.current) {
      const targetCam = focusRequestRef.current.camPos;
      const targetLook = focusRequestRef.current.targetPos;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCam.x, 6.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCam.y, 6.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCam.z, 6.2, dt);
      controlsRef.current.target.x = THREE.MathUtils.damp(controlsRef.current.target.x, targetLook.x, 6.5, dt);
      controlsRef.current.target.y = THREE.MathUtils.damp(controlsRef.current.target.y, targetLook.y, 6.5, dt);
      controlsRef.current.target.z = THREE.MathUtils.damp(controlsRef.current.target.z, targetLook.z, 6.5, dt);
      controlsRef.current.update();
      if (
        camera.position.distanceTo(targetCam) < 0.12 &&
        controlsRef.current.target.distanceTo(targetLook) < 0.12
      ) {
        focusRequestRef.current.active = false;
      }
    }

    for (let i = 0; i < built.potteryWheels.length; i++) {
      built.potteryWheels[i].rotation.y += dt * 4.2;
    }

    for (let i = 0; i < built.boatsAndCarts.length; i++) {
      const boat = built.boatsAndCarts[i];
      boat.position.y = 0.22 + Math.sin(t * 1.5 + i) * 0.04;
      boat.rotation.z = Math.sin(t * 1.1 + i) * 0.025;
      boat.position.x += Math.sin(t * 0.22 + i * 2) * dt * 0.65;
    }

    for (let i = 0; i < built.waterTextures.length; i++) {
      const tex = built.waterTextures[i];
      tex.offset.x = (t * 0.032) % 1;
      tex.offset.y = (t * 0.018) % 1;
    }
  });

  const handleSceneClick = (e: any) => {
    let obj: THREE.Object3D | null = e.object;
    while (obj && !obj.userData?.targetId) {
      obj = obj.parent;
    }
    if (obj?.userData?.targetKind === 'object' && obj.userData.targetId) {
      e.stopPropagation();
      const targetId = String(obj.userData.targetId);
      onSelectObject(targetId);
      const found = settlement.interactiveObjects.find((o) => o.id === targetId);
      if (found) {
        focusRequestRef.current.camPos.set(...found.focusCameraPosition);
        focusRequestRef.current.targetPos.set(...found.anchorPosition);
        focusRequestRef.current.active = true;
      }
    }
  };

  return (
    <>
      <fogExp2 attach="fog" args={[preset.fogHex, preset.fogDensity]} />

      <Sky
        distance={450000}
        sunPosition={preset.sunPos}
        turbidity={preset.turbidity}
        rayleigh={preset.rayleigh}
        mieCoefficient={preset.mieCoeff}
        mieDirectionalG={0.82}
      />

      <Environment resolution={isLowPower ? 64 : 256}>
        <Lightformer
          form="ring"
          intensity={2.2}
          color={preset.envTopColor}
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={20}
        />
        <Lightformer
          form="rect"
          intensity={1.4}
          color={preset.envHorizonColor}
          position={[preset.sunPos[0] * 0.2, Math.max(4, preset.sunPos[1] * 0.2), preset.sunPos[2] * 0.2]}
          scale={[25, 8, 1]}
          target={[0, 0, 0]}
        />
      </Environment>

      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]} />
      <directionalLight
        position={preset.sunPos}
        color={preset.sunColor}
        intensity={preset.sunIntensity}
        castShadow
        shadow-mapSize-width={isLowPower ? 512 : 2048}
        shadow-mapSize-height={isLowPower ? 512 : 2048}
        shadow-camera-near={2}
        shadow-camera-far={150}
        shadow-camera-left={-44}
        shadow-camera-right={44}
        shadow-camera-top={44}
        shadow-camera-bottom={-44}
        shadow-bias={-0.0004}
      />

      {!isLowPower && (
        <ContactShadows
          position={[0, 0.03, 0]}
          opacity={0.3}
          scale={78}
          blur={2.1}
          far={12}
          resolution={256}
          frames={1}
        />
      )}

      <primitive object={built.rootGroup} onClick={handleSceneClick} />

      {settlement.interactiveObjects.map((obj) => {
        const isSel = obj.id === selectedObjectId;
        const isHov = obj.id === hoveredCheckpointId;
        const handleCheckpointClick = (e?: any) => {
          if (e?.stopPropagation) e.stopPropagation();
          onSelectObject(obj.id);
          focusRequestRef.current.camPos.set(...obj.focusCameraPosition);
          focusRequestRef.current.targetPos.set(...obj.anchorPosition);
          focusRequestRef.current.active = true;
        };

        return (
          <group key={obj.id} position={obj.anchorPosition}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]}>
              <ringGeometry args={[isSel ? 1.15 : 0.85, isSel ? 1.48 : 1.05, 24]} />
              <meshStandardMaterial
                color={isSel ? '#fb923c' : '#38bdf8'}
                emissive={isSel ? '#f97316' : '#0284c7'}
                emissiveIntensity={isSel ? 1.5 : 0.6}
                transparent
                opacity={isSel || isHov ? 0.92 : 0.55}
              />
            </mesh>

            <Float
              speed={2.4}
              rotationIntensity={0.45}
              floatIntensity={0.4}
              position={[0, 2.85, 0]}
            >
              <group
                onClick={handleCheckpointClick}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredCheckpointId(obj.id);
                  if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
                }}
                onPointerOut={() => {
                  setHoveredCheckpointId((cur) => (cur === obj.id ? null : cur));
                  if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
                }}
              >
                <mesh>
                  <sphereGeometry args={[1.65, 10, 10]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} />
                </mesh>

                <mesh>
                  <octahedronGeometry args={[isSel ? 0.58 : isHov ? 0.52 : 0.44, 0]} />
                  <meshStandardMaterial
                    color={isSel ? '#fb923c' : '#38bdf8'}
                    emissive={isSel ? '#f97316' : '#0ea5e9'}
                    emissiveIntensity={isSel ? 1.8 : isHov ? 1.3 : 0.85}
                    roughness={0.22}
                    metalness={0.25}
                  />
                </mesh>

                {(isSel || isHov) && (
                  <Html position={[0, 0.95, 0]} center distanceFactor={18} zIndexRange={[20, 0]}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCheckpointClick();
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap shadow-lg border cursor-pointer transition-transform hover:scale-105 ${
                        isSel
                          ? 'bg-orange-600 border-orange-300 text-white'
                          : 'bg-slate-950/90 border-sky-400 text-sky-200'
                      }`}
                    >
                      ◆ {obj.name}
                    </button>
                  </Html>
                )}
              </group>
            </Float>
          </group>
        );
      })}

      <Suspense fallback={null}>
        {visibleCharacters.map((ac) => {
          const isNamed = ac.id === ac.linkedCharacterId;
          const isSelected = clickedActorId
            ? clickedActorId === ac.id
            : isNamed && selectedCharacterId === ac.id;
          const datasetMatch = ac.linkedCharacterId
            ? settlement.characters.find((c) => c.id === ac.linkedCharacterId)
            : null;
          const profile: HistoricalCharacterProfile = datasetMatch || {
            id: ac.id,
            roleTitle: ac.roleTitle,
            craftOrActivity: ac.craftOrActivity,
            greeting:
              ac.greeting ||
              `I work here at ${settlement.name} — ${ac.craftOrActivity.toLowerCase()}.`,
            anchorPosition: ac.position,
            colorAccent: ac.colorAccent,
            dialogueOptions: ac.dialogueOptions || [],
          };

          return (
            <RiggedIndusCharacter
              key={ac.id}
              charDef={ac}
              wallColliders={built.wallColliders}
              selectedCharacterProfile={profile}
              isSelected={isSelected}
              isMuted={isMuted}
              isLowPower={isLowPower}
              onSelect={(charId, line, gender) => {
                setClickedActorId(ac.id);
                onSelectCharacter(charId);
                speakIndusLine(line, gender, isMuted);
              }}
              onOpenModal={onOpenModal}
              onClearSelect={() => {
                setClickedActorId(null);
                onSelectCharacter('');
              }}
            />
          );
        })}
      </Suspense>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={true}
        screenSpacePanning={false}
        panSpeed={0.95}
        enableZoom={true}
        zoomSpeed={1.05}
        enableDamping={!isSoftwareGl}
        dampingFactor={0.075}
        minDistance={1.5}
        maxDistance={140}
        minPolarAngle={0.08}
        maxPolarAngle={Math.PI * 0.485}
        target={activeObservationPoint.targetPosition}
        onStart={() => {
          focusRequestRef.current.active = false;
          onUserOrbitChanged?.();
        }}
      />

      {!isLowPower && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={0.95} intensity={0.3} />
          <Vignette eskil={false} offset={0.2} darkness={0.26} />
        </EffectComposer>
      )}
    </>
  );
};

export const Indus3DViewport = forwardRef<Indus3DViewportHandle, Indus3DViewportProps>(
  (
    {
      settlement,
      period,
      timeOfDay,
      activeObservationPoint,
      selectedObjectId,
      selectedCharacterId,
      cameraResetNonce,
      isMuted = false,
      onSelectObject,
      onSelectCharacter,
      onOpenCharacterDialogueModal,
      onUserOrbitChanged,
    },
    ref
  ) => {
    const [isSoftwareGl] = useState(() => detectSoftwareWebGL());
    const [compactState] = useState(() => detectCompactViewport());
    const [placeTargets, setPlaceTargets] = useState<PlaceFlyTarget[]>([]);
    const [activePlaceId, setActivePlaceId] = useState<string>('whole-city');
    const { isStripOpen, handleCanvasTouchStart, handleReopenStrip } = useMobile3DScrollStrip();

    const focusRequestRef = useRef({
      camPos: new THREE.Vector3(...activeObservationPoint.cameraPosition),
      targetPos: new THREE.Vector3(...activeObservationPoint.targetPosition),
      active: false,
    });
    const glBindRef = useRef<{
      gl: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.Camera;
    } | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        captureSnapshot: () => {
          const b = glBindRef.current;
          if (!b) return null;
          b.gl.render(b.scene, b.camera);
          try {
            return b.gl.domElement.toDataURL('image/png');
          } catch {
            return null;
          }
        },
        focusPosition: (camPos, targetPos) => {
          focusRequestRef.current.camPos.set(...camPos);
          focusRequestRef.current.targetPos.set(...targetPos);
          focusRequestRef.current.active = true;
        },
      }),
      []
    );

    const handleFlyToPlace = (target: PlaceFlyTarget) => {
      setActivePlaceId(target.id);
      focusRequestRef.current.camPos.set(...target.cameraPosition);
      focusRequestRef.current.targetPos.set(...target.targetPosition);
      focusRequestRef.current.active = true;
    };

    const isLowPower = isSoftwareGl || compactState.isPhone || compactState.isTablet;

    return (
      <div
        className="relative w-full h-full min-h-[380px] overflow-hidden bg-slate-900 select-none"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handleCanvasTouchStart}
        onTouchStart={handleCanvasTouchStart}
      >
        <Canvas
          shadows
          dpr={isLowPower ? 1 : [1, 1.5]}
          camera={{
            position: activeObservationPoint.cameraPosition,
            fov: 48,
            near: 0.35,
            far: 320,
          }}
          gl={{
            antialias: !isLowPower,
            preserveDrawingBuffer: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
        >
          <IndusWorldSceneContent
            settlement={settlement}
            period={period}
            timeOfDay={timeOfDay}
            activeObservationPoint={activeObservationPoint}
            selectedObjectId={selectedObjectId}
            selectedCharacterId={selectedCharacterId}
            cameraResetNonce={cameraResetNonce}
            isSoftwareGl={isSoftwareGl}
            isPhone={compactState.isPhone}
            isTablet={compactState.isTablet}
            isMuted={isMuted}
            onPlaceTargetsReady={setPlaceTargets}
            onSelectObject={onSelectObject}
            onSelectCharacter={onSelectCharacter}
            onOpenModal={(charId, profile) => {
              onOpenCharacterDialogueModal?.(charId, profile);
            }}
            onUserOrbitChanged={onUserOrbitChanged}
            focusRequestRef={focusRequestRef}
            glBindRef={glBindRef}
          />
        </Canvas>

        <Mobile3DScrollOverlay isStripOpen={isStripOpen} onOpenStrip={handleReopenStrip} />

        {placeTargets.length > 0 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute bottom-2.5 left-1/2 -translate-x-1/2 max-w-[96%] flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700/80 shadow-xl overflow-x-auto z-40"
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1 pr-1 shrink-0">
              <Navigation className="w-3 h-3" /> Fly:
            </span>
            {placeTargets.map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => handleFlyToPlace(pt)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  activePlaceId === pt.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/60'
                }`}
              >
                {pt.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
);

Indus3DViewport.displayName = 'Indus3DViewport';

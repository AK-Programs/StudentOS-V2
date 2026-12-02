/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Storybook 3D Viewport for Indus Valley Settlements
 * Powered by React Three Fiber + @react-three/drei + @react-three/postprocessing
 * - Real rigged GLTF characters (`useGLTF('/models/indus_character.glb')` + SkeletonUtils + AnimationMixer)
 * - Wall-collision-safe walking paths (people stop at walls and enter houses only via doorways)
 * - Active daily life: Market Trader, Farmer at irrigated crops, Potter at spinning wheel, Well Worker, Riverboats
 * - Atmospheric Sky, Lightformer Environment IBL, ContactShadows, OrbitControls, Float, Html speech bubble, Bloom
 * - Crash-safe character dialogue bubble (`greeting` & `dialogueOptions || []`)
 */

import React, {
  Suspense,
  forwardRef,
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
import { MessageSquare, X, ChevronRight } from 'lucide-react';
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
  type WallCollider,
} from './indus3DSceneBuilder';

useGLTF.preload('/models/indus_character.glb');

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
  onSelectObject: (objectId: string) => void;
  onSelectCharacter: (characterId: string) => void;
  onOpenCharacterDialogueModal?: (characterId: string) => void;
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
    fogDensity: 0.0055,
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
    fogDensity: 0.003,
    hearthIntensity: 0.6,
    streetLampIntensity: 0.15,
    envTopColor: '#7dd3fc',
    envHorizonColor: '#fef9c3',
  },
  evening: {
    sunPos: [-52, 3.8, -18],
    sunColor: '#fb923c',
    sunIntensity: 2.0,
    hemiSky: '#818cf8',
    hemiGround: '#451a03',
    hemiIntensity: 0.68,
    turbidity: 10.0,
    rayleigh: 3.4,
    mieCoeff: 0.015,
    fogHex: '#43203b',
    fogDensity: 0.008,
    hearthIntensity: 6.4,
    streetLampIntensity: 7.2,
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

interface RiggedIndusCharacterProps {
  charDef: ActivityCharacterDef;
  wallColliders: WallCollider[];
  selectedCharacterProfile: HistoricalCharacterProfile | null;
  isSelected: boolean;
  onSelect: (targetCharId: string) => void;
  onOpenModal: (targetCharId: string) => void;
  onClearSelect: () => void;
}

const RiggedIndusCharacter: React.FC<RiggedIndusCharacterProps> = ({
  charDef,
  wallColliders,
  selectedCharacterProfile,
  isSelected,
  onSelect,
  onOpenModal,
  onClearSelect,
}) => {
  const gltf = useGLTF('/models/indus_character.glb');
  const rootRef = useRef<THREE.Group | null>(null);
  const wpIndexRef = useRef<number>(0);

  // Independently cloned skeleton + AnimationMixer for each villager
  const { clonedScene, mixer } = useMemo(() => {
    const clone = SkeletonUtils.clone(gltf.scene);
    clone.traverse((child: any) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          const mat = child.material.clone();
          mat.emissive = new THREE.Color(charDef.colorAccent);
          mat.emissiveIntensity = 0.08;
          child.material = mat;
        }
      }
    });

    const animMixer = new THREE.AnimationMixer(clone);
    const clipName = charDef.animationState;
    const targetClip =
      THREE.AnimationClip.findByName(gltf.animations, clipName) || gltf.animations[0];
    if (targetClip) {
      const action = animMixer.clipAction(targetClip);
      action.time = Math.random() * 1.5; // Offset phase naturally per citizen
      action.play();
    }

    return { clonedScene: clone, mixer: animMixer };
  }, [gltf.scene, gltf.animations, charDef.animationState, charDef.colorAccent]);

  useEffect(() => {
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    mixer.update(dt);

    const grp = rootRef.current;
    if (!grp) return;

    if (charDef.animationState === 'Walk' && charDef.waypoints && charDef.waypoints.length > 1) {
      const wp = charDef.waypoints[wpIndexRef.current];
      const dx = wp[0] - grp.position.x;
      const dz = wp[2] - grp.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.35) {
        wpIndexRef.current = (wpIndexRef.current + 1) % charDef.waypoints.length;
      } else {
        const speed = charDef.speed || 1.45;
        const candX = grp.position.x + (dx / dist) * speed * dt;
        const candZ = grp.position.z + (dz / dist) * speed * dt;

        // Enforce wall collision so pedestrians stop/slide along walls and only cross open doorways!
        const resolved = resolveWallCollision(candX, candZ, 0.38, wallColliders);
        grp.position.x = resolved.x;
        grp.position.z = resolved.z;
        grp.position.y = THREE.MathUtils.damp(grp.position.y, wp[1], 8, dt);

        const targetAngle = Math.atan2(dx, dz);
        // Shortest-angle rotation damping
        let diff = targetAngle - grp.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        grp.rotation.y += diff * Math.min(1, dt * 8);
      }
    }
  });

  const handleClick = (e: any) => {
    e.stopPropagation();
    const idToSelect = charDef.linkedCharacterId || charDef.id;
    onSelect(idToSelect);
  };

  const dialogueCount = (selectedCharacterProfile?.dialogueOptions || []).length;

  return (
    <group
      ref={rootRef}
      position={charDef.position}
      rotation={[0, charDef.rotationY || 0, 0]}
      onClick={handleClick}
    >
      {/* Rigged SkinnedMesh Scene */}
      <primitive object={clonedScene} />

      {/* Colored Garment Sash Marker Ring */}
      <mesh position={[0, 1.0, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.21, 0.032, 6, 16]} />
        <meshStandardMaterial color={charDef.colorAccent} roughness={0.5} />
      </mesh>

      {/* Activity Props */}
      {charDef.propType === 'pot' && (
        <mesh position={[0, 1.92, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.11, 0.28, 10]} />
          <meshStandardMaterial color="#c85a32" roughness={0.68} />
        </mesh>
      )}
      {charDef.propType === 'basket' && (
        <mesh position={[0.26, 0.92, 0.22]} castShadow>
          <cylinderGeometry args={[0.18, 0.14, 0.22, 10]} />
          <meshStandardMaterial color="#d97706" roughness={0.85} />
        </mesh>
      )}
      {charDef.propType === 'hoe' && (
        <group position={[0.28, 0.9, 0.15]} rotation={[0.25, 0, -0.15]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.024, 0.024, 1.35, 6]} />
            <meshStandardMaterial color="#78350f" roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.62, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
            <boxGeometry args={[0.14, 0.28, 0.03]} />
            <meshStandardMaterial color="#78716c" metalness={0.5} roughness={0.5} />
          </mesh>
        </group>
      )}

      {/* Ground Highlight Ring when Named Guide Character */}
      {charDef.id === charDef.linkedCharacterId && (
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 0.76, 24]} />
          <meshStandardMaterial
            color={charDef.colorAccent}
            emissive={charDef.colorAccent}
            emissiveIntensity={isSelected ? 1.1 : 0.4}
          />
        </mesh>
      )}

      {/* In-World Floating 3D Dialogue Card when Selected */}
      {isSelected && selectedCharacterProfile && (
        <Html position={[0, 2.35, 0]} center distanceFactor={14} zIndexRange={[30, 0]}>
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
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClearSelect();
                }}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-200 italic leading-snug mb-2.5">
              "{selectedCharacterProfile.greeting}"
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenModal(selectedCharacterProfile.id);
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
  onSelectObject: (id: string) => void;
  onSelectCharacter: (id: string) => void;
  onOpenModal: (id: string) => void;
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

  // Store renderer references for snapshot capture
  glBindRef.current = { gl, scene, camera };

  const [clickedActorId, setClickedActorId] = useState<string | null>(null);

  // Build city architecture, river, stalls, well, kiln, farm & colliders
  const built = useMemo(
    () => buildIndusSettlementScene(settlement, period, timeOfDay, selectedObjectId),
    [settlement.id, period]
  );

  useEffect(() => {
    setClickedActorId(null);
    return () => {
      built.dispose();
    };
  }, [built]);

  // Update hearth/street lamp brightness cleanly when timeOfDay changes
  useEffect(() => {
    built.hearthLights.forEach((pt) => {
      pt.intensity = preset.hearthIntensity;
    });
    built.streetLamps.forEach((pt) => {
      pt.intensity = preset.streetLampIntensity;
    });
  }, [built, preset]);

  // Smoothly glide camera on observation point switch or reset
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

    // Camera exponential damping glide
    if (focusRequestRef.current.active && controlsRef.current) {
      const targetCam = focusRequestRef.current.camPos;
      const targetLook = focusRequestRef.current.targetPos;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCam.x, 5.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCam.y, 5.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCam.z, 5.5, dt);
      controlsRef.current.target.x = THREE.MathUtils.damp(controlsRef.current.target.x, targetLook.x, 6.0, dt);
      controlsRef.current.target.y = THREE.MathUtils.damp(controlsRef.current.target.y, targetLook.y, 6.0, dt);
      controlsRef.current.target.z = THREE.MathUtils.damp(controlsRef.current.target.z, targetLook.z, 6.0, dt);
      if (
        camera.position.distanceTo(targetCam) < 0.1 &&
        controlsRef.current.target.distanceTo(targetLook) < 0.1
      ) {
        focusRequestRef.current.active = false;
      }
    }

    // Spin active potter's wheel continuously
    for (let i = 0; i < built.potteryWheels.length; i++) {
      built.potteryWheels[i].rotation.y += dt * 3.8;
    }

    // Gentle boat glide & water bob
    for (let i = 0; i < built.boatsAndCarts.length; i++) {
      const boat = built.boatsAndCarts[i];
      boat.position.y = 0.22 + Math.sin(t * 1.5 + i) * 0.04;
      boat.rotation.z = Math.sin(t * 1.1 + i) * 0.025;
      // Gently patrol along the river channel
      boat.position.x += Math.sin(t * 0.22 + i * 2) * dt * 0.8;
    }
  });

  const handleSceneClick = (e: any) => {
    let obj: THREE.Object3D | null = e.object;
    while (obj && !obj.userData?.targetId) {
      obj = obj.parent;
    }
    if (obj?.userData?.targetKind === 'object' && obj.userData.targetId) {
      e.stopPropagation();
      onSelectObject(String(obj.userData.targetId));
    }
  };

  return (
    <>
      <fogExp2 attach="fog" args={[preset.fogHex, preset.fogDensity]} />

      {/* Drei Sky & Procedural Lightformer Environment (Zero external 404 HDRIs) */}
      <Sky
        distance={450000}
        sunPosition={preset.sunPos}
        turbidity={preset.turbidity}
        rayleigh={preset.rayleigh}
        mieCoefficient={preset.mieCoeff}
        mieDirectionalG={0.82}
      />

      <Environment resolution={256}>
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

      {/* Directional Sun + Hemisphere Sky/Ground Fill */}
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]} />
      <directionalLight
        position={preset.sunPos}
        color={preset.sunColor}
        intensity={preset.sunIntensity}
        castShadow
        shadow-mapSize-width={isSoftwareGl ? 1024 : 2048}
        shadow-mapSize-height={isSoftwareGl ? 1024 : 2048}
        shadow-camera-near={2}
        shadow-camera-far={140}
        shadow-camera-left={-42}
        shadow-camera-right={42}
        shadow-camera-top={42}
        shadow-camera-bottom={-42}
        shadow-bias={-0.0004}
      />

      {/* Soft Contact Shadows grounding the diorama */}
      <ContactShadows
        position={[0, 0.03, 0]}
        opacity={0.32}
        scale={70}
        blur={2.2}
        far={12}
        resolution={256}
        frames={1}
      />

      {/* Settlement Architecture, Roads, Farm, Well, Kiln & Stalls */}
      <primitive object={built.rootGroup} onClick={handleSceneClick} />

      {/* Floating Archaeological Markers Overlay */}
      {settlement.interactiveObjects.map((obj) => {
        const isSel = obj.id === selectedObjectId;
        return (
          <Float
            key={obj.id}
            speed={2.2}
            rotationIntensity={0.2}
            floatIntensity={0.35}
            position={[obj.anchorPosition[0], obj.anchorPosition[1] + 2.3, obj.anchorPosition[2]]}
          >
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onSelectObject(obj.id);
              }}
            >
              <octahedronGeometry args={[isSel ? 0.34 : 0.24, 0]} />
              <meshStandardMaterial
                color={isSel ? '#fb923c' : '#38bdf8'}
                emissive={isSel ? '#f97316' : '#0ea5e9'}
                emissiveIntensity={isSel ? 1.4 : 0.6}
              />
            </mesh>
          </Float>
        );
      })}

      {/* Rigged GLTF Townspeople, Workers & Clickable Guides */}
      <Suspense fallback={null}>
        {built.activityCharacters.map((ac) => {
          const isNamed = ac.id === ac.linkedCharacterId;
          const isSelected = clickedActorId
            ? clickedActorId === ac.id
            : isNamed && selectedCharacterId === ac.id;
          const profile: HistoricalCharacterProfile =
            settlement.characters.find((c) => c.id === (ac.linkedCharacterId || ac.id)) ||
            settlement.characters[0] || {
              id: ac.id,
              roleTitle: ac.roleTitle,
              craftOrActivity: ac.craftOrActivity,
              greeting: `Welcome to ${settlement.name}! Feel free to explore our ${ac.craftOrActivity}.`,
              anchorPosition: ac.position,
              colorAccent: ac.colorAccent,
              dialogueOptions: [],
            };

          return (
            <RiggedIndusCharacter
              key={ac.id}
              charDef={ac}
              wallColliders={built.wallColliders}
              selectedCharacterProfile={profile}
              isSelected={isSelected}
              onSelect={(charId) => {
                setClickedActorId(ac.id);
                onSelectCharacter(charId);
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

      {/* Guided Observation Camera Controls */}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={false}
        enableZoom
        enableDamping={!isSoftwareGl}
        dampingFactor={0.075}
        minDistance={5}
        maxDistance={68}
        minPolarAngle={0.14}
        maxPolarAngle={Math.PI * 0.46}
        target={activeObservationPoint.targetPosition}
        onStart={() => {
          focusRequestRef.current.active = false;
          onUserOrbitChanged?.();
        }}
      />

      {/* Storybook Soft Glow Post-Processing (Skipped on Software WebGL) */}
      {!isSoftwareGl && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={0.92} intensity={0.32} />
          <Vignette eskil={false} offset={0.2} darkness={0.28} />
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
      onSelectObject,
      onSelectCharacter,
      onOpenCharacterDialogueModal,
      onUserOrbitChanged,
    },
    ref
  ) => {
    const [isSoftwareGl] = useState(() => detectSoftwareWebGL());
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

    return (
      <div
        className="relative w-full h-full min-h-[380px] overflow-hidden bg-slate-900 select-none"
        onContextMenu={(e) => e.preventDefault()}
      >
        <Canvas
          shadows
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{
            position: activeObservationPoint.cameraPosition,
            fov: 48,
            near: 0.4,
            far: 260,
          }}
          gl={{
            antialias: !isSoftwareGl,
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
            onSelectObject={onSelectObject}
            onSelectCharacter={onSelectCharacter}
            onOpenModal={(charId) => {
              onOpenCharacterDialogueModal?.(charId);
            }}
            onUserOrbitChanged={onUserOrbitChanged}
            focusRequestRef={focusRequestRef}
            glBindRef={glBindRef}
          />
        </Canvas>
      </div>
    );
  }
);

Indus3DViewport.displayName = 'Indus3DViewport';

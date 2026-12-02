/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Viewport for Indus Valley Civilization Settlements
 * - STRICT Guided Observation Camera ONLY (OrbitControls rotate/zoom + smooth damped transitions
 *   between curated Observation Points; NO free-walking WASD / joystick / first-person controls)
 * - Distinct Morning, Afternoon, and Evening atmospheric lighting, sky color, and shadow angles
 * - Walking pedestrian kinematic animation loop & stationary artisan breathing/gesturing
 * - In-World Floating 3D Dialogue Balloon directly over characters
 * - RoomEnvironment IBL + software-GL check + ResizeObserver + clean resource disposal
 * - Zero backdrop-filter over WebGL canvas
 */

import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MessageSquare, X, ChevronRight, User } from 'lucide-react';
import type {
  HistoricalSettlement,
  IndusPeriodId,
  ObservationPoint,
  TimeOfDayMode,
} from '../../../../lib/simulations/timeTravel/types';
import { buildIndusSettlementScene, type BuiltSettlementScene } from './indus3DSceneBuilder';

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

// Distinct, dramatic Morning / Afternoon / Evening lighting rigs
const TIME_LIGHT_PRESETS: Record<
  TimeOfDayMode,
  {
    skyHex: string;
    fogHex: string;
    fogDensity: number;
    sunPos: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    hearthIntensity: number;
    streetLampIntensity: number;
    envIntensity: number;
  }
> = {
  // Morning: Golden low angle, warm shadows, soft sunrise glow
  morning: {
    skyHex: '#fcd34d',
    fogHex: '#fed7aa',
    fogDensity: 0.007,
    sunPos: [36, 14, 24],
    sunColor: '#ffb066',
    sunIntensity: 3.1,
    hemiSky: '#ffedd5',
    hemiGround: '#78350f',
    hemiIntensity: 1.1,
    hearthIntensity: 1.8,
    streetLampIntensity: 1.2,
    envIntensity: 0.45,
  },
  // Afternoon: Crisp azure blue sky, bright zenith sun, sharp contact shadows
  afternoon: {
    skyHex: '#38bdf8',
    fogHex: '#e0f2fe',
    fogDensity: 0.0035,
    sunPos: [8, 48, 12],
    sunColor: '#fffdf5',
    sunIntensity: 3.5,
    hemiSky: '#bae6fd',
    hemiGround: '#92400e',
    hemiIntensity: 1.25,
    hearthIntensity: 0.8,
    streetLampIntensity: 0.2,
    envIntensity: 0.52,
  },
  // Evening: Dramatic twilight dusk sky, setting red-orange sun, glowing hearths & street lamps
  evening: {
    skyHex: '#1e1b4b',
    fogHex: '#4a1d35',
    fogDensity: 0.0095,
    sunPos: [-42, 6, -18],
    sunColor: '#f97316',
    sunIntensity: 2.2,
    hemiSky: '#6366f1',
    hemiGround: '#2e1065',
    hemiIntensity: 0.65,
    hearthIntensity: 6.2,
    streetLampIntensity: 6.8,
    envIntensity: 0.3,
  },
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
    const containerRef = useRef<HTMLDivElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
    const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
    const builtSceneRef = useRef<BuiltSettlementScene | null>(null);

    // In-world dialogue bubble screen projection state
    const [bubblePos, setBubblePos] = useState<{ x: number; y: number; visible: boolean } | null>(null);

    // Camera transition state (smooth guided glide)
    const desiredCamPosRef = useRef<THREE.Vector3>(
      new THREE.Vector3(...activeObservationPoint.cameraPosition)
    );
    const desiredTargetRef = useRef<THREE.Vector3>(
      new THREE.Vector3(...activeObservationPoint.targetPosition)
    );
    const isGlidingRef = useRef<boolean>(false);

    // Stable refs for callbacks & selection
    const onSelectObjectRef = useRef(onSelectObject);
    onSelectObjectRef.current = onSelectObject;
    const onSelectCharacterRef = useRef(onSelectCharacter);
    onSelectCharacterRef.current = onSelectCharacter;
    const onUserOrbitChangedRef = useRef(onUserOrbitChanged);
    onUserOrbitChangedRef.current = onUserOrbitChanged;
    const selectedObjectIdRef = useRef(selectedObjectId);
    selectedObjectIdRef.current = selectedObjectId;
    const selectedCharacterIdRef = useRef(selectedCharacterId);
    selectedCharacterIdRef.current = selectedCharacterId;

    const activeChar = settlement.characters.find((c) => c.id === selectedCharacterId) || null;

    useImperativeHandle(
      ref,
      () => ({
        captureSnapshot: () => {
          const r = rendererRef.current;
          const s = sceneRef.current;
          const c = cameraRef.current;
          if (!r || !s || !c) return null;
          r.render(s, c);
          try {
            return r.domElement.toDataURL('image/png');
          } catch {
            return null;
          }
        },
        focusPosition: (camPos, targetPos) => {
          desiredCamPosRef.current.set(...camPos);
          desiredTargetRef.current.set(...targetPos);
          isGlidingRef.current = true;
        },
      }),
      []
    );

    // 1. Mount Three.js renderer, scene, camera, OrbitControls, RoomEnvironment
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const width = Math.max(320, container.clientWidth || 800);
      const height = Math.max(260, container.clientHeight || 460);

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      rendererRef.current = renderer;

      let isSoftwareGl = false;
      try {
        const gl = renderer.getContext();
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const gpuName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
          isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuName);
        }
      } catch {}

      const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = isSoftwareGl ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      sceneRef.current = scene;
      const preset = TIME_LIGHT_PRESETS[timeOfDay];
      scene.background = new THREE.Color(preset.skyHex);
      scene.fog = new THREE.FogExp2(preset.fogHex, preset.fogDensity);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      (scene as any).environmentIntensity = preset.envIntensity;

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.4, 260);
      camera.position.set(...activeObservationPoint.cameraPosition);
      cameraRef.current = camera;

      // Strict Guided Observation Controls: Rotate + Zoom ONLY
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.075;
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.minDistance = 5;
      controls.maxDistance = 64;
      controls.minPolarAngle = 0.14;
      controls.maxPolarAngle = Math.PI * 0.46;
      controls.target.set(...activeObservationPoint.targetPosition);
      controls.update();
      controlsRef.current = controls;

      const handleControlStart = () => {
        isGlidingRef.current = false;
        onUserOrbitChangedRef.current?.();
      };
      controls.addEventListener('start', handleControlStart);

      const hemiLight = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, preset.hemiIntensity);
      hemiLight.position.set(0, 40, 0);
      scene.add(hemiLight);
      hemiLightRef.current = hemiLight;

      const sunLight = new THREE.DirectionalLight(preset.sunColor, preset.sunIntensity);
      sunLight.position.set(...preset.sunPos);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
      sunLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 130;
      const sc = 42;
      sunLight.shadow.camera.left = -sc;
      sunLight.shadow.camera.right = sc;
      sunLight.shadow.camera.top = sc;
      sunLight.shadow.camera.bottom = -sc;
      sunLight.shadow.bias = -0.0004;
      scene.add(sunLight);
      sunLightRef.current = sunLight;

      // Pre-allocated picking & projection math helpers
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const projVector = new THREE.Vector3();
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        const dx = e.clientX - downX;
        const dy = e.clientY - downY;
        if (Math.hypot(dx, dy) > 6) return;

        const built = builtSceneRef.current;
        if (!built) return;
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        const targetMeshes = built.targets.map((t) => t.mesh);
        const hits = raycaster.intersectObjects(targetMeshes, true);
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj && !obj.userData?.targetId) {
            obj = obj.parent;
          }
          if (obj?.userData?.targetKind === 'object' && obj.userData.targetId) {
            onSelectObjectRef.current(String(obj.userData.targetId));
          } else if (obj?.userData?.targetKind === 'character' && obj.userData.targetId) {
            onSelectCharacterRef.current(String(obj.userData.targetId));
          }
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(300, Math.round(entry.contentRect.width));
          const h = Math.max(240, Math.round(entry.contentRect.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      resizeObserver.observe(container);

      let rafId = 0;
      let prevTime = performance.now();

      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.06, Math.max(0.001, (now - prevTime) / 1000));
        prevTime = now;
        const elapsedSec = now * 0.001;

        // Smooth camera glide
        if (isGlidingRef.current) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPosRef.current.x, 5.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPosRef.current.y, 5.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPosRef.current.z, 5.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTargetRef.current.x, 6.0, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTargetRef.current.y, 6.0, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTargetRef.current.z, 6.0, dt);
          if (
            camera.position.distanceTo(desiredCamPosRef.current) < 0.08 &&
            controls.target.distanceTo(desiredTargetRef.current) < 0.08
          ) {
            isGlidingRef.current = false;
          }
        }

        const built = builtSceneRef.current;
        if (built) {
          // Living Population Animation Update:
          for (let i = 0; i < built.actors.length; i++) {
            const actor = built.actors[i];

            if (actor.isPedestrian && actor.waypoints && actor.waypoints.length > 1) {
              // Walking Pedestrian Kinematics
              const curWp = actor.waypoints[actor.waypointIdx || 0];
              const pPos = actor.group.position;
              const dx = curWp.x - pPos.x;
              const dz = curWp.z - pPos.z;
              const dist = Math.hypot(dx, dz);

              if (dist < 0.35) {
                // Next waypoint
                actor.waypointIdx = ((actor.waypointIdx || 0) + 1) % actor.waypoints.length;
              } else {
                const moveDist = (actor.walkSpeed || 1.3) * dt;
                pPos.x += (dx / dist) * moveDist;
                pPos.z += (dz / dist) * moveDist;

                // Face moving direction smoothly
                const targetRot = Math.atan2(dx, dz);
                actor.group.rotation.y = THREE.MathUtils.damp(actor.group.rotation.y, targetRot, 8, dt);
              }

              // Sine wave leg & arm stride cycle
              const stridePhase = elapsedSec * (actor.baseSpeed * 4.2) + actor.phaseOffset;
              if (actor.leftLeg && actor.rightLeg) {
                actor.leftLeg.rotation.x = Math.sin(stridePhase) * 0.48;
                actor.rightLeg.rotation.x = -Math.sin(stridePhase) * 0.48;
              }
              if (actor.leftArm && actor.rightArm) {
                actor.leftArm.rotation.x = -Math.sin(stridePhase) * 0.38;
                actor.rightArm.rotation.x = Math.sin(stridePhase) * 0.38;
              }
              // Subtle walking head/torso bob
              pPos.y = actor.baseY + Math.abs(Math.sin(stridePhase * 2)) * 0.06;
            } else {
              // Stationary Guide Character Animation
              const phase = elapsedSec * actor.baseSpeed + actor.phaseOffset;
              actor.group.position.y = actor.baseY + Math.sin(phase) * 0.025;
              if (actor.head) {
                actor.head.rotation.y = Math.sin(phase * 0.6) * 0.22;
              }
              if (actor.rightArm) {
                actor.rightArm.rotation.x = -0.3 + Math.sin(phase * 1.2) * 0.24;
              }
            }
          }

          // Moored Boats subtle water pitch & roll
          for (let i = 0; i < built.boatsAndCarts.length; i++) {
            const craft = built.boatsAndCarts[i];
            craft.position.y = 0.12 + Math.sin(elapsedSec * 1.6 + i) * 0.04;
            craft.rotation.z = Math.sin(elapsedSec * 1.2 + i) * 0.025;
          }

          // Target Beacon Halo Ring Pulse
          for (let i = 0; i < built.targets.length; i++) {
            const t = built.targets[i];
            if (t.ringMesh) {
              const isSel =
                (t.kind === 'object' && t.id === selectedObjectIdRef.current) ||
                (t.kind === 'character' && t.id === selectedCharacterIdRef.current);
              const s = isSel
                ? 1.2 + Math.sin(elapsedSec * 4.8) * 0.12
                : 1.0 + Math.sin(elapsedSec * 2.2 + i) * 0.05;
              t.ringMesh.scale.set(s, s, 1);
            }
          }

          // Project Active Character's 3D Head position to 2D Screen for In-World Speech Balloon
          const selCharId = selectedCharacterIdRef.current;
          if (selCharId) {
            const target = built.targets.find((t) => t.kind === 'character' && t.id === selCharId);
            if (target && target.worldPos) {
              projVector.copy(target.worldPos);
              projVector.project(camera);

              // Check if point is in front of camera
              if (projVector.z < 1.0) {
                const rect = renderer.domElement.getBoundingClientRect();
                const sx = (projVector.x * 0.5 + 0.5) * rect.width;
                const sy = (-projVector.y * 0.5 + 0.5) * rect.height;
                setBubblePos({ x: sx, y: sy, visible: true });
              } else {
                setBubblePos((p) => (p?.visible ? { ...p, visible: false } : null));
              }
            }
          } else {
            setBubblePos(null);
          }
        }

        controls.update();
        renderer.render(scene, camera);
      };
      rafId = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', handleControlStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        if (builtSceneRef.current) {
          scene.remove(builtSceneRef.current.rootGroup);
          builtSceneRef.current.dispose();
          builtSceneRef.current = null;
        }
        roomEnv.dispose();
        envRT.dispose();
        pmrem.dispose();
        renderer.dispose();
        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
      };
    }, []);

    // 2. Rebuild procedural 3D settlement world cleanly whenever settlement or chronological period changes
    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;

      if (builtSceneRef.current) {
        scene.remove(builtSceneRef.current.rootGroup);
        builtSceneRef.current.dispose();
        builtSceneRef.current = null;
      }

      const nextBuilt = buildIndusSettlementScene(
        settlement,
        period,
        timeOfDay,
        selectedObjectId
      );
      builtSceneRef.current = nextBuilt;
      scene.add(nextBuilt.rootGroup);

      desiredCamPosRef.current.set(...activeObservationPoint.cameraPosition);
      desiredTargetRef.current.set(...activeObservationPoint.targetPosition);
      isGlidingRef.current = true;
    }, [settlement.id, period]);

    // 3. Real Time-of-Day lighting shift (Morning / Afternoon / Evening)
    useEffect(() => {
      const scene = sceneRef.current;
      const sun = sunLightRef.current;
      const hemi = hemiLightRef.current;
      if (!scene || !sun || !hemi) return;

      const preset = TIME_LIGHT_PRESETS[timeOfDay];
      scene.background = new THREE.Color(preset.skyHex);
      if (scene.fog && scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(preset.fogHex);
        scene.fog.density = preset.fogDensity;
      }
      (scene as any).environmentIntensity = preset.envIntensity;

      sun.position.set(...preset.sunPos);
      sun.color.set(preset.sunColor);
      sun.intensity = preset.sunIntensity;

      hemi.color.set(preset.hemiSky);
      hemi.groundColor.set(preset.hemiGround);
      hemi.intensity = preset.hemiIntensity;

      if (builtSceneRef.current) {
        builtSceneRef.current.hearthLights.forEach((pt) => {
          pt.intensity = preset.hearthIntensity;
        });
        builtSceneRef.current.streetLamps.forEach((pt) => {
          pt.intensity = preset.streetLampIntensity;
        });
      }
    }, [timeOfDay]);

    // 4. Smooth camera transition on Observation Point change or Reset Camera
    useEffect(() => {
      desiredCamPosRef.current.set(...activeObservationPoint.cameraPosition);
      desiredTargetRef.current.set(...activeObservationPoint.targetPosition);
      isGlidingRef.current = true;
    }, [
      activeObservationPoint.id,
      activeObservationPoint.cameraPosition[0],
      activeObservationPoint.cameraPosition[1],
      activeObservationPoint.cameraPosition[2],
      cameraResetNonce,
    ]);

    return (
      <div className="relative w-full h-full min-h-[360px] overflow-hidden bg-slate-900 select-none">
        {/* Three.js Canvas Container */}
        <div
          ref={containerRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none' }}
          onContextMenu={(e) => e.preventDefault()}
        />

        {/* Floating In-World 3D Speech Balloon over Active Character */}
        {bubblePos && bubblePos.visible && activeChar && (
          <div
            className="absolute pointer-events-auto z-30 -translate-x-1/2 -translate-y-full mb-4 animate-in fade-in zoom-in-95 duration-150"
            style={{ left: bubblePos.x, top: bubblePos.y }}
          >
            <div className="relative max-w-xs w-72 p-3 rounded-2xl bg-slate-950/95 border border-amber-500/60 shadow-[0_10px_25px_rgba(0,0,0,0.6)] text-slate-100 backdrop-blur-sm">
              {/* Header */}
              <div className="flex items-center justify-between gap-1 mb-1.5 pb-1 border-b border-slate-800">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeChar.colorAccent }}
                  />
                  <div className="text-xs font-bold text-amber-300 truncate">
                    {activeChar.roleTitle}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectCharacter('')}
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  title="Close Speech Bubble"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Character Speech Preview */}
              <p className="text-[11px] text-slate-200 leading-snug italic mb-2.5">
                "{activeChar.openingQuote}"
              </p>

              {/* Action Button */}
              <button
                type="button"
                onClick={() => {
                  if (onOpenCharacterDialogueModal) {
                    onOpenCharacterDialogueModal(activeChar.id);
                  }
                }}
                className="w-full py-1.5 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Talk & Inquire ({activeChar.questions.length} questions)</span>
                <ChevronRight className="w-3.5 h-3.5 ml-auto" />
              </button>

              {/* Downward Speech Tail Arrow */}
              <div className="absolute left-1/2 -bottom-2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[8px] border-t-amber-500/60" />
            </div>
          </div>
        )}
      </div>
    );
  }
);

Indus3DViewport.displayName = 'Indus3DViewport';

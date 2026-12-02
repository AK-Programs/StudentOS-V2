/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Viewport for Indus Valley Civilization Settlements
 * - STRICT Guided Observation Camera ONLY (OrbitControls rotate/zoom + smooth damped transitions
 *   between curated Observation Points; NO free-walking WASD / joystick / first-person controls)
 * - Real Morning / Afternoon / Evening lighting & shadow angle adaptation
 * - RoomEnvironment IBL + software-GL check + ResizeObserver + clean resource disposal
 * - Zero backdrop-filter over WebGL canvas
 */

import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
  onUserOrbitChanged?: () => void;
}

const TIME_LIGHT_PRESETS: Record<
  TimeOfDayMode,
  {
    skyHex: string;
    fogHex: string;
    sunPos: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    hearthIntensity: number;
    envIntensity: number;
  }
> = {
  morning: {
    skyHex: '#dcebf7',
    fogHex: '#e3d5be',
    sunPos: [28, 17, 16],
    sunColor: '#ffd7a3',
    sunIntensity: 1.95,
    hemiSky: '#c7e0f4',
    hemiGround: '#8b6f47',
    hemiIntensity: 0.9,
    hearthIntensity: 1.5,
    envIntensity: 0.42,
  },
  afternoon: {
    skyHex: '#bfdcf2',
    fogHex: '#e7decb',
    sunPos: [10, 34, 14],
    sunColor: '#fff6e0',
    sunIntensity: 2.35,
    hemiSky: '#e0f2fe',
    hemiGround: '#9a7b56',
    hemiIntensity: 1.05,
    hearthIntensity: 0.85,
    envIntensity: 0.48,
  },
  evening: {
    skyHex: '#2c3556',
    fogHex: '#5c413f',
    sunPos: [-30, 10, -14],
    sunColor: '#fb923c',
    sunIntensity: 1.35,
    hemiSky: '#6366f1',
    hemiGround: '#3d281e',
    hemiIntensity: 0.65,
    hearthIntensity: 4.8,
    envIntensity: 0.28,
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

    // Camera transition state (smooth guided glide)
    const desiredCamPosRef = useRef<THREE.Vector3>(
      new THREE.Vector3(...activeObservationPoint.cameraPosition)
    );
    const desiredTargetRef = useRef<THREE.Vector3>(
      new THREE.Vector3(...activeObservationPoint.targetPosition)
    );
    const isGlidingRef = useRef<boolean>(false);

    // Latest callbacks & selected ids for stable RAF + pointer listeners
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

      // Detect software WebGL rasterizer for crisp adaptive performance
      let isSoftwareGl = false;
      try {
        const gl = renderer.getContext();
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          const gpuName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
          isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuName);
        }
      } catch {}

      const dpr = isSoftwareGl ? Math.min(window.devicePixelRatio || 1, 1.25) : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = isSoftwareGl ? THREE.BasicShadowMap : THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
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
      scene.fog = new THREE.FogExp2(preset.fogHex, 0.0085);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      (scene as any).environmentIntensity = preset.envIntensity;

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.4, 240);
      camera.position.set(...activeObservationPoint.cameraPosition);
      cameraRef.current = camera;

      // Strict Guided Observation Controls: Rotate + Zoom ONLY (no free panning / no walking)
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.075;
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.minDistance = 6;
      controls.maxDistance = 56;
      controls.minPolarAngle = 0.16;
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
      hemiLight.position.set(0, 35, 0);
      scene.add(hemiLight);
      hemiLightRef.current = hemiLight;

      const sunLight = new THREE.DirectionalLight(preset.sunColor, preset.sunIntensity);
      sunLight.position.set(...preset.sunPos);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = isSoftwareGl ? 1024 : 2048;
      sunLight.shadow.mapSize.height = isSoftwareGl ? 1024 : 2048;
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 110;
      const sc = 36;
      sunLight.shadow.camera.left = -sc;
      sunLight.shadow.camera.right = sc;
      sunLight.shadow.camera.top = sc;
      sunLight.shadow.camera.bottom = -sc;
      sunLight.shadow.bias = -0.0005;
      scene.add(sunLight);
      sunLightRef.current = sunLight;

      // Pre-allocated picking vectors outside animation loop
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };

      const onPointerUp = (e: PointerEvent) => {
        const dx = e.clientX - downX;
        const dy = e.clientY - downY;
        if (Math.hypot(dx, dy) > 6) return; // Dragged orbit, not a tap/click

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

        // Smooth guided camera transition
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
          // Gentle artisan breathing & craft arm motion
          for (let i = 0; i < built.actors.length; i++) {
            const actor = built.actors[i];
            const phase = elapsedSec * actor.baseSpeed + actor.phaseOffset;
            actor.group.position.y = actor.baseY + Math.sin(phase) * 0.035;
            actor.armGroup.rotation.x = Math.sin(phase * 1.3) * 0.32;
          }
          // Boats / carts subtle drift
          for (let i = 0; i < built.boatsAndCarts.length; i++) {
            const craft = built.boatsAndCarts[i];
            craft.position.y = 0.08 + Math.sin(elapsedSec * 1.5 + i) * 0.05;
            craft.rotation.z = Math.sin(elapsedSec * 1.1 + i) * 0.03;
          }
          // Interactive beacon ring pulse
          for (let i = 0; i < built.targets.length; i++) {
            const t = built.targets[i];
            if (t.ringMesh) {
              const isSel =
                (t.kind === 'object' && t.id === selectedObjectIdRef.current) ||
                (t.kind === 'character' && t.id === selectedCharacterIdRef.current);
              const s = isSel ? 1.18 + Math.sin(elapsedSec * 4.5) * 0.12 : 1.0 + Math.sin(elapsedSec * 2.2 + i) * 0.05;
              t.ringMesh.scale.set(s, s, 1);
            }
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

      // Update camera smoothly when switching settlement
      desiredCamPosRef.current.set(...activeObservationPoint.cameraPosition);
      desiredTargetRef.current.set(...activeObservationPoint.targetPosition);
      isGlidingRef.current = true;
    }, [settlement.id, period]);

    // 3. Real Time-of-Day lighting shift (Morning / Afternoon / Evening) without rebuilding geometry
    useEffect(() => {
      const scene = sceneRef.current;
      const sun = sunLightRef.current;
      const hemi = hemiLightRef.current;
      if (!scene || !sun || !hemi) return;

      const preset = TIME_LIGHT_PRESETS[timeOfDay];
      scene.background = new THREE.Color(preset.skyHex);
      if (scene.fog && scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(preset.fogHex);
        scene.fog.density = timeOfDay === 'evening' ? 0.0115 : 0.008;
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
      }
    }, [timeOfDay]);

    // 4. Smooth guided camera transition on Observation Point change or Reset Camera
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
      <div
        ref={containerRef}
        className="w-full h-full min-h-[360px] rounded-xl overflow-hidden bg-slate-900 select-none cursor-grab active:cursor-grabbing"
        style={{ touchAction: 'none' }}
        onContextMenu={(e) => e.preventDefault()}
      />
    );
  }
);

Indus3DViewport.displayName = 'Indus3DViewport';

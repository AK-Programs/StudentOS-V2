/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Option A: 3D Learning Stage
 * - Genuine live camera feed (<video>) + transparent Three.js WebGL overlay
 * - Reuses real VYTRON HoloLab 3D models via buildHoloLabScene()
 * - Surface placement reticle supporting 1 to 3 simultaneous placed models
 * - Full transform controls (move, rotate, resize, explode layers, raycast part inspect)
 * - On-device camera hand-gesture controls + always-available touch/mouse/keyboard fallback
 * - Movable & minimizable AR Learning Panel (part details, guided steps, quiz)
 * - Immediate MediaStream track termination and Three.js disposal on exit/unmount
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  CheckCircle2,
  Compass,
  Hand,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Sliders,
  Target,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  HOLOLAB_MODULES,
  HOLOLAB_SUBJECTS,
  getHoloLabModulesBySubject,
} from '../hololab/holoLabCatalog';
import { buildHoloLabScene, type BuiltHoloLabScene } from '../hololab/holoLabSceneBuilders';
import type { HoloLabModule, HoloLabSubjectId } from '../hololab/holoLabTypes';
import {
  detectSoftwareWebGL,
  OnDeviceCameraGestureTracker,
  requestArCameraStream,
  stopMediaStreamSafely,
  type ArGestureFrame,
} from '../../../../lib/arCapabilityAndGestureEngine';

interface PlacedArModel {
  instanceId: string;
  moduleId: string;
  title: string;
  position: [number, number, number];
  rotationY: number;
  rotationX: number;
  scale: number;
  explode: number;
}

interface ArThreeDLearningStageProps {
  initialModuleId: string;
  learningMode: 'study' | 'explore';
  useCamera: boolean;
  gestureSensitivity: number;
  onChangeGestureSensitivity: (val: number) => void;
  onOpenGuide: (tab?: 'intro' | 'gestures' | 'practice' | 'compatibility') => void;
  onExitAr: () => void;
}

const DEFAULT_GESTURE_FRAME: ArGestureFrame = {
  gesture: 'none',
  trackingActive: false,
  cursorX: 0.5,
  cursorY: 0.5,
  deltaX: 0,
  deltaY: 0,
  scaleDelta: 1,
  rotateDelta: 0,
  confidence: 0,
  handCount: 0,
  statusMessage: 'Move your hand into camera view or use touch/mouse controls.',
};

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m?.dispose?.());
    } else if (mat && typeof (mat as THREE.Material).dispose === 'function') {
      (mat as THREE.Material).dispose();
    }
  });
}

export const ArThreeDLearningStage: React.FC<ArThreeDLearningStageProps> = ({
  initialModuleId,
  learningMode,
  useCamera,
  gestureSensitivity,
  onChangeGestureSensitivity,
  onOpenGuide,
  onExitAr,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<OnDeviceCameraGestureTracker | null>(null);

  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'active' | 'fallback'>(
    useCamera ? 'starting' : 'fallback'
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [gesturesEnabled, setGesturesEnabled] = useState(useCamera);
  const [gesturesPaused, setGesturesPaused] = useState(false);
  const [gestureFrame, setGestureFrame] = useState<ArGestureFrame>(DEFAULT_GESTURE_FRAME);

  // Placed 3D models (1 to 3 simultaneous models on AR surface)
  const initialModule = useMemo(
    () => HOLOLAB_MODULES.find((m) => m.id === initialModuleId) || HOLOLAB_MODULES[0],
    [initialModuleId]
  );
  const [placementMode, setPlacementMode] = useState(true);
  const [pendingModuleId, setPendingModuleId] = useState<string>(initialModule.id);
  const [placedModels, setPlacedModels] = useState<PlacedArModel[]>([
    {
      instanceId: 'ar-model-1',
      moduleId: initialModule.id,
      title: initialModule.title,
      position: [0, -0.35, 0],
      rotationY: 0.25,
      rotationX: 0.12,
      scale: 0.85,
      explode: 0,
    },
  ]);
  const [activeInstanceId, setActiveInstanceId] = useState<string>('ar-model-1');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(initialModule.parts[0]?.id || null);

  // Catalog drawer for adding / switching models inside AR
  const [showCatalogDrawer, setShowCatalogDrawer] = useState(false);
  const [catalogSubject, setCatalogSubject] = useState<HoloLabSubjectId>(initialModule.subject);
  const [catalogSearch, setCatalogSearch] = useState('');

  // Movable, minimizable AR Learning Panel
  const [panelMinimized, setPanelMinimized] = useState(false);
  const [panelTab, setPanelTab] = useState<'part' | 'steps' | 'quiz'>('part');
  const [panelPos, setPanelPos] = useState<{ x: number; y: number }>({ x: 16, y: 76 });
  const [stepIdx, setStepIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const panelDragRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 16,
    origY: 76,
  });

  // Live refs for Three.js animation loop without remounting WebGL
  const placedModelsRef = useRef<PlacedArModel[]>(placedModels);
  const activeInstanceIdRef = useRef<string>(activeInstanceId);
  const selectedPartIdRef = useRef<string | null>(selectedPartId);
  const placementModeRef = useRef<boolean>(placementMode);
  const builtMapRef = useRef<
    Map<
      string,
      {
        moduleId: string;
        wrapper: THREE.Group;
        built: BuiltHoloLabScene;
      }
    >
  >(new Map());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const camera3DRef = useRef<THREE.PerspectiveCamera | null>(null);
  const reticleRef = useRef<THREE.Group | null>(null);
  const pointerDragRef = useRef<{
    active: boolean;
    mode: 'rotate' | 'move';
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({ active: false, mode: 'rotate', lastX: 0, lastY: 0, moved: false });

  useEffect(() => {
    placedModelsRef.current = placedModels;
  }, [placedModels]);

  useEffect(() => {
    activeInstanceIdRef.current = activeInstanceId;
  }, [activeInstanceId]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
  }, [selectedPartId]);

  useEffect(() => {
    placementModeRef.current = placementMode;
  }, [placementMode]);

  const activePlaced = useMemo(
    () => placedModels.find((m) => m.instanceId === activeInstanceId) || placedModels[0] || null,
    [placedModels, activeInstanceId]
  );

  const activeModule: HoloLabModule = useMemo(() => {
    if (!activePlaced) return initialModule;
    return HOLOLAB_MODULES.find((m) => m.id === activePlaced.moduleId) || initialModule;
  }, [activePlaced, initialModule]);

  const activePart = useMemo(
    () => activeModule.parts.find((p) => p.id === selectedPartId) || activeModule.parts[0] || null,
    [activeModule, selectedPartId]
  );

  const updateActiveModel = useCallback(
    (updater: (model: PlacedArModel) => PlacedArModel) => {
      setPlacedModels((prev) =>
        prev.map((m) => (m.instanceId === activeInstanceIdRef.current ? updater(m) : m))
      );
    },
    []
  );

  // Stop camera & gesture tracker safely
  const shutdownCameraAndTracker = useCallback(() => {
    trackerRef.current?.stop();
    trackerRef.current = null;
    stopMediaStreamSafely(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleExit = useCallback(() => {
    shutdownCameraAndTracker();
    onExitAr();
  }, [shutdownCameraAndTracker, onExitAr]);

  // Initialize camera stream only when useCamera is true
  useEffect(() => {
    if (!useCamera) {
      setCameraStatus('fallback');
      setGesturesEnabled(false);
      return;
    }
    let cancelled = false;
    setCameraStatus('starting');
    setCameraError(null);

    requestArCameraStream(facingMode === 'environment').then((res) => {
      if (cancelled) {
        stopMediaStreamSafely(res.stream);
        return;
      }
      if (!res.ok || !res.stream) {
        setCameraStatus('fallback');
        setCameraError(res.error || 'Camera unavailable. Continuing in Standard 3D Mode.');
        setGesturesEnabled(false);
        return;
      }
      streamRef.current = res.stream;
      setFacingMode(res.facingMode || 'environment');
      if (videoRef.current) {
        videoRef.current.srcObject = res.stream;
        videoRef.current.play().catch(() => {});
      }
      setCameraStatus('active');
    });

    return () => {
      cancelled = true;
      shutdownCameraAndTracker();
    };
  }, [useCamera, facingMode, shutdownCameraAndTracker]);

  // Run on-device camera gesture tracker when camera is active & gestures enabled
  useEffect(() => {
    if (cameraStatus !== 'active' || !gesturesEnabled || !videoRef.current) {
      trackerRef.current?.stop();
      trackerRef.current = null;
      return;
    }
    const tracker = new OnDeviceCameraGestureTracker({
      sensitivity: gestureSensitivity,
      mirrorX: facingMode === 'user',
    });
    tracker.setPaused(gesturesPaused);
    trackerRef.current = tracker;

    tracker.start(videoRef.current, (frame) => {
      setGestureFrame(frame);
      if (frame.gesture === 'paused' || !frame.trackingActive) return;

      if (frame.gesture === 'pinch_drag') {
        updateActiveModel((m) => ({
          ...m,
          position: [
            Math.max(-3.2, Math.min(3.2, m.position[0] + frame.deltaX * 5.0)),
            Math.max(-2.0, Math.min(2.2, m.position[1] - frame.deltaY * 4.2)),
            m.position[2],
          ],
        }));
      } else if (frame.gesture === 'two_hand_scale') {
        updateActiveModel((m) => ({
          ...m,
          scale: Math.max(0.35, Math.min(2.1, m.scale * frame.scaleDelta)),
        }));
      } else if (frame.gesture === 'two_hand_rotate') {
        updateActiveModel((m) => ({
          ...m,
          rotationY: m.rotationY + frame.rotateDelta * 1.6,
        }));
      } else if (frame.gesture === 'swipe_left' || frame.gesture === 'swipe_right') {
        const dir = frame.gesture === 'swipe_right' ? 1 : -1;
        setPlacedModels((prev) => {
          if (prev.length > 1) {
            const idx = prev.findIndex((p) => p.instanceId === activeInstanceIdRef.current);
            const next = prev[(idx + dir + prev.length) % prev.length];
            if (next) setActiveInstanceId(next.instanceId);
          } else {
            return prev.map((m) => ({ ...m, rotationY: m.rotationY + dir * 0.65 }));
          }
          return prev;
        });
      } else if (frame.gesture === 'pinch') {
        // Raycast at spatial cursor to select a 3D part
        const cam = camera3DRef.current;
        if (!cam) return;
        const ndc = new THREE.Vector2(frame.cursorX * 2 - 1, -(frame.cursorY * 2 - 1));
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, cam);
        const meshes: THREE.Object3D[] = [];
        builtMapRef.current.forEach((entry) => {
          meshes.push(...entry.built.interactiveMeshes);
        });
        const hits = raycaster.intersectObjects(meshes, false);
        for (const h of hits) {
          let cur: THREE.Object3D | null = h.object;
          while (cur) {
            if (cur.userData?.partId) {
              setSelectedPartId(String(cur.userData.partId));
              setPanelMinimized(false);
              setPanelTab('part');
              return;
            }
            cur = cur.parent;
          }
        }
      }
    });

    return () => {
      tracker.stop();
      trackerRef.current = null;
    };
  }, [cameraStatus, gesturesEnabled, facingMode, updateActiveModel]);

  useEffect(() => {
    trackerRef.current?.setSensitivity(gestureSensitivity);
  }, [gestureSensitivity]);

  useEffect(() => {
    trackerRef.current?.setPaused(gesturesPaused);
  }, [gesturesPaused]);

  // Synchronize placedModels array with Three.js scene wrappers
  const syncPlacedModelsToScene = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const currentMap = builtMapRef.current;
    const keepIds = new Set(placedModelsRef.current.map((m) => m.instanceId));

    // Remove deleted instances
    for (const [id, entry] of currentMap.entries()) {
      if (!keepIds.has(id)) {
        scene.remove(entry.wrapper);
        disposeObjectTree(entry.wrapper);
        currentMap.delete(id);
      }
    }

    // Add or update existing instances
    placedModelsRef.current.forEach((pm) => {
      const existing = currentMap.get(pm.instanceId);
      if (existing && existing.moduleId === pm.moduleId) {
        existing.wrapper.position.set(pm.position[0], pm.position[1], pm.position[2]);
        existing.wrapper.rotation.set(pm.rotationX, pm.rotationY, 0);
        existing.wrapper.scale.setScalar(pm.scale);
        return;
      }
      if (existing) {
        scene.remove(existing.wrapper);
        disposeObjectTree(existing.wrapper);
        currentMap.delete(pm.instanceId);
      }
      const modDef = HOLOLAB_MODULES.find((m) => m.id === pm.moduleId) || HOLOLAB_MODULES[0];
      const built = buildHoloLabScene(modDef);
      const wrapper = new THREE.Group();
      wrapper.userData.instanceId = pm.instanceId;
      wrapper.add(built.rootGroup);
      wrapper.position.set(pm.position[0], pm.position[1], pm.position[2]);
      wrapper.rotation.set(pm.rotationX, pm.rotationY, 0);
      wrapper.scale.setScalar(pm.scale);
      scene.add(wrapper);
      currentMap.set(pm.instanceId, { moduleId: pm.moduleId, wrapper, built });
    });
  }, []);

  useEffect(() => {
    syncPlacedModelsToScene();
  }, [placedModels, syncPlacedModelsToScene]);

  // Mount transparent-alpha Three.js renderer over camera video
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    camera.position.set(0, 1.35, 6.2);
    camera.lookAt(0, -0.2, 0);
    camera3DRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.25);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    // Surface placement reticle ring
    const reticle = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.08, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.38, 32),
      new THREE.MeshBasicMaterial({ color: 0x818cf8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    reticle.add(outerRing, innerRing);
    reticle.position.set(0, -1.65, 0);
    scene.add(reticle);
    reticleRef.current = reticle;

    syncPlacedModelsToScene();

    // Pointer / touch interaction on 3D canvas
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      pointerDragRef.current = {
        active: true,
        mode: e.shiftKey ? 'move' : 'rotate',
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      const drag = pointerDragRef.current;
      if (!drag.active) return;
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;

      if (drag.mode === 'move') {
        updateActiveModel((m) => ({
          ...m,
          position: [
            Math.max(-3.2, Math.min(3.2, m.position[0] + dx * 0.01)),
            Math.max(-2.0, Math.min(2.2, m.position[1] - dy * 0.01)),
            m.position[2],
          ],
        }));
      } else {
        updateActiveModel((m) => ({
          ...m,
          rotationY: m.rotationY + dx * 0.01,
          rotationX: Math.max(-1.2, Math.min(1.2, m.rotationX + dy * 0.008)),
        }));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = pointerDragRef.current.active && !pointerDragRef.current.moved;
      pointerDragRef.current.active = false;
      if (!wasClick) return;

      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const meshes: THREE.Object3D[] = [];
      builtMapRef.current.forEach((entry) => {
        meshes.push(...entry.built.interactiveMeshes);
      });
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        let cur: THREE.Object3D | null = hits[0].object;
        let foundPart: string | null = null;
        let foundInstance: string | null = null;
        while (cur) {
          if (!foundPart && cur.userData?.partId) foundPart = String(cur.userData.partId);
          if (!foundInstance && cur.userData?.instanceId) foundInstance = String(cur.userData.instanceId);
          cur = cur.parent;
        }
        if (foundInstance) setActiveInstanceId(foundInstance);
        if (foundPart) {
          setSelectedPartId(foundPart);
          setPanelMinimized(false);
          setPanelTab('part');
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.07 : 0.93;
      updateActiveModel((m) => ({
        ...m,
        scale: Math.max(0.35, Math.min(2.1, m.scale * factor)),
      }));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(260, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let disposed = false;

    const renderLoop = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      if (reticleRef.current) {
        reticleRef.current.visible = placementModeRef.current;
        reticleRef.current.rotation.y = elapsed * 0.45;
      }

      const selPart = selectedPartIdRef.current;
      const modelsById = new Map(placedModelsRef.current.map((m) => [m.instanceId, m]));

      builtMapRef.current.forEach((entry, instanceId) => {
        const state = modelsById.get(instanceId);
        if (!state) return;
        entry.wrapper.position.set(state.position[0], state.position[1], state.position[2]);
        entry.wrapper.rotation.set(state.rotationX, state.rotationY, 0);
        entry.wrapper.scale.setScalar(state.scale);

        entry.built.explodableParts.forEach((ep) => {
          ep.group.position.set(
            ep.basePosition.x + ep.explodeOffset.x * state.explode,
            ep.basePosition.y + ep.explodeOffset.y * state.explode,
            ep.basePosition.z + ep.explodeOffset.z * state.explode
          );
        });

        entry.built.interactiveMeshes.forEach((obj) => {
          const mesh = obj as THREE.Mesh;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (!mat || !('emissive' in mat)) return;
          const pid = mesh.userData?.partId;
          const baseColor: THREE.Color = mesh.userData?.baseEmissive || new THREE.Color(0x000000);
          const baseInt: number = mesh.userData?.baseEmissiveIntensity ?? 0;
          if (instanceId === activeInstanceIdRef.current && pid === selPart) {
            mat.emissive.set('#38bdf8');
            mat.emissiveIntensity = 0.65;
          } else {
            mat.emissive.copy(baseColor);
            mat.emissiveIntensity = baseInt;
          }
        });

        entry.built.update(dt, elapsed);
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(renderLoop);
        }, 42);
      } else {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    rafId = requestAnimationFrame(renderLoop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);

      builtMapRef.current.forEach((entry) => {
        scene.remove(entry.wrapper);
        disposeObjectTree(entry.wrapper);
      });
      builtMapRef.current.clear();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      camera3DRef.current = null;
    };
  }, [syncPlacedModelsToScene, updateActiveModel]);

  // Keyboard accessibility controls for 3D transforms
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') updateActiveModel((m) => ({ ...m, rotationY: m.rotationY - 0.2 }));
      if (e.key === 'ArrowRight') updateActiveModel((m) => ({ ...m, rotationY: m.rotationY + 0.2 }));
      if (e.key === '+' || e.key === '=') updateActiveModel((m) => ({ ...m, scale: Math.min(2.1, m.scale + 0.1) }));
      if (e.key === '-') updateActiveModel((m) => ({ ...m, scale: Math.max(0.35, m.scale - 0.1) }));
      if (e.key.toLowerCase() === 'r') {
        updateActiveModel((m) => ({ ...m, position: [0, -0.35, 0], rotationX: 0.12, rotationY: 0.25, scale: 0.85, explode: 0 }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [updateActiveModel]);

  // Place additional model (up to 3 simultaneous models)
  const handlePlaceNewModel = (modId: string) => {
    const modDef = HOLOLAB_MODULES.find((m) => m.id === modId) || HOLOLAB_MODULES[0];
    if (placedModels.length >= 3) {
      // Replace active model when 3 are already placed
      updateActiveModel((m) => ({
        ...m,
        moduleId: modDef.id,
        title: modDef.title,
        explode: 0,
      }));
      setSelectedPartId(modDef.parts[0]?.id || null);
      setStepIdx(0);
      setQuizAnswers({});
      setShowCatalogDrawer(false);
      return;
    }
    const offsetPositions: Array<[number, number, number]> = [
      [0, -0.35, 0],
      [-2.1, -0.35, -0.4],
      [2.1, -0.35, -0.4],
    ];
    const nextIdx = placedModels.length;
    const newId = `ar-model-${Date.now()}`;
    setPlacedModels((prev) => [
      ...prev,
      {
        instanceId: newId,
        moduleId: modDef.id,
        title: modDef.title,
        position: offsetPositions[nextIdx] || [0, -0.35, 0],
        rotationY: 0.2,
        rotationX: 0.1,
        scale: 0.72,
        explode: 0,
      },
    ]);
    setActiveInstanceId(newId);
    setSelectedPartId(modDef.parts[0]?.id || null);
    setStepIdx(0);
    setQuizAnswers({});
    setPlacementMode(false);
    setShowCatalogDrawer(false);
  };

  const handleRemoveActiveModel = () => {
    if (placedModels.length <= 1) return;
    const remaining = placedModels.filter((m) => m.instanceId !== activeInstanceId);
    setPlacedModels(remaining);
    if (remaining[0]) {
      setActiveInstanceId(remaining[0].instanceId);
      const nextMod = HOLOLAB_MODULES.find((m) => m.id === remaining[0].moduleId);
      setSelectedPartId(nextMod?.parts[0]?.id || null);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const list = learningMode === 'study' && !q ? getHoloLabModulesBySubject(catalogSubject) : HOLOLAB_MODULES;
    if (!q) return list;
    return list.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q)
    );
  }, [catalogSearch, catalogSubject, learningMode]);

  // Drag handler for movable AR Learning Panel
  const startPanelDrag = (e: React.PointerEvent) => {
    panelDragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: panelPos.x,
      origY: panelPos.y,
    };
    const onMove = (ev: PointerEvent) => {
      if (!panelDragRef.current.dragging) return;
      setPanelPos({
        x: Math.max(8, Math.min(window.innerWidth - 320, panelDragRef.current.origX + (ev.clientX - panelDragRef.current.startX))),
        y: Math.max(60, Math.min(window.innerHeight - 160, panelDragRef.current.origY + (ev.clientY - panelDragRef.current.startY))),
      });
    };
    const onUp = () => {
      panelDragRef.current.dragging = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="relative w-full h-full bg-slate-950 overflow-hidden select-none text-slate-100">
      {/* Background: Live Camera Video OR Standard 3D Spatial Backdrop */}
      {cameraStatus === 'active' ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, rgba(14, 165, 233, 0.14), rgba(2, 6, 23, 0.98) 72%)',
          }}
        />
      )}

      {/* Transparent Three.js WebGL Overlay */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* On-Device Hand Gesture Spatial Cursor */}
      {cameraStatus === 'active' && gesturesEnabled && gestureFrame.trackingActive && !gesturesPaused && (
        <div
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{
            left: `${gestureFrame.cursorX * 100}%`,
            top: `${gestureFrame.cursorY * 100}%`,
          }}
        >
          <div
            className={`w-9 h-9 rounded-full border-2 flex items-center justify-center ${
              gestureFrame.gesture === 'pinch' || gestureFrame.gesture === 'pinch_drag'
                ? 'border-emerald-400 bg-emerald-500/25 scale-90'
                : 'border-sky-400 bg-sky-500/15'
            }`}
          >
            <div className="w-2 h-2 rounded-full bg-white" />
          </div>
          <div className="mt-1 px-2 py-0.5 rounded bg-slate-950/90 border border-slate-700 text-[10px] font-semibold text-sky-200 whitespace-nowrap text-center">
            {gestureFrame.gesture.replace('_', ' ')}
          </div>
        </div>
      )}

      {/* Top AR HUD Bar (No backdrop-blur over WebGL) */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={handleExit}
            className="px-3 py-1.5 rounded-lg bg-slate-950/95 border border-rose-500/50 hover:bg-rose-950/80 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Exit AR</span>
          </button>

          <div className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              {cameraStatus === 'active'
                ? 'Camera Active · On-Device Only'
                : cameraStatus === 'starting'
                ? 'Requesting Camera...'
                : 'Standard 3D Mode (Camera Off)'}
            </span>
          </div>

          {cameraStatus === 'active' && (
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 hover:border-sky-500 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
              title="Switch front/rear camera"
            >
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">{facingMode === 'environment' ? 'Rear Cam' : 'Front Cam'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          {cameraStatus === 'active' && (
            <>
              <button
                type="button"
                onClick={() => setGesturesEnabled((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  gesturesEnabled
                    ? 'bg-sky-950/95 border-sky-500/60 text-sky-200'
                    : 'bg-slate-950/95 border-slate-700 text-slate-300'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>{gesturesEnabled ? 'Gestures On' : 'Gestures Off'}</span>
              </button>
              {gesturesEnabled && (
                <button
                  type="button"
                  onClick={() => setGesturesPaused((p) => !p)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  {gesturesPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                  <span className="hidden sm:inline">{gesturesPaused ? 'Resume' : 'Pause'}</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setShowCatalogDrawer((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Models ({placedModels.length}/3)</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenGuide('gestures')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 hover:border-sky-500 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">AR Guide</span>
          </button>
        </div>
      </div>

      {/* Camera Fallback Notice */}
      {cameraError && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 max-w-lg px-3.5 py-2 rounded-lg bg-amber-950/95 border border-amber-500/50 text-amber-200 text-xs flex items-center gap-2">
          <span>{cameraError}</span>
          <button
            type="button"
            onClick={() => setCameraError(null)}
            className="p-0.5 text-amber-300 hover:text-white cursor-pointer"
            aria-label="Dismiss camera notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Surface Placement Banner */}
      {placementMode && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl bg-slate-950/95 border border-sky-500/60 flex items-center gap-3 text-xs">
          <Target className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-slate-200">Aim the reticle at a flat surface, then lock model placement.</span>
          <button
            type="button"
            onClick={() => setPlacementMode(false)}
            className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer whitespace-nowrap"
          >
            Lock Placement
          </button>
        </div>
      )}

      {/* Movable & Minimizable AR Learning Panel */}
      <div
        className="absolute z-20 w-[300px] sm:w-[330px] rounded-xl bg-slate-950/95 border border-slate-700 shadow-2xl overflow-hidden"
        style={{ left: `${panelPos.x}px`, top: `${panelPos.y}px` }}
      >
        <div
          onPointerDown={startPanelDrag}
          className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Move className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-xs font-bold text-white truncate">{activeModule.title}</span>
          </div>
          <button
            type="button"
            onClick={() => setPanelMinimized((m) => !m)}
            className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
            aria-label={panelMinimized ? 'Expand learning panel' : 'Minimize learning panel'}
          >
            {panelMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {!panelMinimized && (
          <div className="p-3 space-y-2.5 max-h-[55vh] overflow-y-auto text-xs">
            {/* Placed Instances Switcher */}
            {placedModels.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {placedModels.map((pm, idx) => (
                  <button
                    key={pm.instanceId}
                    type="button"
                    onClick={() => {
                      setActiveInstanceId(pm.instanceId);
                      const mod = HOLOLAB_MODULES.find((m) => m.id === pm.moduleId);
                      setSelectedPartId(mod?.parts[0]?.id || null);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      pm.instanceId === activeInstanceId
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    #{idx + 1} {pm.title}
                  </button>
                ))}
              </div>
            )}

            {/* Learning Objective */}
            <p className="text-[11px] text-slate-300 leading-relaxed bg-slate-900/90 border border-slate-800 rounded-lg p-2">
              <span className="font-semibold text-sky-300">Objective: </span>
              {activeModule.learningObjective}
            </p>

            {/* Panel Sub-tabs */}
            <div className="grid grid-cols-3 gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
              {(['part', 'steps', 'quiz'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPanelTab(t)}
                  className={`py-1 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                    panelTab === t ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t === 'part' ? 'Inspect Part' : t === 'steps' ? 'Guided' : 'Quiz'}
                </button>
              ))}
            </div>

            {panelTab === 'part' && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                  {activeModule.parts.map((part) => (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => setSelectedPartId(part.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                        activePart?.id === part.id
                          ? 'bg-sky-950 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {part.name}
                    </button>
                  ))}
                </div>
                {activePart && (
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                    <div className="font-bold text-white">{activePart.name}</div>
                    <p className="text-slate-300 leading-relaxed">{activePart.summary}</p>
                    <p className="text-slate-400 leading-relaxed">
                      <strong className="text-slate-200">Function: </strong>
                      {activePart.functionDetail}
                    </p>
                    <p className="text-emerald-300 text-[11px]">
                      <strong>Key Fact: </strong>
                      {activePart.keyFact}
                    </p>
                  </div>
                )}
              </div>
            )}

            {panelTab === 'steps' && (
              <div className="space-y-2">
                {activeModule.guidedSteps[stepIdx] && (
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                    <div className="text-[11px] font-mono text-sky-400">
                      Step {stepIdx + 1} of {activeModule.guidedSteps.length}
                    </div>
                    <div className="font-bold text-white">{activeModule.guidedSteps[stepIdx].title}</div>
                    <p className="text-slate-300 leading-relaxed">{activeModule.guidedSteps[stepIdx].instruction}</p>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={stepIdx <= 0}
                    onClick={() => {
                      const next = Math.max(0, stepIdx - 1);
                      setStepIdx(next);
                      const s = activeModule.guidedSteps[next];
                      if (s?.focusPartId) setSelectedPartId(s.focusPartId);
                      if (typeof s?.recommendedExplode === 'number') {
                        updateActiveModel((m) => ({ ...m, explode: s.recommendedExplode || 0 }));
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-slate-800 disabled:opacity-40 text-slate-200 font-semibold cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={stepIdx >= activeModule.guidedSteps.length - 1}
                    onClick={() => {
                      const next = Math.min(activeModule.guidedSteps.length - 1, stepIdx + 1);
                      setStepIdx(next);
                      const s = activeModule.guidedSteps[next];
                      if (s?.focusPartId) setSelectedPartId(s.focusPartId);
                      if (typeof s?.recommendedExplode === 'number') {
                        updateActiveModel((m) => ({ ...m, explode: s.recommendedExplode || 0 }));
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-indigo-600 disabled:opacity-40 text-white font-semibold cursor-pointer"
                  >
                    Next Step
                  </button>
                </div>
              </div>
            )}

            {panelTab === 'quiz' && (
              <div className="space-y-2.5">
                {activeModule.quiz.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  const answered = chosen !== undefined;
                  return (
                    <div key={q.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                      <p className="font-semibold text-white">
                        {qIdx + 1}. {q.question}
                      </p>
                      <div className="space-y-1">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect = oIdx === q.correctIndex;
                          const isSelected = chosen === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                              className={`w-full text-left px-2 py-1.5 rounded border text-[11px] cursor-pointer ${
                                answered && isCorrect
                                  ? 'bg-emerald-950 border-emerald-500 text-emerald-200'
                                  : answered && isSelected && !isCorrect
                                  ? 'bg-rose-950 border-rose-500 text-rose-200'
                                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-[11px] text-sky-300 pt-1">{q.explanation}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Model Selector Drawer (Add / Switch Models) */}
      {showCatalogDrawer && (
        <div className="absolute top-16 right-3 z-30 w-80 max-h-[70vh] rounded-xl bg-slate-950/95 border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-sky-400" />
              Place or Switch 3D Model
            </span>
            <button
              type="button"
              onClick={() => setShowCatalogDrawer(false)}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 space-y-2.5 overflow-y-auto">
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Search models (cell, heart, atom, solar...)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500"
            />
            <div className="flex flex-wrap gap-1">
              {HOLOLAB_SUBJECTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setCatalogSubject(s.id);
                    setCatalogSearch('');
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                    catalogSubject === s.id
                      ? 'bg-sky-600 border-sky-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              {filteredCatalog.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    setPendingModuleId(mod.id);
                    handlePlaceNewModel(mod.id);
                  }}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    pendingModuleId === mod.id
                      ? 'bg-indigo-950/90 border-indigo-400 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-sky-500/60'
                  }`}
                >
                  <div className="text-xs font-bold">{mod.title}</div>
                  <div className="text-[11px] text-slate-400">{mod.subtitle}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom AR Transform & Gesture Status Bar */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Gesture Status Pill */}
        <div className="px-3 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 text-[11px] text-slate-300 flex items-center gap-2 pointer-events-auto">
          <Hand className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="max-w-[260px] truncate">
            {cameraStatus === 'active' && gesturesEnabled
              ? gesturesPaused
                ? 'Gestures paused — touch/mouse active'
                : gestureFrame.statusMessage
              : 'Drag to rotate · Shift+Drag to move · Scroll to resize · Click part to inspect'}
          </span>
          {cameraStatus === 'active' && gesturesEnabled && (
            <label className="hidden md:flex items-center gap-1 text-[10px] text-slate-400 pl-2 border-l border-slate-700">
              <Sliders className="w-3 h-3" />
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.1}
                value={gestureSensitivity}
                onChange={(e) => onChangeGestureSensitivity(Number(e.target.value))}
                className="w-16 accent-sky-400"
                aria-label="Gesture sensitivity"
              />
            </label>
          )}
        </div>

        {/* Direct Touch/Mouse Transform Controls */}
        <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/95 border border-slate-700 pointer-events-auto text-xs">
          <button
            type="button"
            onClick={() => updateActiveModel((m) => ({ ...m, rotationY: m.rotationY - 0.35 }))}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer"
            title="Rotate Left"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateActiveModel((m) => ({ ...m, rotationY: m.rotationY + 0.35 }))}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer"
            title="Rotate Right"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateActiveModel((m) => ({ ...m, scale: Math.max(0.35, m.scale - 0.12) }))}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer"
            title="Scale Down"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => updateActiveModel((m) => ({ ...m, scale: Math.min(2.1, m.scale + 0.12) }))}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer"
            title="Scale Up"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <label className="flex items-center gap-1.5 px-2 border-l border-slate-800 text-[11px] text-slate-300">
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            <span>Explode</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={activePlaced?.explode ?? 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateActiveModel((m) => ({ ...m, explode: v }));
              }}
              className="w-16 accent-indigo-400"
            />
          </label>

          <button
            type="button"
            onClick={() => setPlacementMode((p) => !p)}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
              placementMode ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Reticle</span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateActiveModel((m) => ({
                ...m,
                position: [0, -0.35, 0],
                rotationX: 0.12,
                rotationY: 0.25,
                scale: 0.85,
                explode: 0,
              }))
            }
            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-semibold cursor-pointer"
          >
            Reset
          </button>

          {placedModels.length > 1 && (
            <button
              type="button"
              onClick={handleRemoveActiveModel}
              className="p-1.5 rounded-lg bg-rose-950/90 hover:bg-rose-900 text-rose-300 cursor-pointer"
              title="Remove selected model"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

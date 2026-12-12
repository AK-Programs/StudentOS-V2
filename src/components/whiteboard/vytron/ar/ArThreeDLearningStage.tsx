/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Option A: 3D Learning Stage
 * - Always-mounted live <video> camera preview (z-0) so granted streams display immediately
 * - Transparent Three.js WebGL overlay (z-10) reusing real VYTRON HoloLab 3D scenes
 * - Real-time MediaPipe 21-landmark Virtual AR Hand overlay (z-20)
 * - All 10 hand gestures mapped to real 3D interactions + touch/mouse/keyboard controls
 * - Movable & minimizable AR Learning Panel with part inspection, guided steps & quiz
 * - Explicit pipeline status indicators, camera switcher, retry, skeleton toggle & instant track cleanup
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Compass,
  Eye,
  EyeOff,
  Hand,
  HelpCircle,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Move,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Sliders,
  Target,
  Trash2,
  Unlock,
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
import { detectSoftwareWebGL } from '../../../../lib/arCapabilityAndGestureEngine';
import type { ArGestureSnapshot } from '../../../../lib/arHandTrackingEngine';
import { useArCameraAndHandSession } from '../../../../hooks/useArCameraAndHandSession';
import {
  DEFAULT_AR_SNAP_SETTINGS,
  loadCalibrationSettings,
  loadSavedArPresets,
  saveCalibrationSettings,
  saveCustomArPreset,
  snapNumericValue,
  snapRotationRadians,
  useResponsiveArLayout,
  type ArHistoryEntry,
  type ArSnapSettings,
  type ArWorkspacePreset,
} from '../../../../lib/arWorkspaceStore';
import { ArVirtualHandOverlay } from './ArVirtualHandOverlay';
import { ArControlDrawer } from './ArControlDrawer';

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
  const layout = useResponsiveArLayout();
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const learningPanelScrollRef = useRef<HTMLDivElement | null>(null);

  const [gesturesEnabled, setGesturesEnabled] = useState(useCamera);
  const [gesturesPaused, setGesturesPaused] = useState(false);
  const [showHandSkeleton, setShowHandSkeleton] = useState(true);
  const [frozenByFist, setFrozenByFist] = useState(false);
  const [controlDrawerOpen, setControlDrawerOpen] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [snap, setSnap] = useState<ArSnapSettings>(DEFAULT_AR_SNAP_SETTINGS);
  const [presets, setPresets] = useState<ArWorkspacePreset[]>(() =>
    loadSavedArPresets('school-1', 'active-user')
  );
  const [activePresetId, setActivePresetId] = useState<string | null>('preset-3d');
  const [history, setHistory] = useState<ArHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<ArHistoryEntry[]>([]);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);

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
      position: [0, -0.3, 0],
      rotationY: 0.25,
      rotationX: 0.12,
      scale: Number((0.85 * layout.recommendedThreeScale).toFixed(2)),
      explode: 0,
    },
  ]);
  const [activeInstanceId, setActiveInstanceId] = useState<string>('ar-model-1');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(initialModule.parts[0]?.id || null);

  const [showCatalogDrawer, setShowCatalogDrawer] = useState(false);
  const [catalogSubject, setCatalogSubject] = useState<HoloLabSubjectId>(initialModule.subject);
  const [catalogSearch, setCatalogSearch] = useState('');

  // On mobile phones (< 640px), keep floating panel collapsed by default so it never crowds the 3D AR canvas
  const [panelMinimized, setPanelMinimized] = useState(() => layout.isMobile);
  const [panelTab, setPanelTab] = useState<'part' | 'inspect' | 'steps' | 'quiz'>('part');
  const [panelPos, setPanelPos] = useState<{ x: number; y: number }>(() =>
    layout.isMobile ? { x: 8, y: 58 } : { x: 16, y: 72 }
  );
  const [stepIdx, setStepIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const panelDragRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 16,
    origY: 72,
  });

  const placedModelsRef = useRef<PlacedArModel[]>(placedModels);
  const activeInstanceIdRef = useRef<string>(activeInstanceId);
  const selectedPartIdRef = useRef<string | null>(selectedPartId);
  const placementModeRef = useRef<boolean>(placementMode);
  const snapRef = useRef<ArSnapSettings>(snap);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const axesHelperRef = useRef<THREE.AxesHelper | null>(null);
  const builtMapRef = useRef<
    Map<string, { moduleId: string; wrapper: THREE.Group; built: BuiltHoloLabScene }>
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
  useEffect(() => {
    snapRef.current = snap;
    if (gridHelperRef.current) gridHelperRef.current.visible = snap.showGridGuides;
    if (axesHelperRef.current) axesHelperRef.current.visible = snap.showGridGuides;
  }, [snap]);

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

  const pushHistory = useCallback(
    (kind: ArHistoryEntry['kind'], label: string) => {
      const active = placedModelsRef.current.find((m) => m.instanceId === activeInstanceIdRef.current);
      const snapshot = {
        posX: active?.position[0] ?? 0,
        posY: active?.position[1] ?? -0.3,
        posZ: active?.position[2] ?? 0,
        rotX: active?.rotationX ?? 0.12,
        rotY: active?.rotationY ?? 0.25,
        scale: active?.scale ?? 0.85,
      };
      setHistory((prev) => [
        {
          id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          kind,
          label,
          snapshot,
        },
        ...prev.slice(0, 19),
      ]);
      setRedoStack([]);
    },
    []
  );

  const updateActiveModel = useCallback(
    (
      updater: (model: PlacedArModel) => PlacedArModel,
      options?: { recordHistoryLabel?: string; action?: ArHistoryEntry['kind'] }
    ) => {
      const s = snapRef.current;
      if (options?.recordHistoryLabel) {
        pushHistory(options.action || 'object_moved', options.recordHistoryLabel);
      }
      setPlacedModels((prev) =>
        prev.map((m) => {
          if (m.instanceId !== activeInstanceIdRef.current) return m;
          const next = updater(m);
          if (!s.enabled) return next;
          return {
            ...next,
            position: [
              snapNumericValue(next.position[0], s.positionStep, true),
              snapNumericValue(next.position[1], s.positionStep, true),
              snapNumericValue(next.position[2], s.positionStep, true),
            ],
            rotationY: snapRotationRadians(next.rotationY, s.rotationStepDeg, true),
            scale: Number(Math.max(0.35, Math.min(2.2, snapNumericValue(next.scale, s.scaleStep, true))).toFixed(2)),
          };
        })
      );
    },
    [pushHistory]
  );

  // Connect all 10+ MediaPipe hand gestures + Two-Hand Transform Lock to actual 3D Learning AR actions
  const handleGestureFrame = useCallback(
    (snapFrame: ArGestureSnapshot) => {
      if (snapFrame.gesture === 'pause_toggle') {
        setGesturesPaused(snapFrame.paused);
        return;
      }
      if (snapFrame.gesture === 'transform_lock') {
        pushHistory('transform_locked', 'Locked 3D transform (both closed fists)');
        setLockedNotice('Transform Locked · Show both open palms or tap Unlock');
        return;
      }
      if (snapFrame.gesture === 'transform_unlock') {
        pushHistory('transform_unlocked', 'Unlocked 3D transform');
        setLockedNotice(null);
        return;
      }
      if (!snapFrame.trackingActive || snapFrame.paused) return;

      // Respect Two-Hand Transform Lock: block scale, rotate, and move gestures while locked
      if (
        snapFrame.transformLocked &&
        (snapFrame.gesture === 'pinch_drag' ||
          snapFrame.gesture === 'two_hand_scale' ||
          snapFrame.gesture === 'two_hand_rotate')
      ) {
        setLockedNotice('Transform is Locked — manipulation ignored until unlocked');
        return;
      }

      if (snapFrame.gesture === 'closed_fist') {
        setFrozenByFist(true);
        return;
      }
      setFrozenByFist(false);

      if (snapFrame.gesture === 'pinch_drag') {
        updateActiveModel((m) => ({
          ...m,
          position: [
            Math.max(-3.2, Math.min(3.2, m.position[0] + snapFrame.deltaX * 5.2)),
            Math.max(-2.0, Math.min(2.2, m.position[1] - snapFrame.deltaY * 4.4)),
            m.position[2],
          ],
        }));
      } else if (snapFrame.gesture === 'two_hand_scale') {
        updateActiveModel((m) => ({
          ...m,
          scale: Math.max(0.35, Math.min(2.2, m.scale * snapFrame.scaleDelta)),
        }));
      } else if (snapFrame.gesture === 'two_hand_rotate') {
        updateActiveModel((m) => ({
          ...m,
          rotationY: m.rotationY + snapFrame.rotateDelta * 1.85 + snapFrame.deltaX * 2.2,
          rotationX: Math.max(-1.2, Math.min(1.2, m.rotationX + snapFrame.deltaY * 1.6)),
        }));
      } else if (snapFrame.gesture === 'two_finger_scroll') {
        if (learningPanelScrollRef.current && Math.abs(snapFrame.scrollDeltaY) > 1) {
          learningPanelScrollRef.current.scrollTop += snapFrame.scrollDeltaY;
        }
      } else if (snapFrame.gesture === 'swipe_left' || snapFrame.gesture === 'swipe_right') {
        const dir = snapFrame.gesture === 'swipe_right' ? 1 : -1;
        setPlacedModels((prev) => {
          if (prev.length > 1) {
            const idx = prev.findIndex((p) => p.instanceId === activeInstanceIdRef.current);
            const next = prev[(idx + dir + prev.length) % prev.length];
            if (next) setActiveInstanceId(next.instanceId);
            return prev;
          }
          if (snapFrame.transformLocked) return prev;
          return prev.map((m) => ({ ...m, rotationY: m.rotationY + dir * 0.7 }));
        });
      } else if (snapFrame.gesture === 'pinch') {
        // First check if pinching over an interactive HUD button inside the stage
        const container = stageContainerRef.current;
        if (container) {
          const rect = container.getBoundingClientRect();
          const clientX = rect.left + snapFrame.cursorX * rect.width;
          const clientY = rect.top + snapFrame.cursorY * rect.height;
          const hitEl = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
          const clickable = hitEl?.closest?.('button, [role="button"], input') as HTMLElement | null;
          if (clickable && container.contains(clickable)) {
            clickable.click();
            return;
          }
        }

        // Otherwise raycast against all placed 3D HoloLab parts at the fingertip cursor
        const cam = camera3DRef.current;
        if (!cam) return;
        const ndc = new THREE.Vector2(snapFrame.cursorX * 2 - 1, -(snapFrame.cursorY * 2 - 1));
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, cam);
        const meshes: THREE.Object3D[] = [];
        builtMapRef.current.forEach((entry) => {
          meshes.push(...entry.built.interactiveMeshes);
        });
        const hits = raycaster.intersectObjects(meshes, false);
        for (const h of hits) {
          let cur: THREE.Object3D | null = h.object;
          let foundPart: string | null = null;
          let foundInst: string | null = null;
          while (cur) {
            if (!foundPart && cur.userData?.partId) foundPart = String(cur.userData.partId);
            if (!foundInst && cur.userData?.instanceId) foundInst = String(cur.userData.instanceId);
            cur = cur.parent;
          }
          if (foundInst) setActiveInstanceId(foundInst);
          if (foundPart) {
            setSelectedPartId(foundPart);
            setPanelMinimized(false);
            setPanelTab('part');
            pushHistory('object_selected', `Selected part: ${foundPart}`);
            return;
          }
        }
      }
    },
    [pushHistory, updateActiveModel]
  );

  const savedCal = useMemo(
    () =>
      loadCalibrationSettings('active-user', {
        pointerSensitivity: gestureSensitivity,
        pinchThreshold: 0.34,
        gestureSmoothing: 0.4,
        scrollSensitivity: 1.0,
        transformSensitivity: gestureSensitivity,
        gestureCooldownMs: 480,
      }),
    [gestureSensitivity]
  );

  const session = useArCameraAndHandSession({
    enabled: useCamera,
    gesturesEnabled,
    gesturesPaused,
    initialCalibration: savedCal,
    initialFacing: 'user',
    onGestureFrame: handleGestureFrame,
  });

  const handleExit = useCallback(() => {
    session.stopSession();
    onExitAr();
  }, [session, onExitAr]);

  const syncPlacedModelsToScene = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const currentMap = builtMapRef.current;
    const keepIds = new Set(placedModelsRef.current.map((m) => m.instanceId));

    for (const [id, entry] of currentMap.entries()) {
      if (!keepIds.has(id)) {
        scene.remove(entry.wrapper);
        disposeObjectTree(entry.wrapper);
        currentMap.delete(id);
      }
    }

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

  // Transparent Three.js WebGL stage layered cleanly over <video> (z-10)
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
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : layout.recommendedDprCap)
    );
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.background = 'transparent';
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

    const grid = new THREE.GridHelper(6, 12, 0x38bdf8, 0x1e293b);
    grid.position.set(0, -1.66, 0);
    grid.visible = snapRef.current.showGridGuides;
    scene.add(grid);
    gridHelperRef.current = grid;

    const axes = new THREE.AxesHelper(1.4);
    axes.position.set(0, -1.65, 0);
    axes.visible = snapRef.current.showGridGuides;
    scene.add(axes);
    axesHelperRef.current = axes;

    syncPlacedModelsToScene();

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
      if (session.transformLocked) {
        setLockedNotice('Transform is Locked — tap Unlock or hold both open palms');
        return;
      }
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
        scale: Math.max(0.35, Math.min(2.2, m.scale * factor)),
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') updateActiveModel((m) => ({ ...m, rotationY: m.rotationY - 0.2 }));
      if (e.key === 'ArrowRight') updateActiveModel((m) => ({ ...m, rotationY: m.rotationY + 0.2 }));
      if (e.key === '+' || e.key === '=') updateActiveModel((m) => ({ ...m, scale: Math.min(2.2, m.scale + 0.1) }));
      if (e.key === '-') updateActiveModel((m) => ({ ...m, scale: Math.max(0.35, m.scale - 0.1) }));
      if (e.key.toLowerCase() === 'r') {
        updateActiveModel((m) => ({ ...m, position: [0, -0.3, 0], rotationX: 0.12, rotationY: 0.25, scale: 0.85, explode: 0 }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [updateActiveModel]);

  const handlePlaceNewModel = (modId: string) => {
    const modDef = HOLOLAB_MODULES.find((m) => m.id === modId) || HOLOLAB_MODULES[0];
    if (placedModels.length >= 3) {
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
      [0, -0.3, 0],
      [-2.1, -0.3, -0.4],
      [2.1, -0.3, -0.4],
    ];
    const nextIdx = placedModels.length;
    const newId = `ar-model-${Date.now()}`;
    setPlacedModels((prev) => [
      ...prev,
      {
        instanceId: newId,
        moduleId: modDef.id,
        title: modDef.title,
        position: offsetPositions[nextIdx] || [0, -0.3, 0],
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

  const handleApplyPreset = (preset: ArWorkspacePreset) => {
    setActivePresetId(preset.id);
    session.setBackgroundConfig((prev) => ({
      ...prev,
      preset: preset.backgroundPreset,
      handFocusMode: preset.handFocusMode,
      quality: preset.segmentationQuality,
    }));
    setSnap((s) => ({
      ...s,
      enabled: preset.snapEnabled,
      showGridGuides: preset.snapEnabled,
    }));
    setPresentationMode(preset.presentationMode);
    updateActiveModel((m) => ({
      ...m,
      position: [preset.transform.posX, preset.transform.posY, preset.transform.posZ],
      rotationX: preset.transform.rotX,
      rotationY: preset.transform.rotY,
      scale: Math.max(0.35, Math.min(2.2, preset.transform.scale * layout.recommendedThreeScale)),
    }));
    pushHistory('preset_loaded', `Loaded preset "${preset.name}"`);
  };

  const handleSaveCustomPreset = (name: string) => {
    const newId = `custom-3d-${Date.now()}`;
    const active = placedModels.find((m) => m.instanceId === activeInstanceId);
    const updatedList = saveCustomArPreset('school-1', 'active-user', {
      id: newId,
      name,
      description: 'Saved 3D Learning workspace preset',
      mode: '3d_learning',
      transform: {
        posX: active?.position[0] ?? 0,
        posY: active?.position[1] ?? -0.3,
        posZ: active?.position[2] ?? 0,
        rotX: active?.rotationX ?? 0.12,
        rotY: active?.rotationY ?? 0.25,
        scale: active?.scale ?? 0.85,
      },
      windowRect: { xPct: 8, yPct: 14, widthPct: 84, heightPct: 70 },
      backgroundPreset: session.backgroundConfig.preset,
      handFocusMode: session.backgroundConfig.handFocusMode,
      segmentationQuality: session.backgroundConfig.quality,
      keyboardPreferred: false,
      presentationMode,
      snapEnabled: snap.enabled,
    });
    setPresets(updatedList);
    setActivePresetId(newId);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const [latest, ...rest] = history;
    setHistory(rest);
    const active = placedModels.find((m) => m.instanceId === activeInstanceId);
    if (active) {
      setRedoStack((r) => [
        {
          ...latest,
          snapshot: {
            posX: active.position[0],
            posY: active.position[1],
            posZ: active.position[2],
            rotX: active.rotationX,
            rotY: active.rotationY,
            scale: active.scale,
          },
        },
        ...r,
      ]);
    }
    const s = latest.snapshot;
    if (s) {
      updateActiveModel((m) => ({
        ...m,
        position: [s.posX, s.posY, s.posZ],
        rotationX: s.rotX,
        rotationY: s.rotY,
        scale: s.scale,
      }));
    }
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    setRedoStack(rest);
    setHistory((h) => [next, ...h]);
    const s = next.snapshot;
    if (s) {
      updateActiveModel((m) => ({
        ...m,
        position: [s.posX, s.posY, s.posZ],
        rotationX: s.rotX,
        rotationY: s.rotY,
        scale: s.scale,
      }));
    }
  };

  const showSegCanvas =
    session.isCameraLive &&
    (session.backgroundConfig.handFocusMode || session.backgroundConfig.preset !== 'original');

  return (
    <div
      ref={(el) => {
        stageContainerRef.current = el;
        session.containerRef.current = el;
      }}
      data-device-tier={layout.deviceTier}
      data-testid="ar-3d-learning-stage"
      className={`relative w-full h-full bg-slate-950 overflow-hidden select-none text-slate-100 ${
        session.transformLocked ? 'ring-2 ring-inset ring-amber-400/75' : ''
      }`}
    >
      {/* Layer 0: ALWAYS-MOUNTED Live Camera Video Preview */}
      <video
        ref={session.videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-200 ${
          session.isCameraLive && !showSegCanvas ? 'opacity-100' : 'opacity-0 pointer-events-none'
        } ${session.actualFacing === 'user' ? 'scale-x-[-1]' : ''}`}
      />

      {/* Layer 1: Segmented Background & Hand-Focused Mode Canvas */}
      <canvas
        ref={session.bgCanvasRef}
        data-testid="ar-3d-segmentation-canvas"
        className={`absolute inset-0 w-full h-full z-[1] pointer-events-none transition-opacity duration-200 ${
          showSegCanvas ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Fallback spatial backdrop ONLY when camera is off/unavailable */}
      {!session.isCameraLive && (
        <div
          className="absolute inset-0 z-0"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, rgba(14, 165, 233, 0.16), rgba(2, 6, 23, 0.98) 72%)',
          }}
        />
      )}

      {/* Layer 10: Transparent Three.js WebGL Overlay */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full z-10" />

      {/* Layer 20: Real-Time 21-Landmark Virtual AR Hand Canvas */}
      <ArVirtualHandOverlay
        snapshotRef={session.snapshotRef}
        showSkeleton={showHandSkeleton}
        active={session.isCameraLive && gesturesEnabled}
        dprCap={layout.recommendedDprCap}
        className="absolute inset-0 z-20"
      />

      {/* Subtle Lock Banner when Locked or Notice */}
      {session.transformLocked && (
        <div
          data-testid="ar-3d-lock-banner"
          className="absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-xl bg-amber-500 text-slate-950 text-[11px] font-bold flex items-center gap-2 shadow-lg"
        >
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>{lockedNotice || 'Transform Locked · Both Open Palms or Tap Unlock'}</span>
          <button
            type="button"
            onClick={() => {
              session.setTransformLocked(false);
              setLockedNotice(null);
              pushHistory('transform_unlocked', 'Unlocked 3D transform via UI button');
            }}
            className="px-2 py-0.5 rounded bg-slate-950 text-amber-300 cursor-pointer"
          >
            Unlock
          </button>
        </div>
      )}

      {/* Layer 30: Top AR HUD Bar (hidden in Focus / Presentation mode except clean Exit Focus button) */}
      {!presentationMode ? (
        <div className="absolute top-2.5 left-2.5 right-2.5 z-30 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={handleExit}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-rose-500/50 hover:bg-rose-950/80 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{layout.isMobile ? 'Exit' : 'Exit AR'}</span>
            </button>

            <div
              data-testid="ar-camera-status"
              className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-2 max-w-[200px] sm:max-w-none truncate"
            >
              <ShieldCheck
                className={`w-3.5 h-3.5 shrink-0 ${
                  session.phase === 'hand_detected'
                    ? 'text-emerald-400'
                    : session.phase === 'camera_error' || session.phase === 'tracking_error'
                    ? 'text-amber-400'
                    : 'text-sky-400'
                }`}
              />
              <span className="truncate">{session.statusLabel}</span>
              {session.videoDimensions.width > 0 && !layout.isMobile && (
                <span className="hidden lg:inline text-[10px] font-mono text-slate-400">
                  ({session.videoDimensions.width}×{session.videoDimensions.height})
                </span>
              )}
            </div>

            {useCamera && (
              <button
                type="button"
                onClick={session.switchCamera}
                className="px-2 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 hover:border-sky-500 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                title="Switch front/rear camera"
              >
                <Camera className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">{session.actualFacing === 'environment' ? 'Rear Cam' : 'Front Cam'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
            {session.isCameraLive && (
              <>
                <button
                  type="button"
                  onClick={() => setGesturesEnabled((v) => !v)}
                  className={`px-2 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    gesturesEnabled
                      ? 'bg-sky-950/95 border-sky-500/60 text-sky-200'
                      : 'bg-slate-950/95 border-slate-700 text-slate-300'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{gesturesEnabled ? 'Hand AR On' : 'Hand AR Off'}</span>
                </button>
                {gesturesEnabled && !layout.isMobile && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowHandSkeleton((s) => !s)}
                      className="px-2 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 hover:border-sky-500 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                      title="Toggle Virtual Hand Skeleton"
                    >
                      {showHandSkeleton ? <Eye className="w-3.5 h-3.5 text-sky-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                      <span className="hidden md:inline">Skeleton</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGesturesPaused((p) => !p)}
                      className="px-2 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      {gesturesPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                      <span className="hidden md:inline">{gesturesPaused ? 'Resume' : 'Pause'}</span>
                    </button>
                  </>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => setShowCatalogDrawer((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{layout.isMobile ? `${placedModels.length}/3` : `Models (${placedModels.length}/3)`}</span>
            </button>

            {!layout.isMobile && (
              <button
                type="button"
                onClick={() => onOpenGuide('practice')}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950/95 border border-slate-700 hover:border-sky-500 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
                <span className="hidden sm:inline">Guide</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPresentationMode(false)}
          className="fixed top-3 right-3 z-40 px-3 py-1.5 rounded-xl bg-slate-950/95 border border-slate-700 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shadow-lg"
        >
          <Minimize2 className="w-3.5 h-3.5 text-sky-400" />
          <span>Exit Focus Mode</span>
        </button>
      )}

      {/* Camera / Tracking Error Banner with Retry */}
      {session.errorMessage && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 max-w-xl px-3.5 py-2 rounded-lg bg-amber-950/95 border border-amber-500/50 text-amber-200 text-xs flex items-center gap-2.5">
          <span>{session.errorMessage}</span>
          {useCamera && (
            <button
              type="button"
              onClick={session.retryCamera}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry Camera</span>
            </button>
          )}
        </div>
      )}

      {/* Surface Placement Banner */}
      {placementMode && !session.errorMessage && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-slate-950/95 border border-sky-500/60 flex items-center gap-3 text-xs">
          <Target className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-slate-200">Position the reticle or pinch-drag your 3D model, then lock placement.</span>
          <button
            type="button"
            onClick={() => setPlacementMode(false)}
            className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer whitespace-nowrap"
          >
            Lock Placement
          </button>
        </div>
      )}

      {/* Movable & Minimizable AR Learning & Object Inspector Panel (hidden in Presentation Mode) */}
      {!presentationMode && (
      <div
        className={`absolute z-30 rounded-xl bg-slate-950/95 border border-slate-700 shadow-2xl overflow-hidden ${
          layout.isMobile ? 'w-[calc(100vw-16px)] max-w-[360px]' : 'w-[300px] sm:w-[330px]'
        }`}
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
          <div ref={learningPanelScrollRef} className="p-3 space-y-2.5 max-h-[50vh] overflow-y-auto text-xs">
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

            <p className="text-[11px] text-slate-300 leading-relaxed bg-slate-900/90 border border-slate-800 rounded-lg p-2">
              <span className="font-semibold text-sky-300">Objective: </span>
              {activeModule.learningObjective}
            </p>

            <div className="grid grid-cols-4 gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
              {(['part', 'inspect', 'steps', 'quiz'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setPanelTab(t)}
                  className={`py-1 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                    panelTab === t ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t === 'part' ? 'Parts' : t === 'inspect' ? 'Inspect' : t === 'steps' ? 'Guide' : 'Quiz'}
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

            {panelTab === 'inspect' && activePlaced && (
              <div data-testid="ar-object-inspector" className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{activePlaced.title}</span>
                  <span className={`text-[10px] font-mono ${session.transformLocked ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {session.transformLocked ? 'LOCKED' : 'ACTIVE'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                  <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
                    <div className="text-slate-500 text-[10px]">POS</div>
                    <div>{activePlaced.position.map((v) => v.toFixed(1)).join(',')}</div>
                  </div>
                  <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
                    <div className="text-slate-500 text-[10px]">ROT Y</div>
                    <div>{Math.round((activePlaced.rotationY * 180) / Math.PI)}°</div>
                  </div>
                  <div className="p-1.5 rounded bg-slate-950 border border-slate-800">
                    <div className="text-slate-500 text-[10px]">SCALE</div>
                    <div>{activePlaced.scale.toFixed(2)}×</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={session.transformLocked}
                    onClick={() => updateActiveModel((m) => ({ ...m, rotationY: m.rotationY + 0.35 }), { recordHistoryLabel: 'Rotated model +20°', action: 'object_rotated' })}
                    className="px-2 py-1 rounded bg-slate-800 disabled:opacity-40 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    +Rotate
                  </button>
                  <button
                    type="button"
                    disabled={session.transformLocked}
                    onClick={() => updateActiveModel((m) => ({ ...m, scale: Math.min(2.2, m.scale + 0.1) }), { recordHistoryLabel: 'Scaled model up', action: 'object_scaled' })}
                    className="px-2 py-1 rounded bg-slate-800 disabled:opacity-40 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    +Scale
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnap((s) => ({ ...s, enabled: !s.enabled, showGridGuides: !s.enabled }))}
                    className={`px-2 py-1 rounded cursor-pointer ${snap.enabled ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                  >
                    Snap {snap.enabled ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    disabled={session.transformLocked}
                    onClick={() => updateActiveModel((m) => ({ ...m, position: [0, -0.3, 0], rotationX: 0.12, rotationY: 0.25, scale: 0.85, explode: 0 }), { recordHistoryLabel: 'Reset 3D object transform', action: 'transform_reset' })}
                    className="px-2 py-1 rounded bg-rose-950/70 disabled:opacity-40 text-rose-200 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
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
                      {answered && <p className="text-[11px] text-sky-300 pt-1">{q.explanation}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Model Selector Drawer */}
      {showCatalogDrawer && (
        <div className="absolute top-16 right-3 z-40 w-80 max-h-[70vh] rounded-xl bg-slate-950/95 border border-slate-700 shadow-2xl flex flex-col overflow-hidden">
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

      {/* Bottom Responsive AR Dock & Telemetry Bar (Compact <= 14% height on mobile) */}
      {!presentationMode && (
        <div
          data-testid="ar-3d-bottom-dock"
          className="fixed bottom-2 left-1/2 -translate-x-1/2 z-30 max-w-[96vw] flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-slate-950/92 border border-slate-700/80 shadow-2xl overflow-x-auto text-xs"
        >
          <button
            type="button"
            data-testid="ar-3d-lock-btn"
            onClick={() => {
              const next = !session.transformLocked;
              session.setTransformLocked(next);
              if (!next) setLockedNotice(null);
              pushHistory(next ? 'transform_locked' : 'transform_unlocked', next ? 'Locked 3D transform' : 'Unlocked 3D transform');
            }}
            className={`min-h-[38px] px-2.5 rounded-xl font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              session.transformLocked
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
            }`}
          >
            {session.transformLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{session.transformLocked ? 'Unlock' : 'Lock'}</span>
          </button>

          {!layout.isMobile && (
            <>
              <button
                type="button"
                disabled={session.transformLocked}
                onClick={() => updateActiveModel((m) => ({ ...m, rotationY: m.rotationY - 0.35 }))}
                className="min-h-[38px] p-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 cursor-pointer shrink-0"
                title="Rotate Left"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={session.transformLocked}
                onClick={() => updateActiveModel((m) => ({ ...m, rotationY: m.rotationY + 0.35 }))}
                className="min-h-[38px] p-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 cursor-pointer shrink-0"
                title="Rotate Right"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={session.transformLocked}
                onClick={() => updateActiveModel((m) => ({ ...m, scale: Math.max(0.35, m.scale - 0.12) }))}
                className="min-h-[38px] p-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 cursor-pointer shrink-0"
                title="Scale Down"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={session.transformLocked}
                onClick={() => updateActiveModel((m) => ({ ...m, scale: Math.min(2.2, m.scale + 0.12) }))}
                className="min-h-[38px] p-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 cursor-pointer shrink-0"
                title="Scale Up"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <label className="flex items-center gap-1.5 px-2 border-l border-slate-800 text-[11px] text-slate-300 shrink-0">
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
                  className="w-14 accent-indigo-400"
                />
              </label>

              <button
                type="button"
                onClick={() => setPlacementMode((p) => !p)}
                className={`min-h-[38px] px-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 ${
                  placementMode ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Reticle</span>
              </button>

              <button
                type="button"
                onClick={() => setPresentationMode(true)}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Focus</span>
              </button>
            </>
          )}

          {layout.isMobile && (
            <button
              type="button"
              onClick={() => {
                setPanelMinimized(false);
                setPanelTab('inspect');
              }}
              className="min-h-[38px] px-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect
            </button>
          )}

          <button
            type="button"
            data-testid="ar-3d-studio-drawer-btn"
            onClick={() => setControlDrawerOpen((v) => !v)}
            className={`min-h-[38px] px-3 rounded-xl font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              controlDrawerOpen ? 'bg-sky-600 text-white' : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{layout.isMobile ? 'Studio' : 'Studio & BG'}</span>
          </button>

          {placedModels.length > 1 && !layout.isMobile && (
            <button
              type="button"
              onClick={handleRemoveActiveModel}
              className="min-h-[38px] p-2 rounded-xl bg-rose-950/90 hover:bg-rose-900 text-rose-300 cursor-pointer shrink-0"
              title="Remove selected model"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Collapsible AR Control Drawer (Background & Hand Focus, Presets, Calibration, Snap, Undo/Redo) */}
      <ArControlDrawer
        open={controlDrawerOpen}
        isMobile={layout.isMobile}
        onClose={() => setControlDrawerOpen(false)}
        backgroundConfig={session.backgroundConfig}
        onChangeBackground={session.setBackgroundConfig}
        segmenterMode={session.segmenterMode}
        calibration={session.calibration}
        onChangeCalibration={(patch) => {
          session.setCalibration(patch);
          saveCalibrationSettings('active-user', { ...session.calibration, ...patch });
          if (typeof patch.pointerSensitivity === 'number') {
            onChangeGestureSensitivity(patch.pointerSensitivity);
          }
        }}
        onResetCalibration={() => session.resetCalibration()}
        presets={presets}
        activePresetId={activePresetId}
        onApplyPreset={handleApplyPreset}
        onSaveCustomPreset={handleSaveCustomPreset}
        snap={snap}
        onChangeSnap={setSnap}
        history={history}
        canUndo={history.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        transformLocked={session.transformLocked}
        onToggleTransformLock={() => session.setTransformLocked(!session.transformLocked)}
      />
    </div>
  );
};

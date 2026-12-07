/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VYTRON HoloLab — Interactive Three.js WebGL 3D Viewport
 * Features OrbitControls, smooth focus damping, raycast part picking,
 * smooth exploded-view separation, 3D-projected annotations, software-GL
 * detection, context-loss recovery, and unobstructed collapsible bottom dock.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  Grid,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Tag,
  ZoomIn,
} from 'lucide-react';
import type { HoloLabModule } from './holoLabTypes';
import { buildHoloLabScene, type BuiltHoloLabScene } from './holoLabSceneBuilders';
import { VytronHudFrame, VytronActivityPulse } from '../ui/VytronHoloReticle';
import { Mobile3DScrollOverlay, useMobile3DScrollStrip } from '../../simulation/Mobile3DScrollOverlay';

interface HoloLabViewportProps {
  moduleDef: HoloLabModule;
  variantId?: string;
  selectedPartId: string | null;
  onSelectPart: (partId: string | null) => void;
  explodeFactor: number;
  onChangeExplodeFactor: (next: number) => void;
  focusRequest?: { partId?: string; nonce: number; inside?: boolean } | null;
  onCaptureSnapshot?: (dataUrl: string) => void;
}

class HoloLabErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset: () => void },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, errorMsg: err?.message || '3D Viewport encountered an error.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 text-slate-200 p-6 text-center gap-3">
          <p className="text-sm font-semibold text-amber-300">WebGL Renderer Notice</p>
          <p className="text-xs text-slate-400 max-w-md">{this.state.errorMsg}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMsg: '' });
              this.props.onReset();
            }}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
          >
            Reload 3D Laboratory
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface ProjectedPin {
  id: string;
  name: string;
  x: number;
  y: number;
  color: string;
  visible: boolean;
}

export const HoloLabViewport: React.FC<HoloLabViewportProps> = ({
  moduleDef,
  variantId,
  selectedPartId,
  onSelectPart,
  explodeFactor,
  onChangeExplodeFactor,
  focusRequest,
  onCaptureSnapshot,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const builtSceneRef = useRef<BuiltHoloLabScene | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);

  const [autoOrbit, setAutoOrbit] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [pins, setPins] = useState<ProjectedPin[]>([]);
  const [boundaryKey, setBoundaryKey] = useState(0);
  const [isInsideView, setIsInsideView] = useState(false);
  const [insidePartId, setInsidePartId] = useState<string | null>(null);
  const [autoZoomInside, setAutoZoomInside] = useState(false);

  const { isStripOpen, handleCanvasTouchStart, handleReopenStrip } = useMobile3DScrollStrip();

  const explodeTargetRef = useRef(explodeFactor);
  const currentExplodeRef = useRef(explodeFactor);
  const autoOrbitRef = useRef(autoOrbit);
  const showLabelsRef = useRef(showLabels);
  const selectedPartRef = useRef(selectedPartId);
  const hoveredPartRef = useRef(hoveredPartId);
  const onSelectPartRef = useRef(onSelectPart);
  const insidePartRef = useRef<string | null>(insidePartId);
  const autoInsideActiveRef = useRef(false);
  const zoomInsidePartRef = useRef<(targetId?: string) => void>(() => {});
  const handleCanvasTouchStartRef = useRef(handleCanvasTouchStart);
  const cameraFocusTargetRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(...moduleDef.defaultCamera.position),
    look: new THREE.Vector3(...moduleDef.defaultCamera.target),
    active: false,
  });

  useEffect(() => {
    explodeTargetRef.current = explodeFactor;
  }, [explodeFactor]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    selectedPartRef.current = selectedPartId;
  }, [selectedPartId]);

  useEffect(() => {
    hoveredPartRef.current = hoveredPartId;
  }, [hoveredPartId]);

  useEffect(() => {
    onSelectPartRef.current = onSelectPart;
  }, [onSelectPart]);

  useEffect(() => {
    insidePartRef.current = insidePartId;
  }, [insidePartId]);

  useEffect(() => {
    handleCanvasTouchStartRef.current = handleCanvasTouchStart;
  }, [handleCanvasTouchStart]);

  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // Smooth camera focus when triggered by Guided Step, Inspector click, or Zoom Inside
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.partId) {
      const partMeta = moduleDef.parts.find((p) => p.id === focusRequest.partId);
      if (focusRequest.inside) {
        setIsInsideView(true);
        setInsidePartId(focusRequest.partId);
        if (partMeta?.internalCameraFocus && partMeta?.internalTarget) {
          cameraFocusTargetRef.current = {
            pos: new THREE.Vector3(...partMeta.internalCameraFocus),
            look: new THREE.Vector3(...partMeta.internalTarget),
            active: true,
          };
          return;
        } else if (partMeta?.labelAnchor) {
          cameraFocusTargetRef.current = {
            pos: new THREE.Vector3(
              partMeta.labelAnchor[0] * 0.82,
              partMeta.labelAnchor[1] + 0.12,
              partMeta.labelAnchor[2] * 0.82 + 0.35
            ),
            look: new THREE.Vector3(...partMeta.labelAnchor),
            active: true,
          };
          return;
        }
      } else {
        setIsInsideView(false);
        setInsidePartId(null);
      }
      if (partMeta?.cameraFocus) {
        cameraFocusTargetRef.current = {
          pos: new THREE.Vector3(...partMeta.cameraFocus),
          look: new THREE.Vector3(...(partMeta.labelAnchor || moduleDef.defaultCamera.target)),
          active: true,
        };
        return;
      }
    }
    setIsInsideView(false);
    setInsidePartId(null);
    cameraFocusTargetRef.current = {
      pos: new THREE.Vector3(...moduleDef.defaultCamera.position),
      look: new THREE.Vector3(...moduleDef.defaultCamera.target),
      active: true,
    };
  }, [focusRequest, moduleDef]);

  const zoomInsidePart = (targetId?: string) => {
    const partId = targetId || selectedPartId || moduleDef.parts[0]?.id;
    if (!partId) return;
    const partMeta = moduleDef.parts.find((p) => p.id === partId);
    if (!partMeta) return;

    onSelectPart(partId);
    setIsInsideView(true);
    setInsidePartId(partId);

    if (partMeta.internalCameraFocus && partMeta.internalTarget) {
      cameraFocusTargetRef.current = {
        pos: new THREE.Vector3(...partMeta.internalCameraFocus),
        look: new THREE.Vector3(...partMeta.internalTarget),
        active: true,
      };
    } else if (partMeta.labelAnchor) {
      cameraFocusTargetRef.current = {
        pos: new THREE.Vector3(
          partMeta.labelAnchor[0] * 0.82,
          partMeta.labelAnchor[1] + 0.12,
          partMeta.labelAnchor[2] * 0.82 + 0.35
        ),
        look: new THREE.Vector3(...partMeta.labelAnchor),
        active: true,
      };
    } else if (partMeta.cameraFocus) {
      cameraFocusTargetRef.current = {
        pos: new THREE.Vector3(...partMeta.cameraFocus).multiplyScalar(0.4),
        look: new THREE.Vector3(...moduleDef.defaultCamera.target),
        active: true,
      };
    }
  };
  zoomInsidePartRef.current = zoomInsidePart;

  const exitInsideView = () => {
    setIsInsideView(false);
    setInsidePartId(null);
    setAutoZoomInside(false);
    autoInsideActiveRef.current = false;
    cameraFocusTargetRef.current = {
      pos: new THREE.Vector3(...moduleDef.defaultCamera.position),
      look: new THREE.Vector3(...moduleDef.defaultCamera.target),
      active: true,
    };
  };

  const handleResetView = () => {
    setIsInsideView(false);
    setInsidePartId(null);
    setAutoZoomInside(false);
    autoInsideActiveRef.current = false;
    onChangeExplodeFactor(0);
    cameraFocusTargetRef.current = {
      pos: new THREE.Vector3(...moduleDef.defaultCamera.position),
      look: new THREE.Vector3(...moduleDef.defaultCamera.target),
      active: true,
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b14');

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    camera.position.set(...moduleDef.defaultCamera.position);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    } catch {
      setContextLost(true);
      return;
    }

    // Detect headless / software WebGL and compact mobile screens to scale quality proportionally
    const gl = renderer.getContext();
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGL = /swiftshader|llvmpipe|software/i.test(gpuStr);
    const isCompactViewport =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)')?.matches);

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGL ? 1 : Math.min(window.devicePixelRatio || 1, isCompactViewport ? 1.25 : 2)
    );
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGL && !isCompactViewport;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.65;

    const hemi = new THREE.HemisphereLight('#cbd5e1', '#0f172a', 0.65);
    const key = new THREE.DirectionalLight('#ffffff', 1.45);
    key.position.set(7, 11, 8);
    key.castShadow = !isSoftwareGL && !isCompactViewport;
    const rim = new THREE.DirectionalLight('#38bdf8', 0.55);
    rim.position.set(-7, 4, -6);
    scene.add(hemi, key, rim);

    const grid = new THREE.GridHelper(16, 16, '#1e3a8a', '#0f172a');
    grid.position.y = -2.35;
    grid.visible = showGrid;
    scene.add(grid);
    gridRef.current = grid;

    const built = buildHoloLabScene(moduleDef, variantId);
    builtSceneRef.current = built;
    scene.add(built.rootGroup);

    setAutoZoomInside(false);
    autoInsideActiveRef.current = false;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...moduleDef.defaultCamera.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.05;
    controls.maxDistance = 24;
    controls.update();
    controlsRef.current = controls;

    // Cancel camera auto-glide when the user drags or scrolls
    const cancelFocus = () => {
      cameraFocusTargetRef.current.active = false;
    };
    controls.addEventListener('start', cancelFocus);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Raycast interaction (drag-safe click picking, touch double-tap zoom inside, & hover)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let lastZoomTrigger = 0;

    const resolvePartHit = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(built.interactiveMeshes, false);
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.partId) return String(cur.userData.partId);
          cur = cur.parent;
        }
      }
      return null;
    };

    const onTouchStartCanvas = () => {
      handleCanvasTouchStartRef.current?.();
    };
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      handleCanvasTouchStartRef.current?.();
    };
    const onPointerMove = (e: PointerEvent) => {
      const hit = resolvePartHit(e.clientX, e.clientY);
      if (hit !== hoveredPartRef.current) {
        setHoveredPartId(hit);
      }
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist < 8) {
        const hit = resolvePartHit(e.clientX, e.clientY);
        const now = performance.now();
        const isDoubleTap =
          now - lastTapTime < 340 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 22;
        if (isDoubleTap && hit) {
          lastTapTime = 0;
          lastZoomTrigger = now;
          zoomInsidePartRef.current(hit);
          return;
        }
        lastTapTime = now;
        lastTapX = e.clientX;
        lastTapY = e.clientY;
        onSelectPartRef.current(hit);
      }
    };
    const onDoubleClick = (e: MouseEvent) => {
      const now = performance.now();
      if (now - lastZoomTrigger < 400) return;
      const hit = resolvePartHit(e.clientX, e.clientY);
      if (hit) {
        lastZoomTrigger = now;
        zoomInsidePartRef.current(hit);
      }
    };

    renderer.domElement.addEventListener('touchstart', onTouchStartCanvas, { passive: true });
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('dblclick', onDoubleClick);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(260, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const defaultCamDist = Math.hypot(
      moduleDef.defaultCamera.position[0] - moduleDef.defaultCamera.target[0],
      moduleDef.defaultCamera.position[1] - moduleDef.defaultCamera.target[1],
      moduleDef.defaultCamera.position[2] - moduleDef.defaultCamera.target[2]
    );
    const enterInsideDistThreshold = Math.min(1.35, Math.max(0.55, defaultCamDist * 0.42));

    let rafId = 0;
    let prevTime = performance.now();
    let elapsed = 0;
    let labelTick = 0;
    const tempV = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += dt;

      // 1. Smoothly damp exploded view positions
      currentExplodeRef.current = THREE.MathUtils.damp(
        currentExplodeRef.current,
        explodeTargetRef.current,
        7,
        dt
      );
      const exp = currentExplodeRef.current;
      built.explodableParts.forEach((ep) => {
        ep.group.position.set(
          ep.basePosition.x + ep.explodeOffset.x * exp,
          ep.basePosition.y + ep.explodeOffset.y * exp,
          ep.basePosition.z + ep.explodeOffset.z * exp
        );
      });

      // 2. Highlight active/hovered 3D parts
      const selId = selectedPartRef.current;
      const hovId = hoveredPartRef.current;
      built.interactiveMeshes.forEach((obj) => {
        const mesh = obj as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (!mat || !('emissive' in mat)) return;
        const pid = mesh.userData?.partId;
        const baseColor: THREE.Color = mesh.userData?.baseEmissive || new THREE.Color(0x000000);
        const baseInt: number = mesh.userData?.baseEmissiveIntensity ?? 0;

        if (pid === selId) {
          mat.emissive.set('#6366f1');
          mat.emissiveIntensity = 0.65;
        } else if (pid === hovId) {
          mat.emissive.set('#38bdf8');
          mat.emissiveIntensity = 0.4;
        } else {
          mat.emissive.copy(baseColor);
          mat.emissiveIntensity = baseInt;
        }
      });

      // 3. Smooth focus camera glide
      if (cameraFocusTargetRef.current.active) {
        const f = cameraFocusTargetRef.current;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, f.pos.x, 5.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, f.pos.y, 5.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, f.pos.z, 5.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, f.look.x, 5.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, f.look.y, 5.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, f.look.z, 5.5, dt);
        if (camera.position.distanceTo(f.pos) < 0.05) {
          f.active = false;
        }
      }

      controls.autoRotate = autoOrbitRef.current;
      controls.autoRotateSpeed = 1.4;
      controls.update();

      // 3b. Open outer shells smoothly when inside view or zoomed very close
      const camDist = camera.position.distanceTo(controls.target);
      const zoomedClose = !cameraFocusTargetRef.current.active && camDist < enterInsideDistThreshold;
      if (zoomedClose !== autoInsideActiveRef.current) {
        autoInsideActiveRef.current = zoomedClose;
        setAutoZoomInside(zoomedClose);
      }
      const activeInsideTarget =
        insidePartRef.current ?? (zoomedClose ? selectedPartRef.current || '__zoom__' : null);
      built.setInsidePart?.(activeInsideTarget);

      built.update(dt, elapsed);
      renderer.render(scene, camera);

      // 4. Project 3D label pins at ~15 Hz to keep DOM lightweight
      labelTick += dt;
      if (showLabelsRef.current && labelTick >= 0.065) {
        labelTick = 0;
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const nextPins: ProjectedPin[] = moduleDef.parts.map((p) => {
          const anchor = p.labelAnchor || [0, 0, 0];
          tempV.set(
            anchor[0] + p.explodeOffset[0] * exp,
            anchor[1] + p.explodeOffset[1] * exp,
            anchor[2] + p.explodeOffset[2] * exp
          );
          tempV.project(camera);
          const x = (tempV.x * 0.5 + 0.5) * cw;
          const y = (-tempV.y * 0.5 + 0.5) * ch;
          const inFront = tempV.z >= -1 && tempV.z <= 1;
          const inBounds = x > 28 && x < cw - 28 && y > 24 && y < ch - 64;
          return {
            id: p.id,
            name: p.name,
            x,
            y,
            color: p.colorHex,
            visible: inFront && inBounds,
          };
        });
        setPins(nextPins);
      } else if (!showLabelsRef.current && labelTick >= 0.2) {
        labelTick = 0;
        setPins([]);
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelFocus);
      controls.dispose();
      renderer.domElement.removeEventListener('touchstart', onTouchStartCanvas);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('dblclick', onDoubleClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      built.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      rendererRef.current = null;
      builtSceneRef.current = null;
    };
  }, [moduleDef, variantId, boundaryKey]);

  const handleCaptureSnapshot = () => {
    if (!rendererRef.current || !onCaptureSnapshot) return;
    try {
      const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
      onCaptureSnapshot(dataUrl);
    } catch {}
  };

  const activeInsideMeta = moduleDef.parts.find((p) => p.id === (insidePartId || selectedPartId));
  const showInsideHud = isInsideView || autoZoomInside;

  return (
    <HoloLabErrorBoundary onReset={() => setBoundaryKey((k) => k + 1)}>
      <VytronHudFrame showScanlines={true} className="w-full h-full min-h-[320px] bg-[#020617] overflow-hidden select-none rounded-xl border border-sky-500/25 shadow-inner">
        {/* WebGL Mount */}
        <div ref={mountRef} className="w-full h-full" />

        {/* Small-screen right-edge vertical scroll strip */}
        <Mobile3DScrollOverlay isStripOpen={isStripOpen} onOpenStrip={handleReopenStrip} />

        {/* 3D Projected Part Pins */}
        {showLabels &&
          !showInsideHud &&
          pins
            .filter((p) => p.visible)
            .map((pin) => {
              const isSelected = pin.id === selectedPartId;
              return (
                <button
                  key={pin.id}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={() => onSelectPart(pin.id)}
                  style={{ left: `${pin.x}px`, top: `${pin.y}px` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer backdrop-blur-md ${
                    isSelected
                      ? 'bg-sky-600/90 text-white border border-sky-300 shadow-[0_0_15px_rgba(56,189,248,0.5)] z-20 scale-105'
                      : 'bg-slate-950/85 text-slate-200 border border-slate-700/80 hover:border-sky-400 hover:text-white z-10'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0 animate-pulse"
                    style={{ backgroundColor: pin.color }}
                  />
                  <span className="whitespace-nowrap max-w-[140px] truncate">{pin.name}</span>
                </button>
              );
            })}

        {/* Top-Right Cyber Telemetry HUD */}
        <div className="absolute top-3 right-3 pointer-events-none z-10 hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-950/80 border border-sky-500/30 text-[10px] font-mono text-sky-300 backdrop-blur-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
          <span>HOLO-STAGE // 60 FPS</span>
        </div>

        {/* WebGL Context Lost Banner */}
        {contextLost && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3 z-40">
            <p className="text-sm font-bold text-amber-300">WebGL Graphics Context Paused</p>
            <p className="text-xs text-slate-400 max-w-sm">
              Your browser reclaimed GPU memory. Click reload to re-initialize the interactive 3D model.
            </p>
            <button
              type="button"
              onClick={() => {
                setContextLost(false);
                setBoundaryKey((k) => k + 1);
              }}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
            >
              Restore 3D Scene
            </button>
          </div>
        )}

        {/* Top-left subtle interaction hint */}
        <div className="absolute top-2.5 left-2.5 right-10 sm:right-auto pointer-events-none px-2.5 py-1 rounded-lg bg-slate-950/80 border border-slate-800 text-[10px] sm:text-[11px] text-slate-300 backdrop-blur-sm flex items-center gap-1.5 max-w-[calc(100%-3.5rem)]">
          <span className="text-[10px] font-mono text-sky-400 shrink-0">[ FOCUS ]</span>
          <span className="truncate">
            {showInsideHud
              ? 'Inside Structure View · Drag to inspect interior · Tap Back to step out'
              : 'Drag to orbit · Scroll or double-tap part to zoom inside'}
          </span>
        </div>

        {/* Floating Internal Ultrastructure HUD Banner */}
        {showInsideHud && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            className="absolute top-11 left-2.5 z-20 px-3 py-2 rounded-xl bg-slate-950/95 border border-indigo-500/60 text-xs shadow-[0_0_30px_rgba(99,102,241,0.25)] backdrop-blur-md max-w-[260px] sm:max-w-xs space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Inside View</span>
                <VytronActivityPulse active={true} color="#34d399" barCount={4} />
              </span>
              <button
                type="button"
                onClick={exitInsideView}
                className="text-[10px] font-semibold text-white cursor-pointer px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 border border-indigo-400 flex items-center gap-1 transition-colors"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Back</span>
              </button>
            </div>
            {activeInsideMeta && (
              <>
                <div className="font-bold text-white text-xs">{activeInsideMeta.name}</div>
                {activeInsideMeta.internalFeatures && activeInsideMeta.internalFeatures.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {activeInsideMeta.internalFeatures.map((f) => (
                      <span
                        key={f}
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-950/80 border border-indigo-500/40 text-indigo-200"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Bottom Collapsible Control Dock with Glassmorphism */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 max-w-[96%]"
        >
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="px-3 py-1 rounded-t-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer transition-colors backdrop-blur-sm"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Show 3D Controls' : 'Hide Controls'}</span>
          </button>

          {!dockCollapsed && (
            <div className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-slate-950/85 backdrop-blur-md border border-sky-500/35 shadow-[0_0_25px_rgba(56,189,248,0.2)] flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 text-xs">
              <div className="flex items-center gap-1.5 sm:gap-2 pr-1.5 sm:pr-2 border-r border-slate-800">
                <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">Explode</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={explodeFactor}
                  onChange={(e) => onChangeExplodeFactor(parseFloat(e.target.value))}
                  aria-label="Exploded View Slider"
                  className="w-16 sm:w-28 accent-sky-400 cursor-pointer"
                />
                <span className="font-mono text-[11px] text-sky-300 w-8 sm:w-9 text-right">
                  {Math.round(explodeFactor * 100)}%
                </span>
              </div>

              <button
                type="button"
                onClick={() => setAutoOrbit((v) => !v)}
                className={`px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  autoOrbit
                    ? 'bg-sky-600 border-sky-400 text-white shadow-[0_0_10px_rgba(56,189,248,0.3)]'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {autoOrbit ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>Orbit</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                className={`px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  showLabels
                    ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <Tag className="w-3 h-3" />
                <span>Labels</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  showGrid
                    ? 'bg-slate-800 border-slate-500 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                <Grid className="w-3 h-3" />
                <span>Grid</span>
              </button>

              <button
                type="button"
                onClick={handleResetView}
                className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>

              {/* Zoom Inside / Back Toggle */}
              {showInsideHud ? (
                <button
                  type="button"
                  onClick={exitInsideView}
                  className="px-2.5 py-1 sm:py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 border border-sky-400 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-[0_0_15px_rgba(56,189,248,0.4)]"
                  title="Return outside to full 3D model view"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => zoomInsidePart()}
                  className="px-2.5 py-1 sm:py-1.5 rounded-lg bg-slate-900 hover:bg-sky-950 border border-slate-700 hover:border-sky-500 text-slate-200 hover:text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Zoom camera inside selected organelle / part"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Zoom Inside</span>
                </button>
              )}

              {onCaptureSnapshot && (
                <button
                  type="button"
                  onClick={handleCaptureSnapshot}
                  className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Camera className="w-3 h-3" />
                  <span>Board</span>
                </button>
              )}
            </div>
          )}
        </div>
      </VytronHudFrame>
    </HoloLabErrorBoundary>
  );
};

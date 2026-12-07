/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified WebGL Three.js 3D Interactive Stage for ALL 41 STEM Simulations
 * (Physics, Biology, Chemistry, and Mathematics — complementing VehicleMotion3DStage).
 * Follows Three.js production rules: software-GL guard, RoomEnvironment PMREM,
 * OrbitControls, Zoom Slider/Wheel, Reset Camera, PNG Snapshot Capture, and leak-free disposal.
 */

import React, { Component, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, RotateCcw, ZoomIn, ZoomOut, Box } from 'lucide-react';
import type { SimulationDefinition, SimulationStepResult } from '../../../lib/simulations/types';
import { buildPhysics3DScene } from './scenes/physics3DScenes';
import { buildBiology3DScene } from './scenes/biology3DScenes';
import { buildChemistry3DScene } from './scenes/chemistry3DScenes';
import { buildMath3DScene } from './scenes/math3DScenes';
import { type BuiltSim3DScene, disposeObject3D } from './scenes/sceneTypes';
import { Mobile3DScrollOverlay, useMobile3DScrollStrip } from './Mobile3DScrollOverlay';

interface Simulation3DStageProps {
  sim: SimulationDefinition;
  result: SimulationStepResult;
  params: Record<string, any>;
  onCaptureSnapshot?: (title: string, imageDataUrl: string) => void;
}

class StageErrorBoundary extends Component<
  { fallbackTitle: string; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { fallbackTitle: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err?.message || '3D WebGL stage failed to initialize.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-[300px] sm:h-[340px] rounded-xl bg-slate-950 border border-rose-500/40 flex flex-col items-center justify-center p-4 text-center">
          <Box className="w-8 h-8 text-rose-400 mb-2" />
          <div className="text-sm font-bold text-white">{this.props.fallbackTitle} — WebGL Fallback</div>
          <div className="text-xs text-slate-400 mt-1 max-w-md">{this.state.message}</div>
        </div>
      );
    }
    return this.props.children;
  }
}

function buildSceneForSim(sim: SimulationDefinition, vs: Record<string, any>): BuiltSim3DScene | null {
  return (
    buildPhysics3DScene(sim.id, vs) ||
    buildBiology3DScene(sim.id) ||
    buildChemistry3DScene(sim.id) ||
    buildMath3DScene(sim.id)
  );
}

const Simulation3DStageInner: React.FC<Simulation3DStageProps> = ({
  sim,
  result,
  params,
  onCaptureSnapshot,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const builtRef = useRef<BuiltSim3DScene | null>(null);

  const liveDataRef = useRef({ visualState: result.visualState || {}, params });
  liveDataRef.current = { visualState: result.visualState || {}, params };

  const [zoomFactor, setZoomFactor] = useState(1);
  const [webglError, setWebglError] = useState<string | null>(null);
  const baseDistanceRef = useRef(11);
  const { isStripOpen, handleCanvasTouchStart, handleReopenStrip } = useMobile3DScrollStrip();

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setWebglError(null);

    // Detect software GL (SwiftShader / llvmpipe) to adapt quality safely
    let isSoftwareGl = false;
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) {
        setWebglError('WebGL is not available in this browser context.');
        return;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
    } catch {
      setWebglError('Failed to query WebGL capability.');
      return;
    }

    const width = container.clientWidth || 720;
    const height = Math.max(310, container.clientHeight || 340);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglError('Unable to create WebGLRenderer.');
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    rendererRef.current = renderer;

    while (container.firstChild) container.removeChild(container.firstChild);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b14');
    scene.fog = new THREE.FogExp2('#070b14', 0.016);
    sceneRef.current = scene;

    let envRT: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      envRT = pmrem.fromScene(room, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.65;
      room.dispose();
      pmrem.dispose();
    } catch {
      // Optional PMREM fallback
    }

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
    keyLight.position.set(8, 14, 10);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    const built = buildSceneForSim(sim, liveDataRef.current.visualState);
    if (!built) {
      setWebglError(`3D scene builder missing for "${sim.id}".`);
      renderer.dispose();
      return;
    }
    builtRef.current = built;
    scene.add(built.root);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.2, 200);
    camera.position.set(...built.defaultCameraPos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...built.defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();
    controlsRef.current = controls;

    baseDistanceRef.current = camera.position.distanceTo(controls.target);
    setZoomFactor(1);

    const onResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 720;
      const h = Math.max(310, container.clientHeight || 340);
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const renderFrame = (now: number) => {
      if (disposed) return;
      const deltaSec = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsedSec = (now - startTime) / 1000;

      built.update({
        visualState: liveDataRef.current.visualState,
        params: liveDataRef.current.params,
        elapsedSec,
        deltaSec,
      });

      controls.update();
      renderer.render(scene, camera);
    };

    const scheduleNext = () => {
      if (disposed) return;
      rafId = requestAnimationFrame((now) => {
        renderFrame(now);
        scheduleNext();
      });
    };
    renderFrame(performance.now());
    scheduleNext();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      if (built.root) disposeObject3D(built.root);
      if (envRT) envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      builtRef.current = null;
    };
  }, [sim.id]);

  const applyZoomFactor = (nextFactor: number) => {
    const clamped = Math.max(0.5, Math.min(2.2, nextFactor));
    setZoomFactor(clamped);
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
    const targetDist = baseDistanceRef.current / clamped;
    camera.position.copy(controls.target).addScaledVector(dir, targetDist);
    controls.update();
  };

  const handleResetCamera = () => {
    const built = builtRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!built || !camera || !controls) return;
    camera.position.set(...built.defaultCameraPos);
    controls.target.set(...built.defaultTarget);
    controls.update();
    baseDistanceRef.current = camera.position.distanceTo(controls.target);
    setZoomFactor(1);
  };

  const handleCaptureSnapshot = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera || !onCaptureSnapshot) return;
    renderer.render(scene, camera);
    try {
      const dataUrl = renderer.domElement.toDataURL('image/png');
      onCaptureSnapshot(`${sim.title} 3D`, dataUrl);
    } catch {
      // Ignore tainted canvas
    }
  };

  if (webglError) {
    return (
      <div className="w-full h-[300px] sm:h-[340px] rounded-xl bg-slate-950 border border-amber-500/40 flex flex-col items-center justify-center p-4 text-center">
        <Box className="w-8 h-8 text-amber-400 mb-2" />
        <div className="text-sm font-bold text-white">{sim.title} (3D Stage Unavailable)</div>
        <div className="text-xs text-slate-400 mt-1">{webglError}</div>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
      {/* Compact 3D Camera Controls Header */}
      <div className="px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold uppercase tracking-wider text-[10px]">
            Interactive 3D Lab
          </span>
          <span className="text-slate-400 hidden sm:inline">Drag to orbit · Scroll to zoom</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyZoomFactor(zoomFactor - 0.15)}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={0.5}
            max={2.2}
            step={0.05}
            value={zoomFactor}
            onChange={(e) => applyZoomFactor(parseFloat(e.target.value))}
            className="w-16 accent-sky-400 cursor-pointer"
            aria-label="3D Camera Zoom"
          />
          <button
            type="button"
            onClick={() => applyZoomFactor(zoomFactor + 0.15)}
            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
            title="Reset 3D Camera"
          >
            <RotateCcw className="w-3 h-3" /> Reset View
          </button>
          {onCaptureSnapshot && (
            <button
              type="button"
              onClick={handleCaptureSnapshot}
              className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
              title="Insert 3D Snapshot to Whiteboard"
            >
              <Camera className="w-3 h-3" /> Snapshot
            </button>
          )}
        </div>
      </div>

      {/* Isolated Three.js Mount Container */}
      <div className="relative w-full h-[300px] sm:h-[340px] bg-[#070b14]">
        <div
          ref={mountRef}
          onPointerDown={handleCanvasTouchStart}
          onTouchStart={handleCanvasTouchStart}
          className="w-full h-full relative touch-none select-none cursor-grab active:cursor-grabbing"
        />
        <Mobile3DScrollOverlay isStripOpen={isStripOpen} onOpenStrip={handleReopenStrip} />
      </div>
    </div>
  );
};

export const Simulation3DStage: React.FC<Simulation3DStageProps> = (props) => (
  <StageErrorBoundary fallbackTitle={props.sim.title}>
    <Simulation3DStageInner {...props} />
  </StageErrorBoundary>
);

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Three.js 3D Physics World for Vehicle Motion & Dynamics Simulation Lab
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Eye,
  Plus,
  Trash2,
  Sun,
  Moon,
  Compass,
  Play,
  Pause,
  RotateCcw,
  OctagonAlert,
  Car
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  type VehicleDynamicsWorld,
  type VehicleKind,
  type ObstacleKind,
  VEHICLE_PRESETS,
  createVehicleEntity,
  createObstacleEntity
} from '../../../lib/simulations/engines/vehicleDynamicsEngine';
import type { SimulationEnvironmentId } from '../../../lib/simulations/types';

type CameraPreset = 'follow' | 'orbit' | 'top' | 'side';

interface VehicleMotion3DStageProps {
  world: VehicleDynamicsWorld;
  running: boolean;
  simSpeed: number;
  onToggleRunning: () => void;
  onChangeSimSpeed: (s: number) => void;
  onResetWorld: () => void;
  onUpdateWorld: (updater: (prev: VehicleDynamicsWorld) => VehicleDynamicsWorld) => void;
  onCaptureSnapshot?: (dataUrl: string) => void;
}

export const VehicleMotion3DStage: React.FC<VehicleMotion3DStageProps> = ({
  world,
  running,
  simSpeed,
  onToggleRunning,
  onChangeSimSpeed,
  onResetWorld,
  onUpdateWorld,
  onCaptureSnapshot
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const threeSceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const worldRef = useRef<VehicleDynamicsWorld>(world);
  const cameraPresetRef = useRef<CameraPreset>('follow');
  const orbitAnglesRef = useRef({ yaw: -0.75, pitch: 0.42, dist: 24 });
  const pointerDownRef = useRef(false);
  const pointerLastRef = useRef({ x: 0, y: 0 });
  const envGroupRef = useRef<THREE.Group | null>(null);
  const vehicleGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const obstacleMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const velocityArrowRef = useRef<THREE.ArrowHelper | null>(null);
  const accelArrowRef = useRef<THREE.ArrowHelper | null>(null);
  const forceArrowRef = useRef<THREE.ArrowHelper | null>(null);
  const trailLineRef = useRef<THREE.Line | null>(null);

  const [cameraMode, setCameraMode] = useState<CameraPreset>('follow');
  const [dayMode, setDayMode] = useState(false);
  const [showVectors, setShowVectors] = useState(true);
  const [showSpeedMode, setShowSpeedMode] = useState<'velocity' | 'speed'>('velocity');
  const [newVehicleKind, setNewVehicleKind] = useState<VehicleKind>('sports');
  const [newObstacleKind, setNewObstacleKind] = useState<ObstacleKind>('box');

  const showVectorsRef = useRef(showVectors);
  useEffect(() => {
    showVectorsRef.current = showVectors;
  }, [showVectors]);

  useEffect(() => {
    worldRef.current = world;
  }, [world]);

  useEffect(() => {
    cameraPresetRef.current = cameraMode;
  }, [cameraMode]);

  // Keyboard WASD / Arrow driving listeners
  useEffect(() => {
    const keysDown = new Set<string>();
    const syncKeys = () => {
      const forward = keysDown.has('KeyW') || keysDown.has('ArrowUp');
      const backward = keysDown.has('KeyS') || keysDown.has('ArrowDown');
      const left = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
      const right = keysDown.has('KeyD') || keysDown.has('ArrowRight');
      const space = keysDown.has('Space');
      onUpdateWorld((prev) => ({
        ...prev,
        throttle: forward ? 1 : backward ? -0.75 : prev.throttle,
        braking: space,
        steerInput: left ? -1 : right ? 1 : 0,
      }));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT' || activeEl.tagName === 'TEXTAREA')) return;
        e.preventDefault();
      }
      keysDown.add(e.code);
      if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        syncKeys();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (!keysDown.has(e.code)) return;
      keysDown.delete(e.code);
      syncKeys();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [onUpdateWorld]);

  // Initialize Three.js Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = Math.max(300, container.clientHeight || 360);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(dayMode ? '#bae6fd' : '#090d16');
    scene.fog = new THREE.FogExp2(dayMode ? '#bae6fd' : '#090d16', 0.0055);
    threeSceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 600);
    camera.position.set(-14, 8, 14);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rendererRef.current = renderer;

    while (container.firstChild) container.removeChild(container.firstChild);
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, dayMode ? 1.15 : 0.78);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(dayMode ? 0xfffbeb : 0xe0f2fe, dayMode ? 1.85 : 1.5);
    sun.position.set(40, 85, 35);
    scene.add(sun);

    const envGroup = new THREE.Group();
    envGroupRef.current = envGroup;
    scene.add(envGroup);

    // Build ground / track environment
    const groundGeo = new THREE.PlaneGeometry(600, 120);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: dayMode ? '#1e293b' : '#0f172a',
      roughness: 0.9,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(90, -0.04, 0);
    envGroup.add(ground);

    const roadColor =
      worldRef.current.environment === 'racing_track'
        ? '#1e293b'
        : worldRef.current.environment === 'urban_road'
        ? '#334155'
        : worldRef.current.environment === 'test_track'
        ? '#27272a'
        : '#1e293b';

    const roadGeo = new THREE.PlaneGeometry(520, worldRef.current.environment === 'open_test' ? 60 : 14);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMesh = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ color: roadColor, roughness: 0.8 }));
    roadMesh.position.set(90, 0, 0);
    envGroup.add(roadMesh);

    const grid = new THREE.GridHelper(480, 96, 0x38bdf8, 0x1e293b);
    grid.position.set(90, 0.01, 0);
    envGroup.add(grid);

    // Distance markers + road stripes every 10m
    for (let m = -60; m <= 260; m += 10) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(3.5, 0.03, 0.25),
        new THREE.MeshStandardMaterial({ color: m % 50 === 0 ? '#f59e0b' : '#e2e8f0' })
      );
      stripe.position.set(m, 0.02, 0);
      envGroup.add(stripe);

      if (m % 20 === 0) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8),
          new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.3 })
        );
        post.position.set(m, 0.7, -7.8);
        envGroup.add(post);
      }
    }

    // Vector arrows (Velocity = emerald, Force = sky, Acceleration = amber)
    const vArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 2.2, 0), 3, 0x10b981, 0.9, 0.5);
    const fArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 2.7, 0), 3, 0x38bdf8, 0.9, 0.5);
    const aArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 3.2, 0), 3, 0xf59e0b, 0.9, 0.5);
    velocityArrowRef.current = vArrow;
    forceArrowRef.current = fArrow;
    accelArrowRef.current = aArrow;
    scene.add(vArrow, fArrow, aArrow);

    // Trail line
    const trailGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.1, 0.2, 0)]);
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 })
    );
    trailLineRef.current = trailLine;
    scene.add(trailLine);

    const buildVehicleMesh = (kind: VehicleKind, color: string, lengthM: number, widthM: number) => {
      const grp = new THREE.Group();
      const bodyHeight = kind === 'truck' ? 1.5 : kind === 'sports' ? 0.65 : 0.85;
      const bodyGeo = new THREE.BoxGeometry(lengthM, bodyHeight, widthM);
      const bodyMesh = new THREE.Mesh(
        bodyGeo,
        new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.28, metalness: 0.35 })
      );
      bodyMesh.position.y = 0.62 + bodyHeight * 0.5;
      grp.add(bodyMesh);

      const cabinLen = kind === 'truck' ? lengthM * 0.32 : lengthM * 0.52;
      const cabinGeo = new THREE.BoxGeometry(cabinLen, bodyHeight * 0.72, widthM * 0.86);
      const cabinMesh = new THREE.Mesh(
        cabinGeo,
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.82 })
      );
      cabinMesh.position.set(kind === 'truck' ? lengthM * 0.24 : -lengthM * 0.05, 0.62 + bodyHeight + bodyHeight * 0.34, 0);
      grp.add(cabinMesh);

      const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 16);
      wheelGeo.rotateX(Math.PI / 2);
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 });
      const wheelOffsets: [number, number][] = [
        [lengthM * 0.32, widthM * 0.5],
        [lengthM * 0.32, -widthM * 0.5],
        [-lengthM * 0.32, widthM * 0.5],
        [-lengthM * 0.32, -widthM * 0.5],
      ];
      wheelOffsets.forEach(([wx, wz], idx) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.42, wz);
        w.userData = { isWheel: true, idx };
        grp.add(w);
      });
      return grp;
    };

    const buildObstacleMesh = (obs: VehicleDynamicsWorld['obstacles'][number]) => {
      let geo: THREE.BufferGeometry;
      if (obs.kind === 'cone') {
        geo = new THREE.ConeGeometry(obs.widthM * 0.55, obs.heightM, 16);
      } else if (obs.kind === 'ramp') {
        // Wedge geometry for ramp
        const shape = new THREE.Shape();
        shape.moveTo(-obs.widthM * 0.5, 0);
        shape.lineTo(obs.widthM * 0.5, 0);
        shape.lineTo(obs.widthM * 0.5, obs.heightM);
        shape.closePath();
        geo = new THREE.ExtrudeGeometry(shape, { depth: obs.depthM, bevelEnabled: false });
        geo.translate(0, 0, -obs.depthM * 0.5);
      } else {
        geo = new THREE.BoxGeometry(obs.widthM, obs.heightM, obs.depthM);
      }
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({ color: new THREE.Color(obs.color), roughness: 0.35, metalness: 0.15 })
      );
      if (obs.kind !== 'ramp') {
        mesh.position.set(obs.x, obs.y + obs.heightM * 0.5, obs.z);
      } else {
        mesh.position.set(obs.x, obs.y, obs.z);
      }
      return mesh;
    };

    let rafId = 0;
    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      const wState = worldRef.current;

      // Sync vehicles
      const activeIds = new Set(wState.vehicles.map((v) => v.id));
      vehicleGroupsRef.current.forEach((grp, id) => {
        if (!activeIds.has(id)) {
          scene.remove(grp);
          vehicleGroupsRef.current.delete(id);
        }
      });

      wState.vehicles.forEach((v) => {
        let grp = vehicleGroupsRef.current.get(v.id);
        if (!grp) {
          grp = buildVehicleMesh(v.kind, v.color, v.lengthM, v.widthM);
          scene.add(grp);
          vehicleGroupsRef.current.set(v.id, grp);
        }
        grp.position.set(v.x, v.y, v.z);
        grp.children.forEach((child) => {
          if (child.userData?.isWheel) {
            child.rotation.z = -v.wheelAngleRad;
          }
        });
      });

      // Sync obstacles
      const obsIds = new Set(wState.obstacles.map((o) => o.id));
      obstacleMeshesRef.current.forEach((m, id) => {
        if (!obsIds.has(id)) {
          scene.remove(m);
          obstacleMeshesRef.current.delete(id);
        }
      });
      wState.obstacles.forEach((o) => {
        let mesh = obstacleMeshesRef.current.get(o.id);
        if (!mesh) {
          mesh = buildObstacleMesh(o);
          scene.add(mesh);
          obstacleMeshesRef.current.set(o.id, mesh);
        }
        if (o.kind === 'ramp') {
          mesh.position.set(o.x, o.y, o.z);
        } else {
          mesh.position.set(o.x, o.y + o.heightM * 0.5, o.z);
        }
      });

      const activeVeh = wState.vehicles.find((v) => v.id === wState.activeVehicleId) || wState.vehicles[0];
      if (activeVeh) {
        const showVecs = showVectorsRef.current;
        if (velocityArrowRef.current) {
          velocityArrowRef.current.visible = showVecs && Math.abs(activeVeh.vx) > 0.25;
          velocityArrowRef.current.position.set(activeVeh.x, activeVeh.y + 2.3, activeVeh.z);
          velocityArrowRef.current.setDirection(new THREE.Vector3(Math.sign(activeVeh.vx) || 1, 0, 0));
          velocityArrowRef.current.setLength(Math.min(12, Math.max(1.2, Math.abs(activeVeh.vx) * 0.35)), 0.8, 0.45);
        }
        if (forceArrowRef.current) {
          forceArrowRef.current.visible = showVecs && Math.abs(activeVeh.driveForceN) > 50;
          forceArrowRef.current.position.set(activeVeh.x, activeVeh.y + 2.8, activeVeh.z);
          forceArrowRef.current.setDirection(new THREE.Vector3(Math.sign(activeVeh.driveForceN) || 1, 0, 0));
          forceArrowRef.current.setLength(Math.min(10, Math.max(1.2, Math.abs(activeVeh.driveForceN) / 1400)), 0.75, 0.4);
        }
        if (accelArrowRef.current) {
          accelArrowRef.current.visible = showVecs && Math.abs(activeVeh.ax) > 0.2;
          accelArrowRef.current.position.set(activeVeh.x, activeVeh.y + 3.3, activeVeh.z);
          accelArrowRef.current.setDirection(new THREE.Vector3(Math.sign(activeVeh.ax) || 1, 0, 0));
          accelArrowRef.current.setLength(Math.min(9, Math.max(1.0, Math.abs(activeVeh.ax) * 0.85)), 0.7, 0.38);
        }

        if (trailLineRef.current && wState.trailPoints.length >= 2) {
          const pts = wState.trailPoints.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
          trailLineRef.current.geometry.dispose();
          trailLineRef.current.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        }

        const preset = cameraPresetRef.current;
        if (preset === 'follow') {
          camera.position.set(activeVeh.x - 14, activeVeh.y + 6.5, activeVeh.z + 10);
          camera.lookAt(activeVeh.x + 6, activeVeh.y + 1.2, activeVeh.z);
        } else if (preset === 'top') {
          camera.position.set(activeVeh.x, 38, activeVeh.z + 0.01);
          camera.lookAt(activeVeh.x, 0, activeVeh.z);
        } else if (preset === 'side') {
          camera.position.set(activeVeh.x + 2, 4.5, 22);
          camera.lookAt(activeVeh.x + 2, 1.5, 0);
        } else {
          const { yaw, pitch, dist } = orbitAnglesRef.current;
          camera.position.set(
            activeVeh.x + Math.cos(yaw) * Math.cos(pitch) * dist,
            Math.max(2, Math.sin(pitch) * dist),
            activeVeh.z + Math.sin(yaw) * Math.cos(pitch) * dist
          );
          camera.lookAt(activeVeh.x, 1.2, activeVeh.z);
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(renderFrame);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = Math.max(260, container.clientHeight || 340);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      vehicleGroupsRef.current.clear();
      obstacleMeshesRef.current.clear();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [world.environment, dayMode]);

  const activeVehicle = world.vehicles.find((v) => v.id === world.activeVehicleId) || world.vehicles[0];
  const speedMs = Math.abs(activeVehicle?.vx || 0);
  const velMs = activeVehicle?.vx || 0;

  return (
    <div className="flex flex-col gap-3">
      {/* Top 3D Control Strip (solid dark bar above canvas) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRunning}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer ${
              running ? 'bg-amber-600 hover:bg-amber-500 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onResetWorld}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>

          <select
            value={simSpeed}
            onChange={(e) => onChangeSimSpeed(Number(e.target.value))}
            className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 font-mono"
            title="Simulation Time Scale"
          >
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
          </select>

          <button
            type="button"
            onClick={() => setShowSpeedMode((m) => (m === 'velocity' ? 'speed' : 'velocity'))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-semibold cursor-pointer"
            title="Toggle between signed Velocity vector and scalar Speed"
          >
            Mode: {showSpeedMode === 'velocity' ? 'Velocity (v⃗)' : 'Speed |v|'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['follow', 'orbit', 'top', 'side'] as CameraPreset[]).map((cam) => (
            <button
              key={cam}
              type="button"
              onClick={() => setCameraMode(cam)}
              className={`px-2 py-1 rounded-lg font-semibold capitalize cursor-pointer ${
                cameraMode === cam ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {cam}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setShowVectors((v) => !v)}
            className={`px-2 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
              showVectors ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'
            }`}
          >
            <Compass className="w-3.5 h-3.5" /> Vectors
          </button>

          <button
            type="button"
            onClick={() => setDayMode((d) => !d)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer"
            title="Toggle Day / Night Lighting"
          >
            {dayMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {onCaptureSnapshot && (
            <button
              type="button"
              onClick={() => {
                if (!rendererRef.current) return;
                onCaptureSnapshot(rendererRef.current.domElement.toDataURL('image/png'));
              }}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" /> Capture
            </button>
          )}
        </div>
      </div>

      {/* Main 3D WebGL Viewport */}
      <div
        ref={mountRef}
        onPointerDown={(e) => {
          pointerDownRef.current = true;
          pointerLastRef.current = { x: e.clientX, y: e.clientY };
          if (cameraMode !== 'orbit') setCameraMode('orbit');
        }}
        onPointerMove={(e) => {
          if (!pointerDownRef.current) return;
          const dx = e.clientX - pointerLastRef.current.x;
          const dy = e.clientY - pointerLastRef.current.y;
          pointerLastRef.current = { x: e.clientX, y: e.clientY };
          orbitAnglesRef.current.yaw += dx * 0.008;
          orbitAnglesRef.current.pitch = Math.max(0.12, Math.min(1.4, orbitAnglesRef.current.pitch + dy * 0.008));
        }}
        onPointerUp={() => {
          pointerDownRef.current = false;
        }}
        onWheel={(e) => {
          orbitAnglesRef.current.dist = Math.max(8, Math.min(80, orbitAnglesRef.current.dist + e.deltaY * 0.02));
        }}
        className="w-full h-[300px] sm:h-[340px] rounded-xl border border-slate-800 bg-slate-950 overflow-hidden cursor-grab active:cursor-grabbing relative"
      />

      {/* Interactive Motion & Scene Builders Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        {/* Drive & Vehicle Controls */}
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Car className="w-4 h-4 text-sky-400" /> Vehicle Motion Controls (WASD / Arrows / Space)
            </span>
            <span className="font-mono text-sky-300 font-bold">
              {showSpeedMode === 'speed' ? `|v| = ${speedMs.toFixed(1)} m/s` : `v = ${velMs >= 0 ? '+' : ''}${velMs.toFixed(1)} m/s`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateWorld((w) => ({ ...w, throttle: 0.9, braking: false }))}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 font-semibold cursor-pointer"
            >
              Accelerate (+F)
            </button>
            <button
              type="button"
              onClick={() => onUpdateWorld((w) => ({ ...w, throttle: -0.7, braking: false }))}
              className="px-2.5 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/30 font-semibold cursor-pointer"
            >
              Reverse (−F)
            </button>
            <button
              type="button"
              onClick={() => onUpdateWorld((w) => ({ ...w, throttle: 0, braking: true }))}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/30 font-semibold cursor-pointer"
            >
              Brake
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateWorld((w) => ({
                  ...w,
                  throttle: 0,
                  braking: false,
                  vehicles: w.vehicles.map((v) =>
                    v.id === w.activeVehicleId ? { ...v, vx: 0, ax: 0 } : v
                  ),
                }))
              }
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
            >
              Full Stop
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
              <span>Throttle ({Math.round(world.throttle * 100)}%)</span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={world.throttle}
                onChange={(e) =>
                  onUpdateWorld((w) => ({ ...w, throttle: parseFloat(e.target.value), braking: false }))
                }
                className="accent-sky-400 cursor-pointer"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
              <span>Mass ({activeVehicle?.massKg || 1450} kg)</span>
              <input
                type="range"
                min={700}
                max={5500}
                step={50}
                value={activeVehicle?.massKg || 1450}
                onChange={(e) => {
                  const m = parseInt(e.target.value, 10);
                  onUpdateWorld((w) => ({
                    ...w,
                    vehicles: w.vehicles.map((v) =>
                      v.id === w.activeVehicleId ? { ...v, massKg: m } : v
                    ),
                  }));
                }}
                className="accent-indigo-400 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Multi-Vehicle & Interactive Obstacles */}
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <OctagonAlert className="w-4 h-4 text-amber-400" /> Vehicles ({world.vehicles.length}) &amp; Obstacles ({world.obstacles.length})
            </span>
            <span className="text-[11px] text-slate-400 truncate max-w-[200px]">
              {world.lastCollisionNote}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={newVehicleKind}
              onChange={(e) => setNewVehicleKind(e.target.value as VehicleKind)}
              className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              <option value="sedan">Sedan (1450 kg)</option>
              <option value="sports">Sports RS (1280 kg)</option>
              <option value="truck">Truck (4200 kg)</option>
              <option value="ev">Flux EV (1720 kg)</option>
            </select>
            <button
              type="button"
              onClick={() =>
                onUpdateWorld((w) => {
                  const newVeh = createVehicleEntity(newVehicleKind, {
                    x: (w.vehicles[w.vehicles.length - 1]?.x || 0) + 14,
                    z: (w.vehicles.length % 2 === 0 ? -3.2 : 3.2),
                  });
                  return {
                    ...w,
                    vehicles: [...w.vehicles, newVeh],
                    activeVehicleId: newVeh.id,
                  };
                })
              }
              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Vehicle
            </button>

            <select
              value={newObstacleKind}
              onChange={(e) => setNewObstacleKind(e.target.value as ObstacleKind)}
              className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              <option value="box">Physics Box (220kg)</option>
              <option value="heavy_block">Heavy Crate (900kg)</option>
              <option value="ramp">Launch Ramp</option>
              <option value="cone">Safety Cone (18kg)</option>
              <option value="barrier">Crash Barrier (Fixed)</option>
            </select>
            <button
              type="button"
              onClick={() =>
                onUpdateWorld((w) => {
                  const baseV = w.vehicles.find((v) => v.id === w.activeVehicleId) || w.vehicles[0];
                  const obs = createObstacleEntity(newObstacleKind, (baseV?.x || 0) + 22, baseV?.z || 0);
                  return { ...w, obstacles: [...w.obstacles, obs] };
                })
              }
              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Drop Ahead
            </button>

            {world.obstacles.length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateWorld((w) => ({ ...w, obstacles: [] }))}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                title="Clear all obstacles"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {world.vehicles.length > 1 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {world.vehicles.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onUpdateWorld((w) => ({ ...w, activeVehicleId: v.id }))}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    v.id === world.activeVehicleId
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  {v.name} ({v.vx.toFixed(1)} m/s)
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4 Synchronized Live Telemetry Charts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { key: 'distance', title: 'Distance vs Time (m)', color: '#38bdf8' },
          { key: showSpeedMode === 'speed' ? 'speed' : 'velocity', title: showSpeedMode === 'speed' ? 'Speed |v| vs Time (m/s)' : 'Velocity v vs Time (m/s)', color: '#10b981' },
          { key: 'acceleration', title: 'Acceleration a vs Time (m/s²)', color: '#f59e0b' },
          { key: 'netForce', title: 'Net Force F_net vs Time (N)', color: '#a855f7' },
        ].map((cfg) => (
          <div key={cfg.key} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
            <div className="text-[11px] font-bold text-slate-300 mb-1.5">{cfg.title}</div>
            <div className="h-28 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={world.history}>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                  <XAxis dataKey="t" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 10 }} width={34} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      fontSize: '11px',
                    }}
                  />
                  <Line type="monotone" dataKey={cfg.key} stroke={cfg.color} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

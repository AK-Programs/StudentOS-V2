/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Three.js 3D Driving Simulator for Vehicle Motion & Dynamics
 * Real driving simulator with:
 * - Virtual analog steering joystick & touch/keyboard driving controls
 * - Train vehicle type with 3D locomotive & connected carriages
 * - 6 genuinely distinct environments (Straight Track, Racing Circuit, Urban Road, Mountain Road, Railway, Off-road)
 * - Endless procedural road chunk generation
 * - Inclined ramp climbing/descending physics & visual tilting
 * - Momentum-conserving collision physics for vehicles, trains & obstacles
 * - 4 live synchronized telemetry charts
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Car,
  Compass,
  Eye,
  Moon,
  OctagonAlert,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Train,
  Sliders,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  type VehicleDynamicsWorld,
  type VehicleKind,
  type ObstacleKind,
  VEHICLE_PRESETS,
  ENVIRONMENT_SURFACE_PROPERTIES,
  createVehicleEntity,
  createObstacleEntity,
} from '../../../lib/simulations/engines/vehicleDynamicsEngine';
import type { SimulationEnvironmentId } from '../../../lib/simulations/types';

type CameraPreset = 'follow' | 'orbit' | 'top' | 'cockpit' | 'side';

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
  onCaptureSnapshot,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const threeSceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const worldRef = useRef<VehicleDynamicsWorld>(world);
  const cameraPresetRef = useRef<CameraPreset>('follow');
  const orbitAnglesRef = useRef({ yaw: -0.75, pitch: 0.38, dist: 22 });
  const pointerDownRef = useRef(false);
  const pointerLastRef = useRef({ x: 0, y: 0 });

  const envGroupRef = useRef<THREE.Group | null>(null);
  const vehicleGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const obstacleMeshesRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const roadChunksRef = useRef<Map<number, THREE.Group>>(new Map());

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
  const [rampHeightM, setRampHeightM] = useState(1.6);

  // Virtual Joystick Touch/Mouse State
  const [joystickActive, setJoystickActive] = useState(false);
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 }); // -1..1
  const joystickBaseRef = useRef<HTMLDivElement>(null);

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

  // Keyboard Driving Controls
  useEffect(() => {
    const keysDown = new Set<string>();
    const syncKeys = () => {
      const forward = keysDown.has('KeyW') || keysDown.has('ArrowUp');
      const backward = keysDown.has('KeyS') || keysDown.has('ArrowDown');
      const left = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
      const right = keysDown.has('KeyD') || keysDown.has('ArrowRight');
      const space = keysDown.has('Space');

      let targetThrottle = 0;
      if (forward) targetThrottle = 1.0;
      else if (backward) targetThrottle = -0.8;

      let targetSteer = 0;
      if (left) targetSteer = -1.0;
      else if (right) targetSteer = 1.0;

      onUpdateWorld((prev) => ({
        ...prev,
        throttle: targetThrottle,
        braking: space,
        handbrake: space,
        steerInput: targetSteer,
      }));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        const activeEl = document.activeElement;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT' || activeEl.tagName === 'TEXTAREA')
        )
          return;
        e.preventDefault();
      }
      keysDown.add(e.code);
      if (
        ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          e.code
        )
      ) {
        if (!running) onToggleRunning();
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
  }, [onUpdateWorld, running, onToggleRunning]);

  // Virtual Joystick Pointer Handlers
  const handleJoystickPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    setJoystickActive(true);
    if (!running) onToggleRunning();
    updateJoystickFromPointer(e);
  };

  const updateJoystickFromPointer = (e: React.PointerEvent) => {
    if (!joystickBaseRef.current) return;
    const rect = joystickBaseRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxR = rect.width / 2;

    const dx = e.clientX - centerX;
    const dy = e.clientY - centerY;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);

    const normX = (Math.cos(angle) * clampedDist) / maxR;
    const normY = (Math.sin(angle) * clampedDist) / maxR;

    setJoystickPos({ x: normX, y: normY });

    // In joystick: vertical drag up is negative dy -> positive throttle
    const throttleVal = -normY;
    const steerVal = normX;

    onUpdateWorld((prev) => ({
      ...prev,
      throttle: throttleVal > 0.05 ? throttleVal : throttleVal < -0.15 ? throttleVal : 0,
      braking: throttleVal < -0.65,
      steerInput: Math.abs(steerVal) > 0.05 ? steerVal : 0,
    }));
  };

  const handleJoystickPointerMove = (e: React.PointerEvent) => {
    if (!joystickActive) return;
    e.stopPropagation();
    updateJoystickFromPointer(e);
  };

  const handleJoystickPointerUp = (e: React.PointerEvent) => {
    e.stopPropagation();
    setJoystickActive(false);
    setJoystickPos({ x: 0, y: 0 });
    onUpdateWorld((prev) => ({
      ...prev,
      throttle: 0,
      braking: false,
      handbrake: false,
      steerInput: 0,
    }));
  };

  // Three.js Scene Setup & Render Loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = Math.max(300, container.clientHeight || 360);

    const scene = new THREE.Scene();
    const env = worldRef.current.environment;

    // Environment-specific sky & fog colors
    const envColors: Record<SimulationEnvironmentId, { sky: string; fog: string; ground: string }> = {
      straight_road: { sky: dayMode ? '#7dd3fc' : '#090d16', fog: dayMode ? '#bae6fd' : '#090d16', ground: '#1e293b' },
      racing_track: { sky: dayMode ? '#93c5fd' : '#050814', fog: dayMode ? '#bfdbfe' : '#050814', ground: '#0f172a' },
      urban_road: { sky: dayMode ? '#cbd5e1' : '#0b0f19', fog: dayMode ? '#e2e8f0' : '#0b0f19', ground: '#1e293b' },
      mountain_road: { sky: dayMode ? '#86efac' : '#061a14', fog: dayMode ? '#bbf7d0' : '#061a14', ground: '#14291f' },
      railway_env: { sky: dayMode ? '#bfdbfe' : '#0b1120', fog: dayMode ? '#dbeafe' : '#0b1120', ground: '#1e1b2e' },
      offroad_env: { sky: dayMode ? '#fed7aa' : '#1c1008', fog: dayMode ? '#ffedd5' : '#1c1008', ground: '#3a2312' },
      test_track: { sky: dayMode ? '#94a3b8' : '#0a0e17', fog: dayMode ? '#cbd5e1' : '#0a0e17', ground: '#1e293b' },
      open_test: { sky: dayMode ? '#bae6fd' : '#090d16', fog: dayMode ? '#e0f2fe' : '#090d16', ground: '#1e293b' },
    };

    const curEnvColor = envColors[env] || envColors.straight_road;
    scene.background = new THREE.Color(curEnvColor.sky);
    scene.fog = new THREE.FogExp2(curEnvColor.fog, env === 'mountain_road' ? 0.0075 : 0.0048);
    threeSceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.4, 800);
    camera.position.set(-16, 8, 14);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    rendererRef.current = renderer;

    while (container.firstChild) container.removeChild(container.firstChild);
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, dayMode ? 1.2 : 0.72);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(dayMode ? 0xfffbeb : 0xbfdbfe, dayMode ? 1.9 : 1.4);
    sun.position.set(60, 95, 45);
    scene.add(sun);

    const envGroup = new THREE.Group();
    envGroupRef.current = envGroup;
    scene.add(envGroup);

    // Vector arrows
    const vArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 2.4, 0), 3, 0x10b981, 0.9, 0.5);
    const fArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 3.0, 0), 3, 0x38bdf8, 0.9, 0.5);
    const aArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 3.6, 0), 3, 0xf59e0b, 0.9, 0.5);
    velocityArrowRef.current = vArrow;
    forceArrowRef.current = fArrow;
    accelArrowRef.current = aArrow;
    scene.add(vArrow, fArrow, aArrow);

    // Tire trail line
    const trailGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.15, 0), new THREE.Vector3(0.1, 0.15, 0)]);
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    );
    trailLineRef.current = trailLine;
    scene.add(trailLine);

    // Helper: Build 3D Car Model
    const buildCarMesh = (kind: VehicleKind, color: string, lengthM: number, widthM: number) => {
      const grp = new THREE.Group();
      const bodyHeight = kind === 'truck' ? 1.6 : kind === 'sports' ? 0.65 : 0.85;

      const bodyGeo = new THREE.BoxGeometry(lengthM, bodyHeight, widthM);
      const bodyMesh = new THREE.Mesh(
        bodyGeo,
        new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.25, metalness: 0.4 })
      );
      bodyMesh.position.y = 0.55 + bodyHeight * 0.5;
      grp.add(bodyMesh);

      const cabinLen = kind === 'truck' ? lengthM * 0.35 : lengthM * 0.52;
      const cabinGeo = new THREE.BoxGeometry(cabinLen, bodyHeight * 0.75, widthM * 0.88);
      const cabinMesh = new THREE.Mesh(
        cabinGeo,
        new THREE.MeshStandardMaterial({
          color: '#cbd5e1',
          roughness: 0.1,
          metalness: 0.2,
          transparent: true,
          opacity: 0.82,
        })
      );
      cabinMesh.position.set(
        kind === 'truck' ? lengthM * 0.22 : -lengthM * 0.05,
        0.55 + bodyHeight + bodyHeight * 0.36,
        0
      );
      grp.add(cabinMesh);

      // 4 Wheels
      const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16);
      wheelGeo.rotateX(Math.PI / 2);
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85 });
      const wheelOffsets: [number, number, boolean][] = [
        [lengthM * 0.32, widthM * 0.5, true], // Front left
        [lengthM * 0.32, -widthM * 0.5, true], // Front right
        [-lengthM * 0.32, widthM * 0.5, false], // Rear left
        [-lengthM * 0.32, -widthM * 0.5, false], // Rear right
      ];
      wheelOffsets.forEach(([wx, wz, isFront], idx) => {
        const wNode = new THREE.Group();
        wNode.position.set(wx, 0.42, wz);
        const wMesh = new THREE.Mesh(wheelGeo, wheelMat);
        wNode.add(wMesh);
        wNode.userData = { isWheelGroup: true, isFront, idx };
        grp.add(wNode);
      });

      return grp;
    };

    // Helper: Build 3D Train Locomotive & Carriages
    const buildTrainMesh = (color: string, lengthM: number, widthM: number) => {
      const grp = new THREE.Group();
      const locoHeight = 2.4;

      // Locomotive Body
      const bodyMesh = new THREE.Mesh(
        new THREE.BoxGeometry(lengthM, locoHeight, widthM),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.3, metalness: 0.45 })
      );
      bodyMesh.position.y = 0.6 + locoHeight * 0.5;
      grp.add(bodyMesh);

      // Aerodynamic front nose
      const noseMesh = new THREE.Mesh(
        new THREE.ConeGeometry(widthM * 0.5, 2.2, 16),
        new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.25 })
      );
      noseMesh.rotateZ(-Math.PI / 2);
      noseMesh.position.set(lengthM * 0.5 + 0.8, 1.4, 0);
      grp.add(noseMesh);

      // Roof Pantograph
      const panto = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.4, 1.2),
        new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.8 })
      );
      panto.position.set(0, 0.6 + locoHeight + 0.2, 0);
      grp.add(panto);

      // Steel Flanged Wheels
      const railWheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.24, 16);
      railWheelGeo.rotateX(Math.PI / 2);
      const railWheelMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.85, roughness: 0.2 });
      [-lengthM * 0.38, -lengthM * 0.15, lengthM * 0.15, lengthM * 0.38].forEach((wx) => {
        [-widthM * 0.48, widthM * 0.48].forEach((wz) => {
          const w = new THREE.Mesh(railWheelGeo, railWheelMat);
          w.position.set(wx, 0.48, wz);
          grp.add(w);
        });
      });

      // Connected Carriages
      [1, 2].forEach((carIdx) => {
        const cGrp = new THREE.Group();
        const carLen = 10.5;
        const carBody = new THREE.Mesh(
          new THREE.BoxGeometry(carLen, locoHeight * 0.95, widthM * 0.95),
          new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.32, metalness: 0.35 })
        );
        carBody.position.y = 0.6 + locoHeight * 0.48;
        cGrp.add(carBody);

        // Windows strip
        const winStrip = new THREE.Mesh(
          new THREE.BoxGeometry(carLen * 0.9, 0.6, widthM + 0.05),
          new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.1 })
        );
        winStrip.position.set(0, 1.8, 0);
        cGrp.add(winStrip);

        cGrp.userData = { isCarriage: true, carIdx };
        grp.add(cGrp);
      });

      return grp;
    };

    // Helper: Build Obstacle Mesh (including Ramps & Barriers)
    const buildObstacleMesh = (obs: ObstacleEntity) => {
      let geo: THREE.BufferGeometry;
      if (obs.kind === 'cone') {
        geo = new THREE.ConeGeometry(obs.widthM * 0.52, obs.heightM, 16);
      } else if (obs.kind === 'ramp') {
        // Wedge geometry for realistic ramp climbing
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

      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(obs.color),
        roughness: 0.35,
        metalness: obs.kind === 'barrier' ? 0.1 : 0.25,
      });
      const mesh = new THREE.Mesh(geo, mat);
      if (obs.kind !== 'ramp') {
        mesh.position.set(obs.x, obs.y + obs.heightM * 0.5, obs.z);
      } else {
        mesh.position.set(obs.x, obs.y, obs.z);
      }
      return mesh;
    };

    // Helper: Procedural Road Chunk Generator (50m chunks)
    const createRoadChunk = (chunkIdx: number, envType: SimulationEnvironmentId): THREE.Group => {
      const chunkGrp = new THREE.Group();
      const chunkX = chunkIdx * 60;

      if (envType === 'railway_env') {
        // Railway tracks & ballast bed
        const ballast = new THREE.Mesh(
          new THREE.PlaneGeometry(60, 8),
          new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.95 })
        );
        ballast.rotateX(-Math.PI / 2);
        ballast.position.set(chunkX, 0.02, 0);
        chunkGrp.add(ballast);

        // Steel Rails (gauge = 1.435m)
        [-0.72, 0.72].forEach((rz) => {
          const rail = new THREE.Mesh(
            new THREE.BoxGeometry(60, 0.12, 0.08),
            new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 })
          );
          rail.position.set(chunkX, 0.08, rz);
          chunkGrp.add(rail);
        });

        // Wooden Ties / Sleepers every 1.5m
        for (let ox = -30; ox <= 30; ox += 1.5) {
          const tie = new THREE.Mesh(
            new THREE.BoxGeometry(0.3, 0.08, 2.6),
            new THREE.MeshStandardMaterial({ color: '#573318', roughness: 0.9 })
          );
          tie.position.set(chunkX + ox, 0.05, 0);
          chunkGrp.add(tie);
        }

        // Catenary overhead mast every 30m
        if (chunkIdx % 2 === 0) {
          const mast = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.12, 5.5, 8),
            new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.6 })
          );
          mast.position.set(chunkX, 2.75, 3.2);
          chunkGrp.add(mast);

          const arm = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, 0.1, 3.4),
            new THREE.MeshStandardMaterial({ color: '#64748b' })
          );
          arm.position.set(chunkX, 5.2, 1.5);
          chunkGrp.add(arm);
        }
      } else if (envType === 'urban_road') {
        // City Road with sidewalks & 3D buildings
        const road = new THREE.Mesh(
          new THREE.PlaneGeometry(60, 14),
          new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 })
        );
        road.rotateX(-Math.PI / 2);
        road.position.set(chunkX, 0.02, 0);
        chunkGrp.add(road);

        // Sidewalks
        [-8.2, 8.2].forEach((swZ) => {
          const sw = new THREE.Mesh(
            new THREE.BoxGeometry(60, 0.2, 2.4),
            new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7 })
          );
          sw.position.set(chunkX, 0.1, swZ);
          chunkGrp.add(sw);
        });

        // Buildings along urban road
        [-16, 16].forEach((bZ, sideIdx) => {
          const bH = 12 + ((Math.abs(chunkIdx * 7 + sideIdx) % 5) * 6);
          const bldg = new THREE.Mesh(
            new THREE.BoxGeometry(22, bH, 12),
            new THREE.MeshStandardMaterial({
              color: sideIdx === 0 ? '#1e293b' : '#0f172a',
              roughness: 0.35,
              metalness: 0.2,
            })
          );
          bldg.position.set(chunkX, bH * 0.5, bZ);
          chunkGrp.add(bldg);
        });
      } else if (envType === 'mountain_road') {
        // Mountain road with undulating terrain and guard rails
        const road = new THREE.Mesh(
          new THREE.PlaneGeometry(60, 11),
          new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.9 })
        );
        road.rotateX(-Math.PI / 2);
        road.position.set(chunkX, 0.02, 0);
        chunkGrp.add(road);

        // Wooden guardrail
        [-5.8, 5.8].forEach((gz) => {
          const rail = new THREE.Mesh(
            new THREE.BoxGeometry(60, 0.5, 0.15),
            new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 })
          );
          rail.position.set(chunkX, 0.55, gz);
          chunkGrp.add(rail);
        });

        // Boulders/rocks
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(3.2, 1),
          new THREE.MeshStandardMaterial({ color: '#3f3f46', roughness: 0.95 })
        );
        rock.position.set(chunkX + 12, 1.8, chunkIdx % 2 === 0 ? 10 : -10);
        chunkGrp.add(rock);
      } else if (envType === 'offroad_env') {
        // Rough dirt track
        const dirt = new THREE.Mesh(
          new THREE.PlaneGeometry(60, 16),
          new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.98 })
        );
        dirt.rotateX(-Math.PI / 2);
        dirt.position.set(chunkX, 0.02, 0);
        chunkGrp.add(dirt);

        // Dirt mounds
        const mound = new THREE.Mesh(
          new THREE.ConeGeometry(2.4, 0.8, 12),
          new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.95 })
        );
        mound.position.set(chunkX - 8, 0.4, 3.5);
        chunkGrp.add(mound);
      } else {
        // Straight Test Track & Racing Circuit
        const road = new THREE.Mesh(
          new THREE.PlaneGeometry(60, 14),
          new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.82 })
        );
        road.rotateX(-Math.PI / 2);
        road.position.set(chunkX, 0.02, 0);
        chunkGrp.add(road);

        // Distance stripes every 10m
        for (let ox = -20; ox <= 20; ox += 10) {
          const mark = new THREE.Mesh(
            new THREE.BoxGeometry(3.5, 0.03, 0.28),
            new THREE.MeshStandardMaterial({ color: (chunkX + ox) % 50 === 0 ? '#f59e0b' : '#e2e8f0' })
          );
          mark.position.set(chunkX + ox, 0.04, 0);
          chunkGrp.add(mark);
        }

        // Apex kerbs on racing track
        if (envType === 'racing_track') {
          [-7.2, 7.2].forEach((kz) => {
            const kerb = new THREE.Mesh(
              new THREE.BoxGeometry(60, 0.1, 0.6),
              new THREE.MeshStandardMaterial({ color: chunkIdx % 2 === 0 ? '#ef4444' : '#f8fafc' })
            );
            kerb.position.set(chunkX, 0.06, kz);
            chunkGrp.add(kerb);
          });
        }
      }

      return chunkGrp;
    };

    let rafId = 0;
    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      const wState = worldRef.current;
      const activeVeh = wState.vehicles.find((v) => v.id === wState.activeVehicleId) || wState.vehicles[0];

      // Procedural Road Chunks: maintain chunks around active vehicle x
      if (activeVeh) {
        const curChunkIdx = Math.floor(activeVeh.x / 60);
        const desiredChunkIndices = new Set<number>();
        for (let i = curChunkIdx - 3; i <= curChunkIdx + 7; i++) {
          desiredChunkIndices.add(i);
        }

        // Remove distant chunks
        roadChunksRef.current.forEach((grp, idx) => {
          if (!desiredChunkIndices.has(idx)) {
            envGroup.remove(grp);
            roadChunksRef.current.delete(idx);
          }
        });

        // Add newly needed chunks
        desiredChunkIndices.forEach((idx) => {
          if (!roadChunksRef.current.has(idx)) {
            const chunk = createRoadChunk(idx, wState.environment);
            envGroup.add(chunk);
            roadChunksRef.current.set(idx, chunk);
          }
        });
      }

      // Sync 3D Vehicle Models
      const activeVehIds = new Set(wState.vehicles.map((v) => v.id));
      vehicleGroupsRef.current.forEach((grp, id) => {
        if (!activeVehIds.has(id)) {
          scene.remove(grp);
          vehicleGroupsRef.current.delete(id);
        }
      });

      wState.vehicles.forEach((v) => {
        let grp = vehicleGroupsRef.current.get(v.id);
        if (!grp) {
          grp =
            v.kind === 'train'
              ? buildTrainMesh(v.color, v.lengthM, v.widthM)
              : buildCarMesh(v.kind, v.color, v.lengthM, v.widthM);
          scene.add(grp);
          vehicleGroupsRef.current.set(v.id, grp);
        }

        // Set position & physical orientation (pitch on ramp, yaw heading, body roll)
        grp.position.set(v.x, v.y, v.z);
        grp.rotation.set(v.rollRad, -v.yawRad, v.pitchRad);

        // Steer front wheels & spin all wheels
        grp.children.forEach((child) => {
          if (child.userData?.isWheelGroup) {
            if (child.userData.isFront) {
              child.rotation.y = -v.steeringAngleRad;
            }
            const wheelMesh = child.children[0];
            if (wheelMesh) {
              wheelMesh.rotation.z = -v.wheelAngleRad;
            }
          }
          // Sync trailing train carriages
          if (child.userData?.isCarriage && v.carriages) {
            const cIdx = child.userData.carIdx;
            const carData = v.carriages[cIdx - 1];
            if (carData) {
              child.position.set(carData.x - v.x, carData.y - v.y, carData.z - v.z);
              child.rotation.set(0, 0, carData.pitchRad);
            }
          }
        });
      });

      // Sync 3D Obstacles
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

      // Sync Vector Arrows & Camera
      if (activeVeh) {
        const showVecs = showVectorsRef.current;
        if (velocityArrowRef.current) {
          velocityArrowRef.current.visible = showVecs && Math.abs(activeVeh.vx) > 0.2;
          velocityArrowRef.current.position.set(activeVeh.x, activeVeh.y + 2.4, activeVeh.z);
          velocityArrowRef.current.setDirection(new THREE.Vector3(Math.sign(activeVeh.vx) || 1, 0, 0));
          velocityArrowRef.current.setLength(Math.min(12, Math.max(1.2, Math.abs(activeVeh.vx) * 0.35)), 0.8, 0.45);
        }

        if (forceArrowRef.current) {
          forceArrowRef.current.visible = showVecs && Math.abs(activeVeh.driveForceN) > 40;
          forceArrowRef.current.position.set(activeVeh.x, activeVeh.y + 3.0, activeVeh.z);
          forceArrowRef.current.setDirection(new THREE.Vector3(Math.sign(activeVeh.driveForceN) || 1, 0, 0));
          forceArrowRef.current.setLength(Math.min(10, Math.max(1.2, Math.abs(activeVeh.driveForceN) / 1500)), 0.75, 0.4);
        }

        if (accelArrowRef.current) {
          accelArrowRef.current.visible = showVecs && Math.abs(activeVeh.ax) > 0.2;
          accelArrowRef.current.position.set(activeVeh.x, activeVeh.y + 3.6, activeVeh.z);
          accelArrowRef.current.setDirection(new THREE.Vector3(Math.sign(activeVeh.ax) || 1, 0, 0));
          accelArrowRef.current.setLength(Math.min(9, Math.max(1.0, Math.abs(activeVeh.ax) * 0.8)), 0.7, 0.36);
        }

        if (trailLineRef.current && wState.trailPoints.length >= 2) {
          const pts = wState.trailPoints.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
          trailLineRef.current.geometry.dispose();
          trailLineRef.current.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        }

        const preset = cameraPresetRef.current;
        if (preset === 'follow') {
          camera.position.set(activeVeh.x - 14, activeVeh.y + 6.2, activeVeh.z + 9.5);
          camera.lookAt(activeVeh.x + 5.5, activeVeh.y + 1.2, activeVeh.z);
        } else if (preset === 'top') {
          camera.position.set(activeVeh.x, 38, activeVeh.z + 0.01);
          camera.lookAt(activeVeh.x, 0, activeVeh.z);
        } else if (preset === 'cockpit') {
          camera.position.set(activeVeh.x + 0.5, activeVeh.y + 1.4, activeVeh.z);
          camera.lookAt(activeVeh.x + 18, activeVeh.y + 1.2, activeVeh.z);
        } else if (preset === 'side') {
          camera.position.set(activeVeh.x + 2, 4.5, 20);
          camera.lookAt(activeVeh.x + 2, 1.4, 0);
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
      roadChunksRef.current.clear();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [world.environment, dayMode]);

  const activeVehicle = world.vehicles.find((v) => v.id === world.activeVehicleId) || world.vehicles[0];
  const speedMs = Math.abs(activeVehicle?.vx || 0);
  const velMs = activeVehicle?.vx || 0;
  const isTrain = activeVehicle?.kind === 'train';

  return (
    <div className="flex flex-col gap-3">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleRunning}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              running ? 'bg-amber-600 hover:bg-amber-500 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Pause' : 'Play / Drive'}</span>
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
            title="Simulation Speed Scale"
          >
            <option value={0.5}>0.5×</option>
            <option value={1}>1.0×</option>
            <option value={2}>2.0×</option>
          </select>

          <button
            type="button"
            onClick={() => setShowSpeedMode((m) => (m === 'velocity' ? 'speed' : 'velocity'))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-semibold cursor-pointer"
          >
            Mode: {showSpeedMode === 'velocity' ? 'Velocity (v)' : 'Speed |v|'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['follow', 'orbit', 'top', 'cockpit', 'side'] as CameraPreset[]).map((cam) => (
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
            title="Toggle Day/Night"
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

      {/* Main 3D Viewport with Integrated Analog Joystick */}
      <div className="relative w-full h-[320px] sm:h-[380px] rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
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
          className="w-full h-full cursor-grab active:cursor-grabbing"
        />

        {/* Real Driving Heads-Up Virtual Joystick Overlay (Bottom Left, Non-Obstructive) */}
        <div className="absolute bottom-3 left-3 flex items-end gap-3 select-none pointer-events-auto">
          {/* Virtual Steering & Throttle Joystick Pad */}
          <div className="flex flex-col items-center gap-1 p-2 rounded-2xl bg-slate-950/80 backdrop-blur-md border border-slate-700/60 shadow-xl">
            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
              {isTrain ? 'Train Throttle' : 'Driving Joystick'}
            </span>
            <div
              ref={joystickBaseRef}
              onPointerDown={handleJoystickPointerDown}
              onPointerMove={handleJoystickPointerMove}
              onPointerUp={handleJoystickPointerUp}
              onPointerCancel={handleJoystickPointerUp}
              className="w-24 h-24 rounded-full bg-slate-900 border-2 border-slate-700 relative flex items-center justify-center cursor-pointer shadow-inner touch-none"
            >
              {/* Center Crosshairs */}
              <div className="absolute w-full h-[1px] bg-slate-800 pointer-events-none" />
              {!isTrain && <div className="absolute h-full w-[1px] bg-slate-800 pointer-events-none" />}

              {/* Movable Joystick Knob */}
              <div
                className={`w-10 h-10 rounded-full border-2 transition-transform duration-75 shadow-lg flex items-center justify-center ${
                  joystickActive
                    ? 'bg-sky-500 border-white text-white scale-110'
                    : 'bg-slate-800 border-slate-600 text-slate-400'
                }`}
                style={{
                  transform: `translate(${joystickPos.x * 32}px, ${joystickPos.y * 32}px)`,
                }}
              >
                <div className="w-3 h-3 rounded-full bg-white/70" />
              </div>
            </div>
            <div className="flex justify-between w-full px-1 text-[9px] text-slate-400 font-mono">
              <span>{isTrain ? 'Track' : 'L / R'}</span>
              <span>Acc / Brk</span>
            </div>
          </div>

          {/* Quick Driving Action Buttons */}
          <div className="flex flex-col gap-1.5 p-2 rounded-2xl bg-slate-950/80 backdrop-blur-md border border-slate-700/60 shadow-xl">
            <button
              type="button"
              onPointerDown={() => {
                if (!running) onToggleRunning();
                onUpdateWorld((w) => ({ ...w, throttle: 1.0, braking: false, handbrake: false }));
              }}
              onPointerUp={() => onUpdateWorld((w) => ({ ...w, throttle: 0 }))}
              className="px-2.5 py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600 text-emerald-200 border border-emerald-500/40 font-bold text-[11px] active:scale-95 cursor-pointer"
            >
              Accelerate (+F)
            </button>
            <button
              type="button"
              onPointerDown={() => {
                if (!running) onToggleRunning();
                onUpdateWorld((w) => ({ ...w, throttle: 0, braking: true, handbrake: false }));
              }}
              onPointerUp={() => onUpdateWorld((w) => ({ ...w, braking: false }))}
              className="px-2.5 py-1 rounded-lg bg-rose-600/30 hover:bg-rose-600 text-rose-200 border border-rose-500/40 font-bold text-[11px] active:scale-95 cursor-pointer"
            >
              Brake (−F)
            </button>
            <button
              type="button"
              onPointerDown={() => {
                if (!running) onToggleRunning();
                onUpdateWorld((w) => ({ ...w, throttle: -0.75, braking: false, handbrake: false }));
              }}
              onPointerUp={() => onUpdateWorld((w) => ({ ...w, throttle: 0 }))}
              className="px-2.5 py-1 rounded-lg bg-amber-600/30 hover:bg-amber-600 text-amber-200 border border-amber-500/40 font-bold text-[11px] active:scale-95 cursor-pointer"
            >
              Reverse (R)
            </button>
            <button
              type="button"
              onClick={() => onUpdateWorld((w) => ({ ...w, handbrake: !w.handbrake }))}
              className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer ${
                world.handbrake
                  ? 'bg-rose-600 border-white text-white ring-2 ring-rose-400'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              Handbrake {world.handbrake ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Live HUD Speedometer Overlay (Top Right) */}
        <div className="absolute top-3 right-3 p-2.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-slate-700/60 shadow-lg text-right">
          <div className="text-[10px] uppercase font-bold text-slate-400">Telemetry Speed</div>
          <div className="text-xl font-black font-mono text-sky-400 leading-tight">
            {(speedMs * 3.6).toFixed(1)}{' '}
            <span className="text-xs font-normal text-slate-300">km/h</span>
          </div>
          <div className="text-[11px] font-mono text-emerald-400">
            {velMs >= 0 ? '+' : ''}
            {velMs.toFixed(2)} m/s
          </div>
        </div>
      </div>

      {/* Vehicle Management & Interactive Obstacles Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        {/* Vehicles Selection & Adding */}
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Car className="w-4 h-4 text-sky-400" /> Active Vehicle ({world.vehicles.length})
            </span>
            <span className="font-mono text-slate-300 text-[11px]">
              Mass: {activeVehicle?.massKg} kg · Throttle: {Math.round(world.throttle * 100)}%
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={newVehicleKind}
              onChange={(e) => setNewVehicleKind(e.target.value as VehicleKind)}
              className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              <option value="sedan">Sedan GT (1450 kg)</option>
              <option value="sports">Aero Coupe RS (1280 kg)</option>
              <option value="truck">Heavy Hauler (4400 kg)</option>
              <option value="ev">Flux EV Prototype (1750 kg)</option>
              <option value="train">Express Train + Carriages (18,500 kg)</option>
            </select>

            <button
              type="button"
              onClick={() =>
                onUpdateWorld((w) => {
                  const lastV = w.vehicles[w.vehicles.length - 1];
                  const newV = createVehicleEntity(newVehicleKind, {
                    x: (lastV?.x || 0) + (newVehicleKind === 'train' ? 32 : 16),
                    z: newVehicleKind === 'train' ? 0 : w.vehicles.length % 2 === 0 ? -3.0 : 3.0,
                  });
                  return {
                    ...w,
                    vehicles: [...w.vehicles, newV],
                    activeVehicleId: newV.id,
                  };
                })
              }
              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Vehicle
            </button>

            {world.vehicles.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  onUpdateWorld((w) => {
                    const remaining = w.vehicles.filter((v) => v.id !== w.activeVehicleId);
                    return {
                      ...w,
                      vehicles: remaining,
                      activeVehicleId: remaining[0]?.id || '',
                    };
                  })
                }
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white cursor-pointer"
                title="Remove selected vehicle"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Vehicle Switcher Badges */}
          <div className="flex flex-wrap gap-1 pt-1">
            {world.vehicles.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onUpdateWorld((w) => ({ ...w, activeVehicleId: v.id }))}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                  v.id === world.activeVehicleId
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm'
                    : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                }`}
              >
                {v.kind === 'train' ? <Train className="w-3 h-3 text-sky-400" /> : <Car className="w-3 h-3" />}
                <span>{v.name}</span>
                <span className="font-mono text-[10px] opacity-75">({v.vx.toFixed(1)} m/s)</span>
              </button>
            ))}
          </div>
        </div>

        {/* Obstacles, Ramps & Collisions Management */}
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <OctagonAlert className="w-4 h-4 text-amber-400" /> Ramps &amp; Obstacles ({world.obstacles.length})
            </span>
            <span className="text-[11px] text-slate-400 truncate max-w-[200px]" title={world.lastCollisionNote}>
              {world.lastCollisionNote}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={newObstacleKind}
              onChange={(e) => setNewObstacleKind(e.target.value as ObstacleKind)}
              className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              <option value="ramp">Climbing Ramp</option>
              <option value="box">Physics Crate (240kg)</option>
              <option value="heavy_block">Heavy Block (950kg)</option>
              <option value="cone">Traffic Cone (18kg)</option>
              <option value="barrier">Concrete Barrier (Fixed)</option>
            </select>

            {newObstacleKind === 'ramp' && (
              <div className="flex items-center gap-1 bg-slate-950 px-2 py-1 rounded-lg border border-slate-700 text-[11px]">
                <span>Height:</span>
                <select
                  value={rampHeightM}
                  onChange={(e) => setRampHeightM(Number(e.target.value))}
                  className="bg-transparent text-amber-300 font-mono font-bold"
                >
                  <option value={1.0}>1.0 m (Moderate)</option>
                  <option value={1.6}>1.6 m (Standard)</option>
                  <option value={2.4}>2.4 m (Steep)</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateWorld((w) => {
                  const baseV = w.vehicles.find((v) => v.id === w.activeVehicleId) || w.vehicles[0];
                  const obs = createObstacleEntity(
                    newObstacleKind,
                    (baseV?.x || 0) + 26,
                    baseV?.z || 0,
                    undefined,
                    { heightM: rampHeightM }
                  );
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

          <div className="text-[11px] text-slate-400 bg-slate-950/60 p-2 rounded-lg flex items-center justify-between">
            <span>Collisions Recorded: <strong className="text-rose-400">{world.collisionCount}</strong></span>
            <span>Terrain Grip: <strong className="text-sky-400">{ENVIRONMENT_SURFACE_PROPERTIES[world.environment]?.frictionCoeff || 0.88} μ</strong></span>
          </div>
        </div>
      </div>

      {/* 4 Synchronized Live Telemetry Physics Charts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { key: 'distance', title: 'Position / Distance vs Time (m)', color: '#38bdf8' },
          {
            key: showSpeedMode === 'speed' ? 'speed' : 'velocity',
            title: showSpeedMode === 'speed' ? 'Speed |v| vs Time (m/s)' : 'Signed Velocity v vs Time (m/s)',
            color: '#10b981',
          },
          { key: 'acceleration', title: 'Acceleration a vs Time (m/s²)', color: '#f59e0b' },
          { key: 'netForce', title: 'Net Newtonian Force F_net (N)', color: '#a855f7' },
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
                  <Line
                    type="monotone"
                    dataKey={cfg.key}
                    stroke={cfg.color}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

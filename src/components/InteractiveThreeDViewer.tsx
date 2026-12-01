/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Interactive Three.js 3D WebGL Educational Scene Viewer
 * Renders structured educational 3D models with WebGL lighting, Orbit controls,
 * dynamic spatial label projections, exploded view, and part inspection.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Rotate3d,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Layers,
  Info,
  X,
  Play,
  Pause,
  Grid,
  Box,
  Eye,
  EyeOff,
  Camera,
  ListChecks,
  Check
} from 'lucide-react';

export interface Educational3DPart {
  id: string;
  shape:
    | 'box'
    | 'sphere'
    | 'cylinder'
    | 'cone'
    | 'pyramid'
    | 'triangular_prism'
    | 'hexagonal_prism'
    | 'capsule'
    | 'torus'
    | 'ring'
    | 'plane'
    | 'dodecahedron'
    | 'icosahedron'
    | 'tube'
    | 'helix';
  label: string;
  description?: string;
  position: [number, number, number];
  dimensions: [number, number, number];
  rotation?: [number, number, number];
  color: string;
  opacity?: number;
  wireframe?: boolean;
  glass?: boolean;
  emissive?: string;
}

export interface Educational3DConnection {
  fromId: string;
  toId: string;
  label?: string;
  color?: string;
}

export interface Educational3DScene {
  id: string;
  title: string;
  subtitle?: string;
  subject?: string;
  sceneType?: string;
  summary?: string;
  formulas?: string[];
  parts: Educational3DPart[];
  connections?: Educational3DConnection[];
  educationalNotes?: string[];
}

interface InteractiveThreeDViewerProps {
  scene: Educational3DScene;
  width?: number | string;
  height?: number | string;
  interactive?: boolean;
  autoSpinDefault?: boolean;
  initialHiddenPartIds?: string[];
  onSnapshot?: (dataUrl: string) => void;
  onUpdateOnBoard?: (payload: {
    snapshotDataUrl: string;
    scene3D: Educational3DScene;
    hiddenPartIds: string[];
    explode: number;
    showLabels: boolean;
  }) => void;
  onClose?: () => void;
  className?: string;
}

function disposeObjectResources(root: THREE.Object3D | null) {
  if (!root) return;
  root.traverse((obj: any) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m: any) => {
        if (!m) return;
        for (const key of Object.keys(m)) {
          const val = m[key];
          if (val && typeof val === 'object' && typeof val.dispose === 'function' && val.isTexture) {
            val.dispose();
          }
        }
        if (typeof m.dispose === 'function') m.dispose();
      });
    }
  });
}

export const InteractiveThreeDViewer: React.FC<InteractiveThreeDViewerProps> = ({
  scene,
  width = '100%',
  height = 440,
  interactive = true,
  autoSpinDefault = false,
  initialHiddenPartIds,
  onSnapshot,
  onUpdateOnBoard,
  onClose,
  className = ''
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const meshGroupRef = useRef<THREE.Group | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());

  // Interaction State
  const [isAutoSpin, setIsAutoSpin] = useState(autoSpinDefault);
  const [wireframeMode, setWireframeMode] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showPartsPanel, setShowPartsPanel] = useState(false);
  const [hiddenPartIds, setHiddenPartIds] = useState<string[]>(() => initialHiddenPartIds || []);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [labelPositions, setLabelPositions] = useState<{ id: string; label: string; x: number; y: number; visible: boolean }[]>([]);

  // Orbit / Interaction refs
  const isPointerDown = useRef(false);
  const pointerDownClient = useRef({ x: 0, y: 0 });
  const pointerMoved = useRef(false);
  const pointerStart = useRef({ x: 0, y: 0 });
  const rotationEuler = useRef({ x: 0.35, y: -0.55 });
  const cameraDistance = useRef(320);
  const panOffset = useRef({ x: 0, y: 0 });
  const isRightClick = useRef(false);
  const partMeshEntries = useRef<{ part: Educational3DPart; mesh: THREE.Mesh; basePos: THREE.Vector3 }[]>([]);
  const connectionEntries = useRef<{ fromId: string; toId: string; mesh: THREE.Mesh }[]>([]);
  const hiddenPartIdsRef = useRef<Set<string>>(new Set(initialHiddenPartIds || []));
  const selectedPartIdRef = useRef<string | null>(null);
  const isAutoSpinRef = useRef(isAutoSpin);
  const showLabelsRef = useRef(showLabels);

  useEffect(() => {
    setHiddenPartIds(initialHiddenPartIds || []);
  }, [scene?.id, initialHiddenPartIds]);

  useEffect(() => {
    const hiddenSet = new Set(hiddenPartIds);
    hiddenPartIdsRef.current = hiddenSet;
    partMeshEntries.current.forEach(({ part, mesh }) => {
      mesh.visible = !hiddenSet.has(part.id);
    });
    connectionEntries.current.forEach((conn) => {
      conn.mesh.visible = !hiddenSet.has(conn.fromId) && !hiddenSet.has(conn.toId);
    });
  }, [hiddenPartIds]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
    partMeshEntries.current.forEach(({ part, mesh }) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat) return;
      if (part.id === selectedPartId) {
        mat.emissive = new THREE.Color('#4f46e5');
        mat.emissiveIntensity = 0.48;
      } else {
        mat.emissive = part.emissive ? new THREE.Color(part.emissive) : new THREE.Color(0x000000);
        mat.emissiveIntensity = part.emissive ? 0.35 : 0;
      }
    });
  }, [selectedPartId]);

  useEffect(() => {
    isAutoSpinRef.current = isAutoSpin;
  }, [isAutoSpin]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  // Build the Three.js 3D Scene
  useEffect(() => {
    if (!mountRef.current) return;
    const container = mountRef.current;
    const initialWidth = container.clientWidth || 600;
    const initialHeight = container.clientHeight || 440;

    // 1. Create Scene & Camera
    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color('#090d16');
    threeScene.fog = new THREE.FogExp2('#090d16', 0.0014);
    sceneRef.current = threeScene;

    const camera = new THREE.PerspectiveCamera(45, initialWidth / Math.max(1, initialHeight), 1, 3000);
    camera.position.set(0, 35, cameraDistance.current);
    cameraRef.current = camera;

    // 2. Software GL detection & WebGL Renderer
    let isSoftwareGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (probeGl) {
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        const unmasked = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
        isSoftwareGl = /swiftshader|llvmpipe|softpipe|software/i.test(unmasked);
      }
    } catch {}

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
    } catch {
      renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
    }

    renderer.setSize(initialWidth, initialHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    container.appendChild(renderer.domElement);

    // PMREM studio environment for physically accurate PBR reflections
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envRenderTarget: THREE.WebGLRenderTarget | null = null;
    let roomEnv: RoomEnvironment | null = null;
    try {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      pmremGenerator.compileEquirectangularShader();
      roomEnv = new RoomEnvironment();
      envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      threeScene.environment = envRenderTarget.texture;
    } catch {}

    // 3. 3-Point Studio Lighting Setup
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    threeScene.add(ambientLight);

    const mainDirLight = new THREE.DirectionalLight(0xffffff, 1.9);
    mainDirLight.position.set(220, 380, 260);
    mainDirLight.castShadow = !isSoftwareGl;
    threeScene.add(mainDirLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    fillLight.position.set(-220, 120, -180);
    threeScene.add(fillLight);

    const rimLight = new THREE.PointLight(0xa855f7, 1.35, 900);
    rimLight.position.set(0, 180, -140);
    threeScene.add(rimLight);

    // 4. Floor Grid
    const grid = new THREE.GridHelper(450, 22, 0x334155, 0x1e293b);
    grid.position.y = -95;
    grid.visible = showGrid;
    gridHelperRef.current = grid;
    threeScene.add(grid);

    // 5. Mesh Group
    const meshGroup = new THREE.Group();
    meshGroupRef.current = meshGroup;
    threeScene.add(meshGroup);

    // Build Geometry and Part Meshes
    const rawParts = Array.isArray(scene?.parts) ? scene.parts : [];
    const partMap = new Map<string, { part: Educational3DPart; mesh: THREE.Mesh; basePos: THREE.Vector3 }>();
    const entries: { part: Educational3DPart; mesh: THREE.Mesh; basePos: THREE.Vector3 }[] = [];

    rawParts.forEach((part, idx) => {
      if (!part) return;
      const posX = Array.isArray(part.position) && typeof part.position[0] === 'number' ? part.position[0] : (idx - 1) * 55;
      const posY = Array.isArray(part.position) && typeof part.position[1] === 'number' ? part.position[1] : 0;
      const posZ = Array.isArray(part.position) && typeof part.position[2] === 'number' ? part.position[2] : 0;

      const dimW = Array.isArray(part.dimensions) && typeof part.dimensions[0] === 'number' ? Math.max(8, part.dimensions[0]) : 45;
      const dimH = Array.isArray(part.dimensions) && typeof part.dimensions[1] === 'number' ? Math.max(8, part.dimensions[1]) : 45;
      const dimD = Array.isArray(part.dimensions) && typeof part.dimensions[2] === 'number' ? Math.max(8, part.dimensions[2]) : 45;

      const hexColor = /^#[0-9a-fA-F]{6}$/.test(part.color || '') ? part.color : '#38bdf8';
      const opacity = typeof part.opacity === 'number' ? Math.max(0.2, Math.min(1, part.opacity)) : 0.92;

      let geometry: THREE.BufferGeometry;

      switch (part.shape) {
        case 'sphere':
          geometry = new THREE.SphereGeometry(dimW * 0.5, 32, 32);
          break;
        case 'cylinder':
          geometry = new THREE.CylinderGeometry(dimW * 0.5, dimW * 0.5, dimH, 32);
          break;
        case 'cone':
          geometry = new THREE.ConeGeometry(dimW * 0.5, dimH, 32);
          break;
        case 'pyramid':
          geometry = new THREE.ConeGeometry(dimW * 0.65, dimH, 4);
          geometry.rotateY(Math.PI / 4);
          break;
        case 'triangular_prism':
          geometry = new THREE.CylinderGeometry(dimW * 0.55, dimW * 0.55, dimH, 3);
          break;
        case 'hexagonal_prism':
          geometry = new THREE.CylinderGeometry(dimW * 0.55, dimW * 0.55, dimH, 6);
          break;
        case 'capsule':
          geometry = new THREE.CapsuleGeometry(dimW * 0.4, Math.max(10, dimH - dimW * 0.8), 16, 32);
          break;
        case 'dodecahedron':
          geometry = new THREE.DodecahedronGeometry(dimW * 0.55);
          break;
        case 'icosahedron':
          geometry = new THREE.IcosahedronGeometry(dimW * 0.55);
          break;
        case 'torus':
        case 'ring':
          geometry = new THREE.TorusGeometry(dimW * 0.5, Math.max(2.5, dimH * 0.1), 16, 64);
          break;
        case 'plane':
          geometry = new THREE.PlaneGeometry(dimW, dimD);
          geometry.rotateX(-Math.PI / 2);
          break;
        case 'helix':
        case 'tube': {
          const curvePts: THREE.Vector3[] = [];
          const turns = 2.5;
          const heightStep = dimH / (turns * 16);
          const rad = dimW * 0.45;
          for (let i = 0; i <= turns * 16; i++) {
            const angle = (i / 16) * Math.PI * 2;
            curvePts.push(new THREE.Vector3(Math.cos(angle) * rad, (i - turns * 8) * heightStep, Math.sin(angle) * rad));
          }
          const curve = new THREE.CatmullRomCurve3(curvePts);
          geometry = new THREE.TubeGeometry(curve, 64, Math.max(2.5, dimW * 0.08), 12, false);
          break;
        }
        case 'box':
        default:
          geometry = new THREE.BoxGeometry(dimW, dimH, dimD);
          break;
      }

      const isGlass = Boolean(part.glass);
      const isWire = wireframeMode || Boolean(part.wireframe);

      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(hexColor),
        roughness: isGlass ? 0.12 : 0.3,
        metalness: isGlass ? 0.08 : 0.22,
        transparent: isGlass || opacity < 1,
        opacity: isGlass ? Math.min(0.45, opacity) : opacity,
        wireframe: isWire,
        emissive: part.emissive ? new THREE.Color(part.emissive) : new THREE.Color(0x000000),
        emissiveIntensity: part.emissive ? 0.35 : 0
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      mesh.position.set(posX, posY, posZ);

      if (Array.isArray(part.rotation)) {
        mesh.rotation.x = ((part.rotation[0] || 0) * Math.PI) / 180;
        mesh.rotation.y = ((part.rotation[1] || 0) * Math.PI) / 180;
        mesh.rotation.z = ((part.rotation[2] || 0) * Math.PI) / 180;
      }

      if (
        part.shape === 'box' ||
        part.shape === 'pyramid' ||
        part.shape === 'triangular_prism' ||
        part.shape === 'hexagonal_prism' ||
        part.shape === 'dodecahedron'
      ) {
        const edges = new THREE.EdgesGeometry(geometry);
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 })
        );
        mesh.add(line);
      }

      mesh.userData = { partId: part.id || `part_${idx}`, part };
      mesh.visible = !hiddenPartIdsRef.current.has(part.id || `part_${idx}`);
      meshGroup.add(mesh);
      const entry = {
        part,
        mesh,
        basePos: new THREE.Vector3(posX, posY, posZ)
      };
      partMap.set(part.id || `part_${idx}`, entry);
      entries.push(entry);
    });

    partMeshEntries.current = entries;

    // 6. Connections
    const rawConns = Array.isArray(scene?.connections) ? scene.connections : [];
    const connList: { fromId: string; toId: string; mesh: THREE.Mesh }[] = [];
    rawConns.forEach((conn) => {
      if (!conn || !conn.fromId || !conn.toId) return;
      const fromObj = partMap.get(conn.fromId);
      const toObj = partMap.get(conn.toId);
      if (!fromObj || !toObj) return;

      const p1 = fromObj.basePos;
      const p2 = toObj.basePos;
      const dist = p1.distanceTo(p2);
      if (dist < 1) return;

      const cylGeo = new THREE.CylinderGeometry(2.5, 2.5, dist, 12);
      const connMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(conn.color || '#38bdf8'),
        roughness: 0.3,
        emissive: new THREE.Color(conn.color || '#38bdf8'),
        emissiveIntensity: 0.25
      });

      const cyl = new THREE.Mesh(cylGeo, connMat);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      cyl.position.copy(mid);

      const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
      const axis = new THREE.Vector3(0, 1, 0);
      cyl.quaternion.setFromUnitVectors(axis, dir);
      cyl.visible = !hiddenPartIdsRef.current.has(conn.fromId) && !hiddenPartIdsRef.current.has(conn.toId);

      meshGroup.add(cyl);
      connList.push({ fromId: conn.fromId, toId: conn.toId, mesh: cyl });
    });
    connectionEntries.current = connList;

    // 7. Render Loop & Dynamic Label Projection
    let lastTime = performance.now();

    const animate = (time: number) => {
      animFrameRef.current = requestAnimationFrame(animate);
      const delta = Math.min(0.1, (time - lastTime) / 1000);
      lastTime = time;

      if (isAutoSpinRef.current && !isPointerDown.current) {
        rotationEuler.current.y += delta * 0.45;
      }

      meshGroup.rotation.x = rotationEuler.current.x;
      meshGroup.rotation.y = rotationEuler.current.y;
      camera.position.x = panOffset.current.x;
      camera.position.y = 35 + panOffset.current.y;
      camera.position.z = cameraDistance.current;

      renderer.render(threeScene, camera);

      if (showLabelsRef.current && container && camera) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const projected: { id: string; label: string; x: number; y: number; visible: boolean }[] = [];

        partMeshEntries.current.forEach((entry) => {
          if (!entry.mesh.visible) return;
          const worldPos = new THREE.Vector3();
          entry.mesh.getWorldPosition(worldPos);
          worldPos.y += 18;

          const screenVec = worldPos.clone().project(camera);
          const isVisible = screenVec.z < 1;
          const x = (screenVec.x * 0.5 + 0.5) * w;
          const y = (-(screenVec.y * 0.5) + 0.5) * h;

          projected.push({
            id: entry.part.id,
            label: entry.part.label,
            x: Math.round(x),
            y: Math.round(y),
            visible: isVisible && x > 20 && x < w - 20 && y > 20 && y < h - 20
          });
        });

        setLabelPositions(projected);
      } else {
        setLabelPositions([]);
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);

    // Resize Observer
    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      resizeObserver.disconnect();
      disposeObjectResources(threeScene);
      if (envRenderTarget) envRenderTarget.dispose();
      if (roomEnv && typeof (roomEnv as any).dispose === 'function') (roomEnv as any).dispose();
      if (pmremGenerator) pmremGenerator.dispose();
      if (renderer) {
        renderer.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, [scene, wireframeMode]);

  // Update Explode Factor
  useEffect(() => {
    partMeshEntries.current.forEach((entry) => {
      const orig = entry.basePos;
      const dir = orig.clone().normalize();
      if (dir.length() < 0.01) dir.set(0, 1, 0);

      const offsetDist = explodeFactor * 45;
      entry.mesh.position.set(
        orig.x + dir.x * offsetDist,
        orig.y + dir.y * offsetDist,
        orig.z + dir.z * offsetDist
      );
    });
  }, [explodeFactor]);

  // Update Grid Visibility
  useEffect(() => {
    if (gridHelperRef.current) {
      gridHelperRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // Pointer Interaction & 3D Mesh Raycasting
  const handlePointerDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    isPointerDown.current = true;
    pointerMoved.current = false;
    pointerDownClient.current = { x: e.clientX, y: e.clientY };
    isRightClick.current = e.button === 2;
    pointerStart.current = { x: e.clientX, y: e.clientY };
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isPointerDown.current || !interactive) return;
    const totalMove = Math.hypot(e.clientX - pointerDownClient.current.x, e.clientY - pointerDownClient.current.y);
    if (totalMove > 5) pointerMoved.current = true;

    const dx = e.clientX - pointerStart.current.x;
    const dy = e.clientY - pointerStart.current.y;
    pointerStart.current = { x: e.clientX, y: e.clientY };

    if (isRightClick.current || e.shiftKey) {
      panOffset.current.x -= dx * 0.35;
      panOffset.current.y += dy * 0.35;
    } else {
      rotationEuler.current.y += dx * 0.008;
      rotationEuler.current.x = Math.max(-1.4, Math.min(1.4, rotationEuler.current.x + dy * 0.008));
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const wasClick = isPointerDown.current && !pointerMoved.current && !isRightClick.current;
    isPointerDown.current = false;
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}

    if (wasClick && interactive && mountRef.current && cameraRef.current) {
      const rect = mountRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycasterRef.current.setFromCamera(ndc, cameraRef.current);
        const meshes = partMeshEntries.current.filter((entry) => entry.mesh.visible).map((entry) => entry.mesh);
        const hits = raycasterRef.current.intersectObjects(meshes, false);
        if (hits.length > 0) {
          const hitPartId = String(hits[0].object?.userData?.partId || '');
          if (hitPartId) {
            setSelectedPartId((prev) => (prev === hitPartId ? null : hitPartId));
          }
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!interactive) return;
    e.preventDefault();
    const zoomDelta = e.deltaY * 0.28;
    cameraDistance.current = Math.max(120, Math.min(650, cameraDistance.current + zoomDelta));
  };

  const handleResetCamera = () => {
    rotationEuler.current = { x: 0.35, y: -0.55 };
    cameraDistance.current = 320;
    panOffset.current = { x: 0, y: 0 };
    setExplodeFactor(0);
    setSelectedPartId(null);
  };

  const handleTakeSnapshot = () => {
    if (!rendererRef.current) return;
    const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
    onSnapshot?.(dataUrl);
  };

  const handleUpdateBoard = () => {
    if (!rendererRef.current || !onUpdateOnBoard) return;
    if (sceneRef.current && cameraRef.current) {
      rendererRef.current.render(sceneRef.current, cameraRef.current);
    }
    const snapshotDataUrl = rendererRef.current.domElement.toDataURL('image/png');
    onUpdateOnBoard({
      snapshotDataUrl,
      scene3D: scene,
      hiddenPartIds,
      explode: explodeFactor,
      showLabels
    });
  };

  const togglePartVisibility = (partId: string) => {
    setHiddenPartIds((prev) =>
      prev.includes(partId) ? prev.filter((id) => id !== partId) : [...prev, partId]
    );
  };

  const selectedPart = scene.parts.find((p) => p.id === selectedPartId);

  return (
    <div
      className={`relative flex flex-col bg-slate-950 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden font-sans select-none ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : ''
      } ${className}`}
      style={{ width, height: isFullscreen ? '100vh' : height }}
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800 z-10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0">
            <Rotate3d className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-100 truncate flex items-center gap-2">
              {scene.title || 'Interactive 3D Model'}
              {scene.subject && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-medium border border-slate-700">
                  {scene.subject}
                </span>
              )}
            </h3>
            {scene.subtitle && (
              <p className="text-[11px] text-slate-400 truncate">{scene.subtitle}</p>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setIsAutoSpin(!isAutoSpin)}
            title={isAutoSpin ? 'Pause auto-rotation' : 'Start auto-rotation'}
            className={`p-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isAutoSpin
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {isAutoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => setShowLabels(!showLabels)}
            title="Toggle part labels"
            className={`p-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              showLabels
                ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setWireframeMode(!wireframeMode)}
            title="Toggle wireframe rendering"
            className={`p-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              wireframeMode
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setShowGrid(!showGrid)}
            title="Toggle reference floor grid"
            className={`p-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              showGrid
                ? 'bg-slate-700 text-slate-200'
                : 'bg-slate-800 text-slate-500 hover:bg-slate-700'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleResetCamera}
            title="Reset 3D camera position"
            className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleTakeSnapshot}
            title="Export snapshot image"
            className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setShowPartsPanel(!showPartsPanel)}
            title="Show/Hide 3D Parts & Layers"
            className={`p-2 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1 ${
              showPartsPanel
                ? 'bg-indigo-600 text-white border border-indigo-400'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[11px]">Parts ({scene.parts.length})</span>
          </button>

          {onUpdateOnBoard && (
            <button
              onClick={handleUpdateBoard}
              title="Update snapshot and 3D scene on whiteboard"
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Update on Board</span>
            </button>
          )}

          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {onClose && (
            <button
              onClick={onClose}
              title="Close 3D Viewer"
              className="p-2 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main 3D Canvas Area */}
      <div className="relative flex-1 flex w-full h-full overflow-hidden">
        <div
          ref={mountRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          className="relative flex-1 w-full h-full cursor-grab active:cursor-grabbing touch-none overflow-hidden"
        >
          {/* Spatial 3D Pin Labels Overlay (no backdrop-blur over WebGL) */}
          {showLabels && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              {labelPositions.map((pos) => {
                if (!pos.visible) return null;
                const isSelected = pos.id === selectedPartId;
                return (
                  <div
                    key={pos.id}
                    style={{
                      transform: `translate(${pos.x}px, ${pos.y}px) translate(-50%, -100%)`
                    }}
                    className="absolute pointer-events-auto cursor-pointer"
                    onClick={() => setSelectedPartId(isSelected ? null : pos.id)}
                  >
                    <div
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide shadow-lg transition-all border ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-400 scale-105 ring-2 ring-indigo-400/50'
                          : 'bg-slate-900/95 text-slate-200 border-slate-700 hover:bg-slate-800 hover:border-indigo-500'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-300' : 'bg-indigo-400'}`}
                      />
                      <span>{pos.label}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Collapsible Per-Part Visibility & Layer Inspector Panel */}
        {showPartsPanel && (
          <div className="w-60 shrink-0 bg-slate-900 border-l border-slate-800 flex flex-col z-20">
            <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Parts & Layers
              </span>
              {hiddenPartIds.length > 0 && (
                <button
                  onClick={() => setHiddenPartIds([])}
                  className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                >
                  Show All ({hiddenPartIds.length} hidden)
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {scene.parts.map((part) => {
                const isHidden = hiddenPartIds.includes(part.id);
                const isSelected = selectedPartId === part.id;
                return (
                  <div
                    key={part.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-xs transition-colors ${
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500/60 text-white'
                        : 'bg-slate-800/70 border-slate-800 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <button
                      onClick={() => setSelectedPartId(isSelected ? null : part.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                        style={{ backgroundColor: part.color, opacity: isHidden ? 0.35 : 1 }}
                      />
                      <span className={`truncate text-[11px] font-medium ${isHidden ? 'line-through text-slate-500' : ''}`}>
                        {part.label}
                      </span>
                    </button>
                    <button
                      onClick={() => togglePartVisibility(part.id)}
                      title={isHidden ? 'Show part' : 'Hide part'}
                      className={`p-1 rounded transition-colors cursor-pointer shrink-0 ${
                        isHidden ? 'text-slate-500 hover:text-slate-200' : 'text-emerald-400 hover:bg-slate-700'
                      }`}
                    >
                      {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Exploded View & Zoom Floating Toolbar (solid background, no backdrop-blur over WebGL) */}
      <div className="absolute bottom-14 left-4 flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-900/95 border border-slate-800 shadow-xl z-20">
        <div className="flex items-center gap-2">
          <Layers className="w-3.5 h-3.5 text-indigo-400" />
          <span className="text-[11px] font-medium text-slate-300">Explode:</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={explodeFactor}
            onChange={(e) => setExplodeFactor(parseFloat(e.target.value))}
            className="w-20 accent-indigo-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
          />
          <span className="text-[10px] font-mono tabular-nums text-slate-400 w-7">
            {Math.round(explodeFactor * 100)}%
          </span>
        </div>

        <div className="h-4 w-px bg-slate-800" />

        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              cameraDistance.current = Math.max(120, cameraDistance.current - 40);
            }}
            title="Zoom in"
            className="p-1.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <button
            onClick={() => {
              cameraDistance.current = Math.min(650, cameraDistance.current + 40);
            }}
            title="Zoom out"
            className="p-1.5 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Part Inspector / Educational Notes Bottom Drawer */}
      <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 z-10 shrink-0">
        {selectedPart ? (
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: selectedPart.color }} />
                <h4 className="text-xs font-bold text-slate-100 truncate">{selectedPart.label}</h4>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase font-mono">
                  {selectedPart.shape}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedPart.description || 'Interactive anatomical / physical 3D sub-component.'}
              </p>
            </div>
            <button
              onClick={() => setSelectedPartId(null)}
              className="text-xs text-slate-400 hover:text-slate-200 underline shrink-0 cursor-pointer"
            >
              Deselect
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex items-center gap-2 truncate">
              <Info className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">
                {scene.summary || 'Click any 3D mesh or label to inspect structural details. Drag to orbit, wheel to zoom.'}
              </span>
            </div>
            {scene.formulas && scene.formulas.length > 0 && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-950/60 text-indigo-300 border border-indigo-800/60 font-mono shrink-0">
                {scene.formulas[0]}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

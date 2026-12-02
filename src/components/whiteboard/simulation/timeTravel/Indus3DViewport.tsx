/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Free camera viewport. Zoom and pan anywhere in the site.
 * Time of day changes light and walker speed. Scene is not rebuilt on zoom.
 */

import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import type { HistoricalSettlement, IndusPeriodId, ObservationPoint, TimeOfDayMode } from '../../../../lib/simulations/timeTravel/types';
import { buildIndusSettlementScene, stepWalkers, type BuiltSettlementScene } from './indus3DSceneBuilder';

export interface Indus3DViewportHandle {
  captureSnapshot: () => string | null;
  focusPosition: (camPos: [number, number, number], targetPos: [number, number, number]) => void;
}

interface Props {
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

const LIGHTS: Record<TimeOfDayMode, { sky: string; sun: [number, number, number]; color: string; intensity: number }> = {
  morning: { sky: '#fde7c7', sun: [20, 12, 10], color: '#ffd7a3', intensity: 1.6 },
  afternoon: { sky: '#cfe8f8', sun: [6, 28, 8], color: '#fff6e0', intensity: 2.1 },
  evening: { sky: '#1e293b', sun: [-16, 6, 8], color: '#fb923c', intensity: 0.7 },
};

export const Indus3DViewport = forwardRef<Indus3DViewportHandle, Props>(function Indus3DViewport(props, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const builtRef = useRef<BuiltSettlementScene | null>(null);
  const targetRef = useRef(new THREE.Vector3(0, 1, 0));
  const keys = useRef<Record<string, boolean>>({});

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => rendererRef.current?.domElement.toDataURL('image/png') || null,
    focusPosition: (cam, target) => {
      cameraRef.current?.position.set(cam[0], cam[1], cam[2]);
      targetRef.current.set(target[0], target[1], target[2]);
    },
  }));

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(wrap.clientWidth, wrap.clientHeight);
    renderer.shadowMap.enabled = true;
    wrap.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const camera = new THREE.PerspectiveCamera(55, wrap.clientWidth / Math.max(1, wrap.clientHeight), 0.1, 300);
    camera.position.set(18, 14, 18);
    cameraRef.current = camera;

    const sun = new THREE.DirectionalLight('#fff', 1.8);
    sun.position.set(12, 20, 8);
    sun.castShadow = true;
    scene.add(sun);
    scene.add(new THREE.HemisphereLight('#e0f2fe', '#a16207', 0.7));
    scene.add(new THREE.AmbientLight('#fff', 0.25));

    const built = buildIndusSettlementScene(props.settlement, props.period, props.timeOfDay);
    builtRef.current = built;
    scene.add(built.root);

    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let last = performance.now();
    let frame = 0;

    const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; lastY = e.clientY; };
    const onUp = () => { dragging = false; };
    const onMove = (e: PointerEvent) => {
      if (!dragging || !cameraRef.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (e.shiftKey || e.button === 2) {
        camera.position.x -= dx * 0.04;
        camera.position.z -= dy * 0.04;
        targetRef.current.x -= dx * 0.04;
        targetRef.current.z -= dy * 0.04;
      } else {
        const offset = camera.position.clone().sub(targetRef.current);
        const sph = new THREE.Spherical().setFromVector3(offset);
        sph.theta -= dx * 0.005;
        sph.phi = Math.max(0.2, Math.min(1.3, sph.phi + dy * 0.005));
        offset.setFromSpherical(sph);
        camera.position.copy(targetRef.current).add(offset);
      }
      props.onUserOrbitChanged?.();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const offset = camera.position.clone().sub(targetRef.current);
      const next = offset.length() + e.deltaY * 0.02;
      offset.setLength(Math.max(2, Math.min(140, next)));
      camera.position.copy(targetRef.current).add(offset);
    };
    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(mouse, camera);
      const hits = ray.intersectObjects(built.root.children, true);
      const hit = hits.find((h) => h.object.userData?.targetId);
      if (!hit) return;
      if (hit.object.userData.targetKind === 'character') props.onSelectCharacter(hit.object.userData.targetId);
      else props.onSelectObject(hit.object.userData.targetId);
    };
    const onKey = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = e.type === 'keydown'; };

    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const cam = cameraRef.current;
      if (cam) {
        const f = new THREE.Vector3();
        cam.getWorldDirection(f);
        f.y = 0;
        f.normalize();
        const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
        const move = new THREE.Vector3();
        if (keys.current['w']) move.add(f);
        if (keys.current['s']) move.sub(f);
        if (keys.current['a']) move.sub(r);
        if (keys.current['d']) move.add(r);
        if (move.lengthSq() > 0) {
          move.normalize().multiplyScalar(8 * dt);
          cam.position.add(move);
          targetRef.current.add(move);
        }
        cam.lookAt(targetRef.current);
      }
      if (builtRef.current) stepWalkers(builtRef.current.walkers, dt);
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(loop);

    const ro = new ResizeObserver(() => {
      if (!wrapRef.current || !cameraRef.current) return;
      const w = wrapRef.current.clientWidth;
      const h = wrapRef.current.clientHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(wrap);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      built.dispose();
      renderer.dispose();
      wrap.removeChild(renderer.domElement);
    };
  }, [props.settlement.id]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const light = LIGHTS[props.timeOfDay];
    scene.background = new THREE.Color(light.sky);
    scene.fog = new THREE.Fog(light.sky, 30, 90);
    const sun = scene.children.find((c) => c instanceof THREE.DirectionalLight) as THREE.DirectionalLight | undefined;
    if (sun) {
      sun.position.set(...light.sun);
      sun.color.set(light.color);
      sun.intensity = light.intensity;
    }
    if (builtRef.current) {
      scene.remove(builtRef.current.root);
      builtRef.current.dispose();
    }
    const next = buildIndusSettlementScene(props.settlement, props.period, props.timeOfDay);
    builtRef.current = next;
    scene.add(next.root);
  }, [props.timeOfDay, props.period, props.settlement.id]);

  return <div ref={wrapRef} className="w-full h-full min-h-[420px] rounded-2xl overflow-hidden bg-slate-950" />;
});

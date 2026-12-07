/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Three.js 3D Driving Simulator for Vehicle Motion & Dynamics
 * - Vertical two-button Forward (▲) / Reverse (▼) mobile driving rocker (zero analog circular joystick)
 * - Separate rotational Left/Right steering controls (no lateral strafing)
 * - Calibrated local GLB vehicle & locomotive+coach assets (+Z local forward)
 * - 6 genuinely distinct 3D environments (Test Track, Racing Circuit, Urban Grid, Mountain Switchbacks, Railway Corridor, Off-road Trail)
 * - Synchronized heading, vectors, wheels, terrain/ramp elevation, and 4 live Recharts graphs
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Car,
  Compass,
  Moon,
  OctagonAlert,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Train,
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
  type ObstacleEntity,
  type VehicleEntity,
  ENVIRONMENT_SURFACE_PROPERTIES,
  ROAD_SURFACE_PROPERTIES,
  RACING_HALF_STRAIGHT,
  RACING_TURN_RADIUS,
  getVehicleForwardXZ,
  getVehicleRightXZ,
  getMountainRoadCenterZ,
  getMountainTerrainElevation,
  getOffroadTrailCenterZ,
  getOffroadTerrainElevation,
  createVehicleEntity,
  createObstacleEntity,
} from '../../../lib/simulations/engines/vehicleDynamicsEngine';
import {
  loadCalibratedVehicleRig,
  type CalibratedVehicleRig,
} from '../../../lib/simulations/vehicleAssetLoader';
import type { SimulationEnvironmentId } from '../../../lib/simulations/types';
import { Mobile3DScrollOverlay, useMobile3DScrollStrip } from './Mobile3DScrollOverlay';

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

const NO_CALLOUT_CONTROL_STYLE: React.CSSProperties = {
  touchAction: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
  WebkitTouchCallout: 'none',
};

interface VisualVehicleEntry {
  group: THREE.Group;
  rig: CalibratedVehicleRig | null;
  coaches: CalibratedVehicleRig[];
  loading: boolean;
  kind: VehicleKind;
}

function buildDistinctEnvironmentGeometry(
  envType: SimulationEnvironmentId,
  dayMode: boolean
): THREE.Group {
  const envGroup = new THREE.Group();

  if (envType === 'racing_track') {
    // Grass infield & surround
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 260),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.96 })
    );
    grass.rotateX(-Math.PI / 2);
    grass.position.y = -0.04;
    grass.receiveShadow = true;
    envGroup.add(grass);

    // Closed Oval Asphalt Circuit (2 straights + 2 semicircles)
    const tarmacMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78 });
    const innerR = RACING_TURN_RADIUS - 7;
    const outerR = RACING_TURN_RADIUS + 7;
    const shape = new THREE.Shape();
    shape.absarc(RACING_HALF_STRAIGHT, 0, outerR, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-RACING_HALF_STRAIGHT, outerR);
    shape.absarc(-RACING_HALF_STRAIGHT, 0, outerR, Math.PI / 2, (Math.PI * 3) / 2, false);
    shape.closePath();

    const hole = new THREE.Path();
    hole.absarc(RACING_HALF_STRAIGHT, 0, innerR, -Math.PI / 2, Math.PI / 2, false);
    hole.lineTo(-RACING_HALF_STRAIGHT, innerR);
    hole.absarc(-RACING_HALF_STRAIGHT, 0, innerR, Math.PI / 2, (Math.PI * 3) / 2, false);
    hole.closePath();
    shape.holes.push(hole);

    const trackGeo = new THREE.ShapeGeometry(shape, 48);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMesh = new THREE.Mesh(trackGeo, tarmacMat);
    trackMesh.position.y = 0.01;
    trackMesh.receiveShadow = true;
    envGroup.add(trackMesh);

    // Alternating red/white apex curbs along straights and hairpins
    const curbRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 });
    const curbWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
    for (let x = -RACING_HALF_STRAIGHT; x < RACING_HALF_STRAIGHT; x += 6) {
      const mat = Math.floor((x + 100) / 6) % 2 === 0 ? curbRed : curbWhite;
      [RACING_TURN_RADIUS + 7.2, RACING_TURN_RADIUS - 7.2, -RACING_TURN_RADIUS + 7.2, -RACING_TURN_RADIUS - 7.2].forEach((cz) => {
        const block = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.1, 0.75), mat);
        block.position.set(x + 3, 0.05, cz);
        envGroup.add(block);
      });
    }
    for (let a = 0; a < 24; a++) {
      const ang = -Math.PI / 2 + (a / 24) * Math.PI;
      const mat = a % 2 === 0 ? curbRed : curbWhite;
      [1, -1].forEach((side) => {
        const cx = side * (RACING_HALF_STRAIGHT + Math.cos(ang) * (outerR + 0.4));
        const cz = Math.sin(ang) * (outerR + 0.4);
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 3.8), mat);
        curb.position.set(cx, 0.06, cz);
        curb.rotation.y = side > 0 ? -ang : ang;
        envGroup.add(curb);
      });
    }

    // Start/Finish Gantry Arch & Grandstands
    const gantryMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.35 });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7.5, 0.9), gantryMat);
    postL.position.set(-15, 3.75, RACING_TURN_RADIUS - 8);
    const postR = postL.clone();
    postR.position.set(-15, 3.75, RACING_TURN_RADIUS + 8);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 17.5), new THREE.MeshStandardMaterial({ color: '#ef4444' }));
    beam.position.set(-15, 7.2, RACING_TURN_RADIUS);
    envGroup.add(postL, postR, beam);

    // Grandstand seating on main straight
    for (let tier = 0; tier < 4; tier++) {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(46, 0.8, 2.0),
        new THREE.MeshStandardMaterial({ color: tier % 2 === 0 ? '#334155' : '#475569' })
      );
      stand.position.set(5, 0.6 + tier * 0.9, RACING_TURN_RADIUS + 13 + tier * 1.8);
      envGroup.add(stand);
    }

    return envGroup;
  }

  if (envType === 'urban_road') {
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 220),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 })
    );
    baseGround.rotateX(-Math.PI / 2);
    baseGround.position.y = -0.02;
    envGroup.add(baseGround);

    // Main East-West Avenue
    const mainRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 15),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78 })
    );
    mainRoad.rotateX(-Math.PI / 2);
    mainRoad.position.y = 0.01;
    envGroup.add(mainRoad);

    // Intersecting North-South Cross Streets at x = -60 and x = +60
    [-60, 60].forEach((cx) => {
      const cross = new THREE.Mesh(
        new THREE.PlaneGeometry(13, 140),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78 })
      );
      cross.rotateX(-Math.PI / 2);
      cross.position.set(cx, 0.015, 0);
      envGroup.add(cross);

      // Zebra Crosswalks
      for (let z = -5.5; z <= 5.5; z += 1.6) {
        const stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(2.4, 0.7),
          new THREE.MeshStandardMaterial({ color: '#f8fafc' })
        );
        stripe.rotateX(-Math.PI / 2);
        stripe.position.set(cx - 8.2, 0.03, z);
        envGroup.add(stripe);
      }

      // Traffic signal gantry
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 6.2, 10),
        new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.7 })
      );
      pole.position.set(cx - 7.8, 3.1, 8.2);
      const sigLamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 1.5 })
      );
      sigLamp.position.set(cx - 7.8, 5.4, 6.4);
      envGroup.add(pole, sigLamp);
    });

    // Yellow Double Center Lines & Sidewalks
    [-0.18, 0.18].forEach((lz) => {
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(340, 0.15),
        new THREE.MeshStandardMaterial({ color: '#f59e0b' })
      );
      line.rotateX(-Math.PI / 2);
      line.position.set(0, 0.025, lz);
      envGroup.add(line);
    });

    // City Blocks with Raised Sidewalks, Buildings & Streetlights
    const blockStarts = [-110, -45, -10, 24, 76, 112, 148];
    blockStarts.forEach((bx, idx) => {
      [-1, 1].forEach((side) => {
        const sw = new THREE.Mesh(
          new THREE.BoxGeometry(28, 0.28, 12),
          new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 })
        );
        sw.position.set(bx, 0.14, side * 14);
        envGroup.add(sw);

        const bH = 10 + ((idx * 5 + (side > 0 ? 3 : 7)) % 18);
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(22, bH, 10),
          new THREE.MeshStandardMaterial({
            color: idx % 2 === 0 ? '#1e293b' : '#334155',
            roughness: 0.45,
            metalness: 0.2,
          })
        );
        bldg.position.set(bx, 0.28 + bH * 0.5, side * 18.5);
        envGroup.add(bldg);

        // Glowing window bands
        const winBand = new THREE.Mesh(
          new THREE.BoxGeometry(22.15, bH * 0.72, 10.15),
          new THREE.MeshStandardMaterial({
            color: '#0f172a',
            emissive: dayMode ? '#38bdf8' : '#fde047',
            emissiveIntensity: dayMode ? 0.18 : 0.45,
            roughness: 0.15,
          })
        );
        winBand.position.copy(bldg.position);
        envGroup.add(winBand);

        // Streetlight pole
        const lp = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.12, 5.2, 8),
          new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8 })
        );
        lp.position.set(bx - 10, 2.6, side * 8.6);
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 8),
          new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fef08a', emissiveIntensity: 1.6 })
        );
        bulb.position.set(bx - 10, 5.2, side * 7.8);
        envGroup.add(lp, bulb);
      });
    });

    return envGroup;
  }

  if (envType === 'mountain_road') {
    // Displaced Alpine Terrain Mesh directly matching physics elevation y(x, z)
    const segX = 100;
    const segZ = 34;
    const geo = new THREE.PlaneGeometry(320, 120, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(105, 0, 0);
    const posAttr = geo.attributes.position;
    const colors: number[] = [];
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = getMountainTerrainElevation(x, z);
      posAttr.setY(i, y);

      const onRoad = Math.abs(z - getMountainRoadCenterZ(x)) <= 5.8;
      if (onRoad) {
        colors.push(0.16, 0.17, 0.20); // Mountain asphalt
      } else if (y > 6.5) {
        colors.push(0.55, 0.58, 0.62); // High stone ridge
      } else {
        colors.push(0.10, 0.28, 0.17); // Pine slope
      }
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
    );
    terrain.receiveShadow = true;
    envGroup.add(terrain);

    // Wooden Guardrail Posts & Alpine Pines along winding road
    const postMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.9 });
    for (let x = -35; x <= 245; x += 9) {
      const cz = getMountainRoadCenterZ(x);
      const ry = getMountainTerrainElevation(x, cz);
      [-5.9, 5.9].forEach((offset) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 0.28), postMat);
        post.position.set(x, ry + 0.48, cz + offset);
        envGroup.add(post);
      });

      const treeZ = cz + (Math.abs(x) % 18 === 0 ? 14 : -14);
      const treeY = getMountainTerrainElevation(x, treeZ);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.4, 7.2, 7), leafMat);
      crown.position.set(x, treeY + 4.4, treeZ);
      envGroup.add(crown);
    }

    return envGroup;
  }

  if (envType === 'offroad_env') {
    // Undulating Dirt & Mud Highlands Mesh directly matching physics elevation
    const geo = new THREE.PlaneGeometry(310, 100, 96, 32);
    geo.rotateX(-Math.PI / 2);
    geo.translate(95, 0, 0);
    const posAttr = geo.attributes.position;
    const colors: number[] = [];
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = getOffroadTerrainElevation(x, z);
      posAttr.setY(i, y);

      const onTrail = Math.abs(z - getOffroadTrailCenterZ(x)) <= 6.2;
      if (onTrail) {
        colors.push(0.45, 0.24, 0.11); // Packed dirt trail
      } else {
        colors.push(0.18, 0.34, 0.12); // Brush & grass
      }
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 })
    );
    terrain.receiveShadow = true;
    envGroup.add(terrain);

    // Rocks, Trees & Trail Boundary Markers
    const rockMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.95 });
    const bushMat = new THREE.MeshStandardMaterial({ color: '#3f6212', roughness: 0.92 });
    for (let x = -30; x <= 220; x += 12) {
      const tz = getOffroadTrailCenterZ(x);
      const rockZ = tz + (x % 24 === 0 ? 11 : -11);
      const ry = getOffroadTerrainElevation(x, rockZ);
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9, 1), rockMat);
      boulder.position.set(x, ry + 0.9, rockZ);
      envGroup.add(boulder);

      const bush = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.2, 7), bushMat);
      bush.position.set(x + 5, getOffroadTerrainElevation(x + 5, tz - 13) + 2.0, tz - 13);
      envGroup.add(bush);
    }

    return envGroup;
  }

  if (envType === 'railway_env') {
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 180),
      new THREE.MeshStandardMaterial({ color: '#14331d', roughness: 0.96 })
    );
    grass.rotateX(-Math.PI / 2);
    grass.position.set(30, -0.05, 0);
    envGroup.add(grass);

    // Crushed stone ballast embankment (-170m to +230m)
    const ballast = new THREE.Mesh(
      new THREE.BoxGeometry(400, 0.18, 7.6),
      new THREE.MeshStandardMaterial({ color: '#3f3f46', roughness: 0.95 })
    );
    ballast.position.set(30, 0.04, 0);
    envGroup.add(ballast);

    // Dual Standard-Gauge Steel Rails (1.435m spacing)
    [-0.72, 0.72].forEach((rz) => {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(400, 0.16, 0.11),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.22 })
      );
      rail.position.set(30, 0.17, rz);
      envGroup.add(rail);
    });

    // Wooden Sleepers / Ties
    const sleeperMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.92 });
    for (let x = -165; x <= 225; x += 1.6) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 2.7), sleeperMat);
      tie.position.set(x, 0.12, 0);
      envGroup.add(tie);
    }

    // Station Platform + Canopy at x = -15..+25
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(42, 1.05, 5.4),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.75 })
    );
    platform.position.set(5, 0.52, -5.2);
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.25, 4.8),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', metalness: 0.4, roughness: 0.35 })
    );
    canopy.position.set(5, 4.3, -5.2);
    envGroup.add(platform, canopy);

    // Overhead Catenary Masts, Contact Wire & Track Signals
    const mastMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.75 });
    for (let x = -150; x <= 210; x += 30) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.4, 8), mastMat);
      mast.position.set(x, 3.2, 3.6);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 4.2), mastMat);
      arm.position.set(x, 6.0, 1.5);
      envGroup.add(mast, arm);
    }
    const wire = new THREE.Mesh(
      new THREE.BoxGeometry(380, 0.04, 0.04),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.4 })
    );
    wire.position.set(30, 5.85, 0);
    envGroup.add(wire);

    return envGroup;
  }

  // Straight Proving Ground & Skid Test Track ('straight_road' / 'test_track' / 'open_test')
  const infield = new THREE.Mesh(
    new THREE.PlaneGeometry(460, 160),
    new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.95 })
  );
  infield.rotateX(-Math.PI / 2);
  infield.position.set(90, -0.04, 0);
  envGroup.add(infield);

  const asphaltRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(440, 16),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 })
  );
  asphaltRoad.rotateX(-Math.PI / 2);
  asphaltRoad.position.set(90, 0.01, 0);
  envGroup.add(asphaltRoad);

  // Visible Wet Skid Pad (x = 42..72)
  const wetPad = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 11),
    new THREE.MeshStandardMaterial({ color: '#0c4a6e', roughness: 0.08, metalness: 0.55 })
  );
  wetPad.rotateX(-Math.PI / 2);
  wetPad.position.set(57, 0.025, 0);
  envGroup.add(wetPad);

  // Visible Loose Gravel Braking Strip (x = 80..102, z = 2.2..7.5)
  const gravelStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 5.3),
    new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.98 })
  );
  gravelStrip.rotateX(-Math.PI / 2);
  gravelStrip.position.set(91, 0.03, 4.85);
  envGroup.add(gravelStrip);

  // Calibrated Distance Measurement Markers every 25m
  for (let x = -50; x <= 250; x += 25) {
    const markerLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.45, 16),
      new THREE.MeshStandardMaterial({ color: x % 50 === 0 ? '#f59e0b' : '#cbd5e1' })
    );
    markerLine.rotateX(-Math.PI / 2);
    markerLine.position.set(x, 0.035, 0);
    envGroup.add(markerLine);

    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 2.2, 0.4),
      new THREE.MeshStandardMaterial({ color: '#f59e0b' })
    );
    pillar.position.set(x, 1.1, -9.2);
    envGroup.add(pillar);
  }

  return envGroup;
}

function buildObstacleMesh(obs: ObstacleEntity): THREE.Object3D {
  let geo: THREE.BufferGeometry;
  if (obs.kind === 'cone') {
    geo = new THREE.ConeGeometry(obs.widthM * 0.5, obs.heightM, 16);
  } else if (obs.kind === 'ramp') {
    const shape = new THREE.Shape();
    const halfW = obs.widthM * 0.5;
    if (obs.doubleSidedRamp) {
      shape.moveTo(-halfW, 0);
      shape.lineTo(-halfW + obs.widthM * 0.42, obs.heightM);
      shape.lineTo(-halfW + obs.widthM * 0.58, obs.heightM);
      shape.lineTo(halfW, 0);
    } else {
      shape.moveTo(-halfW, 0);
      shape.lineTo(halfW, 0);
      shape.lineTo(halfW, obs.heightM);
    }
    shape.closePath();
    geo = new THREE.ExtrudeGeometry(shape, { depth: obs.depthM, bevelEnabled: false });
    geo.translate(0, 0, -obs.depthM * 0.5);
  } else {
    geo = new THREE.BoxGeometry(obs.widthM, obs.heightM, obs.depthM);
  }

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(obs.color),
    roughness: 0.42,
    metalness: obs.kind === 'barrier' ? 0.15 : 0.25,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (obs.kind === 'ramp') {
    mesh.position.set(obs.x, obs.y, obs.z);
    mesh.rotation.y = -(obs.yawRad || 0);
  } else {
    mesh.position.set(obs.x, obs.y + obs.heightM * 0.5, obs.z);
  }
  return mesh;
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
  const orbitAnglesRef = useRef({ yaw: -0.75, pitch: 0.36, dist: 20 });
  const pointerDownRef = useRef(false);
  const pointerLastRef = useRef({ x: 0, y: 0 });

  const envGroupRef = useRef<THREE.Group | null>(null);
  const vehicleEntriesRef = useRef<Map<string, VisualVehicleEntry>>(new Map());
  const obstacleMeshesRef = useRef<Map<string, THREE.Object3D>>(new Map());

  const velocityArrowRef = useRef<THREE.ArrowHelper | null>(null);
  const accelArrowRef = useRef<THREE.ArrowHelper | null>(null);
  const forceArrowRef = useRef<THREE.ArrowHelper | null>(null);
  const trailLineRef = useRef<THREE.Line | null>(null);

  const [cameraMode, setCameraMode] = useState<CameraPreset>('follow');
  const [dayMode, setDayMode] = useState(true);
  const [showVectors, setShowVectors] = useState(true);
  const [showSpeedMode, setShowSpeedMode] = useState<'velocity' | 'speed'>('velocity');
  const [newVehicleKind, setNewVehicleKind] = useState<VehicleKind>('sports');
  const [newObstacleKind, setNewObstacleKind] = useState<ObstacleKind>('ramp');
  const [rampHeightM, setRampHeightM] = useState(1.8);
  const [modelsLoadingCount, setModelsLoadingCount] = useState(0);
  const { isStripOpen, handleCanvasTouchStart, handleReopenStrip } = useMobile3DScrollStrip();

  // Mobile/Touch Input State: Vertical Two-Button Forward/Reverse Rocker + Separate Steer Left/Right
  const driveStateRef = useRef({
    forwardHold: false,
    reverseHold: false,
    brakeHold: false,
    steerLeftHold: false,
    steerRightHold: false,
  });
  const [uiDriveState, setUiDriveState] = useState(driveStateRef.current);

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

  const applyDriveControlState = useCallback(
    (patch: Partial<typeof driveStateRef.current>) => {
      const next = { ...driveStateRef.current, ...patch };
      driveStateRef.current = next;
      setUiDriveState(next);

      const throttle = next.forwardHold ? 1.0 : next.reverseHold ? -1.0 : 0;
      const steerInput =
        next.steerLeftHold && !next.steerRightHold
          ? -1.0
          : next.steerRightHold && !next.steerLeftHold
          ? 1.0
          : 0;

      onUpdateWorld((prev) => ({
        ...prev,
        throttle,
        braking: next.brakeHold,
        steerInput,
      }));
    },
    [onUpdateWorld]
  );

  const releaseAllDriveControls = useCallback(() => {
    applyDriveControlState({
      forwardHold: false,
      reverseHold: false,
      brakeHold: false,
      steerLeftHold: false,
      steerRightHold: false,
    });
  }, [applyDriveControlState]);

  // Safety release on window blur / visibility change / pagehide / mobile interruptions
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) releaseAllDriveControls();
    };
    window.addEventListener('blur', releaseAllDriveControls);
    window.addEventListener('pagehide', releaseAllDriveControls);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', releaseAllDriveControls);
      window.removeEventListener('pagehide', releaseAllDriveControls);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [releaseAllDriveControls]);

  // Keyboard & Gamepad Driving Controls
  useEffect(() => {
    const keysDown = new Set<string>();
    const syncKeys = () => {
      const forwardHold = keysDown.has('KeyW') || keysDown.has('ArrowUp');
      const reverseHold = keysDown.has('KeyS') || keysDown.has('ArrowDown');
      const steerLeftHold = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
      const steerRightHold = keysDown.has('KeyD') || keysDown.has('ArrowRight');
      const brakeHold = keysDown.has('Space');
      applyDriveControlState({ forwardHold, reverseHold, steerLeftHold, steerRightHold, brakeHold });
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
      if (!keysDown.has(e.code)) {
        keysDown.add(e.code);
        if (
          ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
            e.code
          )
        ) {
          if (!running) onToggleRunning();
          syncKeys();
        }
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
  }, [applyDriveControlState, running, onToggleRunning]);

  // Gamepad polling when connected
  useEffect(() => {
    let raf = 0;
    let hadPadInput = false;
    const pollGamepad = () => {
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads?.[0];
      if (pad) {
        const rt = pad.buttons[7]?.value || 0;
        const lt = pad.buttons[6]?.value || 0;
        const stickX = Math.abs(pad.axes[0] || 0) > 0.15 ? pad.axes[0] : 0;
        const fwdBtn = pad.buttons[12]?.pressed || rt > 0.2;
        const revBtn = pad.buttons[13]?.pressed || lt > 0.2;
        if (fwdBtn || revBtn || Math.abs(stickX) > 0.15) {
          hadPadInput = true;
          if (!running) onToggleRunning();
          onUpdateWorld((prev) => ({
            ...prev,
            throttle: fwdBtn ? Math.max(0.6, rt) : revBtn ? -Math.max(0.6, lt) : 0,
            steerInput: stickX,
          }));
        } else if (hadPadInput) {
          hadPadInput = false;
          onUpdateWorld((prev) => ({ ...prev, throttle: 0, steerInput: 0 }));
        }
      }
      raf = requestAnimationFrame(pollGamepad);
    };
    raf = requestAnimationFrame(pollGamepad);
    return () => cancelAnimationFrame(raf);
  }, [onUpdateWorld, running, onToggleRunning]);

  // Three.js Scene Setup & Render Loop
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = Math.max(300, container.clientHeight || 380);

    const scene = new THREE.Scene();
    const env = worldRef.current.environment;

    const skyPalette: Record<SimulationEnvironmentId, { sky: string; fog: string }> = {
      straight_road: { sky: dayMode ? '#bae6fd' : '#090d16', fog: dayMode ? '#dbeafe' : '#090d16' },
      racing_track: { sky: dayMode ? '#93c5fd' : '#050814', fog: dayMode ? '#bfdbfe' : '#050814' },
      urban_road: { sky: dayMode ? '#cbd5e1' : '#0b0f19', fog: dayMode ? '#e2e8f0' : '#0b0f19' },
      mountain_road: { sky: dayMode ? '#a7f3d0' : '#061a14', fog: dayMode ? '#d1fae5' : '#061a14' },
      railway_env: { sky: dayMode ? '#bfdbfe' : '#0b1120', fog: dayMode ? '#dbeafe' : '#0b1120' },
      offroad_env: { sky: dayMode ? '#fed7aa' : '#1c1008', fog: dayMode ? '#ffedd5' : '#1c1008' },
      test_track: { sky: dayMode ? '#bae6fd' : '#0a0e17', fog: dayMode ? '#dbeafe' : '#0a0e17' },
      open_test: { sky: dayMode ? '#bae6fd' : '#090d16', fog: dayMode ? '#dbeafe' : '#090d16' },
    };

    const curSky = skyPalette[env] || skyPalette.straight_road;
    scene.background = new THREE.Color(curSky.sky);
    scene.fog = new THREE.FogExp2(curSky.fog, env === 'mountain_road' ? 0.0045 : 0.0032);
    threeSceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.4, 900);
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = dayMode ? 1.05 : 1.2;
    rendererRef.current = renderer;

    while (container.firstChild) container.removeChild(container.firstChild);
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(
      dayMode ? 0xe0f2fe : 0x334155,
      dayMode ? 0x1e293b : 0x090d16,
      dayMode ? 1.15 : 0.8
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(dayMode ? 0xfffbeb : 0xbfdbfe, dayMode ? 2.1 : 1.5);
    sun.position.set(60, 95, 45);
    sun.castShadow = true;
    scene.add(sun);

    const envGroup = buildDistinctEnvironmentGeometry(env, dayMode);
    envGroupRef.current = envGroup;
    scene.add(envGroup);

    const vArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 2.4, 0), 3, 0x10b981, 0.9, 0.5);
    const fArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 3.0, 0), 3, 0x38bdf8, 0.9, 0.5);
    const aArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 3.6, 0), 3, 0xf59e0b, 0.9, 0.5);
    velocityArrowRef.current = vArrow;
    forceArrowRef.current = fArrow;
    accelArrowRef.current = aArrow;
    scene.add(vArrow, fArrow, aArrow);

    const trailGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0.1, 0.2, 0)]);
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    );
    trailLineRef.current = trailLine;
    scene.add(trailLine);

    let disposed = false;

    const ensureVehicleVisual = (v: VehicleEntity): VisualVehicleEntry => {
      const existing = vehicleEntriesRef.current.get(v.id);
      if (existing) return existing;

      const outerGroup = new THREE.Group();
      outerGroup.rotation.order = 'YXZ';
      scene.add(outerGroup);

      const entry: VisualVehicleEntry = {
        group: outerGroup,
        rig: null,
        coaches: [],
        loading: true,
        kind: v.kind,
      };
      vehicleEntriesRef.current.set(v.id, entry);
      setModelsLoadingCount((c) => c + 1);

      const loadPromise =
        v.kind === 'train'
          ? Promise.all([
              loadCalibratedVehicleRig('train', renderer, v.lengthM),
              loadCalibratedVehicleRig('train_coach', renderer, 14.4),
              loadCalibratedVehicleRig('train_coach', renderer, 14.4),
            ]).then(([loco, c1, c2]) => {
              if (disposed) return;
              outerGroup.add(loco.root);
              entry.rig = loco;
              entry.coaches = [c1, c2];
              [c1, c2].forEach((c) => {
                c.root.rotation.order = 'YXZ';
                scene.add(c.root);
              });
              entry.loading = false;
            })
          : loadCalibratedVehicleRig(v.kind, renderer, v.lengthM).then((rig) => {
              if (disposed) return;
              outerGroup.add(rig.root);
              entry.rig = rig;
              entry.loading = false;
            });

      loadPromise
        .catch((err) => {
          console.error('[Vehicle 3D Asset Error]', err);
        })
        .finally(() => {
          if (!disposed) setModelsLoadingCount((c) => Math.max(0, c - 1));
        });

      return entry;
    };

    let rafId = 0;
    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      const wState = worldRef.current;

      // Remove deleted vehicles
      const activeIds = new Set(wState.vehicles.map((v) => v.id));
      vehicleEntriesRef.current.forEach((entry, id) => {
        if (!activeIds.has(id)) {
          scene.remove(entry.group);
          entry.coaches.forEach((c) => scene.remove(c.root));
          vehicleEntriesRef.current.delete(id);
        }
      });

      // Sync vehicle positions, orientations (local +Z calibrated), wheels & coaches
      wState.vehicles.forEach((v) => {
        const entry = ensureVehicleVisual(v);
        entry.group.position.set(v.x, v.y, v.z);
        // Right-handed YXZ: yaw around +Y, nose-up incline around local +X is -pitchRad, body roll around +Z
        entry.group.rotation.set(-v.pitchRad, v.yawRad, v.rollRad);

        if (entry.rig) {
          entry.rig.frontSteerPivots.forEach((pivot) => {
            pivot.rotation.y = v.steeringAngleRad;
          });
          entry.rig.spinWheels.forEach((wheel) => {
            wheel.rotation.x = v.wheelAngleRad;
          });
          if (entry.rig.steeringWheel) {
            entry.rig.steeringWheel.rotation.z = -v.steeringAngleRad * 2.2;
          }
        }

        if (v.carriages && entry.coaches.length > 0) {
          v.carriages.forEach((carData, idx) => {
            const coachRig = entry.coaches[idx];
            if (!coachRig) return;
            coachRig.root.position.set(carData.x, carData.y, carData.z);
            coachRig.root.rotation.set(-carData.pitchRad, carData.yawRad, 0);
            coachRig.spinWheels.forEach((ws) => {
              ws.rotation.x = v.wheelAngleRad;
            });
          });
        }
      });

      // Sync obstacles & ramps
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

      // Sync vector arrows along ACTUAL heading & camera relative to ACTUAL vehicle orientation
      const activeVeh = wState.vehicles.find((v) => v.id === wState.activeVehicleId) || wState.vehicles[0];
      if (activeVeh) {
        const fwd = getVehicleForwardXZ(activeVeh.yawRad);
        const right = getVehicleRightXZ(activeVeh.yawRad);
        const fwdDir = new THREE.Vector3(
          fwd.fx * Math.cos(activeVeh.pitchRad),
          Math.sin(activeVeh.pitchRad),
          fwd.fz * Math.cos(activeVeh.pitchRad)
        ).normalize();
        const revDir = fwdDir.clone().negate();

        const showVecs = showVectorsRef.current;
        if (velocityArrowRef.current) {
          velocityArrowRef.current.visible = showVecs && Math.abs(activeVeh.vx) > 0.2;
          velocityArrowRef.current.position.set(activeVeh.x, activeVeh.y + 2.4, activeVeh.z);
          velocityArrowRef.current.setDirection(activeVeh.vx >= 0 ? fwdDir : revDir);
          velocityArrowRef.current.setLength(Math.min(12, Math.max(1.2, Math.abs(activeVeh.vx) * 0.35)), 0.8, 0.45);
        }

        if (forceArrowRef.current) {
          forceArrowRef.current.visible = showVecs && Math.abs(activeVeh.driveForceN) > 40;
          forceArrowRef.current.position.set(activeVeh.x, activeVeh.y + 3.0, activeVeh.z);
          forceArrowRef.current.setDirection(activeVeh.driveForceN >= 0 ? fwdDir : revDir);
          forceArrowRef.current.setLength(Math.min(10, Math.max(1.2, Math.abs(activeVeh.driveForceN) / 1600)), 0.75, 0.4);
        }

        if (accelArrowRef.current) {
          accelArrowRef.current.visible = showVecs && Math.abs(activeVeh.ax) > 0.2;
          accelArrowRef.current.position.set(activeVeh.x, activeVeh.y + 3.6, activeVeh.z);
          accelArrowRef.current.setDirection(activeVeh.ax >= 0 ? fwdDir : revDir);
          accelArrowRef.current.setLength(Math.min(9, Math.max(1.0, Math.abs(activeVeh.ax) * 0.8)), 0.7, 0.36);
        }

        if (trailLineRef.current && wState.trailPoints.length >= 2) {
          const pts = wState.trailPoints.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z));
          trailLineRef.current.geometry.dispose();
          trailLineRef.current.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        }

        const preset = cameraPresetRef.current;
        if (preset === 'follow') {
          const backDist = activeVeh.kind === 'train' ? 24 : 13.5;
          camera.position.set(
            activeVeh.x - fwd.fx * backDist + right.rx * 2.5,
            activeVeh.y + (activeVeh.kind === 'train' ? 9.5 : 5.4),
            activeVeh.z - fwd.fz * backDist + right.rz * 2.5
          );
          camera.lookAt(
            activeVeh.x + fwd.fx * 6.0,
            activeVeh.y + 1.3,
            activeVeh.z + fwd.fz * 6.0
          );
        } else if (preset === 'top') {
          camera.position.set(activeVeh.x, activeVeh.y + 42, activeVeh.z + 0.01);
          camera.lookAt(activeVeh.x, activeVeh.y, activeVeh.z);
        } else if (preset === 'cockpit') {
          camera.position.set(
            activeVeh.x + fwd.fx * (activeVeh.lengthM * 0.16),
            activeVeh.y + (activeVeh.kind === 'train' ? 2.9 : 1.35),
            activeVeh.z + fwd.fz * (activeVeh.lengthM * 0.16)
          );
          camera.lookAt(
            activeVeh.x + fwd.fx * 22,
            activeVeh.y + 1.2 + Math.sin(activeVeh.pitchRad) * 20,
            activeVeh.z + fwd.fz * 22
          );
        } else if (preset === 'side') {
          camera.position.set(
            activeVeh.x + right.rx * 18,
            activeVeh.y + 4.4,
            activeVeh.z + right.rz * 18
          );
          camera.lookAt(activeVeh.x + fwd.fx * 2, activeVeh.y + 1.4, activeVeh.z + fwd.fz * 2);
        } else {
          const { yaw, pitch, dist } = orbitAnglesRef.current;
          camera.position.set(
            activeVeh.x + Math.cos(yaw) * Math.cos(pitch) * dist,
            activeVeh.y + Math.max(2, Math.sin(pitch) * dist),
            activeVeh.z + Math.sin(yaw) * Math.cos(pitch) * dist
          );
          camera.lookAt(activeVeh.x, activeVeh.y + 1.2, activeVeh.z);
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
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      vehicleEntriesRef.current.clear();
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
  const isTrain = activeVehicle?.kind === 'train';
  const headingDeg = Math.round((((activeVehicle?.yawRad || 0) * 180) / Math.PI + 360) % 360);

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

      {/* Main 3D Viewport with Vertical Forward/Reverse Rocker + Separate Steering Pads */}
      <div className="relative w-full h-[350px] sm:h-[420px] rounded-xl border border-slate-800 bg-slate-950 overflow-hidden select-none">
        <div
          ref={mountRef}
          onPointerDown={(e) => {
            handleCanvasTouchStart();
            pointerDownRef.current = true;
            pointerLastRef.current = { x: e.clientX, y: e.clientY };
            if (cameraMode !== 'orbit') setCameraMode('orbit');
          }}
          onTouchStart={handleCanvasTouchStart}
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
          onPointerCancel={() => {
            pointerDownRef.current = false;
          }}
          onWheel={(e) => {
            orbitAnglesRef.current.dist = Math.max(8, Math.min(85, orbitAnglesRef.current.dist + e.deltaY * 0.02));
          }}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none' }}
        />

        <Mobile3DScrollOverlay isStripOpen={isStripOpen} onOpenStrip={handleReopenStrip} />

        {modelsLoadingCount > 0 && (
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-sky-500/40 text-[11px] font-semibold text-sky-300 pointer-events-none">
            Loading 3D vehicle GLB asset…
          </div>
        )}

        {/* Top-Right Telemetry HUD */}
        <div className="absolute top-3 right-3 p-2.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-700/70 shadow-lg text-right pointer-events-none">
          <div className="flex items-center justify-end gap-1.5 text-[10px] uppercase font-bold text-slate-400">
            <span>Gear {activeVehicle?.gear || 'N'}</span>
            <span>·</span>
            <span>Hdg {headingDeg}°</span>
          </div>
          <div className="text-xl font-black font-mono text-sky-400 leading-tight">
            {(speedMs * 3.6).toFixed(1)}{' '}
            <span className="text-xs font-normal text-slate-300">km/h</span>
          </div>
          <div className="text-[11px] font-mono text-emerald-400">
            {velMs >= 0 ? '+' : ''}
            {velMs.toFixed(2)} m/s
          </div>
          <div className="text-[10px] font-medium text-amber-300 mt-0.5">
            {world.currentSurfaceLabel}
          </div>
        </div>

        {/* Bottom-Left: Steering Controls (pure rotation via bicycle dynamics — NO sideways strafing) + Brake */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="absolute bottom-3 left-3 flex items-end gap-2 touch-none pointer-events-auto select-none"
          style={NO_CALLOUT_CONTROL_STYLE}
        >
          {!isTrain && (
            <div
              className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-950/85 backdrop-blur-md border border-slate-700/80 shadow-xl select-none"
              style={NO_CALLOUT_CONTROL_STYLE}
            >
              <button
                type="button"
                aria-label="Steer Left"
                draggable={false}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDragStart={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                  } catch {}
                  if (!running) onToggleRunning();
                  applyDriveControlState({ steerLeftHold: true, steerRightHold: false });
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  try {
                    if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
                      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                    }
                  } catch {}
                  applyDriveControlState({ steerLeftHold: false });
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  applyDriveControlState({ steerLeftHold: false });
                }}
                onLostPointerCapture={() => applyDriveControlState({ steerLeftHold: false })}
                style={NO_CALLOUT_CONTROL_STYLE}
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-xl border-2 flex flex-col items-center justify-center font-bold transition-colors cursor-pointer touch-none select-none ${
                  uiDriveState.steerLeftHold
                    ? 'bg-sky-500 border-white text-white scale-95'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <ArrowLeft className="w-5 h-5 pointer-events-none" />
                <span className="text-[9px] uppercase pointer-events-none select-none" style={NO_CALLOUT_CONTROL_STYLE}>
                  Left
                </span>
              </button>

              <button
                type="button"
                aria-label="Steer Right"
                draggable={false}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDragStart={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                  } catch {}
                  if (!running) onToggleRunning();
                  applyDriveControlState({ steerRightHold: true, steerLeftHold: false });
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  try {
                    if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
                      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                    }
                  } catch {}
                  applyDriveControlState({ steerRightHold: false });
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  applyDriveControlState({ steerRightHold: false });
                }}
                onLostPointerCapture={() => applyDriveControlState({ steerRightHold: false })}
                style={NO_CALLOUT_CONTROL_STYLE}
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-xl border-2 flex flex-col items-center justify-center font-bold transition-colors cursor-pointer touch-none select-none ${
                  uiDriveState.steerRightHold
                    ? 'bg-sky-500 border-white text-white scale-95'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <ArrowRight className="w-5 h-5 pointer-events-none" />
                <span className="text-[9px] uppercase pointer-events-none select-none" style={NO_CALLOUT_CONTROL_STYLE}>
                  Right
                </span>
              </button>
            </div>
          )}

          <button
            type="button"
            aria-label="Hold Brake"
            draggable={false}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
              } catch {}
              if (!running) onToggleRunning();
              applyDriveControlState({ brakeHold: true });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              try {
                if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
                  (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                }
              } catch {}
              applyDriveControlState({ brakeHold: false });
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              applyDriveControlState({ brakeHold: false });
            }}
            onLostPointerCapture={() => applyDriveControlState({ brakeHold: false })}
            style={NO_CALLOUT_CONTROL_STYLE}
            className={`px-3.5 h-14 rounded-2xl border-2 font-bold text-xs flex flex-col items-center justify-center shadow-xl cursor-pointer touch-none select-none ${
              uiDriveState.brakeHold
                ? 'bg-rose-600 border-white text-white scale-95'
                : 'bg-slate-950/85 border-rose-500/50 text-rose-300 hover:bg-rose-600/30'
            }`}
          >
            <span className="pointer-events-none select-none" style={NO_CALLOUT_CONTROL_STYLE}>
              BRAKE
            </span>
            <span className="text-[9px] opacity-80 pointer-events-none select-none" style={NO_CALLOUT_CONTROL_STYLE}>
              Hold
            </span>
          </button>
        </div>

        {/* Bottom-Right: Required Vertical Two-Button Forward / Reverse Driving Rocker */}
        <div
          data-testid="mobile-drive-rocker"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="absolute bottom-3 right-3 flex flex-col gap-1.5 p-1.5 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-slate-700/80 shadow-2xl touch-none pointer-events-auto select-none"
          style={NO_CALLOUT_CONTROL_STYLE}
        >
          <button
            type="button"
            aria-label="Drive Forward"
            data-testid="drive-forward-btn"
            draggable={false}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
              } catch {}
              if (!running) onToggleRunning();
              applyDriveControlState({ forwardHold: true, reverseHold: false });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              try {
                if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
                  (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                }
              } catch {}
              applyDriveControlState({ forwardHold: false });
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              applyDriveControlState({ forwardHold: false });
            }}
            onLostPointerCapture={() => applyDriveControlState({ forwardHold: false })}
            style={NO_CALLOUT_CONTROL_STYLE}
            className={`w-20 h-14 sm:w-24 sm:h-16 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 font-extrabold transition-colors cursor-pointer touch-none select-none ${
              uiDriveState.forwardHold
                ? 'bg-emerald-500 border-white text-slate-950 shadow-lg scale-95'
                : 'bg-emerald-600/25 border-emerald-400/60 text-emerald-200 hover:bg-emerald-600/40'
            }`}
          >
            <ArrowUp className="w-6 h-6 stroke-[2.75] pointer-events-none" />
            <span className="text-[10px] uppercase tracking-wider pointer-events-none select-none" style={NO_CALLOUT_CONTROL_STYLE}>
              Forward
            </span>
          </button>

          <button
            type="button"
            aria-label="Drive Reverse"
            data-testid="drive-reverse-btn"
            draggable={false}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
              } catch {}
              if (!running) onToggleRunning();
              applyDriveControlState({ reverseHold: true, forwardHold: false });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              try {
                if ((e.currentTarget as HTMLElement).hasPointerCapture?.(e.pointerId)) {
                  (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                }
              } catch {}
              applyDriveControlState({ reverseHold: false });
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              applyDriveControlState({ reverseHold: false });
            }}
            onLostPointerCapture={() => applyDriveControlState({ reverseHold: false })}
            style={NO_CALLOUT_CONTROL_STYLE}
            className={`w-20 h-14 sm:w-24 sm:h-16 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 font-extrabold transition-colors cursor-pointer touch-none select-none ${
              uiDriveState.reverseHold
                ? 'bg-amber-500 border-white text-slate-950 shadow-lg scale-95'
                : 'bg-amber-600/25 border-amber-400/60 text-amber-200 hover:bg-amber-600/40'
            }`}
          >
            <ArrowDown className="w-6 h-6 stroke-[2.75] pointer-events-none" />
            <span className="text-[10px] uppercase tracking-wider pointer-events-none select-none" style={NO_CALLOUT_CONTROL_STYLE}>
              Reverse
            </span>
          </button>
        </div>
      </div>

      {/* Vehicle Management & Interactive Obstacles Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-200 flex items-center gap-1.5">
              <Car className="w-4 h-4 text-sky-400" /> Active Vehicle ({world.vehicles.length})
            </span>
            <span className="font-mono text-slate-300 text-[11px]">
              Mass: {activeVehicle?.massKg} kg · Gear: {activeVehicle?.gear || 'N'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={newVehicleKind}
              onChange={(e) => setNewVehicleKind(e.target.value as VehicleKind)}
              className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              <option value="sedan">Sedan GT (1450 kg)</option>
              <option value="sports">Aero Hypercar RS (1280 kg)</option>
              <option value="truck">Heavy Pickup (3400 kg)</option>
              <option value="ev">Electric GT (1750 kg)</option>
              <option value="train">Diesel Express Train (18,500 kg)</option>
            </select>

            <button
              type="button"
              onClick={() =>
                onUpdateWorld((w) => {
                  const lastV = w.vehicles.find((v) => v.id === w.activeVehicleId) || w.vehicles[0];
                  const fwd = getVehicleForwardXZ(lastV?.yawRad ?? Math.PI / 2);
                  const newV = createVehicleEntity(newVehicleKind, {
                    x: (lastV?.x || 0) + fwd.fx * (newVehicleKind === 'train' ? 28 : 12),
                    z: newVehicleKind === 'train' ? 0 : (lastV?.z || 0) + fwd.fz * 12 + (w.vehicles.length % 2 === 0 ? -3.2 : 3.2),
                    y: lastV?.y || 0,
                    yawRad: newVehicleKind === 'train' ? Math.PI / 2 : lastV?.yawRad ?? Math.PI / 2,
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

            {!isTrain && (
              <button
                type="button"
                onClick={() =>
                  onUpdateWorld((w) => ({
                    ...w,
                    vehicles: w.vehicles.map((v) =>
                      v.id === w.activeVehicleId
                        ? { ...v, yawRad: v.yawRad + Math.PI / 4, vx: 0, vxWorld: 0, vzWorld: 0 }
                        : v
                    ),
                  }))
                }
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 font-semibold cursor-pointer"
                title="Rotate vehicle starting heading by +45° to verify forward/reverse alignment"
              >
                Rotate +45° ({headingDeg}°)
              </button>
            )}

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
              <option value="ramp">Bridge Ramp</option>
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
                  <option value={1.8}>1.8 m (Standard)</option>
                  <option value={2.6}>2.6 m (Steep)</option>
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateWorld((w) => {
                  const baseV = w.vehicles.find((v) => v.id === w.activeVehicleId) || w.vehicles[0];
                  const fwd = getVehicleForwardXZ(baseV?.yawRad ?? Math.PI / 2);
                  const dropX = (baseV?.x || 0) + fwd.fx * 22;
                  const dropZ = (baseV?.z || 0) + fwd.fz * 22;
                  const obs = createObstacleEntity(newObstacleKind, dropX, dropZ, undefined, {
                    heightM: rampHeightM,
                    y: baseV?.y || 0,
                    yawRad: newObstacleKind === 'ramp' ? (baseV?.yawRad ?? Math.PI / 2) - Math.PI / 2 : 0,
                  });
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
            <span>
              Surface Friction:{' '}
              <strong className="text-sky-400">
                {(ROAD_SURFACE_PROPERTIES[activeVehicle?.surfaceType || 'asphalt']?.frictionCoeff ??
                  ENVIRONMENT_SURFACE_PROPERTIES[world.environment]?.frictionCoeff ??
                  0.88).toFixed(2)}{' '}
                μ ({world.currentSurfaceLabel})
              </strong>
            </span>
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

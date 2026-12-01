/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Physics Engine: Vehicle Motion & Dynamics (Newtonian Rigid-Body 3D Solver)
 * Supports multiple interactive vehicles, addable/removable obstacles, elastic/inelastic
 * momentum-conserving collisions, aerodynamics, rolling friction, ramps, speed vs velocity,
 * and synchronized time-series history.
 */

import type { SimulationEnvironmentId } from '../types';

export type VehicleKind = 'sedan' | 'sports' | 'truck' | 'ev';
export type ObstacleKind = 'box' | 'ramp' | 'cone' | 'barrier' | 'heavy_block';

export interface VehicleEntity {
  id: string;
  name: string;
  kind: VehicleKind;
  color: string;
  x: number; // meters along track axis
  z: number; // lateral lane offset (meters)
  y: number; // height (meters)
  vx: number; // velocity m/s along x
  ax: number; // acceleration m/s^2
  massKg: number;
  maxDriveForceN: number;
  dragAreaCdA: number;
  muRolling: number;
  brakeForceN: number;
  lengthM: number;
  widthM: number;
  wheelAngleRad: number;
  netForceN: number;
  driveForceN: number;
  frictionForceN: number;
  dragForceN: number;
  isPrimary?: boolean;
}

export interface ObstacleEntity {
  id: string;
  kind: ObstacleKind;
  label: string;
  x: number;
  z: number;
  y: number;
  vx: number;
  massKg: number;
  widthM: number;
  heightM: number;
  depthM: number;
  restitution: number;
  staticFixed: boolean;
  color: string;
}

export interface VehicleTelemetryPoint {
  t: number;
  distance: number;
  speed: number;
  velocity: number;
  acceleration: number;
  netForce: number;
}

export interface VehicleDynamicsWorld {
  timeSec: number;
  environment: SimulationEnvironmentId;
  gravity: number;
  airDensity: number;
  slopeDeg: number;
  throttle: number; // -1 (reverse) .. 0 .. +1 (full forward)
  braking: boolean;
  steerInput: number; // -1 left .. +1 right
  vehicles: VehicleEntity[];
  obstacles: ObstacleEntity[];
  activeVehicleId: string;
  totalDistanceM: number;
  collisionCount: number;
  lastCollisionNote: string;
  history: VehicleTelemetryPoint[];
  trailPoints: Array<{ x: number; y: number; z: number }>;
}

export const VEHICLE_PRESETS: Record<
  VehicleKind,
  { name: string; color: string; massKg: number; maxDriveForceN: number; dragAreaCdA: number; brakeForceN: number; lengthM: number; widthM: number }
> = {
  sedan: {
    name: 'Veylentra Sedan GT',
    color: '#38bdf8',
    massKg: 1450,
    maxDriveForceN: 5800,
    dragAreaCdA: 0.68,
    brakeForceN: 10500,
    lengthM: 4.5,
    widthM: 1.9,
  },
  sports: {
    name: 'Aero Coupe RS',
    color: '#ef4444',
    massKg: 1280,
    maxDriveForceN: 8600,
    dragAreaCdA: 0.56,
    brakeForceN: 13500,
    lengthM: 4.4,
    widthM: 1.95,
  },
  truck: {
    name: 'Heavy Hauler 6x4',
    color: '#f59e0b',
    massKg: 4200,
    maxDriveForceN: 12400,
    dragAreaCdA: 2.2,
    brakeForceN: 22000,
    lengthM: 6.4,
    widthM: 2.4,
  },
  ev: {
    name: 'Flux EV Prototype',
    color: '#10b981',
    massKg: 1720,
    maxDriveForceN: 9400,
    dragAreaCdA: 0.52,
    brakeForceN: 12800,
    lengthM: 4.6,
    widthM: 1.92,
  },
};

export function createVehicleEntity(
  kind: VehicleKind,
  overrides: Partial<VehicleEntity> = {}
): VehicleEntity {
  const preset = VEHICLE_PRESETS[kind];
  return {
    id: overrides.id || `veh_${Math.random().toString(36).slice(2, 8)}`,
    name: overrides.name || preset.name,
    kind,
    color: overrides.color || preset.color,
    x: overrides.x ?? 0,
    z: overrides.z ?? 0,
    y: overrides.y ?? 0,
    vx: overrides.vx ?? 0,
    ax: 0,
    massKg: overrides.massKg ?? preset.massKg,
    maxDriveForceN: overrides.maxDriveForceN ?? preset.maxDriveForceN,
    dragAreaCdA: overrides.dragAreaCdA ?? preset.dragAreaCdA,
    muRolling: overrides.muRolling ?? 0.025,
    brakeForceN: overrides.brakeForceN ?? preset.brakeForceN,
    lengthM: preset.lengthM,
    widthM: preset.widthM,
    wheelAngleRad: 0,
    netForceN: 0,
    driveForceN: 0,
    frictionForceN: 0,
    dragForceN: 0,
    isPrimary: overrides.isPrimary,
  };
}

export function createObstacleEntity(
  kind: ObstacleKind,
  x: number,
  z = 0,
  id?: string
): ObstacleEntity {
  const uid = id || `obs_${Math.random().toString(36).slice(2, 8)}`;
  switch (kind) {
    case 'ramp':
      return {
        id: uid,
        kind: 'ramp',
        label: 'Launch Ramp',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 5000,
        widthM: 6.0,
        heightM: 1.25,
        depthM: 3.2,
        restitution: 0.25,
        staticFixed: true,
        color: '#f59e0b',
      };
    case 'cone':
      return {
        id: uid,
        kind: 'cone',
        label: 'Safety Cone',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 18,
        widthM: 0.7,
        heightM: 0.9,
        depthM: 0.7,
        restitution: 0.65,
        staticFixed: false,
        color: '#fb923c',
      };
    case 'barrier':
      return {
        id: uid,
        kind: 'barrier',
        label: 'Crash Barrier',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 9000,
        widthM: 1.4,
        heightM: 1.3,
        depthM: 4.5,
        restitution: 0.45,
        staticFixed: true,
        color: '#ef4444',
      };
    case 'heavy_block':
      return {
        id: uid,
        kind: 'heavy_block',
        label: 'Heavy Crate (900 kg)',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 900,
        widthM: 2.2,
        heightM: 1.8,
        depthM: 2.2,
        restitution: 0.35,
        staticFixed: false,
        color: '#8b5cf6',
      };
    case 'box':
    default:
      return {
        id: uid,
        kind: 'box',
        label: 'Physics Box (220 kg)',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 220,
        widthM: 1.8,
        heightM: 1.5,
        depthM: 1.8,
        restitution: 0.5,
        staticFixed: false,
        color: '#38bdf8',
      };
  }
}

export function createInitialVehicleWorld(
  environment: SimulationEnvironmentId = 'straight_road',
  vehicleKind: VehicleKind = 'sedan'
): VehicleDynamicsWorld {
  const primary = createVehicleEntity(vehicleKind, {
    id: 'veh_primary',
    x: 0,
    z: 0,
    isPrimary: true,
  });

  const defaultObstacles: ObstacleEntity[] = [
    createObstacleEntity('cone', 38, -2.4, 'obs_cone_1'),
    createObstacleEntity('box', 62, 0.2, 'obs_box_1'),
    createObstacleEntity('ramp', 95, 0, 'obs_ramp_1'),
  ];

  return {
    timeSec: 0,
    environment,
    gravity: 9.81,
    airDensity: 1.225,
    slopeDeg: 0,
    throttle: 0.65,
    braking: false,
    steerInput: 0,
    vehicles: [primary],
    obstacles: defaultObstacles,
    activeVehicleId: primary.id,
    totalDistanceM: 0,
    collisionCount: 0,
    lastCollisionNote: 'Ready for launch',
    history: [
      {
        t: 0,
        distance: 0,
        speed: 0,
        velocity: 0,
        acceleration: 0,
        netForce: 0,
      },
    ],
    trailPoints: [{ x: 0, y: 0.2, z: 0 }],
  };
}

export function stepVehicleDynamicsWorld(
  prev: VehicleDynamicsWorld,
  dtRaw: number
): VehicleDynamicsWorld {
  const dt = Math.max(0.005, Math.min(0.05, dtRaw));
  const nextTime = prev.timeSec + dt;
  const g = Math.max(0.5, prev.gravity);
  const slopeRad = (prev.slopeDeg * Math.PI) / 180;

  let collisionCount = prev.collisionCount;
  let lastCollisionNote = prev.lastCollisionNote;
  let totalDistanceM = prev.totalDistanceM;

  // Deep clone entities cleanly
  const vehicles = prev.vehicles.map((v) => ({ ...v }));
  const obstacles = prev.obstacles.map((o) => ({ ...o }));

  // Step each vehicle using Newton's 2nd Law
  vehicles.forEach((v) => {
    const isControlled = v.id === prev.activeVehicleId;
    const throttle = isControlled ? prev.throttle : 0;
    const braking = isControlled ? prev.braking : false;
    const steer = isControlled ? prev.steerInput : 0;

    const driveForce = throttle * v.maxDriveForceN;
    const normalForce = v.massKg * g * Math.cos(slopeRad);
    const rollingMax = v.muRolling * normalForce;
    const slopeGravityForce = -v.massKg * g * Math.sin(slopeRad);
    const dragForce = -0.5 * prev.airDensity * v.dragAreaCdA * v.vx * Math.abs(v.vx);

    let frictionForce = 0;
    let brakeForce = 0;

    if (Math.abs(v.vx) > 0.04) {
      frictionForce = -Math.sign(v.vx) * rollingMax;
      if (braking) {
        brakeForce = -Math.sign(v.vx) * v.brakeForceN;
      }
    } else if (Math.abs(driveForce + slopeGravityForce) <= rollingMax || braking) {
      // Static friction holds vehicle stationary
      v.vx = 0;
    } else {
      frictionForce = -Math.sign(driveForce + slopeGravityForce) * rollingMax;
    }

    const netForce = driveForce + slopeGravityForce + frictionForce + dragForce + brakeForce;
    const ax = netForce / Math.max(50, v.massKg);

    let nextVx = v.vx + ax * dt;
    // Prevent oscillation through zero under pure braking/rolling resistance
    if (braking && Math.sign(nextVx) !== Math.sign(v.vx) && Math.abs(v.vx) < 2.5) {
      nextVx = 0;
    }

    const dx = nextVx * dt;
    v.x += dx;

    // Lateral lane steering when moving
    if (Math.abs(nextVx) > 0.25 && Math.abs(steer) > 0.01) {
      const lateralClamp = prev.environment === 'open_test' ? 24 : 5.5;
      v.z = Math.max(-lateralClamp, Math.min(lateralClamp, v.z + steer * dt * Math.min(8, Math.abs(nextVx) * 0.45)));
    }

    // Track wrap on racing circuit (240 m loop)
    if (prev.environment === 'racing_track' && v.x > 240) {
      v.x -= 240;
    } else if (v.x < -120) {
      v.x = -120;
      v.vx = Math.max(0, v.vx);
    }

    // Check ramp vertical elevation smoothly
    let rampHeight = 0;
    for (const obs of obstacles) {
      if (obs.kind !== 'ramp') continue;
      const halfW = obs.widthM * 0.5;
      const halfD = obs.depthM * 0.5 + v.widthM * 0.35;
      if (v.x >= obs.x - halfW && v.x <= obs.x + halfW && Math.abs(v.z - obs.z) <= halfD) {
        const progress = (v.x - (obs.x - halfW)) / Math.max(0.1, obs.widthM);
        rampHeight = Math.max(rampHeight, Math.max(0, Math.min(1, progress)) * obs.heightM);
      }
    }
    v.y = rampHeight;
    v.vx = nextVx;
    v.ax = ax;
    v.netForceN = netForce;
    v.driveForceN = driveForce;
    v.frictionForceN = frictionForce;
    v.dragForceN = dragForce;
    v.wheelAngleRad += (v.vx * dt) / 0.36;

    if (v.id === prev.activeVehicleId) {
      totalDistanceM += Math.abs(dx);
    }
  });

  // Step movable obstacles with rolling ground friction
  obstacles.forEach((obs) => {
    if (obs.staticFixed || Math.abs(obs.vx) < 0.01) {
      obs.vx = 0;
      return;
    }
    const decel = 0.38 * g;
    const sign = Math.sign(obs.vx);
    obs.vx = Math.abs(obs.vx) <= decel * dt ? 0 : obs.vx - sign * decel * dt;
    obs.x += obs.vx * dt;
  });

  // Collisions: Vehicle vs Obstacles (non-ramp)
  for (const v of vehicles) {
    for (const obs of obstacles) {
      if (obs.kind === 'ramp') continue;
      const hitX = Math.abs(v.x - obs.x) < v.lengthM * 0.5 + obs.widthM * 0.5;
      const hitZ = Math.abs(v.z - obs.z) < v.widthM * 0.5 + obs.depthM * 0.5;
      if (!hitX || !hitZ) continue;

      const relVx = v.vx - obs.vx;
      const approachFromLeft = v.x <= obs.x;
      if ((approachFromLeft && relVx > 0.1) || (!approachFromLeft && relVx < -0.1)) {
        collisionCount += 1;
        if (obs.staticFixed) {
          v.vx = -v.vx * obs.restitution;
          const sep = v.lengthM * 0.5 + obs.widthM * 0.5 + 0.05;
          v.x = approachFromLeft ? obs.x - sep : obs.x + sep;
        } else {
          // 1D elastic/partially inelastic collision momentum conservation
          const m1 = v.massKg;
          const m2 = obs.massKg;
          const e = obs.restitution;
          const u1 = v.vx;
          const u2 = obs.vx;
          v.vx = (m1 * u1 + m2 * u2 + m2 * e * (u2 - u1)) / (m1 + m2);
          obs.vx = (m1 * u1 + m2 * u2 + m1 * e * (u1 - u2)) / (m1 + m2);
          const sep = v.lengthM * 0.5 + obs.widthM * 0.5 + 0.06;
          if (approachFromLeft) obs.x = v.x + sep;
          else obs.x = v.x - sep;
        }
        lastCollisionNote = `Impact with ${obs.label} at ${Math.abs(relVx).toFixed(1)} m/s (${nextTime.toFixed(1)}s)`;
      }
    }
  }

  // Collisions: Vehicle vs Vehicle
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      const hitX = Math.abs(a.x - b.x) < (a.lengthM + b.lengthM) * 0.5;
      const hitZ = Math.abs(a.z - b.z) < (a.widthM + b.widthM) * 0.5;
      if (!hitX || !hitZ) continue;
      const approachA = a.x <= b.x;
      const relVx = a.vx - b.vx;
      if ((approachA && relVx > 0.1) || (!approachA && relVx < -0.1)) {
        collisionCount += 1;
        const m1 = a.massKg;
        const m2 = b.massKg;
        const e = 0.55;
        const u1 = a.vx;
        const u2 = b.vx;
        a.vx = (m1 * u1 + m2 * u2 + m2 * e * (u2 - u1)) / (m1 + m2);
        b.vx = (m1 * u1 + m2 * u2 + m1 * e * (u1 - u2)) / (m1 + m2);
        const sep = (a.lengthM + b.lengthM) * 0.5 + 0.1;
        if (approachA) b.x = a.x + sep;
        else a.x = b.x + sep;
        lastCollisionNote = `Vehicle impact: ${a.name} ↔ ${b.name} (${nextTime.toFixed(1)}s)`;
      }
    }
  }

  const active = vehicles.find((v) => v.id === prev.activeVehicleId) || vehicles[0];
  const lastHist = prev.history[prev.history.length - 1];
  let history = prev.history;
  if (!lastHist || nextTime - lastHist.t >= 0.08) {
    history = [
      ...prev.history.slice(-140),
      {
        t: Number(nextTime.toFixed(2)),
        distance: Number(totalDistanceM.toFixed(2)),
        speed: Number(Math.abs(active.vx).toFixed(2)),
        velocity: Number(active.vx.toFixed(2)),
        acceleration: Number(active.ax.toFixed(2)),
        netForce: Number(active.netForceN.toFixed(0)),
      },
    ];
  }

  const lastTrail = prev.trailPoints[prev.trailPoints.length - 1];
  let trailPoints = prev.trailPoints;
  if (!lastTrail || Math.hypot(active.x - lastTrail.x, active.z - lastTrail.z) >= 1.2) {
    trailPoints = [...prev.trailPoints.slice(-160), { x: active.x, y: active.y + 0.18, z: active.z }];
  }

  return {
    ...prev,
    timeSec: nextTime,
    vehicles,
    obstacles,
    totalDistanceM,
    collisionCount,
    lastCollisionNote,
    history,
    trailPoints,
  };
}

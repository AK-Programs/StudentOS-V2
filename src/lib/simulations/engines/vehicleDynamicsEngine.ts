/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Physics Engine: Vehicle Motion & Dynamics (Newtonian Rigid-Body 3D Solver)
 * Real driving simulation physics:
 * - Analog joystick steering & throttle integration
 * - Train vehicle type with track following & connected trailing carriages
 * - 6 distinct environments with unique friction & rolling coefficients
 * - Ramp climbing/descending physics with slope decomposition (mg sin θ, mg cos θ)
 * - Restitution-based momentum-conserving collisions for vehicles, obstacles & barriers
 * - Procedural continuous road physics
 * - Paused / ready startup state
 */

import type { SimulationEnvironmentId } from '../types';

export type VehicleKind = 'sedan' | 'sports' | 'truck' | 'ev' | 'train';
export type ObstacleKind = 'box' | 'ramp' | 'cone' | 'barrier' | 'heavy_block';

export interface TrainCarriage {
  id: string;
  x: number;
  y: number;
  z: number;
  pitchRad: number;
  yawRad: number;
  lengthM: number;
  widthM: number;
}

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
  steeringAngleRad: number;
  pitchRad: number; // tilt along ramp incline
  yawRad: number; // heading angle
  rollRad: number; // lateral body roll
  netForceN: number;
  driveForceN: number;
  frictionForceN: number;
  dragForceN: number;
  slopeForceN: number;
  isPrimary?: boolean;
  carriages?: TrainCarriage[];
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
  steeringAngleDeg?: number;
  brakingForceN?: number;
}

export interface VehicleDynamicsWorld {
  timeSec: number;
  environment: SimulationEnvironmentId;
  gravity: number;
  airDensity: number;
  slopeDeg: number;
  throttle: number; // -1 (reverse) .. 0 .. +1 (full forward)
  braking: boolean;
  steerInput: number; // -1 left .. +1 right analog
  handbrake: boolean;
  vehicles: VehicleEntity[];
  obstacles: ObstacleEntity[];
  activeVehicleId: string;
  totalDistanceM: number;
  collisionCount: number;
  lastCollisionNote: string;
  history: VehicleTelemetryPoint[];
  trailPoints: Array<{ x: number; y: number; z: number }>;
}

export const ENVIRONMENT_SURFACE_PROPERTIES: Record<
  SimulationEnvironmentId,
  { name: string; frictionCoeff: number; rollingFactor: number; isEndless: boolean; baseGradeDeg: number }
> = {
  straight_road: { name: 'Straight Test Track', frictionCoeff: 0.88, rollingFactor: 0.02, isEndless: true, baseGradeDeg: 0 },
  racing_track: { name: 'Racing Circuit', frictionCoeff: 0.98, rollingFactor: 0.015, isEndless: false, baseGradeDeg: 0 },
  urban_road: { name: 'Urban Road', frictionCoeff: 0.82, rollingFactor: 0.022, isEndless: true, baseGradeDeg: 0 },
  mountain_road: { name: 'Mountain Road', frictionCoeff: 0.74, rollingFactor: 0.03, isEndless: true, baseGradeDeg: 4 },
  railway_env: { name: 'Railway Environment', frictionCoeff: 0.38, rollingFactor: 0.005, isEndless: false, baseGradeDeg: 0 },
  offroad_env: { name: 'Off-road Environment', frictionCoeff: 0.54, rollingFactor: 0.048, isEndless: true, baseGradeDeg: 1.5 },
  test_track: { name: 'Proving Ground', frictionCoeff: 0.9, rollingFactor: 0.02, isEndless: true, baseGradeDeg: 0 },
  open_test: { name: 'Open Arena', frictionCoeff: 0.85, rollingFactor: 0.02, isEndless: true, baseGradeDeg: 0 },
};

export const VEHICLE_PRESETS: Record<
  VehicleKind,
  {
    name: string;
    color: string;
    massKg: number;
    maxDriveForceN: number;
    dragAreaCdA: number;
    brakeForceN: number;
    lengthM: number;
    widthM: number;
    isTrain?: boolean;
  }
> = {
  sedan: {
    name: 'Veylentra Sedan GT',
    color: '#38bdf8',
    massKg: 1450,
    maxDriveForceN: 6200,
    dragAreaCdA: 0.68,
    brakeForceN: 11000,
    lengthM: 4.6,
    widthM: 1.9,
  },
  sports: {
    name: 'Aero Coupe RS',
    color: '#ef4444',
    massKg: 1280,
    maxDriveForceN: 8800,
    dragAreaCdA: 0.54,
    brakeForceN: 14000,
    lengthM: 4.4,
    widthM: 1.95,
  },
  truck: {
    name: 'Heavy Hauler 6x4',
    color: '#f59e0b',
    massKg: 4400,
    maxDriveForceN: 13500,
    dragAreaCdA: 2.2,
    brakeForceN: 24000,
    lengthM: 6.6,
    widthM: 2.4,
  },
  ev: {
    name: 'Flux EV Prototype',
    color: '#10b981',
    massKg: 1750,
    maxDriveForceN: 9800,
    dragAreaCdA: 0.52,
    brakeForceN: 13200,
    lengthM: 4.6,
    widthM: 1.92,
  },
  train: {
    name: 'Veylentra Express Train',
    color: '#0284c7',
    massKg: 18500,
    maxDriveForceN: 48000,
    dragAreaCdA: 4.8,
    brakeForceN: 64000,
    lengthM: 11.5,
    widthM: 2.8,
    isTrain: true,
  },
};

export function createVehicleEntity(
  kind: VehicleKind,
  overrides: Partial<VehicleEntity> = {}
): VehicleEntity {
  const preset = VEHICLE_PRESETS[kind];
  const isTrain = kind === 'train';

  const carriages: TrainCarriage[] | undefined = isTrain
    ? [
        {
          id: `car_1_${Math.random().toString(36).slice(2, 6)}`,
          x: (overrides.x ?? 0) - 13.5,
          y: overrides.y ?? 0,
          z: overrides.z ?? 0,
          pitchRad: 0,
          yawRad: 0,
          lengthM: 10.5,
          widthM: 2.7,
        },
        {
          id: `car_2_${Math.random().toString(36).slice(2, 6)}`,
          x: (overrides.x ?? 0) - 26.0,
          y: overrides.y ?? 0,
          z: overrides.z ?? 0,
          pitchRad: 0,
          yawRad: 0,
          lengthM: 10.5,
          widthM: 2.7,
        },
      ]
    : undefined;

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
    muRolling: overrides.muRolling ?? (isTrain ? 0.006 : 0.024),
    brakeForceN: overrides.brakeForceN ?? preset.brakeForceN,
    lengthM: preset.lengthM,
    widthM: preset.widthM,
    wheelAngleRad: 0,
    steeringAngleRad: 0,
    pitchRad: 0,
    yawRad: 0,
    rollRad: 0,
    netForceN: 0,
    driveForceN: 0,
    frictionForceN: 0,
    dragForceN: 0,
    slopeForceN: 0,
    isPrimary: overrides.isPrimary,
    carriages,
  };
}

export function createObstacleEntity(
  kind: ObstacleKind,
  x: number,
  z = 0,
  id?: string,
  overrides: Partial<ObstacleEntity> = {}
): ObstacleEntity {
  const uid = id || `obs_${Math.random().toString(36).slice(2, 8)}`;
  switch (kind) {
    case 'ramp':
      return {
        id: uid,
        kind: 'ramp',
        label: 'Climbing Ramp (1.6m high)',
        x,
        z,
        y: overrides.y ?? 0,
        vx: 0,
        massKg: 6500,
        widthM: overrides.widthM ?? 8.0, // length along driving axis
        heightM: overrides.heightM ?? 1.6,
        depthM: overrides.depthM ?? 4.2, // lateral ramp width
        restitution: 0.2,
        staticFixed: true,
        color: overrides.color ?? '#f59e0b',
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
        label: 'Concrete Road Barrier',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 9500,
        widthM: 1.6,
        heightM: 1.4,
        depthM: 5.5,
        restitution: 0.35,
        staticFixed: true,
        color: '#ef4444',
      };
    case 'heavy_block':
      return {
        id: uid,
        kind: 'heavy_block',
        label: 'Heavy Freight Crate (950 kg)',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 950,
        widthM: 2.4,
        heightM: 1.8,
        depthM: 2.4,
        restitution: 0.3,
        staticFixed: false,
        color: '#8b5cf6',
      };
    case 'box':
    default:
      return {
        id: uid,
        kind: 'box',
        label: 'Physics Crate (240 kg)',
        x,
        z,
        y: 0,
        vx: 0,
        massKg: 240,
        widthM: 1.8,
        heightM: 1.5,
        depthM: 1.8,
        restitution: 0.45,
        staticFixed: false,
        color: '#38bdf8',
      };
  }
}

/**
 * Creates initial vehicle world strictly in a PAUSED / READY state
 */
export function createInitialVehicleWorld(
  environment: SimulationEnvironmentId = 'straight_road',
  vehicleKind: VehicleKind = 'sedan'
): VehicleDynamicsWorld {
  const isRailway = environment === 'railway_env';
  const initialKind = isRailway ? 'train' : vehicleKind;

  const primary = createVehicleEntity(initialKind, {
    id: 'veh_primary',
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    isPrimary: true,
  });

  const envProps = ENVIRONMENT_SURFACE_PROPERTIES[environment] || ENVIRONMENT_SURFACE_PROPERTIES.straight_road;

  const defaultObstacles: ObstacleEntity[] = [
    createObstacleEntity('cone', 36, -2.2, 'obs_cone_1'),
    createObstacleEntity('box', 68, 0.2, 'obs_box_1'),
    createObstacleEntity('ramp', 110, 0, 'obs_ramp_1'),
    createObstacleEntity('heavy_block', 160, 0.1, 'obs_block_1'),
  ];

  return {
    timeSec: 0,
    environment,
    gravity: 9.81,
    airDensity: 1.225,
    slopeDeg: envProps.baseGradeDeg,
    throttle: 0, // Starts at 0: paused and ready
    braking: false,
    steerInput: 0,
    handbrake: false,
    vehicles: [primary],
    obstacles: defaultObstacles,
    activeVehicleId: primary.id,
    totalDistanceM: 0,
    collisionCount: 0,
    lastCollisionNote: 'Ready — Use virtual joystick or controls to drive',
    history: [
      {
        t: 0,
        distance: 0,
        speed: 0,
        velocity: 0,
        acceleration: 0,
        netForce: 0,
        steeringAngleDeg: 0,
        brakingForceN: 0,
      },
    ],
    trailPoints: [{ x: 0, y: 0.2, z: 0 }],
  };
}

/**
 * Stable Fixed-Timestep Newtonian Rigid-Body Physics Solver
 */
export function stepVehicleDynamicsWorld(
  prev: VehicleDynamicsWorld,
  dtRaw: number
): VehicleDynamicsWorld {
  const dt = Math.max(0.005, Math.min(0.05, dtRaw));
  const nextTime = prev.timeSec + dt;
  const g = Math.max(0.5, prev.gravity);
  const envProps = ENVIRONMENT_SURFACE_PROPERTIES[prev.environment] || ENVIRONMENT_SURFACE_PROPERTIES.straight_road;
  const slopeRad = (prev.slopeDeg * Math.PI) / 180;

  let collisionCount = prev.collisionCount;
  let lastCollisionNote = prev.lastCollisionNote;
  let totalDistanceM = prev.totalDistanceM;

  const vehicles = prev.vehicles.map((v) => ({ ...v }));
  const obstacles = prev.obstacles.map((o) => ({ ...o }));

  // Step each vehicle using Newton's laws + ramp physics + track-following
  vehicles.forEach((v) => {
    const isControlled = v.id === prev.activeVehicleId;
    const isTrain = v.kind === 'train';

    const rawThrottle = isControlled ? prev.throttle : 0;
    const isBraking = isControlled ? prev.braking || prev.handbrake : false;
    const steerInput = isControlled && !isTrain ? prev.steerInput : 0;

    // Smooth analog front-wheel steering angle
    const targetSteerAngle = steerInput * 0.48; // max ~27.5 deg
    v.steeringAngleRad += (targetSteerAngle - v.steeringAngleRad) * Math.min(1, dt * 8);

    // Ramp check: calculate ramp incline & height at vehicle position
    let rampElevation = 0;
    let rampSlopeRad = 0;
    for (const obs of obstacles) {
      if (obs.kind !== 'ramp') continue;
      const halfW = obs.widthM * 0.5;
      const halfD = obs.depthM * 0.5 + v.widthM * 0.35;
      if (v.x >= obs.x - halfW && v.x <= obs.x + halfW && Math.abs(v.z - obs.z) <= halfD) {
        const progress = Math.max(0, Math.min(1, (v.x - (obs.x - halfW)) / Math.max(0.1, obs.widthM)));
        rampElevation = progress * obs.heightM;
        rampSlopeRad = Math.atan2(obs.heightM, obs.widthM);
        break;
      }
    }

    const effectiveSlopeRad = slopeRad + rampSlopeRad;
    v.pitchRad += (rampSlopeRad - v.pitchRad) * Math.min(1, dt * 10);
    v.y = rampElevation;

    // Engine driving force
    const driveForce = rawThrottle * v.maxDriveForceN;

    // Normal force & rolling friction (surface-dependent)
    const normalForce = v.massKg * g * Math.cos(effectiveSlopeRad);
    const rollingResistance = v.muRolling * envProps.rollingFactor * 10 * normalForce;

    // Gravity slope component (-mg sin θ opposes climbing, accelerates descending)
    const slopeGravityForce = -v.massKg * g * Math.sin(effectiveSlopeRad);

    // Aerodynamic drag force: -0.5 * rho * CdA * v * |v|
    const dragForce = -0.5 * prev.airDensity * v.dragAreaCdA * v.vx * Math.abs(v.vx);

    let frictionForce = 0;
    let appliedBrakeForce = 0;

    const maxBrakeAvailable = prev.handbrake ? v.brakeForceN * 1.35 : v.brakeForceN;

    if (Math.abs(v.vx) > 0.05) {
      frictionForce = -Math.sign(v.vx) * rollingResistance;
      if (isBraking) {
        appliedBrakeForce = -Math.sign(v.vx) * maxBrakeAvailable;
      }
    } else if (Math.abs(driveForce + slopeGravityForce) <= rollingResistance || isBraking) {
      // Static grip holds vehicle stationary
      v.vx = 0;
    } else {
      frictionForce = -Math.sign(driveForce + slopeGravityForce) * rollingResistance;
    }

    const netForce = driveForce + slopeGravityForce + frictionForce + dragForce + appliedBrakeForce;
    const ax = netForce / Math.max(50, v.massKg);

    let nextVx = v.vx + ax * dt;
    // Prevent oscillation around zero under pure braking/friction
    if (isBraking && Math.sign(nextVx) !== Math.sign(v.vx) && Math.abs(v.vx) < 2.0) {
      nextVx = 0;
    }

    const dx = nextVx * dt;
    v.x += dx;

    // Lateral steering dynamics & yaw heading
    if (!isTrain && Math.abs(nextVx) > 0.2) {
      const lateralGrip = envProps.frictionCoeff;
      const turnRate = (nextVx / v.lengthM) * Math.tan(v.steeringAngleRad) * lateralGrip;
      v.yawRad += turnRate * dt;
      v.rollRad = -v.steeringAngleRad * Math.min(0.2, (nextVx * nextVx) / 120);

      const lateralSpeed = nextVx * Math.sin(v.steeringAngleRad) * 0.75;
      const lateralClamp = prev.environment === 'open_test' ? 24 : prev.environment === 'offroad_env' ? 12 : 5.8;
      v.z = Math.max(-lateralClamp, Math.min(lateralClamp, v.z + lateralSpeed * dt));
    } else if (isTrain) {
      // Train tracks strictly constrain lateral position to center line
      v.z = 0;
      v.yawRad = 0;
      v.rollRad = 0;
    }

    // Racing circuit loop wrapping (260m track loop)
    if (prev.environment === 'racing_track') {
      if (v.x > 260) v.x -= 260;
      else if (v.x < -140) v.x = -140;
    }

    v.vx = nextVx;
    v.ax = ax;
    v.netForceN = netForce;
    v.driveForceN = driveForce;
    v.frictionForceN = frictionForce;
    v.dragForceN = dragForce;
    v.slopeForceN = slopeGravityForce;
    v.wheelAngleRad += (v.vx * dt) / 0.36;

    // Update trailing train carriages kinematics
    if (isTrain && v.carriages && v.carriages.length >= 1) {
      v.carriages.forEach((car, cIdx) => {
        const offset = (cIdx + 1) * 12.8;
        car.x = v.x - offset;
        car.z = v.z;
        car.y = v.y;
        car.pitchRad = v.pitchRad;
        car.yawRad = v.yawRad;
      });
    }

    if (v.id === prev.activeVehicleId) {
      totalDistanceM += Math.abs(dx);
    }
  });

  // Step movable physics obstacles with ground friction
  obstacles.forEach((obs) => {
    if (obs.staticFixed || Math.abs(obs.vx) < 0.01) {
      obs.vx = 0;
      return;
    }
    const decel = 0.42 * g * envProps.frictionCoeff;
    const sign = Math.sign(obs.vx);
    obs.vx = Math.abs(obs.vx) <= decel * dt ? 0 : obs.vx - sign * decel * dt;
    obs.x += obs.vx * dt;
  });

  // Collisions: Vehicles vs Obstacles (Rigid body momentum conservation)
  for (const v of vehicles) {
    for (const obs of obstacles) {
      if (obs.kind === 'ramp') continue; // Ramps are driven onto, not collided through

      const hitX = Math.abs(v.x - obs.x) < v.lengthM * 0.5 + obs.widthM * 0.5;
      const hitZ = Math.abs(v.z - obs.z) < v.widthM * 0.5 + obs.depthM * 0.5;
      if (!hitX || !hitZ) continue;

      const relVx = v.vx - obs.vx;
      const approachFromLeft = v.x <= obs.x;
      if ((approachFromLeft && relVx > 0.08) || (!approachFromLeft && relVx < -0.08)) {
        collisionCount += 1;
        if (obs.staticFixed) {
          // Stationary road barrier: elastic restitution reflection
          v.vx = -v.vx * obs.restitution;
          const sep = v.lengthM * 0.5 + obs.widthM * 0.5 + 0.06;
          v.x = approachFromLeft ? obs.x - sep : obs.x + sep;
        } else {
          // 1D elastic / partially inelastic momentum transfer:
          const m1 = v.massKg;
          const m2 = obs.massKg;
          const e = obs.restitution;
          const u1 = v.vx;
          const u2 = obs.vx;
          v.vx = (m1 * u1 + m2 * u2 + m2 * e * (u2 - u1)) / (m1 + m2);
          obs.vx = (m1 * u1 + m2 * u2 + m1 * e * (u1 - u2)) / (m1 + m2);
          const sep = v.lengthM * 0.5 + obs.widthM * 0.5 + 0.08;
          if (approachFromLeft) obs.x = v.x + sep;
          else obs.x = v.x - sep;
        }
        lastCollisionNote = `Impact: ${v.name} collided with ${obs.label} (Δv = ${Math.abs(relVx).toFixed(1)} m/s)`;
      }
    }
  }

  // Collisions: Vehicle vs Vehicle (including Trains)
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      const hitX = Math.abs(a.x - b.x) < (a.lengthM + b.lengthM) * 0.5;
      const hitZ = Math.abs(a.z - b.z) < (a.widthM + b.widthM) * 0.5;
      if (!hitX || !hitZ) continue;

      const approachA = a.x <= b.x;
      const relVx = a.vx - b.vx;
      if ((approachA && relVx > 0.08) || (!approachA && relVx < -0.08)) {
        collisionCount += 1;
        const m1 = a.massKg;
        const m2 = b.massKg;
        const e = 0.52;
        const u1 = a.vx;
        const u2 = b.vx;
        a.vx = (m1 * u1 + m2 * u2 + m2 * e * (u2 - u1)) / (m1 + m2);
        b.vx = (m1 * u1 + m2 * u2 + m1 * e * (u1 - u2)) / (m1 + m2);
        const sep = (a.lengthM + b.lengthM) * 0.5 + 0.12;
        if (approachA) b.x = a.x + sep;
        else a.x = b.x + sep;
        lastCollisionNote = `Vehicle Collision: ${a.name} (${a.massKg}kg) ↔ ${b.name} (${b.massKg}kg)`;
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
        steeringAngleDeg: Number(((active.steeringAngleRad * 180) / Math.PI).toFixed(1)),
        brakingForceN: prev.braking ? Number(active.brakeForceN.toFixed(0)) : 0,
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

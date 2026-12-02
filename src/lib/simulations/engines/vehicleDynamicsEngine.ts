/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Physics Engine: Vehicle Motion & Dynamics (Newtonian Rigid-Body 3D Solver)
 *
 * COORDINATE SYSTEM & ORIENTATION CONVENTION (Explicit & Consistent):
 * - World Axes (Right-Handed, Three.js native):
 *     +Y = Up (elevation in meters)
 *     X, Z = Horizontal plane (meters)
 * - Vehicle-Local Forward Axis:
 *     +Z in vehicle-local space (matches calibrated glTF 2.0 assets).
 * - Heading (yawRad):
 *     Rotation around world +Y axis.
 *     Forward unit vector in XZ = (sin(yawRad), cos(yawRad)).
 *       - yawRad = 0       -> Facing +Z
 *       - yawRad = +PI/2   -> Facing +X (default road heading)
 *       - yawRad = PI      -> Facing -Z
 *       - yawRad = -PI/2   -> Facing -X
 * - Right unit vector in XZ = (-cos(yawRad), sin(yawRad)) [Note: +X in vehicle local is driver-left].
 * - Forward/Reverse Controls:
 *     - Forward moves strictly along +forwardWorld(yawRad, pitchRad).
 *     - Reverse moves strictly along -forwardWorld(yawRad, pitchRad) after braking to 0 if moving forward.
 *     - Steering changes yawRad via bicycle/Ackermann kinematics (NEVER lateral strafing when stationary).
 */

import type { SimulationEnvironmentId } from '../types';

export type VehicleKind = 'sedan' | 'sports' | 'truck' | 'ev' | 'train';
export type ObstacleKind = 'box' | 'ramp' | 'cone' | 'barrier' | 'heavy_block';
export type RoadSurfaceType =
  | 'asphalt'
  | 'racing_asphalt'
  | 'wet_road'
  | 'gravel'
  | 'dirt_offroad'
  | 'grass'
  | 'railway_track';

export interface RoadSurfaceProperties {
  id: RoadSurfaceType;
  label: string;
  frictionCoeff: number;       // Peak tire-road μ
  rollingCoeff: number;        // Rolling resistance coefficient C_rr
  accelResponseFactor: number; // Drivetrain traction transfer efficiency
  brakeResponseFactor: number; // Braking grip multiplier
  lateralGrip: number;         // Cornering resistance against lateral slip
  roughnessAmp: number;        // Vertical micro-bump amplitude (m)
}

export const ROAD_SURFACE_PROPERTIES: Record<RoadSurfaceType, RoadSurfaceProperties> = {
  asphalt: {
    id: 'asphalt',
    label: 'Dry Asphalt',
    frictionCoeff: 0.90,
    rollingCoeff: 0.015,
    accelResponseFactor: 1.0,
    brakeResponseFactor: 1.0,
    lateralGrip: 0.94,
    roughnessAmp: 0.002,
  },
  racing_asphalt: {
    id: 'racing_asphalt',
    label: 'High-Grip Track Tarmac',
    frictionCoeff: 1.08,
    rollingCoeff: 0.012,
    accelResponseFactor: 1.12,
    brakeResponseFactor: 1.14,
    lateralGrip: 1.08,
    roughnessAmp: 0.001,
  },
  wet_road: {
    id: 'wet_road',
    label: 'Wet Asphalt Skid Pad',
    frictionCoeff: 0.56,
    rollingCoeff: 0.022,
    accelResponseFactor: 0.72,
    brakeResponseFactor: 0.58,
    lateralGrip: 0.52,
    roughnessAmp: 0.003,
  },
  gravel: {
    id: 'gravel',
    label: 'Loose Gravel',
    frictionCoeff: 0.50,
    rollingCoeff: 0.055,
    accelResponseFactor: 0.68,
    brakeResponseFactor: 0.54,
    lateralGrip: 0.46,
    roughnessAmp: 0.028,
  },
  dirt_offroad: {
    id: 'dirt_offroad',
    label: 'Off-road Compacted Dirt',
    frictionCoeff: 0.62,
    rollingCoeff: 0.045,
    accelResponseFactor: 0.78,
    brakeResponseFactor: 0.68,
    lateralGrip: 0.60,
    roughnessAmp: 0.036,
  },
  grass: {
    id: 'grass',
    label: 'Grass Shoulder',
    frictionCoeff: 0.36,
    rollingCoeff: 0.068,
    accelResponseFactor: 0.52,
    brakeResponseFactor: 0.42,
    lateralGrip: 0.34,
    roughnessAmp: 0.025,
  },
  railway_track: {
    id: 'railway_track',
    label: 'Steel Rail Track',
    frictionCoeff: 0.28,
    rollingCoeff: 0.004,
    accelResponseFactor: 0.92,
    brakeResponseFactor: 0.48,
    lateralGrip: 1.0,
    roughnessAmp: 0.002,
  },
};

export const ENVIRONMENT_SURFACE_PROPERTIES: Record<
  SimulationEnvironmentId,
  {
    name: string;
    primarySurface: RoadSurfaceType;
    frictionCoeff: number;
    rollingFactor: number;
    isEndless: boolean;
    baseGradeDeg: number;
  }
> = {
  straight_road: {
    name: 'Proving Ground & Skid Track',
    primarySurface: 'asphalt',
    frictionCoeff: ROAD_SURFACE_PROPERTIES.asphalt.frictionCoeff,
    rollingFactor: 0.015,
    isEndless: true,
    baseGradeDeg: 0,
  },
  racing_track: {
    name: 'Apex Racing Circuit',
    primarySurface: 'racing_asphalt',
    frictionCoeff: ROAD_SURFACE_PROPERTIES.racing_asphalt.frictionCoeff,
    rollingFactor: 0.012,
    isEndless: false,
    baseGradeDeg: 0,
  },
  urban_road: {
    name: 'Urban Grid & Crosswalks',
    primarySurface: 'asphalt',
    frictionCoeff: ROAD_SURFACE_PROPERTIES.asphalt.frictionCoeff,
    rollingFactor: 0.017,
    isEndless: false,
    baseGradeDeg: 0,
  },
  mountain_road: {
    name: 'Alpine Pass Switchbacks',
    primarySurface: 'asphalt',
    frictionCoeff: 0.78,
    rollingFactor: 0.024,
    isEndless: false,
    baseGradeDeg: 2,
  },
  railway_env: {
    name: 'Electrified Rail Corridor',
    primarySurface: 'railway_track',
    frictionCoeff: ROAD_SURFACE_PROPERTIES.railway_track.frictionCoeff,
    rollingFactor: 0.004,
    isEndless: false,
    baseGradeDeg: 0,
  },
  offroad_env: {
    name: 'Highland Dirt & Mud Trail',
    primarySurface: 'dirt_offroad',
    frictionCoeff: ROAD_SURFACE_PROPERTIES.dirt_offroad.frictionCoeff,
    rollingFactor: 0.045,
    isEndless: false,
    baseGradeDeg: 1,
  },
  test_track: {
    name: 'Proving Ground',
    primarySurface: 'asphalt',
    frictionCoeff: 0.90,
    rollingFactor: 0.015,
    isEndless: true,
    baseGradeDeg: 0,
  },
  open_test: {
    name: 'Open Arena',
    primarySurface: 'asphalt',
    frictionCoeff: 0.85,
    rollingFactor: 0.018,
    isEndless: true,
    baseGradeDeg: 0,
  },
};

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
  x: number;
  z: number;
  y: number;
  vx: number;           // Signed longitudinal forward velocity along vehicle heading (m/s)
  vzLateral: number;    // Lateral slide speed along right vector (m/s)
  vxWorld: number;      // World X velocity component (m/s)
  vzWorld: number;      // World Z velocity component (m/s)
  ax: number;           // Longitudinal acceleration (m/s^2)
  massKg: number;
  maxDriveForceN: number;
  dragAreaCdA: number;
  muRolling: number;
  brakeForceN: number;
  lengthM: number;
  widthM: number;
  wheelRadiusM: number;
  wheelAngleRad: number;
  steeringAngleRad: number; // Positive = steering LEFT (+yaw around +Y)
  pitchRad: number;         // Nose-up incline angle (radians)
  yawRad: number;           // Heading around world +Y: forward = (sin(yaw), cos(yaw))
  rollRad: number;          // Body roll during cornering
  gear: 'D' | 'R' | 'N';
  surfaceType: RoadSurfaceType;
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
  yawRad?: number;
  vx: number;           // World X velocity for movable objects
  vz?: number;          // World Z velocity for movable objects
  massKg: number;
  widthM: number;       // For ramp: length along local driving axis
  heightM: number;
  depthM: number;       // For ramp: lateral width
  doubleSidedRamp?: boolean;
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
  throttle: number; // -1 (reverse intention) .. 0 .. +1 (forward intention)
  braking: boolean;
  steerInput: number; // -1 left .. +1 right
  handbrake: boolean;
  vehicles: VehicleEntity[];
  obstacles: ObstacleEntity[];
  activeVehicleId: string;
  totalDistanceM: number;
  collisionCount: number;
  lastCollisionNote: string;
  currentSurfaceLabel: string;
  history: VehicleTelemetryPoint[];
  trailPoints: Array<{ x: number; y: number; z: number }>;
}

/**
 * Forward XZ unit vector in World space from heading yawRad (local forward = +Z).
 */
export function getVehicleForwardXZ(yawRad: number): { fx: number; fz: number } {
  return {
    fx: Math.sin(yawRad),
    fz: Math.cos(yawRad),
  };
}

/**
 * Vehicle-right XZ unit vector in World space.
 * Since +Z is forward and +Y is up, cross(+Z, +Y) = +X (left), so right = -X_local = (-cos(yaw), sin(yaw)).
 */
export function getVehicleRightXZ(yawRad: number): { rx: number; rz: number } {
  return {
    rx: -Math.cos(yawRad),
    rz: Math.sin(yawRad),
  };
}

/**
 * Racing circuit closed oval geometry helpers:
 * Two straights at z = -34m and z = +34m between x = -55m and x = +55m, connected by R = 34m semicircles.
 */
export const RACING_HALF_STRAIGHT = 55;
export const RACING_TURN_RADIUS = 34;

export function distanceToRacingTrackCenterline(x: number, z: number): number {
  const cx = Math.max(-RACING_HALF_STRAIGHT, Math.min(RACING_HALF_STRAIGHT, x));
  if (Math.abs(x) <= RACING_HALF_STRAIGHT) {
    return Math.min(Math.abs(z - RACING_TURN_RADIUS), Math.abs(z + RACING_TURN_RADIUS));
  }
  const dx = Math.abs(x) - RACING_HALF_STRAIGHT;
  const distToArcCenter = Math.hypot(dx, z);
  return Math.abs(distToArcCenter - RACING_TURN_RADIUS);
}

/**
 * Mountain road centerline z(x) & elevation y(x) — shared identically between 3D terrain mesh & physics.
 */
export function getMountainRoadCenterZ(x: number): number {
  return Math.sin(x * 0.035) * 14;
}

export function getMountainTerrainElevation(x: number, z: number): number {
  const roadZ = getMountainRoadCenterZ(x);
  const roadY = 3.2 * (1 - Math.cos(x * 0.026)) + Math.max(0, (x - 20) * 0.045);
  const distFromRoad = Math.abs(z - roadZ);
  if (distFromRoad <= 6.2) {
    return roadY;
  }
  const slopeAway = (distFromRoad - 6.2) * (z > roadZ ? 0.24 : -0.18);
  const ridgeNoise = Math.sin(x * 0.09 + z * 0.11) * 0.8;
  return Math.max(-3.5, roadY + slopeAway + ridgeNoise);
}

/**
 * Offroad dirt trail centerline z(x) & undulating dune terrain y(x, z).
 */
export function getOffroadTrailCenterZ(x: number): number {
  return Math.cos(x * 0.04) * 9.5;
}

export function getOffroadTerrainElevation(x: number, z: number): number {
  const trailZ = getOffroadTrailCenterZ(x);
  const dist = Math.abs(z - trailZ);
  const baseUndulation = Math.sin(x * 0.055) * 1.15 + Math.cos(x * 0.025) * 0.9;
  if (dist <= 6.5) {
    return baseUndulation + Math.sin(x * 0.22) * 0.08;
  }
  return baseUndulation + Math.sin(x * 0.08 + z * 0.07) * 1.4 + (dist - 6.5) * 0.12;
}

/**
 * Determines physical surface at world (x, z) for the active environment.
 */
export function getSurfaceAtPosition(
  env: SimulationEnvironmentId,
  x: number,
  z: number
): RoadSurfaceProperties {
  if (env === 'railway_env') {
    return ROAD_SURFACE_PROPERTIES.railway_track;
  }
  if (env === 'racing_track') {
    const dist = distanceToRacingTrackCenterline(x, z);
    if (dist <= 7.2) return ROAD_SURFACE_PROPERTIES.racing_asphalt;
    if (dist <= 10.0) return ROAD_SURFACE_PROPERTIES.gravel;
    return ROAD_SURFACE_PROPERTIES.grass;
  }
  if (env === 'urban_road') {
    const onMainAve = Math.abs(z) <= 7.5;
    const onCrossStreet = Math.abs(x - 60) <= 6.5 || Math.abs(x + 60) <= 6.5;
    if (onMainAve || onCrossStreet) return ROAD_SURFACE_PROPERTIES.asphalt;
    return ROAD_SURFACE_PROPERTIES.gravel;
  }
  if (env === 'mountain_road') {
    const dist = Math.abs(z - getMountainRoadCenterZ(x));
    if (dist <= 6.0) return ROAD_SURFACE_PROPERTIES.asphalt;
    return ROAD_SURFACE_PROPERTIES.gravel;
  }
  if (env === 'offroad_env') {
    const dist = Math.abs(z - getOffroadTrailCenterZ(x));
    if (dist <= 6.5) return ROAD_SURFACE_PROPERTIES.dirt_offroad;
    return ROAD_SURFACE_PROPERTIES.grass;
  }
  // straight_road / test_track / open_test: asphalt track + wet skid pad (x: 42..72, z: -6..6) + gravel strip (x: 82..102, z: 2.5..8)
  if (env === 'straight_road' || env === 'test_track') {
    if (x >= 42 && x <= 72 && Math.abs(z) <= 5.5) {
      return ROAD_SURFACE_PROPERTIES.wet_road;
    }
    if (x >= 80 && x <= 102 && z >= 2.2 && z <= 7.5) {
      return ROAD_SURFACE_PROPERTIES.gravel;
    }
    if (Math.abs(z) <= 7.5) {
      return ROAD_SURFACE_PROPERTIES.asphalt;
    }
    return ROAD_SURFACE_PROPERTIES.grass;
  }
  return ROAD_SURFACE_PROPERTIES.asphalt;
}

/**
 * Evaluates ramp elevation at point (x, z) supporting arbitrary ramp yawRad & smooth up/down bridge profile.
 */
export function getRampHeightAtPoint(x: number, z: number, obs: ObstacleEntity): number | null {
  if (obs.kind !== 'ramp') return null;
  const ryaw = obs.yawRad ?? 0;
  const cos = Math.cos(ryaw);
  const sin = Math.sin(ryaw);
  const dx = x - obs.x;
  const dz = z - obs.z;
  // Rotate world offset into ramp local space (lx along length/widthM, lz across depthM)
  const lx = dx * cos + dz * sin;
  const lz = -dx * sin + dz * cos;

  const halfL = obs.widthM * 0.5;
  const halfD = obs.depthM * 0.5;
  if (Math.abs(lx) > halfL || Math.abs(lz) > halfD) return null;

  if (obs.doubleSidedRamp) {
    // Symmetric bridge ramp: up over first 42%, flat deck 16%, down last 42% (never drops off a cliff!)
    const u = (lx + halfL) / Math.max(0.1, obs.widthM); // 0..1
    if (u <= 0.42) return obs.y + (u / 0.42) * obs.heightM;
    if (u <= 0.58) return obs.y + obs.heightM;
    return obs.y + ((1 - u) / 0.42) * obs.heightM;
  }

  const u = Math.max(0, Math.min(1, (lx + halfL) / Math.max(0.1, obs.widthM)));
  return obs.y + u * obs.heightM;
}

/**
 * Computes continuous ground elevation at (x, z) including base terrain + any ramps.
 */
export function getGroundElevationAtPoint(
  env: SimulationEnvironmentId,
  x: number,
  z: number,
  obstacles: ObstacleEntity[]
): { y: number; onRamp: boolean } {
  let groundY = 0;
  if (env === 'mountain_road') {
    groundY = getMountainTerrainElevation(x, z);
  } else if (env === 'offroad_env') {
    groundY = getOffroadTerrainElevation(x, z);
  }

  let onRamp = false;
  for (const obs of obstacles) {
    if (obs.kind !== 'ramp') continue;
    const ry = getRampHeightAtPoint(x, z, obs);
    if (ry !== null && ry >= groundY - 0.05) {
      if (ry > groundY) {
        groundY = ry;
        onRamp = true;
      }
    }
  }
  return { y: groundY, onRamp };
}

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
    wheelRadiusM: number;
    isTrain?: boolean;
  }
> = {
  sedan: {
    name: 'Veylentra Sedan GT',
    color: '#38bdf8',
    massKg: 1450,
    maxDriveForceN: 6800,
    dragAreaCdA: 0.65,
    brakeForceN: 12500,
    lengthM: 4.9,
    widthM: 2.1,
    wheelRadiusM: 0.34,
  },
  sports: {
    name: 'Aero Hypercar RS',
    color: '#ef4444',
    massKg: 1280,
    maxDriveForceN: 10200,
    dragAreaCdA: 0.52,
    brakeForceN: 16500,
    lengthM: 4.7,
    widthM: 2.05,
    wheelRadiusM: 0.35,
  },
  truck: {
    name: 'Heavy Pickup Hauler',
    color: '#f59e0b',
    massKg: 3400,
    maxDriveForceN: 14200,
    dragAreaCdA: 1.55,
    brakeForceN: 22000,
    lengthM: 5.5,
    widthM: 2.25,
    wheelRadiusM: 0.42,
  },
  ev: {
    name: 'Electric GT Prototype',
    color: '#10b981',
    massKg: 1750,
    maxDriveForceN: 11200,
    dragAreaCdA: 0.50,
    brakeForceN: 14800,
    lengthM: 4.7,
    widthM: 2.14,
    wheelRadiusM: 0.35,
  },
  train: {
    name: 'Diesel Express Train',
    color: '#0284c7',
    massKg: 18500,
    maxDriveForceN: 54000,
    dragAreaCdA: 4.4,
    brakeForceN: 68000,
    lengthM: 15.6,
    widthM: 3.1,
    wheelRadiusM: 0.52,
    isTrain: true,
  },
};

export function createVehicleEntity(
  kind: VehicleKind,
  overrides: Partial<VehicleEntity> = {}
): VehicleEntity {
  const preset = VEHICLE_PRESETS[kind];
  const isTrain = kind === 'train';
  // Default heading faces +X (yawRad = +PI/2 so local +Z nose points toward +X)
  const initialYaw = overrides.yawRad ?? Math.PI / 2;
  const fwd = getVehicleForwardXZ(initialYaw);
  const x0 = overrides.x ?? 0;
  const z0 = overrides.z ?? 0;
  const y0 = overrides.y ?? 0;

  const carriages: TrainCarriage[] | undefined = isTrain
    ? [
        {
          id: `car_1_${Math.random().toString(36).slice(2, 6)}`,
          x: x0 - fwd.fx * 16.0,
          y: y0,
          z: z0 - fwd.fz * 16.0,
          pitchRad: 0,
          yawRad: initialYaw,
          lengthM: 14.4,
          widthM: 2.9,
        },
        {
          id: `car_2_${Math.random().toString(36).slice(2, 6)}`,
          x: x0 - fwd.fx * 31.2,
          y: y0,
          z: z0 - fwd.fz * 31.2,
          pitchRad: 0,
          yawRad: initialYaw,
          lengthM: 14.4,
          widthM: 2.9,
        },
      ]
    : undefined;

  return {
    id: overrides.id || `veh_${Math.random().toString(36).slice(2, 8)}`,
    name: overrides.name || preset.name,
    kind,
    color: overrides.color || preset.color,
    x: x0,
    z: z0,
    y: y0,
    vx: overrides.vx ?? 0,
    vzLateral: 0,
    vxWorld: (overrides.vx ?? 0) * fwd.fx,
    vzWorld: (overrides.vx ?? 0) * fwd.fz,
    ax: 0,
    massKg: overrides.massKg ?? preset.massKg,
    maxDriveForceN: overrides.maxDriveForceN ?? preset.maxDriveForceN,
    dragAreaCdA: overrides.dragAreaCdA ?? preset.dragAreaCdA,
    muRolling: overrides.muRolling ?? (isTrain ? 0.004 : 0.015),
    brakeForceN: overrides.brakeForceN ?? preset.brakeForceN,
    lengthM: preset.lengthM,
    widthM: preset.widthM,
    wheelRadiusM: preset.wheelRadiusM,
    wheelAngleRad: 0,
    steeringAngleRad: 0,
    pitchRad: 0,
    yawRad: initialYaw,
    rollRad: 0,
    gear: 'N',
    surfaceType: 'asphalt',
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
        label: overrides.label || 'Bridge Ramp (1.8m crest)',
        x,
        z,
        y: overrides.y ?? 0,
        yawRad: overrides.yawRad ?? 0,
        vx: 0,
        vz: 0,
        massKg: 6500,
        widthM: overrides.widthM ?? 14.0,
        heightM: overrides.heightM ?? 1.8,
        depthM: overrides.depthM ?? 4.6,
        doubleSidedRamp: overrides.doubleSidedRamp ?? true,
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
        y: overrides.y ?? 0,
        vx: 0,
        vz: 0,
        massKg: 18,
        widthM: 0.75,
        heightM: 0.95,
        depthM: 0.75,
        restitution: 0.55,
        staticFixed: false,
        color: '#fb923c',
      };
    case 'barrier':
      return {
        id: uid,
        kind: 'barrier',
        label: 'Road Barrier',
        x,
        z,
        y: overrides.y ?? 0,
        vx: 0,
        vz: 0,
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
        y: overrides.y ?? 0,
        vx: 0,
        vz: 0,
        massKg: 950,
        widthM: 2.2,
        heightM: 1.8,
        depthM: 2.2,
        restitution: 0.32,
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
        y: overrides.y ?? 0,
        vx: 0,
        vz: 0,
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

function buildObstaclesForEnvironment(env: SimulationEnvironmentId): ObstacleEntity[] {
  if (env === 'racing_track') {
    return [
      createObstacleEntity('cone', 30, 34, 'obs_race_cone_1'),
      createObstacleEntity('ramp', 5, 34, 'obs_race_ramp_1', { heightM: 1.4, widthM: 12 }),
      createObstacleEntity('box', -22, -34, 'obs_race_box_1'),
    ];
  }
  if (env === 'urban_road') {
    return [
      createObstacleEntity('cone', 28, -2.5, 'obs_urb_cone_1'),
      createObstacleEntity('cone', 36, 2.5, 'obs_urb_cone_2'),
      createObstacleEntity('box', 82, 1.0, 'obs_urb_box_1'),
      createObstacleEntity('ramp', 112, -1.8, 'obs_urb_ramp_1', { heightM: 1.5, widthM: 13 }),
    ];
  }
  if (env === 'mountain_road') {
    const z1 = getMountainRoadCenterZ(34);
    const z2 = getMountainRoadCenterZ(76);
    return [
      createObstacleEntity('ramp', 34, z1, 'obs_mnt_ramp_1', {
        y: getMountainTerrainElevation(34, z1),
        heightM: 1.8,
        widthM: 14,
      }),
      createObstacleEntity('box', 76, z2, 'obs_mnt_box_1', {
        y: getMountainTerrainElevation(76, z2),
      }),
    ];
  }
  if (env === 'offroad_env') {
    const z1 = getOffroadTrailCenterZ(30);
    const z2 = getOffroadTrailCenterZ(64);
    const z3 = getOffroadTrailCenterZ(96);
    return [
      createObstacleEntity('heavy_block', 30, z1 + 1.8, 'obs_off_boulder_1', {
        y: getOffroadTerrainElevation(30, z1 + 1.8),
        label: 'Granite Boulder',
        staticFixed: true,
        color: '#78716c',
      }),
      createObstacleEntity('ramp', 64, z2, 'obs_off_ramp_1', {
        y: getOffroadTerrainElevation(64, z2),
        heightM: 2.0,
        widthM: 13,
      }),
      createObstacleEntity('box', 96, z3, 'obs_off_crate_1', {
        y: getOffroadTerrainElevation(96, z3),
      }),
    ];
  }
  if (env === 'railway_env') {
    return [
      createObstacleEntity('barrier', 220, 0, 'obs_rail_end_e', { label: 'East Rail Buffer Stop' }),
      createObstacleEntity('barrier', -160, 0, 'obs_rail_end_w', { label: 'West Rail Buffer Stop' }),
    ];
  }
  // straight_road / test_track / open_test
  return [
    createObstacleEntity('cone', 26, -2.2, 'obs_cone_1'),
    createObstacleEntity('cone', 34, 2.2, 'obs_cone_2'),
    createObstacleEntity('box', 58, 0.0, 'obs_box_1'),
    createObstacleEntity('ramp', 112, 0, 'obs_ramp_1', { heightM: 1.8, widthM: 14 }),
    createObstacleEntity('heavy_block', 162, 0.2, 'obs_block_1'),
  ];
}

function getInitialStartPose(env: SimulationEnvironmentId): { x: number; y: number; z: number; yawRad: number } {
  if (env === 'racing_track') {
    return { x: -30, y: 0, z: 34, yawRad: Math.PI / 2 };
  }
  if (env === 'mountain_road') {
    const z0 = getMountainRoadCenterZ(0);
    return { x: 0, y: getMountainTerrainElevation(0, z0), z: z0, yawRad: Math.PI / 2 };
  }
  if (env === 'offroad_env') {
    const z0 = getOffroadTrailCenterZ(0);
    return { x: 0, y: getOffroadTerrainElevation(0, z0), z: z0, yawRad: Math.PI / 2 };
  }
  return { x: 0, y: 0, z: 0, yawRad: Math.PI / 2 };
}

/**
 * Creates initial vehicle world strictly in a PAUSED / READY state.
 */
export function createInitialVehicleWorld(
  environment: SimulationEnvironmentId = 'straight_road',
  vehicleKind: VehicleKind = 'sedan'
): VehicleDynamicsWorld {
  const isRailway = environment === 'railway_env';
  const initialKind = isRailway ? 'train' : vehicleKind;
  const pose = getInitialStartPose(environment);
  const surface = getSurfaceAtPosition(environment, pose.x, pose.z);

  const primary = createVehicleEntity(initialKind, {
    id: 'veh_primary',
    x: pose.x,
    y: pose.y,
    z: pose.z,
    yawRad: pose.yawRad,
    vx: 0,
    isPrimary: true,
    surfaceType: surface.id,
  });

  const envProps = ENVIRONMENT_SURFACE_PROPERTIES[environment] || ENVIRONMENT_SURFACE_PROPERTIES.straight_road;

  return {
    timeSec: 0,
    environment,
    gravity: 9.81,
    airDensity: 1.225,
    slopeDeg: envProps.baseGradeDeg,
    throttle: 0,
    braking: false,
    steerInput: 0,
    handbrake: false,
    vehicles: [primary],
    obstacles: buildObstaclesForEnvironment(environment),
    activeVehicleId: primary.id,
    totalDistanceM: 0,
    collisionCount: 0,
    lastCollisionNote: 'Ready — Hold Forward (▲) or Reverse (▼) to drive',
    currentSurfaceLabel: surface.label,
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
    trailPoints: [{ x: pose.x, y: pose.y + 0.18, z: pose.z }],
  };
}

/**
 * Stable Fixed-Timestep Newtonian Rigid-Body 3D Physics Solver.
 */
export function stepVehicleDynamicsWorld(
  prev: VehicleDynamicsWorld,
  dtRaw: number
): VehicleDynamicsWorld {
  const dt = Math.max(0.004, Math.min(0.05, dtRaw));
  const nextTime = prev.timeSec + dt;
  const g = Math.max(0.5, prev.gravity);
  const envBaseSlopeRad = (prev.slopeDeg * Math.PI) / 180;

  let collisionCount = prev.collisionCount;
  let lastCollisionNote = prev.lastCollisionNote;
  let totalDistanceM = prev.totalDistanceM;

  const vehicles = prev.vehicles.map((v) => ({ ...v }));
  const obstacles = prev.obstacles.map((o) => ({ ...o }));

  // 1. Update each vehicle along its ACTUAL heading vector forward(yawRad)
  vehicles.forEach((v) => {
    const isControlled = v.id === prev.activeVehicleId;
    const isTrain = v.kind === 'train';

    const rawCmd = isControlled ? prev.throttle : 0; // +1 forward, -1 reverse, 0 coast
    const explicitBrake = isControlled ? prev.braking || prev.handbrake : false;
    const steerInput = isControlled && !isTrain ? prev.steerInput : 0;

    // Front wheel steer angle: steerInput < 0 (Left) => +steerAngle, steerInput > 0 (Right) => -steerAngle
    const targetSteerAngle = -steerInput * 0.52;
    v.steeringAngleRad += (targetSteerAngle - v.steeringAngleRad) * Math.min(1, dt * 9);

    // Current surface properties under vehicle CG
    const surface = getSurfaceAtPosition(prev.environment, v.x, v.z);
    v.surfaceType = surface.id;

    // Sample terrain & ramp height under front & rear axles along vehicle's ACTUAL forward vector
    const fwd = getVehicleForwardXZ(v.yawRad);
    const right = getVehicleRightXZ(v.yawRad);
    const halfWB = v.lengthM * 0.42;

    const frontSample = getGroundElevationAtPoint(
      prev.environment,
      v.x + fwd.fx * halfWB,
      v.z + fwd.fz * halfWB,
      obstacles
    );
    const centerSample = getGroundElevationAtPoint(prev.environment, v.x, v.z, obstacles);
    const rearSample = getGroundElevationAtPoint(
      prev.environment,
      v.x - fwd.fx * halfWB,
      v.z - fwd.fz * halfWB,
      obstacles
    );

    const targetGroundY = Math.max(centerSample.y, (frontSample.y + rearSample.y) * 0.5);
    const localSlopeRad = Math.atan2(frontSample.y - rearSample.y, Math.max(0.5, 2 * halfWB));
    const effectiveSlopeRad = Math.max(-0.55, Math.min(0.55, envBaseSlopeRad + localSlopeRad));

    // Smooth ground contact & suspension pitch tracking (no floating or tunneling through ramps)
    const verticalGap = targetGroundY - v.y;
    if (verticalGap >= 0) {
      // Climbing onto ramp / hill contact: match surface height cleanly
      v.y = targetGroundY;
    } else {
      // Descending ramp or cresting: gravity pulls down quickly, clamped at surface
      const drop = Math.min(Math.abs(verticalGap), 0.5 * g * dt + Math.abs(v.vx) * Math.abs(Math.sin(localSlopeRad)) * dt + 0.12);
      v.y = Math.max(targetGroundY, v.y - drop);
    }
    v.pitchRad += (localSlopeRad - v.pitchRad) * Math.min(1, dt * 14);

    // Transmission & Realistic Braking-Before-Reversing Logic:
    // Moving forward + holding Reverse => apply braking force first until stopped; only then engage Reverse!
    // Moving backward + holding Forward => apply braking force first until stopped; only then engage Drive!
    let effectiveDriveForce = 0;
    let isBraking = explicitBrake;
    const speed = v.vx; // signed speed along forward vector

    if (rawCmd > 0.05) {
      if (speed < -0.35) {
        isBraking = true;
        v.gear = 'D';
      } else {
        v.gear = 'D';
        effectiveDriveForce = rawCmd * v.maxDriveForceN * surface.accelResponseFactor;
      }
    } else if (rawCmd < -0.05) {
      if (speed > 0.35) {
        isBraking = true;
        v.gear = 'R';
      } else {
        v.gear = 'R';
        effectiveDriveForce = rawCmd * v.maxDriveForceN * 0.72 * surface.accelResponseFactor;
      }
    } else {
      v.gear = Math.abs(speed) < 0.08 ? 'N' : v.gear;
    }

    // Normal force N = mg cos(slope)
    const normalForce = v.massKg * g * Math.cos(effectiveSlopeRad);
    const rollingResistance =
      (surface.rollingCoeff + v.muRolling * 0.25) * normalForce;

    // Slope gravity force along heading (-mg sin(slope))
    const slopeGravityForce = -v.massKg * g * Math.sin(effectiveSlopeRad);

    // Aerodynamic drag: -0.5 * rho * CdA * v * |v|
    const dragForce = -0.5 * prev.airDensity * v.dragAreaCdA * speed * Math.abs(speed);

    // Tire traction cap μN
    const maxTireGripN = Math.max(100, normalForce * surface.frictionCoeff);
    const tractionLimitedDrive = Math.max(-maxTireGripN, Math.min(maxTireGripN, effectiveDriveForce));

    const maxBrakeN = Math.min(
      maxTireGripN * 1.05,
      (prev.handbrake ? v.brakeForceN * 1.3 : v.brakeForceN) * surface.brakeResponseFactor
    );

    let frictionForce = 0;
    let appliedBrakeForce = 0;

    if (Math.abs(speed) > 0.06) {
      frictionForce = -Math.sign(speed) * rollingResistance;
      if (isBraking) {
        appliedBrakeForce = -Math.sign(speed) * maxBrakeN;
      }
    } else if (
      (explicitBrake && Math.abs(slopeGravityForce) <= maxBrakeN) ||
      Math.abs(tractionLimitedDrive + slopeGravityForce) <= rollingResistance
    ) {
      v.vx = 0;
      frictionForce = -(tractionLimitedDrive + slopeGravityForce);
    } else {
      frictionForce = -Math.sign(tractionLimitedDrive + slopeGravityForce) * rollingResistance;
    }

    const netForce =
      tractionLimitedDrive + slopeGravityForce + frictionForce + dragForce + appliedBrakeForce;
    const ax = netForce / Math.max(50, v.massKg);

    let nextSpeed = v.vx + ax * dt;
    // Prevent oscillation around 0 under braking or static friction stop
    if (isBraking && v.vx !== 0 && Math.sign(nextSpeed) !== Math.sign(v.vx)) {
      nextSpeed = 0;
    }
    if (explicitBrake && Math.abs(v.vx) <= 0.06 && Math.abs(slopeGravityForce) <= maxBrakeN) {
      nextSpeed = 0;
    }
    if (Math.abs(rawCmd) < 0.02 && !isBraking && Math.abs(v.vx) < 0.12 && Math.abs(slopeGravityForce) < rollingResistance) {
      nextSpeed = 0;
    }

    // Steering & Yaw rotation (purely rotational — NO sideways translation when speed === 0!)
    if (!isTrain && Math.abs(nextSpeed) > 0.08 && Math.abs(v.steeringAngleRad) > 0.002) {
      const wheelbase = Math.max(1.8, v.lengthM * 0.62);
      const lowSpeedBoost = Math.min(1.0, Math.abs(nextSpeed) / 1.5);
      const steerGrip = surface.lateralGrip;
      const yawRate = (nextSpeed / wheelbase) * Math.tan(v.steeringAngleRad) * steerGrip * lowSpeedBoost;
      v.yawRad += yawRate * dt;

      // Subtle centripetal lateral slip & realistic body roll on low-grip surfaces (wet/gravel/grass)
      const desiredLateralSlip = -nextSpeed * Math.sin(v.steeringAngleRad) * Math.max(0, 1 - surface.lateralGrip) * 0.35;
      v.vzLateral += (desiredLateralSlip - v.vzLateral) * Math.min(1, dt * 6);
      v.rollRad += (-Math.sign(v.steeringAngleRad) * Math.min(0.14, (nextSpeed * nextSpeed * Math.abs(v.steeringAngleRad)) / 180) - v.rollRad) * Math.min(1, dt * 8);
    } else {
      v.vzLateral *= Math.max(0, 1 - dt * 10);
      v.rollRad *= Math.max(0, 1 - dt * 8);
    }

    // Integrate displacement strictly along the vehicle's ACTUAL world forward & right vectors!
    const updatedFwd = getVehicleForwardXZ(v.yawRad);
    const updatedRight = getVehicleRightXZ(v.yawRad);
    const vxWorld = updatedFwd.fx * nextSpeed + updatedRight.rx * v.vzLateral;
    const vzWorld = updatedFwd.fz * nextSpeed + updatedRight.rz * v.vzLateral;

    const dxWorld = vxWorld * dt;
    const dzWorld = vzWorld * dt;

    if (isTrain) {
      // Trains remain physically locked onto rail gauge axis (+X / yawRad = PI/2)
      v.yawRad = Math.PI / 2;
      v.z = 0;
      v.vzLateral = 0;
      v.rollRad = 0;
      v.x = Math.max(-150, Math.min(205, v.x + nextSpeed * dt));
      if ((v.x >= 205 && nextSpeed > 0) || (v.x <= -150 && nextSpeed < 0)) {
        nextSpeed = -nextSpeed * 0.35;
        collisionCount += 1;
        lastCollisionNote = `${v.name} reached rail buffer stop`;
      }
    } else {
      v.x += dxWorld;
      v.z += dzWorld;

      // Environment-specific boundary/guardrail constraints (real collision bounce, not silent teleporting)
      if (prev.environment === 'mountain_road') {
        const centerZ = getMountainRoadCenterZ(v.x);
        const maxOffset = 5.4;
        if (Math.abs(v.z - centerZ) > maxOffset) {
          v.z = centerZ + Math.sign(v.z - centerZ) * maxOffset;
          nextSpeed *= 0.72;
          collisionCount += 1;
          lastCollisionNote = `${v.name} grazed mountain guardrail`;
        }
        v.x = Math.max(-40, Math.min(260, v.x));
      } else if (prev.environment === 'urban_road') {
        // Check building/sidewalk block boundaries leaving cross street at x=60 open
        const inCrossStreet = Math.abs(v.x - 60) < 7.2 || Math.abs(v.x + 60) < 7.2;
        if (!inCrossStreet && Math.abs(v.z) > 7.4) {
          v.z = Math.sign(v.z) * 7.4;
          nextSpeed *= 0.65;
          collisionCount += 1;
          lastCollisionNote = `${v.name} bumped urban sidewalk curb`;
        }
        v.z = Math.max(-42, Math.min(42, v.z));
        v.x = Math.max(-95, Math.min(210, v.x));
      } else if (prev.environment === 'racing_track') {
        // Keep within circuit apron + outer barrier radius
        v.x = Math.max(-RACING_HALF_STRAIGHT - RACING_TURN_RADIUS - 11, Math.min(RACING_HALF_STRAIGHT + RACING_TURN_RADIUS + 11, v.x));
        v.z = Math.max(-RACING_TURN_RADIUS - 11, Math.min(RACING_TURN_RADIUS + 11, v.z));
      } else if (prev.environment === 'offroad_env') {
        v.x = Math.max(-50, Math.min(240, v.x));
        v.z = Math.max(-28, Math.min(28, v.z));
      } else {
        v.z = Math.max(-20, Math.min(20, v.z));
      }
    }

    v.vx = nextSpeed;
    v.vxWorld = vxWorld;
    v.vzWorld = vzWorld;
    v.ax = ax;
    v.netForceN = netForce;
    v.driveForceN = tractionLimitedDrive;
    v.frictionForceN = frictionForce - Math.abs(appliedBrakeForce);
    v.dragForceN = dragForce;
    v.slopeForceN = slopeGravityForce;

    // Wheel spin angle ds / R (positive spin rolls wheel forward)
    v.wheelAngleRad += (nextSpeed * dt) / Math.max(0.25, v.wheelRadiusM);

    // Update trailing train coaches
    if (isTrain && v.carriages && v.carriages.length >= 1) {
      const fVec = getVehicleForwardXZ(v.yawRad);
      v.carriages.forEach((car, cIdx) => {
        const offset = (cIdx + 1) * 15.8;
        car.x = v.x - fVec.fx * offset;
        car.z = v.z - fVec.fz * offset;
        car.y = v.y;
        car.pitchRad = v.pitchRad;
        car.yawRad = v.yawRad;
      });
    }

    if (v.id === prev.activeVehicleId) {
      totalDistanceM += Math.hypot(dxWorld, dzWorld);
    }
  });

  // 2. Step movable 2D physics obstacles with ground friction
  obstacles.forEach((obs) => {
    if (obs.staticFixed) {
      obs.vx = 0;
      obs.vz = 0;
      return;
    }
    const vx = obs.vx || 0;
    const vz = obs.vz || 0;
    const spd = Math.hypot(vx, vz);
    if (spd < 0.02) {
      obs.vx = 0;
      obs.vz = 0;
      return;
    }
    const obsSurf = getSurfaceAtPosition(prev.environment, obs.x, obs.z);
    const decel = 0.55 * g * obsSurf.frictionCoeff;
    const nextSpd = Math.max(0, spd - decel * dt);
    const ratio = nextSpd / spd;
    obs.vx = vx * ratio;
    obs.vz = vz * ratio;
    obs.x += obs.vx * dt;
    obs.z += obs.vz * dt;
    obs.y = getGroundElevationAtPoint(prev.environment, obs.x, obs.z, []).y;
  });

  // 3. Rigid-Body 2D XZ Collisions: Vehicles vs Obstacles
  for (const v of vehicles) {
    const fwd = getVehicleForwardXZ(v.yawRad);
    const vRadius = Math.max(v.widthM, v.lengthM * 0.65) * 0.55;
    for (const obs of obstacles) {
      if (obs.kind === 'ramp') continue;
      const oRadius = Math.max(obs.widthM, obs.depthM) * 0.5;
      const dx = obs.x - v.x;
      const dz = obs.z - v.z;
      const dist = Math.hypot(dx, dz);
      const minSep = vRadius + oRadius;
      if (dist >= minSep || dist < 1e-4) continue;

      const nx = dx / dist;
      const nz = dz / dist;
      const relVx = v.vxWorld - (obs.vx || 0);
      const relVz = v.vzWorld - (obs.vz || 0);
      const approachSpeed = relVx * nx + relVz * nz;

      if (approachSpeed > 0.1) {
        collisionCount += 1;
        const overlap = minSep - dist + 0.06;
        if (obs.staticFixed) {
          v.x -= nx * overlap;
          v.z -= nz * overlap;
          const e = obs.restitution;
          const impactLong = Math.max(0, Math.abs(v.vx) * (nx * fwd.fx + nz * fwd.fz));
          const bounceSign = (nx * fwd.fx + nz * fwd.fz) >= 0 ? -1 : 1;
          v.vx = bounceSign * Math.max(0.4, Math.abs(v.vx) * e);
          v.vxWorld = fwd.fx * v.vx;
          v.vzWorld = fwd.fz * v.vx;
          lastCollisionNote = `Impact: ${v.name} hit ${obs.label} (${impactLong.toFixed(1)} m/s)`;
        } else {
          const m1 = v.massKg;
          const m2 = obs.massKg;
          const e = obs.restitution;
          const jImpulse = ((1 + e) * approachSpeed) / (1 / m1 + 1 / m2);
          const v1nx = v.vxWorld - (jImpulse / m1) * nx;
          const v1nz = v.vzWorld - (jImpulse / m1) * nz;
          obs.vx = (obs.vx || 0) + (jImpulse / m2) * nx;
          obs.vz = (obs.vz || 0) + (jImpulse / m2) * nz;
          v.vx = v1nx * fwd.fx + v1nz * fwd.fz;
          v.vxWorld = v1nx;
          v.vzWorld = v1nz;
          obs.x += nx * overlap;
          obs.z += nz * overlap;
          lastCollisionNote = `Impact: ${v.name} struck ${obs.label} (Δv=${approachSpeed.toFixed(1)} m/s)`;
        }
      }
    }
  }

  // 4. Vehicle vs Vehicle Collisions
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      const a = vehicles[i];
      const b = vehicles[j];
      const rA = (a.lengthM + a.widthM) * 0.25;
      const rB = (b.lengthM + b.widthM) * 0.25;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minSep = rA + rB;
      if (dist >= minSep || dist < 1e-4) continue;

      const nx = dx / dist;
      const nz = dz / dist;
      const relVx = a.vxWorld - b.vxWorld;
      const relVz = a.vzWorld - b.vzWorld;
      const approach = relVx * nx + relVz * nz;
      if (approach > 0.1) {
        collisionCount += 1;
        const m1 = a.massKg;
        const m2 = b.massKg;
        const e = 0.52;
        const jImp = ((1 + e) * approach) / (1 / m1 + 1 / m2);
        const fwdA = getVehicleForwardXZ(a.yawRad);
        const fwdB = getVehicleForwardXZ(b.yawRad);

        const aNextVx = a.vxWorld - (jImp / m1) * nx;
        const aNextVz = a.vzWorld - (jImp / m1) * nz;
        const bNextVx = b.vxWorld + (jImp / m2) * nx;
        const bNextVz = b.vzWorld + (jImp / m2) * nz;

        a.vx = aNextVx * fwdA.fx + aNextVz * fwdA.fz;
        b.vx = bNextVx * fwdB.fx + bNextVz * fwdB.fz;
        a.vxWorld = aNextVx;
        a.vzWorld = aNextVz;
        b.vxWorld = bNextVx;
        b.vzWorld = bNextVz;

        const sep = (minSep - dist + 0.1) * 0.5;
        a.x -= nx * sep;
        a.z -= nz * sep;
        b.x += nx * sep;
        b.z += nz * sep;
        lastCollisionNote = `Collision: ${a.name} ↔ ${b.name}`;
      }
    }
  }

  const active = vehicles.find((v) => v.id === prev.activeVehicleId) || vehicles[0];
  const activeSurface = ROAD_SURFACE_PROPERTIES[active?.surfaceType || 'asphalt'];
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
        brakingForceN: prev.braking || (prev.throttle < -0.05 && active.vx > 0.35)
          ? Number(active.brakeForceN.toFixed(0))
          : 0,
      },
    ];
  }

  const lastTrail = prev.trailPoints[prev.trailPoints.length - 1];
  let trailPoints = prev.trailPoints;
  if (!lastTrail || Math.hypot(active.x - lastTrail.x, active.z - lastTrail.z) >= 1.0) {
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
    currentSurfaceLabel: activeSurface.label,
    history,
    trailPoints,
  };
}

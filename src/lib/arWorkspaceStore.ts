/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Responsive Adaptive Layout, Presets, Alignment Snapping,
 * and Lightweight Interaction History Store (no camera frames or biometric logging).
 */

import { useEffect, useState } from 'react';
import type { ArBackgroundPreset, ArSegmentationQuality } from './arBackgroundSegmentation';
import type { GestureCalibrationSettings } from './arHandTrackingEngine';

export type ArDeviceTier = 'small_phone' | 'phone' | 'tablet_portrait' | 'tablet_landscape' | 'desktop';
export type ArPerformanceTier = 'low' | 'balanced' | 'high';

export interface ArViewportMetrics {
  width: number;
  height: number;
  deviceTier: ArDeviceTier;
  orientation: 'portrait' | 'landscape';
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  hasTouch: boolean;
  performanceTier: ArPerformanceTier;
  recommendedDprCap: number;
  recommendedThreeScale: number;
}

export function classifyArDeviceTier(width: number, height: number): ArDeviceTier {
  if (width < 400) return 'small_phone';
  if (width < 640) return 'phone';
  if (width < 1100) {
    return height >= width ? 'tablet_portrait' : 'tablet_landscape';
  }
  return 'desktop';
}

export function computeArViewportMetrics(
  width: number,
  height: number,
  hasTouch = false,
  hardwareConcurrency = 4
): ArViewportMetrics {
  const deviceTier = classifyArDeviceTier(width, height);
  const orientation = height >= width ? 'portrait' : 'landscape';
  const isMobile = deviceTier === 'small_phone' || deviceTier === 'phone';
  const isTablet = deviceTier === 'tablet_portrait' || deviceTier === 'tablet_landscape';
  const isDesktop = deviceTier === 'desktop';

  let performanceTier: ArPerformanceTier = 'balanced';
  if (hardwareConcurrency <= 2 || isMobile) {
    performanceTier = hardwareConcurrency <= 2 ? 'low' : 'balanced';
  } else if (hardwareConcurrency >= 8 && isDesktop) {
    performanceTier = 'high';
  }

  const recommendedDprCap = performanceTier === 'low' ? 1 : isMobile || isTablet ? 1.5 : 2;
  const recommendedThreeScale =
    deviceTier === 'small_phone'
      ? 0.72
      : deviceTier === 'phone'
      ? 0.8
      : deviceTier === 'tablet_portrait'
      ? 0.88
      : deviceTier === 'tablet_landscape'
      ? 0.95
      : 1.0;

  return {
    width,
    height,
    deviceTier,
    orientation,
    isMobile,
    isTablet,
    isDesktop,
    hasTouch,
    performanceTier,
    recommendedDprCap,
    recommendedThreeScale,
  };
}

export function useResponsiveArLayout(): ArViewportMetrics {
  const readMetrics = (): ArViewportMetrics => {
    if (typeof window === 'undefined') {
      return computeArViewportMetrics(1440, 900, false, 8);
    }
    const hasTouch =
      navigator.maxTouchPoints > 0 ||
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    const cores = navigator.hardwareConcurrency || 4;
    return computeArViewportMetrics(window.innerWidth, window.innerHeight, hasTouch, cores);
  };

  const [metrics, setMetrics] = useState<ArViewportMetrics>(readMetrics);

  useEffect(() => {
    const onResize = () => setMetrics(readMetrics());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return metrics;
}

// ---------------------------------------------------------------------------
// Alignment & Snap Utilities (Feature C)
// ---------------------------------------------------------------------------

export interface ArSnapSettings {
  enabled: boolean;
  positionStep: number; // e.g., 0.25 in 3D units or 24px in 2D
  rotationStepDeg: number; // e.g., 15°
  scaleStep: number; // e.g., 0.1
  showGridGuides: boolean;
}

export const DEFAULT_AR_SNAP_SETTINGS: ArSnapSettings = {
  enabled: false,
  positionStep: 0.25,
  rotationStepDeg: 15,
  scaleStep: 0.1,
  showGridGuides: false,
};

export function snapNumericValue(val: number, step: number, enabled: boolean): number {
  if (!enabled || step <= 0) return val;
  return Math.round(val / step) * step;
}

export function snapRotationRadians(rad: number, stepDeg: number, enabled: boolean): number {
  if (!enabled || stepDeg <= 0) return rad;
  const stepRad = (stepDeg * Math.PI) / 180;
  return Math.round(rad / stepRad) * stepRad;
}

// ---------------------------------------------------------------------------
// Workspace Presets & Tenant-Scoped Persistence (Feature A)
// ---------------------------------------------------------------------------

export interface ArTransformState {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  scale: number;
}

export interface ArWorkspacePreset {
  id: string;
  name: string;
  description: string;
  mode: '3d_learning' | 'spatial_veylentra';
  builtIn?: boolean;
  transform: ArTransformState;
  windowRect: { xPct: number; yPct: number; widthPct: number; heightPct: number };
  backgroundPreset: ArBackgroundPreset;
  handFocusMode: boolean;
  segmentationQuality: ArSegmentationQuality;
  keyboardPreferred: boolean;
  presentationMode: boolean;
  snapEnabled: boolean;
}

export const BUILTIN_AR_PRESETS: ArWorkspacePreset[] = [
  {
    id: 'preset-study',
    name: 'Study Workspace',
    description: 'Centered Veylentra website with keyboard ready and crisp dark studio backdrop.',
    mode: 'spatial_veylentra',
    builtIn: true,
    transform: { posX: 0, posY: 0, posZ: 0, rotX: 0, rotY: 0, scale: 1 },
    windowRect: { xPct: 6, yPct: 12, widthPct: 88, heightPct: 74 },
    backgroundPreset: 'dark_studio',
    handFocusMode: true,
    segmentationQuality: 'balanced',
    keyboardPreferred: true,
    presentationMode: false,
    snapEnabled: false,
  },
  {
    id: 'preset-3d-learning',
    name: '3D Learning Workspace',
    description: 'Full live camera AR with unobstructed 3D STEM center stage.',
    mode: '3d_learning',
    builtIn: true,
    transform: { posX: 0, posY: 0, posZ: 0, rotX: 0.15, rotY: 0.3, scale: 1 },
    windowRect: { xPct: 8, yPct: 14, widthPct: 84, heightPct: 70 },
    backgroundPreset: 'original',
    handFocusMode: false,
    segmentationQuality: 'balanced',
    keyboardPreferred: false,
    presentationMode: false,
    snapEnabled: true,
  },
  {
    id: 'preset-presentation',
    name: 'Presentation Workspace',
    description: 'Clean studio background with minimal HUD chrome for demonstrations.',
    mode: '3d_learning',
    builtIn: true,
    transform: { posX: 0, posY: 0.1, posZ: 0, rotX: 0.1, rotY: 0, scale: 1.15 },
    windowRect: { xPct: 4, yPct: 8, widthPct: 92, heightPct: 82 },
    backgroundPreset: 'soft_gradient',
    handFocusMode: true,
    segmentationQuality: 'quality',
    keyboardPreferred: false,
    presentationMode: true,
    snapEnabled: true,
  },
  {
    id: 'preset-website',
    name: 'Website Workspace',
    description: 'Full-height Veylentra web surface with live camera background.',
    mode: 'spatial_veylentra',
    builtIn: true,
    transform: { posX: 0, posY: 0, posZ: 0, rotX: 0, rotY: 0, scale: 1 },
    windowRect: { xPct: 5, yPct: 10, widthPct: 90, heightPct: 78 },
    backgroundPreset: 'original',
    handFocusMode: false,
    segmentationQuality: 'balanced',
    keyboardPreferred: false,
    presentationMode: false,
    snapEnabled: false,
  },
  {
    id: 'preset-minimal',
    name: 'Minimal Workspace',
    description: 'Solid charcoal matte + hand focus mode with only essentials visible.',
    mode: '3d_learning',
    builtIn: true,
    transform: { posX: 0, posY: 0, posZ: 0, rotX: 0, rotY: 0, scale: 1 },
    windowRect: { xPct: 10, yPct: 14, widthPct: 80, heightPct: 70 },
    backgroundPreset: 'solid_slate',
    handFocusMode: true,
    segmentationQuality: 'performance',
    keyboardPreferred: false,
    presentationMode: false,
    snapEnabled: false,
  },
];

function presetStorageKey(schoolId: string, uid: string): string {
  return `veylentra_ar_presets_${schoolId || 'default'}_${uid || 'anon'}`;
}

export function loadSavedArPresets(schoolId: string, uid: string): ArWorkspacePreset[] {
  try {
    const raw = localStorage.getItem(presetStorageKey(schoolId, uid));
    if (!raw) return BUILTIN_AR_PRESETS;
    const custom = JSON.parse(raw);
    if (!Array.isArray(custom)) return BUILTIN_AR_PRESETS;
    return [...BUILTIN_AR_PRESETS, ...custom];
  } catch {
    return BUILTIN_AR_PRESETS;
  }
}

export function saveCustomArPreset(
  schoolId: string,
  uid: string,
  preset: ArWorkspacePreset
): ArWorkspacePreset[] {
  try {
    const raw = localStorage.getItem(presetStorageKey(schoolId, uid));
    const existing: ArWorkspacePreset[] = raw ? JSON.parse(raw) : [];
    const filtered = (Array.isArray(existing) ? existing : []).filter((p) => p.id !== preset.id);
    const nextCustom = [...filtered, { ...preset, builtIn: false }].slice(-12);
    localStorage.setItem(presetStorageKey(schoolId, uid), JSON.stringify(nextCustom));
    return [...BUILTIN_AR_PRESETS, ...nextCustom];
  } catch {
    return BUILTIN_AR_PRESETS;
  }
}

export function calibrationStorageKey(uid: string): string {
  return `veylentra_ar_calibration_${uid || 'anon'}`;
}

export function loadCalibrationSettings(uid: string, defaults: GestureCalibrationSettings): GestureCalibrationSettings {
  try {
    const raw = localStorage.getItem(calibrationStorageKey(uid));
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveCalibrationSettings(uid: string, settings: GestureCalibrationSettings) {
  try {
    localStorage.setItem(calibrationStorageKey(uid), JSON.stringify(settings));
  } catch {}
}

// ---------------------------------------------------------------------------
// Lightweight Session Interaction History (Undo / Redo — Feature F)
// ---------------------------------------------------------------------------

export type ArHistoryEventKind =
  | 'object_selected'
  | 'object_moved'
  | 'object_scaled'
  | 'object_rotated'
  | 'transform_locked'
  | 'transform_unlocked'
  | 'preset_loaded'
  | 'transform_reset';

export interface ArHistoryEntry {
  id: string;
  kind: ArHistoryEventKind;
  label: string;
  timestamp: number;
  snapshot: ArTransformState;
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Adaptive Viewport Layout, Presets, Calibration, Snap & Session History
 *
 * - Responsive viewport classification across small phone, phone, tablet portrait, tablet landscape, and desktop
 * - Tenant- and user-scoped workspace preset persistence in localStorage (zero camera/biometric data saved)
 * - Gesture calibration defaults & validation
 * - Snap & alignment utilities (grid, rotation, centering)
 * - Lightweight Undo/Redo interaction history
 */

import { useCallback, useEffect, useState } from 'react';

export type ArViewportTier =
  | 'small_phone'
  | 'phone'
  | 'tablet_portrait'
  | 'tablet_landscape'
  | 'desktop';

export type ArOrientation = 'portrait' | 'landscape';
export type ArPerformanceTier = 'low' | 'medium' | 'high';

export interface ArViewportMetrics {
  width: number;
  height: number;
  tier: ArViewportTier;
  orientation: ArOrientation;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  hasTouch: boolean;
  isCoarsePointer: boolean;
  performanceTier: ArPerformanceTier;
  dprCap: number;
  maxBottomDockHeightPx: number;
  recommendedModelScale: number;
  recommendedCameraZ: number;
}

export function computeArViewportMetrics(params?: {
  width?: number;
  height?: number;
  hasTouch?: boolean;
  isCoarsePointer?: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  isSoftwareWebGL?: boolean;
}): ArViewportMetrics {
  const width = Math.max(240, Math.round(params?.width ?? (typeof window !== 'undefined' ? window.innerWidth : 1280)));
  const height = Math.max(320, Math.round(params?.height ?? (typeof window !== 'undefined' ? window.innerHeight : 800)));
  const orientation: ArOrientation = width >= height ? 'landscape' : 'portrait';

  let tier: ArViewportTier = 'desktop';
  if (width < 390) {
    tier = 'small_phone';
  } else if (width < 640) {
    tier = 'phone';
  } else if (width < 1024) {
    tier = orientation === 'portrait' ? 'tablet_portrait' : 'tablet_landscape';
  }

  const isPhone = tier === 'small_phone' || tier === 'phone';
  const isTablet = tier === 'tablet_portrait' || tier === 'tablet_landscape';
  const isDesktop = tier === 'desktop';

  const hasTouch =
    params?.hasTouch ??
    (typeof window !== 'undefined' && ('ontouchstart' in window || (navigator?.maxTouchPoints ?? 0) > 0));
  const isCoarsePointer =
    params?.isCoarsePointer ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : isPhone);

  const cores = params?.hardwareConcurrency ?? (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4);
  const mem = params?.deviceMemory ?? (typeof navigator !== 'undefined' ? (navigator as any).deviceMemory || 4 : 4);
  const isSw = Boolean(params?.isSoftwareWebGL);

  let performanceTier: ArPerformanceTier = 'high';
  if (isSw || cores <= 2 || mem <= 2) {
    performanceTier = 'low';
  } else if (isPhone || cores <= 4 || mem <= 4) {
    performanceTier = 'medium';
  }

  const dprCap = performanceTier === 'low' || isPhone ? 1.0 : isTablet ? 1.5 : 2.0;
  const maxBottomDockHeightPx = isPhone ? Math.max(48, Math.round(height * 0.14)) : 68;

  const aspect = width / height;
  const recommendedModelScale = isPhone
    ? orientation === 'portrait'
      ? 0.64
      : 0.72
    : isTablet
      ? 0.78
      : 0.85;
  const recommendedCameraZ = aspect < 0.75 ? 7.6 : aspect < 1.0 ? 6.8 : 6.2;

  return {
    width,
    height,
    tier,
    orientation,
    isPhone,
    isTablet,
    isDesktop,
    hasTouch,
    isCoarsePointer,
    performanceTier,
    dprCap,
    maxBottomDockHeightPx,
    recommendedModelScale,
    recommendedCameraZ,
  };
}

export function useResponsiveArLayout(isSoftwareWebGL = false): ArViewportMetrics {
  const [metrics, setMetrics] = useState<ArViewportMetrics>(() =>
    computeArViewportMetrics({ isSoftwareWebGL })
  );

  useEffect(() => {
    const update = () => {
      setMetrics(
        computeArViewportMetrics({
          width: window.innerWidth,
          height: window.innerHeight,
          isSoftwareWebGL,
        })
      );
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, [isSoftwareWebGL]);

  return metrics;
}

export type ArBackgroundPreset =
  | 'original'
  | 'solid_slate'
  | 'dark_studio'
  | 'light_studio'
  | 'soft_gradient'
  | 'custom_image'
  | 'transparent_cutout';

export type ArSegmentationQuality = 'performance' | 'balanced' | 'quality';

export interface ArGestureCalibration {
  pointerSensitivity: number; // 0.5 .. 1.8
  pinchThreshold: number; // 0.24 .. 0.46
  gestureSmoothing: number; // 0.2 .. 0.8 (higher = responsive, lower = smoother)
  scrollSensitivity: number; // 0.5 .. 2.0
  transformSensitivity: number; // 0.5 .. 2.0
  gestureCooldownMs: number; // 250 .. 900
}

export const DEFAULT_AR_CALIBRATION: ArGestureCalibration = {
  pointerSensitivity: 1.0,
  pinchThreshold: 0.34,
  gestureSmoothing: 0.42,
  scrollSensitivity: 1.0,
  transformSensitivity: 1.0,
  gestureCooldownMs: 500,
};

export interface ArSnapConfig {
  enabled: boolean;
  gridStepMeters: number;
  gridStepPx: number;
  rotationStepDeg: number;
}

export const DEFAULT_AR_SNAP_CONFIG: ArSnapConfig = {
  enabled: false,
  gridStepMeters: 0.25,
  gridStepPx: 24,
  rotationStepDeg: 15,
};

export function snapNumericValue(value: number, step: number, enabled: boolean): number {
  if (!enabled || step <= 0) return value;
  return Math.round(value / step) * step;
}

export function snapRotationRadians(radians: number, stepDeg: number, enabled: boolean): number {
  if (!enabled || stepDeg <= 0) return radians;
  const stepRad = (stepDeg * Math.PI) / 180;
  return Math.round(radians / stepRad) * stepRad;
}

export type ArWorkspacePresetId = 'study' | 'presentation' | '3d_learning' | 'website' | 'minimal' | 'custom';

export interface ArWorkspacePreset {
  id: ArWorkspacePresetId;
  name: string;
  description: string;
  background: ArBackgroundPreset;
  handFocusMode: boolean;
  segmentationQuality: ArSegmentationQuality;
  presentationMode: boolean;
  snapEnabled: boolean;
  autoKeyboardOnFocus: boolean;
  showInspector: boolean;
  websiteRect?: { x: number; y: number; widthPct: number; heightPct: number };
  modelTransform?: { position: [number, number, number]; rotationX: number; rotationY: number; scale: number; explode: number };
  calibration: ArGestureCalibration;
  updatedAt: string;
}

export function getBuiltInArPresets(): ArWorkspacePreset[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'study',
      name: 'Study Workspace',
      description: 'Balanced workspace with inspector open, auto AR keyboard, and grid alignment off.',
      background: 'original',
      handFocusMode: false,
      segmentationQuality: 'balanced',
      presentationMode: false,
      snapEnabled: false,
      autoKeyboardOnFocus: true,
      showInspector: true,
      websiteRect: { x: 24, y: 64, widthPct: 92, heightPct: 82 },
      modelTransform: { position: [0, -0.3, 0], rotationX: 0.12, rotationY: 0.25, scale: 0.85, explode: 0 },
      calibration: { ...DEFAULT_AR_CALIBRATION },
      updatedAt: now,
    },
    {
      id: 'presentation',
      name: 'Presentation Workspace',
      description: 'Clean presentation mode with dark studio hand focus and minimal chrome.',
      background: 'dark_studio',
      handFocusMode: true,
      segmentationQuality: 'balanced',
      presentationMode: true,
      snapEnabled: true,
      autoKeyboardOnFocus: false,
      showInspector: false,
      websiteRect: { x: 16, y: 56, widthPct: 96, heightPct: 86 },
      modelTransform: { position: [0, -0.15, 0], rotationX: 0.08, rotationY: 0.4, scale: 1.0, explode: 0 },
      calibration: { ...DEFAULT_AR_CALIBRATION },
      updatedAt: now,
    },
    {
      id: '3d_learning',
      name: '3D Learning Workspace',
      description: 'Precision snap-aligned 3D inspection with soft gradient backdrop.',
      background: 'soft_gradient',
      handFocusMode: true,
      segmentationQuality: 'quality',
      presentationMode: false,
      snapEnabled: true,
      autoKeyboardOnFocus: true,
      showInspector: true,
      modelTransform: { position: [0, -0.25, 0], rotationX: 0.15, rotationY: 0.3, scale: 0.9, explode: 0.2 },
      calibration: { ...DEFAULT_AR_CALIBRATION },
      updatedAt: now,
    },
    {
      id: 'website',
      name: 'Website Workspace',
      description: 'Full-width Veylentra website surface with smart keyboard and slate backdrop.',
      background: 'solid_slate',
      handFocusMode: true,
      segmentationQuality: 'performance',
      presentationMode: false,
      snapEnabled: false,
      autoKeyboardOnFocus: true,
      showInspector: false,
      websiteRect: { x: 12, y: 58, widthPct: 97, heightPct: 84 },
      calibration: { ...DEFAULT_AR_CALIBRATION },
      updatedAt: now,
    },
    {
      id: 'minimal',
      name: 'Minimal Workspace',
      description: 'Zero distractions with cutout hands and compact navigation.',
      background: 'transparent_cutout',
      handFocusMode: true,
      segmentationQuality: 'performance',
      presentationMode: true,
      snapEnabled: false,
      autoKeyboardOnFocus: true,
      showInspector: false,
      websiteRect: { x: 16, y: 58, widthPct: 96, heightPct: 84 },
      modelTransform: { position: [0, -0.3, 0], rotationX: 0.1, rotationY: 0.2, scale: 0.85, explode: 0 },
      calibration: { ...DEFAULT_AR_CALIBRATION },
      updatedAt: now,
    },
  ];
}

function presetStorageKey(userId?: string, schoolId?: string): string {
  const safeTenant = (schoolId || 'default_school').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeUser = (userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `veylentra_ar_presets_v2:${safeTenant}:${safeUser}`;
}

export function loadSavedArPresets(userId?: string, schoolId?: string): ArWorkspacePreset[] {
  const defaults = getBuiltInArPresets();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(presetStorageKey(userId, schoolId));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const byId = new Map<string, ArWorkspacePreset>();
    defaults.forEach((d) => byId.set(d.id, d));
    parsed.forEach((item) => {
      if (item && typeof item.id === 'string' && typeof item.name === 'string') {
        byId.set(item.id, {
          ...item,
          calibration: { ...DEFAULT_AR_CALIBRATION, ...(item.calibration || {}) },
        });
      }
    });
    return Array.from(byId.values());
  } catch {
    return defaults;
  }
}

export function saveArPresetToStorage(
  preset: ArWorkspacePreset,
  userId?: string,
  schoolId?: string
): ArWorkspacePreset[] {
  const current = loadSavedArPresets(userId, schoolId);
  const next = current.filter((p) => p.id !== preset.id);
  next.push({
    ...preset,
    updatedAt: new Date().toISOString(),
  });
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(presetStorageKey(userId, schoolId), JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

export type ArHistoryActionType =
  | 'object_selected'
  | 'object_moved'
  | 'object_scaled'
  | 'object_rotated'
  | 'transform_locked'
  | 'transform_unlocked'
  | 'preset_loaded'
  | 'window_moved'
  | 'window_resized';

export interface ArHistoryEntry<TState = unknown> {
  id: string;
  action: ArHistoryActionType;
  label: string;
  timestamp: number;
  state: TState;
}

export function useArInteractionHistory<TState>(initialState: TState, maxEntries = 40) {
  const [entries, setEntries] = useState<Array<ArHistoryEntry<TState>>>([
    {
      id: 'init',
      action: 'preset_loaded',
      label: 'Initial state',
      timestamp: Date.now(),
      state: initialState,
    },
  ]);
  const [cursor, setCursor] = useState(0);

  const pushHistory = useCallback(
    (action: ArHistoryActionType, label: string, state: TState) => {
      setEntries((prev) => {
        const sliced = prev.slice(0, cursor + 1);
        const nextEntry: ArHistoryEntry<TState> = {
          id: `${action}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          action,
          label,
          timestamp: Date.now(),
          state,
        };
        const merged = [...sliced, nextEntry];
        if (merged.length > maxEntries) {
          return merged.slice(merged.length - maxEntries);
        }
        return merged;
      });
      setCursor((prevCursor) => {
        const nextIdx = Math.min(maxEntries - 1, prevCursor + 1);
        return nextIdx;
      });
    },
    [cursor, maxEntries]
  );

  const canUndo = cursor > 0;
  const canRedo = cursor < entries.length - 1;

  const undo = useCallback((): TState | null => {
    if (cursor <= 0) return null;
    const nextIdx = cursor - 1;
    setCursor(nextIdx);
    return entries[nextIdx]?.state ?? null;
  }, [cursor, entries]);

  const redo = useCallback((): TState | null => {
    if (cursor >= entries.length - 1) return null;
    const nextIdx = cursor + 1;
    setCursor(nextIdx);
    return entries[nextIdx]?.state ?? null;
  }, [cursor, entries]);

  return {
    entries,
    cursor,
    canUndo,
    canRedo,
    pushHistory,
    undo,
    redo,
  };
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Option B: Full Veylentra Website AR Stage
 *
 * - Renders the ACTUAL complete Veylentra website via authenticated same-origin
 *   iframe (`/?ar_embed=1`), preserving layout, routes, role permissions & tenant isolation
 * - Real-time AR hand pointer hover highlight, stabilized pinch click, two-finger
 *   container scrolling, horizontal carousel/tab swipes & outside-dialog dismissal
 * - Smart AR Virtual Keyboard wired to real embedded inputs with auto top/bottom docking
 *   so inputs are never covered, and strict password masking
 * - Two-Hand Transform Lock state machine with persistent lock + visual border/badge/Unlock
 * - Background Replacement (7 presets) & Hand-Focused Mode via local MediaPipe segmentation
 * - Adaptive Mobile Bottom Dock (<=14% vh on phones), Tablet/Desktop spatial window move/resize,
 *   Workspace Presets, Inspector, Snap Guides, Presentation Focus Mode, Calibration & Undo/Redo
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Eye,
  EyeOff,
  Hand,
  HelpCircle,
  Home,
  Keyboard,
  Lock,
  Maximize,
  Minimize2,
  Move,
  Pause,
  Play,
  Redo2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Undo2,
  Unlock,
} from 'lucide-react';
import type { Task, UserProfile } from '../../../../types';
import type { LearningTwinRouteTarget } from '../../../../lib/learningTwinService';
import { detectSoftwareWebGL } from '../../../../lib/arCapabilityAndGestureEngine';
import type { ArGestureSnapshot } from '../../../../lib/arHandTrackingEngine';
import {
  DEFAULT_AR_CALIBRATION,
  DEFAULT_AR_SNAP_CONFIG,
  loadSavedArPresets,
  saveArPresetToStorage,
  snapNumericValue,
  snapRotationRadians,
  useArInteractionHistory,
  useResponsiveArLayout,
  type ArBackgroundPreset,
  type ArGestureCalibration,
  type ArSegmentationQuality,
  type ArSnapConfig,
  type ArWorkspacePreset,
} from '../../../../lib/arWorkspaceStore';
import { useArCameraAndHandSession } from '../../../../hooks/useArCameraAndHandSession';
import { ArVirtualHandOverlay } from './ArVirtualHandOverlay';
import { ArBackgroundCanvas } from './ArBackgroundCanvas';
import { ArVirtualKeyboard } from './ArVirtualKeyboard';
import { ArControlDrawer, type ArDrawerTab } from './ArControlDrawer';
import {
  activateRealElement,
  applyVirtualKeyToInputElement,
  dispatchHoverToIframe,
  scrollEmbeddedWebsiteAtPoint,
  swipeEmbeddedWebsiteHorizontally,
} from './ArWebsiteBridge';

interface WindowTransformState {
  x: number;
  y: number;
  width: number;
  height: number;
  rotateDeg: number;
  minimized: boolean;
}

interface ArSpatialVeylentraStageProps {
  spatialMode: 'study_focus' | 'full_app';
  useCamera: boolean;
  currentUser: UserProfile | null;
  effectiveRole?: string;
  tasks?: Task[];
  gestureSensitivity: number;
  onChangeGestureSensitivity?: (val: number) => void;
  onNavigateVeylentraTab?: (target: LearningTwinRouteTarget) => void;
  onOpenGuide: (tab?: 'intro' | 'gestures' | 'practice' | 'compatibility') => void;
  onExitAr: () => void;
}

export const ArSpatialVeylentraStage: React.FC<ArSpatialVeylentraStageProps> = ({
  spatialMode,
  useCamera,
  currentUser,
  effectiveRole,
  gestureSensitivity,
  onChangeGestureSensitivity,
  onOpenGuide,
  onExitAr,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const layout = useResponsiveArLayout(isSoftwareGl);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const iframeWrapperRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastHoveredIframeElRef = useRef<HTMLElement | null>(null);
  const lastFocusedInputRef = useRef<HTMLElement | null>(null);
  const wasDraggingRef = useRef(false);

  const initialTabSlug = useMemo(() => {
    if (effectiveRole === 'parent') return 'parent_portal';
    return spatialMode === 'study_focus' ? 'study_hub' : 'dashboard';
  }, [effectiveRole, spatialMode]);

  const [embedUrl] = useState<string>(() => {
    const params = new URLSearchParams();
    params.set('ar_embed', '1');
    params.set('ar_tab', initialTabSlug);
    return `/?${params.toString()}`;
  });

  const [activeRouteLabel, setActiveRouteLabel] = useState<string>(
    spatialMode === 'study_focus' ? 'Study Hub' : 'Dashboard'
  );
  const [iframeLoaded, setIframeLoaded] = useState(false);

  // Camera & Hand Controls
  const [gesturesEnabled, setGesturesEnabled] = useState(useCamera);
  const [gesturesPaused, setGesturesPaused] = useState(false);
  const [showHandSkeleton, setShowHandSkeleton] = useState(true);

  // Calibration, Presets, Background & Focus Mode
  const [calibration, setCalibration] = useState<ArGestureCalibration>(() => ({
    ...DEFAULT_AR_CALIBRATION,
    pointerSensitivity: gestureSensitivity,
  }));
  const [background, setBackground] = useState<ArBackgroundPreset>('original');
  const [handFocusMode, setHandFocusMode] = useState(false);
  const [segmentationQuality, setSegmentationQuality] = useState<ArSegmentationQuality>(
    layout.performanceTier === 'low' ? 'performance' : 'balanced'
  );
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [snapConfig, setSnapConfig] = useState<ArSnapConfig>(DEFAULT_AR_SNAP_CONFIG);
  const [presentationMode, setPresentationMode] = useState(false);
  const [autoKeyboardOnFocus, setAutoKeyboardOnFocus] = useState(true);

  const [presets, setPresets] = useState<ArWorkspacePreset[]>(() =>
    loadSavedArPresets(currentUser?.uid, currentUser?.schoolId)
  );
  const [activePresetId, setActivePresetId] = useState<string>('website');

  // Keyboard & Hover Feedback
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [shiftActive, setShiftActive] = useState(false);
  const [activeInputMeta, setActiveInputMeta] = useState<{
    label: string | null;
    preview: string;
    isPassword: boolean;
    preferTop: boolean;
  }>({ label: null, preview: '', isPassword: false, preferTop: false });

  const [hoverHighlight, setHoverHighlight] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    label: string;
  } | null>(null);

  // Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<ArDrawerTab>('background');

  // Floating Website AR Frame transform
  const computeDefaultWindow = useCallback((): WindowTransformState => {
    const padX = layout.isPhone ? 6 : 20;
    const topY = layout.isPhone ? 46 : 58;
    const bottomReserve = layout.isPhone ? layout.maxBottomDockHeightPx + 10 : 22;
    const width = Math.max(290, layout.width - padX * 2);
    const height = Math.max(300, layout.height - topY - bottomReserve);
    return { x: padX, y: topY, width, height, rotateDeg: 0, minimized: false };
  }, [layout.height, layout.isPhone, layout.maxBottomDockHeightPx, layout.width]);

  const [winTransform, setWinTransform] = useState<WindowTransformState>(() => computeDefaultWindow());
  const winTransformRef = useRef(winTransform);
  useEffect(() => {
    winTransformRef.current = winTransform;
  }, [winTransform]);

  // Refit Website AR frame automatically on viewport/orientation changes
  useEffect(() => {
    setWinTransform((prev) => {
      if (layout.isPhone) return computeDefaultWindow();
      return {
        ...prev,
        x: Math.max(8, Math.min(layout.width - 280, prev.x)),
        y: Math.max(46, Math.min(layout.height - 160, prev.y)),
        width: Math.max(320, Math.min(layout.width - 24, prev.width)),
        height: Math.max(280, Math.min(layout.height - 96, prev.height)),
      };
    });
  }, [layout.width, layout.height, layout.isPhone, computeDefaultWindow]);

  const history = useArInteractionHistory<WindowTransformState>(winTransform);

  // Sync calibration pointerSensitivity from outer setting
  useEffect(() => {
    setCalibration((prev) => ({ ...prev, pointerSensitivity: gestureSensitivity }));
  }, [gestureSensitivity]);

  // Listen to real Veylentra route changes inside the same-origin iframe
  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'VEYLENTRA_AR_ROUTE_CHANGED') {
        const label = String(event.data.tab || 'dashboard').replace(/_/g, ' ');
        setActiveRouteLabel(label.replace(/\b\w/g, (c) => c.toUpperCase()));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Attach real focus listeners inside the embedded Veylentra DOM so touching/clicking any input works seamlessly
  const handleIframeLoad = useCallback(() => {
    setIframeLoaded(true);
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const isInput =
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.getAttribute('contenteditable') === 'true';
      if (!isInput) return;

      lastFocusedInputRef.current = target;
      const rect = target.getBoundingClientRect();
      const frameH = doc.documentElement?.clientHeight || layout.height;
      const preferTop = rect.top > frameH * 0.48;
      const isPw = target instanceof HTMLInputElement && (target.type || '').toLowerCase() === 'password';
      const label =
        target.getAttribute('aria-label') ||
        target.getAttribute('placeholder') ||
        target.getAttribute('name') ||
        'Input field';
      const val =
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
          ? target.value || ''
          : target.textContent || '';

      setActiveInputMeta({ label, preview: val, isPassword: isPw, preferTop });
      if (autoKeyboardOnFocus) {
        setShowKeyboard(true);
      }
    };

    doc.addEventListener('focusin', onFocusIn, true);
  }, [autoKeyboardOnFocus, layout.height]);

  const navigateIframeToTab = useCallback((tab: string, subTab?: string) => {
    const iframeWin = iframeRef.current?.contentWindow;
    if (!iframeWin) return;
    iframeWin.postMessage(
      { type: 'VEYLENTRA_AR_NAVIGATE', target: { tab, subTab } },
      window.location.origin
    );
  }, []);

  // Helper: map AR viewport cursor (0..1) into iframe-local CSS pixels when over Website AR window
  const mapCursorToIframe = useCallback(
    (cursorX: number, cursorY: number) => {
      const container = stageContainerRef.current;
      const frame = iframeRef.current;
      if (!container || !frame) return null;

      const stageRect = container.getBoundingClientRect();
      const clientX = stageRect.left + cursorX * stageRect.width;
      const clientY = stageRect.top + cursorY * stageRect.height;

      const fRect = frame.getBoundingClientRect();
      const inside =
        clientX >= fRect.left &&
        clientX <= fRect.right &&
        clientY >= fRect.top &&
        clientY <= fRect.bottom;

      return {
        clientX,
        clientY,
        insideIframe: inside,
        localX: clientX - fRect.left,
        localY: clientY - fRect.top,
        fRect,
      };
    },
    []
  );

  // Connect all MediaPipe hand gestures + Two-Hand Transform Lock to live Website AR
  const handleGestureFrame = useCallback(
    (snap: ArGestureSnapshot) => {
      if (snap.gesture === 'pause_toggle') {
        setGesturesPaused(snap.paused);
        return;
      }
      if (!snap.trackingActive || snap.paused) {
        setHoverHighlight(null);
        return;
      }

      if (snap.gesture === 'two_hand_lock') {
        history.pushHistory('transform_locked', 'Locked Website AR transform (two fists)', winTransformRef.current);
        return;
      }
      if (snap.gesture === 'two_hand_unlock') {
        history.pushHistory('transform_unlocked', 'Unlocked Website AR transform', winTransformRef.current);
        return;
      }

      if (snap.gesture === 'pinch_release' && wasDraggingRef.current) {
        wasDraggingRef.current = false;
        history.pushHistory('window_moved', 'Moved Website AR window', winTransformRef.current);
        return;
      }

      if (snap.gesture === 'closed_fist' || snap.transformState === 'lock_pending' || snap.transformState === 'unlock_pending') {
        return;
      }

      const mapped = mapCursorToIframe(snap.cursorX, snap.cursorY);
      const iframeDoc = iframeRef.current?.contentDocument || null;
      const iframeWin = iframeRef.current?.contentWindow || null;

      // Hover highlight on real website elements
      if (snap.gesture === 'point' || snap.gesture === 'open_palm') {
        if (mapped?.insideIframe && iframeDoc && iframeWin) {
          const hit = dispatchHoverToIframe(
            iframeDoc,
            iframeWin,
            mapped.localX,
            mapped.localY,
            lastHoveredIframeElRef
          );
          if (hit?.interactiveTarget && hit.rect.width > 0 && hit.rect.height > 0) {
            setHoverHighlight({
              left: mapped.fRect.left + hit.rect.left,
              top: mapped.fRect.top + hit.rect.top,
              width: hit.rect.width,
              height: hit.rect.height,
              label: hit.label,
            });
          } else {
            setHoverHighlight(null);
          }
        } else {
          setHoverHighlight(null);
        }
        return;
      }

      // Pinch Select -> priority 1: AR chrome/keyboard/controls, priority 2: real embedded Website DOM!
      if (snap.gesture === 'pinch') {
        if (mapped) {
          // Temporarily inspect overlay chrome/keyboard above iframe
          const topEl = document.elementFromPoint(mapped.clientX, mapped.clientY) as HTMLElement | null;
          if (topEl && topEl !== iframeRef.current) {
            const clickableChrome = topEl.closest?.('[data-ar-key], button, [role="button"], a, input, label') as HTMLElement | null;
            if (clickableChrome) {
              clickableChrome.click();
              return;
            }
          }

          if (mapped.insideIframe && iframeDoc && iframeWin) {
            const res = activateRealElement(iframeDoc, iframeWin, mapped.localX, mapped.localY);
            if (res.focusedInput) {
              lastFocusedInputRef.current = res.focusedInput;
              const val =
                res.focusedInput instanceof HTMLInputElement || res.focusedInput instanceof HTMLTextAreaElement
                  ? res.focusedInput.value || ''
                  : res.focusedInput.textContent || '';
              setActiveInputMeta({
                label: res.hit?.label || 'Input',
                preview: val,
                isPassword: Boolean(res.hit?.isPassword),
                preferTop: (res.hit?.rect.top ?? 0) > mapped.fRect.height * 0.48,
              });
              if (autoKeyboardOnFocus) {
                setShowKeyboard(true);
              }
            }
          }
        }
        return;
      }

      // Two-finger smooth scroll inside scrollable Veylentra containers
      if (snap.gesture === 'two_finger_scroll') {
        if (iframeDoc && iframeWin && Math.abs(snap.scrollDeltaY) > 0.8) {
          const lx = mapped?.insideIframe ? mapped.localX : (iframeDoc.documentElement?.clientWidth || 600) * 0.5;
          const ly = mapped?.insideIframe ? mapped.localY : (iframeDoc.documentElement?.clientHeight || 500) * 0.5;
          scrollEmbeddedWebsiteAtPoint(iframeDoc, iframeWin, lx, ly, snap.scrollDeltaY);
        }
        return;
      }

      // Horizontal swipe -> horizontal carousel / tab switching inside Website AR
      if (snap.gesture === 'swipe_left' || snap.gesture === 'swipe_right') {
        if (iframeDoc && iframeWin) {
          const lx = mapped?.insideIframe ? mapped.localX : (iframeDoc.documentElement?.clientWidth || 600) * 0.5;
          const ly = mapped?.insideIframe ? mapped.localY : (iframeDoc.documentElement?.clientHeight || 500) * 0.5;
          swipeEmbeddedWebsiteHorizontally(
            iframeDoc,
            iframeWin,
            lx,
            ly,
            snap.gesture === 'swipe_right' ? 'right' : 'left'
          );
        }
        return;
      }

      // Spatial Window Transforms — STRICTLY gated by Two-Hand Transform Lock!
      if (snap.transformLocked) {
        return;
      }

      if (snap.gesture === 'pinch_drag') {
        wasDraggingRef.current = true;
        setWinTransform((prev) => {
          const rawX = prev.x + snap.deltaX * 680;
          const rawY = prev.y + snap.deltaY * 460;
          return {
            ...prev,
            x: Math.max(4, Math.min(layout.width - 240, snapNumericValue(rawX, snapConfig.gridStepPx, snapConfig.enabled))),
            y: Math.max(40, Math.min(layout.height - 140, snapNumericValue(rawY, snapConfig.gridStepPx, snapConfig.enabled))),
          };
        });
      } else if (snap.gesture === 'two_hand_scale') {
        setWinTransform((prev) => ({
          ...prev,
          width: Math.max(300, Math.min(layout.width - 12, Math.round(prev.width * snap.scaleDelta))),
          height: Math.max(260, Math.min(layout.height - 70, Math.round(prev.height * snap.scaleDelta))),
        }));
      } else if (snap.gesture === 'two_hand_rotate') {
        setWinTransform((prev) => {
          const nextRot = prev.rotateDeg + snap.rotateDelta * (180 / Math.PI) * 0.4;
          const snappedRad = snapRotationRadians((nextRot * Math.PI) / 180, snapConfig.rotationStepDeg, snapConfig.enabled);
          const clampedDeg = Math.max(-18, Math.min(18, (snappedRad * 180) / Math.PI));
          return { ...prev, rotateDeg: clampedDeg };
        });
      }
    },
    [autoKeyboardOnFocus, history, layout.height, layout.width, mapCursorToIframe, snapConfig]
  );

  const session = useArCameraAndHandSession({
    enabled: useCamera,
    gesturesEnabled,
    gesturesPaused,
    sensitivity: calibration.pointerSensitivity,
    calibration,
    initialFacing: 'user',
    onGestureFrame: handleGestureFrame,
  });

  const handleExit = useCallback(() => {
    session.stopSession();
    onExitAr();
  }, [session, onExitAr]);

  const handleVirtualKey = (key: string) => {
    const ok = applyVirtualKeyToInputElement(lastFocusedInputRef.current, key, shiftActive);
    if (ok && lastFocusedInputRef.current) {
      const el = lastFocusedInputRef.current;
      const val =
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value || '' : el.textContent || '';
      setActiveInputMeta((prev) => ({ ...prev, preview: val }));
    }
    if (shiftActive && key.length === 1) {
      setShiftActive(false);
    }
  };

  // Manual pointer move & resize for Website AR frame
  const startWindowDrag = (e: React.PointerEvent) => {
    if (session.hudSnapshot.transformLocked) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = winTransform.x;
    const origY = winTransform.y;
    const onMove = (ev: PointerEvent) => {
      const nextX = snapNumericValue(origX + (ev.clientX - startX), snapConfig.gridStepPx, snapConfig.enabled);
      const nextY = snapNumericValue(origY + (ev.clientY - startY), snapConfig.gridStepPx, snapConfig.enabled);
      setWinTransform((prev) => ({
        ...prev,
        x: Math.max(4, Math.min(layout.width - 220, nextX)),
        y: Math.max(38, Math.min(layout.height - 120, nextY)),
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      history.pushHistory('window_moved', 'Moved Website AR frame', winTransformRef.current);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startWindowResize = (e: React.PointerEvent) => {
    if (session.hudSnapshot.transformLocked) return;
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = winTransform.width;
    const origH = winTransform.height;
    const onMove = (ev: PointerEvent) => {
      setWinTransform((prev) => ({
        ...prev,
        width: Math.max(300, Math.min(layout.width - 16, origW + (ev.clientX - startX))),
        height: Math.max(260, Math.min(layout.height - 90, origH + (ev.clientY - startY))),
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      history.pushHistory('window_resized', 'Resized Website AR frame', winTransformRef.current);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleApplyPreset = (preset: ArWorkspacePreset) => {
    setActivePresetId(preset.id);
    setBackground(preset.background);
    setHandFocusMode(preset.handFocusMode);
    setSegmentationQuality(preset.segmentationQuality);
    setPresentationMode(preset.presentationMode);
    setSnapConfig((prev) => ({ ...prev, enabled: preset.snapEnabled }));
    setAutoKeyboardOnFocus(preset.autoKeyboardOnFocus);
    setCalibration({ ...preset.calibration });
    onChangeGestureSensitivity?.(preset.calibration.pointerSensitivity);
    if (preset.websiteRect) {
      setWinTransform({
        x: preset.websiteRect.x,
        y: preset.websiteRect.y,
        width: Math.round((layout.width * preset.websiteRect.widthPct) / 100),
        height: Math.round((layout.height * preset.websiteRect.heightPct) / 100),
        rotateDeg: 0,
        minimized: false,
      });
    }
    history.pushHistory('preset_loaded', `Applied "${preset.name}" preset`, winTransformRef.current);
  };

  const handleSaveCustomPreset = (name: string) => {
    const id = (`custom_${Date.now()}`) as 'custom';
    const nextPreset: ArWorkspacePreset = {
      id,
      name,
      description: 'Saved user Website AR layout, backdrop & calibration.',
      background,
      handFocusMode,
      segmentationQuality,
      presentationMode,
      snapEnabled: snapConfig.enabled,
      autoKeyboardOnFocus,
      showInspector: false,
      websiteRect: {
        x: winTransform.x,
        y: winTransform.y,
        widthPct: Math.round((winTransform.width / Math.max(1, layout.width)) * 100),
        heightPct: Math.round((winTransform.height / Math.max(1, layout.height)) * 100),
      },
      calibration: { ...calibration },
      updatedAt: new Date().toISOString(),
    };
    const updated = saveArPresetToStorage(nextPreset, currentUser?.uid, currentUser?.schoolId);
    setPresets(updated);
    setActivePresetId(id);
  };

  const handleToggleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const isLocked = session.hudSnapshot.transformLocked;

  return (
    <div
      ref={(el) => {
        stageContainerRef.current = el;
        session.containerRef.current = el;
      }}
      className="relative w-full h-full bg-slate-950 overflow-hidden text-slate-100 select-none"
    >
      {/* Layer 0: ALWAYS-MOUNTED Live Camera Video Preview */}
      <video
        ref={session.videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-200 ${
          session.isCameraLive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        } ${session.actualFacing === 'user' ? 'scale-x-[-1]' : ''}`}
      />

      {/* Layer 2: Hand-Focused Mode & Background Replacement Canvas */}
      <ArBackgroundCanvas
        videoRef={session.videoRef}
        snapshotRef={session.snapshotRef}
        isCameraLive={session.isCameraLive}
        mirrorX={session.actualFacing === 'user'}
        background={background}
        handFocusMode={handFocusMode}
        quality={segmentationQuality}
        customImageUrl={customImageUrl}
        isLowPerfDevice={layout.performanceTier === 'low' || isSoftwareGl}
      />

      {!session.isCameraLive && (
        <div
          className="absolute inset-0 z-0"
          style={{
            background:
              'radial-gradient(circle at 25% 20%, rgba(56, 189, 248, 0.14), transparent 50%), radial-gradient(circle at 80% 75%, rgba(99, 102, 241, 0.16), transparent 52%), #020617',
          }}
        />
      )}

      {/* Optional Snap Center Guide Overlay */}
      {snapConfig.enabled && (
        <div className="pointer-events-none absolute inset-0 z-[4]">
          <div className="absolute left-1/2 top-0 bottom-0 w-px border-l border-dashed border-sky-400/25" />
          <div className="absolute top-1/2 left-0 right-0 h-px border-t border-dashed border-sky-400/25" />
        </div>
      )}

      {/* Subtle contrast scrim */}
      <div className="absolute inset-0 bg-slate-950/20 pointer-events-none z-[5]" />

      {/* Presentation Mode Minimal Exit Trigger */}
      {presentationMode && (
        <div className="absolute top-2.5 right-3 z-50 flex items-center gap-1.5">
          {isLocked && (
            <button
              type="button"
              onClick={session.unlockTransform}
              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shadow-lg"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Unlock</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPresentationMode(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-950/90 border border-indigo-400/60 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shadow-lg"
          >
            <Maximize className="w-3.5 h-3.5 text-indigo-400" />
            <span>Exit Focus</span>
          </button>
        </div>
      )}

      {/* Top Spatial Toolbar (compact & hidden in Presentation Mode) */}
      {!presentationMode && (
        <div className="relative z-40 px-2.5 sm:px-3 py-2 bg-slate-950/92 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={handleExit}
              className="px-2.5 py-1.5 rounded-lg bg-rose-950/90 border border-rose-500/50 hover:bg-rose-900 text-rose-100 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit AR</span>
            </button>

            <div className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200 flex items-center gap-1.5 min-w-0">
              <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${isLocked ? 'text-amber-400' : 'text-emerald-400'}`} />
              <span className="truncate max-w-[140px] sm:max-w-[240px]">{session.statusLabel}</span>
            </div>

            <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-indigo-950/70 border border-indigo-500/40 text-[11px] text-indigo-200">
              <span>{activeRouteLabel}</span>
              {currentUser && (
                <span className="text-slate-400">· {effectiveRole || currentUser.role}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Two-Hand Lock / Unlock Quick Indicator */}
            <button
              type="button"
              onClick={isLocked ? session.unlockTransform : session.lockTransform}
              className={`px-2 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                isLocked
                  ? 'bg-amber-600 border-amber-400 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-amber-500/60'
              }`}
              title={isLocked ? 'Unlock Website AR position (or hold both palms open)' : 'Lock Website AR transform (or close both fists)'}
            >
              {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5 text-slate-400" />}
              <span className="hidden md:inline">{isLocked ? 'Locked' : 'Lock'}</span>
            </button>

            {/* Quick Home inside real website */}
            <button
              type="button"
              onClick={() => navigateIframeToTab(effectiveRole === 'parent' ? 'parent_portal' : 'dashboard')}
              className="hidden sm:flex p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
              title="Go to Veylentra Home"
            >
              <Home className="w-3.5 h-3.5 text-sky-400" />
            </button>

            <button
              type="button"
              onClick={() => setShowKeyboard((k) => !k)}
              className={`px-2 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                showKeyboard
                  ? 'bg-indigo-600 border-indigo-400 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keyboard</span>
            </button>

            {/* Desktop/Tablet secondary tools; collapsed on phone into Studio Drawer */}
            {!layout.isPhone && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const prevState = history.undo();
                    if (prevState) setWinTransform(prevState);
                  }}
                  disabled={!history.canUndo}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                  title="Undo"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextState = history.redo();
                    if (nextState) setWinTransform(nextState);
                  }}
                  disabled={!history.canRedo}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                  title="Redo"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                {useCamera && (
                  <button
                    type="button"
                    onClick={session.switchCamera}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                    title="Switch camera"
                  >
                    <Camera className="w-3.5 h-3.5 text-sky-400" />
                  </button>
                )}
                {session.isCameraLive && (
                  <>
                    <button
                      type="button"
                      onClick={() => setGesturesEnabled((v) => !v)}
                      className={`p-1.5 rounded-lg border cursor-pointer ${
                        gesturesEnabled ? 'bg-sky-950 border-sky-500 text-sky-200' : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                      title="Toggle hand tracking"
                    >
                      <Hand className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHandSkeleton((s) => !s)}
                      className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                      title="Toggle hand skeleton"
                    >
                      {showHandSkeleton ? <Eye className="w-3.5 h-3.5 text-sky-400" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGesturesPaused((p) => !p)}
                      className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                      title={gesturesPaused ? 'Resume gestures' : 'Pause gestures'}
                    >
                      {gesturesPaused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
                  title="Fullscreen"
                >
                  <Maximize className="w-3.5 h-3.5 text-slate-300" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setDrawerTab('background');
                setDrawerOpen((o) => !o);
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                drawerOpen ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-sky-500'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Studio</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenGuide('practice')}
              className="hidden sm:flex p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-sky-500 cursor-pointer"
              title="AR Guide & Practice"
            >
              <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            </button>
          </div>
        </div>
      )}

      {session.errorMessage && (
        <div className="relative z-40 mx-auto mt-2 max-w-lg px-3 py-1.5 rounded-lg bg-amber-950/95 border border-amber-500/50 text-amber-200 text-xs flex items-center justify-between gap-2">
          <span>{session.errorMessage}</span>
          {useCamera && (
            <button
              type="button"
              onClick={session.retryCamera}
              className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Lock Guidance Toast Banner when Locked */}
      {isLocked && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded-full bg-amber-950/95 border border-amber-500/70 text-amber-200 text-[11px] font-semibold flex items-center gap-2 shadow-lg">
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          <span>Website AR Locked — Hold both open palms OR</span>
          <button
            type="button"
            onClick={session.unlockTransform}
            className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
          >
            Unlock
          </button>
        </div>
      )}

      {/* Floating Spatial Full Veylentra Website Frame */}
      <div className="relative z-10 w-full h-full pointer-events-none">
        <div
          ref={iframeWrapperRef}
          style={{
            left: `${winTransform.x}px`,
            top: `${winTransform.y}px`,
            width: `${winTransform.width}px`,
            height: winTransform.minimized ? '40px' : `${winTransform.height}px`,
            transform: winTransform.rotateDeg !== 0 ? `rotate(${winTransform.rotateDeg.toFixed(2)}deg)` : undefined,
          }}
          className={`pointer-events-auto absolute rounded-2xl bg-slate-950/95 border-2 shadow-2xl flex flex-col overflow-hidden transition-colors ${
            isLocked ? 'border-amber-500/80 shadow-amber-950/40' : 'border-sky-500/60 shadow-sky-950/30'
          }`}
        >
          {/* Compact Spatial Frame Title / Drag Bar */}
          {!presentationMode && (
            <div
              onPointerDown={startWindowDrag}
              className="px-3 py-1.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0 text-xs">
                <Move className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-bold text-white truncate">Veylentra AR · {activeRouteLabel}</span>
                {isLocked && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/50 text-[10px] font-bold">
                    LOCKED
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = computeDefaultWindow();
                    setWinTransform(next);
                    history.pushHistory('window_resized', 'Centered Website AR frame', next);
                  }}
                  className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
                  title="Center & reset frame"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setWinTransform((prev) => ({ ...prev, minimized: !prev.minimized }))
                  }
                  className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
                  title={winTransform.minimized ? 'Expand' : 'Minimize'}
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Complete Live Authenticated Veylentra Website */}
          {!winTransform.minimized && (
            <div className="relative flex-1 w-full h-full bg-slate-950 overflow-hidden">
              {!iframeLoaded && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-300 bg-slate-950 z-10">
                  <Sparkles className="w-5 h-5 text-sky-400 animate-pulse" />
                  <span>Loading complete interactive Veylentra workspace...</span>
                </div>
              )}
              <iframe
                ref={iframeRef}
                src={embedUrl}
                onLoad={handleIframeLoad}
                title="Complete Veylentra Website in AR"
                className="w-full h-full border-0 bg-slate-950"
              />
            </div>
          )}

          {/* Bottom-Right Manual Resize Corner */}
          {!winTransform.minimized && !layout.isPhone && !isLocked && !presentationMode && (
            <div
              onPointerDown={startWindowResize}
              title="Drag to resize Website AR window"
              className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize z-20 flex items-center justify-center bg-slate-900/80 border-t border-l border-slate-700 rounded-tl-lg text-slate-400 hover:text-sky-300"
            >
              <span className="text-[10px]">◢</span>
            </div>
          )}
        </div>
      </div>

      {/* AR Hovered Interactive Element Bounding Highlight Overlay */}
      {hoverHighlight && session.isCameraLive && gesturesEnabled && (
        <div
          aria-hidden="true"
          style={{
            left: `${hoverHighlight.left}px`,
            top: `${hoverHighlight.top}px`,
            width: `${hoverHighlight.width}px`,
            height: `${hoverHighlight.height}px`,
          }}
          className="pointer-events-none fixed z-[72] rounded-lg border-2 border-sky-400 bg-sky-400/10 shadow-[0_0_12px_rgba(56,189,248,0.45)] transition-all duration-75"
        >
          <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-slate-950/95 border border-sky-400/60 text-[10px] font-semibold text-sky-200 whitespace-nowrap max-w-[200px] truncate">
            {hoverHighlight.label}
          </span>
        </div>
      )}

      {/* Real-Time Virtual AR Hand Canvas floating ABOVE website window */}
      <div className="pointer-events-none fixed inset-0 z-[75]">
        <ArVirtualHandOverlay
          snapshotRef={session.snapshotRef}
          showSkeleton={showHandSkeleton}
          active={session.isCameraLive && gesturesEnabled}
        />
      </div>

      {/* Mobile Compact Bottom Dock (strictly <= 14% viewport height) */}
      {layout.isPhone && !presentationMode && !showKeyboard && (
        <div
          style={{ maxHeight: `${layout.maxBottomDockHeightPx}px` }}
          className="fixed bottom-0 left-0 right-0 z-40 px-2 py-1.5 bg-slate-950/95 border-t border-slate-800 flex items-center justify-around gap-1"
        >
          <button
            type="button"
            onClick={() => setShowKeyboard((k) => !k)}
            className="flex-1 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5 text-sky-400" />
            <span>Keys</span>
          </button>
          <button
            type="button"
            onClick={isLocked ? session.unlockTransform : session.lockTransform}
            className={`flex-1 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
              isLocked ? 'bg-amber-600 border-amber-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-200'
            }`}
          >
            {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{isLocked ? 'Unlock' : 'Lock'}</span>
          </button>
          {useCamera && (
            <button
              type="button"
              onClick={session.switchCamera}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label="Switch Camera"
            >
              <Camera className="w-3.5 h-3.5 text-sky-400" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setDrawerTab('background');
              setDrawerOpen(true);
            }}
            className="flex-1 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Studio</span>
          </button>
        </div>
      )}

      {/* Smart Non-Obscuring AR Virtual Keyboard */}
      <ArVirtualKeyboard
        visible={showKeyboard}
        shiftActive={shiftActive}
        onToggleShift={() => setShiftActive((s) => !s)}
        onKey={handleVirtualKey}
        onClose={() => setShowKeyboard(false)}
        activeInputLabel={activeInputMeta.label}
        activeInputValuePreview={activeInputMeta.preview}
        isPassword={activeInputMeta.isPassword}
        isPhone={layout.isPhone}
        preferTopDock={activeInputMeta.preferTop}
      />

      {/* Unified Studio Controls Drawer (Backdrop/Hand-Focus, Presets, Inspector/Snap/Focus, Calibration/History) */}
      <ArControlDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialTab={drawerTab}
        isPhone={layout.isPhone}
        background={background}
        onChangeBackground={setBackground}
        handFocusMode={handFocusMode}
        onToggleHandFocusMode={() => setHandFocusMode((v) => !v)}
        segmentationQuality={segmentationQuality}
        onChangeSegmentationQuality={setSegmentationQuality}
        onUploadCustomBackground={(url) => setCustomImageUrl(url)}
        hasCustomBackground={Boolean(customImageUrl)}
        presets={presets}
        activePresetId={activePresetId}
        onApplyPreset={handleApplyPreset}
        onSaveCustomPreset={handleSaveCustomPreset}
        inspectorTitle={`Website AR (${activeRouteLabel})`}
        inspectorDetails={[
          { label: 'Position', value: `${Math.round(winTransform.x)}, ${Math.round(winTransform.y)}` },
          { label: 'Size', value: `${winTransform.width} × ${winTransform.height}` },
          { label: 'Tilt Angle', value: `${winTransform.rotateDeg.toFixed(1)}°` },
          { label: 'Viewport', value: `${layout.tier.replace('_', ' ')}` },
        ]}
        snapConfig={snapConfig}
        onChangeSnapConfig={setSnapConfig}
        onCenterAndReset={() => {
          const next = computeDefaultWindow();
          setWinTransform(next);
          history.pushHistory('window_resized', 'Centered Website AR frame', next);
        }}
        presentationMode={presentationMode}
        onTogglePresentationMode={() => {
          setPresentationMode((p) => !p);
          setDrawerOpen(false);
        }}
        transformLocked={isLocked}
        onToggleTransformLock={isLocked ? session.unlockTransform : session.lockTransform}
        calibration={calibration}
        onChangeCalibration={(next) => {
          setCalibration(next);
          onChangeGestureSensitivity?.(next.pointerSensitivity);
        }}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={() => {
          const prev = history.undo();
          if (prev) setWinTransform(prev);
        }}
        onRedo={() => {
          const next = history.redo();
          if (next) setWinTransform(next);
        }}
        historyEntries={history.entries}
      />
    </div>
  );
};

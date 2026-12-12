/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Full Website AR Stage
 *
 * Renders the COMPLETE real Veylentra application inside a movable/resizable/scrollable
 * AR spatial frame (`/?ar_embed=1`, preserving current user auth, role navigation, and tenant
 * isolation), wired to the MediaPipe AR Hand cursor, pinch click, pinch drag, scroll,
 * swipe, element highlighting, focus detection, AR Virtual Keyboard, Background Hand Focus Mode,
 * Two-Hand Transform Lock, Presets, and Responsive Mobile/Tablet/Desktop Layouts.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CameraOff,
  Eye,
  EyeOff,
  Globe,
  Keyboard as KeyboardIcon,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  Sliders,
  SwitchCamera,
  Unlock,
  X,
} from 'lucide-react';
import type { UserProfile } from '../../../../types';
import type { ArGestureSnapshot } from '../../../../lib/arHandTrackingEngine';
import { useArCameraAndHandSession } from '../../../../hooks/useArCameraAndHandSession';
import {
  loadCalibrationSettings,
  loadSavedArPresets,
  saveCalibrationSettings,
  saveCustomArPreset,
  type ArHistoryEntry,
  type ArSnapSettings,
  type ArWorkspacePreset,
  DEFAULT_AR_SNAP_SETTINGS,
  useResponsiveArLayout,
} from '../../../../lib/arWorkspaceStore';
import { ArVirtualHandOverlay } from './ArVirtualHandOverlay';
import { ArVirtualKeyboard } from './ArVirtualKeyboard';
import { ArControlDrawer } from './ArControlDrawer';
import {
  activateRealElement,
  applyVirtualKeyToInputElement,
  getReadableElementLabel,
  hitTestArSurface,
  isEditableTextElement,
  scrollEmbeddedWebsiteAtPoint,
  type ArTargetHighlight,
  type FocusedInputDescriptor,
} from './ArWebsiteBridge';

interface ArSpatialVeylentraStageProps {
  currentUser: UserProfile;
  onExit: () => void;
  onSwitchToThreeDLearning?: () => void;
}

export const ArSpatialVeylentraStage: React.FC<ArSpatialVeylentraStageProps> = ({
  currentUser,
  onExit,
  onSwitchToThreeDLearning,
}) => {
  const layout = useResponsiveArLayout();
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const dragBarRef = useRef<HTMLDivElement | null>(null);

  // Sync current authenticated user context for same-origin embedded website without bypassing RBAC
  const [embedReady, setEmbedReady] = useState(false);
  useEffect(() => {
    try {
      sessionStorage.setItem('veylentra_ar_embed_user', JSON.stringify(currentUser));
    } catch {}
    setEmbedReady(true);
  }, [currentUser]);

  const initialCal = React.useMemo(
    () =>
      loadCalibrationSettings(currentUser.uid, {
        pointerSensitivity: 1.0,
        pinchThreshold: 0.34,
        gestureSmoothing: 0.4,
        scrollSensitivity: 1.0,
        transformSensitivity: 1.0,
        gestureCooldownMs: 480,
      }),
    [currentUser.uid]
  );

  // Window transform & UI state
  const [windowRect, setWindowRect] = useState(() =>
    layout.isMobile
      ? { xPct: 3, yPct: 10, widthPct: 94, heightPct: 76 }
      : layout.isTablet
      ? { xPct: 5, yPct: 11, widthPct: 90, heightPct: 76 }
      : { xPct: 8, yPct: 11, widthPct: 84, heightPct: 76 }
  );
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [snap, setSnap] = useState<ArSnapSettings>(DEFAULT_AR_SNAP_SETTINGS);

  // Presets & History
  const [presets, setPresets] = useState<ArWorkspacePreset[]>(() =>
    loadSavedArPresets(currentUser.schoolId, currentUser.uid)
  );
  const [activePresetId, setActivePresetId] = useState<string | null>('preset-website');
  const [history, setHistory] = useState<ArHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<ArHistoryEntry[]>([]);

  // Target Highlight & Focused Input / AR Virtual Keyboard
  const [highlight, setHighlight] = useState<ArTargetHighlight | null>(null);
  const [focusedInput, setFocusedInput] = useState<FocusedInputDescriptor | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [keyboardDock, setKeyboardDock] = useState<'bottom' | 'top'>('bottom');
  const [dragMode, setDragMode] = useState<'none' | 'window'>('none');
  const [hudStatus, setHudStatus] = useState<string>('Point at any website element, pinch to click, 2 fingers to scroll');

  const focusedInputRef = useRef<FocusedInputDescriptor | null>(null);
  focusedInputRef.current = focusedInput;
  const dragModeRef = useRef(dragMode);
  dragModeRef.current = dragMode;
  const lastLockStateRef = useRef(false);

  const pushHistory = useCallback(
    (kind: ArHistoryEntry['kind'], label: string, rectSnapshot = windowRect) => {
      const entry: ArHistoryEntry = {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        label,
        timestamp: Date.now(),
        snapshot: {
          posX: rectSnapshot.xPct,
          posY: rectSnapshot.yPct,
          posZ: 0,
          rotX: 0,
          rotY: 0,
          scale: rectSnapshot.widthPct / 100,
        },
      };
      setHistory((prev) => [entry, ...prev].slice(0, 30));
      setRedoStack([]);
    },
    [windowRect]
  );

  // Auto-position keyboard so it NEVER covers the focused input field
  const syncKeyboardDockForInput = useCallback((desc: FocusedInputDescriptor) => {
    const vh = window.innerHeight || 800;
    const nextDock = desc.rectInViewport.bottom > vh * 0.56 ? 'top' : 'bottom';
    setKeyboardDock(nextDock);
  }, []);

  // Attach real focusin listener inside the embedded Veylentra iframe
  const attachIframeFocusBridge = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument;
      if (!doc) return;

      const onFocusIn = (ev: FocusEvent) => {
        const target = ev.target as Element | null;
        if (isEditableTextElement(target)) {
          const iRect = iframe.getBoundingClientRect();
          const tr = target.getBoundingClientRect();
          const desc: FocusedInputDescriptor = {
            element: target,
            label: getReadableElementLabel(target),
            isPassword: target instanceof HTMLInputElement && target.type === 'password',
            rectInViewport: {
              top: iRect.top + tr.top,
              bottom: iRect.top + tr.bottom,
            },
          };
          setFocusedInput(desc);
          syncKeyboardDockForInput(desc);
          setKeyboardVisible(true);
        }
      };

      doc.removeEventListener('focusin', onFocusIn as EventListener);
      doc.addEventListener('focusin', onFocusIn as EventListener);
    } catch {
      // Cross-origin boundary guard
    }
  }, [syncKeyboardDockForInput]);

  // Handle virtual keyboard key press -> injects directly into real active DOM input
  const handleVirtualKey = useCallback((key: string) => {
    const active = focusedInputRef.current?.element;
    if (active && active.isConnected) {
      applyVirtualKeyToInputElement(active, key);
      return;
    }
    // Fallback: check current activeElement inside iframe or main document
    try {
      const iframeDoc = iframeRef.current?.contentDocument;
      const candidate =
        (iframeDoc?.activeElement && isEditableTextElement(iframeDoc.activeElement)
          ? iframeDoc.activeElement
          : null) ||
        (document.activeElement && isEditableTextElement(document.activeElement)
          ? document.activeElement
          : null);
      if (candidate) {
        applyVirtualKeyToInputElement(candidate, key);
      }
    } catch {}
  }, []);

  const lastHighlightCheckRef = useRef(0);

  const handleGestureFrame = useCallback(
    (snapFrame: ArGestureSnapshot) => {
      // Sync Transform Lock events into history log
      if (snapFrame.transformLocked !== lastLockStateRef.current) {
        lastLockStateRef.current = snapFrame.transformLocked;
        pushHistory(
          snapFrame.transformLocked ? 'transform_locked' : 'transform_unlocked',
          snapFrame.transformLocked ? 'Locked website frame transform' : 'Unlocked website frame transform'
        );
      }

      if (!snapFrame.trackingActive || snapFrame.paused) {
        setHighlight(null);
        return;
      }

      const root = stageRootRef.current;
      const rect = root?.getBoundingClientRect();
      const vw = rect?.width || window.innerWidth;
      const vh = rect?.height || window.innerHeight;
      const clientX = (rect?.left || 0) + snapFrame.cursorX * vw;
      const clientY = (rect?.top || 0) + snapFrame.cursorY * vh;

      // Throttle live hover hit-testing slightly (~25Hz) so scrolling & rendering stay buttery
      if (snapFrame.timestamp - lastHighlightCheckRef.current > 36) {
        lastHighlightCheckRef.current = snapFrame.timestamp;
        const hit = hitTestArSurface({
          clientX,
          clientY,
          iframeEl: iframeRef.current,
        });
        setHighlight(hit.highlight);
      }

      // Handle Pinch Click on real DOM target (Website element, AR Keyboard key, or HUD button)
      if (snapFrame.gesture === 'pinch') {
        // Check if cursor is on the movable spatial window top handle
        const barEl = dragBarRef.current;
        if (barEl && !snapFrame.transformLocked) {
          const br = barEl.getBoundingClientRect();
          if (
            clientX >= br.left &&
            clientX <= br.right &&
            clientY >= br.top &&
            clientY <= br.bottom
          ) {
            setDragMode('window');
            setHudStatus('Grabbed Website bar — move hand to reposition');
            return;
          }
        }

        const hit = hitTestArSurface({
          clientX,
          clientY,
          iframeEl: iframeRef.current,
        });

        if (hit.target) {
          const res = activateRealElement(hit.target, clientX, clientY, iframeRef.current);
          if (res.focusedInput) {
            setFocusedInput(res.focusedInput);
            syncKeyboardDockForInput(res.focusedInput);
            setKeyboardVisible(true);
            setHudStatus(`Focused "${res.focusedInput.label}" — AR Keyboard ready`);
          } else {
            setHudStatus(`Activated "${hit.highlight?.label || 'element'}"`);
          }
        }
      }

      // Handle Pinch Drag (window repositioning or range sliders — respects Transform Lock!)
      if (snapFrame.gesture === 'pinch_drag') {
        if (dragModeRef.current === 'window' && !snapFrame.transformLocked) {
          setWindowRect((prev) => ({
            ...prev,
            xPct: Math.max(0, Math.min(100 - prev.widthPct, prev.xPct + snapFrame.deltaX * 100)),
            yPct: Math.max(6, Math.min(80, prev.yPct + snapFrame.deltaY * 100)),
          }));
        }
      }

      if (snapFrame.gesture === 'pinch_release' && dragModeRef.current === 'window') {
        setDragMode('none');
        pushHistory('object_moved', 'Repositioned Website AR frame');
      }

      // Handle Two-Finger Scroll inside real website
      if (snapFrame.gesture === 'two_finger_scroll' && Math.abs(snapFrame.scrollDeltaY) > 0.002) {
        const pxDelta = snapFrame.scrollDeltaY * vh * 1.45;
        scrollEmbeddedWebsiteAtPoint(iframeRef.current, clientX, clientY, pxDelta);
        setHudStatus(pxDelta > 0 ? 'Scrolling website down' : 'Scrolling website up');
      }

      // Handle Two-Hand Scale to resize Website AR frame (respects Transform Lock!)
      if (snapFrame.gesture === 'two_hand_scale' && !snapFrame.transformLocked) {
        setWindowRect((prev) => {
          const nextW = Math.max(46, Math.min(98, prev.widthPct * snapFrame.scaleDelta));
          const nextH = Math.max(44, Math.min(86, prev.heightPct * snapFrame.scaleDelta));
          return {
            ...prev,
            widthPct: nextW,
            heightPct: nextH,
            xPct: Math.max(1, Math.min(99 - nextW, (100 - nextW) / 2)),
          };
        });
        setHudStatus('Resizing Website AR frame');
      }

      // Handle Swipe Left/Right for website browser history navigation
      if (snapFrame.gesture === 'swipe_left') {
        try {
          iframeRef.current?.contentWindow?.history.back();
          setHudStatus('Swipe left — previous website page');
        } catch {}
      } else if (snapFrame.gesture === 'swipe_right') {
        try {
          iframeRef.current?.contentWindow?.history.forward();
          setHudStatus('Swipe right — next website page');
        } catch {}
      }
    },
    [pushHistory, syncKeyboardDockForInput]
  );

  const session = useArCameraAndHandSession({
    enabled: true,
    initialFacing: 'user',
    initialCalibration: initialCal,
    onFrame: handleGestureFrame,
  });

  const bindStageContainer = useCallback(
    (node: HTMLDivElement | null) => {
      stageRootRef.current = node;
      (session.containerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    },
    [session.containerRef]
  );

  const handleApplyPreset = (preset: ArWorkspacePreset) => {
    setActivePresetId(preset.id);
    setWindowRect(preset.windowRect);
    session.setBackgroundConfig((prev) => ({
      ...prev,
      preset: preset.backgroundPreset,
      handFocusMode: preset.handFocusMode,
      quality: preset.segmentationQuality,
    }));
    setKeyboardVisible(preset.keyboardPreferred);
    setPresentationMode(preset.presentationMode);
    setSnap((prev) => ({ ...prev, enabled: preset.snapEnabled }));
    pushHistory('preset_loaded', `Loaded preset: ${preset.name}`, preset.windowRect);
  };

  const handleSaveCustomPreset = (name: string) => {
    const custom: ArWorkspacePreset = {
      id: `custom-${Date.now()}`,
      name,
      description: 'Saved Website AR configuration',
      mode: 'spatial_veylentra',
      transform: {
        posX: windowRect.xPct,
        posY: windowRect.yPct,
        posZ: 0,
        rotX: 0,
        rotY: 0,
        scale: windowRect.widthPct / 100,
      },
      windowRect,
      backgroundPreset: session.backgroundConfig.preset,
      handFocusMode: session.backgroundConfig.handFocusMode,
      segmentationQuality: session.backgroundConfig.quality,
      keyboardPreferred: keyboardVisible,
      presentationMode,
      snapEnabled: snap.enabled,
    };
    const nextList = saveCustomArPreset(currentUser.schoolId, currentUser.uid, custom);
    setPresets(nextList);
    setActivePresetId(custom.id);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const [latest, ...rest] = history;
    setRedoStack((r) => [latest, ...r]);
    setHistory(rest);
    setWindowRect((prev) => ({
      ...prev,
      xPct: latest.snapshot.posX,
      yPct: latest.snapshot.posY,
      widthPct: Math.max(46, Math.min(98, latest.snapshot.scale * 100)),
    }));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    setRedoStack(rest);
    setHistory((h) => [next, ...h]);
    setWindowRect((prev) => ({
      ...prev,
      xPct: next.snapshot.posX,
      yPct: next.snapshot.posY,
      widthPct: Math.max(46, Math.min(98, next.snapshot.scale * 100)),
    }));
  };

  const togglePresentation = () => {
    setPresentationMode((prev) => {
      const next = !prev;
      if (next && stageRootRef.current?.requestFullscreen) {
        stageRootRef.current.requestFullscreen().catch(() => {});
      } else if (!next && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  };

  const hasCustomBackground =
    session.backgroundConfig.handFocusMode || session.backgroundConfig.preset !== 'original';

  return (
    <div
      ref={bindStageContainer}
      data-testid="ar-website-stage"
      className="fixed inset-0 z-50 bg-slate-950 overflow-hidden select-none"
    >
      {/* LAYER 0: Permanently mounted live camera <video> */}
      <video
        ref={session.videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover z-0 ${
          session.mirrorX ? '-scale-x-100' : ''
        } ${hasCustomBackground ? 'opacity-0' : 'opacity-100'}`}
      />

      {/* LAYER 0.5: Background Replacement & Hand Focus Segmentation Canvas */}
      <canvas
        ref={session.bgCanvasRef}
        data-testid="ar-background-canvas"
        className={`absolute inset-0 w-full h-full pointer-events-none z-[1] ${
          hasCustomBackground ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* LAYER 1: COMPLETE REAL VEYLENTRA WEBSITE AR WINDOW */}
      <div
        data-testid="ar-website-window"
        style={{
          left: presentationMode ? '2%' : `${windowRect.xPct}%`,
          top: presentationMode ? '6%' : `${windowRect.yPct}%`,
          width: presentationMode ? '96%' : `${windowRect.widthPct}%`,
          height: presentationMode ? '88%' : `${windowRect.heightPct}%`,
        }}
        className={`absolute z-10 flex flex-col rounded-2xl overflow-hidden shadow-2xl border transition-[border-color] ${
          session.transformLocked
            ? 'border-amber-400/80 ring-2 ring-amber-400/30'
            : 'border-sky-500/40'
        } bg-slate-950/90`}
      >
        {/* Spatial Window Drag Handle */}
        <div
          ref={dragBarRef}
          data-ar-clickable="true"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement)?.closest('button')) return;
            if (session.transformLocked) {
              setHudStatus('Transform Locked — unlock before moving Website window');
              return;
            }
            const startX = e.clientX;
            const startY = e.clientY;
            const origX = windowRect.xPct;
            const origY = windowRect.yPct;
            const onMove = (ev: PointerEvent) => {
              const vw = window.innerWidth || 1000;
              const vh = window.innerHeight || 800;
              const dxPct = ((ev.clientX - startX) / vw) * 100;
              const dyPct = ((ev.clientY - startY) / vh) * 100;
              setWindowRect((prev) => ({
                ...prev,
                xPct: Math.max(0, Math.min(100 - prev.widthPct, origX + dxPct)),
                yPct: Math.max(6, Math.min(80, origY + dyPct)),
              }));
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              pushHistory('object_moved', 'Moved Website AR window');
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          }}
          className="h-9 px-3 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="font-semibold text-white truncate">
              Veylentra Live Website AR · {currentUser.role}
            </span>
            {session.transformLocked && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 shrink-0">
                <Lock className="w-3 h-3" />
                Locked
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-ar-clickable="true"
              onClick={() => iframeRef.current?.contentWindow?.history.back()}
              className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title="Back"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-ar-clickable="true"
              onClick={() => iframeRef.current?.contentWindow?.location.reload()}
              className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title="Reload Website"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Embedded Complete Same-Origin Website */}
        {embedReady && (
          <iframe
            ref={iframeRef}
            data-testid="ar-website-iframe"
            title="Veylentra Full Website AR"
            src="/?ar_embed=1"
            onLoad={attachIframeFocusBridge}
            className="w-full flex-1 bg-slate-950 border-0"
          />
        )}
      </div>

      {/* LAYER 2: 60FPS VIRTUAL AR HAND SKELETON & CURSOR OVERLAY */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        <ArVirtualHandOverlay
          snapshotRef={session.snapshotRef}
          showSkeleton={showSkeleton}
          dprCap={layout.recommendedDprCap}
        />
      </div>

      {/* LAYER 2.5: REAL DOM ELEMENT TARGET HIGHLIGHT RING */}
      {highlight && (
        <div
          data-testid="ar-target-highlight"
          style={{
            left: highlight.x,
            top: highlight.y,
            width: Math.max(12, highlight.width),
            height: Math.max(12, highlight.height),
          }}
          className="fixed z-[25] pointer-events-none rounded-lg border-2 border-emerald-400 bg-emerald-400/10 transition-all duration-75"
        >
          <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-slate-950/90 border border-emerald-400/50 text-[10px] font-semibold text-emerald-300 whitespace-nowrap">
            {highlight.label}
          </span>
        </div>
      )}

      {/* Camera Error Banner */}
      {session.phase === 'camera_error' && (
        <div
          data-ar-hud="true"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-40 max-w-md w-[92vw] p-3.5 rounded-xl bg-rose-950/95 border border-rose-500/50 flex items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-rose-100">
            <CameraOff className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{session.errorDetail || 'Camera unavailable — Website AR works via touch/mouse too.'}</span>
          </div>
          <button
            type="button"
            onClick={session.retryCamera}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* TOP COMPACT STATUS BAR (Presentation mode shows minimal exit only) */}
      {!presentationMode ? (
        <div
          data-ar-hud="true"
          className="fixed top-2 inset-x-2 sm:inset-x-4 z-30 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-950/88 border border-slate-800/90 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-sky-400 shrink-0">Website AR</span>
            <span className="text-slate-600 hidden sm:inline">·</span>
            <span className="text-slate-300 truncate text-[11px]">{hudStatus}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onSwitchToThreeDLearning && !layout.isMobile && (
              <button
                type="button"
                data-ar-clickable="true"
                onClick={onSwitchToThreeDLearning}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold cursor-pointer"
              >
                3D Learning
              </button>
            )}
            <button
              type="button"
              data-ar-clickable="true"
              onClick={session.switchCamera}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer"
              title="Switch Camera"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="ar-exit-btn"
              data-ar-clickable="true"
              onClick={() => {
                session.stopSession();
                onExit();
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          data-ar-clickable="true"
          onClick={togglePresentation}
          className="fixed top-3 right-3 z-40 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
        >
          <Minimize2 className="w-3.5 h-3.5 text-sky-400" />
          <span>Exit Focus Mode</span>
        </button>
      )}

      {/* BOTTOM RESPONSIVE DOCK (Kept <= 14% viewport height on mobile) */}
      {!presentationMode && (
        <div
          data-ar-hud="true"
          className="fixed bottom-2 left-1/2 -translate-x-1/2 z-30 max-w-[96vw] flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-slate-950/92 border border-slate-800 shadow-2xl overflow-x-auto text-xs"
        >
          <button
            type="button"
            data-testid="ar-lock-toggle-btn"
            data-ar-clickable="true"
            onClick={() => session.setTransformLocked(!session.transformLocked)}
            className={`min-h-[38px] px-3 rounded-xl font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              session.transformLocked
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
            }`}
          >
            {session.transformLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{session.transformLocked ? 'Unlock' : 'Lock Frame'}</span>
          </button>

          <button
            type="button"
            data-testid="ar-keyboard-toggle"
            data-ar-clickable="true"
            onClick={() => setKeyboardVisible((v) => !v)}
            className={`min-h-[38px] px-3 rounded-xl font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              keyboardVisible
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
            }`}
          >
            <KeyboardIcon className="w-3.5 h-3.5" />
            <span>{layout.isMobile ? 'Keys' : 'AR Keyboard'}</span>
          </button>

          <button
            type="button"
            data-ar-clickable="true"
            onClick={() => setShowSkeleton((v) => !v)}
            className="min-h-[38px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showSkeleton ? <Eye className="w-3.5 h-3.5 text-sky-400" /> : <EyeOff className="w-3.5 h-3.5" />}
            {!layout.isMobile && <span>Hand</span>}
          </button>

          {!layout.isMobile && (
            <button
              type="button"
              data-ar-clickable="true"
              onClick={togglePresentation}
              className="min-h-[38px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Focus</span>
            </button>
          )}

          <button
            type="button"
            data-testid="ar-controls-drawer-btn"
            data-ar-clickable="true"
            onClick={() => setDrawerOpen((v) => !v)}
            className={`min-h-[38px] px-3 rounded-xl font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              drawerOpen
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{layout.isMobile ? 'More' : 'Studio & Settings'}</span>
          </button>
        </div>
      )}

      {/* COLLAPSIBLE CONTROL DRAWER (Background Hand Focus, Presets, Calibration, Snap, History) */}
      <ArControlDrawer
        open={drawerOpen}
        isMobile={layout.isMobile}
        onClose={() => setDrawerOpen(false)}
        backgroundConfig={session.backgroundConfig}
        onChangeBackground={session.setBackgroundConfig}
        segmenterMode={session.segmenterMode}
        calibration={session.calibration}
        onChangeCalibration={(patch) => {
          session.setCalibration(patch);
          saveCalibrationSettings(currentUser.uid, { ...session.calibration, ...patch });
        }}
        onResetCalibration={() => {
          session.resetCalibration();
        }}
        presets={presets}
        activePresetId={activePresetId}
        onApplyPreset={handleApplyPreset}
        onSaveCustomPreset={handleSaveCustomPreset}
        snap={snap}
        onChangeSnap={setSnap}
        history={history}
        canUndo={history.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        transformLocked={session.transformLocked}
        onToggleTransformLock={() => session.setTransformLocked(!session.transformLocked)}
      />

      {/* REAL AR VIRTUAL KEYBOARD */}
      <ArVirtualKeyboard
        visible={keyboardVisible}
        targetLabel={focusedInput?.label || 'Website Input'}
        isPasswordField={Boolean(focusedInput?.isPassword)}
        isCompactMobile={layout.isMobile}
        dockPosition={keyboardDock}
        onKey={handleVirtualKey}
        onClose={() => setKeyboardVisible(false)}
        onToggleDock={() => setKeyboardDock((d) => (d === 'bottom' ? 'top' : 'bottom'))}
      />
    </div>
  );
};

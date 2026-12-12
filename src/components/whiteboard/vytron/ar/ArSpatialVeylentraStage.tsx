/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Option B: 3D Veylentra Spatial Workstation
 * - Always-mounted live <video> camera background + real-time 21-landmark Virtual AR Hand
 * - Mounts real authenticated Veylentra components (Learning Twin, Study Hub, and Spatial Launcher)
 * - Uses active user session directly (zero duplicate login, zero MindWorld, zero iframes)
 * - All MediaPipe hand gestures control real UI clicks, panel dragging, resizing, swiping & scrolling
 * - Includes built-in AR Virtual Keyboard dispatching real React input & submit events
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Camera,
  ExternalLink,
  Eye,
  EyeOff,
  Hand,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Move,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Task, UserProfile } from '../../../../types';
import type { LearningTwinRouteTarget } from '../../../../lib/learningTwinService';
import { LearningTwinDashboard } from '../../../learningTwin/LearningTwinDashboard';
import { StudyHubDashboard } from '../../../StudyHubDashboard';
import type { ArGestureSnapshot } from '../../../../lib/arHandTrackingEngine';
import { useArCameraAndHandSession } from '../../../../hooks/useArCameraAndHandSession';
import { ArVirtualHandOverlay } from './ArVirtualHandOverlay';

type SpatialPanelKind = 'learning_twin' | 'study_hub' | 'launcher';

interface SpatialPanelState {
  id: string;
  kind: SpatialPanelKind;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  zIndex: number;
}

interface ArSpatialVeylentraStageProps {
  spatialMode: 'study_focus' | 'full_app';
  useCamera: boolean;
  currentUser: UserProfile | null;
  effectiveRole?: string;
  tasks?: Task[];
  gestureSensitivity: number;
  onNavigateVeylentraTab?: (target: LearningTwinRouteTarget) => void;
  onOpenGuide: (tab?: 'intro' | 'gestures' | 'practice' | 'compatibility') => void;
  onExitAr: () => void;
}

const KEYBOARD_ROWS: string[][] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', '?'],
];

function dispatchNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, nextVal: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, nextVal);
  } else {
    el.value = nextVal;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export const ArSpatialVeylentraStage: React.FC<ArSpatialVeylentraStageProps> = ({
  spatialMode,
  useCamera,
  currentUser,
  effectiveRole,
  tasks = [],
  gestureSensitivity,
  onNavigateVeylentraTab,
  onOpenGuide,
  onExitAr,
}) => {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const panelScrollRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const [gesturesEnabled, setGesturesEnabled] = useState(useCamera);
  const [gesturesPaused, setGesturesPaused] = useState(false);
  const [showHandSkeleton, setShowHandSkeleton] = useState(true);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [shiftActive, setShiftActive] = useState(false);

  const [panels, setPanels] = useState<SpatialPanelState[]>(() => {
    if (spatialMode === 'study_focus') {
      return [
        {
          id: 'panel-twin',
          kind: 'learning_twin',
          title: 'Learning Twin · Academic Intelligence',
          x: 24,
          y: 68,
          width: 620,
          height: 500,
          minimized: false,
          zIndex: 12,
        },
        {
          id: 'panel-study',
          kind: 'study_hub',
          title: 'Study Hub Overview',
          x: 664,
          y: 68,
          width: 460,
          height: 500,
          minimized: false,
          zIndex: 11,
        },
      ];
    }
    return [
      {
        id: 'panel-launcher',
        kind: 'launcher',
        title: 'Veylentra Spatial Launcher',
        x: 24,
        y: 68,
        width: 340,
        height: 460,
        minimized: false,
        zIndex: 13,
      },
      {
        id: 'panel-twin',
        kind: 'learning_twin',
        title: 'Learning Twin · Academic Intelligence',
        x: 384,
        y: 68,
        width: 540,
        height: 500,
        minimized: false,
        zIndex: 12,
      },
      {
        id: 'panel-study',
        kind: 'study_hub',
        title: 'Study Hub Overview',
        x: 944,
        y: 68,
        width: 360,
        height: 460,
        minimized: false,
        zIndex: 11,
      },
    ];
  });
  const [focusedPanelId, setFocusedPanelId] = useState<string>(panels[0]?.id || 'panel-twin');
  const focusedPanelIdRef = useRef(focusedPanelId);
  const zCounterRef = useRef(20);

  useEffect(() => {
    focusedPanelIdRef.current = focusedPanelId;
  }, [focusedPanelId]);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        lastFocusedInputRef.current = target;
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  const bringPanelToFront = useCallback((id: string) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setFocusedPanelId(id);
    setPanels((prev) => prev.map((p) => (p.id === id ? { ...p, zIndex: nextZ } : p)));
  }, []);

  const handleGestureFrame = useCallback(
    (snap: ArGestureSnapshot) => {
      if (snap.gesture === 'pause_toggle') {
        setGesturesPaused(snap.paused);
        return;
      }
      if (!snap.trackingActive || snap.paused || snap.gesture === 'closed_fist') return;

      if (snap.gesture === 'pinch') {
        const container = stageContainerRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        const px = Math.round(rect.left + snap.cursorX * rect.width);
        const py = Math.round(rect.top + snap.cursorY * rect.height);
        const hit = document.elementFromPoint(px, py) as HTMLElement | null;
        if (hit && container.contains(hit)) {
          hit.focus?.();
          hit.click?.();
        }
      } else if (snap.gesture === 'pinch_drag') {
        setPanels((prev) =>
          prev.map((p) =>
            p.id === focusedPanelIdRef.current
              ? {
                  ...p,
                  x: Math.max(8, Math.min(window.innerWidth - 260, p.x + snap.deltaX * 680)),
                  y: Math.max(58, Math.min(window.innerHeight - 120, p.y + snap.deltaY * 460)),
                }
              : p
          )
        );
      } else if (snap.gesture === 'two_hand_scale') {
        setPanels((prev) =>
          prev.map((p) =>
            p.id === focusedPanelIdRef.current
              ? {
                  ...p,
                  width: Math.max(300, Math.min(920, Math.round(p.width * snap.scaleDelta))),
                  height: Math.max(280, Math.min(680, Math.round(p.height * snap.scaleDelta))),
                }
              : p
          )
        );
      } else if (snap.gesture === 'two_finger_scroll') {
        const scroller = panelScrollRefs.current.get(focusedPanelIdRef.current);
        if (scroller && Math.abs(snap.scrollDeltaY) > 1) {
          scroller.scrollTop += snap.scrollDeltaY;
        }
      } else if (snap.gesture === 'swipe_left' || snap.gesture === 'swipe_right') {
        setPanels((prev) => {
          if (prev.length < 2) return prev;
          const idx = prev.findIndex((p) => p.id === focusedPanelIdRef.current);
          const dir = snap.gesture === 'swipe_right' ? 1 : -1;
          const next = prev[(idx + dir + prev.length) % prev.length];
          if (next) bringPanelToFront(next.id);
          return prev;
        });
      }
    },
    [bringPanelToFront]
  );

  const session = useArCameraAndHandSession({
    enabled: useCamera,
    gesturesEnabled,
    gesturesPaused,
    sensitivity: gestureSensitivity,
    initialFacing: 'user',
    onGestureFrame: handleGestureFrame,
  });

  const handleExit = useCallback(() => {
    session.stopSession();
    onExitAr();
  }, [session, onExitAr]);

  const openOrFocusPanel = (kind: SpatialPanelKind, title: string) => {
    const existing = panels.find((p) => p.kind === kind);
    if (existing) {
      zCounterRef.current += 1;
      setPanels((prev) =>
        prev.map((p) =>
          p.id === existing.id ? { ...p, minimized: false, zIndex: zCounterRef.current } : p
        )
      );
      setFocusedPanelId(existing.id);
      return;
    }
    zCounterRef.current += 1;
    const newId = `panel-${kind}-${Date.now()}`;
    setPanels((prev) => [
      ...prev,
      {
        id: newId,
        kind,
        title,
        x: Math.min(260, 40 + prev.length * 36),
        y: Math.min(180, 72 + prev.length * 24),
        width: 540,
        height: 490,
        minimized: false,
        zIndex: zCounterRef.current,
      },
    ]);
    setFocusedPanelId(newId);
  };

  const startPanelMove = (panel: SpatialPanelState, e: React.PointerEvent) => {
    e.stopPropagation();
    bringPanelToFront(panel.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = panel.x;
    const origY = panel.y;
    const onMove = (ev: PointerEvent) => {
      setPanels((prev) =>
        prev.map((p) =>
          p.id === panel.id
            ? {
                ...p,
                x: Math.max(8, Math.min(window.innerWidth - 220, origX + (ev.clientX - startX))),
                y: Math.max(58, Math.min(window.innerHeight - 100, origY + (ev.clientY - startY))),
              }
            : p
        )
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startPanelResize = (panel: SpatialPanelState, e: React.PointerEvent) => {
    e.stopPropagation();
    bringPanelToFront(panel.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = panel.width;
    const origH = panel.height;
    const onMove = (ev: PointerEvent) => {
      setPanels((prev) =>
        prev.map((p) =>
          p.id === panel.id
            ? {
                ...p,
                width: Math.max(300, Math.min(window.innerWidth - 32, origW + (ev.clientX - startX))),
                height: Math.max(260, Math.min(window.innerHeight - 110, origH + (ev.clientY - startY))),
              }
            : p
        )
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleVirtualKey = (key: string) => {
    const el = lastFocusedInputRef.current;
    if (!el) return;
    el.focus();
    const cur = el.value || '';
    if (key === 'BACKSPACE') {
      dispatchNativeInputValue(el, cur.slice(0, -1));
      return;
    }
    if (key === 'SPACE') {
      dispatchNativeInputValue(el, `${cur} `);
      return;
    }
    if (key === 'ENTER') {
      if (el instanceof HTMLTextAreaElement) {
        dispatchNativeInputValue(el, `${cur}\n`);
      } else {
        el.form?.requestSubmit?.();
      }
      return;
    }
    const ch = shiftActive ? key.toUpperCase() : key;
    dispatchNativeInputValue(el, `${cur}${ch}`);
    if (shiftActive) setShiftActive(false);
  };

  const handleNavigateRoute = (target: LearningTwinRouteTarget) => {
    if (target.tab === 'learning_twin' || (target.tab === 'study_hub' && target.subTab === 'learning_twin')) {
      openOrFocusPanel('learning_twin', 'Learning Twin · Academic Intelligence');
      return;
    }
    if (onNavigateVeylentraTab) {
      session.stopSession();
      onNavigateVeylentraTab(target);
    }
  };

  return (
    <div
      ref={(el) => {
        stageContainerRef.current = el;
        session.containerRef.current = el;
      }}
      className="relative w-full h-full bg-slate-950 overflow-hidden text-slate-100"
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

      {!session.isCameraLive && (
        <div
          className="absolute inset-0 z-0"
          style={{
            background:
              'radial-gradient(circle at 25% 20%, rgba(56, 189, 248, 0.14), transparent 50%), radial-gradient(circle at 80% 75%, rgba(99, 102, 241, 0.16), transparent 52%), #020617',
          }}
        />
      )}

      {/* Subtle tint for high contrast of floating Veylentra panels over camera */}
      <div className="absolute inset-0 bg-slate-950/25 pointer-events-none z-[5]" />

      {/* Top Spatial Toolbar */}
      <div className="relative z-40 px-3 py-2.5 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExit}
            className="px-3 py-1.5 rounded-lg bg-rose-950/90 border border-rose-500/50 hover:bg-rose-900 text-rose-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Exit AR</span>
          </button>

          <div className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>{session.statusLabel}</span>
          </div>

          {currentUser && (
            <span className="hidden xl:inline-block text-[11px] text-slate-400">
              {currentUser.name} ({effectiveRole || currentUser.role})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openOrFocusPanel('learning_twin', 'Learning Twin · Academic Intelligence')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Brain className="w-3.5 h-3.5 text-sky-400" />
            <span>Learning Twin</span>
          </button>
          <button
            type="button"
            onClick={() => openOrFocusPanel('study_hub', 'Study Hub Overview')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
            <span>Study Hub</span>
          </button>

          <button
            type="button"
            onClick={() => setShowKeyboard((k) => !k)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
              showKeyboard
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>AR Keyboard</span>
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
                className={`px-2 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  gesturesEnabled ? 'bg-sky-950 border-sky-500 text-sky-200' : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
              </button>
              {gesturesEnabled && (
                <>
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
            </>
          )}

          <button
            type="button"
            onClick={() => onOpenGuide('practice')}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-sky-500 cursor-pointer"
            title="Calibrate & AR Guide"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
          </button>
        </div>
      </div>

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

      {/* Floating First-Party Spatial Panels */}
      <div className="relative z-10 w-full h-[calc(100%-52px)] overflow-hidden">
        {panels.map((panel) => (
          <div
            key={panel.id}
            onPointerDown={() => bringPanelToFront(panel.id)}
            style={{
              left: `${panel.x}px`,
              top: `${panel.y}px`,
              width: `${panel.width}px`,
              height: panel.minimized ? 'auto' : `${panel.height}px`,
              zIndex: panel.zIndex,
            }}
            className={`absolute rounded-2xl bg-slate-950/90 border shadow-2xl flex flex-col overflow-hidden ${
              focusedPanelId === panel.id ? 'border-sky-400/70' : 'border-slate-700/90'
            }`}
          >
            <div
              onPointerDown={(e) => startPanelMove(panel, e)}
              className="px-3.5 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Move className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-xs font-bold text-white truncate">{panel.title}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPanels((prev) =>
                      prev.map((p) => (p.id === panel.id ? { ...p, minimized: !p.minimized } : p))
                    );
                  }}
                  className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
                  aria-label="Toggle minimize panel"
                >
                  {panel.minimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPanels((prev) => prev.filter((p) => p.id !== panel.id));
                  }}
                  className="p-1 rounded hover:bg-rose-950 text-slate-400 hover:text-rose-300 cursor-pointer"
                  aria-label="Close panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!panel.minimized && (
              <div
                ref={(el) => {
                  if (el) panelScrollRefs.current.set(panel.id, el);
                  else panelScrollRefs.current.delete(panel.id);
                }}
                className="flex-1 overflow-auto p-3 relative"
              >
                {!currentUser ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    Active Veylentra account session required to render personalized spatial workspace.
                  </div>
                ) : panel.kind === 'learning_twin' ? (
                  <LearningTwinDashboard
                    currentUser={currentUser}
                    tasks={tasks}
                    compact={true}
                    onNavigateTarget={handleNavigateRoute}
                  />
                ) : panel.kind === 'study_hub' ? (
                  <StudyHubDashboard
                    currentUser={currentUser}
                    onNavigateTab={(tab, subTab) => handleNavigateRoute({ tab, subTab })}
                    dueCardsCount={0}
                    tasks={tasks}
                  />
                ) : (
                  <div className="space-y-3 text-xs">
                    <p className="text-slate-300 leading-relaxed">
                      Launch real authenticated Veylentra modules inside this spatial AR workspace, or jump directly to full-screen Veylentra tabs permitted for your role.
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => openOrFocusPanel('learning_twin', 'Learning Twin · Academic Intelligence')}
                        className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-sky-500/60 text-left flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <Brain className="w-4 h-4 text-sky-400" />
                            Learning Twin Panel
                          </div>
                          <div className="text-[11px] text-slate-400">Real progress, strengths, goals & Kreylis insights</div>
                        </div>
                        <Plus className="w-4 h-4 text-sky-400" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openOrFocusPanel('study_hub', 'Study Hub Overview')}
                        className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/60 text-left flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4 text-emerald-400" />
                            Study Hub Panel
                          </div>
                          <div className="text-[11px] text-slate-400">Tasks, flashcards & study sessions</div>
                        </div>
                        <Plus className="w-4 h-4 text-emerald-400" />
                      </button>
                    </div>

                    {onNavigateVeylentraTab && (
                      <div className="pt-2 border-t border-slate-800 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          Open Full Veylentra View
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            { label: 'Dashboard', target: { tab: 'dashboard' } },
                            { label: 'Assignments', target: { tab: 'assignments' } },
                            { label: 'Materials', target: { tab: 'materials' } },
                            { label: 'Whiteboard', target: { tab: 'whiteboard' } },
                            { label: 'Flashcards', target: { tab: 'study_hub', subTab: 'flashcards' } },
                            { label: 'Tasks', target: { tab: 'study_hub', subTab: 'tasks' } },
                          ].map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => handleNavigateRoute(item.target)}
                              className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 font-semibold flex items-center justify-between cursor-pointer"
                            >
                              <span>{item.label}</span>
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div
                  onPointerDown={(e) => startPanelResize(panel, e)}
                  title="Drag to resize panel"
                  className="absolute bottom-1 right-1 w-4 h-4 cursor-nwse-resize flex items-end justify-end text-slate-500 hover:text-sky-400"
                >
                  <LayoutGrid className="w-3 h-3" />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Real-Time Virtual AR Hand Canvas floating ABOVE panels (pointer-events-none) */}
      <div className="pointer-events-none fixed inset-0 z-[75]">
        <ArVirtualHandOverlay
          snapshotRef={session.snapshotRef}
          showSkeleton={showHandSkeleton}
          active={session.isCameraLive && gesturesEnabled}
        />
      </div>

      {/* AR Virtual Keyboard */}
      {showKeyboard && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[80] w-[min(680px,96vw)] rounded-2xl bg-slate-950/95 border border-sky-500/50 shadow-2xl p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-300 pb-1 border-b border-slate-800">
            <span className="font-semibold text-sky-300 flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5" />
              AR Virtual Keyboard — Tap any input inside a spatial panel, then type here
            </span>
            <button
              type="button"
              onClick={() => setShowKeyboard(false)}
              className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {KEYBOARD_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex justify-center gap-1">
              {row.map((key) => (
                <button
                  key={key}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleVirtualKey(key)}
                  className="min-w-[30px] sm:min-w-[44px] h-9 rounded-lg bg-slate-900 hover:bg-sky-700 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                >
                  {shiftActive ? key.toUpperCase() : key}
                </button>
              ))}
            </div>
          ))}
          <div className="flex justify-center gap-1.5 pt-0.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShiftActive((s) => !s)}
              className={`px-3 h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                shiftActive ? 'bg-indigo-600 border-indigo-400 text-white' : 'bg-slate-900 border-slate-700 text-slate-200'
              }`}
            >
              Shift
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleVirtualKey('SPACE')}
              className="flex-1 max-w-xs h-9 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Space
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleVirtualKey('BACKSPACE')}
              className="px-3 h-9 rounded-lg bg-slate-900 hover:bg-rose-900 border border-slate-700 text-xs font-semibold text-rose-200 cursor-pointer"
            >
              Backspace
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleVirtualKey('ENTER')}
              className="px-4 h-9 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
            >
              Submit
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

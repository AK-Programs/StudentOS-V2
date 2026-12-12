/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Interactive Onboarding, Visual Gesture Guide & Live Camera Calibration
 *
 * Tabs:
 * 1. AR Introduction (purpose, camera privacy, MediaPipe hand tracking, device compatibility, safe exit)
 * 2. Visual Gesture Guide (animated SVG illustrations for all 10 MediaPipe hand gestures + sensitivity)
 * 3. Live Gesture Calibration (REAL camera + REAL MediaPipe Virtual AR Hand testing all 8 core gestures;
 *    shows a verified check ONLY when actual hand landmarks trigger each gesture!)
 * 4. Device Compatibility Matrix
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Hand,
  Monitor,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import type { ArDeviceCapabilities } from '../../../../lib/arCapabilityAndGestureEngine';
import { markArOnboardingCompleted } from '../../../../lib/arCapabilityAndGestureEngine';
import type { ArGestureKind, ArGestureSnapshot } from '../../../../lib/arHandTrackingEngine';
import { useArCameraAndHandSession } from '../../../../hooks/useArCameraAndHandSession';
import { ArVirtualHandOverlay } from './ArVirtualHandOverlay';

interface ArOnboardingModalProps {
  isOpen: boolean;
  canSkip: boolean;
  capabilities: ArDeviceCapabilities | null;
  sensitivity: number;
  onChangeSensitivity: (val: number) => void;
  initialTab?: 'intro' | 'gestures' | 'practice' | 'compatibility';
  onComplete: () => void;
  onClose: () => void;
}

interface GestureGuideItem {
  id: string;
  name: string;
  action: string;
  posture: string;
  movement: string;
  svg: React.ReactNode;
}

const GESTURE_GUIDE_ITEMS: GestureGuideItem[] = [
  {
    id: 'point',
    name: 'Index Finger Point',
    action: 'Move the AR cursor across objects and buttons',
    posture: 'Extend your index finger cleanly; fold middle, ring, and pinky.',
    movement: 'Move your fingertip smoothly in view of the camera.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
        <line x1="40" y1="54" x2="40" y2="22" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />
        <circle cx="40" cy="20" r="5" fill="#38bdf8" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="2" />
        <circle cx="40" cy="20" r="2" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'pinch',
    name: 'Thumb + Index Pinch',
    action: 'Select or click a 3D part, model, or button',
    posture: 'Touch your thumb tip and index fingertip together.',
    movement: 'Hold briefly (~0.15s) then release to click cleanly.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#34d399" strokeWidth="1.5" />
        <path d="M26 52 C24 38, 32 28, 39 30" fill="none" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M52 54 C54 40, 48 28, 41 30" fill="none" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="40" cy="30" r="6" fill="#34d399" fillOpacity="0.3" stroke="#34d399" strokeWidth="2" />
        <circle cx="40" cy="30" r="2.2" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'pinch_drag',
    name: 'Pinch & Hold + Move',
    action: 'Drag and reposition a 3D model or spatial panel',
    posture: 'Keep thumb and index finger pinched together.',
    movement: 'Move your hand across the frame, then release to drop.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
        <circle cx="28" cy="40" r="6" fill="#34d399" fillOpacity="0.3" stroke="#34d399" strokeWidth="2" />
        <line x1="36" y1="40" x2="54" y2="40" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="3 3" />
        <polyline points="49 34 56 40 49 46" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'open_palm',
    name: 'Open Palm',
    action: 'Activate hand interaction mode',
    posture: 'Spread all 5 fingers open facing the camera.',
    movement: 'Hold steady to display the full virtual hand skeleton.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
        <line x1="25" y1="46" x2="22" y2="28" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="33" y1="44" x2="33" y2="21" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="41" y1="44" x2="42" y2="19" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="49" y1="46" x2="52" y2="23" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="56" y1="50" x2="60" y2="33" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="25" y="44" width="30" height="14" rx="6" fill="#38bdf8" fillOpacity="0.25" stroke="#38bdf8" strokeWidth="2" />
      </svg>
    ),
  },
  {
    id: 'closed_fist',
    name: 'Closed Fist',
    action: 'Freeze or lock current manipulation',
    posture: 'Curl all four fingers and thumb into a closed fist.',
    movement: 'Hold still to freeze object drag/rotate until you open your hand.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#f59e0b" strokeWidth="1.5" />
        <rect x="24" y="28" width="32" height="26" rx="10" fill="#f59e0b" fillOpacity="0.25" stroke="#f59e0b" strokeWidth="2.5" />
        <line x1="32" y1="36" x2="48" y2="36" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'two_hand_scale',
    name: 'Two-Hand Spread / Pinch',
    action: 'Resize a 3D model or spatial panel',
    posture: 'Raise both hands clearly inside the camera frame.',
    movement: 'Move hands apart to scale up, or closer to scale down.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#818cf8" strokeWidth="1.5" />
        <circle cx="24" cy="40" r="6" fill="#818cf8" fillOpacity="0.35" stroke="#818cf8" strokeWidth="2" />
        <circle cx="56" cy="40" r="6" fill="#818cf8" fillOpacity="0.35" stroke="#818cf8" strokeWidth="2" />
        <line x1="32" y1="40" x2="48" y2="40" stroke="#c7d2fe" strokeWidth="2" strokeDasharray="3 3" />
      </svg>
    ),
  },
  {
    id: 'two_hand_rotate',
    name: 'Two-Hand Rotation',
    action: 'Rotate a selected 3D object smoothly',
    posture: 'Hold both hands visible at steady spacing.',
    movement: 'Tilt or orbit both hands clockwise or counter-clockwise.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#818cf8" strokeWidth="1.5" />
        <path d="M24 32 A18 18 0 0 1 56 32" fill="none" stroke="#818cf8" strokeWidth="2.5" />
        <path d="M56 48 A18 18 0 0 1 24 48" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
      </svg>
    ),
  },
  {
    id: 'swipe',
    name: 'Horizontal Swipe',
    action: 'Navigate between placed models or spatial panels',
    posture: 'Hold an open palm facing the camera.',
    movement: 'Sweep horizontally left or right in one crisp motion.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
        <line x1="20" y1="40" x2="58" y2="40" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
        <polyline points="50 32 59 40 50 48" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'two_finger_scroll',
    name: 'Two-Finger Scroll',
    action: 'Scroll learning panels and study content',
    posture: 'Extend index and middle fingers together (V/peace closed); curl ring & pinky.',
    movement: 'Move your two fingers up or down to scroll smoothly.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
        <line x1="36" y1="54" x2="36" y2="24" stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="45" y1="54" x2="45" y2="24" stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'pause_toggle',
    name: '3-Finger Pause Hold',
    action: 'Pause or resume gesture interaction hands-free',
    posture: 'Hold index, middle, and ring fingers up with pinky folded.',
    movement: 'Hold steadily for ~0.5s to toggle Pause / Resume.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.5" />
        <line x1="32" y1="54" x2="32" y2="24" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
        <line x1="40" y1="54" x2="40" y2="22" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
        <line x1="48" y1="54" x2="48" y2="26" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'both_fists_lock',
    name: 'Both Closed Fists (Transform Lock)',
    action: 'Lock the exact scale, rotation, and position of 3D models or Website window',
    posture: 'Show both hands and close BOTH hands into fists simultaneously.',
    movement: 'Hold briefly until the amber Lock confirmation completes (~0.25s). Persists even when hands leave!',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#f59e0b" strokeWidth="1.5" />
        <rect x="20" y="34" width="16" height="18" rx="5" fill="#f59e0b" fillOpacity="0.3" stroke="#f59e0b" strokeWidth="2.5" />
        <rect x="44" y="34" width="16" height="18" rx="5" fill="#f59e0b" fillOpacity="0.3" stroke="#f59e0b" strokeWidth="2.5" />
      </svg>
    ),
  },
  {
    id: 'both_palms_unlock',
    name: 'Both Open Palms (Explicit Unlock)',
    action: 'Deliberately unlock a locked transform without accidental automatic unlocking',
    posture: 'Extend ALL fingers on BOTH open hands toward the camera.',
    movement: 'Hold steadily (~0.35s) or tap the Unlock button on screen.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-14 h-14">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#10b981" strokeWidth="1.5" />
        <path d="M22 50 V30 M28 50 V26 M34 50 V30 M46 50 V30 M52 50 V26 M58 50 V30" stroke="#10b981" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    ),
  },
];

interface CalibrationTask {
  id: string;
  label: string;
  instruction: string;
  match: (g: ArGestureKind) => boolean;
}

const CALIBRATION_TASKS: CalibrationTask[] = [
  { id: 'point', label: 'Point', instruction: 'Extend only your index finger', match: (g) => g === 'point' },
  { id: 'pinch', label: 'Pinch', instruction: 'Touch thumb & index briefly', match: (g) => g === 'pinch' },
  { id: 'drag', label: 'Pinch & Drag', instruction: 'Hold pinch and move hand', match: (g) => g === 'pinch_drag' },
  { id: 'open_palm', label: 'Open Palm', instruction: 'Spread all 5 fingers open', match: (g) => g === 'open_palm' },
  { id: 'closed_fist', label: 'Closed Fist', instruction: 'Close all fingers into a fist', match: (g) => g === 'closed_fist' },
  { id: 'two_hand', label: 'Two-Hand Scale', instruction: 'Show both hands & spread apart', match: (g) => g === 'two_hand_scale' },
  { id: 'swipe', label: 'Swipe', instruction: 'Sweep open palm left or right', match: (g) => g === 'swipe_left' || g === 'swipe_right' },
  { id: 'pause', label: 'Pause / Resume', instruction: 'Hold 3 fingers up (~0.5s)', match: (g) => g === 'pause_toggle' },
];

export const ArOnboardingModal: React.FC<ArOnboardingModalProps> = ({
  isOpen,
  canSkip,
  capabilities,
  sensitivity,
  onChangeSensitivity,
  initialTab = 'intro',
  onComplete,
  onClose,
}) => {
  const [tab, setTab] = useState<'intro' | 'gestures' | 'practice' | 'compatibility'>(initialTab);
  const [calibrationCameraOn, setCalibrationCameraOn] = useState(false);
  const [verifiedTasks, setVerifiedTasks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    } else {
      setCalibrationCameraOn(false);
    }
  }, [isOpen, initialTab]);

  // Turn off calibration camera when switching away from practice tab
  useEffect(() => {
    if (tab !== 'practice' && calibrationCameraOn) {
      setCalibrationCameraOn(false);
    }
  }, [tab, calibrationCameraOn]);

  const handleCalibrationGesture = useCallback((snap: ArGestureSnapshot) => {
    if (!snap.trackingActive) return;
    setVerifiedTasks((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const task of CALIBRATION_TASKS) {
        if (!next[task.id] && task.match(snap.gesture)) {
          next[task.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const calibrationSession = useArCameraAndHandSession({
    enabled: isOpen && tab === 'practice' && calibrationCameraOn,
    gesturesEnabled: true,
    gesturesPaused: false,
    sensitivity,
    initialFacing: 'user',
    onGestureFrame: handleCalibrationGesture,
  });

  if (!isOpen) return null;

  const verifiedCount = Object.values(verifiedTasks).filter(Boolean).length;

  const handleFinish = () => {
    setCalibrationCameraOn(false);
    calibrationSession.stopSession();
    markArOnboardingCompleted();
    onComplete();
  };

  const handleSafeClose = () => {
    setCalibrationCameraOn(false);
    calibrationSession.stopSession();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/90 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-slate-950 border border-sky-500/35 shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300">
              <Hand className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">AR World Guide &amp; Live Gesture Calibration</h2>
              <p className="text-[11px] text-slate-400">Real-time on-device MediaPipe hand tracking · Zero cloud video upload</p>
            </div>
          </div>
          {canSkip && (
            <button
              type="button"
              onClick={handleSafeClose}
              aria-label="Close AR guide"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Tab Bar */}
        <div className="px-5 py-2 bg-slate-900/60 border-b border-slate-800 flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: 'intro', label: '1. AR Introduction' },
              { id: 'gestures', label: '2. Gesture Guide (10)' },
              { id: 'practice', label: `3. Live Calibration (${verifiedCount}/${CALIBRATION_TASKS.length})` },
              { id: 'compatibility', label: '4. Device Check' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'intro' && (
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-2">
                <h3 className="text-base font-bold text-white">What is AR World?</h3>
                <p className="text-slate-300 leading-relaxed">
                  AR World brings VYTRON HoloLab models and your real Veylentra workspace directly into your live camera view, controlled by a real-time virtual AR hand that mirrors your actual hand movements.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-900 border border-sky-500/30 p-4 space-y-1.5">
                  <div className="font-bold text-sky-300 flex items-center gap-1.5">
                    <Camera className="w-4 h-4" />
                    Option A — 3D Learning
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Place up to 3 interactive HoloLab 3D models over your live camera view, inspect organs/atoms/circuits with your virtual hand, separate layers, and complete guided quizzes.
                  </p>
                </div>
                <div className="rounded-xl bg-slate-900 border border-indigo-500/30 p-4 space-y-1.5">
                  <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                    <Monitor className="w-4 h-4" />
                    Option B — 3D Veylentra
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Open your real, already-signed-in Veylentra workspace (Learning Twin, Study Hub, and permitted navigation) in floating spatial panels with gesture controls and an AR virtual keyboard.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/30 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-emerald-200">Camera Privacy &amp; Instant Exit Guarantee</div>
                  <p className="text-slate-300 leading-relaxed">
                    Camera permission is only requested after you tap Start. Hand tracking uses MediaPipe locally in your browser — zero camera frames are recorded, stored, or sent to any server or AI. Clicking <strong>Exit AR</strong> turns off your camera immediately.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'gestures' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 border border-slate-800 p-3 text-xs">
                <span className="text-slate-300">Adjust gesture sensitivity for your lighting and camera distance:</span>
                <label className="flex items-center gap-2 font-mono text-sky-300">
                  <Sliders className="w-3.5 h-3.5" />
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.1}
                    value={sensitivity}
                    onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                    className="w-28 accent-sky-400"
                  />
                  <span>{sensitivity.toFixed(1)}x</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {GESTURE_GUIDE_ITEMS.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-slate-900 border border-slate-800 p-3 flex items-start gap-3"
                  >
                    <div className="shrink-0">{item.svg}</div>
                    <div className="min-w-0 space-y-1 text-xs">
                      <div className="font-bold text-white">{item.name}</div>
                      <div className="text-sky-300 font-medium">{item.action}</div>
                      <p className="text-[11px] text-slate-400">
                        <strong className="text-slate-300">Hand:</strong> {item.posture}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        <strong className="text-slate-300">Motion:</strong> {item.movement}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'practice' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">Live Camera Gesture Calibration</h3>
                  <p className="text-xs text-slate-400">
                    Start your camera to verify that your real Virtual AR Hand tracks smoothly and triggers each gesture. Badges turn green ONLY when real MediaPipe landmarks detect the gesture.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVerifiedTasks({})}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalibrationCameraOn((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                      calibrationCameraOn
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-sky-600 hover:bg-sky-500 text-white'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{calibrationCameraOn ? 'Stop Camera' : 'Start Live Calibration'}</span>
                  </button>
                </div>
              </div>

              {/* Live Camera + Virtual Hand Preview Box */}
              <div
                ref={calibrationSession.containerRef}
                className="relative w-full h-64 sm:h-72 rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden"
              >
                <video
                  ref={calibrationSession.videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`absolute inset-0 w-full h-full object-cover z-0 transition-opacity duration-200 ${
                    calibrationSession.isCameraLive ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  } ${calibrationSession.actualFacing === 'user' ? 'scale-x-[-1]' : ''}`}
                />

                {!calibrationSession.isCameraLive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-2 z-10">
                    <Camera className="w-8 h-8 text-sky-400/80" />
                    <p className="text-xs font-semibold text-slate-200">
                      {calibrationCameraOn
                        ? calibrationSession.statusLabel
                        : 'Click "Start Live Calibration" to preview your camera & virtual AR hand.'}
                    </p>
                    {calibrationSession.errorMessage && (
                      <div className="flex flex-col items-center gap-2">
                        <p className="text-[11px] text-amber-300 max-w-md">{calibrationSession.errorMessage}</p>
                        <button
                          type="button"
                          onClick={calibrationSession.retryCamera}
                          className="px-3 py-1 rounded bg-amber-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry Camera</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <ArVirtualHandOverlay
                  snapshotRef={calibrationSession.snapshotRef}
                  showSkeleton={true}
                  active={calibrationSession.isCameraLive}
                />

                {calibrationSession.isCameraLive && (
                  <div className="absolute bottom-2 left-2 right-2 z-30 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-950/90 border border-slate-700 text-[11px]">
                    <span className="text-sky-300 font-semibold">{calibrationSession.statusLabel}</span>
                    <span className="text-slate-300 truncate">{calibrationSession.hudSnapshot.statusMessage}</span>
                  </div>
                )}
              </div>

              {/* Real Detection Checklist */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CALIBRATION_TASKS.map((task) => {
                  const done = Boolean(verifiedTasks[task.id]);
                  return (
                    <div
                      key={task.id}
                      className={`p-2.5 rounded-xl border text-xs transition-colors ${
                        done
                          ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-100'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-bold">
                        <span>{task.label}</span>
                        {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{task.instruction}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'compatibility' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
                <p className="text-slate-200 leading-relaxed">
                  {capabilities?.summaryText || 'Probing device camera, WebGL2, and WebXR capabilities...'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { label: 'HTTPS / Secure Context', ok: capabilities?.isSecureContext },
                  { label: 'Camera API (getUserMedia)', ok: capabilities?.hasCameraApi },
                  { label: 'WebGL2 3D Rendering', ok: capabilities?.hasWebGL2 },
                  { label: 'Hardware GPU Acceleration', ok: capabilities ? !capabilities.isSoftwareWebGL : undefined },
                  { label: 'WebXR Immersive AR', ok: capabilities?.supportsWebXRAr },
                  { label: 'On-Device MediaPipe Hand Tracking', ok: capabilities?.hasCameraApi && capabilities?.hasWebGL2 },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between"
                  >
                    <span className="text-slate-300 font-medium">{row.label}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                        row.ok ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {row.ok ? 'Supported' : 'Fallback Mode'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">
            Touch, mouse, and keyboard controls always remain available alongside hand gestures.
          </span>
          <div className="flex items-center gap-2">
            {tab !== 'practice' && (
              <button
                type="button"
                onClick={() => setTab(tab === 'intro' ? 'gestures' : 'practice')}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
              >
                Next Step
              </button>
            )}
            <button
              type="button"
              onClick={handleFinish}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <span>Enter AR World</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

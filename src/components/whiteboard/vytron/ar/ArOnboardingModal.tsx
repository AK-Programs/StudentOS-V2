/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Mandatory Onboarding, Visual Gesture Guide & Interactive Practice Arena
 * Covers Parts 6 & 7:
 * 1. AR Introduction (camera privacy, 3D Learning vs 3D Veylentra, live device compatibility, safe exit)
 * 2. Visual Animated SVG Gesture Guide (all 7 gestures with hand posture & motion)
 * 3. Guided Practice Area (test Select, Move, Resize, Rotate, Pause, Resume with instant feedback)
 * 4. Always reopenable from AR World; skip permitted after first completion
 */

import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Hand,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import type { ArDeviceCapabilities } from '../../../../lib/arCapabilityAndGestureEngine';
import { markArOnboardingCompleted } from '../../../../lib/arCapabilityAndGestureEngine';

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
    id: 'pinch',
    name: 'Thumb & Index Pinch',
    action: 'Select or click an object, part, or button',
    posture: 'Bring thumb tip and index fingertip together cleanly.',
    movement: 'Hold briefly (~0.2s), then release to click.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
        <path d="M26 52 C24 38, 32 28, 39 30" fill="none" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M52 54 C54 40, 48 28, 41 30" fill="none" stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="40" cy="30" r="6" fill="#38bdf8" fillOpacity="0.3" stroke="#38bdf8" strokeWidth="2" />
        <circle cx="40" cy="30" r="2.5" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'drag',
    name: 'Pinch & Hold, Then Move',
    action: 'Drag or reposition a 3D model or spatial panel',
    posture: 'Maintain a steady thumb-index pinch.',
    movement: 'Glide your hand left, right, up, or down, then open fingers to drop.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#10b981" strokeWidth="1.5" />
        <circle cx="28" cy="40" r="6" fill="#10b981" fillOpacity="0.35" stroke="#10b981" strokeWidth="2" />
        <path d="M36 40 H58" stroke="#10b981" strokeWidth="2.5" strokeDasharray="4 3" />
        <path d="M52 34 L60 40 L52 46" fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'palm',
    name: 'Open Palm',
    action: 'Activate & aim the spatial interaction cursor',
    posture: 'Spread all five fingers facing the camera at 30–60 cm.',
    movement: 'Move your palm smoothly to point at controls or 3D parts.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#6366f1" strokeWidth="1.5" />
        <path
          d="M28 54 V34 M34 52 V24 M40 52 V22 M46 52 V25 M52 54 V36 M28 54 Q40 62 52 54"
          fill="none"
          stroke="#818cf8"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'scale',
    name: 'Two-Hand Spread / Pinch',
    action: 'Resize or scale a 3D model or spatial panel',
    posture: 'Show both hands in view simultaneously.',
    movement: 'Move hands apart to enlarge, or bring them closer together to shrink.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#f59e0b" strokeWidth="1.5" />
        <circle cx="22" cy="40" r="5" fill="#f59e0b" />
        <circle cx="58" cy="40" r="5" fill="#f59e0b" />
        <path d="M30 40 H50 M34 35 L29 40 L34 45 M46 35 L51 40 L46 45" fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'rotate',
    name: 'Two-Hand Twist / Orbit',
    action: 'Rotate a 3D educational model in space',
    posture: 'Keep both hands visible at comfortable shoulder width.',
    movement: 'Tilt one hand slightly higher and the other lower like turning a steering wheel.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#22d3ee" strokeWidth="1.5" />
        <path d="M24 34 A18 18 0 0 1 56 34" fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M52 29 L57 35 L50 37" fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M56 46 A18 18 0 0 1 24 46" fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M28 51 L23 45 L30 43" fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'swipe',
    name: 'Horizontal Hand Swipe',
    action: 'Switch between sections, panels, or guided steps',
    posture: 'Hold palm upright facing the camera.',
    movement: 'Sweep smoothly from left to right (or right to left) across the frame.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#a78bfa" strokeWidth="1.5" />
        <path d="M20 40 H58 M50 32 L59 40 L50 48" fill="none" stroke="#a78bfa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'pause',
    name: 'Pause & Resume Tracking',
    action: 'Temporarily pause gestures to prevent accidental taps',
    posture: 'Lower hand out of frame or tap Pause Gestures (Spacebar).',
    movement: 'Tap Resume Gestures anytime; touch, mouse, and keyboard stay active.',
    svg: (
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="34" fill="#0f172a" stroke="#fb7185" strokeWidth="1.5" />
        <rect x="29" y="26" width="7" height="28" rx="3" fill="#fb7185" />
        <rect x="44" y="26" width="7" height="28" rx="3" fill="#fb7185" />
      </svg>
    ),
  },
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

  // Interactive Practice Arena state
  const [practiceCompleted, setPracticeCompleted] = useState({
    select: false,
    move: false,
    resize: false,
    rotate: false,
    pause: false,
    resume: false,
  });
  const [testObj, setTestObj] = useState({ x: 0, y: 0, scale: 1, rotDeg: 0, selected: false });
  const [practicePaused, setPracticePaused] = useState(false);
  const [practiceFeedback, setPracticeFeedback] = useState(
    'Try each action below using touch, mouse, or practice buttons to see how AR World responds.'
  );

  if (!isOpen) return null;

  const completedStepsCount = Object.values(practiceCompleted).filter(Boolean).length;

  const triggerPractice = (
    kind: keyof typeof practiceCompleted,
    feedback: string,
    updater?: () => void
  ) => {
    if (practicePaused && kind !== 'resume') {
      setPracticeFeedback('Tracking is currently paused — press Resume Tracking to continue.');
      return;
    }
    if (updater) updater();
    setPracticeCompleted((prev) => ({ ...prev, [kind]: true }));
    setPracticeFeedback(feedback);
  };

  const handleFinish = () => {
    markArOnboardingCompleted();
    onComplete();
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/90 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl bg-slate-900 border border-sky-500/35 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950">
          <div>
            <div className="text-xs font-semibold text-sky-400">AR World · Onboarding &amp; Gesture Guide</div>
            <h2 className="text-lg font-bold text-white">Bring Learning Into Your World Safely</h2>
          </div>
          <div className="flex items-center gap-2">
            {canSkip && (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Skip Guide
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AR Guide"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'intro' as const, label: '1. AR Introduction' },
            { id: 'gestures' as const, label: '2. Visual Gesture Guide' },
            { id: 'practice' as const, label: `3. Guided Practice (${completedStepsCount}/6)` },
            { id: 'compatibility' as const, label: '4. Device Compatibility' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 text-sm text-slate-300">
          {tab === 'intro' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-sky-500/30 space-y-2">
                  <div className="text-xs font-semibold text-sky-400">Option A</div>
                  <h3 className="text-base font-bold text-white">3D Learning</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Place genuine 3D HoloLab models (Human Heart, VSEPR Molecules, Electric Circuits, Solar System,
                    Volcanoes, Platonic Solids) over your live camera view. Rotate, resize, explode layers, and
                    inspect anatomical or scientific parts.
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/30 space-y-2">
                  <div className="text-xs font-semibold text-indigo-400">Option B</div>
                  <h3 className="text-base font-bold text-white">3D Veylentra</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Open your real, already-signed-in Veylentra workspace (Learning Twin, MindWorld, Study Hub,
                    and permitted routes) as repositionable spatial panels with gesture, touch, mouse, and AR virtual
                    keyboard controls.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Camera Privacy &amp; Safe Exit</span>
                </div>
                <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                  <li>Camera permission is requested ONLY after you explicitly press Start Camera AR.</li>
                  <li>All video and hand-tracking analysis runs 100% on your device — zero footage is saved or uploaded.</li>
                  <li>No biometric recognition or hand profiles are created or stored.</li>
                  <li>Press Exit AR (or Escape) at any time to immediately turn off the camera and stop all tracking.</li>
                </ul>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setTab('gestures')}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next: Visual Gesture Guide</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {tab === 'gestures' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Sliders className="w-4 h-4 text-sky-400" />
                  <span>Gesture Sensitivity Calibration:</span>
                  <span className="font-mono font-bold text-white tabular-nums">{Math.round(sensitivity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.1}
                  value={sensitivity}
                  onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                  aria-label="Gesture sensitivity"
                  className="w-full sm:w-48 accent-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {GESTURE_GUIDE_ITEMS.map((g) => (
                  <div
                    key={g.id}
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start gap-3.5"
                  >
                    <div className="shrink-0">{g.svg}</div>
                    <div className="space-y-1 text-xs">
                      <div className="font-bold text-white">{g.name}</div>
                      <div className="text-sky-300 font-medium">{g.action}</div>
                      <div className="text-slate-400">{g.posture}</div>
                      <div className="text-slate-500">{g.movement}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setTab('practice')}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next: Guided Practice Area</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {tab === 'practice' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-sky-950/50 border border-sky-500/35 text-xs text-sky-200 flex items-center justify-between gap-2">
                <span>{practiceFeedback}</span>
                <button
                  type="button"
                  onClick={() => {
                    setTestObj({ x: 0, y: 0, scale: 1, rotDeg: 0, selected: false });
                    setPracticePaused(false);
                    setPracticeCompleted({
                      select: false,
                      move: false,
                      resize: false,
                      rotate: false,
                      pause: false,
                      resume: false,
                    });
                    setPracticeFeedback('Practice reset. Try all 6 interactions.');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Repeat</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                {/* Interactive Test Stage */}
                <div className="md:col-span-7 h-56 rounded-xl bg-[#050b16] border border-slate-800 relative overflow-hidden flex items-center justify-center">
                  <div
                    onClick={() =>
                      triggerPractice('select', 'Selection recognized! Object highlighted.', () =>
                        setTestObj((o) => ({ ...o, selected: !o.selected }))
                      )
                    }
                    className={`w-24 h-24 rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-transform duration-200 select-none ${
                      testObj.selected
                        ? 'bg-sky-500/30 border-2 border-white text-white shadow-[0_0_24px_rgba(56,189,248,0.45)]'
                        : 'bg-sky-600/20 border-2 border-sky-400/70 text-sky-200'
                    }`}
                    style={{
                      transform: `translate(${testObj.x}px, ${testObj.y}px) scale(${testObj.scale}) rotate(${testObj.rotDeg}deg)`,
                    }}
                  >
                    <Hand className="w-6 h-6 mb-1" />
                    <span className="text-[11px] font-bold">Test Cube</span>
                  </div>
                  {practicePaused && (
                    <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center text-xs font-semibold text-amber-300">
                      Gesture Recognition Paused
                    </div>
                  )}
                </div>

                {/* 6 Required Practice Actions */}
                <div className="md:col-span-5 grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      triggerPractice('select', '1/6 Selection gesture confirmed.', () =>
                        setTestObj((o) => ({ ...o, selected: true }))
                      )
                    }
                    className={`p-2.5 rounded-xl border text-left font-semibold flex items-center justify-between cursor-pointer ${
                      practiceCompleted.select
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-sky-500/50'
                    }`}
                  >
                    <span>Pinch Select</span>
                    {practiceCompleted.select && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      triggerPractice('move', '2/6 Move gesture confirmed.', () =>
                        setTestObj((o) => ({ ...o, x: o.x === 0 ? 36 : -36, y: o.y === 0 ? -14 : 14 }))
                      )
                    }
                    className={`p-2.5 rounded-xl border text-left font-semibold flex items-center justify-between cursor-pointer ${
                      practiceCompleted.move
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-sky-500/50'
                    }`}
                  >
                    <span>Drag / Move</span>
                    {practiceCompleted.move && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      triggerPractice('resize', '3/6 Two-hand resize confirmed.', () =>
                        setTestObj((o) => ({ ...o, scale: o.scale > 1.1 ? 0.85 : 1.25 }))
                      )
                    }
                    className={`p-2.5 rounded-xl border text-left font-semibold flex items-center justify-between cursor-pointer ${
                      practiceCompleted.resize
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-sky-500/50'
                    }`}
                  >
                    <span>Resize Object</span>
                    {practiceCompleted.resize && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      triggerPractice('rotate', '4/6 Two-hand rotate confirmed.', () =>
                        setTestObj((o) => ({ ...o, rotDeg: o.rotDeg + 45 }))
                      )
                    }
                    className={`p-2.5 rounded-xl border text-left font-semibold flex items-center justify-between cursor-pointer ${
                      practiceCompleted.rotate
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-sky-500/50'
                    }`}
                  >
                    <span>Rotate Object</span>
                    {practiceCompleted.rotate && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      triggerPractice('pause', '5/6 Gesture tracking paused.', () => setPracticePaused(true))
                    }
                    className={`p-2.5 rounded-xl border text-left font-semibold flex items-center justify-between cursor-pointer ${
                      practiceCompleted.pause
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-sky-500/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </span>
                    {practiceCompleted.pause && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      triggerPractice('resume', '6/6 Gesture tracking resumed! You are ready for AR World.', () =>
                        setPracticePaused(false)
                      )
                    }
                    className={`p-2.5 rounded-xl border text-left font-semibold flex items-center justify-between cursor-pointer ${
                      practiceCompleted.resume
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-sky-500/50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Play className="w-3.5 h-3.5" /> Resume
                    </span>
                    {practiceCompleted.resume && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'compatibility' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Monitor className="w-4 h-4 text-sky-400" />
                  <span>Live Browser &amp; Device Capability Check</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {capabilities?.summaryText || 'Checking device capabilities…'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  {
                    label: 'Camera Access (getUserMedia)',
                    ok: Boolean(capabilities?.hasCameraApi && capabilities?.isSecureContext),
                    detail: capabilities?.hasCameraApi
                      ? 'Available on explicit permission'
                      : 'Unavailable in this browser',
                  },
                  {
                    label: 'WebGL2 3D Engine',
                    ok: Boolean(capabilities?.hasWebGL2),
                    detail: capabilities?.isSoftwareWebGL
                      ? 'Software WebGL detected (auto-paced rendering)'
                      : 'Hardware-accelerated 3D',
                  },
                  {
                    label: 'WebXR Immersive AR',
                    ok: Boolean(capabilities?.supportsWebXRAr),
                    detail: capabilities?.supportsWebXRAr
                      ? 'Supported (ARCore / WebXR browser)'
                      : 'Not exposed by this browser — camera passthrough AR + touch/gesture controls used instead',
                  },
                  {
                    label: 'On-Device Hand Gesture Tracking',
                    ok: Boolean(capabilities?.hasCameraApi && capabilities?.isSecureContext),
                    detail: capabilities?.supportsWebXRHandTracking
                      ? 'Native WebXR Hand Input + Camera fallback'
                      : 'Local in-browser optical camera tracker + touch/mouse/keyboard fallback',
                  },
                ].map((row) => (
                  <div key={row.label} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{row.label}</span>
                      <span className={row.ok ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                        {row.ok ? 'Supported' : 'Fallback'}
                      </span>
                    </div>
                    <p className="text-slate-400">{row.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            <span>Touch, mouse, and keyboard controls always stay available alongside gestures.</span>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Continue to AR World</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

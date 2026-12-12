/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Entry Hub inside VYTRON → HoloLab
 * - "AR World — Bring Learning Into Your World."
 * - Welcome screen BEFORE activating camera (camera never starts automatically)
 * - Mandatory first-time onboarding + always-reopenable AR Guide / Gesture Guide / Compatibility Check
 * - Option A: 3D Learning (Study Mode or General Exploration with HoloLab 3D models)
 * - Option B: 3D Veylentra (Study Focus or Full App Spatial Workstation)
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  Compass,
  Cpu,
  Hand,
  HelpCircle,
  Monitor,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Task, UserProfile } from '../../../../types';
import type { LearningTwinRouteTarget } from '../../../../lib/learningTwinService';
import {
  HOLOLAB_MODULES,
  HOLOLAB_SUBJECTS,
  getHoloLabModulesBySubject,
} from '../hololab/holoLabCatalog';
import type { HoloLabSubjectId } from '../hololab/holoLabTypes';
import {
  hasCompletedArOnboarding,
  probeArDeviceCapabilities,
  type ArDeviceCapabilities,
} from '../../../../lib/arCapabilityAndGestureEngine';
import { ArOnboardingModal } from './ArOnboardingModal';
import { ArThreeDLearningStage } from './ArThreeDLearningStage';
import { ArSpatialVeylentraStage } from './ArSpatialVeylentraStage';

interface ArWorldWorkspaceProps {
  initialModuleId?: string;
  currentUser?: UserProfile | null;
  effectiveRole?: string;
  tasks?: Task[];
  onNavigateVeylentraTab?: (target: LearningTwinRouteTarget) => void;
  onBackToHoloLab: () => void;
  onClose: () => void;
}

type ActiveArStage =
  | { kind: 'welcome' }
  | { kind: '3d_learning'; moduleId: string; learningMode: 'study' | 'explore'; useCamera: boolean }
  | { kind: '3d_veylentra'; spatialMode: 'study_focus' | 'full_app'; useCamera: boolean };

export const ArWorldWorkspace: React.FC<ArWorldWorkspaceProps> = ({
  initialModuleId,
  currentUser,
  effectiveRole,
  tasks = [],
  onNavigateVeylentraTab,
  onBackToHoloLab,
  onClose,
}) => {
  const [capabilities, setCapabilities] = useState<ArDeviceCapabilities | null>(null);
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() => hasCompletedArOnboarding());
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !hasCompletedArOnboarding());
  const [guideInitialTab, setGuideInitialTab] = useState<'intro' | 'gestures' | 'practice' | 'compatibility'>('intro');
  const [gestureSensitivity, setGestureSensitivity] = useState<number>(1.0);

  const defaultMod = useMemo(
    () => HOLOLAB_MODULES.find((m) => m.id === initialModuleId) || HOLOLAB_MODULES[0],
    [initialModuleId]
  );

  // Option A selection state
  const [learningMode, setLearningMode] = useState<'study' | 'explore'>('study');
  const [selectedSubject, setSelectedSubject] = useState<HoloLabSubjectId>(defaultMod.subject);
  const [selectedModuleId, setSelectedModuleId] = useState<string>(defaultMod.id);
  const [exploreQuery, setExploreQuery] = useState('');

  // Option B selection state
  const [spatialMode, setSpatialMode] = useState<'study_focus' | 'full_app'>('study_focus');

  const [stage, setStage] = useState<ActiveArStage>({ kind: 'welcome' });

  useEffect(() => {
    let mounted = true;
    probeArDeviceCapabilities().then((caps) => {
      if (mounted) setCapabilities(caps);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const visibleModules = useMemo(() => {
    if (learningMode === 'study') {
      return getHoloLabModulesBySubject(selectedSubject);
    }
    const q = exploreQuery.trim().toLowerCase();
    if (!q) return HOLOLAB_MODULES;
    return HOLOLAB_MODULES.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q)
    );
  }, [learningMode, selectedSubject, exploreQuery]);

  const openGuide = (tab: 'intro' | 'gestures' | 'practice' | 'compatibility' = 'intro') => {
    setGuideInitialTab(tab);
    setShowOnboarding(true);
  };

  const canUseCameraAr = capabilities ? capabilities.hasCameraApi && capabilities.isSecureContext && capabilities.hasWebGL2 : true;

  if (stage.kind === '3d_learning') {
    return (
      <div className="w-full h-full relative">
        <ArThreeDLearningStage
          initialModuleId={stage.moduleId}
          learningMode={stage.learningMode}
          useCamera={stage.useCamera}
          gestureSensitivity={gestureSensitivity}
          onChangeGestureSensitivity={setGestureSensitivity}
          onOpenGuide={openGuide}
          onExitAr={() => setStage({ kind: 'welcome' })}
        />
        <ArOnboardingModal
          isOpen={showOnboarding}
          canSkip={onboardingDone}
          capabilities={capabilities}
          sensitivity={gestureSensitivity}
          onChangeSensitivity={setGestureSensitivity}
          initialTab={guideInitialTab}
          onComplete={() => {
            setOnboardingDone(true);
            setShowOnboarding(false);
          }}
          onClose={() => setShowOnboarding(false)}
        />
      </div>
    );
  }

  if (stage.kind === '3d_veylentra') {
    const resolvedUser: UserProfile = currentUser || {
      uid: 'guest-student',
      name: 'Aarav Sharma',
      email: 'aarav@veylentra.edu',
      role: (effectiveRole as UserProfile['role']) || 'student',
      grade: 'Grade 9',
      section: 'B',
      schoolId: 'school-1',
    };
    return (
      <div className="w-full h-full relative">
        <ArSpatialVeylentraStage
          currentUser={resolvedUser}
          onExit={() => setStage({ kind: 'welcome' })}
          onSwitchToThreeDLearning={() =>
            setStage({
              kind: '3d_learning',
              moduleId: selectedModuleId,
              learningMode,
              useCamera: stage.useCamera,
            })
          }
        />
        <ArOnboardingModal
          isOpen={showOnboarding}
          canSkip={onboardingDone}
          capabilities={capabilities}
          sensitivity={gestureSensitivity}
          onChangeSensitivity={setGestureSensitivity}
          initialTab={guideInitialTab}
          onComplete={() => {
            setOnboardingDone(true);
            setShowOnboarding(false);
          }}
          onClose={() => setShowOnboarding(false)}
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <div className="px-4 sm:px-6 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToHoloLab}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>HoloLab</span>
          </button>
          <div className="h-5 w-px bg-slate-800 hidden sm:block" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span className="text-sky-400">AR World</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-300 font-medium text-xs sm:text-sm">Bring Learning Into Your World.</span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openGuide('gestures')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-sky-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Hand className="w-3.5 h-3.5 text-sky-400" />
            <span>Gesture Guide</span>
          </button>
          <button
            type="button"
            onClick={() => openGuide('compatibility')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">Device Check</span>
          </button>
          <button
            type="button"
            onClick={() => openGuide('intro')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">AR Guide</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close VYTRON"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Welcome Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Privacy & Live Capability Banner */}
        <div className="max-w-5xl mx-auto rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-white">Camera Stays Off Until You Launch · 100% On-Device Processing</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {capabilities
                  ? capabilities.summaryText
                  : 'Checking camera, WebGL2, and WebXR capabilities on this device...'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px]">
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-medium">
              {capabilities?.hasCameraApi ? 'Camera API Ready' : 'No Camera API'}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-medium">
              {capabilities?.supportsWebXRAr ? 'WebXR AR Ready' : 'Camera Passthrough AR'}
            </span>
          </div>
        </div>

        {/* Two Primary AR World Options */}
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Option A — 3D Learning */}
          <div className="rounded-2xl bg-slate-900 border border-sky-500/35 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300">
                    <Box className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">Option A</div>
                    <h3 className="text-lg font-bold text-white">3D Learning in Your Space</h3>
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Place interactive HoloLab 3D models onto real surfaces, inspect internal parts, separate layers, place up to 3 models together, and answer guided quizzes.
              </p>

              {/* Study Mode vs General Exploration */}
              <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setLearningMode('study')}
                  className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    learningMode === 'study' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  Study Mode
                </button>
                <button
                  type="button"
                  onClick={() => setLearningMode('explore')}
                  className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    learningMode === 'explore' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  General Exploration
                </button>
              </div>

              {learningMode === 'study' ? (
                <div className="flex flex-wrap gap-1.5">
                  {HOLOLAB_SUBJECTS.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(sub.id);
                        const first = getHoloLabModulesBySubject(sub.id)[0];
                        if (first) setSelectedModuleId(first.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                        selectedSubject === sub.id
                          ? 'bg-sky-950 border-sky-400 text-sky-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={exploreQuery}
                    onChange={(e) => setExploreQuery(e.target.value)}
                    placeholder="Search any 3D object (cell, heart, atom, DNA, Mars...)"
                    className="w-full pl-8 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500"
                  />
                </div>
              )}

              {/* Model Picker Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                {visibleModules.map((mod) => {
                  const active = mod.id === selectedModuleId;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => setSelectedModuleId(mod.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-950/80 border-sky-400 text-white'
                          : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold truncate">{mod.title}</span>
                        {active && <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">{mod.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                data-testid="launch-3d-ar-btn"
                onClick={() =>
                  setStage({
                    kind: '3d_learning',
                    moduleId: selectedModuleId,
                    learningMode,
                    useCamera: canUseCameraAr,
                  })
                }
                className="flex-1 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Start Camera AR Session</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="launch-3d-standard-btn"
                onClick={() =>
                  setStage({
                    kind: '3d_learning',
                    moduleId: selectedModuleId,
                    learningMode,
                    useCamera: false,
                  })
                }
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Standard 3D Mode
              </button>
            </div>
          </div>

          {/* Option B — Full Interactive Veylentra Website in AR */}
          <div className="rounded-2xl bg-slate-900 border border-indigo-500/35 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/40 flex items-center justify-center text-indigo-300">
                  <Monitor className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">Option B</div>
                  <h3 className="text-lg font-bold text-white">Full Veylentra Website in AR</h3>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Open the complete, live interactive Veylentra website inside AR over your camera feed — click buttons, navigate pages, scroll long content, and type into inputs with the AR Virtual Keyboard and Hand Focus Mode.
              </p>

              {/* Study Focus vs Full App Navigation */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setSpatialMode('study_focus')}
                  className={`w-full p-3 rounded-xl border text-left cursor-pointer ${
                    spatialMode === 'study_focus'
                      ? 'bg-indigo-950/80 border-indigo-400 text-white'
                      : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Full Website + AR Virtual Keyboard</span>
                    {spatialMode === 'study_focus' && <CheckCircle2 className="w-4 h-4 text-indigo-400" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Opens the live interactive Veylentra website with automatic input focus detection, pinch clicking, scroll gestures, and Background Hand Focus Mode.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSpatialMode('full_app')}
                  className={`w-full p-3 rounded-xl border text-left cursor-pointer ${
                    spatialMode === 'full_app'
                      ? 'bg-indigo-950/80 border-indigo-400 text-white'
                      : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Full Website Presentation Spatial Mode</span>
                    {spatialMode === 'full_app' && <CheckCircle2 className="w-4 h-4 text-indigo-400" />}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Full-height movable/resizable live website frame with Two-Hand Transform Lock and Workspace Presets.
                  </p>
                </button>
              </div>

              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-400 space-y-1">
                <div className="font-semibold text-slate-200">Active Session Security</div>
                <p>
                  {currentUser
                    ? `Uses your existing authenticated session (${currentUser.name} · ${effectiveRole || currentUser.role}). No duplicate login required.`
                    : 'Uses active student session with full tenant isolation.'}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                data-testid="launch-website-ar-btn"
                onClick={() =>
                  setStage({
                    kind: '3d_veylentra',
                    spatialMode,
                    useCamera: canUseCameraAr,
                  })
                }
                className="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Launch Website AR</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="launch-website-no-cam-btn"
                onClick={() =>
                  setStage({
                    kind: '3d_veylentra',
                    spatialMode,
                    useCamera: false,
                  })
                }
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Without Camera
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mandatory First-Time Onboarding & Reopenable Guide Modal */}
      <ArOnboardingModal
        isOpen={showOnboarding}
        canSkip={onboardingDone}
        capabilities={capabilities}
        sensitivity={gestureSensitivity}
        onChangeSensitivity={setGestureSensitivity}
        initialTab={guideInitialTab}
        onComplete={() => {
          setOnboardingDone(true);
          setShowOnboarding(false);
        }}
        onClose={() => setShowOnboarding(false)}
      />
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VYTRON HoloLab Workspace
 * - Subject Switcher across all 6 disciplines (Biology, Chemistry, Physics, Astronomy, Earth Science, Math)
 * - Interactive 3D Virtual Lab Viewport + Guided/Free Exploration Mode
 * - Built-in Pedagogical Flow: Objective, Intro, Step-by-step Walkthrough, Part Inspection, Challenge, Quiz, Summary
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Atom,
  BookOpen,
  Box,
  Calculator,
  CheckCircle2,
  Compass,
  Dna,
  Globe,
  HelpCircle,
  Layers,
  Orbit,
  Sparkles,
  Target,
  X,
  XCircle,
  Zap,
  ZoomIn,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  HOLOLAB_MODULES,
  HOLOLAB_SUBJECTS,
  getHoloLabModulesBySubject,
  getHoloLabSubjectMeta,
} from './holoLabCatalog';
import { VytronActivityPulse } from '../ui/VytronHoloReticle';
import type { HoloLabSubjectId } from './holoLabTypes';
import { HoloLabViewport } from './HoloLabViewport';
import { ArWorldWorkspace } from '../ar/ArWorldWorkspace';
import type { Task, UserProfile } from '../../../../types';
import type { LearningTwinRouteTarget } from '../../../../lib/learningTwinService';

interface HoloLabWorkspaceProps {
  onBackToVytron: () => void;
  onClose: () => void;
  onInsertSnapshotToBoard?: (title: string, imageDataUrl: string) => void;
  initialModuleId?: string;
  initialOpenArWorld?: boolean;
  currentUser?: UserProfile | null;
  effectiveRole?: string;
  tasks?: Task[];
  onNavigateVeylentraTab?: (target: LearningTwinRouteTarget) => void;
}

const SUBJECT_ICON_MAP: Record<HoloLabSubjectId, React.ReactNode> = {
  biology: <Dna className="w-4 h-4 text-emerald-400" />,
  chemistry: <Atom className="w-4 h-4 text-amber-400" />,
  physics: <Zap className="w-4 h-4 text-sky-400" />,
  astronomy: <Orbit className="w-4 h-4 text-purple-400" />,
  earth_science: <Globe className="w-4 h-4 text-orange-400" />,
  mathematics: <Calculator className="w-4 h-4 text-indigo-400" />,
};

type PedTab = 'explore' | 'challenge' | 'quiz' | 'summary';

export const HoloLabWorkspace: React.FC<HoloLabWorkspaceProps> = ({
  onBackToVytron,
  onClose,
  onInsertSnapshotToBoard,
  initialModuleId,
  initialOpenArWorld = false,
  currentUser,
  effectiveRole,
  tasks,
  onNavigateVeylentraTab,
}) => {
  const initialFoundModule = useMemo(
    () => (initialModuleId ? HOLOLAB_MODULES.find((m) => m.id === initialModuleId) : undefined) || HOLOLAB_MODULES[0],
    [initialModuleId]
  );
  const [showArWorld, setShowArWorld] = useState<boolean>(initialOpenArWorld);
  const [activeSubject, setActiveSubject] = useState<HoloLabSubjectId>(initialFoundModule.subject);
  const subjectModules = useMemo(() => getHoloLabModulesBySubject(activeSubject), [activeSubject]);
  const [activeModuleId, setActiveModuleId] = useState<string>(initialFoundModule.id);

  useEffect(() => {
    if (initialModuleId) {
      const found = HOLOLAB_MODULES.find((m) => m.id === initialModuleId);
      if (found) {
        setActiveSubject(found.subject);
        setActiveModuleId(found.id);
      }
    }
  }, [initialModuleId]);

  useEffect(() => {
    setShowArWorld(Boolean(initialOpenArWorld));
  }, [initialOpenArWorld]);

  const activeModule = useMemo(() => {
    return (
      subjectModules.find((m) => m.id === activeModuleId) ||
      subjectModules[0] ||
      HOLOLAB_MODULES[0]
    );
  }, [subjectModules, activeModuleId]);

  const [variantId, setVariantId] = useState<string | undefined>(undefined);
  const [explorationMode, setExplorationMode] = useState<'guided' | 'free'>('guided');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(activeModule.parts[0]?.id || null);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [focusRequest, setFocusRequest] = useState<{ partId?: string; nonce: number; inside?: boolean } | null>(null);
  const [pedTab, setPedTab] = useState<PedTab>('explore');

  // Challenge & Quiz states
  const [challengeStatus, setChallengeStatus] = useState<'idle' | 'solved' | 'retry'>('idle');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [boardNotice, setBoardNotice] = useState<string | null>(null);

  const selectSubject = (sub: HoloLabSubjectId) => {
    const mods = getHoloLabModulesBySubject(sub);
    const first = mods[0];
    setActiveSubject(sub);
    if (first) {
      loadModule(first.id, first.supportsVariantSelector?.options[0]?.id);
    }
  };

  const loadModule = (modId: string, nextVariant?: string) => {
    const found = HOLOLAB_MODULES.find((m) => m.id === modId) || HOLOLAB_MODULES[0];
    setActiveModuleId(found.id);
    setVariantId(nextVariant || found.supportsVariantSelector?.options[0]?.id);
    setActiveStepIdx(0);
    setExplodeFactor(found.guidedSteps[0]?.recommendedExplode ?? 0);
    setSelectedPartId(found.guidedSteps[0]?.focusPartId || found.parts[0]?.id || null);
    setChallengeStatus('idle');
    setQuizAnswers({});
    setPedTab('explore');
    setFocusRequest({ partId: found.guidedSteps[0]?.focusPartId, nonce: Date.now() });
  };

  const ensureCellVariantForPart = (partId?: string | null) => {
    if (
      activeModule.id === 'bio-eukaryotic-cell' &&
      (partId === 'chloroplast' || partId === 'central_vacuole') &&
      variantId !== 'plant_cell'
    ) {
      setVariantId('plant_cell');
    }
  };

  const handleSelectPartFromViewport = (partId: string | null) => {
    ensureCellVariantForPart(partId);
    setSelectedPartId(partId);
    if (pedTab === 'challenge' && partId) {
      if (partId === activeModule.challenge.targetPartId) {
        setChallengeStatus('solved');
      } else {
        setChallengeStatus('retry');
      }
    }
  };

  const applyGuidedStep = (idx: number) => {
    const clamped = Math.max(0, Math.min(activeModule.guidedSteps.length - 1, idx));
    const step = activeModule.guidedSteps[clamped];
    setActiveStepIdx(clamped);
    if (step) {
      if (step.focusPartId) {
        ensureCellVariantForPart(step.focusPartId);
        setSelectedPartId(step.focusPartId);
      }
      if (typeof step.recommendedExplode === 'number') {
        setExplodeFactor(step.recommendedExplode);
      }
      setFocusRequest({ partId: step.focusPartId, nonce: Date.now() });
    }
  };

  const activePart = useMemo(
    () => activeModule.parts.find((p) => p.id === selectedPartId) || activeModule.parts[0],
    [activeModule, selectedPartId]
  );

  const subjectMeta = getHoloLabSubjectMeta(activeSubject);

  const quizCorrectCount = activeModule.quiz.reduce(
    (acc, q) => (quizAnswers[q.id] === q.correctIndex ? acc + 1 : acc),
    0
  );

  if (showArWorld) {
    return (
      <ArWorldWorkspace
        initialModuleId={activeModule.id}
        currentUser={currentUser}
        effectiveRole={effectiveRole}
        tasks={tasks}
        onNavigateVeylentraTab={onNavigateVeylentraTab}
        onBackToHoloLab={() => setShowArWorld(false)}
        onClose={onClose}
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Bar */}
      <div className="px-3 sm:px-5 py-2 sm:py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 basis-48">
          <button
            type="button"
            onClick={onBackToVytron}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>VYTRON</span>
          </button>
          <div className="h-5 w-px bg-slate-800 hidden sm:block" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate flex items-center gap-2">
              <span className="text-sky-400">HoloLab</span>
              <span className="text-slate-600">·</span>
              <span className="truncate">{activeModule.title}</span>
            </h2>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              {subjectMeta.label} · {activeModule.difficulty}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          {/* Guided vs Free Toggle */}
          <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setExplorationMode('guided')}
              className={`px-2 sm:px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors ${
                explorationMode === 'guided' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Compass className="w-3 h-3" />
              <span>Guided</span>
            </button>
            <button
              type="button"
              onClick={() => setExplorationMode('free')}
              className={`px-2 sm:px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors ${
                explorationMode === 'free' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Free Explore</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="hololab-open-ar-world"
            onClick={() => setShowArWorld(true)}
            className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Launch AR World inside HoloLab"
          >
            <Box className="w-3.5 h-3.5" />
            <span>AR World</span>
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

      {/* Subject Switcher + Module Tabs */}
      <div className="px-3 sm:px-5 py-2 bg-slate-900/60 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {HOLOLAB_SUBJECTS.map((sub) => {
            const active = sub.id === activeSubject;
            return (
              <button
                key={sub.id}
                type="button"
                data-testid={`hololab-subject-${sub.id}`}
                onClick={() => selectSubject(sub.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-800 border-indigo-500/70 text-white'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {SUBJECT_ICON_MAP[sub.id]}
                <span>{sub.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modules in Active Subject + Optional Variant */}
        <div className="flex items-center gap-2 flex-wrap">
          {subjectModules.map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => loadModule(mod.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                mod.id === activeModule.id
                  ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {mod.title}
            </button>
          ))}

          {activeModule.supportsVariantSelector && (
            <select
              value={variantId || activeModule.supportsVariantSelector.options[0]?.id}
              onChange={(e) => setVariantId(e.target.value)}
              aria-label={activeModule.supportsVariantSelector.label}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-sky-500/50 text-[11px] font-semibold text-sky-200 cursor-pointer"
            >
              {activeModule.supportsVariantSelector.options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Split Laboratory Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3 p-2.5 sm:p-3 overflow-y-auto lg:overflow-hidden">
        {/* Left/Center: 3D WebGL Interactive Stage */}
        <div className="lg:col-span-7 xl:col-span-8 h-[350px] sm:h-[420px] lg:h-full shrink-0 flex flex-col gap-2">
          <HoloLabViewport
            moduleDef={activeModule}
            variantId={variantId}
            selectedPartId={selectedPartId}
            onSelectPart={handleSelectPartFromViewport}
            explodeFactor={explodeFactor}
            onChangeExplodeFactor={setExplodeFactor}
            focusRequest={focusRequest}
            onCaptureSnapshot={
              onInsertSnapshotToBoard
                ? (dataUrl) => {
                    onInsertSnapshotToBoard(`HoloLab · ${activeModule.title}`, dataUrl);
                    setBoardNotice('Saved 3D snapshot onto whiteboard.');
                    setTimeout(() => setBoardNotice(null), 3200);
                  }
                : undefined
            }
          />
          {boardNotice && (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 font-semibold">
              {boardNotice}
            </div>
          )}
        </div>

        {/* Right: Pedagogical Guide, Part Inspector, Challenge, Quiz & Summary */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col lg:min-h-0 bg-slate-900 rounded-xl border border-slate-800 lg:overflow-hidden shrink-0 lg:shrink">
          {/* Objective & Short Introduction Header */}
          <div className="p-3.5 border-b border-slate-800 space-y-1.5 shrink-0 bg-slate-900">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
              Learning Objective
            </div>
            <p className="text-xs font-semibold text-white leading-relaxed">
              {activeModule.learningObjective}
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {activeModule.introduction}
            </p>
          </div>

          {/* Workflow Navigation Tabs */}
          <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/80 text-[11px] font-semibold shrink-0">
            {[
              { id: 'explore' as const, label: 'Explore', icon: <BookOpen className="w-3.5 h-3.5" /> },
              { id: 'challenge' as const, label: 'Challenge', icon: <Target className="w-3.5 h-3.5" /> },
              { id: 'quiz' as const, label: 'Quiz', icon: <HelpCircle className="w-3.5 h-3.5" /> },
              { id: 'summary' as const, label: 'Summary', icon: <Sparkles className="w-3.5 h-3.5" /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPedTab(t.id)}
                className={`py-2.5 px-2 flex items-center justify-center gap-1.5 border-b-2 transition-all cursor-pointer ${
                  pedTab === t.id
                    ? 'border-sky-400 text-white bg-sky-950/40 shadow-[inset_0_-2px_10px_rgba(56,189,248,0.25)]'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* Tab Body */}
          <div className="lg:flex-1 lg:overflow-y-auto p-3.5 space-y-3.5">
            {pedTab === 'explore' && (
              <>
                {/* Guided Step Walkthrough (shown in Guided mode) */}
                {explorationMode === 'guided' && activeModule.guidedSteps.length > 0 && (
                  <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/35 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-indigo-300">
                      <span>
                        Step {activeStepIdx + 1} of {activeModule.guidedSteps.length}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={activeStepIdx === 0}
                          onClick={() => applyGuidedStep(activeStepIdx - 1)}
                          className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={activeStepIdx >= activeModule.guidedSteps.length - 1}
                          onClick={() => applyGuidedStep(activeStepIdx + 1)}
                          className="px-2 py-0.5 rounded bg-indigo-600 text-white disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                    <h4 className="text-xs font-bold text-white">
                      {activeModule.guidedSteps[activeStepIdx]?.title}
                    </h4>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {activeModule.guidedSteps[activeStepIdx]?.instruction}
                    </p>
                  </div>
                )}

                {/* Contextual Selected 3D Part Inspector */}
                {activePart && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: activePart.colorHex }}
                        />
                        <h4 className="text-sm font-bold text-white truncate">{activePart.name}</h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            ensureCellVariantForPart(activePart.id);
                            setFocusRequest({ partId: activePart.id, nonce: Date.now(), inside: false });
                          }}
                          className="text-[11px] font-semibold text-slate-300 hover:text-white px-2 py-0.5 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                        >
                          Focus
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            ensureCellVariantForPart(activePart.id);
                            setFocusRequest({ partId: activePart.id, nonce: Date.now(), inside: true });
                          }}
                          className="text-[11px] font-bold text-emerald-300 hover:text-white px-2 py-0.5 rounded bg-emerald-950/70 hover:bg-emerald-800 border border-emerald-500/50 flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                          title="Fly camera right into the interior ultrastructure of this part"
                        >
                          <ZoomIn className="w-3 h-3 text-emerald-400" />
                          <span>Zoom Inside</span>
                        </button>
                      </div>
                    </div>
                    <div className="text-[11px] font-medium text-slate-400">{activePart.category}</div>
                    <p className="text-xs text-slate-200 leading-relaxed">{activePart.summary}</p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{activePart.functionDetail}</p>

                    {/* Internal Ultrastructure Features (when zooming inside) */}
                    {activePart.internalFeatures && activePart.internalFeatures.length > 0 && (
                      <div className="p-2 rounded-lg bg-indigo-950/40 border border-indigo-500/30 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-indigo-400" />
                          Internal Ultrastructure
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {activePart.internalFeatures.map((feat) => (
                            <span
                              key={feat}
                              className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-900/60 border border-indigo-500/35 text-indigo-200 font-medium"
                            >
                              {feat}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Active Real-Time Organelle Function Mechanism */}
                    {activePart.organelleFunction && (
                      <div className="p-3 rounded-xl bg-slate-950/90 border border-amber-500/40 space-y-2 shadow-[0_0_20px_rgba(245,158,11,0.15)]">
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-400">
                          <span className="flex items-center gap-1.5">
                            <Activity className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                            <span>Live Mechanism: {activePart.organelleFunction.actionName}</span>
                          </span>
                          <VytronActivityPulse active={true} color="#f59e0b" barCount={4} />
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {activePart.organelleFunction.mechanism}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 text-[10px] border-t border-slate-800">
                          <div className="p-1.5 rounded-lg bg-sky-950/40 border border-sky-500/30 text-sky-200 font-mono">
                            <span className="font-semibold text-slate-400 block uppercase text-[9px]">Molecular Output</span>
                            {activePart.organelleFunction.molecularOutput}
                          </div>
                          <div className="p-1.5 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 font-mono">
                            <span className="font-semibold text-slate-400 block uppercase text-[9px]">Energy State</span>
                            {activePart.organelleFunction.energyState}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="pt-1 border-t border-slate-800/80 text-[11px] text-emerald-300">
                      <span className="font-semibold">Key Principle:</span> {activePart.keyFact}
                    </div>
                  </div>
                )}

                {/* Quick Parts Selector */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    3D Model Components ({activeModule.parts.length})
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {activeModule.parts.map((part) => {
                      const active = part.id === activePart?.id;
                      return (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => {
                            ensureCellVariantForPart(part.id);
                            setSelectedPartId(part.id);
                            setFocusRequest({ partId: part.id, nonce: Date.now() });
                          }}
                          className={`px-2.5 py-2 rounded-lg text-left text-xs border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-indigo-600/20 border-indigo-500 text-white font-semibold'
                              : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: part.colorHex }}
                            />
                            <span className="truncate">{part.name}</span>
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">Inspect</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Complementary 2D Chart or Comparison Cards when pedagogically relevant */}
                {activeModule.complementary2D && (
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="text-xs font-bold text-slate-200">{activeModule.complementary2D.title}</div>
                    <p className="text-[11px] text-slate-400">{activeModule.complementary2D.caption}</p>

                    {activeModule.complementary2D.type === 'line_chart' &&
                      activeModule.complementary2D.chartData &&
                      activeModule.complementary2D.chartLines && (
                        <div className="h-36 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={activeModule.complementary2D.chartData}>
                              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                              <XAxis dataKey={activeModule.complementary2D.xKey} stroke="#64748b" tick={{ fontSize: 10 }} />
                              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} width={36} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0f172a',
                                  borderColor: '#334155',
                                  fontSize: '11px',
                                }}
                              />
                              {activeModule.complementary2D.chartLines.map((ln) => (
                                <Line
                                  key={ln.key}
                                  type="monotone"
                                  dataKey={ln.key}
                                  name={ln.label}
                                  stroke={ln.color}
                                  strokeWidth={2}
                                  dot={{ r: 3 }}
                                  isAnimationActive={false}
                                />
                              ))}
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      )}

                    {activeModule.complementary2D.type === 'diagram_cards' &&
                      activeModule.complementary2D.diagramCards && (
                        <div className="grid grid-cols-2 gap-2">
                          {activeModule.complementary2D.diagramCards.map((c) => (
                            <div
                              key={c.label}
                              className="p-2 rounded-lg bg-slate-900 border border-slate-800"
                            >
                              <div className="text-[10px] text-slate-400">{c.label}</div>
                              <div className="text-xs font-bold mt-0.5" style={{ color: c.accent }}>
                                {c.value}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                )}
              </>
            )}

            {pedTab === 'challenge' && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-indigo-500/40 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    Interactive 3D Challenge
                  </div>
                  <p className="text-xs text-white font-semibold leading-relaxed">
                    {activeModule.challenge.prompt}
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Hint: {activeModule.challenge.hint}
                  </p>
                </div>

                {challengeStatus === 'solved' && (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-200 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Challenge Completed</div>
                      <p className="text-[11px] text-emerald-100/90 mt-0.5">
                        {activeModule.challenge.successMessage}
                      </p>
                    </div>
                  </div>
                )}

                {challengeStatus === 'retry' && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2">
                    <XCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Selected: {activePart?.name}</div>
                      <p className="text-[11px] text-amber-100/90 mt-0.5">
                        Not quite that structure yet—orbit or adjust Explode View and click directly on the target in the 3D scene.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {pedTab === 'quiz' && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">Comprehension Check</span>
                  <span className="font-mono text-sky-300">
                    {quizCorrectCount} / {activeModule.quiz.length}
                  </span>
                </div>
                {activeModule.quiz.map((q, qi) => {
                  const chosen = quizAnswers[q.id];
                  const answered = typeof chosen === 'number';
                  return (
                    <div key={q.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <p className="text-xs font-semibold text-white">
                        {qi + 1}. {q.question}
                      </p>
                      <div className="space-y-1.5">
                        {q.options.map((opt, oi) => {
                          const isChosen = chosen === oi;
                          const isCorrect = oi === q.correctIndex;
                          let cls = 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600';
                          if (answered) {
                            if (isCorrect) cls = 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200';
                            else if (isChosen) cls = 'bg-rose-500/20 border-rose-500/60 text-rose-200';
                          }
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                              className={`w-full px-2.5 py-2 rounded-lg border text-left text-xs cursor-pointer transition-colors ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-[11px] text-slate-300 pt-1 border-t border-slate-800">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {pedTab === 'summary' && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                    Module Takeaways
                  </div>
                  <ul className="space-y-2">
                    {activeModule.summaryPoints.map((pt) => (
                      <li key={pt} className="flex items-start gap-2 text-xs text-slate-200 leading-relaxed">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                  <span className="text-slate-400">Progress Status</span>
                  <span className="font-semibold text-sky-300">
                    Challenge: {challengeStatus === 'solved' ? 'Complete' : 'Open'} · Quiz: {quizCorrectCount}/{activeModule.quiz.length}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

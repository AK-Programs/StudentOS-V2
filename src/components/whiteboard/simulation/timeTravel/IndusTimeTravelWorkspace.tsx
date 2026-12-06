/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Indus Valley Civilization — Time Travel Simulation Orchestrator
 * Coordinates:
 * - Regional Geography Map (no modern borders, 14 sites, 3 chronological periods)
 * - Skippable Time-Machine Arrival transition
 * - Guided Observation 3D Settlement Viewport (rotate/zoom/viewpoints, NO WASD/free-walk)
 * - Time-of-Day lighting selector (Morning / Afternoon / Evening)
 * - Object Inspector + Evidence Badges + AI History Guide
 * - Structured Character Role Dialogue
 * - Then vs Today Archaeological Comparison
 * - Persistent Discovery Journal & Curriculum Quiz
 * - Whiteboard Snapshot Capture
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Clock,
  Sun,
  Sunset,
  Sunrise,
  RotateCcw,
  BookMarked,
  Map as MapIcon,
  Camera,
  AlertTriangle,
  Users,
  Layers,
  GitCompare,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { INDUS_CIVILIZATION_PACKAGE } from '../../../../lib/simulations/timeTravel/indusValleyData';
import type {
  HistoricalCharacterProfile,
  HistoryTimeTravelProgress,
  IndusPeriodId,
  InteractiveHistoricalObject,
  TimeOfDayMode,
} from '../../../../lib/simulations/timeTravel/types';
import { IndusCivilizationMap } from './IndusCivilizationMap';
import { TimeMachineArrival } from './TimeMachineArrival';
import { Indus3DViewport, type Indus3DViewportHandle } from './Indus3DViewport';
import { HistoryGuidePanel } from './HistoryGuidePanel';
import {
  CharacterDialogueModal,
  DiscoveryJournalModal,
  ThenVsTodayModal,
} from './DiscoveryAndComparisonModal';
import { createAmbientSoundController, type AmbientSoundController } from './ambientAudio';

interface IndusTimeTravelWorkspaceProps {
  onBack: () => void;
  onInsertSnapshotToBoard?: (title: string, imageDataUrl: string) => void;
}

const LOCAL_PROGRESS_KEY = 'veylentra_history_indus_progress_v1';

function createDefaultProgress(): HistoryTimeTravelProgress {
  return {
    civilizationId: 'indus-valley-civilization',
    visitedSiteIds: ['mohenjo-daro'],
    inspectedObjectIds: [],
    talkedCharacterIds: [],
    completedPeriods: ['mature'],
    quizAnswers: {},
    notesCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

function mergeProgress(a: HistoryTimeTravelProgress, b: HistoryTimeTravelProgress): HistoryTimeTravelProgress {
  return {
    civilizationId: 'indus-valley-civilization',
    visitedSiteIds: Array.from(new Set([...(a.visitedSiteIds || []), ...(b.visitedSiteIds || [])])),
    inspectedObjectIds: Array.from(new Set([...(a.inspectedObjectIds || []), ...(b.inspectedObjectIds || [])])),
    talkedCharacterIds: Array.from(new Set([...(a.talkedCharacterIds || []), ...(b.talkedCharacterIds || [])])),
    completedPeriods: Array.from(new Set([...(a.completedPeriods || []), ...(b.completedPeriods || [])])) as IndusPeriodId[],
    quizAnswers: { ...(a.quizAnswers || {}), ...(b.quizAnswers || {}) },
    notesCount: Math.max(Number(a.notesCount || 0), Number(b.notesCount || 0)),
    updatedAt: new Date().toISOString(),
  };
}

export const IndusTimeTravelWorkspace: React.FC<IndusTimeTravelWorkspaceProps> = ({
  onBack,
  onInsertSnapshotToBoard,
}) => {
  const pkg = INDUS_CIVILIZATION_PACKAGE;

  const [mode, setMode] = useState<'map' | 'arrival' | 'explore_3d'>('map');
  const [selectedPeriod, setSelectedPeriod] = useState<IndusPeriodId>('mature');
  const [selectedSiteId, setSelectedSiteId] = useState<string>('mohenjo-daro');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayMode>('morning');
  const [compareEraView, setCompareEraView] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(true);

  const [activeObsIndex, setActiveObsIndex] = useState<number>(0);
  const [cameraResetNonce, setCameraResetNonce] = useState<number>(0);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [activeCharacterId, setActiveCharacterId] = useState<string | null>(null);
  const [isSoundMuted, setIsSoundMuted] = useState<boolean>(false);

  const [showThenVsToday, setShowThenVsToday] = useState(false);
  const [showJournal, setShowJournal] = useState(false);

  const viewportRef = useRef<Indus3DViewportHandle | null>(null);
  const audioRef = useRef<AmbientSoundController | null>(null);

  const [progress, setProgress] = useState<HistoryTimeTravelProgress>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PROGRESS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.civilizationId) return mergeProgress(createDefaultProgress(), parsed);
      }
    } catch {}
    return createDefaultProgress();
  });

  const buildAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token;
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const u = data?.session?.user;
      if (u?.id) headers['x-veylentra-uid'] = u.id;
      if (u?.email) headers['x-veylentra-email'] = u.email;
    } catch {}
    try {
      const storedUid = localStorage.getItem('studentos_user_id') || localStorage.getItem('veylentra_uid');
      if (storedUid && !headers['x-veylentra-uid']) headers['x-veylentra-uid'] = storedUid;
    } catch {}
    return headers;
  }, []);

  // Load persisted progress from backend once on mount
  useEffect(() => {
    let cancelled = false;
    const loadRemoteProgress = async () => {
      try {
        const headers = await buildAuthHeaders();
        const resp = await fetch(
          '/api/history/progress?civilizationId=indus-valley-civilization',
          { headers }
        );
        if (!resp.ok) return;
        const json = await resp.json().catch(() => null);
        if (!cancelled && json?.success && json.progress) {
          setProgress((prev) => {
            const merged = mergeProgress(prev, json.progress);
            try {
              localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(merged));
            } catch {}
            return merged;
          });
        }
      } catch {}
    };
    loadRemoteProgress();
    return () => {
      cancelled = true;
    };
  }, [buildAuthHeaders]);

  const persistProgress = useCallback(
    (updater: (prev: HistoryTimeTravelProgress) => HistoryTimeTravelProgress) => {
      setProgress((prev) => {
        const next = updater(prev);
        try {
          localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(next));
        } catch {}
        // Background sync to backend
        buildAuthHeaders()
          .then((headers) =>
            fetch('/api/history/progress', {
              method: 'POST',
              headers,
              body: JSON.stringify({ progress: next }),
            })
          )
          .catch(() => null);
        return next;
      });
    },
    [buildAuthHeaders]
  );

  const currentSettlement = useMemo(
    () => pkg.settlements.find((s) => s.id === selectedSiteId) || pkg.settlements[0],
    [pkg.settlements, selectedSiteId]
  );

  const currentPeriodDef = useMemo(
    () => pkg.periods.find((p) => p.id === selectedPeriod) || pkg.periods[1],
    [pkg.periods, selectedPeriod]
  );

  const activeObservationPoint = useMemo(() => {
    return (
      currentSettlement.observationPoints[activeObsIndex] ||
      currentSettlement.observationPoints[0]
    );
  }, [currentSettlement, activeObsIndex]);

  const selectedObject = useMemo(
    () =>
      currentSettlement.interactiveObjects.find((o) => o.id === selectedObjectId) ||
      null,
    [currentSettlement, selectedObjectId]
  );

  const [showDialogueModal, setShowDialogueModal] = useState<boolean>(false);
  const [customCharacterProfile, setCustomCharacterProfile] =
    useState<HistoricalCharacterProfile | null>(null);

  const activeCharacter = useMemo(
    () =>
      customCharacterProfile ||
      currentSettlement.characters.find((c) => c.id === activeCharacterId) ||
      null,
    [customCharacterProfile, currentSettlement, activeCharacterId]
  );

  // Manage ambient Web Audio soundscape across 3D settlement exploration
  useEffect(() => {
    if (mode !== 'explore_3d') {
      audioRef.current?.dispose();
      audioRef.current = null;
      return;
    }
    const ctrl = createAmbientSoundController();
    audioRef.current = ctrl;
    ctrl.setMuted(isSoundMuted);
    const hasRiver = currentSettlement.environmentTheme !== 'kutch_arid_stone';
    const hasMarket = currentSettlement.architectureStyle.hasLowerTown || currentSettlement.architectureStyle.hasCraftWorkshops;
    ctrl.setTheme(currentSettlement.environmentTheme, hasRiver, hasMarket);
    ctrl.playArrivalChime();

    return () => {
      ctrl.dispose();
      if (audioRef.current === ctrl) audioRef.current = null;
    };
  }, [mode, currentSettlement.id]);

  const handleTravelToSite = (siteId: string) => {
    const targetSite = pkg.settlements.find((s) => s.id === siteId) || pkg.settlements[0];
    setSelectedSiteId(targetSite.id);
    setActiveObsIndex(0);
    setSelectedObjectId(targetSite.interactiveObjects[0]?.id || null);
    setActiveCharacterId(null);
    setMode('arrival');
    persistProgress((prev) => ({
      ...prev,
      visitedSiteIds: Array.from(new Set([...prev.visitedSiteIds, targetSite.id])),
      completedPeriods: Array.from(new Set([...prev.completedPeriods, selectedPeriod])),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSelectObject = useCallback(
    (objectId: string) => {
      setSelectedObjectId(objectId);
      setActiveCharacterId(null);
      persistProgress((prev) => ({
        ...prev,
        inspectedObjectIds: Array.from(new Set([...prev.inspectedObjectIds, objectId])),
        updatedAt: new Date().toISOString(),
      }));
    },
    [persistProgress]
  );

  const handleFocusObject = useCallback(
    (obj: InteractiveHistoricalObject) => {
      handleSelectObject(obj.id);
      viewportRef.current?.focusPosition(obj.focusCameraPosition, obj.anchorPosition);
    },
    [handleSelectObject]
  );

  const handleSelectCharacter = useCallback(
    (charId: string, profile?: HistoricalCharacterProfile) => {
      setActiveCharacterId(charId);
      setCustomCharacterProfile(profile || null);
      if (charId) {
        persistProgress((prev) => ({
          ...prev,
          talkedCharacterIds: Array.from(new Set([...prev.talkedCharacterIds, charId])),
          updatedAt: new Date().toISOString(),
        }));
      }
    },
    [persistProgress]
  );

  const handleSwitchPeriod = (nextPeriod: IndusPeriodId) => {
    setSelectedPeriod(nextPeriod);
    persistProgress((prev) => ({
      ...prev,
      completedPeriods: Array.from(new Set([...prev.completedPeriods, nextPeriod])),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleCaptureSnapshot = () => {
    if (!onInsertSnapshotToBoard || !viewportRef.current) return;
    const dataUrl = viewportRef.current.captureSnapshot();
    if (dataUrl) {
      onInsertSnapshotToBoard(
        `${currentSettlement.name} (${currentPeriodDef.label})`,
        dataUrl
      );
    }
  };

  return (
    <div
      className={`flex flex-col bg-slate-950 text-slate-100 h-full overflow-hidden ${
        isFullscreen ? 'fixed inset-0 z-[75]' : ''
      }`}
    >
      {/* Top Time Travel Header */}
      <div className="px-3 sm:px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Library
          </button>

          <button
            type="button"
            onClick={() => setMode('map')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 ${
              mode === 'map'
                ? 'bg-amber-600 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-amber-300'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Indus Map
          </button>

          <div className="min-w-0 hidden md:block">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-white truncate">
                {mode === 'map' ? pkg.name : `${currentSettlement.name} — ${currentPeriodDef.label}`}
              </h3>
              <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/35 font-semibold">
                {currentPeriodDef.dateRange}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {mode === 'map'
                ? 'Select any of 14 Indus settlements and travel across 3 chronological phases'
                : currentSettlement.riverOrCoastContext}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {mode === 'explore_3d' && (
            <>
              {/* Era Selector */}
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                {pkg.periods.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSwitchPeriod(p.id)}
                    className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      selectedPeriod === p.id
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {p.id === 'early' ? 'Early' : p.id === 'mature' ? 'Mature' : 'Late'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setCompareEraView((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  compareEraView
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                <GitCompare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Compare Eras</span>
              </button>

              <button
                type="button"
                onClick={() => setShowThenVsToday(true)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Then vs Today</span>
              </button>

              {onInsertSnapshotToBoard && (
                <button
                  type="button"
                  onClick={handleCaptureSnapshot}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title="Capture Snapshot to Whiteboard"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Snapshot</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setShowJournal(true)}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <BookMarked className="w-3.5 h-3.5 text-emerald-400" />
            <span>Journal ({progress.visitedSiteIds.length}/14)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsSoundMuted((prev) => {
                const next = !prev;
                audioRef.current?.setMuted(next);
                return next;
              });
            }}
            className={`p-2 rounded-lg border cursor-pointer ${
              isSoundMuted
                ? 'bg-slate-900 border-slate-800 text-slate-500'
                : 'bg-slate-800 border-amber-500/35 text-amber-300 hover:bg-slate-700'
            }`}
            title={isSoundMuted ? 'Unmute Ambient Sound' : 'Mute Ambient Sound'}
          >
            {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {mode === 'map' ? (
        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <IndusCivilizationMap
            pkg={pkg}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={handleSwitchPeriod}
            selectedSiteId={selectedSiteId}
            onSelectSite={(id) => setSelectedSiteId(id)}
            onTravelToSite={handleTravelToSite}
            visitedSiteIds={progress.visitedSiteIds}
          />
        </div>
      ) : mode === 'arrival' ? (
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 flex items-center justify-center">
          <div className="w-full max-w-4xl">
            <TimeMachineArrival
              settlement={currentSettlement}
              period={currentPeriodDef}
              onComplete={() => setMode('explore_3d')}
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {/* Cautious Reconstruction Warning Banner when applicable */}
          {currentSettlement.cautiousReconstruction && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">Cautious Reconstruction Mode:</strong> {currentSettlement.excavationDepthNote}
              </div>
            </div>
          )}

          {/* Optional Compare Chronological Eras Strip */}
          {compareEraView && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-900 border border-indigo-500/35">
              {pkg.periods.map((p) => {
                const ctx = currentSettlement.periodContexts[p.id];
                const isActive = p.id === selectedPeriod;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSwitchPeriod(p.id)}
                    className={`p-2.5 rounded-lg border text-left space-y-1 cursor-pointer ${
                      isActive
                        ? 'bg-amber-600/15 border-amber-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-xs">{p.label}</span>
                      <span className="text-[10px] font-mono text-amber-300">{p.dateRange}</span>
                    </div>
                    <div className="text-[10px] font-bold text-sky-300">{ctx.statusLabel}</div>
                    <p className="text-[11px] text-slate-300 leading-snug">{ctx.summary}</p>
                    <div className="text-[10px] text-slate-400 italic">{ctx.keyChangeVsMature}</div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            {/* Left / Center 3D Settlement Stage */}
            <div className="xl:col-span-8 space-y-2.5 flex flex-col">
              {/* Observation Controls + Time of Day Strip */}
              <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1 mr-1">
                    <Compass className="w-3.5 h-3.5 text-amber-400" /> Viewpoints:
                  </span>
                  {currentSettlement.observationPoints.map((op, idx) => (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => {
                        setActiveObsIndex(idx);
                        setCameraResetNonce((n) => n + 1);
                        if (op.highlightObjectId) {
                          handleSelectObject(op.highlightObjectId);
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer ${
                        activeObsIndex === idx
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300'
                      }`}
                    >
                      {op.shortTitle}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCameraResetNonce((n) => n + 1)}
                    className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    title="Reset Camera to Current Viewpoint"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>

                {/* Time of Day Selector */}
                <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setTimeOfDay('morning')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      timeOfDay === 'morning' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sunrise className="w-3 h-3" /> Morning
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimeOfDay('afternoon')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      timeOfDay === 'afternoon' ? 'bg-sky-400 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sun className="w-3 h-3" /> Afternoon
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimeOfDay('evening')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      timeOfDay === 'evening' ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sunset className="w-3 h-3" /> Evening
                  </button>
                </div>
              </div>

              {/* Guided 3D Viewport (No backdrop-blur overlays inside!) */}
              <div className="relative h-[460px] sm:h-[520px] lg:h-[580px] rounded-xl border border-slate-800 overflow-hidden bg-slate-900 shadow-2xl">
                <Indus3DViewport
                  ref={viewportRef}
                  settlement={currentSettlement}
                  period={selectedPeriod}
                  timeOfDay={timeOfDay}
                  activeObservationPoint={activeObservationPoint}
                  selectedObjectId={selectedObjectId}
                  selectedCharacterId={activeCharacterId}
                  cameraResetNonce={cameraResetNonce}
                  isMuted={isSoundMuted}
                  onSelectObject={handleSelectObject}
                  onSelectCharacter={(charId) => {
                    handleSelectCharacter(charId);
                  }}
                  onOpenCharacterDialogueModal={(charId, profile) => {
                    handleSelectCharacter(charId, profile);
                    setShowDialogueModal(true);
                  }}
                />

                {/* Solid dark corner label (zero backdrop-blur) */}
                <div className="pointer-events-none absolute top-2.5 left-2.5 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-700 text-[11px] text-slate-200 max-w-xs shadow-md">
                  <div className="font-bold text-white">{activeObservationPoint.label}</div>
                  <div className="text-[10px] text-slate-400">
                    Drag to orbit · Right-drag/2-finger pan · Scroll/pinch to zoom · Tap ◆ or people
                  </div>
                </div>
              </div>

              {/* Quick Select Bar: Objects & Living Roles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-sky-400 flex items-center gap-1">
                    <Layers className="w-3 h-3" /> Landmarks & Artifacts ({currentSettlement.interactiveObjects.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentSettlement.interactiveObjects.map((obj) => (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => handleFocusObject(obj)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          selectedObjectId === obj.id
                            ? 'bg-sky-600 border-sky-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {obj.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
                    <Users className="w-3 h-3" /> Talk to People Here ({currentSettlement.characters.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentSettlement.characters.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          handleSelectCharacter(ch.id);
                          setShowDialogueModal(true);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 cursor-pointer ${
                          activeCharacterId === ch.id
                            ? 'bg-amber-600 border-amber-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600'
                        }`}
                        title="Talk to this person"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: ch.colorAccent }}
                        />
                        {ch.roleTitle}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Panel: Object Inspector + AI History Guide */}
            <div className="xl:col-span-4">
              <HistoryGuidePanel
                settlement={currentSettlement}
                period={currentPeriodDef}
                activeObservationPoint={activeObservationPoint}
                selectedObject={selectedObject}
                onFocusObject={handleFocusObject}
                buildAuthHeaders={buildAuthHeaders}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showDialogueModal && activeCharacter && (
        <CharacterDialogueModal
          character={activeCharacter}
          settlementName={currentSettlement.name}
          isMuted={isSoundMuted}
          onToggleMute={() => {
            setIsSoundMuted((prev) => {
              const next = !prev;
              audioRef.current?.setMuted(next);
              return next;
            });
          }}
          onClose={() => setShowDialogueModal(false)}
        />
      )}

      {showThenVsToday && (
        <ThenVsTodayModal
          settlement={currentSettlement}
          onClose={() => setShowThenVsToday(false)}
        />
      )}

      {showJournal && (
        <DiscoveryJournalModal
          pkg={pkg}
          progress={progress}
          onSelectSite={(siteId) => handleTravelToSite(siteId)}
          onAnswerQuiz={(qId, optIdx) => {
            persistProgress((prev) => ({
              ...prev,
              quizAnswers: { ...prev.quizAnswers, [qId]: optIdx },
              updatedAt: new Date().toISOString(),
            }));
          }}
          onClose={() => setShowJournal(false)}
        />
      )}
    </div>
  );
};

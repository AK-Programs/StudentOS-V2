/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Simulation Laboratory Modal
 * - Home Screen: 4 Subject Cards (Physics 12, Biology 10, Chemistry 10, Mathematics 10) + Popular Showcase
 * - Subject Library Screen: Search, Category filters, Difficulty levels, Launch, & Persistent Request a Simulation
 * - Interactive Simulation Workspace Screen
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  FlaskConical,
  Search,
  Atom,
  Dna,
  Calculator,
  Zap,
  Star,
  Play,
  ArrowLeft,
  PlusCircle,
  CheckCircle2,
  Send,
  Hourglass
} from 'lucide-react';
import {
  SIMULATION_CATALOG,
  SIMULATION_SUBJECT_META,
  POPULAR_SIMULATION_IDS,
  getSimulationById
} from '../../../lib/simulations/catalog';
import type {
  SimulationDefinition,
  SimulationDifficulty,
  SimulationSubject,
  PersistentSimulationRequest
} from '../../../lib/simulations/types';
import { SimulationWorkspace } from './SimulationWorkspace';
import { supabase } from '../../../lib/supabase';

interface SimulationLabModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSnapshotToBoard?: (title: string, imageDataUrl: string) => void;
  embeddedInVytron?: boolean;
  onBackToVytron?: () => void;
}

const SUBJECT_ICONS: Record<SimulationSubject, React.ReactNode> = {
  physics: <Zap className="w-6 h-6 text-sky-400" />,
  biology: <Dna className="w-6 h-6 text-emerald-400" />,
  chemistry: <Atom className="w-6 h-6 text-amber-400" />,
  mathematics: <Calculator className="w-6 h-6 text-violet-400" />,
  history: <Hourglass className="w-6 h-6 text-orange-400" />,
};

export const SimulationLabModal: React.FC<SimulationLabModalProps> = ({
  isOpen,
  onClose,
  onInsertSnapshotToBoard,
  embeddedInVytron = false,
  onBackToVytron,
}) => {
  const [view, setView] = useState<'home' | 'library' | 'workspace'>('home');
  const [activeSubject, setActiveSubject] = useState<SimulationSubject>('physics');
  const [activeSimId, setActiveSimId] = useState<string>('vehicle-motion-dynamics');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [difficultyFilter, setDifficultyFilter] = useState<'All' | SimulationDifficulty>('All');

  // Request a Simulation persistent modal
  const [requestOpen, setRequestOpen] = useState(false);
  const [reqTitle, setReqTitle] = useState('');
  const [reqTopic, setReqTopic] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqSubject, setReqSubject] = useState<SimulationSubject>('physics');
  const [reqDifficulty, setReqDifficulty] = useState<SimulationDifficulty>('Intermediate');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqStatus, setReqStatus] = useState<string | null>(null);
  const [requestsList, setRequestsList] = useState<PersistentSimulationRequest[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const loadRequests = async () => {
      try {
        const sb = supabase;
        const { data: sessionData } = await sb.auth.getSession();
        const token = sessionData?.session?.access_token;
        const resp = await fetch('/api/simulation-requests', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (resp.ok) {
          const json = await resp.json();
          if (Array.isArray(json.requests)) setRequestsList(json.requests);
        }
      } catch {}
    };
    loadRequests();
  }, [isOpen]);

  const subjectSims = useMemo(() => {
    return SIMULATION_CATALOG.filter((s) => {
      if (view === 'library' && s.subject !== activeSubject) return false;
      if (difficultyFilter !== 'All' && s.difficulty !== difficultyFilter) return false;
      if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.title.toLowerCase().includes(q) ||
          s.shortDescription.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [view, activeSubject, difficultyFilter, categoryFilter, searchQuery]);

  const subjectCategories = useMemo(() => {
    const cats = Array.from(
      new Set(SIMULATION_CATALOG.filter((s) => s.subject === activeSubject).map((s) => s.category))
    );
    return ['All', ...cats];
  }, [activeSubject]);

  const popularSims = useMemo(
    () => POPULAR_SIMULATION_IDS.map((id) => getSimulationById(id)).filter(Boolean) as SimulationDefinition[],
    []
  );

  const activeSim = useMemo(() => getSimulationById(activeSimId) || SIMULATION_CATALOG[0], [activeSimId]);

  if (!isOpen) return null;

  const launchSimulation = (sim: SimulationDefinition) => {
    setActiveSimId(sim.id);
    setActiveSubject(sim.subject);
    setView('workspace');
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle.trim()) return;
    setReqSubmitting(true);
    setReqStatus(null);
    try {
      const sb = supabase;
      const { data: sessionData } = await sb.auth.getSession();
      const token = sessionData?.session?.access_token;
      const resp = await fetch('/api/simulation-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          subject: reqSubject,
          title: reqTitle.trim(),
          topic: reqTopic.trim(),
          description: reqDesc.trim(),
          difficulty: reqDifficulty,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || 'Request failed');
      if (json.request) {
        setRequestsList((prev) => [json.request, ...prev]);
      }
      setReqTitle('');
      setReqTopic('');
      setReqDesc('');
      setReqStatus('Simulation request saved persistently.');
    } catch (err: any) {
      setReqStatus(err?.message || 'Unable to save request.');
    } finally {
      setReqSubmitting(false);
    }
  };

  const innerShell = (
    <div
      className={
        embeddedInVytron
          ? 'w-full h-full flex flex-col overflow-hidden text-slate-100 bg-slate-950'
          : 'w-full max-w-6xl h-[92vh] rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden text-slate-100'
      }
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Modal Shell Header (Hidden inside workspace which has its own header) */}
      {view !== 'workspace' && (
        <div className="px-4 sm:px-6 py-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {view === 'home' && embeddedInVytron && onBackToVytron && (
              <button
                type="button"
                onClick={onBackToVytron}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                title="Back to VYTRON"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>VYTRON</span>
              </button>
            )}
            {view === 'library' && (
              <button
                type="button"
                onClick={() => {
                  setView('home');
                  setSearchQuery('');
                  setCategoryFilter('All');
                  setDifficultyFilter('All');
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Back to Simulation Sandbox Home"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-white truncate">
                {view === 'home'
                  ? 'Simulation Sandbox'
                  : `${SIMULATION_SUBJECT_META[activeSubject].label} Simulation Sandbox`}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {view === 'home'
                  ? '43 Real-Time Interactive Labs · Physics · Biology · Chemistry · Mathematics · History Time Travel'
                  : SIMULATION_SUBJECT_META[activeSubject].tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setReqSubject(activeSubject);
                setRequestOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Request a Simulation</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close Simulation Sandbox"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

        {/* VIEW 1: HOME SCREEN */}
        {view === 'home' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-slate-950">
            {/* Search Across All 43 Simulations */}
            <div className="relative max-w-xl">
              <Search className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any simulation across Physics, Biology, Chemistry & Math..."
                className="w-full pl-10 pr-14 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:shadow-[0_0_20px_rgba(56,189,248,0.2)] transition-all"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                ⌘K
              </span>
            </div>

            {searchQuery.trim() ? (
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Matching Simulations ({subjectSims.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {subjectSims.map((sim) => (
                    <div
                      key={sim.id}
                      onClick={() => launchSimulation(sim)}
                      className="p-4 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-sky-400/60 hover:shadow-[0_0_20px_rgba(56,189,248,0.2)] cursor-pointer transition-all flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                            {sim.subject} · {sim.difficulty}
                          </span>
                          {sim.featured && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
                        </div>
                        <h4 className="text-sm font-bold text-white">{sim.title}</h4>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{sim.shortDescription}</p>
                      </div>
                      <span className="text-xs font-bold text-indigo-300 flex items-center gap-1 pt-1">
                        <Play className="w-3 h-3" /> Launch Simulation
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* 5 Subject Cards (4 STEM + History Time Travel) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {(['physics', 'biology', 'chemistry', 'mathematics', 'history'] as SimulationSubject[]).map((sub) => {
                    const meta = SIMULATION_SUBJECT_META[sub];
                    return (
                      <button
                        key={sub}
                        type="button"
                        data-testid={`subject-card-${sub}`}
                        onClick={() => {
                          if (sub === 'history') {
                            const indusSim = getSimulationById('indus-valley-civilization');
                            if (indusSim) {
                              launchSimulation(indusSim);
                              return;
                            }
                          }
                          setActiveSubject(sub);
                          setCategoryFilter('All');
                          setDifficultyFilter('All');
                          setView('library');
                        }}
                        className={`p-4 sm:p-5 rounded-2xl bg-gradient-to-br ${meta.gradientFrom} to-slate-900 border ${
                          sub === 'history'
                            ? 'border-orange-500/40 hover:border-orange-400 shadow-[0_0_15px_rgba(249,115,22,0.15)]'
                            : 'border-slate-800 hover:border-sky-400/70 hover:shadow-[0_0_25px_rgba(56,189,248,0.2)]'
                        } text-left transition-all hover:-translate-y-1 cursor-pointer flex flex-col justify-between gap-4 group relative overflow-hidden`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                            {SUBJECT_ICONS[sub]}
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${meta.badgeBg}`}>
                            {meta.countLabel}
                          </span>
                        </div>
                        <div>
                          <h3 className="text-base sm:text-lg font-black text-white group-hover:text-indigo-200 transition-colors">
                            {meta.label}
                          </h3>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">{meta.tagline}</p>
                          {sub === 'history' && (
                            <span className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/20 border border-orange-500/40 text-orange-200 text-[11px] font-bold">
                              <Play className="w-3 h-3" /> Start Exploring
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Popular Simulations Showcase */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" /> Popular Simulations
                    </h3>
                    <span className="text-xs text-slate-500">Instant Interactive Launch</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {popularSims.map((sim) => (
                      <div
                        key={sim.id}
                        onClick={() => launchSimulation(sim)}
                        className="p-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/50 cursor-pointer transition-all flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-indigo-300">
                              {sim.subject} · {sim.category}
                            </span>
                            {sim.badgeText && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                {sim.badgeText}
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-black text-white">{sim.title}</h4>
                          <p className="text-xs text-slate-400 mt-1 line-clamp-2">{sim.shortDescription}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                          <span className="text-slate-400">{sim.difficulty}</span>
                          <span className="font-bold text-indigo-300 flex items-center gap-1">
                            <Play className="w-3.5 h-3.5" /> Open Lab
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* VIEW 2: SUBJECT LIBRARY SCREEN */}
        {view === 'library' && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-950">
            {/* Search & Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${SIMULATION_SUBJECT_META[activeSubject].label} topics...`}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200"
              >
                {subjectCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    Category: {cat}
                  </option>
                ))}
              </select>

              <select
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200"
              >
                <option value="All">All Difficulties</option>
                <option value="Foundation">Foundation</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {subjectSims.map((sim) => (
                <div
                  key={sim.id}
                  onClick={() => launchSimulation(sim)}
                  className="p-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/60 cursor-pointer transition-all flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                        {sim.category}
                      </span>
                      <div className="flex items-center gap-1">
                        {sim.badgeText && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                            {sim.badgeText}
                          </span>
                        )}
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {sim.difficulty}
                        </span>
                      </div>
                    </div>
                    <h4 className="text-sm font-black text-white">{sim.title}</h4>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{sim.shortDescription}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                    <span className="font-mono text-[11px] text-slate-500 truncate max-w-[160px]">
                      {sim.formulas[0]}
                    </span>
                    <span className="font-bold text-indigo-300 flex items-center gap-1 shrink-0">
                      <Play className="w-3.5 h-3.5" /> Launch
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 3: INTERACTIVE WORKSPACE */}
        {view === 'workspace' && (
          <SimulationWorkspace
            sim={activeSim}
            onBack={() => setView(activeSim.subject === 'history' ? 'home' : 'library')}
            onInsertSnapshotToBoard={onInsertSnapshotToBoard}
          />
        )}

        {/* PERSISTENT REQUEST A SIMULATION DIALOG */}
        {requestOpen && (
          <div
            className="fixed inset-0 z-[80] bg-slate-950/80 flex items-center justify-center p-4"
            onClick={() => setRequestOpen(false)}
          >
            <div
              className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-indigo-400" /> Request a New Simulation
                </h3>
                <button
                  type="button"
                  onClick={() => setRequestOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitRequest} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-semibold">Subject</span>
                    <select
                      value={reqSubject}
                      onChange={(e) => setReqSubject(e.target.value as SimulationSubject)}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      <option value="physics">Physics</option>
                      <option value="biology">Biology</option>
                      <option value="chemistry">Chemistry</option>
                      <option value="mathematics">Mathematics</option>
                      <option value="history">History — Time Travel</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-semibold">Target Level</span>
                    <select
                      value={reqDifficulty}
                      onChange={(e) => setReqDifficulty(e.target.value as SimulationDifficulty)}
                      className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      <option value="Foundation">Foundation</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-slate-300 font-semibold">Simulation Title *</span>
                  <input
                    type="text"
                    required
                    value={reqTitle}
                    onChange={(e) => setReqTitle(e.target.value)}
                    placeholder="e.g., Doppler Effect & Sonic Boom Simulator"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-indigo-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-300 font-semibold">Curriculum Topic</span>
                  <input
                    type="text"
                    value={reqTopic}
                    onChange={(e) => setReqTopic(e.target.value)}
                    placeholder="e.g., Waves, Acoustics"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-indigo-500"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-300 font-semibold">What interactive parameters should it have?</span>
                  <textarea
                    rows={3}
                    value={reqDesc}
                    onChange={(e) => setReqDesc(e.target.value)}
                    placeholder="Describe variables, visualizations, and equations..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-indigo-500"
                  />
                </label>

                {reqStatus && (
                  <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{reqStatus}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={reqSubmitting || !reqTitle.trim()}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{reqSubmitting ? 'Saving Request...' : 'Submit Simulation Request'}</span>
                </button>
              </form>

              {requestsList.length > 0 && (
                <div className="pt-2 border-t border-slate-800 max-h-36 overflow-y-auto space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Recent Persisted Requests ({requestsList.length})
                  </div>
                  {requestsList.slice(0, 6).map((rq) => (
                    <div key={rq.id} className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-200 truncate">{rq.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 uppercase shrink-0">
                        {rq.subject} · {rq.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
    </div>
  );

  if (embeddedInVytron) {
    return innerShell;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      {innerShell}
    </div>
  );
};

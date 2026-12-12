/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Academic Intelligence & Spatial Learning Platform
 * Full Interactive Application Entry (also powers same-origin Website AR embed at `/?ar_embed=1`).
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  Camera,
  CheckCircle2,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Plus,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { LearningTwinDashboard } from './components/learningTwin/LearningTwinDashboard';
import { VytronModal } from './components/whiteboard/vytron/VytronModal';
import { HOLOLAB_MODULES, HOLOLAB_SUBJECTS } from './components/whiteboard/vytron/hololab/holoLabCatalog';
import type { LearningTwinRouteTarget } from './lib/learningTwinService';
import type { Task, UserProfile } from './types';

interface FlashcardItem {
  id: string;
  subject: string;
  front: string;
  back: string;
  mastered: boolean;
}

const INITIAL_FLASHCARDS: FlashcardItem[] = [
  {
    id: 'fc-1',
    subject: 'Biology',
    front: 'What organelle generates ATP through oxidative phosphorylation?',
    back: 'Mitochondria — inner cristae host the electron transport chain and ATP synthase.',
    mastered: true,
  },
  {
    id: 'fc-2',
    subject: 'Physics',
    front: 'State Faraday’s Law of Electromagnetic Induction.',
    back: 'Induced EMF equals the negative rate of change of magnetic flux (ε = -dΦ/dt).',
    mastered: false,
  },
  {
    id: 'fc-3',
    subject: 'Chemistry',
    front: 'What distinguishes a polar covalent bond from a nonpolar covalent bond?',
    back: 'Unequal electron sharing caused by an electronegativity difference between bonded atoms.',
    mastered: false,
  },
];

const INITIAL_TASKS: Task[] = [
  { id: 't1', title: 'Cell Biology Organelles Quiz', subject: 'Biology', completed: true, dueDate: '2026-12-10' },
  { id: 't2', title: 'Electromagnetic Induction Lab', subject: 'Physics', completed: false, dueDate: '2026-12-14' },
  { id: 't3', title: 'Quadratic Inequalities Worksheet', subject: 'Mathematics', completed: false, dueDate: '2026-12-16' },
  { id: 't4', title: 'Organic Functional Groups Notes', subject: 'Chemistry', completed: false, dueDate: '2026-12-18' },
];

function readEmbedUser(): UserProfile {
  const defaultUser: UserProfile = {
    uid: 'user-1',
    name: 'Aarav Sharma',
    email: 'aarav@veylentra.edu',
    role: 'student',
    grade: 'Grade 9',
    section: 'B',
    schoolId: 'school-1',
  };
  if (typeof window === 'undefined') return defaultUser;
  try {
    const raw = sessionStorage.getItem('veylentra_ar_embed_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.uid && parsed?.role) {
        return { ...defaultUser, ...parsed };
      }
    }
  } catch {}
  return defaultUser;
}

export default function App() {
  const isArEmbed = useMemo(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ar_embed') === '1',
    []
  );

  const [currentUser, setCurrentUser] = useState<UserProfile>(() => readEmbedUser());
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>(INITIAL_FLASHCARDS);
  const [flippedCardIds, setFlippedCardIds] = useState<Record<string, boolean>>({});

  // Top-level navigation
  const [activeTab, setActiveTab] = useState<
    'study_hub' | 'hololab_catalog' | 'assignments' | 'faculty'
  >('study_hub');
  const [studyHubSubTab, setStudyHubSubTab] = useState<
    'dashboard' | 'learning_twin' | 'flashcards' | 'planner'
  >('dashboard');

  // Interactive Search, Filter, & Form inputs (also exercised by Website AR Keyboard)
  const [globalSearch, setGlobalSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState('Physics');
  const [newCardFront, setNewCardFront] = useState('');
  const [newCardBack, setNewCardBack] = useState('');

  // Account & Voice Modal (with password field for security & AR Keyboard masking test)
  const [profileOpen, setProfileOpen] = useState(false);
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState('Easton');
  const [accountEmail, setAccountEmail] = useState(currentUser.email);
  const [accountPasscode, setAccountPasscode] = useState('');
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // VYTRON -> HoloLab -> AR World Modal
  const [vytronOpen, setVytronOpen] = useState(false);
  const [vytronInitialMode, setVytronInitialMode] = useState<'landing' | 'hololab' | 'sandbox'>('landing');
  const [vytronModuleId, setVytronModuleId] = useState<string | undefined>(undefined);
  const [vytronOpenArWorld, setVytronOpenArWorld] = useState(false);

  // Sync user to sessionStorage so Website AR iframe mirrors active user context without bypassing RBAC
  useEffect(() => {
    if (!isArEmbed) {
      try {
        sessionStorage.setItem('veylentra_ar_embed_user', JSON.stringify(currentUser));
      } catch {}
    }
  }, [currentUser, isArEmbed]);

  const openVytron = (
    mode: 'landing' | 'hololab' | 'sandbox',
    options?: { moduleId?: string; openArWorld?: boolean }
  ) => {
    if (isArEmbed && options?.openArWorld) {
      setProfileNotice('AR World is already active around this Veylentra workspace.');
      return;
    }
    setVytronInitialMode(mode);
    setVytronModuleId(options?.moduleId);
    setVytronOpenArWorld(Boolean(options?.openArWorld));
    setVytronOpen(true);
  };

  const handleNavigateTarget = (target: LearningTwinRouteTarget) => {
    if (target.openArWorld || target.openHoloLab || target.openVytron) {
      openVytron(target.openHoloLab || target.openArWorld ? 'hololab' : 'landing', {
        moduleId: target.moduleId,
        openArWorld: Boolean(target.openArWorld),
      });
      return;
    }
    if (target.tab === 'study_hub') {
      setActiveTab('study_hub');
      if (target.subTab) {
        setStudyHubSubTab(target.subTab as any);
      }
    } else if (target.tab === 'assignments') {
      setActiveTab('assignments');
    } else if (target.tab === 'hololab') {
      setActiveTab('hololab_catalog');
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTaskTitle.trim();
    if (!clean) return;
    setTasks((prev) => [
      {
        id: `t-${Date.now()}`,
        title: clean,
        subject: newTaskSubject,
        completed: false,
        dueDate: '2026-12-20',
      },
      ...prev,
    ]);
    setNewTaskTitle('');
  };

  const handleAddFlashcard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCardFront.trim() || !newCardBack.trim()) return;
    setFlashcards((prev) => [
      {
        id: `fc-${Date.now()}`,
        subject: subjectFilter === 'All' ? 'Biology' : subjectFilter,
        front: newCardFront.trim(),
        back: newCardBack.trim(),
        mastered: false,
      },
      ...prev,
    ]);
    setNewCardFront('');
    setNewCardBack('');
  };

  const filteredTasks = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return tasks.filter((t) => {
      const subMatch = subjectFilter === 'All' || t.subject === subjectFilter;
      const qMatch =
        !q || t.title.toLowerCase().includes(q) || (t.subject || '').toLowerCase().includes(q);
      return subMatch && qMatch;
    });
  }, [tasks, globalSearch, subjectFilter]);

  const filteredModules = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return HOLOLAB_MODULES.filter((m) => {
      const subMatch =
        subjectFilter === 'All' || m.subject.toLowerCase().includes(subjectFilter.toLowerCase());
      const qMatch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q);
      return subMatch && qMatch;
    });
  }, [globalSearch, subjectFilter]);

  const isStaff = currentUser.role === 'teacher' || currentUser.role === 'admin' || currentUser.role === 'super_admin';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Sticky Website Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/95 sticky top-0 z-40 px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-sky-500 flex items-center justify-center shadow-md shadow-indigo-500/20">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-white flex items-center gap-2">
              <span>Veylentra</span>
              <span className="text-[10px] font-mono text-indigo-300">
                {currentUser.schoolId} · {currentUser.role}
              </span>
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Academic Intelligence, VYTRON HoloLab &amp; AR World
            </p>
          </div>
        </div>

        {/* Global Website Nav */}
        <nav className="flex flex-wrap items-center gap-1 bg-slate-950/90 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            data-testid="nav-study-hub"
            onClick={() => setActiveTab('study_hub')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'study_hub' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Study Hub</span>
          </button>

          <button
            type="button"
            data-testid="nav-assignments"
            onClick={() => setActiveTab('assignments')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'assignments' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Assignments</span>
          </button>

          <button
            type="button"
            data-testid="nav-hololab-catalog"
            onClick={() => setActiveTab('hololab_catalog')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'hololab_catalog' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>HoloLab</span>
          </button>

          {isStaff && (
            <button
              type="button"
              data-testid="nav-faculty"
              onClick={() => setActiveTab('faculty')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'faculty' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Faculty Controls</span>
            </button>
          )}

          <button
            type="button"
            data-testid="nav-open-vytron"
            onClick={() => openVytron('landing')}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600/20 border border-indigo-500/40 text-indigo-200 hover:bg-indigo-600/40 cursor-pointer inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>VYTRON</span>
          </button>

          {!isArEmbed && (
            <button
              type="button"
              data-testid="nav-open-ar-world"
              onClick={() => openVytron('hololab', { openArWorld: true })}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer inline-flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>AR World</span>
            </button>
          )}
        </nav>

        {/* User Profile & Voice Settings */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="open-profile-settings-btn"
            onClick={() => setProfileOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-sky-500/60 text-xs flex items-center gap-2 cursor-pointer"
          >
            <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-sky-500 to-emerald-400 flex items-center justify-center text-[10px] font-bold text-slate-950">
              {currentUser.name.slice(0, 2).toUpperCase()}
            </div>
            <span className="hidden md:inline font-semibold text-slate-100">{currentUser.name}</span>
            <Settings className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      </header>

      {/* Search & Subject Filter Bar (Always reachable & scannable) */}
      <div className="border-b border-slate-800/80 bg-slate-900/50 px-3 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-2.5">
          <label className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              data-testid="veylentra-search-input"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search lessons, tasks, flashcards, or HoloLab 3D models..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </label>
          <select
            aria-label="Filter by subject"
            data-testid="veylentra-subject-select"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200 cursor-pointer"
          >
            <option value="All">All Subjects</option>
            <option value="Biology">Biology</option>
            <option value="Physics">Physics</option>
            <option value="Chemistry">Chemistry</option>
            <option value="Mathematics">Mathematics</option>
          </select>
          {profileNotice && (
            <div className="text-[11px] text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
              <span>{profileNotice}</span>
              <button type="button" onClick={() => setProfileNotice(null)} className="cursor-pointer">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Website Content */}
      <main className="flex-1 p-4 sm:p-6 max-w-7xl mx-auto w-full space-y-6">
        {activeTab === 'study_hub' && (
          <div className="space-y-6">
            {/* Study Hub Sub-tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'dashboard', label: 'Study Dashboard' },
                    { id: 'learning_twin', label: 'Learning Twin' },
                    { id: 'flashcards', label: 'Flashcards' },
                    { id: 'planner', label: 'Study Planner' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    data-testid={`study-subtab-${sub.id}`}
                    onClick={() => setStudyHubSubTab(sub.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      studyHubSubTab === sub.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>
                  {tasks.filter((t) => t.completed).length}/{tasks.length} tasks done
                </span>
              </div>
            </div>

            {studyHubSubTab === 'learning_twin' && (
              <LearningTwinDashboard
                currentUser={currentUser}
                tasks={tasks}
                onNavigateTarget={handleNavigateTarget}
                onBackToStudyHub={() => setStudyHubSubTab('dashboard')}
              />
            )}

            {studyHubSubTab === 'dashboard' && (
              <div className="space-y-6">
                {/* Hero Command Summary */}
                <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 border border-slate-800 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                      Welcome back, {currentUser.name}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white">
                      Your Daily Veylentra Academic Workspace
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                      Review spaced-repetition flashcards, track syllabus study goals in Learning Twin, or enter VYTRON HoloLab to explore 3D STEM labs.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setStudyHubSubTab('learning_twin')}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Open Learning Twin
                    </button>
                    <button
                      type="button"
                      onClick={() => openVytron('hololab')}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Open VYTRON HoloLab
                    </button>
                  </div>
                </div>

                {/* Quick Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-1">
                    <div className="text-xs text-slate-400">Active Study Tasks</div>
                    <div className="text-2xl font-bold text-white tabular-nums">{tasks.length}</div>
                    <div className="text-[11px] text-emerald-400">
                      {tasks.filter((t) => t.completed).length} completed this week
                    </div>
                  </div>
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-1">
                    <div className="text-xs text-slate-400">Flashcard Recall Deck</div>
                    <div className="text-2xl font-bold text-white tabular-nums">{flashcards.length}</div>
                    <div className="text-[11px] text-sky-400">SM-2 active spaced repetition</div>
                  </div>
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-1">
                    <div className="text-xs text-slate-400">HoloLab 3D Modules</div>
                    <div className="text-2xl font-bold text-white tabular-nums">{HOLOLAB_MODULES.length}</div>
                    <div className="text-[11px] text-indigo-400">Interactive STEM &amp; AR labs</div>
                  </div>
                </div>

                {/* Interactive Task List & Quick Task Creator */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-sky-400" />
                      <span>Upcoming Study Checklists</span>
                    </h3>
                    <form onSubmit={handleAddTask} className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        data-testid="new-task-input"
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Add a study task..."
                        className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500"
                      />
                      <select
                        value={newTaskSubject}
                        onChange={(e) => setNewTaskSubject(e.target.value)}
                        className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200"
                      >
                        <option value="Physics">Physics</option>
                        <option value="Biology">Biology</option>
                        <option value="Chemistry">Chemistry</option>
                        <option value="Mathematics">Mathematics</option>
                      </select>
                      <button
                        type="submit"
                        data-testid="add-task-submit"
                        className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </form>
                    <div className="space-y-2">
                      {filteredTasks.map((task) => (
                        <label
                          key={task.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={task.completed}
                              onChange={() =>
                                setTasks((prev) =>
                                  prev.map((item) =>
                                    item.id === task.id ? { ...item, completed: !item.completed } : item
                                  )
                                )
                              }
                              className="w-4 h-4 accent-emerald-500 rounded"
                            />
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-semibold truncate ${
                                  task.completed ? 'line-through text-slate-500' : 'text-slate-100'
                                }`}
                              >
                                {task.title}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {task.subject} · Due {task.dueDate}
                              </div>
                            </div>
                          </div>
                          {task.completed && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Quick STEM HoloLab Jump Cards (Scrollable long content) */}
                  <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Layers className="w-4 h-4 text-indigo-400" />
                      <span>Recommended 3D STEM Modules</span>
                    </h3>
                    <div className="space-y-2.5">
                      {HOLOLAB_MODULES.slice(0, 5).map((mod) => (
                        <div
                          key={mod.id}
                          className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{mod.title}</div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {mod.subject} · {mod.parts.length} interactive 3D parts
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openVytron('hololab', { moduleId: mod.id })}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                          >
                            Inspect 3D
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {studyHubSubTab === 'flashcards' && (
              <div className="space-y-5">
                <form
                  onSubmit={handleAddFlashcard}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 grid grid-cols-1 md:grid-cols-3 gap-2.5"
                >
                  <input
                    type="text"
                    value={newCardFront}
                    onChange={(e) => setNewCardFront(e.target.value)}
                    placeholder="Question / Front of flashcard..."
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={newCardBack}
                    onChange={(e) => setNewCardBack(e.target.value)}
                    placeholder="Answer / Back of flashcard..."
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Create Flashcard
                  </button>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {flashcards.map((card) => {
                    const flipped = Boolean(flippedCardIds[card.id]);
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() =>
                          setFlippedCardIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))
                        }
                        className="text-left p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-sky-500/60 space-y-2.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-sky-400">{card.subject}</span>
                          <span className="text-slate-400">{flipped ? 'Answer' : 'Tap to flip'}</span>
                        </div>
                        <p className="text-xs sm:text-sm font-medium text-white leading-relaxed">
                          {flipped ? card.back : card.front}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {studyHubSubTab === 'planner' && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Weekly Study Planner</h3>
                  <span className="text-xs text-slate-400">
                    {tasks.filter((t) => !t.completed).length} sessions remaining
                  </span>
                </div>
                <form onSubmit={handleAddTask} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Plan a new revision session..."
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Schedule Session
                  </button>
                </form>
                <div className="space-y-2">
                  {filteredTasks.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
                    >
                      <span>
                        <strong className="text-white">{t.title}</strong>{' '}
                        <span className="text-slate-400">({t.subject})</span>
                      </span>
                      <span className="text-slate-400">{t.dueDate}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'assignments' && (
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <h2 className="text-lg font-bold text-white">Assignments &amp; Lab Readiness</h2>
            <div className="space-y-2.5">
              {filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{task.title}</div>
                    <div className="text-xs text-slate-400">
                      {task.subject} · Due {task.dueDate}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setTasks((prev) =>
                        prev.map((item) =>
                          item.id === task.id ? { ...item, completed: !item.completed } : item
                        )
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      task.completed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {task.completed ? 'Submitted' : 'Mark Complete'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'hololab_catalog' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">Veylentra HoloLab Catalog</h2>
                <p className="text-xs text-slate-400">
                  Select any 3D STEM lab to explore inside VYTRON or launch AR World.
                </p>
              </div>
              {!isArEmbed && (
                <button
                  type="button"
                  onClick={() => openVytron('hololab', { openArWorld: true })}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Open AR World</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {HOLOLAB_SUBJECTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSubjectFilter(s.label.split(' ')[0])}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-sky-500/50 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredModules.map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                      {mod.subject} · {mod.difficulty}
                    </div>
                    <h3 className="text-sm font-bold text-white">{mod.title}</h3>
                    <p className="text-xs text-slate-400 line-clamp-2">{mod.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => openVytron('hololab', { moduleId: mod.id })}
                      className="flex-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Open 3D Lab
                    </button>
                    {!isArEmbed && (
                      <button
                        type="button"
                        onClick={() => openVytron('hololab', { moduleId: mod.id, openArWorld: true })}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        AR
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'faculty' && isStaff && (
          <div className="rounded-2xl bg-slate-900 border border-indigo-500/35 p-5 space-y-3">
            <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold uppercase tracking-wider">
              <UserCheck className="w-4 h-4" />
              <span>RBAC Protected Staff View ({currentUser.role})</span>
            </div>
            <h2 className="text-lg font-bold text-white">Faculty &amp; Cohort Oversight</h2>
            <p className="text-xs text-slate-300">
              Scoped to tenant <strong className="text-white">{currentUser.schoolId}</strong>. Review cohort readiness and publish HoloLab simulations for {currentUser.grade}.
            </p>
          </div>
        )}
      </main>

      {/* Profile, Voice & Account Settings Modal (with outside-click dismissal & real password input) */}
      {profileOpen && (
        <div
          data-testid="profile-modal-backdrop"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setProfileOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Profile and AI Voice Settings"
            data-testid="profile-modal-dialog"
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-sky-400" />
                <h2 className="text-sm font-bold text-white">Profile, Account &amp; Voice</h2>
              </div>
              <button
                type="button"
                data-testid="close-profile-modal-btn"
                onClick={() => setProfileOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Voice Settings */}
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>AI Voice (Phonon Opt-In)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAiVoiceEnabled((v) => !v)}
                  className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                    aiVoiceEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {aiVoiceEnabled ? 'On' : 'Off'}
                </button>
              </div>
              <select
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
              >
                <option value="Easton">Easton — Male (American)</option>
                <option value="Micah">Micah — Male (American)</option>
                <option value="Trevor">Trevor — Male (British)</option>
                <option value="Zoey">Zoey — Female (American)</option>
                <option value="Harper">Harper — Female (British)</option>
              </select>
            </div>

            {/* Security / Passcode / Role Check Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setCurrentUser((u) => ({ ...u, email: accountEmail }));
                setProfileNotice('Account settings updated cleanly.');
                setProfileOpen(false);
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block text-slate-400 mb-1">Academic Email</label>
                <input
                  type="email"
                  data-testid="profile-email-input"
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-amber-400" />
                  <span>Verification Passcode</span>
                </label>
                <input
                  type="password"
                  data-testid="profile-password-input"
                  value={accountPasscode}
                  onChange={(e) => setAccountPasscode(e.target.value)}
                  placeholder="Enter passcode..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentUser((u) => ({
                      ...u,
                      role: u.role === 'student' ? 'teacher' : 'student',
                    }))
                  }
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  Switch Role ({currentUser.role === 'student' ? 'Teacher' : 'Student'})
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Real VYTRON Modal (contains HoloLab & Upgraded AR World) */}
      <VytronModal
        isOpen={vytronOpen}
        onClose={() => {
          setVytronOpen(false);
          setVytronOpenArWorld(false);
        }}
        initialMode={vytronInitialMode}
        initialHoloLabModuleId={vytronModuleId}
        initialOpenArWorld={vytronOpenArWorld}
        currentUser={currentUser}
        effectiveRole={currentUser.role}
        tasks={tasks}
        onNavigateVeylentraTab={handleNavigateTarget}
      />
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Learning Twin Dashboard (Inside Study Hub)
 * Tagline: Understand Your Progress. Discover Your Potential.
 *
 * Sections:
 * A. Learning Overview (Hero, Progress Ring, KPI Cards, Honest Empty State, Recommendations)
 * B. Subject Intelligence (Interactive Subject Drill-Down, Filtered Charts & Actions)
 * C. Knowledge Strengths & Improvement Opportunities (Expandable Evidence, Encouraging Tone)
 * D. Personalized Study Recommendations & Kreylis AI Study Coach
 * E. Learning Timeline (Chronological Activity Feed with Subject & Date Filters)
 * F. Learning Goals (Full CRUD: Create, Due Date, Increment, Complete/Pause, Delete)
 * G. Progress Insights & Privacy Transparency (Recharts Visuals + Data Policy)
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FlaskConical,
  GraduationCap,
  Info,
  Layers,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Task, UserProfile } from '../../types';
import {
  createLearningGoal,
  deleteLearningGoal,
  fetchLearningTwinProfile,
  requestKreylisLearningInterpretation,
  updateLearningGoal,
  type LearningGoal,
  type LearningTwinAIInterpretation,
  type LearningTwinProfile,
  type LearningTwinRouteTarget,
} from '../../lib/learningTwinService';
import {
  AnimatedCircularProgressBar,
  BorderBeam,
  CardSpotlight,
  NumberTicker,
  SplitTextReveal,
} from '../ui/animatedComponents';

interface LearningTwinDashboardProps {
  currentUser: UserProfile;
  tasks: Task[];
  onNavigateTarget: (target: LearningTwinRouteTarget) => void;
  onBackToStudyHub?: () => void;
  compact?: boolean;
}

type TwinSectionId = 'overview' | 'subjects' | 'strengths_focus' | 'timeline' | 'goals' | 'insights';

const SUBJECT_OPTIONS = [
  'Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Astronomy',
  'Geography & Earth Science',
  'History',
  'English',
  'Computer Science',
  'General Studies',
];

const BAR_COLORS = ['#38bdf8', '#10b981', '#818cf8', '#f59e0b', '#22d3ee', '#34d399'];

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

export const LearningTwinDashboard: React.FC<LearningTwinDashboardProps> = ({
  currentUser,
  tasks,
  onNavigateTarget,
  onBackToStudyHub,
  compact = false,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [profile, setProfile] = useState<LearningTwinProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active section navigation
  const [activeSection, setActiveSection] = useState<TwinSectionId>('overview');

  // Subject Intelligence interactive selection & expand states
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [expandedStrengthId, setExpandedStrengthId] = useState<string | null>(null);
  const [expandedImproveId, setExpandedImproveId] = useState<string | null>(null);

  // Timeline filters
  const [timelineSubject, setTimelineSubject] = useState<string>('all');
  const [timelineRange, setTimelineRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');

  // Goal creation form state
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalSubject, setGoalSubject] = useState('Mathematics');
  const [goalChapter, setGoalChapter] = useState('');
  const [goalTargetType, setGoalTargetType] = useState<LearningGoal['targetType']>('mastery');
  const [goalTargetCount, setGoalTargetCount] = useState(4);
  const [goalDueDate, setGoalDueDate] = useState('');
  const [goalSaving, setGoalSaving] = useState(false);

  // Kreylis AI interpretation state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<LearningTwinAIInterpretation | null>(null);
  const [aiFocusLabel, setAiFocusLabel] = useState<string | null>(null);
  const [showPrivacyPanel, setShowPrivacyPanel] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    setError(null);
    const res = await fetchLearningTwinProfile({ currentUser, tasks });
    if (res.ok && res.profile) {
      setProfile(res.profile);
      setSelectedSubject((prev) => {
        if (prev && res.profile!.subjects.some((s) => s.subject === prev)) return prev;
        return res.profile!.subjects[0]?.subject ?? null;
      });
    } else {
      setProfile(null);
      setError(res.error || 'Could not load your Learning Twin right now.');
    }
    setLoading(false);
  }, [currentUser?.uid, currentUser?.email, tasks]);

  useEffect(() => {
    setProfile(null);
    setAiResult(null);
    loadProfile();
  }, [currentUser?.uid]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim() || goalSaving) return;
    setGoalSaving(true);
    const res = await createLearningGoal({
      title: goalTitle.trim(),
      subject: goalSubject,
      chapter: goalChapter.trim() || undefined,
      targetType: goalTargetType,
      targetCount: goalTargetCount,
      dueDate: goalDueDate || undefined,
    });
    setGoalSaving(false);
    if (res.ok && res.goal) {
      setGoalTitle('');
      setGoalChapter('');
      setGoalTargetCount(4);
      setGoalDueDate('');
      setShowGoalForm(false);
      await loadProfile();
    } else {
      setError(res.error || 'Failed to save goal.');
    }
  };

  const handleStepGoal = async (goal: LearningGoal, delta: number) => {
    const nextCount = Math.max(0, Math.min(goal.targetCount, goal.currentCount + delta));
    const res = await updateLearningGoal(goal.id, {
      currentCount: nextCount,
      status: nextCount >= goal.targetCount ? 'completed' : 'active',
    });
    if (res.ok) {
      await loadProfile();
    }
  };

  const handleToggleGoalStatus = async (goal: LearningGoal, nextStatus: LearningGoal['status']) => {
    const res = await updateLearningGoal(goal.id, {
      status: nextStatus,
      currentCount:
        nextStatus === 'completed'
          ? goal.targetCount
          : goal.status === 'completed'
          ? Math.max(0, goal.targetCount - 1)
          : goal.currentCount,
    });
    if (res.ok) {
      await loadProfile();
    }
  };

  const handleDeleteGoal = async (goalId: string) => {
    const res = await deleteLearningGoal(goalId);
    if (res.ok) {
      await loadProfile();
    }
  };

  const handleAskKreylis = async (topic?: string) => {
    if (!profile || aiLoading) return;
    setAiLoading(true);
    setAiFocusLabel(topic || 'Overall Learning Profile');
    const res = await requestKreylisLearningInterpretation(profile, topic);
    setAiLoading(false);
    if (res.ok && res.data) {
      setAiResult(res.data);
    }
  };

  const filteredTimeline = useMemo(() => {
    if (!profile) return [];
    const now = Date.now();
    const maxAgeMs =
      timelineRange === '7d'
        ? 7 * 86400000
        : timelineRange === '30d'
        ? 30 * 86400000
        : timelineRange === '90d'
        ? 90 * 86400000
        : Infinity;

    return profile.timeline.filter((item) => {
      if (timelineSubject !== 'all' && item.subject !== timelineSubject) return false;
      if (maxAgeMs !== Infinity) {
        const ts = new Date(item.date).getTime();
        if (!Number.isNaN(ts) && now - ts > maxAgeMs) return false;
      }
      return true;
    });
  }, [profile, timelineSubject, timelineRange]);

  const subjectChartData = useMemo(() => {
    if (!profile) return [];
    return profile.subjects.map((s) => ({
      subject: s.subject.length > 14 ? `${s.subject.slice(0, 12)}…` : s.subject,
      fullSubject: s.subject,
      progressPct: s.assessmentAveragePct ?? s.completionRatePct ?? 0,
      basis: s.assessmentAveragePct !== null ? 'Assessment Avg' : 'Activity Completion',
    }));
  }, [profile]);

  // Overall progress ring percentage derived strictly from real evidence (0 when no evidence)
  const overallRingPct = useMemo(() => {
    if (!profile || !profile.hasSufficientData) return 0;
    if (profile.summary.overallAssessmentAveragePct !== null) {
      return profile.summary.overallAssessmentAveragePct;
    }
    const totalActivities = profile.subjects.reduce((acc, s) => acc + s.totalActivities, 0);
    if (totalActivities === 0) return 0;
    return Math.round((profile.summary.completedActivitiesCount / totalActivities) * 100);
  }, [profile]);

  const activeSubjectRecord = useMemo(() => {
    if (!profile || !selectedSubject) return null;
    return profile.subjects.find((s) => s.subject === selectedSubject) ?? profile.subjects[0] ?? null;
  }, [profile, selectedSubject]);

  const activeSubjectStrengths = useMemo(() => {
    if (!profile || !activeSubjectRecord) return [];
    return profile.strengths.filter((s) => s.subject === activeSubjectRecord.subject);
  }, [profile, activeSubjectRecord]);

  const activeSubjectOpportunities = useMemo(() => {
    if (!profile || !activeSubjectRecord) return [];
    return profile.topicsToImprove.filter((t) => t.subject === activeSubjectRecord.subject);
  }, [profile, activeSubjectRecord]);

  const activeSubjectTrend = useMemo(() => {
    if (!profile || !activeSubjectRecord) return [];
    return profile.assessmentTrend.filter((pt) => pt.subject === activeSubjectRecord.subject);
  }, [profile, activeSubjectRecord]);

  const activeSubjectRecs = useMemo(() => {
    if (!profile || !activeSubjectRecord) return [];
    return profile.recommendations.filter((r) => r.subject === activeSubjectRecord.subject);
  }, [profile, activeSubjectRecord]);

  const sectionTabs: Array<{ id: TwinSectionId; label: string; count?: number }> = useMemo(
    () => [
      { id: 'overview', label: 'Overview' },
      { id: 'subjects', label: 'Subject Intelligence', count: profile?.subjects.length ?? 0 },
      { id: 'strengths_focus', label: 'Strengths & Growth' },
      { id: 'timeline', label: 'Timeline', count: profile?.timeline.length ?? 0 },
      { id: 'goals', label: 'Goals', count: profile?.goals.length ?? 0 },
      { id: 'insights', label: 'Charts & Privacy' },
    ],
    [profile?.subjects.length, profile?.timeline.length, profile?.goals.length]
  );

  const motionEase = [0.16, 1, 0.3, 1] as const;

  if (loading && !profile) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
        <p className="text-sm font-medium text-slate-300">Building your evidence-based Learning Twin…</p>
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="max-w-2xl mx-auto my-8 p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white">Learning Twin Unavailable</h2>
          {onBackToStudyHub && (
            <button
              type="button"
              onClick={onBackToStudyHub}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Study Hub</span>
            </button>
          )}
        </div>
        <p className="text-sm text-slate-300">{error}</p>
        <button
          type="button"
          onClick={loadProfile}
          className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div
      data-testid="learning-twin-dashboard"
      className={`mx-auto space-y-6 ${compact ? 'p-3' : 'max-w-6xl pb-14'}`}
    >
      {/* Top Breadcrumb Bar (Study Hub → Learning Twin) */}
      {!compact && onBackToStudyHub && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToStudyHub}
            data-testid="learning-twin-back-studyhub"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-sky-400" />
            <span>Back to Study Hub</span>
          </button>
          <button
            type="button"
            onClick={loadProfile}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-400' : ''}`} />
            <span>Refresh Evidence</span>
          </button>
        </div>
      )}

      {/* A. HERO INTELLIGENCE CARD */}
      <motion.section
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: motionEase }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900/95 to-slate-950 border border-slate-800/90 p-5 sm:p-7 shadow-2xl space-y-6"
      >
        {!prefersReducedMotion && (
          <BorderBeam size={260} duration={16} colorFrom="#38bdf8" colorTo="#10b981" borderWidth={1.2} />
        )}

        {/* Subtle ambient corner glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sky-500/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 max-w-2xl">
            {/* Overall Progress Ring */}
            <div className="shrink-0 self-start sm:self-center">
              <AnimatedCircularProgressBar
                value={overallRingPct}
                size={96}
                strokeWidth={8}
                gaugePrimaryColor={
                  overallRingPct >= 80 ? '#10b981' : overallRingPct >= 60 ? '#38bdf8' : '#818cf8'
                }
                gaugeSecondaryColor="rgba(148, 163, 184, 0.14)"
              >
                <div className="text-center">
                  <div className="text-lg font-bold text-white tabular-nums leading-none">
                    {profile.hasSufficientData ? `${overallRingPct}%` : '—'}
                  </div>
                  <div className="text-[10px] font-medium text-slate-400 mt-1">
                    {profile.summary.overallAssessmentAveragePct !== null
                      ? 'Avg Score'
                      : profile.hasSufficientData
                      ? 'Completed'
                      : 'Starting'}
                  </div>
                </div>
              </AnimatedCircularProgressBar>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-sky-400">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Study Hub · Learning Twin</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-200 font-medium">{profile.student.name}</span>
                {(profile.student.grade || profile.student.section) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {profile.student.grade} {profile.student.section}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                <SplitTextReveal text="Understand Your Progress. Discover Your Potential." stagger={0.03} />
              </h1>

              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Grounded strictly in your verified Veylentra assessments, study planner sessions, flashcard mastery,
                and personal academic goals.
              </p>
            </div>
          </div>

          {/* Primary Actions (Zero MindWorld links) */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <motion.button
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              type="button"
              onClick={() => handleAskKreylis()}
              disabled={aiLoading}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-sky-900/30"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Ask Kreylis Coach</span>
            </motion.button>

            <button
              type="button"
              onClick={() => onNavigateTarget({ tab: 'whiteboard', subTab: 'hololab' })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-4 h-4 text-emerald-400" />
              <span>Open HoloLab</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPrivacyPanel((v) => !v)}
              className={`px-3 py-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                showPrivacyPanel
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-slate-950/80 hover:bg-slate-800 border-slate-800 text-slate-300'
              }`}
              title="How Learning Twin uses your data"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Privacy</span>
            </button>
          </div>
        </div>

        {/* Quantitative KPI Strip (Animated NumberTickers, Tabular Numerals, Honest Missing Data) */}
        <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80">
          <CardSpotlight className="p-4 bg-slate-950/75 border-slate-800/80" spotlightColor="rgba(56, 189, 248, 0.12)">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Subjects Studied</span>
              <BookOpen className="w-3.5 h-3.5 text-sky-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white tabular-nums">
              <NumberTicker value={profile.summary.subjectsStudiedCount} className="font-sans" />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {profile.summary.completedActivitiesCount} completed activities
            </div>
          </CardSpotlight>

          <CardSpotlight className="p-4 bg-slate-950/75 border-slate-800/80" spotlightColor="rgba(16, 185, 129, 0.12)">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Assessed Average</span>
              <BarChart3 className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-sky-300 tabular-nums">
              {profile.summary.overallAssessmentAveragePct !== null ? (
                <NumberTicker
                  value={profile.summary.overallAssessmentAveragePct}
                  suffix="%"
                  className="font-sans"
                />
              ) : (
                <span className="text-lg font-semibold text-slate-300">No grades yet</span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {profile.summary.assessedCount} graded record{profile.summary.assessedCount === 1 ? '' : 's'}
            </div>
          </CardSpotlight>

          <CardSpotlight className="p-4 bg-slate-950/75 border-slate-800/80" spotlightColor="rgba(52, 211, 153, 0.12)">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Evidenced Strengths</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-400 tabular-nums">
              <NumberTicker value={profile.summary.strengthsCount} className="font-sans" />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {profile.summary.topicsToImproveCount} growth area{profile.summary.topicsToImproveCount === 1 ? '' : 's'}
            </div>
          </CardSpotlight>

          <CardSpotlight className="p-4 bg-slate-950/75 border-slate-800/80" spotlightColor="rgba(129, 140, 248, 0.12)">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Active Goals</span>
              <Target className="w-3.5 h-3.5 text-indigo-400" />
            </div>
            <div className="mt-1.5 text-2xl font-bold text-white tabular-nums">
              <NumberTicker value={profile.summary.activeGoalsCount} className="font-sans" />
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {profile.summary.completedGoalsCount} goal{profile.summary.completedGoalsCount === 1 ? '' : 's'} achieved
            </div>
          </CardSpotlight>
        </div>

        {/* Animated Segmented Navigation */}
        <div
          role="tablist"
          aria-label="Learning Twin sections"
          className="relative z-10 flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5"
        >
          {sectionTabs.map((tab) => {
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="learning-twin-active-tab"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-sky-600/25 border border-sky-500/45"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span className="text-[10px] tabular-nums text-sky-300/90 font-mono">{tab.count}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </motion.section>

      {/* Privacy & Data Transparency Disclosure */}
      <AnimatePresence>
        {showPrivacyPanel && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>How Your Learning Twin Works &amp; Protects Your Privacy</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowPrivacyPanel(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {profile.privacyTransparency.accessPolicySummary}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800 text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold text-emerald-300">Evidence Included</div>
                <ul className="space-y-1 text-slate-300 list-disc pl-4">
                  {profile.privacyTransparency.dataSourcesUsed.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-300">Strictly Excluded</div>
                <ul className="space-y-1 text-slate-400 list-disc pl-4">
                  {profile.privacyTransparency.excludedData.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Honest Insufficient-Data State (Never Fabricates Academic Standing) */}
      {(!profile.hasSufficientData || profile.insufficientDataNotice) && (
        <div className="rounded-2xl bg-slate-900/95 border border-sky-500/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4 text-sky-400" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">Your Learning Twin is getting started</h3>
              <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                {profile.insufficientDataNotice ||
                  'Your Learning Twin is getting started. Complete learning activities and assessments to build your academic profile.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'flashcards' })}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Review Flashcards
            </button>
            <button
              type="button"
              onClick={() => onNavigateTarget({ tab: 'assignments' })}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Open Assignments
            </button>
          </div>
        </div>
      )}

      {/* Kreylis Grounded AI Study Coach Panel */}
      <AnimatePresence>
        {aiResult && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: motionEase }}
            className="rounded-2xl bg-gradient-to-br from-slate-900 to-sky-950/30 border border-sky-500/35 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Sparkles className="w-4 h-4 text-sky-400" />
                <span>Kreylis Study Coach · {aiFocusLabel}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-sky-300/90 font-medium">
                  {aiResult.aiPowered ? 'AI-assisted from your real evidence' : 'Evidence-based summary'}
                </span>
                <button
                  type="button"
                  onClick={() => setAiResult(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
            <p className="text-sm text-slate-100 leading-relaxed">{aiResult.interpretation}</p>
            <div className="text-xs text-slate-300 border-t border-slate-800/80 pt-3">
              <span className="font-semibold text-sky-300">Why this was suggested: </span>
              {aiResult.whyRecommended}
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{aiResult.revisionActivity.title}</span>
                <span className="text-slate-400 tabular-nums inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-sky-400" />~{aiResult.revisionActivity.durationMinutes} min
                </span>
              </div>
              <ol className="list-decimal pl-4 space-y-1.5 text-xs text-slate-300 leading-relaxed">
                {aiResult.revisionActivity.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              {aiResult.nextQuestion && (
                <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">Check your understanding: </span>
                  {aiResult.nextQuestion}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ACTIVE SECTION CONTENT */}
      <AnimatePresence mode="wait">
        {/* SECTION A: LEARNING OVERVIEW & PERSONALIZED RECOMMENDATIONS */}
        {activeSection === 'overview' && (
          <motion.div
            key="section-overview"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: motionEase }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            {/* Left 7 cols: Personalized Recommendations + Subject Snapshot */}
            <div className="lg:col-span-7 space-y-5">
              <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-white">Personalized Study Recommendations</h2>
                    <p className="text-xs text-slate-400">
                      Explainable next steps connected directly to real Veylentra workspaces
                    </p>
                  </div>
                </div>

                {profile.recommendations.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 text-xs text-slate-400 space-y-3">
                    <p>
                      Complete a quiz, review flashcards, or create a learning goal to unlock evidence-backed next-step
                      study recommendations.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection('goals');
                          setShowGoalForm(true);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
                      >
                        Create First Learning Goal
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'flashcards' })}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                      >
                        Open Flashcards
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'planner' })}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                      >
                        Open Study Planner
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {profile.recommendations.map((rec, idx) => (
                      <motion.div
                        key={rec.id}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.04, duration: 0.2 }}
                        className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 hover:border-sky-500/35 transition-colors space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                              <span className="font-semibold text-sky-400">{rec.subject}</span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{rec.category.replace('_', ' ')}</span>
                            </div>
                            <h3 className="text-sm font-semibold text-white">{rec.title}</h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigateTarget(rec.routeTarget)}
                            className="px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/35 text-sky-200 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer self-start"
                          >
                            <span>{rec.actionLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{rec.explanation}</p>
                        <div className="text-[11px] text-slate-500">Evidence: {rec.evidenceBasis}</div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </section>

              {/* Subject Progress Snapshot */}
              <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-white">Subject Progress Snapshot</h2>
                    <p className="text-xs text-slate-400">Select any subject to inspect its full intelligence breakdown</p>
                  </div>
                  {profile.subjects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('subjects')}
                      className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Explore all →
                    </button>
                  )}
                </div>

                {profile.subjects.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No subject activity has been recorded yet. Complete a task, flashcard deck, or assignment to populate
                    your subject intelligence cards.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.subjects.map((sub) => {
                      const pct = sub.assessmentAveragePct ?? sub.completionRatePct ?? 0;
                      return (
                        <button
                          key={sub.subject}
                          type="button"
                          onClick={() => {
                            setSelectedSubject(sub.subject);
                            setActiveSection('subjects');
                          }}
                          className="text-left p-4 rounded-xl bg-slate-950/75 border border-slate-800 hover:border-sky-500/40 transition-colors space-y-2.5 cursor-pointer group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-white group-hover:text-sky-200 transition-colors truncate">
                              {sub.subject}
                            </span>
                            <span className="text-xs font-semibold text-sky-300 tabular-nums shrink-0">
                              {sub.assessmentAveragePct !== null
                                ? `${sub.assessmentAveragePct}% avg`
                                : `${sub.completionRatePct ?? 0}% done`}
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                            <motion.div
                              initial={prefersReducedMotion ? false : { width: 0 }}
                              animate={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                              transition={{ duration: 0.6, ease: motionEase }}
                              className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 rounded-full"
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>
                              {sub.completedActivities}/{sub.totalActivities} activities · {sub.topicsCount} topic
                              {sub.topicsCount === 1 ? '' : 's'}
                            </span>
                            {sub.lastStudiedAt && <span className="tabular-nums">{formatShortDate(sub.lastStudiedAt)}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Right 5 cols: Active Goals Snapshot, Recently Studied, Milestones */}
            <div className="lg:col-span-5 space-y-5">
              {/* Active Goals Quick Card */}
              <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Target className="w-4 h-4 text-indigo-400" />
                    <span>Active Learning Goals</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('goals')}
                    className="text-xs text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {profile.goals.filter((g) => g.status === 'active').length === 0 ? (
                  <div className="text-xs text-slate-400 space-y-2.5">
                    <p>Set a focused academic target to track chapter mastery and revision momentum.</p>
                    {profile.isSelfView && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection('goals');
                          setShowGoalForm(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-sky-400" />
                        <span>Add Goal</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {profile.goals
                      .filter((g) => g.status === 'active')
                      .slice(0, 3)
                      .map((goal) => (
                        <div key={goal.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white truncate">{goal.title}</span>
                            <span className="text-[11px] font-mono font-semibold text-sky-300 tabular-nums shrink-0">
                              {goal.progressPct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-indigo-500 transition-all"
                              style={{ width: `${Math.max(4, goal.progressPct)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>{goal.subject}</span>
                            <span className="tabular-nums">
                              {goal.currentCount}/{goal.targetCount} steps
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>

              {/* Recently Studied */}
              <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-base font-bold text-white">Recently Studied</h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection('timeline')}
                    className="text-xs text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                  >
                    Full timeline
                  </button>
                </div>
                {profile.recentlyStudied.length === 0 ? (
                  <p className="text-xs text-slate-400">Your recent study sessions and completed lessons will appear here.</p>
                ) : (
                  <div className="space-y-2.5">
                    {profile.recentlyStudied.map((item, idx) => (
                      <div
                        key={`${item.topic}-${idx}`}
                        className="flex items-center justify-between gap-3 py-2 border-b border-slate-800/70 last:border-b-0"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate">{item.topic}</div>
                          <div className="text-[11px] text-slate-400">
                            {item.subject} · {item.sourceLabel}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                          {formatShortDate(item.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Academic Milestones */}
              <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-base font-bold text-white">Academic Milestones</h2>
                  <Award className="w-4 h-4 text-amber-400" />
                </div>
                {profile.milestones.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Milestones appear automatically as you complete assignments, goals, and topic reviews.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {profile.milestones.map((m) => (
                      <div key={m.id} className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{m.title}</span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatShortDate(m.achievedAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">{m.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </motion.div>
        )}

        {/* SECTION B: SUBJECT INTELLIGENCE (Interactive Drill-Down) */}
        {activeSection === 'subjects' && (
          <motion.div
            key="section-subjects"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: motionEase }}
            className="space-y-5"
          >
            {profile.subjects.length === 0 ? (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center space-y-3">
                <Layers className="w-8 h-8 text-sky-400 mx-auto" />
                <h2 className="text-base font-bold text-white">No Subject Data Recorded Yet</h2>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Complete assignments, flashcard sessions, or study planner blocks in Study Hub to unlock per-subject
                  progress analytics and mastery breakdowns.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left 4 cols: Subject Selector Rail */}
                <div className="lg:col-span-4 space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1">
                    Subjects ({profile.subjects.length})
                  </div>
                  {profile.subjects.map((sub) => {
                    const isSelected = activeSubjectRecord?.subject === sub.subject;
                    const pct = sub.assessmentAveragePct ?? sub.completionRatePct ?? 0;
                    return (
                      <button
                        key={sub.subject}
                        type="button"
                        onClick={() => setSelectedSubject(sub.subject)}
                        className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                          isSelected
                            ? 'bg-sky-950/40 border-sky-500/50 shadow-lg shadow-sky-950/30'
                            : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white truncate">{sub.subject}</span>
                          <span className="text-xs font-mono font-bold text-sky-300 tabular-nums">
                            {sub.assessmentAveragePct !== null
                              ? `${sub.assessmentAveragePct}%`
                              : `${sub.completionRatePct ?? 0}%`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400"
                            style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>
                            {sub.completedActivities}/{sub.totalActivities} done
                          </span>
                          <span>
                            {sub.topicsCount} topic{sub.topicsCount === 1 ? '' : 's'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right 8 cols: Detailed Subject Intelligence Canvas */}
                {activeSubjectRecord && (
                  <div className="lg:col-span-8 space-y-5">
                    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                        <div>
                          <div className="text-xs font-semibold text-sky-400">Subject Intelligence</div>
                          <h2 className="text-xl font-bold text-white mt-0.5">{activeSubjectRecord.subject}</h2>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {activeSubjectRecord.completedActivities} of {activeSubjectRecord.totalActivities} recorded
                            activities completed
                            {activeSubjectRecord.lastStudiedAt
                              ? ` · Last studied ${formatShortDate(activeSubjectRecord.lastStudiedAt)}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleAskKreylis(activeSubjectRecord.subject)}
                            disabled={aiLoading}
                            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Coach on {activeSubjectRecord.subject}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'flashcards' })}
                            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            Practice Flashcards
                          </button>
                        </div>
                      </div>

                      {/* Subject KPI Trio */}
                      <div className="grid grid-cols-3 gap-3">
                        <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800">
                          <div className="text-[11px] text-slate-400">Assessment Avg</div>
                          <div className="text-lg font-bold text-sky-300 tabular-nums mt-0.5">
                            {activeSubjectRecord.assessmentAveragePct !== null
                              ? `${activeSubjectRecord.assessmentAveragePct}%`
                              : 'Not graded'}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800">
                          <div className="text-[11px] text-slate-400">Strengths</div>
                          <div className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                            {activeSubjectStrengths.length}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800">
                          <div className="text-[11px] text-slate-400">To Revisit</div>
                          <div className="text-lg font-bold text-amber-300 tabular-nums mt-0.5">
                            {activeSubjectOpportunities.length}
                          </div>
                        </div>
                      </div>

                      {/* Subject Assessment Trend Chart (if assessments exist) */}
                      {activeSubjectTrend.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-slate-300">
                            {activeSubjectRecord.subject} Assessment Trend
                          </div>
                          <div className="h-48 w-full rounded-xl bg-slate-950/70 border border-slate-800 p-3">
                            <ResponsiveContainer width="100%" height="100%">
                              <AreaChart data={activeSubjectTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                                <defs>
                                  <linearGradient id="subjectTrendFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                                  </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                                <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#94a3b8" fontSize={11} />
                                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: '#0f172a',
                                    borderColor: '#334155',
                                    borderRadius: 12,
                                    fontSize: 12,
                                  }}
                                />
                                <Area
                                  type="monotone"
                                  dataKey="scorePct"
                                  stroke="#38bdf8"
                                  strokeWidth={2}
                                  fill="url(#subjectTrendFill)"
                                />
                              </AreaChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      )}

                      {/* Topics Mastered vs Topics to Revisit */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-emerald-300">Demonstrated Strengths</div>
                          {activeSubjectStrengths.length === 0 ? (
                            <p className="text-xs text-slate-500 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                              Complete assessments or multi-step practice in {activeSubjectRecord.subject} to record
                              verified strengths.
                            </p>
                          ) : (
                            activeSubjectStrengths.map((s) => (
                              <div
                                key={s.topicId}
                                className="p-3 rounded-xl bg-slate-950/75 border border-emerald-500/25 space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-white">{s.topicName}</span>
                                  {s.assessedAveragePct !== null && (
                                    <span className="text-xs font-bold text-emerald-300 tabular-nums">
                                      {s.assessedAveragePct}%
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400">{s.evidenceSummary}</p>
                              </div>
                            ))
                          )}
                        </div>

                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-amber-300">Topics to Revisit</div>
                          {activeSubjectOpportunities.length === 0 ? (
                            <p className="text-xs text-slate-500 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
                              No open practice gaps detected in {activeSubjectRecord.subject} right now.
                            </p>
                          ) : (
                            activeSubjectOpportunities.map((t) => (
                              <div
                                key={t.topicId}
                                className="p-3 rounded-xl bg-slate-950/75 border border-amber-500/25 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-white">{t.topicName}</span>
                                  {t.assessedAveragePct !== null && (
                                    <span className="text-xs font-bold text-amber-300 tabular-nums">
                                      {t.assessedAveragePct}%
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-300">{t.recommendedPractice}</p>
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {t.suggestedResources.map((res) => (
                                    <button
                                      key={res.label}
                                      type="button"
                                      onClick={() => onNavigateTarget(res.routeTarget)}
                                      className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-sky-300 font-medium cursor-pointer"
                                    >
                                      {res.label} →
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Suggested Next Activities for this subject */}
                      {activeSubjectRecs.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-slate-800">
                          <div className="text-xs font-semibold text-slate-300">Suggested Next Actions</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {activeSubjectRecs.map((rec) => (
                              <button
                                key={rec.id}
                                type="button"
                                onClick={() => onNavigateTarget(rec.routeTarget)}
                                className="text-left p-3 rounded-xl bg-slate-950/80 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition-colors cursor-pointer flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">{rec.title}</div>
                                  <div className="text-[11px] text-slate-400 truncate">{rec.actionLabel}</div>
                                </div>
                                <ArrowRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}

        {/* SECTION C: KNOWLEDGE STRENGTHS & IMPROVEMENT OPPORTUNITIES */}
        {activeSection === 'strengths_focus' && (
          <motion.div
            key="section-strengths"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: motionEase }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-5"
          >
            {/* Knowledge Strengths (Expandable Evidence) */}
            <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-4">
              <div className="border-b border-slate-800 pb-3">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Knowledge Strengths</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Topics backed by strong assessment results or consistent completed practice
                </p>
              </div>

              {profile.strengths.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 text-xs text-slate-400 leading-relaxed">
                  No topics have enough verified assessment or multi-activity completion evidence yet. Opening a page
                  alone never counts as mastery.
                </div>
              ) : (
                <div className="space-y-3">
                  {profile.strengths.map((s) => {
                    const isOpen = expandedStrengthId === s.topicId;
                    return (
                      <div
                        key={s.topicId}
                        className="rounded-xl bg-slate-950/80 border border-emerald-500/25 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedStrengthId(isOpen ? null : s.topicId)}
                          className="w-full text-left p-4 flex items-start justify-between gap-3 hover:bg-slate-900/50 transition-colors cursor-pointer"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="text-[11px] text-emerald-400 font-medium">
                              {s.subject} · {s.chapter}
                            </div>
                            <h3 className="text-sm font-bold text-white">{s.topicName}</h3>
                            <p className="text-xs text-slate-300">{s.evidenceSummary}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {s.assessedAveragePct !== null && (
                              <span className="text-sm font-bold text-emerald-300 tabular-nums">
                                {s.assessedAveragePct}%
                              </span>
                            )}
                            <ChevronDown
                              className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                            />
                          </div>
                        </button>

                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.2 }}
                              className="overflow-hidden border-t border-slate-800/80"
                            >
                              <div className="p-4 space-y-3 bg-slate-950">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                  Supporting Evidence ({s.evidenceItems.length})
                                </div>
                                <div className="space-y-1.5">
                                  {s.evidenceItems.slice(0, 4).map((ev) => (
                                    <div
                                      key={ev.id}
                                      className="flex items-center justify-between gap-2 text-xs text-slate-300 py-1 border-b border-slate-800/60 last:border-b-0"
                                    >
                                      <span className="truncate">
                                        {ev.title}{' '}
                                        <span className="text-slate-500">· {ev.sourceLabel}</span>
                                      </span>
                                      <span className="shrink-0 tabular-nums text-emerald-300 font-medium">
                                        {typeof ev.scorePct === 'number' ? `${ev.scorePct}%` : 'Completed'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {s.holoLabModuleId && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onNavigateTarget({
                                          tab: 'whiteboard',
                                          subTab: 'hololab',
                                          holoLabModuleId: s.holoLabModuleId,
                                        })
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <span>Explore 3D Lab in HoloLab</span>
                                      <ArrowRight className="w-3 h-3" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedSubject(s.subject);
                                      setActiveSection('subjects');
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                                  >
                                    View Subject Intelligence
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Improvement Opportunities (Encouraging & Actionable) */}
            <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-4">
              <div className="border-b border-slate-800 pb-3">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  <span>Improvement Opportunities</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Understanding builds over time — these areas will benefit most from a focused review
                </p>
              </div>

              {profile.topicsToImprove.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 text-xs text-slate-400 leading-relaxed">
                  No topics currently show a practice gap from your recorded evidence. Keep completing quizzes and
                  assignments so Learning Twin can guide your next review step.
                </div>
              ) : (
                <div className="space-y-3">
                  {profile.topicsToImprove.map((t) => {
                    const isOpen = expandedImproveId === t.topicId;
                    return (
                      <div
                        key={t.topicId}
                        className="rounded-xl bg-slate-950/80 border border-amber-500/25 overflow-hidden"
                      >
                        <div className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] text-amber-300 font-medium">
                                {t.subject} · {t.chapter}
                              </div>
                              <h3 className="text-sm font-bold text-white">{t.topicName}</h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAskKreylis(t.topicName)}
                              className="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/35 text-[11px] text-sky-200 font-semibold cursor-pointer shrink-0"
                            >
                              Build revision plan
                            </button>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{t.whyRecommended}</p>
                          <div className="text-[11px] text-slate-400">
                            <span className="font-semibold text-slate-300">Evidence:</span> {t.evidenceSummary}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap gap-2">
                              {t.suggestedResources.map((res) => (
                                <button
                                  key={res.label}
                                  type="button"
                                  onClick={() => onNavigateTarget(res.routeTarget)}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <span>{res.label}</span>
                                  <ArrowRight className="w-3 h-3 text-sky-400" />
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setExpandedImproveId(isOpen ? null : t.topicId)}
                              className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>{isOpen ? 'Hide practice tip' : 'Practice guide'}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                              />
                            </button>
                          </div>
                        </div>

                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.2 }}
                              className="overflow-hidden border-t border-slate-800/80"
                            >
                              <div className="p-4 bg-slate-950 text-xs text-slate-300 space-y-1.5">
                                <div className="font-semibold text-sky-300">Suggested Practice Routine</div>
                                <p className="leading-relaxed">{t.recommendedPractice}</p>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </motion.div>
        )}

        {/* SECTION E: LEARNING TIMELINE */}
        {activeSection === 'timeline' && (
          <motion.section
            key="section-timeline"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: motionEase }}
            className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-sky-400" />
                  <span>Learning Timeline</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Chronological record of assessments, completed topics, study blocks, and achieved goals
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={timelineSubject}
                  onChange={(e) => setTimelineSubject(e.target.value)}
                  aria-label="Filter timeline by subject"
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
                >
                  <option value="all">All Subjects</option>
                  {Array.from(new Set(profile.timeline.map((t) => t.subject))).map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
                <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-xs">
                  {(['7d', '30d', '90d', 'all'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setTimelineRange(r)}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                        timelineRange === r ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {r === 'all' ? 'All' : r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredTimeline.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                No learning events found for this subject and timeframe.
              </p>
            ) : (
              <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-slate-800">
                {filteredTimeline.map((item) => (
                  <div
                    key={item.id}
                    className="relative p-4 rounded-xl bg-slate-950/75 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[18px] top-5 w-2.5 h-2.5 rounded-full border-2 border-slate-950 ${
                        item.category === 'assessment'
                          ? 'bg-sky-400'
                          : item.category === 'goal_achieved'
                          ? 'bg-emerald-400'
                          : 'bg-indigo-400'
                      }`}
                    />
                    <div className="space-y-1">
                      <div className="text-[11px] text-slate-400">
                        <span className="font-semibold text-sky-400">{item.subject}</span>
                        <span className="mx-1.5">·</span>
                        <span className="capitalize">{item.category.replace('_', ' ')}</span>
                      </div>
                      <div className="text-sm font-semibold text-white">{item.title}</div>
                      <div className="text-xs text-slate-400">{item.detail}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {typeof item.scorePct === 'number' && (
                        <span className="text-sm font-bold text-emerald-300 tabular-nums">{item.scorePct}%</span>
                      )}
                      <span className="text-xs text-slate-500 tabular-nums">{formatShortDate(item.date)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        )}

        {/* SECTION F: LEARNING GOALS (Full CRUD) */}
        {activeSection === 'goals' && (
          <motion.section
            key="section-goals"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: motionEase }}
            className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-sky-400" />
                  <span>Personal Learning Goals</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Set focused academic targets, log study steps as you progress, and celebrate completed milestones
                </p>
              </div>
              {profile.isSelfView && (
                <button
                  type="button"
                  onClick={() => setShowGoalForm((v) => !v)}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showGoalForm ? 'Hide Form' : 'New Goal'}</span>
                </button>
              )}
            </div>

            <AnimatePresence>
              {showGoalForm && (
                <motion.form
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  onSubmit={handleCreateGoal}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-700 grid grid-cols-1 md:grid-cols-2 gap-3"
                >
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">Goal Title</label>
                    <input
                      type="text"
                      required
                      value={goalTitle}
                      onChange={(e) => setGoalTitle(e.target.value)}
                      placeholder="e.g., Master linear equations and complete 4 practice sets"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Subject</label>
                    <select
                      value={goalSubject}
                      onChange={(e) => setGoalSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    >
                      {SUBJECT_OPTIONS.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Chapter / Unit (optional)</label>
                    <input
                      type="text"
                      value={goalChapter}
                      onChange={(e) => setGoalChapter(e.target.value)}
                      placeholder="e.g., Chapter 4 · Algebra"
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white placeholder:text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Goal Type</label>
                    <select
                      value={goalTargetType}
                      onChange={(e) => setGoalTargetType(e.target.value as LearningGoal['targetType'])}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    >
                      <option value="mastery">Understand a concept deeply</option>
                      <option value="chapter">Complete a chapter</option>
                      <option value="revision">Revise a unit</option>
                      <option value="activities">Finish learning activities</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Target Steps ({goalTargetCount})
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={goalTargetCount}
                        onChange={(e) => setGoalTargetCount(Math.max(1, Number(e.target.value || 1)))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Target Date (optional)</label>
                      <input
                        type="date"
                        value={goalDueDate}
                        onChange={(e) => setGoalDueDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2 flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowGoalForm(false)}
                      className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={goalSaving}
                      className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      {goalSaving ? 'Saving…' : 'Save Goal'}
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {profile.goals.length === 0 ? (
              <div className="p-6 rounded-xl bg-slate-950/75 border border-slate-800 text-center space-y-2">
                <p className="text-sm font-medium text-slate-200">No learning goals created yet</p>
                <p className="text-xs text-slate-400">
                  Create a personal study target — such as revising a science chapter or practicing algebra — to track
                  your steady progress.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {profile.goals.map((goal) => (
                  <div
                    key={goal.id}
                    className={`p-4 rounded-xl bg-slate-950/80 border space-y-3 ${
                      goal.status === 'completed'
                        ? 'border-emerald-500/30'
                        : goal.status === 'paused'
                        ? 'border-slate-800 opacity-80'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sky-400">{goal.subject}</span>
                          {goal.chapter && (
                            <>
                              <span>·</span>
                              <span>{goal.chapter}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="capitalize">{goal.status}</span>
                          {goal.dueDate && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">Target {formatShortDate(goal.dueDate)}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-white mt-0.5">{goal.title}</h3>
                      </div>

                      {profile.isSelfView && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStepGoal(goal, -1)}
                            disabled={goal.currentCount <= 0}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 disabled:opacity-40 cursor-pointer"
                            title="Decrease step"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStepGoal(goal, 1)}
                            disabled={goal.currentCount >= goal.targetCount}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/35 text-sky-200 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            +1 Step
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleGoalStatus(
                                goal,
                                goal.status === 'paused' ? 'active' : 'paused'
                              )
                            }
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
                            title={goal.status === 'paused' ? 'Resume goal' : 'Pause goal'}
                          >
                            {goal.status === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleGoalStatus(
                                goal,
                                goal.status === 'completed' ? 'active' : 'completed'
                              )
                            }
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              goal.status === 'completed'
                                ? 'bg-emerald-600/25 border-emerald-500/40 text-emerald-300'
                                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                            }`}
                            title={goal.status === 'completed' ? 'Reopen goal' : 'Mark completed'}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGoal(goal.id)}
                            className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 cursor-pointer"
                            title="Delete goal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                        <span>
                          {goal.currentCount} of {goal.targetCount} steps completed
                        </span>
                        <span className="font-semibold text-white">{goal.progressPct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            goal.status === 'completed' ? 'bg-emerald-500' : 'bg-sky-500'
                          }`}
                          style={{ width: `${Math.max(goal.progressPct > 0 ? 4 : 0, goal.progressPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        )}

        {/* SECTION G: CHARTS & PRIVACY TRANSPARENCY */}
        {activeSection === 'insights' && (
          <motion.div
            key="section-insights"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: motionEase }}
            className="space-y-5"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Subject Progress Bar Chart */}
              <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">Subject Progress Overview</h2>
                  <p className="text-xs text-slate-400">
                    Assessment average where graded, otherwise verified study completion rate
                  </p>
                </div>
                {subjectChartData.length === 0 ? (
                  <p className="text-xs text-slate-400 py-10 text-center">
                    Complete study activities across subjects to generate your subject comparison chart.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={subjectChartData} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis
                          dataKey="subject"
                          stroke="#94a3b8"
                          fontSize={11}
                          interval={0}
                          angle={-15}
                          textAnchor="end"
                        />
                        <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: 12,
                            fontSize: 12,
                          }}
                          formatter={(val: any, _name: any, item: any) => [
                            `${val}% (${item?.payload?.basis || 'Progress'})`,
                            item?.payload?.fullSubject || 'Subject',
                          ]}
                        />
                        <Bar dataKey="progressPct" radius={[8, 8, 0, 0]}>
                          {subjectChartData.map((entry, idx) => (
                            <Cell key={entry.fullSubject} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              {/* Assessment Score Trend Area Chart */}
              <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">Assessment Score Trajectory</h2>
                  <p className="text-xs text-slate-400">
                    Only real graded quizzes, exams, and assignments appear on this curve
                  </p>
                </div>
                {profile.assessmentTrend.length === 0 ? (
                  <p className="text-xs text-slate-400 py-10 text-center">
                    No graded assessments recorded yet. Your score trajectory will plot automatically once assessments
                    are graded.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={profile.assessmentTrend} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                        <defs>
                          <linearGradient id="twinAssessmentFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" tickFormatter={formatShortDate} stroke="#94a3b8" fontSize={11} />
                        <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: 12,
                            fontSize: 12,
                          }}
                          formatter={(val: any, _name: any, item: any) => [
                            `${val}%`,
                            `${item?.payload?.subject || ''} · ${item?.payload?.label || ''}`,
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="scorePct"
                          stroke="#10b981"
                          strokeWidth={2.2}
                          fill="url(#twinAssessmentFill)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            </div>

            {/* Always-Visible Privacy & Ethical AI Card */}
            <section className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 space-y-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Ethical Data &amp; Privacy Guarantee</span>
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {profile.privacyTransparency.accessPolicySummary}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800 text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-emerald-300">Data Used</div>
                  <ul className="space-y-1 text-slate-300 list-disc pl-4">
                    {profile.privacyTransparency.dataSourcesUsed.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-300">Strictly Excluded</div>
                  <ul className="space-y-1 text-slate-400 list-disc pl-4">
                    {profile.privacyTransparency.excludedData.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Learning Twin Dashboard
 * Tagline: Understand Your Progress. Discover Your Potential.
 *
 * Sections:
 * A. My Learning Profile
 * B. Knowledge Strengths (strictly evidence-backed)
 * C. Topics to Improve (growth-oriented, never stigmatizing)
 * D. Personalized Learning Recommendations (explainable + real Veylentra links + Kreylis AI)
 * E. Learning Timeline (filterable by subject & timeframe)
 * F. Learning Goals (create, track, update, complete, delete)
 * G. Progress Insights (charts + transparent data usage policy)
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Info,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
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

interface LearningTwinDashboardProps {
  currentUser: UserProfile;
  tasks: Task[];
  onNavigateTarget: (target: LearningTwinRouteTarget) => void;
  compact?: boolean;
}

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

const BAR_COLORS = ['#38bdf8', '#10b981', '#6366f1', '#f59e0b', '#0ea5e9', '#14b8a6'];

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
  compact = false,
}) => {
  const [profile, setProfile] = useState<LearningTwinProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active section navigation
  const [activeSection, setActiveSection] = useState<
    'overview' | 'strengths_focus' | 'timeline' | 'goals' | 'insights'
  >('overview');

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
    });
    setGoalSaving(false);
    if (res.ok && res.goal) {
      setGoalTitle('');
      setGoalChapter('');
      setGoalTargetCount(4);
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

  const handleCompleteGoal = async (goal: LearningGoal) => {
    const nextStatus = goal.status === 'completed' ? 'active' : 'completed';
    const res = await updateLearningGoal(goal.id, {
      status: nextStatus,
      currentCount: nextStatus === 'completed' ? goal.targetCount : Math.max(0, goal.targetCount - 1),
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
        <h2 className="text-lg font-bold text-white">Learning Twin Unavailable</h2>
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
    <div className={`mx-auto space-y-6 ${compact ? 'p-3' : 'max-w-6xl pb-12'}`}>
      {/* Hero Header — Clean Editorial Intelligence Aesthetic */}
      <div className="rounded-2xl bg-slate-900/95 border border-slate-800 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-sky-400">Learning Twin</span>
              <span aria-hidden="true">·</span>
              <span>{profile.student.name}</span>
              <span aria-hidden="true">·</span>
              <span>
                {profile.student.grade} {profile.student.section}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Understand Your Progress. Discover Your Potential.
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Your personal academic companion grounded strictly in your real Veylentra assessments, assignments,
              flashcards, and study goals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleAskKreylis()}
              disabled={aiLoading}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Ask Kreylis to Interpret</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'mindworld' })}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-emerald-400" />
              <span>Open MindWorld</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPrivacyPanel((v) => !v)}
              className="px-3 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="How Learning Twin uses your data"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Data &amp; Privacy</span>
            </button>
          </div>
        </div>

        {/* Quantitative Summary Strip (Tabular Numerals, No Fake Precision) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80">
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800/80">
            <div className="text-xs text-slate-400">Subjects Studied</div>
            <div className="text-2xl font-bold text-white tabular-nums mt-1">
              {profile.summary.subjectsStudiedCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {profile.summary.completedActivitiesCount} completed activities
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800/80">
            <div className="text-xs text-slate-400">Assessed Average</div>
            <div className="text-2xl font-bold text-sky-300 tabular-nums mt-1">
              {profile.summary.overallAssessmentAveragePct !== null
                ? `${profile.summary.overallAssessmentAveragePct}%`
                : 'No grades yet'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {profile.summary.assessedCount} graded record{profile.summary.assessedCount === 1 ? '' : 's'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800/80">
            <div className="text-xs text-slate-400">Evidenced Strengths</div>
            <div className="text-2xl font-bold text-emerald-400 tabular-nums mt-1">
              {profile.summary.strengthsCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {profile.summary.topicsToImproveCount} focus topic{profile.summary.topicsToImproveCount === 1 ? '' : 's'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800/80">
            <div className="text-xs text-slate-400">Learning Goals</div>
            <div className="text-2xl font-bold text-white tabular-nums mt-1">
              {profile.summary.activeGoalsCount} active
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {profile.summary.completedGoalsCount} completed
            </div>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
          {[
            { id: 'overview' as const, label: 'My Learning Profile' },
            { id: 'strengths_focus' as const, label: 'Strengths & Focus Topics' },
            { id: 'timeline' as const, label: 'Learning Timeline' },
            { id: 'goals' as const, label: `Learning Goals (${profile.goals.length})` },
            { id: 'insights' as const, label: 'Progress Insights' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === tab.id
                  ? 'bg-sky-600/20 text-sky-200 border border-sky-500/40'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Privacy & Data Transparency Disclosure */}
      {showPrivacyPanel && (
        <div className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-5 space-y-3">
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
        </div>
      )}

      {/* Insufficient Data Honest Notice */}
      {profile.insufficientDataNotice && (
        <div className="rounded-2xl bg-slate-900 border border-amber-500/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">More Learning Evidence Needed</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{profile.insufficientDataNotice}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'flashcards' })}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Review Flashcards
            </button>
            <button
              type="button"
              onClick={() => onNavigateTarget({ tab: 'assignments' })}
              className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              Open Assignments
            </button>
          </div>
        </div>
      )}

      {/* Kreylis Grounded AI Interpretation Panel */}
      {aiResult && (
        <div className="rounded-2xl bg-slate-900 border border-sky-500/35 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles className="w-4 h-4 text-sky-400" />
              <span>Kreylis Interpretation · {aiFocusLabel}</span>
            </div>
            <span className="text-[11px] text-slate-400">
              {aiResult.aiPowered ? 'AI-assisted from real data' : 'Evidence-based summary'}
            </span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">{aiResult.interpretation}</p>
          <div className="text-xs text-slate-400 border-t border-slate-800 pt-3">
            <span className="font-semibold text-slate-300">How this was reached: </span>
            {aiResult.whyRecommended}
          </div>
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-sky-300">{aiResult.revisionActivity.title}</span>
              <span className="text-slate-400 tabular-nums">
                ~{aiResult.revisionActivity.durationMinutes} min
              </span>
            </div>
            <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-300">
              {aiResult.revisionActivity.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* SECTION A + D: MY LEARNING PROFILE & PERSONALIZED RECOMMENDATIONS */}
      {activeSection === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Personalized Recommendations + Subjects */}
          <div className="lg:col-span-7 space-y-5">
            {/* D. Personalized Learning Recommendations */}
            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-bold text-white">What to Study Next</h2>
                  <p className="text-xs text-slate-400">
                    Explainable recommendations linked directly to Veylentra workspaces
                  </p>
                </div>
              </div>

              {profile.recommendations.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400 space-y-3">
                  <p>
                    Add a learning goal or complete a study activity to receive tailored next-step recommendations.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection('goals');
                        setShowGoalForm(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
                    >
                      Create First Learning Goal
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTarget({ tab: 'study_hub', subTab: 'mindworld' })}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                    >
                      Explore MindWorld
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {profile.recommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 hover:border-slate-700 transition-colors space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-[11px] text-slate-400">
                            <span>{rec.subject}</span>
                            <span className="mx-1.5">·</span>
                            <span className="capitalize">{rec.category.replace('_', ' ')}</span>
                          </div>
                          <h3 className="text-sm font-semibold text-white">{rec.title}</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigateTarget(rec.routeTarget)}
                          className="px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/35 text-sky-200 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <span>{rec.actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{rec.explanation}</p>
                      <div className="text-[11px] text-slate-500">Evidence: {rec.evidenceBasis}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Subject-by-Subject Progress */}
            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-bold text-white">Subjects Being Studied</h2>
                  <p className="text-xs text-slate-400">Calculated directly from recorded assessments &amp; study work</p>
                </div>
              </div>

              {profile.subjects.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No subject activity has been recorded yet. Complete a task, flashcard deck, or assignment to populate your subject map.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.subjects.map((sub) => {
                    const pct = sub.assessmentAveragePct ?? sub.completionRatePct ?? 0;
                    return (
                      <div
                        key={sub.subject}
                        className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white truncate">{sub.subject}</span>
                          <span className="text-xs font-semibold text-sky-300 tabular-nums">
                            {sub.assessmentAveragePct !== null
                              ? `${sub.assessmentAveragePct}% avg`
                              : `${sub.completionRatePct ?? 0}% done`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-sky-500 rounded-full transition-all"
                            style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>
                            {sub.completedActivities}/{sub.totalActivities} activities · {sub.topicsCount} topic
                            {sub.topicsCount === 1 ? '' : 's'}
                          </span>
                          {sub.lastStudiedAt && <span>{formatShortDate(sub.lastStudiedAt)}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right 5 cols: Recently Studied, Milestones, Active Goals Snapshot */}
          <div className="lg:col-span-5 space-y-5">
            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-base font-bold text-white">Recently Studied</h2>
                <button
                  type="button"
                  onClick={() => setActiveSection('timeline')}
                  className="text-xs text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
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

            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-base font-bold text-white">Academic Milestones</h2>
                <Award className="w-4 h-4 text-amber-400" />
              </div>
              {profile.milestones.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Milestones unlock automatically as you complete assignments, goals, and topic reviews.
                </p>
              ) : (
                <div className="space-y-3">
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
        </div>
      )}

      {/* SECTION B & C: KNOWLEDGE STRENGTHS & TOPICS TO IMPROVE */}
      {activeSection === 'strengths_focus' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* B. Knowledge Strengths */}
          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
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
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No topics have enough verified assessment or multi-activity completion evidence yet. Opening a page alone
                never counts as mastery.
              </div>
            ) : (
              <div className="space-y-3">
                {profile.strengths.map((s) => (
                  <div
                    key={s.topicId}
                    className="p-4 rounded-xl bg-slate-950/80 border border-emerald-500/25 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-emerald-400">
                          {s.subject} · {s.chapter}
                        </div>
                        <h3 className="text-sm font-bold text-white">{s.topicName}</h3>
                      </div>
                      {s.assessedAveragePct !== null && (
                        <span className="text-sm font-bold text-emerald-300 tabular-nums">
                          {s.assessedAveragePct}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300">{s.evidenceSummary}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {s.mindWorldNodeId && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateTarget({
                              tab: 'study_hub',
                              subTab: 'mindworld',
                              mindWorldNodeId: s.mindWorldNodeId,
                            })
                          }
                          className="text-xs text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                        >
                          View in MindWorld →
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* C. Topics to Improve (Growth-Oriented, Non-Stigmatizing) */}
          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-sky-400" />
                <span>Topics to Practice Next</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Understanding develops over time — these areas benefit most from a short review
              </p>
            </div>

            {profile.topicsToImprove.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                No topics currently show a practice gap from your recorded evidence. Keep completing quizzes and
                assignments so Learning Twin can guide your next revision step.
              </div>
            ) : (
              <div className="space-y-3">
                {profile.topicsToImprove.map((t) => (
                  <div
                    key={t.topicId}
                    className="p-4 rounded-xl bg-slate-950/80 border border-amber-500/25 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-amber-300">
                          {t.subject} · {t.chapter}
                        </div>
                        <h3 className="text-sm font-bold text-white">{t.topicName}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAskKreylis(t.topicName)}
                        className="text-[11px] text-sky-300 hover:text-sky-200 font-semibold cursor-pointer shrink-0"
                      >
                        Build revision plan
                      </button>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{t.whyRecommended}</p>
                    <div className="text-[11px] text-slate-400">
                      <span className="font-semibold text-slate-300">Evidence:</span> {t.evidenceSummary}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      <span className="font-semibold text-sky-300">Suggested practice:</span> {t.recommendedPractice}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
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
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION E: LEARNING TIMELINE */}
      {activeSection === 'timeline' && (
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-sky-400" />
                <span>Learning Timeline</span>
              </h2>
              <p className="text-xs text-slate-400">
                Chronological view of assessments, completed topics, study blocks, and achieved goals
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
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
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
            <p className="text-xs text-slate-400 py-6 text-center">
              No learning events found for this subject and timeframe.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredTimeline.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-400">
                      <span className="font-medium text-sky-400">{item.subject}</span>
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
        </section>
      )}

      {/* SECTION F: LEARNING GOALS */}
      {activeSection === 'goals' && (
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-sky-400" />
                <span>Personal Learning Goals</span>
              </h2>
              <p className="text-xs text-slate-400">
                Set focused academic targets, log progress as you study, and mark goals achieved
              </p>
            </div>
            {profile.isSelfView && (
              <button
                type="button"
                onClick={() => setShowGoalForm((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start"
              >
                <Plus className="w-4 h-4" />
                <span>New Goal</span>
              </button>
            )}
          </div>

          {showGoalForm && (
            <form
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
            </form>
          )}

          {profile.goals.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">No learning goals created yet</p>
              <p className="text-xs text-slate-400">
                Create a personal study target — such as revising a science chapter or practicing algebra — to track your steady progress.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {profile.goals.map((goal) => (
                <div
                  key={goal.id}
                  className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-slate-400">
                        <span className="text-sky-400 font-medium">{goal.subject}</span>
                        {goal.chapter && (
                          <>
                            <span className="mx-1.5">·</span>
                            <span>{goal.chapter}</span>
                          </>
                        )}
                        <span className="mx-1.5">·</span>
                        <span className={goal.status === 'completed' ? 'text-emerald-400 font-semibold' : ''}>
                          {goal.status === 'completed' ? 'Completed' : 'In Progress'}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-white mt-0.5">{goal.title}</h3>
                    </div>

                    {profile.isSelfView && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStepGoal(goal, -1)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStepGoal(goal, 1)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-sky-300 cursor-pointer"
                        >
                          +1 Step
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCompleteGoal(goal)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            goal.status === 'completed'
                              ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{goal.status === 'completed' ? 'Done' : 'Complete'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(goal.id)}
                          aria-label="Delete goal"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-900 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>
                        {goal.currentCount} of {goal.targetCount} steps
                      </span>
                      <span>{goal.progressPct}%</span>
                    </div>
                    <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          goal.status === 'completed' ? 'bg-emerald-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${Math.max(2, Math.min(100, goal.progressPct))}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SECTION G: PROGRESS INSIGHTS */}
      {activeSection === 'insights' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-400" />
                <span>Subject Progress</span>
              </h2>
              <p className="text-xs text-slate-400">
                Real assessment average when graded, otherwise real activity completion rate
              </p>
            </div>
            {subjectChartData.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">
                Complete at least one subject activity to display subject progress.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectChartData} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="subject" stroke="#94a3b8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="progressPct" radius={[6, 6, 0, 0]} name="Progress (%)">
                      {subjectChartData.map((_, idx) => (
                        <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-400" />
                <span>Assessment Trend</span>
              </h2>
              <p className="text-xs text-slate-400">
                Chronological graded assessment scores (shown only when real grades exist)
              </p>
            </div>
            {profile.assessmentTrend.length < 2 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center px-4 space-y-2">
                <p className="text-xs text-slate-300 font-medium">
                  At least 2 graded assessments are needed to plot a trend.
                </p>
                <p className="text-[11px] text-slate-500">
                  Learning Twin never extrapolates or fabricates trend lines from missing scores.
                </p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={profile.assessmentTrend} margin={{ top: 10, right: 16, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="scorePct"
                      name="Score (%)"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#34d399' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

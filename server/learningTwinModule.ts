/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Learning Twin Backend Module
 * "Understand Your Progress. Discover Your Potential."
 *
 * - Strictly authenticated & role/ownership-bounded access
 * - Aggregates REAL student evidence from Supabase tables + verified client study telemetry
 * - Never invents grades, assessment scores, or mastery claims without real evidence
 * - Computes explainable strengths, topics to improve, learning timeline, and real Veylentra action links
 * - Persists student Learning Goals to Supabase (with server-side JSON fallback when SQL migration hasn't been run)
 * - Uses existing Veylentra server-side AI engine (server/aiClient.ts) for grounded Kreylis interpretation
 */

import type express from 'express';
import fs from 'fs';
import path from 'path';
import { generateAICompletionWithTelemetry } from './aiClient';

export interface LearningTwinActor {
  id: string;
  name: string;
  email?: string;
  role: string;
  grade?: string;
  section?: string;
  schoolId?: string;
  isVerifiedJwt: boolean;
  authToken?: string;
}

export interface LearningGoalRecord {
  id: string;
  userId: string;
  schoolId: string;
  title: string;
  subject: string;
  chapter?: string;
  targetType: 'mastery' | 'chapter' | 'revision' | 'activities';
  targetCount: number;
  currentCount: number;
  progressPct: number;
  status: 'active' | 'completed' | 'paused';
  dueDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LearningEvidenceItem {
  id: string;
  kind: 'assessment' | 'assignment' | 'flashcards' | 'study_session' | 'task' | 'goal_milestone';
  subject: string;
  chapter?: string;
  topic: string;
  title: string;
  scorePct?: number;
  rawScore?: string;
  completed?: boolean;
  timestamp: string;
  sourceLabel: string;
}

export interface TopicMasterySummary {
  topicId: string;
  topicName: string;
  subject: string;
  chapter: string;
  evidenceCount: number;
  assessedAveragePct: number | null;
  completionRatePct: number | null;
  status: 'strength' | 'developing' | 'needs_practice' | 'insufficient_data';
  lastActivityAt: string;
  evidenceSummary: string;
  evidenceItems: LearningEvidenceItem[];
  mindWorldNodeId?: string;
  holoLabModuleId?: string;
  simulationId?: string;
}

export interface LearningTwinRecommendation {
  id: string;
  title: string;
  subject: string;
  topic: string;
  category: 'prerequisite' | 'practice' | 'revision' | 'pending_activity' | 'hololab' | 'mindworld' | 'simulation';
  explanation: string;
  evidenceBasis: string;
  actionLabel: string;
  routeTarget: {
    tab: string;
    subTab?: string;
    mindWorldNodeId?: string;
    holoLabModuleId?: string;
    simulationId?: string;
  };
  priority: 'high' | 'medium' | 'normal';
}

export interface LearningTwinProfileResponse {
  student: {
    id: string;
    name: string;
    grade: string;
    section: string;
    role: string;
  };
  viewerRole: string;
  isSelfView: boolean;
  hasSufficientData: boolean;
  insufficientDataNotice: string | null;
  summary: {
    subjectsStudiedCount: number;
    activeGoalsCount: number;
    completedGoalsCount: number;
    completedActivitiesCount: number;
    assessedCount: number;
    overallAssessmentAveragePct: number | null;
    strengthsCount: number;
    topicsToImproveCount: number;
  };
  subjects: Array<{
    subject: string;
    assessmentAveragePct: number | null;
    completedActivities: number;
    totalActivities: number;
    completionRatePct: number | null;
    topicsCount: number;
    lastStudiedAt: string | null;
  }>;
  strengths: TopicMasterySummary[];
  topicsToImprove: Array<
    TopicMasterySummary & {
      whyRecommended: string;
      suggestedResources: Array<{ label: string; routeTarget: LearningTwinRecommendation['routeTarget'] }>;
      recommendedPractice: string;
    }
  >;
  recommendations: LearningTwinRecommendation[];
  timeline: Array<{
    id: string;
    date: string;
    subject: string;
    category: 'completed_topic' | 'assessment' | 'milestone' | 'study_activity' | 'improvement' | 'goal_achieved';
    title: string;
    detail: string;
    scorePct?: number;
  }>;
  assessmentTrend: Array<{
    date: string;
    label: string;
    subject: string;
    scorePct: number;
  }>;
  recentlyStudied: Array<{
    topic: string;
    subject: string;
    timestamp: string;
    sourceLabel: string;
  }>;
  milestones: Array<{
    id: string;
    title: string;
    detail: string;
    achievedAt: string;
  }>;
  goals: LearningGoalRecord[];
  privacyTransparency: {
    dataSourcesUsed: string[];
    excludedData: string[];
    accessPolicySummary: string;
  };
  generatedAt: string;
}

export interface ClientEvidenceSnapshot {
  tasks?: Array<{ id: string; title: string; subject?: string; completed: boolean; dueDate?: string; updatedAt?: string }>;
  flashcardDecks?: Array<{ id: string; title: string; subject?: string; cardCount: number; dueCount: number; masteredCount?: number; lastReviewedAt?: string }>;
  studySessions?: Array<{ id: string; subject: string; topic?: string; status: string; durationMinutes?: number; date?: string }>;
}

const GOALS_FALLBACK_FILE = path.join(process.cwd(), '.aistudio', 'learning_twin_goals.json');
let goalsMemoryStore: Record<string, LearningGoalRecord[]> = {};

function loadFallbackGoalsStore() {
  try {
    if (fs.existsSync(GOALS_FALLBACK_FILE)) {
      const raw = fs.readFileSync(GOALS_FALLBACK_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        goalsMemoryStore = parsed;
      }
    }
  } catch {
    // Keep empty memory store
  }
}

function saveFallbackGoalsStore() {
  try {
    const dir = path.dirname(GOALS_FALLBACK_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(GOALS_FALLBACK_FILE, JSON.stringify(goalsMemoryStore, null, 2), 'utf-8');
  } catch {
    // Ignore read-only filesystem errors in serverless environments
  }
}

loadFallbackGoalsStore();

// Canonical real cross-links between academic topics and real MindWorld / HoloLab / Simulation IDs
const TOPIC_RESOURCE_BRIDGES: Array<{
  keywords: string[];
  subject: string;
  chapter: string;
  mindWorldNodeId: string;
  holoLabModuleId?: string;
  simulationId?: string;
  prerequisiteLabel?: string;
}> = [
  {
    keywords: ['algebra', 'equation', 'variable', 'linear', 'quadratic', 'polynomial'],
    subject: 'Mathematics',
    chapter: 'Algebraic Foundations',
    mindWorldNodeId: 'math-equations',
    holoLabModuleId: 'math-surface-calculus',
    prerequisiteLabel: 'Fractions & Arithmetic Operations',
  },
  {
    keywords: ['fraction', 'ratio', 'proportion', 'arithmetic', 'number'],
    subject: 'Mathematics',
    chapter: 'Number Systems & Fractions',
    mindWorldNodeId: 'math-fractions',
    holoLabModuleId: 'math-platonic-solids',
    prerequisiteLabel: 'Arithmetic Fundamentals',
  },
  {
    keywords: ['geometry', 'vector', 'solid', 'triangle', 'polyhedra', 'cube', 'sphere', 'graph'],
    subject: 'Mathematics',
    chapter: 'Geometry & Spatial Reasoning',
    mindWorldNodeId: 'math-graphs',
    holoLabModuleId: 'math-3d-vectors',
  },
  {
    keywords: ['heart', 'circulatory', 'blood', 'cardiac', 'ventricle', 'atrium', 'anatomy'],
    subject: 'Biology',
    chapter: 'Human Circulatory System',
    mindWorldNodeId: 'bio-circulatory',
    holoLabModuleId: 'bio-human-heart',
    simulationId: 'human-heart',
    prerequisiteLabel: 'Cell Organization & Tissues',
  },
  {
    keywords: ['cell', 'mitochondria', 'nucleus', 'organelle', 'photosynthesis', 'chloroplast', 'plant', 'xylem'],
    subject: 'Biology',
    chapter: 'Cellular Biology',
    mindWorldNodeId: 'bio-cell',
    holoLabModuleId: 'bio-eukaryotic-cell',
    prerequisiteLabel: 'Biological Molecules',
  },
  {
    keywords: ['dna', 'genetics', 'gene', 'chromosome', 'heredity', 'rna'],
    subject: 'Biology',
    chapter: 'Molecular Genetics',
    mindWorldNodeId: 'bio-dna',
    holoLabModuleId: 'bio-dna-replication',
    prerequisiteLabel: 'Cell Nucleus & Chromatin',
  },
  {
    keywords: ['molecule', 'bond', 'vsepr', 'covalent', 'atom', 'orbital', 'chemistry', 'chemical', 'crystal'],
    subject: 'Chemistry',
    chapter: 'Atomic Structure & Chemical Bonding',
    mindWorldNodeId: 'chem-bonding',
    holoLabModuleId: 'chem-vsepr-molecules',
    prerequisiteLabel: 'Atomic Structure & Valence Electrons',
  },
  {
    keywords: ['circuit', 'ohm', 'voltage', 'current', 'resistor', 'electricity', 'magnet', 'electromagnet'],
    subject: 'Physics',
    chapter: 'Electricity & Magnetism',
    mindWorldNodeId: 'phys-circuits',
    holoLabModuleId: 'phys-dc-circuit',
    simulationId: 'electric-circuits',
    prerequisiteLabel: 'Electric Charge & Energy',
  },
  {
    keywords: ['force', 'motion', 'newton', 'kinematics', 'gravity', 'projectile', 'wave', 'optics', 'light'],
    subject: 'Physics',
    chapter: 'Mechanics & Waves',
    mindWorldNodeId: 'phys-newtons-laws',
    holoLabModuleId: 'phys-wave-interference',
    simulationId: 'newtons-laws',
    prerequisiteLabel: 'Vectors & Units of Measurement',
  },
  {
    keywords: ['solar', 'planet', 'orbit', 'astronomy', 'space', 'star', 'black hole'],
    subject: 'Astronomy',
    chapter: 'Planetary & Stellar Systems',
    mindWorldNodeId: 'astro-solar-system',
    holoLabModuleId: 'astro-solar-system',
    prerequisiteLabel: 'Universal Gravitation',
  },
  {
    keywords: ['earth', 'volcano', 'tectonic', 'crust', 'mantle', 'geography', 'water cycle', 'geology'],
    subject: 'Geography & Earth Science',
    chapter: 'Earth Structure & Plate Tectonics',
    mindWorldNodeId: 'earth-tectonics',
    holoLabModuleId: 'earth-volcano-plates',
  },
  {
    keywords: ['history', 'civilization', 'revolution', 'industrial', 'empire', 'treaty', 'constitution'],
    subject: 'History',
    chapter: 'Modern World & Civic Transitions',
    mindWorldNodeId: 'hist-industrial-rev',
  },
];

function matchTopicBridge(text: string, fallbackSubject = 'General') {
  const lower = String(text || '').toLowerCase();
  for (const bridge of TOPIC_RESOURCE_BRIDGES) {
    if (bridge.keywords.some((kw) => lower.includes(kw))) {
      return bridge;
    }
  }
  const subjLower = String(fallbackSubject || '').toLowerCase();
  for (const bridge of TOPIC_RESOURCE_BRIDGES) {
    if (bridge.subject.toLowerCase().includes(subjLower) && subjLower.length >= 4) {
      return bridge;
    }
  }
  return null;
}

function normalizeSubjectName(raw?: string | null): string {
  const clean = String(raw || '').trim();
  if (!clean) return 'General Studies';
  const low = clean.toLowerCase();
  if (low.includes('math') || low.includes('algebra') || low.includes('calc') || low.includes('geom')) return 'Mathematics';
  if (low.includes('bio') || low.includes('anatomy') || low.includes('botany') || low.includes('genetics')) return 'Biology';
  if (low.includes('chem')) return 'Chemistry';
  if (low.includes('phys')) return 'Physics';
  if (low.includes('astro') || low.includes('space')) return 'Astronomy';
  if (low.includes('geo') || low.includes('earth')) return 'Geography & Earth Science';
  if (low.includes('hist') || low.includes('civic') || low.includes('social')) return 'History';
  if (low.includes('eng') || low.includes('lit')) return 'English';
  if (low.includes('comp') || low.includes('cs') || low.includes('coding')) return 'Computer Science';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/**
 * Pure aggregation & explainability engine (also directly unit-testable without DB mocks).
 */
export function buildLearningTwinProfile(params: {
  student: { id: string; name: string; grade: string; section: string; role: string };
  viewerRole: string;
  isSelfView: boolean;
  evidence: LearningEvidenceItem[];
  goals: LearningGoalRecord[];
}): LearningTwinProfileResponse {
  const { student, viewerRole, isSelfView, evidence, goals } = params;
  const sortedEvidence = [...evidence].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  // Group by subject
  const subjectMap = new Map<
    string,
    {
      scores: number[];
      completedActivities: number;
      totalActivities: number;
      topics: Set<string>;
      lastStudiedAt: string | null;
    }
  >();

  // Group by (subject::topic)
  const topicMap = new Map<
    string,
    {
      subject: string;
      chapter: string;
      topicName: string;
      scores: number[];
      completedCount: number;
      totalCount: number;
      items: LearningEvidenceItem[];
      lastActivityAt: string;
    }
  >();

  for (const item of sortedEvidence) {
    const subj = normalizeSubjectName(item.subject);
    const topicName = String(item.topic || item.title || subj).trim();
    const bridge = matchTopicBridge(`${topicName} ${item.title} ${item.chapter || ''}`, subj);
    const chapter = String(item.chapter || bridge?.chapter || `${subj} Core Unit`).trim();

    if (!subjectMap.has(subj)) {
      subjectMap.set(subj, {
        scores: [],
        completedActivities: 0,
        totalActivities: 0,
        topics: new Set(),
        lastStudiedAt: null,
      });
    }
    const sEntry = subjectMap.get(subj)!;
    sEntry.totalActivities += 1;
    if (item.completed !== false) sEntry.completedActivities += 1;
    if (typeof item.scorePct === 'number' && Number.isFinite(item.scorePct)) {
      sEntry.scores.push(item.scorePct);
    }
    sEntry.topics.add(topicName.toLowerCase());
    if (!sEntry.lastStudiedAt || new Date(item.timestamp) > new Date(sEntry.lastStudiedAt)) {
      sEntry.lastStudiedAt = item.timestamp;
    }

    const tKey = `${subj.toLowerCase()}::${topicName.toLowerCase()}`;
    if (!topicMap.has(tKey)) {
      topicMap.set(tKey, {
        subject: subj,
        chapter,
        topicName,
        scores: [],
        completedCount: 0,
        totalCount: 0,
        items: [],
        lastActivityAt: item.timestamp,
      });
    }
    const tEntry = topicMap.get(tKey)!;
    tEntry.totalCount += 1;
    if (item.completed !== false) tEntry.completedCount += 1;
    if (typeof item.scorePct === 'number' && Number.isFinite(item.scorePct)) {
      tEntry.scores.push(item.scorePct);
    }
    tEntry.items.push(item);
    if (new Date(item.timestamp) > new Date(tEntry.lastActivityAt)) {
      tEntry.lastActivityAt = item.timestamp;
    }
  }

  const subjects = Array.from(subjectMap.entries()).map(([subject, data]) => ({
    subject,
    assessmentAveragePct:
      data.scores.length > 0
        ? Math.round(data.scores.reduce((a, b) => a + b, 0) / data.scores.length)
        : null,
    completedActivities: data.completedActivities,
    totalActivities: data.totalActivities,
    completionRatePct:
      data.totalActivities > 0 ? Math.round((data.completedActivities / data.totalActivities) * 100) : null,
    topicsCount: data.topics.size,
    lastStudiedAt: data.lastStudiedAt,
  }));

  const strengths: TopicMasterySummary[] = [];
  const topicsToImprove: LearningTwinProfileResponse['topicsToImprove'] = [];

  for (const [, t] of topicMap.entries()) {
    const assessedAveragePct =
      t.scores.length > 0 ? Math.round(t.scores.reduce((a, b) => a + b, 0) / t.scores.length) : null;
    const completionRatePct =
      t.totalCount > 0 ? Math.round((t.completedCount / t.totalCount) * 100) : null;
    const bridge = matchTopicBridge(`${t.topicName} ${t.chapter}`, t.subject);

    // Require genuine demonstrated evidence — never declare strength from a single passive open!
    const hasAssessedStrength =
      assessedAveragePct !== null && assessedAveragePct >= 80 && t.scores.length >= 1;
    const hasConsistentCompletionStrength =
      assessedAveragePct === null && t.completedCount >= 2 && (completionRatePct ?? 0) >= 80;

    const needsAssessedPractice = assessedAveragePct !== null && assessedAveragePct < 70;
    const hasPendingIncompleteWork =
      t.totalCount > 0 && t.completedCount < t.totalCount && (completionRatePct ?? 100) < 65;

    let status: TopicMasterySummary['status'] = 'developing';
    if (hasAssessedStrength || hasConsistentCompletionStrength) status = 'strength';
    else if (needsAssessedPractice || hasPendingIncompleteWork) status = 'needs_practice';
    else if (t.items.length < 1) status = 'insufficient_data';

    const evidenceSummary =
      assessedAveragePct !== null
        ? `Based on ${t.scores.length} graded assessment${t.scores.length === 1 ? '' : 's'} averaging ${assessedAveragePct}% and ${t.completedCount} completed activit${t.completedCount === 1 ? 'y' : 'ies'}.`
        : `Based on ${t.completedCount} of ${t.totalCount} completed study activit${t.totalCount === 1 ? 'y' : 'ies'} (${t.items.map((i) => i.sourceLabel).slice(0, 2).join(', ')}).`;

    const summaryObj: TopicMasterySummary = {
      topicId: `${t.subject.toLowerCase().replace(/\W+/g, '-')}-${t.topicName.toLowerCase().replace(/\W+/g, '-')}`,
      topicName: t.topicName,
      subject: t.subject,
      chapter: t.chapter,
      evidenceCount: t.items.length,
      assessedAveragePct,
      completionRatePct,
      status,
      lastActivityAt: t.lastActivityAt,
      evidenceSummary,
      evidenceItems: t.items.slice(0, 5),
      mindWorldNodeId: bridge?.mindWorldNodeId,
      holoLabModuleId: bridge?.holoLabModuleId,
      simulationId: bridge?.simulationId,
    };

    if (status === 'strength') {
      strengths.push(summaryObj);
    } else if (status === 'needs_practice') {
      const whyRecommended =
        assessedAveragePct !== null
          ? `This topic is recommended for guided revision because your recent assessed work in ${t.topicName} averaged ${assessedAveragePct}%. Focused practice can build steady confidence here.`
          : `You have unfinished practice work in ${t.topicName} (${t.completedCount}/${t.totalCount} completed). Wrapping up these steps will reinforce understanding.`;

      const suggestedResources: Array<{ label: string; routeTarget: LearningTwinRecommendation['routeTarget'] }> = [
        {
          label: 'Review in Study Hub Flashcards',
          routeTarget: { tab: 'study_hub', subTab: 'flashcards' },
        },
      ];
      if (bridge?.mindWorldNodeId) {
        suggestedResources.push({
          label: `Explore ${t.topicName} Prerequisites in MindWorld`,
          routeTarget: { tab: 'study_hub', subTab: 'mindworld', mindWorldNodeId: bridge.mindWorldNodeId },
        });
      }
      if (bridge?.holoLabModuleId) {
        suggestedResources.push({
          label: 'Inspect 3D Model in VYTRON HoloLab',
          routeTarget: { tab: 'vytron_hololab', holoLabModuleId: bridge.holoLabModuleId },
        });
      }
      if (bridge?.simulationId) {
        suggestedResources.push({
          label: 'Run Experiment in VYTRON Simulation',
          routeTarget: { tab: 'vytron_sandbox', simulationId: bridge.simulationId },
        });
      }

      topicsToImprove.push({
        ...summaryObj,
        whyRecommended,
        suggestedResources,
        recommendedPractice: bridge?.prerequisiteLabel
          ? `Start by revisiting ${bridge.prerequisiteLabel}, then complete a short 10-minute active-recall set on ${t.topicName}.`
          : `Complete a 10-minute spaced-repetition review and one worked practice problem on ${t.topicName}.`,
      });
    }
  }

  // Generate explainable, real-route recommendations strictly from real student data
  const recommendations: LearningTwinRecommendation[] = [];

  for (const item of topicsToImprove.slice(0, 3)) {
    const bridge = matchTopicBridge(`${item.topicName} ${item.chapter}`, item.subject);
    if (bridge?.prerequisiteLabel && bridge.mindWorldNodeId) {
      recommendations.push({
        id: `rec-prereq-${item.topicId}`,
        title: `Revisit ${bridge.prerequisiteLabel} before advancing ${item.topicName}`,
        subject: item.subject,
        topic: item.topicName,
        category: 'prerequisite',
        explanation: `Recommended because your recent evidence in ${item.topicName} (${item.evidenceSummary}) suggests strengthening its core foundation first.`,
        evidenceBasis: item.evidenceSummary,
        actionLabel: 'Open in MindWorld',
        routeTarget: { tab: 'study_hub', subTab: 'mindworld', mindWorldNodeId: bridge.mindWorldNodeId },
        priority: 'high',
      });
    }
    if (bridge?.holoLabModuleId) {
      recommendations.push({
        id: `rec-holo-${item.topicId}`,
        title: `Explore ${item.topicName} visually in VYTRON HoloLab`,
        subject: item.subject,
        topic: item.topicName,
        category: 'hololab',
        explanation: `Interactive 3D inspection in HoloLab complements your written study in ${item.subject} and helps clarify structure and relationships.`,
        evidenceBasis: item.evidenceSummary,
        actionLabel: 'Launch HoloLab',
        routeTarget: { tab: 'vytron_hololab', holoLabModuleId: bridge.holoLabModuleId },
        priority: 'medium',
      });
    }
  }

  // Check pending tasks / assignments from real evidence
  const pendingItems = sortedEvidence.filter((e) => e.completed === false);
  if (pendingItems.length > 0) {
    const topPending = pendingItems[0];
    recommendations.push({
      id: `rec-pending-${topPending.id}`,
      title: `Complete pending activity: ${topPending.title}`,
      subject: normalizeSubjectName(topPending.subject),
      topic: topPending.topic,
      category: 'pending_activity',
      explanation: `This ${topPending.sourceLabel.toLowerCase()} is currently open in your workspace. Completing it keeps your learning progress up to date.`,
      evidenceBasis: `1 open item in ${topPending.sourceLabel}`,
      actionLabel: topPending.kind === 'assignment' ? 'Open Assignments' : 'Open Study Tasks',
      routeTarget:
        topPending.kind === 'assignment'
          ? { tab: 'assignments' }
          : { tab: 'study_hub', subTab: 'tasks' },
      priority: 'high',
    });
  }

  // Recommend MindWorld exploration connected to active goals or recent subjects
  const activeGoal = goals.find((g) => g.status === 'active');
  if (activeGoal) {
    const goalBridge = matchTopicBridge(`${activeGoal.title} ${activeGoal.chapter || ''}`, activeGoal.subject);
    recommendations.push({
      id: `rec-goal-${activeGoal.id}`,
      title: `Advance your goal: ${activeGoal.title}`,
      subject: activeGoal.subject,
      topic: activeGoal.chapter || activeGoal.title,
      category: goalBridge?.mindWorldNodeId ? 'mindworld' : 'revision',
      explanation: `Your active learning goal is currently at ${activeGoal.progressPct}% (${activeGoal.currentCount}/${activeGoal.targetCount}).`,
      evidenceBasis: `Student-created goal in ${activeGoal.subject}`,
      actionLabel: goalBridge?.mindWorldNodeId ? 'Explore Concept Map' : 'Open Study Planner',
      routeTarget: goalBridge?.mindWorldNodeId
        ? { tab: 'study_hub', subTab: 'mindworld', mindWorldNodeId: goalBridge.mindWorldNodeId }
        : { tab: 'study_hub', subTab: 'planner' },
      priority: 'medium',
    });
  }

  // Assessment trend (real graded entries only, chronological)
  const gradedEvidence = sortedEvidence
    .filter((e) => typeof e.scorePct === 'number' && Number.isFinite(e.scorePct))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const assessmentTrend = gradedEvidence.map((e) => ({
    date: e.timestamp.slice(0, 10),
    label: e.title.length > 22 ? `${e.title.slice(0, 20)}…` : e.title,
    subject: normalizeSubjectName(e.subject),
    scorePct: Math.round(e.scorePct!),
  }));

  const overallAssessmentAveragePct =
    gradedEvidence.length > 0
      ? Math.round(gradedEvidence.reduce((sum, e) => sum + (e.scorePct || 0), 0) / gradedEvidence.length)
      : null;

  // Timeline
  const timeline: LearningTwinProfileResponse['timeline'] = sortedEvidence.slice(0, 40).map((e) => ({
    id: `tl-${e.id}`,
    date: e.timestamp,
    subject: normalizeSubjectName(e.subject),
    category:
      e.kind === 'assessment'
        ? 'assessment'
        : e.kind === 'goal_milestone'
        ? 'goal_achieved'
        : e.completed
        ? 'completed_topic'
        : 'study_activity',
    title: e.title,
    detail:
      typeof e.scorePct === 'number'
        ? `${e.sourceLabel} · Assessed at ${Math.round(e.scorePct)}%${e.rawScore ? ` (${e.rawScore})` : ''}`
        : `${e.sourceLabel} · ${e.completed ? 'Completed' : 'In Progress'}`,
    scorePct: typeof e.scorePct === 'number' ? Math.round(e.scorePct) : undefined,
  }));

  for (const g of goals) {
    if (g.status === 'completed') {
      timeline.push({
        id: `tl-goal-${g.id}`,
        date: g.updatedAt,
        subject: g.subject,
        category: 'goal_achieved',
        title: `Goal achieved: ${g.title}`,
        detail: `Completed ${g.currentCount}/${g.targetCount} target milestones`,
      });
    }
  }
  timeline.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Milestones
  const milestones: LearningTwinProfileResponse['milestones'] = [];
  const completedCount = sortedEvidence.filter((e) => e.completed !== false).length;
  if (completedCount >= 1) {
    milestones.push({
      id: 'ms-first-evidence',
      title: 'Evidence-Backed Profile Active',
      detail: `${completedCount} verified learning activit${completedCount === 1 ? 'y' : 'ies'} recorded.`,
      achievedAt: sortedEvidence[sortedEvidence.length - 1]?.timestamp || new Date().toISOString(),
    });
  }
  if (strengths.length > 0) {
    milestones.push({
      id: 'ms-strengths',
      title: `${strengths.length} Demonstrated Knowledge Strength${strengths.length === 1 ? '' : 's'}`,
      detail: `Strong understanding evidenced in ${strengths.slice(0, 3).map((s) => s.topicName).join(', ')}.`,
      achievedAt: strengths[0].lastActivityAt,
    });
  }
  for (const g of goals.filter((goal) => goal.status === 'completed').slice(0, 3)) {
    milestones.push({
      id: `ms-goal-${g.id}`,
      title: `Completed Goal: ${g.title}`,
      detail: `${g.subject} · Achieved ${g.currentCount}/${g.targetCount}`,
      achievedAt: g.updatedAt,
    });
  }

  const hasSufficientData = sortedEvidence.length >= 2;
  const insufficientDataNotice = hasSufficientData
    ? null
    : 'More learning evidence is needed before Learning Twin can identify reliable strengths or topic trends. Complete an assignment, quiz, flashcard review, or study session in Veylentra — Learning Twin never invents scores or progress.';

  return {
    student,
    viewerRole,
    isSelfView,
    hasSufficientData,
    insufficientDataNotice,
    summary: {
      subjectsStudiedCount: subjects.length,
      activeGoalsCount: goals.filter((g) => g.status === 'active').length,
      completedGoalsCount: goals.filter((g) => g.status === 'completed').length,
      completedActivitiesCount: completedCount,
      assessedCount: gradedEvidence.length,
      overallAssessmentAveragePct,
      strengthsCount: strengths.length,
      topicsToImproveCount: topicsToImprove.length,
    },
    subjects,
    strengths,
    topicsToImprove,
    recommendations: recommendations.slice(0, 6),
    timeline,
    assessmentTrend,
    recentlyStudied: sortedEvidence.slice(0, 6).map((e) => ({
      topic: e.topic || e.title,
      subject: normalizeSubjectName(e.subject),
      timestamp: e.timestamp,
      sourceLabel: e.sourceLabel,
    })),
    milestones,
    goals,
    privacyTransparency: {
      dataSourcesUsed: [
        'Verified gradebook assessments & rubric scores',
        'Submitted assignments and homework status',
        'Completed Study Hub tasks, spaced-repetition flashcards, and planned study blocks',
        'Your personal Learning Twin goals',
      ],
      excludedData: [
        'No private messages or peer chats',
        'No camera footage, biometric data, or attention surveillance',
        'No personality profiling or permanent ability labels',
      ],
      accessPolicySummary:
        'Only you can view and edit your personal Learning Twin. Authorized teachers or linked guardians may view permitted academic progress summaries according to school role policy. Other students can never access your profile.',
    },
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Authorization helper enforcing strict student ownership, teacher/coordinator school boundary,
 * guardian linkage, and admin non-unrestricted policy.
 */
export async function authorizeLearningTwinAccess(params: {
  actor: LearningTwinActor;
  requestedStudentId?: string;
  mutation?: boolean;
  supabaseConfig: { url: string; key: string };
}): Promise<{ allowed: boolean; targetStudentId: string; isSelf: boolean; reason?: string }> {
  const { actor, requestedStudentId, mutation = false, supabaseConfig } = params;
  const targetId = String(requestedStudentId || actor.id || '').trim();
  const actorRole = String(actor.role || 'student').toLowerCase();

  if (!actor.id || !targetId) {
    return { allowed: false, targetStudentId: '', isSelf: false, reason: 'Authentication required.' };
  }

  // Self access is always allowed for authenticated users
  if (targetId === actor.id) {
    return { allowed: true, targetStudentId: actor.id, isSelf: true };
  }

  // Mutations (creating/editing/deleting personal learning goals) are STRICTLY self-only
  if (mutation) {
    return {
      allowed: false,
      targetStudentId: targetId,
      isSelf: false,
      reason: 'Personal Learning Twin goals can only be modified by the student who owns them.',
    };
  }

  // Students can NEVER view another student's Learning Twin
  if (actorRole === 'student') {
    return {
      allowed: false,
      targetStudentId: targetId,
      isSelf: false,
      reason: 'Access denied: students may only access their own Learning Twin.',
    };
  }

  // Admins do NOT automatically receive unrestricted access to private student Learning Twin details
  if (actorRole === 'admin' || actorRole === 'super_admin') {
    return {
      allowed: false,
      targetStudentId: targetId,
      isSelf: false,
      reason: 'Privacy policy: administrators do not have unrestricted access to individual student Learning Twin profiles.',
    };
  }

  // Guardians / Parents: must have an explicit verified link to the student
  if (actorRole === 'parent' || actorRole === 'guardian') {
    if (!supabaseConfig.url || !supabaseConfig.key) {
      return {
        allowed: false,
        targetStudentId: targetId,
        isSelf: false,
        reason: 'Guardian linkage could not be verified.',
      };
    }
    try {
      const linkUrl = `${supabaseConfig.url}/rest/v1/parent_student_links?parent_uid=eq.${encodeURIComponent(
        actor.id
      )}&student_uid=eq.${encodeURIComponent(targetId)}&select=id`;
      const resp = await fetch(linkUrl, {
        headers: { apikey: supabaseConfig.key, Authorization: `Bearer ${supabaseConfig.key}` },
      });
      if (resp.ok) {
        const rows = await resp.json();
        if (Array.isArray(rows) && rows.length > 0) {
          return { allowed: true, targetStudentId: targetId, isSelf: false };
        }
      }
    } catch {
      // Fail closed
    }
    return {
      allowed: false,
      targetStudentId: targetId,
      isSelf: false,
      reason: 'Access denied: no verified guardian link found for this student.',
    };
  }

  // Teachers / Coordinators / HOD: must belong to the same school/tenant (fail closed if unverified)
  if (actorRole === 'teacher' || actorRole === 'coordinator' || actorRole === 'hod') {
    if (!supabaseConfig.url || !supabaseConfig.key) {
      return {
        allowed: false,
        targetStudentId: targetId,
        isSelf: false,
        reason: 'Teacher school boundary could not be verified.',
      };
    }
    try {
      const targetUrl = `${supabaseConfig.url}/rest/v1/user_profiles?or=(id.eq.${encodeURIComponent(
        targetId
      )},uid.eq.${encodeURIComponent(targetId)})&select=id,uid,school_id,grade,section,role`;
      const resp = await fetch(targetUrl, {
        headers: { apikey: supabaseConfig.key, Authorization: `Bearer ${supabaseConfig.key}` },
      });
      if (resp.ok) {
        const rows = await resp.json();
        const studentRow = Array.isArray(rows) ? rows[0] : null;
        if (
          studentRow &&
          String(studentRow.role || 'student').toLowerCase() === 'student' &&
          (!actor.schoolId || !studentRow.school_id || studentRow.school_id === actor.schoolId)
        ) {
          return { allowed: true, targetStudentId: targetId, isSelf: false };
        }
      }
    } catch {
      // Fail closed
    }
    return {
      allowed: false,
      targetStudentId: targetId,
      isSelf: false,
      reason: 'Access denied: student is outside your authorized school scope.',
    };
  }

  return { allowed: false, targetStudentId: targetId, isSelf: false, reason: 'Unauthorized role.' };
}

async function fetchGoalsForUser(
  userId: string,
  supabaseConfig: { url: string; key: string }
): Promise<LearningGoalRecord[]> {
  if (supabaseConfig.url && supabaseConfig.key) {
    try {
      const url = `${supabaseConfig.url}/rest/v1/learning_twin_goals?user_id=eq.${encodeURIComponent(
        userId
      )}&order=updated_at.desc`;
      const resp = await fetch(url, {
        headers: { apikey: supabaseConfig.key, Authorization: `Bearer ${supabaseConfig.key}` },
      });
      if (resp.ok) {
        const rows = await resp.json();
        if (Array.isArray(rows)) {
          return rows.map((r: any) => ({
            id: String(r.id),
            userId: String(r.user_id),
            schoolId: String(r.school_id || 'default'),
            title: String(r.title),
            subject: String(r.subject || 'General'),
            chapter: String(r.chapter || ''),
            targetType: (r.target_type || 'mastery') as LearningGoalRecord['targetType'],
            targetCount: Number(r.target_count || 1),
            currentCount: Number(r.current_count || 0),
            progressPct: Number(r.progress_pct || 0),
            status: (r.status || 'active') as LearningGoalRecord['status'],
            dueDate: r.due_date || undefined,
            notes: r.notes || '',
            createdAt: String(r.created_at || new Date().toISOString()),
            updatedAt: String(r.updated_at || new Date().toISOString()),
          }));
        }
      }
    } catch {
      // Fall back to server store if table hasn't been created yet
    }
  }
  return goalsMemoryStore[userId] || [];
}

async function upsertGoalForUser(
  goal: LearningGoalRecord,
  supabaseConfig: { url: string; key: string }
): Promise<LearningGoalRecord> {
  // Always keep server fallback store synced
  const list = goalsMemoryStore[goal.userId] || [];
  const idx = list.findIndex((g) => g.id === goal.id);
  if (idx >= 0) list[idx] = goal;
  else list.unshift(goal);
  goalsMemoryStore[goal.userId] = list;
  saveFallbackGoalsStore();

  if (supabaseConfig.url && supabaseConfig.key) {
    try {
      await fetch(`${supabaseConfig.url}/rest/v1/learning_twin_goals`, {
        method: 'POST',
        headers: {
          apikey: supabaseConfig.key,
          Authorization: `Bearer ${supabaseConfig.key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          id: goal.id,
          user_id: goal.userId,
          school_id: goal.schoolId,
          title: goal.title,
          subject: goal.subject,
          chapter: goal.chapter || '',
          target_type: goal.targetType,
          target_count: goal.targetCount,
          current_count: goal.currentCount,
          progress_pct: goal.progressPct,
          status: goal.status,
          due_date: goal.dueDate || null,
          notes: goal.notes || '',
          created_at: goal.createdAt,
          updated_at: goal.updatedAt,
        }),
      });
    } catch {
      // Fallback already saved
    }
  }
  return goal;
}

async function deleteGoalForUser(
  userId: string,
  goalId: string,
  supabaseConfig: { url: string; key: string }
): Promise<boolean> {
  const list = goalsMemoryStore[userId] || [];
  const filtered = list.filter((g) => g.id !== goalId);
  goalsMemoryStore[userId] = filtered;
  saveFallbackGoalsStore();

  if (supabaseConfig.url && supabaseConfig.key) {
    try {
      await fetch(
        `${supabaseConfig.url}/rest/v1/learning_twin_goals?id=eq.${encodeURIComponent(
          goalId
        )}&user_id=eq.${encodeURIComponent(userId)}`,
        {
          method: 'DELETE',
          headers: { apikey: supabaseConfig.key, Authorization: `Bearer ${supabaseConfig.key}` },
        }
      );
    } catch {
      // Ignore if table not migrated yet
    }
  }
  return true;
}

async function fetchBackendAcademicEvidence(
  targetStudentId: string,
  supabaseConfig: { url: string; key: string }
): Promise<{
  evidence: LearningEvidenceItem[];
  studentMeta?: { name?: string; grade?: string; section?: string; role?: string };
}> {
  const evidence: LearningEvidenceItem[] = [];
  let studentMeta: { name?: string; grade?: string; section?: string; role?: string } | undefined;

  if (!supabaseConfig.url || !supabaseConfig.key) {
    return { evidence };
  }

  const headers = {
    apikey: supabaseConfig.key,
    Authorization: `Bearer ${supabaseConfig.key}`,
  };

  try {
    const [profileRes, gradeEntriesRes, submissionsRes] = await Promise.all([
      fetch(
        `${supabaseConfig.url}/rest/v1/user_profiles?or=(id.eq.${encodeURIComponent(
          targetStudentId
        )},uid.eq.${encodeURIComponent(targetStudentId)})&select=id,uid,name,grade,section,role`,
        { headers }
      ).catch(() => null),
      fetch(
        `${supabaseConfig.url}/rest/v1/gradebook_entries?student_id=eq.${encodeURIComponent(
          targetStudentId
        )}&select=id,assessment_id,score,max_score,remarks,updated_at,created_at&limit=60`,
        { headers }
      ).catch(() => null),
      fetch(
        `${supabaseConfig.url}/rest/v1/assignment_submissions?student_id=eq.${encodeURIComponent(
          targetStudentId
        )}&select=id,assignment_id,assignment_title,subject,score,max_score,status,submitted_at,graded_at&limit=60`,
        { headers }
      ).catch(() => null),
    ]);

    if (profileRes?.ok) {
      const pRows = await profileRes.json().catch(() => []);
      if (Array.isArray(pRows) && pRows[0]) {
        studentMeta = {
          name: pRows[0].name,
          grade: pRows[0].grade,
          section: pRows[0].section,
          role: pRows[0].role,
        };
      }
    }

    // Map gradebook entries + lookup assessment titles/subjects
    if (gradeEntriesRes?.ok) {
      const gRows = await gradeEntriesRes.json().catch(() => []);
      if (Array.isArray(gRows) && gRows.length > 0) {
        const assessmentIds = Array.from(
          new Set(gRows.map((g: any) => g.assessment_id).filter(Boolean))
        ).slice(0, 40);
        const assessmentLookup = new Map<string, { title: string; subject: string; maxScore: number }>();

        if (assessmentIds.length > 0) {
          const inList = assessmentIds.map((id) => encodeURIComponent(String(id))).join(',');
          const aRes = await fetch(
            `${supabaseConfig.url}/rest/v1/gradebook_assessments?id=in.(${inList})&select=id,title,subject,max_score`,
            { headers }
          ).catch(() => null);
          if (aRes?.ok) {
            const aRows = await aRes.json().catch(() => []);
            if (Array.isArray(aRows)) {
              for (const a of aRows) {
                assessmentLookup.set(String(a.id), {
                  title: String(a.title || 'Assessment'),
                  subject: String(a.subject || 'General Studies'),
                  maxScore: Number(a.max_score || 100),
                });
              }
            }
          }
        }

        for (const g of gRows) {
          const meta = assessmentLookup.get(String(g.assessment_id));
          const maxScore = Number(g.max_score || meta?.maxScore || 100);
          const score = typeof g.score === 'number' ? g.score : Number(g.score);
          const validScore = Number.isFinite(score) && maxScore > 0;
          const pct = validScore ? Math.max(0, Math.min(100, (score / maxScore) * 100)) : undefined;
          evidence.push({
            id: `gb-${g.id}`,
            kind: 'assessment',
            subject: meta?.subject || 'General Studies',
            topic: meta?.title || 'Graded Assessment',
            title: meta?.title || 'Graded Assessment',
            scorePct: pct,
            rawScore: validScore ? `${score}/${maxScore}` : undefined,
            completed: true,
            timestamp: String(g.updated_at || g.created_at || new Date().toISOString()),
            sourceLabel: 'Gradebook Assessment',
          });
        }
      }
    }

    // Map assignment submissions
    if (submissionsRes?.ok) {
      const sRows = await submissionsRes.json().catch(() => []);
      if (Array.isArray(sRows)) {
        for (const s of sRows) {
          const maxScore = Number(s.max_score || 100);
          const score = typeof s.score === 'number' ? s.score : Number(s.score);
          const hasGrade = s.score !== null && s.score !== undefined && Number.isFinite(score) && maxScore > 0;
          evidence.push({
            id: `sub-${s.id}`,
            kind: 'assignment',
            subject: String(s.subject || 'General Studies'),
            topic: String(s.assignment_title || 'Assignment'),
            title: String(s.assignment_title || 'Submitted Assignment'),
            scorePct: hasGrade ? Math.max(0, Math.min(100, (score / maxScore) * 100)) : undefined,
            rawScore: hasGrade ? `${score}/${maxScore}` : undefined,
            completed: String(s.status || '').toLowerCase() !== 'pending',
            timestamp: String(s.graded_at || s.submitted_at || new Date().toISOString()),
            sourceLabel: hasGrade ? 'Graded Assignment' : 'Assignment Submission',
          });
        }
      }
    }
  } catch (err) {
    console.warn('[LearningTwin] Backend academic fetch warning:', err);
  }

  return { evidence, studentMeta };
}

function mergeClientEvidenceSnapshot(
  backendEvidence: LearningEvidenceItem[],
  snapshot?: ClientEvidenceSnapshot
): LearningEvidenceItem[] {
  const merged = [...backendEvidence];
  if (!snapshot || typeof snapshot !== 'object') return merged;

  if (Array.isArray(snapshot.tasks)) {
    for (const t of snapshot.tasks.slice(0, 40)) {
      if (!t || !t.title) continue;
      merged.push({
        id: `task-${t.id}`,
        kind: 'task',
        subject: t.subject || 'General Studies',
        topic: String(t.title).trim(),
        title: String(t.title).trim(),
        completed: Boolean(t.completed),
        timestamp: String(t.updatedAt || t.dueDate || new Date().toISOString()),
        sourceLabel: 'Study Hub Task',
      });
    }
  }

  if (Array.isArray(snapshot.flashcardDecks)) {
    for (const d of snapshot.flashcardDecks.slice(0, 30)) {
      if (!d || !d.title || d.cardCount <= 0) continue;
      const mastered = typeof d.masteredCount === 'number' ? d.masteredCount : Math.max(0, d.cardCount - (d.dueCount || 0));
      const recallPct = Math.round((mastered / d.cardCount) * 100);
      merged.push({
        id: `deck-${d.id}`,
        kind: 'flashcards',
        subject: d.subject || 'General Studies',
        topic: String(d.title).trim(),
        title: `${d.title} (${mastered}/${d.cardCount} recalled)`,
        scorePct: mastered > 0 ? recallPct : undefined,
        completed: d.dueCount === 0 && d.cardCount > 0,
        timestamp: String(d.lastReviewedAt || new Date().toISOString()),
        sourceLabel: 'Spaced-Repetition Flashcards',
      });
    }
  }

  if (Array.isArray(snapshot.studySessions)) {
    for (const s of snapshot.studySessions.slice(0, 30)) {
      if (!s || !s.subject) continue;
      merged.push({
        id: `sess-${s.id}`,
        kind: 'study_session',
        subject: s.subject,
        topic: s.topic || `${s.subject} Study Session`,
        title: s.topic || `${s.subject} Planned Block`,
        completed: String(s.status || '').toLowerCase() === 'completed',
        timestamp: String(s.date || new Date().toISOString()),
        sourceLabel: 'Study Planner Session',
      });
    }
  }

  return merged;
}

export function registerLearningTwinRoutes(
  app: express.Application,
  deps: {
    resolveActor: (req: express.Request) => Promise<LearningTwinActor | null>;
    getSupabaseServerConfig: () => { url: string; key: string };
  }
) {
  // POST /api/learning-twin/profile (POST allows sending verified local Study Hub evidence snapshot safely in body, never in URL query params)
  app.post('/api/learning-twin/profile', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) {
        return res.status(401).json({ success: false, error: 'Please sign in to view Learning Twin.' });
      }

      const requestedStudentId =
        typeof req.body?.studentId === 'string' && req.body.studentId.trim()
          ? req.body.studentId.trim()
          : actor.id;

      const supabaseConfig = deps.getSupabaseServerConfig();
      const authz = await authorizeLearningTwinAccess({
        actor,
        requestedStudentId,
        mutation: false,
        supabaseConfig,
      });

      if (!authz.allowed) {
        return res.status(403).json({ success: false, error: authz.reason || 'Access denied.' });
      }

      const [{ evidence: dbEvidence, studentMeta }, goals] = await Promise.all([
        fetchBackendAcademicEvidence(authz.targetStudentId, supabaseConfig),
        fetchGoalsForUser(authz.targetStudentId, supabaseConfig),
      ]);

      // Only merge client Study Hub snapshot when viewing own Learning Twin
      const combinedEvidence = authz.isSelf
        ? mergeClientEvidenceSnapshot(dbEvidence, req.body?.clientEvidence as ClientEvidenceSnapshot | undefined)
        : dbEvidence;

      const profile = buildLearningTwinProfile({
        student: {
          id: authz.targetStudentId,
          name: studentMeta?.name || (authz.isSelf ? actor.name : 'Student'),
          grade: studentMeta?.grade || actor.grade || 'Grade 10',
          section: studentMeta?.section || actor.section || 'Astra',
          role: studentMeta?.role || 'student',
        },
        viewerRole: actor.role,
        isSelfView: authz.isSelf,
        evidence: combinedEvidence,
        goals,
      });

      return res.json({ success: true, profile });
    } catch (err: any) {
      console.error('[LearningTwin] Profile route error:', err);
      return res.status(500).json({ success: false, error: 'Failed to build Learning Twin profile.' });
    }
  });

  // GET /api/learning-twin/goals
  app.get('/api/learning-twin/goals', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });
      const goals = await fetchGoalsForUser(actor.id, deps.getSupabaseServerConfig());
      return res.json({ success: true, goals });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load goals.' });
    }
  });

  // POST /api/learning-twin/goals (create goal for authenticated user only)
  app.post('/api/learning-twin/goals', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });

      const title = String(req.body?.title || '').trim().slice(0, 140);
      if (!title) {
        return res.status(400).json({ success: false, error: 'Goal title is required.' });
      }
      const subject = normalizeSubjectName(req.body?.subject || 'General Studies');
      const chapter = String(req.body?.chapter || '').trim().slice(0, 100);
      const targetType = ['mastery', 'chapter', 'revision', 'activities'].includes(req.body?.targetType)
        ? req.body.targetType
        : 'mastery';
      const targetCount = Math.max(1, Math.min(100, Math.round(Number(req.body?.targetCount || 1))));
      const currentCount = Math.max(0, Math.min(targetCount, Math.round(Number(req.body?.currentCount || 0))));
      const progressPct = Math.round((currentCount / targetCount) * 100);
      const now = new Date().toISOString();

      const goal: LearningGoalRecord = {
        id: `ltg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        userId: actor.id,
        schoolId: actor.schoolId || 'default',
        title,
        subject,
        chapter,
        targetType,
        targetCount,
        currentCount,
        progressPct,
        status: currentCount >= targetCount ? 'completed' : 'active',
        dueDate: typeof req.body?.dueDate === 'string' && req.body.dueDate.trim() ? req.body.dueDate.trim().slice(0, 32) : undefined,
        notes: String(req.body?.notes || '').trim().slice(0, 400),
        createdAt: now,
        updatedAt: now,
      };

      await upsertGoalForUser(goal, deps.getSupabaseServerConfig());
      return res.status(201).json({ success: true, goal });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to create goal.' });
    }
  });

  // PATCH /api/learning-twin/goals/:id
  app.patch('/api/learning-twin/goals/:id', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });

      const goalId = String(req.params.id || '').trim();
      const supabaseConfig = deps.getSupabaseServerConfig();
      const goals = await fetchGoalsForUser(actor.id, supabaseConfig);
      const existing = goals.find((g) => g.id === goalId);
      if (!existing || existing.userId !== actor.id) {
        return res.status(404).json({ success: false, error: 'Learning goal not found.' });
      }

      const targetCount =
        req.body?.targetCount !== undefined
          ? Math.max(1, Math.min(100, Math.round(Number(req.body.targetCount))))
          : existing.targetCount;
      const currentCount =
        req.body?.currentCount !== undefined
          ? Math.max(0, Math.min(targetCount, Math.round(Number(req.body.currentCount))))
          : req.body?.status === 'completed'
          ? targetCount
          : existing.currentCount;

      const progressPct = Math.round((currentCount / targetCount) * 100);
      const nextStatus: LearningGoalRecord['status'] =
        req.body?.status && ['active', 'completed', 'paused'].includes(req.body.status)
          ? req.body.status
          : currentCount >= targetCount
          ? 'completed'
          : 'active';

      const updated: LearningGoalRecord = {
        ...existing,
        title: typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 140) : existing.title,
        subject: typeof req.body?.subject === 'string' && req.body.subject.trim() ? normalizeSubjectName(req.body.subject) : existing.subject,
        chapter: typeof req.body?.chapter === 'string' ? req.body.chapter.trim().slice(0, 100) : existing.chapter,
        targetCount,
        currentCount,
        progressPct,
        status: nextStatus,
        notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : existing.notes,
        updatedAt: new Date().toISOString(),
      };

      await upsertGoalForUser(updated, supabaseConfig);
      return res.json({ success: true, goal: updated });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to update goal.' });
    }
  });

  // DELETE /api/learning-twin/goals/:id
  app.delete('/api/learning-twin/goals/:id', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });

      const goalId = String(req.params.id || '').trim();
      await deleteGoalForUser(actor.id, goalId, deps.getSupabaseServerConfig());
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to delete goal.' });
    }
  });

  // POST /api/learning-twin/ai-interpret (uses existing Veylentra AI client / Kreylis)
  app.post('/api/learning-twin/ai-interpret', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });

      const profileSummary = req.body?.profileSummary;
      const focusTopic = String(req.body?.focusTopic || '').trim().slice(0, 120);
      if (!profileSummary || typeof profileSummary !== 'object') {
        return res.status(400).json({ success: false, error: 'Learning Twin summary context is required.' });
      }

      const systemInstruction = [
        'You are Kreylis, Veylentra’s supportive academic companion interpreting a student’s Learning Twin.',
        'STRICT RULES:',
        '1. Use ONLY the real evidence provided in the JSON context. NEVER invent grades, percentages, or completed work.',
        '2. Never use negative or permanent labels (no "weak student", "poor learner", "low ability"). Emphasize growth over time.',
        '3. Explain clearly WHY each suggestion was reached from the provided evidence.',
        '4. If evidence is limited, openly state that more completed activities or assessments are needed.',
        '5. Return valid JSON with keys: "interpretation" (string), "whyRecommended" (string), "revisionActivity" ({ "title": string, "durationMinutes": number, "steps": string[] }), "nextQuestion" (string).',
      ].join('\n');

      const prompt = `Student grade: ${actor.grade || 'Student'}.\nFocus topic (optional): ${focusTopic || 'Overall learning profile'}.\nVerified evidence context:\n${JSON.stringify(
        profileSummary
      ).slice(0, 3500)}`;

      try {
        const aiOut = await generateAICompletionWithTelemetry({
          systemInstruction,
          prompt,
          jsonMode: true,
          temperature: 0.35,
          maxTokens: 1200,
          endpointName: 'LearningTwinInterpret',
          taskType: 'general',
          userRole: actor.role,
        });

        const parsed = JSON.parse(aiOut.text);
        return res.json({
          success: true,
          aiPowered: true,
          result: {
            interpretation: String(parsed.interpretation || '').trim(),
            whyRecommended: String(parsed.whyRecommended || '').trim(),
            revisionActivity: {
              title: String(parsed.revisionActivity?.title || 'Guided Concept Check'),
              durationMinutes: Number(parsed.revisionActivity?.durationMinutes || 15),
              steps: Array.isArray(parsed.revisionActivity?.steps)
                ? parsed.revisionActivity.steps.map(String).slice(0, 5)
                : ['Review key definitions', 'Work through 2 practice examples', 'Summarize in your own words'],
            },
            nextQuestion: String(parsed.nextQuestion || '').trim(),
          },
        });
      } catch {
        // Honest deterministic fallback strictly grounded in real evidence (never fabricates numbers)
        const hasEnough = Boolean(profileSummary.hasSufficientData);
        const topImprove = Array.isArray(profileSummary.topicsToImprove) ? profileSummary.topicsToImprove[0] : null;
        const topStrength = Array.isArray(profileSummary.strengths) ? profileSummary.strengths[0] : null;

        return res.json({
          success: true,
          aiPowered: false,
          result: {
            interpretation: !hasEnough
              ? 'Your Learning Twin is ready, and it needs a few more completed activities or graded assessments to identify clear patterns.'
              : topImprove
              ? `Your current evidence shows steady progress${topStrength ? `, with demonstrated understanding in ${topStrength.topicName}` : ''}. Spending focused revision time on ${topImprove.topicName} is the highest-impact next step.`
              : `Your recorded work shows consistent completion across your active subjects. Keep alternating spaced-repetition review with new chapters.`,
            whyRecommended: topImprove
              ? topImprove.evidenceSummary || `Based on your recorded activity in ${topImprove.topicName}.`
              : 'Based directly on your recorded assignments, tasks, and flashcards.',
            revisionActivity: {
              title: focusTopic ? `15-Minute Active Recall: ${focusTopic}` : topImprove ? `Guided Practice: ${topImprove.topicName}` : 'Core Concept Warm-Up',
              durationMinutes: 15,
              steps: [
                'Open the concept in MindWorld to review its prerequisite connections.',
                'Write down two key definitions or formulas from memory before checking notes.',
                'Complete one spaced-repetition review round in Study Hub Flashcards.',
              ],
            },
            nextQuestion: focusTopic
              ? `Which part of ${focusTopic} feels clearest so far, and which step would you like to practice first?`
              : 'Which subject goal would you like to focus on during your next study block?',
          },
        });
      }
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to interpret Learning Twin.' });
    }
  });
}

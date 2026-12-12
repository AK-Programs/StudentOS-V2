/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client service for Veylentra Learning Twin
 * Communicates with authenticated /api/learning-twin/* endpoints
 * and aggregates real authorized Study Hub evidence (tasks, flashcards, planner sessions)
 * without ever fabricating scores or exposing credentials in URLs.
 */

import type { Task, UserProfile } from '../types';
import { getClientAuthHeaders } from './authSession';
import { fetchSupabaseDecks, getCanonicalUserId, getStoredCards } from './flashcardStorage';
import { isCardDue } from './sm2Algorithm';
import { SyllabusTimetableService } from './syllabusTimetableService';

export interface LearningGoal {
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
  holoLabModuleId?: string;
  simulationId?: string;
}

export interface LearningTwinRouteTarget {
  tab: string;
  subTab?: string;
  holoLabModuleId?: string;
  simulationId?: string;
}

export interface LearningTwinRecommendation {
  id: string;
  title: string;
  subject: string;
  topic: string;
  category: 'prerequisite' | 'practice' | 'revision' | 'pending_activity' | 'hololab' | 'simulation';
  explanation: string;
  evidenceBasis: string;
  actionLabel: string;
  routeTarget: LearningTwinRouteTarget;
  priority: 'high' | 'medium' | 'normal';
}

export interface LearningTwinProfile {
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
      suggestedResources: Array<{ label: string; routeTarget: LearningTwinRouteTarget }>;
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
  goals: LearningGoal[];
  privacyTransparency: {
    dataSourcesUsed: string[];
    excludedData: string[];
    accessPolicySummary: string;
  };
  generatedAt: string;
}

export interface LearningTwinAIInterpretation {
  aiPowered: boolean;
  interpretation: string;
  whyRecommended: string;
  revisionActivity: {
    title: string;
    durationMinutes: number;
    steps: string[];
  };
  nextQuestion: string;
}

async function gatherAuthorizedStudyHubEvidence(currentUser: UserProfile, tasks: Task[] = []) {
  const canonicalId = getCanonicalUserId(currentUser?.uid || currentUser?.email);
  const [decks, sessions] = await Promise.all([
    fetchSupabaseDecks(canonicalId).catch(() => []),
    SyllabusTimetableService.getStudySessions(canonicalId).catch(() => []),
  ]);

  const storedCards = getStoredCards();
  const flashcardDecks = decks.map((deck) => {
    const deckCards = storedCards.filter((c) => c.deckId === deck.id);
    const dueCount = deckCards.filter((c) => isCardDue(c)).length;
    const cardCount = Math.max(deck.cardCount || 0, deckCards.length);
    const masteredCount = Math.max(0, cardCount - dueCount);
    return {
      id: deck.id,
      title: deck.title,
      subject: deck.subject || 'General Studies',
      cardCount,
      dueCount,
      masteredCount,
      lastReviewedAt: deck.updatedAt || deck.createdAt || new Date().toISOString(),
    };
  });

  return {
    tasks: tasks.slice(0, 40).map((t) => ({
      id: t.id,
      title: t.title,
      subject: (t as any).subject || 'General Studies',
      completed: Boolean(t.completed),
      dueDate: t.dueDate,
      updatedAt: (t as any).updatedAt || t.dueDate || new Date().toISOString(),
    })),
    flashcardDecks,
    studySessions: sessions.slice(0, 30).map((s) => ({
      id: s.id,
      subject: s.subject || 'General Studies',
      topic: s.topic || s.chapter || `${s.subject} Study Session`,
      status: s.status || 'pending',
      durationMinutes: s.durationMinutes || 30,
      date: s.scheduledDate || s.createdAt || new Date().toISOString(),
    })),
  };
}

export async function fetchLearningTwinProfile(params: {
  currentUser: UserProfile;
  tasks?: Task[];
  targetStudentId?: string;
}): Promise<{ ok: boolean; profile?: LearningTwinProfile; error?: string; status?: number }> {
  const { currentUser, tasks = [], targetStudentId } = params;
  const isSelf = !targetStudentId || targetStudentId === currentUser.uid;
  const clientEvidence = isSelf ? await gatherAuthorizedStudyHubEvidence(currentUser, tasks) : undefined;

  const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
  const resp = await fetch('/api/learning-twin/profile', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      studentId: targetStudentId || currentUser.uid,
      clientEvidence,
    }),
  });

  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.success) {
    return {
      ok: false,
      status: resp.status,
      error: data?.error || `Could not load Learning Twin (HTTP ${resp.status}).`,
    };
  }
  const profile = data.profile as LearningTwinProfile;
  return { ok: true, profile };
}

export async function createLearningGoal(input: {
  title: string;
  subject: string;
  chapter?: string;
  targetType: LearningGoal['targetType'];
  targetCount: number;
  dueDate?: string;
  notes?: string;
}): Promise<{ ok: boolean; goal?: LearningGoal; error?: string }> {
  const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
  const resp = await fetch('/api/learning-twin/goals', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.success) {
    return { ok: false, error: data?.error || 'Could not create learning goal.' };
  }
  return { ok: true, goal: data.goal };
}

export async function updateLearningGoal(
  goalId: string,
  patch: Partial<Pick<LearningGoal, 'title' | 'subject' | 'chapter' | 'currentCount' | 'targetCount' | 'status' | 'notes'>>
): Promise<{ ok: boolean; goal?: LearningGoal; error?: string }> {
  const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
  const resp = await fetch(`/api/learning-twin/goals/${encodeURIComponent(goalId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.success) {
    return { ok: false, error: data?.error || 'Could not update learning goal.' };
  }
  return { ok: true, goal: data.goal };
}

export async function deleteLearningGoal(goalId: string): Promise<{ ok: boolean; error?: string }> {
  const headers = await getClientAuthHeaders();
  const resp = await fetch(`/api/learning-twin/goals/${encodeURIComponent(goalId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok || !data?.success) {
    return { ok: false, error: data?.error || 'Could not remove learning goal.' };
  }
  return { ok: true };
}

export async function requestKreylisLearningInterpretation(
  profile: LearningTwinProfile,
  focusTopic?: string
): Promise<{ ok: boolean; data?: LearningTwinAIInterpretation; error?: string }> {
  const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
  const resp = await fetch('/api/learning-twin/ai-interpret', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      focusTopic,
      profileSummary: {
        hasSufficientData: profile.hasSufficientData,
        summary: profile.summary,
        subjects: profile.subjects.slice(0, 8),
        strengths: profile.strengths.slice(0, 5).map((s) => ({
          topicName: s.topicName,
          subject: s.subject,
          assessedAveragePct: s.assessedAveragePct,
          evidenceSummary: s.evidenceSummary,
        })),
        topicsToImprove: profile.topicsToImprove.slice(0, 5).map((t) => ({
          topicName: t.topicName,
          subject: t.subject,
          assessedAveragePct: t.assessedAveragePct,
          evidenceSummary: t.evidenceSummary,
        })),
        activeGoals: profile.goals.filter((g) => g.status === 'active').slice(0, 5),
      },
    }),
  });
  const payload = await resp.json().catch(() => null);
  if (!resp.ok || !payload?.success) {
    return { ok: false, error: payload?.error || 'Could not generate Kreylis interpretation.' };
  }
  return {
    ok: true,
    data: {
      aiPowered: Boolean(payload.aiPowered),
      ...payload.result,
    },
  };
}

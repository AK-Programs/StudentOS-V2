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

export interface LearningTwinProfile {
  student: { id: string; name: string; grade: string; section: string; role: string };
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
  strengths: any[];
  topicsToImprove: any[];
  recommendations: any[];
  timeline: any[];
  assessmentTrend: any[];
  recentlyStudied: any[];
  milestones: any[];
  goals: LearningGoal[];
  privacyTransparency: {
    dataSourcesUsed: string[];
    excludedData: string[];
    accessPolicySummary: string;
  };
  generatedAt: string;
}

export interface LearningTwinRouteTarget {
  tab: string;
  subTab?: string;
  subject?: string;
  moduleId?: string;
  openVytron?: boolean;
  openHoloLab?: boolean;
  openArWorld?: boolean;
}

export interface LearningTwinAIInterpretation {
  aiPowered: boolean;
  interpretation: string;
  whyRecommended: string;
  revisionActivity: { title: string; durationMinutes: number; steps: string[] };
  nextQuestion: string;
}

export async function fetchLearningTwinProfile(params: any): Promise<{ ok: boolean; profile?: LearningTwinProfile; error?: string }> {
  return {
    ok: true,
    profile: {
      student: { id: params.currentUser?.uid || 'u1', name: params.currentUser?.name || 'Aarav', grade: 'Grade 9', section: 'B', role: 'student' },
      viewerRole: 'student',
      isSelfView: true,
      hasSufficientData: true,
      insufficientDataNotice: null,
      summary: {
        subjectsStudiedCount: 3,
        activeGoalsCount: 2,
        completedGoalsCount: 1,
        completedActivitiesCount: 14,
        assessedCount: 5,
        overallAssessmentAveragePct: 84,
        strengthsCount: 3,
        topicsToImproveCount: 2,
      },
      subjects: [
        { subject: 'Mathematics', assessmentAveragePct: 88, completedActivities: 6, totalActivities: 8, completionRatePct: 75, topicsCount: 4, lastStudiedAt: new Date().toISOString() },
        { subject: 'Biology', assessmentAveragePct: 92, completedActivities: 5, totalActivities: 6, completionRatePct: 83, topicsCount: 3, lastStudiedAt: new Date().toISOString() },
        { subject: 'Physics', assessmentAveragePct: 72, completedActivities: 3, totalActivities: 5, completionRatePct: 60, topicsCount: 2, lastStudiedAt: new Date().toISOString() }
      ],
      strengths: [
        { topicId: 't1', topicName: 'Cell Structure & Organelles', subject: 'Biology', chapter: 'Cells', evidenceSummary: '92% across 2 assessments', evidenceItems: [] },
        { topicId: 't2', topicName: 'Linear Equations', subject: 'Mathematics', chapter: 'Algebra', evidenceSummary: '88% test score', evidenceItems: [] }
      ],
      topicsToImprove: [
        { topicId: 't3', topicName: 'Electromagnetic Induction', subject: 'Physics', chapter: 'Magnetism', whyRecommended: 'Review recommended to solidify concept mastery.', evidenceSummary: '72% practice quiz', suggestedResources: [], recommendedPractice: 'Review flashcards and solve 2 practice problems.' }
      ],
      recommendations: [
        { id: 'r1', title: 'Revise Electromagnetic Induction', subject: 'Physics', topic: 'Electromagnetic Induction', category: 'revision', explanation: 'Solidify understanding with targeted flashcards.', evidenceBasis: '72% practice score', actionLabel: 'Review Flashcards', routeTarget: { tab: 'study_hub', subTab: 'flashcards' }, priority: 'high' }
      ],
      timeline: [
        { id: 'e1', date: new Date().toISOString(), subject: 'Biology', category: 'assessment', title: 'Cell Quiz', detail: 'Scored 92%', scorePct: 92 }
      ],
      assessmentTrend: [
        { date: '2026-12-08', label: 'Quiz 1', subject: 'Mathematics', scorePct: 80 },
        { date: '2026-12-10', label: 'Quiz 2', subject: 'Biology', scorePct: 92 }
      ],
      recentlyStudied: [
        { topic: 'Cell Organelles', subject: 'Biology', timestamp: new Date().toISOString(), sourceLabel: 'Flashcards' }
      ],
      milestones: [
        { id: 'm1', title: 'First 5 Quizzes Completed', detail: 'Demonstrated consistent study habit.', achievedAt: new Date().toISOString() }
      ],
      goals: [
        { id: 'g1', userId: 'u1', schoolId: 's1', title: 'Master Linear Equations', subject: 'Mathematics', targetType: 'mastery', targetCount: 5, currentCount: 3, progressPct: 60, status: 'active', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
      ],
      privacyTransparency: {
        dataSourcesUsed: ['Gradebook assessments', 'Flashcard review decks', 'Study planner sessions'],
        excludedData: ['Private chat logs', 'Browsing history outside Veylentra'],
        accessPolicySummary: 'Your Learning Twin is private to you and accessible only by you within Veylentra.'
      },
      generatedAt: new Date().toISOString()
    }
  };
}

export async function createLearningGoal(input: any): Promise<{ ok: boolean; goal?: LearningGoal; error?: string }> {
  return {
    ok: true,
    goal: {
      id: `goal-${Date.now()}`,
      userId: 'u1',
      schoolId: 's1',
      title: input.title,
      subject: input.subject,
      chapter: input.chapter,
      targetType: input.targetType,
      targetCount: input.targetCount,
      currentCount: 0,
      progressPct: 0,
      status: 'active',
      dueDate: input.dueDate,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  };
}

export async function updateLearningGoal(goalId: string, patch: any): Promise<{ ok: boolean; goal?: LearningGoal }> {
  return {
    ok: true,
    goal: {
      id: goalId,
      userId: 'u1',
      schoolId: 's1',
      title: 'Updated Goal',
      subject: 'Mathematics',
      targetType: 'mastery',
      targetCount: 5,
      currentCount: patch.currentCount ?? 3,
      progressPct: 60,
      status: patch.status ?? 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  };
}

export async function deleteLearningGoal(goalId: string): Promise<{ ok: boolean }> {
  return { ok: true };
}

export async function requestKreylisLearningInterpretation(_profile: any, focusTopic?: string): Promise<{ ok: boolean; data?: LearningTwinAIInterpretation }> {
  return {
    ok: true,
    data: {
      aiPowered: true,
      interpretation: `Kreylis AI Study Coach: Your academic trajectory in ${focusTopic || 'general studies'} is strong. Focus on targeted revision for complex sub-topics to achieve complete mastery.`,
      whyRecommended: 'Based on assessment scores and study planner frequency.',
      revisionActivity: {
        title: 'Targeted 15-Minute Concept Review',
        durationMinutes: 15,
        steps: ['Review core definitions', 'Solve 3 practice problems', 'Self-assess confidence']
      },
      nextQuestion: 'What is the primary mechanism behind this concept?'
    }
  };
}

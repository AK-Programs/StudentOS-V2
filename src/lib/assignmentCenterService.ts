import { getClientAuthHeaders } from './authSession';

export type ProjectVisibility = 'private' | 'public' | 'targeted';

export interface EligibleMember {
  uid: string;
  name: string;
  email: string;
  role: string;
  grade: string;
  section: string;
  schoolId?: string;
}

export interface GroupProject {
  id: string;
  title: string;
  subject: string;
  grade: string;
  section: string;
  school_id?: string;
  brief: string;
  due_date: string | null;
  created_by: string;
  visibility?: ProjectVisibility;
  target_grades?: string[];
  target_sections?: string[];
  target_user_uids?: string[];
  member_uids: string[];
  members?: EligibleMember[];
  creatorProfile?: EligibleMember | null;
  invite_code: string;
  milestones: Array<{ id: string; title: string; done: boolean }>;
  status: 'open' | 'in_progress' | 'completed' | 'archived';
  created_at: string;
}

export interface CreateGroupProjectInput {
  title: string;
  subject: string;
  grade: string;
  section: string;
  brief: string;
  dueDate?: string | null;
  visibility?: ProjectVisibility;
  targetGrades?: string[];
  targetSections?: string[];
  targetUserUids?: string[];
  memberUids?: string[];
}

export interface NotebookPageInput {
  pageNumber: number;
  text: string;
  imageDataUrl?: string;
}

export interface NotebookAnalysisResult {
  summary: string;
  conceptsCovered: string[];
  gapsOrErrors: string[];
  suggestedCompletionPct: number;
  recommendedStatus: 'complete' | 'incomplete' | 'needs_review';
  feedback: string;
}

export interface NotebookRecord {
  id: string;
  student_id: string;
  student_name: string;
  subject: string;
  grade: string;
  section: string;
  topic: string;
  completion_pct: number;
  status: 'complete' | 'incomplete' | 'missing' | 'needs_review';
  recorded_by_name?: string;
  recorded_at: string;
  ai_analysis_json?: NotebookAnalysisResult;
  ocr_text?: string;
}

export interface NotebookReportsResponse {
  summary: {
    totalRecords: number;
    completeCount: number;
    incompleteCount: number;
    missingCount: number;
    needsReviewCount: number;
    avgCompletionPct: number;
  };
  subjectBreakdown: Array<{ subject: string; total: number; complete: number; avgCompletionPct: number }>;
  statusDistribution: Array<{ name: string; value: number }>;
  records: NotebookRecord[];
}

export interface SubmissionTrackerResponse {
  summary: {
    totalAssignments: number;
    totalAssignedPairs: number;
    submitted: number;
    pending: number;
    late: number;
    evaluated: number;
    notEvaluated: number;
  };
  trends: Array<{ date: string; submitted: number; pending: number; late: number; evaluated: number }>;
  assignments: Array<{
    assignmentId: string;
    title: string;
    subject: string;
    grade: string;
    section: string;
    dueDate: string;
    assignedStudents: number;
    submitted: number;
    pending: number;
    late: number;
    evaluated: number;
    notEvaluated: number;
  }>;
  recentSubmissions: any[];
}

export interface AssignmentDraftArtifact {
  id: string;
  owner_uid: string;
  feature: string;
  title: string;
  subject: string;
  grade: string;
  section: string;
  due_date: string | null;
  max_score: number;
  rubric: string;
  instructions: string;
  objectives: string[];
  questions_json: Array<{ prompt: string; marks: number }>;
  source_pages_json?: Array<{ pageNumber: number; text: string }>;
  content: string;
  status: 'draft' | 'published';
  published_homework_id?: string | null;
  updated_at?: string;
}

async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const authHeaders = await getClientAuthHeaders();
  if (!authHeaders.Authorization) {
    throw new Error('A verified school sign-in session is required. Sign in again and retry.');
  }
  const resp = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(options.headers || {}),
    },
  });
  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok || payload?.success === false) {
    throw new Error(payload?.error || `Request failed (${resp.status}).`);
  }
  return payload as T;
}

export async function fetchEligibleStudents(params?: {
  q?: string;
  grade?: string;
  section?: string;
}): Promise<EligibleMember[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set('q', params.q);
  if (params?.grade) qs.set('grade', params.grade);
  if (params?.section) qs.set('section', params.section);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const res = await apiFetch<{ students: EligibleMember[] }>(`/api/assignments/eligible-students${suffix}`);
  return Array.isArray(res.students) ? res.students : [];
}

export async function listGroupProjects(): Promise<GroupProject[]> {
  const res = await apiFetch<{ projects: GroupProject[] }>('/api/assignments/group-projects');
  return Array.isArray(res.projects) ? res.projects : [];
}

export async function createGroupProject(input: CreateGroupProjectInput): Promise<GroupProject> {
  const res = await apiFetch<{ project: GroupProject }>('/api/assignments/group-projects', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.project;
}

export async function joinGroupProject(inviteCode: string): Promise<GroupProject> {
  const code = inviteCode.trim().toUpperCase();
  if (!code) throw new Error('Enter the project invite code.');
  const res = await apiFetch<{ project: GroupProject }>('/api/assignments/group-projects/join', {
    method: 'POST',
    body: JSON.stringify({ inviteCode: code }),
  });
  return res.project;
}

export async function addGroupProjectMember(projectId: string, memberUid: string): Promise<GroupProject> {
  const res = await apiFetch<{ project: GroupProject }>(`/api/assignments/group-projects/${encodeURIComponent(projectId)}/members`, {
    method: 'POST',
    body: JSON.stringify({ memberUid }),
  });
  return res.project;
}

export async function removeGroupProjectMember(projectId: string, memberUid: string): Promise<GroupProject> {
  const res = await apiFetch<{ project: GroupProject }>(
    `/api/assignments/group-projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(memberUid)}`,
    { method: 'DELETE' }
  );
  return res.project;
}

export async function updateGroupProject(
  id: string,
  changes: Partial<{
    visibility: ProjectVisibility;
    targetGrades: string[];
    targetSections: string[];
    targetUserUids: string[];
    milestones: Array<{ id: string; title: string; done: boolean }>;
    status: string;
  }>
): Promise<GroupProject> {
  const res = await apiFetch<{ project: GroupProject }>(`/api/assignments/group-projects/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  });
  return res.project;
}

export async function runVisionOcr(params: {
  images: Array<{ name: string; mimeType: string; data: string }>;
  prompt?: string;
  modelOverride?: string;
}): Promise<{ text: string; providerUsed?: string; modelUsed?: string }> {
  return apiFetch('/api/ai/vision-ocr', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function analyzeNotebookPages(params: {
  pages: Array<{ pageNumber: number; text: string }>;
  subject: string;
  topic?: string;
  modelOverride?: string;
}): Promise<{ analysis: NotebookAnalysisResult; providerUsed?: string; modelUsed?: string }> {
  return apiFetch('/api/assignments/analyze-notebook', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function saveNotebookRecord(params: {
  studentId?: string;
  studentName?: string;
  subject: string;
  grade: string;
  section: string;
  topic: string;
  pages: Array<{ pageNumber: number; text: string }>;
  ocrText: string;
  aiAnalysis: NotebookAnalysisResult;
  completionPct: number;
  status: 'complete' | 'incomplete' | 'missing' | 'needs_review';
  providerUsed?: string;
  modelUsed?: string;
}): Promise<{ record: NotebookRecord }> {
  return apiFetch('/api/assignments/notebook-records', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchNotebookReports(filters?: {
  subject?: string;
  grade?: string;
  section?: string;
  status?: string;
}): Promise<NotebookReportsResponse> {
  const qs = new URLSearchParams();
  if (filters?.subject) qs.set('subject', filters.subject);
  if (filters?.grade) qs.set('grade', filters.grade);
  if (filters?.section) qs.set('section', filters.section);
  if (filters?.status) qs.set('status', filters.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/api/assignments/notebook-reports${suffix}`);
}

export async function fetchSubmissionTracker(filters?: {
  subject?: string;
  grade?: string;
  section?: string;
}): Promise<SubmissionTrackerResponse> {
  const qs = new URLSearchParams();
  if (filters?.subject) qs.set('subject', filters.subject);
  if (filters?.grade) qs.set('grade', filters.grade);
  if (filters?.section) qs.set('section', filters.section);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/api/assignments/submission-tracker${suffix}`);
}

export async function analyzeAssignmentQuality(params: {
  title: string;
  subject: string;
  grade: string;
  pages?: Array<{ pageNumber: number; text: string }>;
  text?: string;
}): Promise<{ report: any; rawText?: string; providerUsed?: string; modelUsed?: string }> {
  return apiFetch('/api/assignments/analyze-quality', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function listAssignmentDrafts(): Promise<AssignmentDraftArtifact[]> {
  const res = await apiFetch<{ artifacts: AssignmentDraftArtifact[] }>('/api/assignments/artifacts');
  return Array.isArray(res.artifacts) ? res.artifacts : [];
}

export async function saveAssignmentDraft(params: {
  feature?: string;
  title: string;
  subject: string;
  grade: string;
  section: string;
  dueDate?: string | null;
  maxScore?: number;
  rubric?: string;
  instructions?: string;
  objectives?: string[];
  questions?: Array<{ prompt: string; marks: number }>;
  sourcePages?: Array<{ pageNumber: number; text: string }>;
  content?: string;
}): Promise<AssignmentDraftArtifact> {
  const res = await apiFetch<{ artifact: AssignmentDraftArtifact }>('/api/assignments/artifacts', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.artifact;
}

export async function publishAssignmentDraft(
  artifactId: string,
  overrides?: { title?: string; subject?: string; grade?: string; section?: string; dueDate?: string; maxScore?: number }
): Promise<{ homeworkId: string; homework: any; artifact: AssignmentDraftArtifact }> {
  return apiFetch(`/api/assignments/artifacts/${encodeURIComponent(artifactId)}/publish`, {
    method: 'POST',
    body: JSON.stringify(overrides || {}),
  });
}

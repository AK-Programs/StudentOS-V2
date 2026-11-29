import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FilePlus2,
  FileSearch,
  Loader2,
  NotebookPen,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getClientAuthHeaders } from '../../lib/authSession';
import { extractStructuredDocumentPages } from '../../lib/documentExtractor';
import {
  addGroupProjectMember,
  analyzeAssignmentQuality,
  analyzeNotebookPages,
  AssignmentDraftArtifact,
  createGroupProject,
  EligibleMember,
  fetchEligibleStudents,
  fetchNotebookReports,
  fetchSubmissionTracker,
  GroupProject,
  joinGroupProject,
  listAssignmentDrafts,
  listGroupProjects,
  NotebookAnalysisResult,
  NotebookPageInput,
  NotebookReportsResponse,
  ProjectVisibility,
  publishAssignmentDraft,
  removeGroupProjectMember,
  runVisionOcr,
  saveAssignmentDraft,
  saveNotebookRecord,
  SubmissionTrackerResponse,
  updateGroupProject,
} from '../../lib/assignmentCenterService';

type FeatureTab = 'builder' | 'notebook' | 'quality' | 'reports' | 'submissions' | 'groups';
type Props = { currentUser?: any; effectiveRole?: string; showNotification?: (message: string) => void };

const STAFF_ROLES = ['teacher', 'faculty', 'head_teacher', 'coordinator', 'hod', 'admin', 'super_admin'];
const PIE_COLORS = ['#10b981', '#f59e0b', '#6366f1', '#f43f5e'];

export function AssignmentUpgradesPanel({ currentUser, effectiveRole, showNotification }: Props) {
  const role = String(effectiveRole || currentUser?.role || 'student').toLowerCase();
  const isStaff = STAFF_ROLES.includes(role);
  const currentUid = String(currentUser?.uid || currentUser?.id || '');

  const visibleTabs = useMemo<Array<{ id: FeatureTab; label: string; icon: React.ReactNode }>>(() => {
    const base: Array<{ id: FeatureTab; label: string; icon: React.ReactNode }> = [
      { id: 'notebook', label: 'Notebook Intelligence', icon: <NotebookPen className="w-3.5 h-3.5" /> },
      { id: 'reports', label: 'Notebook Reports', icon: <BarChart3 className="w-3.5 h-3.5" /> },
      { id: 'submissions', label: 'Submissions Tracker', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
      { id: 'groups', label: 'Group Projects', icon: <Users className="w-3.5 h-3.5" /> },
    ];
    if (isStaff) {
      return [
        { id: 'builder', label: 'AI Assignment Builder', icon: <FilePlus2 className="w-3.5 h-3.5" /> },
        { id: 'quality', label: 'Quality Analyzer', icon: <FileSearch className="w-3.5 h-3.5" /> },
        ...base,
      ];
    }
    return base;
  }, [isStaff]);

  const [active, setActive] = useState<FeatureTab>(isStaff ? 'builder' : 'groups');
  const [error, setError] = useState('');

  // Shared eligible members directory (for Group Projects & Notebook student assignment)
  const [eligibleStudents, setEligibleStudents] = useState<EligibleMember[]>([]);
  const [studentQuery, setStudentQuery] = useState('');

  // -------------------------------------------------------------------------
  // 4.1 GROUP PROJECTS STATE
  // -------------------------------------------------------------------------
  const [projects, setProjects] = useState<GroupProject[]>([]);
  const [groupBusy, setGroupBusy] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectSubject, setProjectSubject] = useState('Physics');
  const [projectGrade, setProjectGrade] = useState(currentUser?.grade || 'Grade 10');
  const [projectSection, setProjectSection] = useState(currentUser?.section || 'All Sections');
  const [projectBrief, setProjectBrief] = useState('');
  const [projectDueDate, setProjectDueDate] = useState('');
  const [projectVisibility, setProjectVisibility] = useState<ProjectVisibility>('private');
  const [selectedMemberUids, setSelectedMemberUids] = useState<string[]>([]);
  const [targetGradesText, setTargetGradesText] = useState('');
  const [targetSectionsText, setTargetSectionsText] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [addMemberSelection, setAddMemberSelection] = useState<Record<string, string>>({});

  // -------------------------------------------------------------------------
  // 4.2 NOTEBOOK INTELLIGENCE STATE
  // -------------------------------------------------------------------------
  const [nbSubject, setNbSubject] = useState('Physics');
  const [nbTopic, setNbTopic] = useState('');
  const [nbGrade, setNbGrade] = useState(currentUser?.grade || 'Grade 10');
  const [nbSection, setNbSection] = useState(currentUser?.section || 'Astra');
  const [nbStudentId, setNbStudentId] = useState(currentUid);
  const [nbStudentName, setNbStudentName] = useState(currentUser?.name || '');
  const [nbPages, setNbPages] = useState<NotebookPageInput[]>([]);
  const [nbOcrBusy, setNbOcrBusy] = useState(false);
  const [nbAnalyzeBusy, setNbAnalyzeBusy] = useState(false);
  const [nbSaveBusy, setNbSaveBusy] = useState(false);
  const [nbAnalysis, setNbAnalysis] = useState<NotebookAnalysisResult | null>(null);
  const [nbMeta, setNbMeta] = useState<{ providerUsed?: string; modelUsed?: string }>({});
  const [nbCompletionPct, setNbCompletionPct] = useState<number>(80);
  const [nbStatus, setNbStatus] = useState<'complete' | 'incomplete' | 'missing' | 'needs_review'>('needs_review');
  const nbFileRef = useRef<HTMLInputElement | null>(null);

  // -------------------------------------------------------------------------
  // 4.3 NOTEBOOK REPORTS STATE
  // -------------------------------------------------------------------------
  const [nbReports, setNbReports] = useState<NotebookReportsResponse | null>(null);
  const [nbReportBusy, setNbReportBusy] = useState(false);
  const [nrFilterSubject, setNrFilterSubject] = useState('');
  const [nrFilterGrade, setNrFilterGrade] = useState('');
  const [nrFilterStatus, setNrFilterStatus] = useState('');

  // -------------------------------------------------------------------------
  // 4.4 SUBMISSION TRACKER STATE
  // -------------------------------------------------------------------------
  const [trackerData, setTrackerData] = useState<SubmissionTrackerResponse | null>(null);
  const [trackerBusy, setTrackerBusy] = useState(false);
  const [trFilterSubject, setTrFilterSubject] = useState('');
  const [trFilterGrade, setTrFilterGrade] = useState('');

  // -------------------------------------------------------------------------
  // 4.5 QUALITY ANALYZER STATE
  // -------------------------------------------------------------------------
  const [qaTitle, setQaTitle] = useState('');
  const [qaSubject, setQaSubject] = useState('Physics');
  const [qaGrade, setQaGrade] = useState(currentUser?.grade || 'Grade 10');
  const [qaPages, setQaPages] = useState<Array<{ pageNumber: number; text: string }>>([]);
  const [qaFreeText, setQaFreeText] = useState('');
  const [qaBusy, setQaBusy] = useState(false);
  const [qaReport, setQaReport] = useState<any>(null);
  const qaFileRef = useRef<HTMLInputElement | null>(null);

  // -------------------------------------------------------------------------
  // 4.6 ASSIGNMENT BUILDER STATE (Always starts & saves strictly as Draft)
  // -------------------------------------------------------------------------
  const [bTitle, setBTitle] = useState('');
  const [bSubject, setBSubject] = useState('Physics');
  const [bGrade, setBGrade] = useState(currentUser?.grade || 'Grade 10');
  const [bSection, setBSection] = useState(currentUser?.section || 'All Sections');
  const [bDueDate, setBDueDate] = useState('');
  const [bMaxScore, setBMaxScore] = useState(100);
  const [bInstructions, setBInstructions] = useState('');
  const [bRubric, setBRubric] = useState('');
  const [bObjectivesText, setBObjectivesText] = useState('');
  const [bQuestions, setBQuestions] = useState<Array<{ prompt: string; marks: number }>>([
    { prompt: '', marks: 5 },
  ]);
  const [bSourcePages, setBSourcePages] = useState<Array<{ pageNumber: number; text: string }>>([]);
  const [bBusy, setBBusy] = useState(false);
  const [drafts, setDrafts] = useState<AssignmentDraftArtifact[]>([]);
  const bFileRef = useRef<HTMLInputElement | null>(null);

  // Load initial data relevant to tab
  const loadEligible = useCallback(async (q?: string) => {
    try {
      const students = await fetchEligibleStudents(q ? { q } : undefined);
      setEligibleStudents(students);
    } catch {
      // Soft failure handled on specific actions
    }
  }, []);

  const refreshProjects = useCallback(async () => {
    try {
      setProjects(await listGroupProjects());
    } catch (err: any) {
      setError(err?.message || 'Unable to load group projects.');
    }
  }, []);

  const refreshDrafts = useCallback(async () => {
    if (!isStaff) return;
    try {
      setDrafts(await listAssignmentDrafts());
    } catch {
      // Soft load
    }
  }, [isStaff]);

  const loadReports = useCallback(async () => {
    setNbReportBusy(true);
    setError('');
    try {
      const data = await fetchNotebookReports({
        subject: nrFilterSubject || undefined,
        grade: nrFilterGrade || undefined,
        status: nrFilterStatus || undefined,
      });
      setNbReports(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load notebook reports.');
    } finally {
      setNbReportBusy(false);
    }
  }, [nrFilterSubject, nrFilterGrade, nrFilterStatus]);

  const loadTracker = useCallback(async () => {
    setTrackerBusy(true);
    setError('');
    try {
      const data = await fetchSubmissionTracker({
        subject: trFilterSubject || undefined,
        grade: trFilterGrade || undefined,
      });
      setTrackerData(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to load submission tracker.');
    } finally {
      setTrackerBusy(false);
    }
  }, [trFilterSubject, trFilterGrade]);

  useEffect(() => {
    void refreshProjects();
    void loadEligible();
    void loadReports();
    void loadTracker();
    if (isStaff) {
      void refreshDrafts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaff]);

  // -------------------------------------------------------------------------
  // HANDLERS — 4.1 GROUP PROJECTS
  // -------------------------------------------------------------------------
  const handleCreateProject = async () => {
    setGroupBusy(true);
    setError('');
    try {
      const targetGrades = targetGradesText.split(',').map((s) => s.trim()).filter(Boolean);
      const targetSections = targetSectionsText.split(',').map((s) => s.trim()).filter(Boolean);
      const created = await createGroupProject({
        title: projectTitle,
        subject: projectSubject,
        grade: projectGrade,
        section: projectSection,
        brief: projectBrief,
        dueDate: projectDueDate || null,
        visibility: projectVisibility,
        targetGrades,
        targetSections,
        targetUserUids: projectVisibility === 'targeted' ? selectedMemberUids : [],
        memberUids: selectedMemberUids,
      });
      setProjects((prev) => [created, ...prev]);
      setProjectTitle('');
      setProjectBrief('');
      setProjectDueDate('');
      setSelectedMemberUids([]);
      setTargetGradesText('');
      setTargetSectionsText('');
      showNotification?.(`Group project created (${created.visibility}). Invite code: ${created.invite_code}`);
    } catch (err: any) {
      setError(err?.message || 'Could not create group project.');
    } finally {
      setGroupBusy(false);
    }
  };

  const handleJoinProject = async () => {
    setGroupBusy(true);
    setError('');
    try {
      const joined = await joinGroupProject(inviteCode);
      setProjects((prev) => [joined, ...prev.filter((p) => p.id !== joined.id)]);
      setInviteCode('');
      showNotification?.('Joined group project successfully.');
    } catch (err: any) {
      setError(err?.message || 'Could not join group project.');
    } finally {
      setGroupBusy(false);
    }
  };

  const handleAddMemberToProject = async (projectId: string) => {
    const memberUid = addMemberSelection[projectId];
    if (!memberUid) return;
    setGroupBusy(true);
    setError('');
    try {
      const updated = await addGroupProjectMember(projectId, memberUid);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setAddMemberSelection((prev) => ({ ...prev, [projectId]: '' }));
      showNotification?.('Member added to project.');
    } catch (err: any) {
      setError(err?.message || 'Could not add member.');
    } finally {
      setGroupBusy(false);
    }
  };

  const handleRemoveMemberFromProject = async (projectId: string, memberUid: string) => {
    setGroupBusy(true);
    setError('');
    try {
      const updated = await removeGroupProjectMember(projectId, memberUid);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showNotification?.('Member removed.');
    } catch (err: any) {
      setError(err?.message || 'Could not remove member.');
    } finally {
      setGroupBusy(false);
    }
  };

  const handleChangeVisibility = async (projectId: string, nextVis: ProjectVisibility) => {
    setGroupBusy(true);
    setError('');
    try {
      const updated = await updateGroupProject(projectId, { visibility: nextVis });
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showNotification?.(`Visibility updated to ${nextVis}.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to update visibility.');
    } finally {
      setGroupBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // HANDLERS — 4.2 NOTEBOOK INTELLIGENCE (Drag/Drop + OCR + Analyze + Save)
  // -------------------------------------------------------------------------
  const handleNotebookFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setNbOcrBusy(true);
    setError('');
    try {
      const nextPages: NotebookPageInput[] = [...nbPages];
      let pageCounter = nextPages.length;

      for (const file of Array.from(files).slice(0, 10)) {
        const extracted = await extractStructuredDocumentPages(file);
        if (extracted.error) {
          throw new Error(extracted.error);
        }
        for (const p of extracted.pages || []) {
          pageCounter += 1;
          let text = String(p?.text || '').trim();
          if (text.length < 25 && p?.imageDataUrl) {
            try {
              const ocrRes = await runVisionOcr({
                images: [{ name: `${file.name} Page ${p?.pageNumber || pageCounter}`, mimeType: 'image/jpeg', data: p.imageDataUrl }],
                prompt: `Transcribe handwritten and printed notes, equations, and diagram labels faithfully from ${file.name} (Page ${pageCounter}).`,
              });
              text = String(ocrRes?.text || '').trim();
              if (ocrRes?.providerUsed) {
                setNbMeta({ providerUsed: ocrRes.providerUsed, modelUsed: ocrRes.modelUsed });
              }
            } catch (ocrErr) {
              console.warn('OCR error on notebook page:', ocrErr);
            }
          }
          if (!text && !p?.imageDataUrl) {
            continue;
          }
          nextPages.push({ pageNumber: pageCounter, text, imageDataUrl: p?.imageDataUrl });
        }
      }
      setNbPages(nextPages);
    } catch (err: any) {
      setError(err?.message || 'Notebook extraction / OCR failed.');
    } finally {
      setNbOcrBusy(false);
      if (nbFileRef.current) nbFileRef.current.value = '';
    }
  };

  const handleAnalyzeNotebook = async () => {
    if (nbPages.length === 0) {
      setError('Upload notebook pages or add text first.');
      return;
    }
    setNbAnalyzeBusy(true);
    setError('');
    try {
      const res = await analyzeNotebookPages({
        pages: nbPages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
        subject: nbSubject,
        topic: nbTopic,
      });
      setNbAnalysis(res.analysis);
      setNbMeta({ providerUsed: res.providerUsed, modelUsed: res.modelUsed });
      if (typeof res.analysis?.suggestedCompletionPct === 'number') {
        setNbCompletionPct(res.analysis.suggestedCompletionPct);
      }
      if (res.analysis?.recommendedStatus) {
        setNbStatus(res.analysis.recommendedStatus);
      }
    } catch (err: any) {
      setError(err?.message || 'Notebook AI analysis failed.');
    } finally {
      setNbAnalyzeBusy(false);
    }
  };

  const handleSaveNotebookRecord = async () => {
    if (!nbAnalysis) {
      setError('Run Notebook Analysis before saving the record.');
      return;
    }
    setNbSaveBusy(true);
    setError('');
    try {
      const ocrCombined = nbPages.map((p) => `[Page ${p.pageNumber}]\n${String(p?.text || '')}`).join('\n\n');
      await saveNotebookRecord({
        studentId: isStaff ? nbStudentId : currentUid,
        studentName: isStaff ? nbStudentName || currentUser?.name || 'Student' : currentUser?.name || 'Student',
        subject: nbSubject,
        grade: nbGrade,
        section: nbSection,
        topic: nbTopic || 'Notebook Check',
        pages: nbPages.map((p) => ({ pageNumber: p.pageNumber, text: String(p?.text || '') })),
        ocrText: ocrCombined,
        aiAnalysis: nbAnalysis,
        completionPct: nbCompletionPct,
        status: nbStatus,
        providerUsed: nbMeta.providerUsed,
        modelUsed: nbMeta.modelUsed,
      });
      showNotification?.('Notebook analysis saved to database records.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save notebook record.');
    } finally {
      setNbSaveBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // HANDLERS — 4.5 QUALITY ANALYZER
  // -------------------------------------------------------------------------
  const handleQualityFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setQaBusy(true);
    setError('');
    try {
      const collected: Array<{ pageNumber: number; text: string }> = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const extracted = await extractStructuredDocumentPages(file);
        if (extracted.error) throw new Error(extracted.error);
        for (const p of extracted.pages || []) {
          let txt = String(p?.text || '').trim();
          if (txt.length < 25 && p?.imageDataUrl) {
            try {
              const ocr = await runVisionOcr({
                images: [{ name: `${file.name} Page ${p?.pageNumber || 1}`, mimeType: 'image/jpeg', data: p.imageDataUrl }],
                prompt: `Transcribe assignment questions, mark allocations, and instructions accurately from Page ${p?.pageNumber || 1}.`,
              });
              txt = String(ocr?.text || '').trim();
            } catch (ocrErr) {
              console.warn('OCR error on quality file page:', ocrErr);
            }
          }
          if (!txt && !p?.imageDataUrl) {
            continue;
          }
          collected.push({ pageNumber: p?.pageNumber || collected.length + 1, text: txt });
        }
      }
      setQaPages(collected);
      setQaFreeText(collected.map((p) => `[Page ${p.pageNumber}]\n${String(p?.text || '')}`).join('\n\n'));
    } catch (err: any) {
      setError(err?.message || 'Could not extract assignment file.');
    } finally {
      setQaBusy(false);
      if (qaFileRef.current) qaFileRef.current.value = '';
    }
  };

  const handleRunQualityAnalyzer = async () => {
    if (!qaFreeText.trim() && qaPages.length === 0) {
      setError('Upload a PDF/image or paste assignment content to analyze.');
      return;
    }
    setQaBusy(true);
    setError('');
    try {
      const res = await analyzeAssignmentQuality({
        title: qaTitle || 'Assignment Quality Audit',
        subject: qaSubject,
        grade: qaGrade,
        pages: qaPages.length > 0 ? qaPages : undefined,
        text: qaFreeText,
      });
      setQaReport(res.report);
    } catch (err: any) {
      setError(err?.message || 'Quality analysis failed.');
    } finally {
      setQaBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // HANDLERS — 4.6 ASSIGNMENT BUILDER (Draft -> Explicit Faculty Publish)
  // -------------------------------------------------------------------------
  const handleBuilderFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBBusy(true);
    setError('');
    try {
      const pages: Array<{ pageNumber: number; text: string }> = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const extracted = await extractStructuredDocumentPages(file);
        if (extracted.error) throw new Error(extracted.error);
        for (const p of extracted.pages || []) {
          let txt = String(p?.text || '').trim();
          if (txt.length < 25 && p?.imageDataUrl) {
            try {
              const ocr = await runVisionOcr({
                images: [{ name: `${file.name} Page ${p?.pageNumber || 1}`, mimeType: 'image/jpeg', data: p.imageDataUrl }],
              });
              txt = String(ocr?.text || '').trim();
            } catch (ocrErr) {
              console.warn('OCR error on builder file page:', ocrErr);
            }
          }
          if (!txt && !p?.imageDataUrl) {
            continue;
          }
          pages.push({ pageNumber: p?.pageNumber || pages.length + 1, text: txt });
        }
      }
      setBSourcePages(pages);
      if (!bInstructions.trim()) {
        setBInstructions(pages.map((p) => `[Page ${p.pageNumber}]\n${String(p?.text || '')}`).join('\n\n').slice(0, 4000));
      }
    } catch (err: any) {
      setError(err?.message || 'Failed extracting source document.');
    } finally {
      setBBusy(false);
      if (bFileRef.current) bFileRef.current.value = '';
    }
  };

  const handleGenerateDraftWithAI = async () => {
    if (!bTitle.trim()) {
      setError('Enter an assignment title before generating a draft.');
      return;
    }
    setBBusy(true);
    setError('');
    try {
      const authHeaders = await getClientAuthHeaders();
      if (!authHeaders.Authorization) throw new Error('Verified school session required.');
      const sourceContext = bSourcePages.map((p) => `[Page ${p.pageNumber}]\n${String(p?.text || '')}`).join('\n\n');
      const res = await fetch('/api/ai/orion-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          intent: 'draft_assignment',
          subject: bSubject,
          grade: bGrade,
          topic: `${bTitle}. Draft a structured assignment (NOT published) with clear instructions, 3 learning objectives, 3-5 graded questions with marks summing to ${bMaxScore}, and a concise grading rubric.`,
          contextData: sourceContext || bInstructions,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) {
        throw new Error(payload.error || 'AI draft generation failed.');
      }
      const generated = String(payload.text || '').trim();
      setBInstructions(generated);
      showNotification?.('Draft generated in editor. Review & save as draft before publishing.');
    } catch (err: any) {
      setError(err?.message || 'Could not generate AI assignment draft.');
    } finally {
      setBBusy(false);
    }
  };

  const handleSaveBuilderDraft = async () => {
    if (!bTitle.trim()) {
      setError('Assignment title is required.');
      return;
    }
    setBBusy(true);
    setError('');
    try {
      const objectives = bObjectivesText.split('\n').map((s) => s.trim()).filter(Boolean);
      const validQuestions = bQuestions.filter((q) => q.prompt.trim().length > 0);
      const savedArtifact = await saveAssignmentDraft({
        feature: 'assignment_builder',
        title: bTitle,
        subject: bSubject,
        grade: bGrade,
        section: bSection,
        dueDate: bDueDate || null,
        maxScore: bMaxScore,
        rubric: bRubric,
        instructions: bInstructions,
        objectives,
        questions: validQuestions,
        sourcePages: bSourcePages,
        content: bInstructions,
      });
      setDrafts((prev) => [savedArtifact, ...prev]);
      showNotification?.('Saved strictly as Draft (hidden from students until published).');
    } catch (err: any) {
      setError(err?.message || 'Failed to save draft.');
    } finally {
      setBBusy(false);
    }
  };

  const handlePublishDraft = async (artifact: AssignmentDraftArtifact) => {
    setBBusy(true);
    setError('');
    try {
      const res = await publishAssignmentDraft(artifact.id);
      setDrafts((prev) => prev.map((d) => (d.id === artifact.id ? res.artifact : d)));
      window.dispatchEvent(new CustomEvent('studentos-db-update', { detail: { table: 'homework', action: 'INSERT', timestamp: Date.now() } }));
      showNotification?.(`Published "${artifact.title}" to students (${artifact.grade}).`);
    } catch (err: any) {
      setError(err?.message || 'Failed to publish assignment.');
    } finally {
      setBBusy(false);
    }
  };

  const filteredDirectory = useMemo(() => {
    const q = studentQuery.toLowerCase().trim();
    return eligibleStudents.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.grade.toLowerCase().includes(q)
    );
  }, [eligibleStudents, studentQuery]);

  return (
    <section className="rounded-2xl border border-white/10 bg-slate-950/85 p-4 sm:p-5 space-y-5">
      {/* Header & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <BookOpenCheck className="w-4 h-4 text-indigo-400" />
            <span>Assignment &amp; Academic Analytics Suite</span>
          </h3>
          <p className="text-xs text-slate-400">
            {isStaff
              ? 'Draft & publish assignments, analyze quality & notebooks, track live submissions, and manage group projects.'
              : 'Collaborate on authorized group projects, upload handwritten notebooks for OCR review, and track submissions.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActive(tab.id);
                setError('');
                if (typeof document !== 'undefined') {
                  document.getElementById(`assignment-tool-${tab.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                active === tab.id ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-white/10'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4.1 GROUP PROJECTS                                                    */}
      {/* ===================================================================== */}
      <div id="assignment-tool-groups" className="space-y-4 pt-2 border-t border-white/10">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-400" />
          <span>Group Projects</span>
        </h4>
        <div className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Create Group Project (Staff & Students — scoped by school & visibility) */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-white">Create Group Project</h4>
                <span className="text-[11px] text-slate-400 capitalize">Visibility: {projectVisibility}</span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="Project title"
                  className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                />
                <input
                  value={projectSubject}
                  onChange={(e) => setProjectSubject(e.target.value)}
                  placeholder="Subject (e.g. Physics)"
                  className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  value={projectGrade}
                  onChange={(e) => setProjectGrade(e.target.value)}
                  placeholder="Grade"
                  className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                />
                <input
                  value={projectSection}
                  onChange={(e) => setProjectSection(e.target.value)}
                  placeholder="Section"
                  className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                />
                <input
                  type="date"
                  value={projectDueDate}
                  onChange={(e) => setProjectDueDate(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-400">Project Visibility</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['private', 'public', 'targeted'] as ProjectVisibility[]).map((vis) => (
                    <button
                      key={vis}
                      type="button"
                      onClick={() => setProjectVisibility(vis)}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-semibold capitalize cursor-pointer ${
                        projectVisibility === vis
                          ? 'bg-indigo-600/25 border-indigo-400 text-white'
                          : 'bg-slate-950 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {vis}
                    </button>
                  ))}
                </div>
              </div>

              {projectVisibility === 'targeted' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={targetGradesText}
                    onChange={(e) => setTargetGradesText(e.target.value)}
                    placeholder="Target grades (comma-separated, e.g. Grade 10, Grade 11)"
                    className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={targetSectionsText}
                    onChange={(e) => setTargetSectionsText(e.target.value)}
                    placeholder="Target sections (e.g. Astra, Solara)"
                    className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
              )}

              <textarea
                value={projectBrief}
                onChange={(e) => setProjectBrief(e.target.value)}
                placeholder="Project brief, expected milestones & submission guidelines..."
                className="w-full min-h-[76px] rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />

              {/* Authorized Student Picker */}
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Add Initial Members ({selectedMemberUids.length} selected)
                  </span>
                  <input
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Search students..."
                    className="rounded-lg bg-slate-900 border border-white/10 px-2.5 py-1 text-[11px] text-white w-44"
                  />
                </div>
                <div className="max-h-32 overflow-y-auto grid gap-1 sm:grid-cols-2">
                  {filteredDirectory.slice(0, 24).map((st) => {
                    const checked = selectedMemberUids.includes(st.uid);
                    return (
                      <label
                        key={st.uid}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1 text-[11px] cursor-pointer ${
                          checked ? 'border-indigo-500/50 bg-indigo-950/40 text-white' : 'border-white/5 text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedMemberUids((prev) =>
                              prev.includes(st.uid) ? prev.filter((id) => id !== st.uid) : [...prev, st.uid]
                            )
                          }
                          className="accent-indigo-500"
                        />
                        <span className="truncate flex-1">{st.name}</span>
                        <span className="text-[10px] text-slate-500">{st.grade}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={groupBusy || !projectTitle.trim()}
                onClick={() => void handleCreateProject()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {groupBusy ? 'Creating...' : 'Create Group Project'}
              </button>
            </div>

            {/* Join with Invite Code */}
            <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-white">Join via Invite Code</h4>
                <p className="text-xs text-slate-400">
                  Enter an invite code shared by your teacher or project creator. Membership is checked against your school &amp; cohort on the server.
                </p>
                <input
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="e.g. VEY-A9K2M1"
                  className="w-full rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs uppercase tracking-wider text-white font-mono"
                />
                <button
                  type="button"
                  disabled={groupBusy || !inviteCode.trim()}
                  onClick={() => void handleJoinProject()}
                  className="px-4 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {groupBusy ? 'Joining...' : 'Join Group Project'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => void refreshProjects()}
                className="self-start text-xs text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh projects list</span>
              </button>
            </div>
          </div>

          {/* Visible Projects */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-white">Authorized Group Projects ({projects.length})</h4>
            {projects.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
                No group projects visible to your account yet.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {projects.map((proj) => {
                  const canManage = isStaff || proj.created_by === currentUid;
                  const membersList = proj.members || [];
                  const availableToAdd = eligibleStudents.filter((s) => !proj.member_uids.includes(s.uid));
                  return (
                    <article key={proj.id} className="rounded-2xl border border-white/10 bg-slate-900/75 p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h5 className="text-sm font-bold text-white">{proj.title}</h5>
                          <p className="text-[11px] text-slate-400">
                            {proj.subject} · {proj.grade} · {proj.section}
                          </p>
                        </div>
                        <span className="text-[10px] uppercase font-bold px-2 py-1 rounded-lg bg-slate-800 text-indigo-300 border border-white/10">
                          {proj.visibility || 'private'}
                        </span>
                      </div>

                      {proj.brief && <p className="text-xs text-slate-300 whitespace-pre-wrap">{proj.brief}</p>}

                      {/* Members roster */}
                      <div className="space-y-1.5 pt-2 border-t border-white/5">
                        <p className="text-[11px] font-semibold text-slate-400">
                          Members ({membersList.length || proj.member_uids.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {membersList.map((m) => (
                            <div
                              key={m.uid}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                            >
                              <span>{m.name}</span>
                              <span className="text-[10px] text-slate-500">({m.grade || m.role})</span>
                              {(canManage || m.uid === currentUid) && m.uid !== proj.created_by && (
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveMemberFromProject(proj.id, m.uid)}
                                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                                  title="Remove member"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Owner/Staff Management Controls */}
                      {canManage && (
                        <div className="space-y-2 pt-2 border-t border-white/5">
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={addMemberSelection[proj.id] || ''}
                              onChange={(e) => setAddMemberSelection((prev) => ({ ...prev, [proj.id]: e.target.value }))}
                              className="flex-1 min-w-[140px] rounded-lg bg-slate-950 border border-white/10 px-2 py-1.5 text-[11px] text-white"
                            >
                              <option value="">Select member to add...</option>
                              {availableToAdd.map((s) => (
                                <option key={s.uid} value={s.uid}>
                                  {s.name} ({s.grade})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!addMemberSelection[proj.id] || groupBusy}
                              onClick={() => void handleAddMemberToProject(proj.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600/25 hover:bg-indigo-600/40 text-[11px] font-semibold text-indigo-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>Add</span>
                            </button>

                            <select
                              value={proj.visibility || 'private'}
                              onChange={(e) => void handleChangeVisibility(proj.id, e.target.value as ProjectVisibility)}
                              className="rounded-lg bg-slate-950 border border-white/10 px-2 py-1.5 text-[11px] text-slate-200"
                              title="Change project visibility"
                            >
                              <option value="private">Private</option>
                              <option value="public">Public (Cohort)</option>
                              <option value="targeted">Targeted</option>
                            </select>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>Due: {proj.due_date || 'Flexible'}</span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(proj.invite_code);
                                showNotification?.(`Copied invite code ${proj.invite_code}`);
                              }}
                              className="font-mono text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{proj.invite_code}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4.2 NOTEBOOK INTELLIGENCE                                             */}
      {/* ===================================================================== */}
      <div id="assignment-tool-notebook" className="space-y-4 pt-4 border-t border-white/10">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <NotebookPen className="w-4 h-4 text-indigo-400" />
          <span>Notebook Intelligence</span>
        </h4>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <h4 className="text-sm font-semibold text-white">1. Upload Multi-Page Notebook Scans &amp; Vision OCR</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={nbSubject}
                onChange={(e) => setNbSubject(e.target.value)}
                placeholder="Subject"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
              <input
                value={nbTopic}
                onChange={(e) => setNbTopic(e.target.value)}
                placeholder="Topic / Chapter"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            {isStaff && (
              <div className="grid gap-2 sm:grid-cols-3">
                <select
                  value={nbStudentId}
                  onChange={(e) => {
                    const st = eligibleStudents.find((s) => s.uid === e.target.value);
                    setNbStudentId(e.target.value);
                    if (st) {
                      setNbStudentName(st.name);
                      setNbGrade(st.grade || nbGrade);
                      setNbSection(st.section || nbSection);
                    }
                  }}
                  className="rounded-xl bg-slate-950 border border-white/10 px-2.5 py-2 text-xs text-white"
                >
                  <option value={currentUid}>{currentUser?.name || 'Myself'}</option>
                  {eligibleStudents.map((st) => (
                    <option key={st.uid} value={st.uid}>
                      {st.name} ({st.grade})
                    </option>
                  ))}
                </select>
                <input
                  value={nbGrade}
                  onChange={(e) => setNbGrade(e.target.value)}
                  placeholder="Grade"
                  className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                />
                <input
                  value={nbSection}
                  onChange={(e) => setNbSection(e.target.value)}
                  placeholder="Section"
                  className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void handleNotebookFiles(e.dataTransfer.files);
              }}
              onClick={() => nbFileRef.current?.click()}
              className="rounded-xl border border-dashed border-indigo-500/40 bg-slate-950/70 p-4 text-center cursor-pointer hover:bg-slate-950"
            >
              <input
                ref={nbFileRef}
                type="file"
                multiple
                accept="image/*,.pdf,.txt,.docx"
                className="hidden"
                onChange={(e) => void handleNotebookFiles(e.target.files)}
              />
              {nbOcrBusy ? (
                <div className="flex items-center justify-center gap-2 text-xs text-indigo-300">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Running multi-page Vision OCR...</span>
                </div>
              ) : (
                <div className="space-y-1">
                  <Upload className="w-5 h-5 text-indigo-400 mx-auto" />
                  <p className="text-xs font-semibold text-white">Drop notebook photos or PDF pages</p>
                  <p className="text-[11px] text-slate-500">Handwritten diagrams, equations &amp; notes transcribed page-by-page</p>
                </div>
              )}
            </div>

            {/* Editable extracted pages */}
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {nbPages.map((p, idx) => (
                <div key={`nb-p-${idx}`} className="rounded-xl border border-white/10 bg-slate-950 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-indigo-300 font-semibold">
                    <span>Page {p.pageNumber}</span>
                    <button
                      type="button"
                      onClick={() => setNbPages((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    value={p.text}
                    onChange={(e) =>
                      setNbPages((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item))
                      )
                    }
                    rows={3}
                    className="w-full rounded-lg bg-slate-900 border border-white/10 p-2 text-xs text-slate-100"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setNbPages((prev) => [...prev, { pageNumber: prev.length + 1, text: '' }])
                }
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                + Add Manual Page
              </button>
              <button
                type="button"
                disabled={nbAnalyzeBusy || nbOcrBusy || nbPages.length === 0}
                onClick={() => void handleAnalyzeNotebook()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                {nbAnalyzeBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Analyze Notebook</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <h4 className="text-sm font-semibold text-white">2. Structured Analysis &amp; Save to Notebook Records</h4>
            {!nbAnalysis ? (
              <div className="py-16 text-center text-xs text-slate-400">
                Upload notebook pages, review/edit the extracted OCR transcript on the left, then click Analyze Notebook.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-slate-950 p-3 space-y-1.5">
                  <p className="font-semibold text-indigo-300">Summary</p>
                  <p className="text-slate-200 leading-relaxed">{nbAnalysis.summary}</p>
                </div>
                {nbAnalysis.conceptsCovered?.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-slate-950 p-3 space-y-1">
                    <p className="font-semibold text-emerald-300">Concepts Covered</p>
                    <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
                      {nbAnalysis.conceptsCovered.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {nbAnalysis.gapsOrErrors?.length > 0 && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-950/20 p-3 space-y-1">
                    <p className="font-semibold text-amber-300">Gaps / Items to Review</p>
                    <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
                      {nbAnalysis.gapsOrErrors.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-slate-300">{nbAnalysis.feedback}</p>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Completion %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={nbCompletionPct}
                      onChange={(e) => setNbCompletionPct(Number(e.target.value) || 0)}
                      className="w-full rounded-lg bg-slate-950 border border-white/10 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Status</label>
                    <select
                      value={nbStatus}
                      onChange={(e) => setNbStatus(e.target.value as any)}
                      className="w-full rounded-lg bg-slate-950 border border-white/10 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="complete">Complete</option>
                      <option value="incomplete">Incomplete</option>
                      <option value="needs_review">Needs Review</option>
                      <option value="missing">Missing</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={nbSaveBusy}
                  onClick={() => void handleSaveNotebookRecord()}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {nbSaveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Save to Notebook Records</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4.3 NOTEBOOK REPORTS (Real Database + Recharts)                       */}
      {/* ===================================================================== */}
      <div id="assignment-tool-reports" className="space-y-4 pt-4 border-t border-white/10">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-indigo-400" />
          <span>Notebook Reports</span>
        </h4>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={nrFilterSubject}
              onChange={(e) => setNrFilterSubject(e.target.value)}
              placeholder="Filter subject..."
              className="rounded-xl bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white"
            />
            <input
              value={nrFilterGrade}
              onChange={(e) => setNrFilterGrade(e.target.value)}
              placeholder="Filter grade..."
              className="rounded-xl bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white"
            />
            <select
              value={nrFilterStatus}
              onChange={(e) => setNrFilterStatus(e.target.value)}
              className="rounded-xl bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white"
            >
              <option value="">All Statuses</option>
              <option value="complete">Complete</option>
              <option value="incomplete">Incomplete</option>
              <option value="needs_review">Needs Review</option>
              <option value="missing">Missing</option>
            </select>
            <button
              type="button"
              onClick={() => void loadReports()}
              disabled={nbReportBusy}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
            >
              {nbReportBusy ? 'Refreshing...' : 'Apply Filters'}
            </button>
          </div>

          {nbReports && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
                  <p className="text-[11px] text-slate-400">Total Records</p>
                  <p className="text-xl font-bold text-white tabular-nums">{nbReports.summary.totalRecords}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
                  <p className="text-[11px] text-slate-400">Avg Completion</p>
                  <p className="text-xl font-bold text-indigo-300 tabular-nums">{nbReports.summary.avgCompletionPct}%</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
                  <p className="text-[11px] text-slate-400">Complete</p>
                  <p className="text-xl font-bold text-emerald-400 tabular-nums">{nbReports.summary.completeCount}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
                  <p className="text-[11px] text-slate-400">Needs Attention</p>
                  <p className="text-xl font-bold text-amber-400 tabular-nums">
                    {nbReports.summary.incompleteCount + nbReports.summary.missingCount + nbReports.summary.needsReviewCount}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 h-64">
                  <p className="text-xs font-semibold text-white mb-2">Average Completion by Subject (%)</p>
                  <ResponsiveContainer width="100%" height="88%">
                    <BarChart data={nbReports.subjectBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="subject" stroke="#94a3b8" fontSize={11} />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: 12 }} />
                      <Bar dataKey="avgCompletionPct" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 h-64">
                  <p className="text-xs font-semibold text-white mb-2">Notebook Status Breakdown</p>
                  <ResponsiveContainer width="100%" height="88%">
                    <PieChart>
                      <Pie
                        data={nbReports.statusDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={72}
                        label
                      >
                        {nbReports.statusDistribution.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/70">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-slate-400">
                    <tr>
                      <th className="p-3">Student</th>
                      <th className="p-3">Subject</th>
                      <th className="p-3">Cohort</th>
                      <th className="p-3">Topic</th>
                      <th className="p-3">Completion</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {nbReports.records.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-slate-500">
                          No persisted notebook records match the current filters yet.
                        </td>
                      </tr>
                    ) : (
                      nbReports.records.map((rec) => (
                        <tr key={rec.id}>
                          <td className="p-3 font-medium text-white">{rec.student_name}</td>
                          <td className="p-3">{rec.subject}</td>
                          <td className="p-3 text-slate-400">
                            {rec.grade} · {rec.section}
                          </td>
                          <td className="p-3 text-slate-300">{rec.topic || '—'}</td>
                          <td className="p-3 tabular-nums font-semibold">{rec.completion_pct}%</td>
                          <td className="p-3 capitalize">{rec.status.replace('_', ' ')}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4.4 SUBMISSIONS TRACKER (Real Homework & Submissions DB + Recharts)   */}
      {/* ===================================================================== */}
      <div id="assignment-tool-submissions" className="space-y-4 pt-4 border-t border-white/10">
        <h4 className="text-sm font-bold text-white flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-indigo-400" />
          <span>Submissions Tracker</span>
        </h4>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={trFilterSubject}
              onChange={(e) => setTrFilterSubject(e.target.value)}
              placeholder="Filter subject..."
              className="rounded-xl bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white"
            />
            <input
              value={trFilterGrade}
              onChange={(e) => setTrFilterGrade(e.target.value)}
              placeholder="Filter grade..."
              className="rounded-xl bg-slate-900 border border-white/10 px-3 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => void loadTracker()}
              disabled={trackerBusy}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white cursor-pointer"
            >
              {trackerBusy ? 'Loading...' : 'Refresh Tracker'}
            </button>
          </div>

          {trackerData && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                {[
                  { label: 'Assignments', val: trackerData.summary.totalAssignments, color: 'text-white' },
                  { label: 'Submitted', val: trackerData.summary.submitted, color: 'text-emerald-400' },
                  { label: 'Pending', val: trackerData.summary.pending, color: 'text-amber-400' },
                  { label: 'Late', val: trackerData.summary.late, color: 'text-rose-400' },
                  { label: 'Evaluated', val: trackerData.summary.evaluated, color: 'text-indigo-300' },
                  { label: 'Not Evaluated', val: trackerData.summary.notEvaluated, color: 'text-slate-300' },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
                    <p className="text-[11px] text-slate-400">{kpi.label}</p>
                    <p className={`text-lg font-bold tabular-nums ${kpi.color}`}>{kpi.val}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 h-64">
                <p className="text-xs font-semibold text-white mb-2">Submission Progress by Due Date</p>
                <ResponsiveContainer width="100%" height="88%">
                  <AreaChart data={trackerData.trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: 12 }} />
                    <Area type="monotone" dataKey="submitted" stroke="#10b981" fill="#10b98133" />
                    <Area type="monotone" dataKey="pending" stroke="#f59e0b" fill="#f59e0b33" />
                    <Area type="monotone" dataKey="late" stroke="#f43f5e" fill="#f43f5e33" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/70">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-slate-400">
                    <tr>
                      <th className="p-3">Assignment</th>
                      <th className="p-3">Subject</th>
                      <th className="p-3">Cohort</th>
                      <th className="p-3">Due</th>
                      <th className="p-3">Submitted</th>
                      <th className="p-3">Pending</th>
                      <th className="p-3">Late</th>
                      <th className="p-3">Evaluated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-200">
                    {trackerData.assignments.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-slate-500">
                          No published assignments found for this filter.
                        </td>
                      </tr>
                    ) : (
                      trackerData.assignments.map((row) => (
                        <tr key={row.assignmentId}>
                          <td className="p-3 font-medium text-white">{row.title}</td>
                          <td className="p-3">{row.subject}</td>
                          <td className="p-3 text-slate-400">
                            {row.grade} · {row.section}
                          </td>
                          <td className="p-3 text-slate-400">{row.dueDate}</td>
                          <td className="p-3 text-emerald-400 tabular-nums">{row.submitted}</td>
                          <td className="p-3 text-amber-400 tabular-nums">{row.pending}</td>
                          <td className="p-3 text-rose-400 tabular-nums">{row.late}</td>
                          <td className="p-3 text-indigo-300 tabular-nums">{row.evaluated}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 4.5 QUALITY ANALYZER (Staff Only — PDF/Image OCR + Citations)         */}
      {/* ===================================================================== */}
      {isStaff && (
        <div id="assignment-tool-quality" className="space-y-4 pt-4 border-t border-white/10">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <FileSearch className="w-4 h-4 text-indigo-400" />
            <span>Quality Analyzer</span>
          </h4>
          <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <h4 className="text-sm font-semibold text-white">1. Upload or Edit Draft Assessment</h4>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                value={qaTitle}
                onChange={(e) => setQaTitle(e.target.value)}
                placeholder="Assessment title"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
              <input
                value={qaSubject}
                onChange={(e) => setQaSubject(e.target.value)}
                placeholder="Subject"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
              <input
                value={qaGrade}
                onChange={(e) => setQaGrade(e.target.value)}
                placeholder="Grade"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void handleQualityFiles(e.dataTransfer.files);
              }}
              onClick={() => qaFileRef.current?.click()}
              className="rounded-xl border border-dashed border-indigo-500/40 bg-slate-950/70 p-3.5 text-center cursor-pointer hover:bg-slate-950"
            >
              <input
                ref={qaFileRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,image/*"
                className="hidden"
                onChange={(e) => void handleQualityFiles(e.target.files)}
              />
              <p className="text-xs font-semibold text-slate-200">Drop PDF / Question Paper / Image for OCR</p>
            </div>

            <textarea
              value={qaFreeText}
              onChange={(e) => setQaFreeText(e.target.value)}
              rows={9}
              placeholder="Extracted text appears here (editable)..."
              className="w-full rounded-xl bg-slate-950 border border-white/10 p-3 text-xs text-slate-100 font-mono"
            />

            <button
              type="button"
              disabled={qaBusy}
              onClick={() => void handleRunQualityAnalyzer()}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {qaBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSearch className="w-3.5 h-3.5" />}
              <span>Run Quality Audit</span>
            </button>
          </div>

          <div className="lg:col-span-6 space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <h4 className="text-sm font-semibold text-white">2. Structured Quality Report</h4>
            {!qaReport ? (
              <div className="py-16 text-center text-xs text-slate-400">
                Upload an assignment draft or paste questions, then run Quality Audit to inspect clarity, duplicates, and alignment.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                {typeof qaReport.overallScore === 'number' && (
                  <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3 flex items-center justify-between">
                    <span className="font-semibold text-white">Overall Assessment Quality Score</span>
                    <span className="text-lg font-bold text-indigo-300 tabular-nums">{qaReport.overallScore}/100</span>
                  </div>
                )}
                {qaReport.dimensions && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {Object.entries(qaReport.dimensions).map(([k, v]: [string, any]) => (
                      <div key={k} className="rounded-xl border border-white/10 bg-slate-950 p-2.5 space-y-1">
                        <div className="flex items-center justify-between font-semibold text-slate-200 capitalize">
                          <span>{k.replace(/([A-Z])/g, ' $1')}</span>
                          <span className="text-indigo-300">{v?.score}/100</span>
                        </div>
                        <p className="text-[11px] text-slate-400">{v?.notes}</p>
                      </div>
                    ))}
                  </div>
                )}
                {Array.isArray(qaReport.ambiguousPhrasing) && qaReport.ambiguousPhrasing.length > 0 && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-950/20 p-3 space-y-1.5">
                    <p className="font-semibold text-amber-300">Ambiguous Phrasing</p>
                    {qaReport.ambiguousPhrasing.map((item: any, idx: number) => (
                      <p key={idx} className="text-slate-300">
                        <span className="font-mono text-amber-300">[Page {item.pageNumber || 1}]</span> &ldquo;{item.quote}&rdquo; — {item.suggestion}
                      </p>
                    ))}
                  </div>
                )}
                {Array.isArray(qaReport.recommendations) && qaReport.recommendations.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-slate-950 p-3 space-y-1">
                    <p className="font-semibold text-emerald-300">Actionable Recommendations</p>
                    <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
                      {qaReport.recommendations.map((r: string, i: number) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4.6 AI ASSIGNMENT BUILDER (Draft -> Explicit Faculty Publish)         */}
      {/* ===================================================================== */}
      {isStaff && (
        <div id="assignment-tool-builder" className="space-y-4 pt-4 border-t border-white/10">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <FilePlus2 className="w-4 h-4 text-indigo-400" />
            <span>AI Assignment Builder</span>
          </h4>
          <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-white">Assignment Draft Studio</h4>
              <span className="text-[11px] text-amber-300 font-semibold">Saved as Draft until Published</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="Assignment title"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
              <input
                value={bSubject}
                onChange={(e) => setBSubject(e.target.value)}
                placeholder="Subject"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-4">
              <input
                value={bGrade}
                onChange={(e) => setBGrade(e.target.value)}
                placeholder="Grade"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
              <input
                value={bSection}
                onChange={(e) => setBSection(e.target.value)}
                placeholder="Section"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
              <input
                type="date"
                value={bDueDate}
                onChange={(e) => setBDueDate(e.target.value)}
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                value={bMaxScore}
                onChange={(e) => setBMaxScore(Number(e.target.value) || 100)}
                placeholder="Max Marks"
                className="rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void handleBuilderFiles(e.dataTransfer.files);
              }}
              onClick={() => bFileRef.current?.click()}
              className="rounded-xl border border-dashed border-indigo-500/40 bg-slate-950/70 p-3 text-center cursor-pointer hover:bg-slate-950"
            >
              <input
                ref={bFileRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,image/*"
                className="hidden"
                onChange={(e) => void handleBuilderFiles(e.target.files)}
              />
              <p className="text-xs text-slate-300">
                Optional: Drop syllabus / worksheet PDF or image ({bSourcePages.length} page(s) loaded)
              </p>
            </div>

            <textarea
              value={bInstructions}
              onChange={(e) => setBInstructions(e.target.value)}
              rows={5}
              placeholder="Assignment instructions, questions, or AI-generated draft..."
              className="w-full rounded-xl bg-slate-950 border border-white/10 p-3 text-xs text-white"
            />

            <div className="grid gap-2 sm:grid-cols-2">
              <textarea
                value={bObjectivesText}
                onChange={(e) => setBObjectivesText(e.target.value)}
                rows={3}
                placeholder="Learning objectives (one per line)"
                className="rounded-xl bg-slate-950 border border-white/10 p-2.5 text-xs text-white"
              />
              <textarea
                value={bRubric}
                onChange={(e) => setBRubric(e.target.value)}
                rows={3}
                placeholder="Grading rubric & submission format"
                className="rounded-xl bg-slate-950 border border-white/10 p-2.5 text-xs text-white"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">Questions &amp; Marks</span>
                <button
                  type="button"
                  onClick={() => setBQuestions((prev) => [...prev, { prompt: '', marks: 5 }])}
                  className="text-[11px] text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add question</span>
                </button>
              </div>
              {bQuestions.map((q, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    value={q.prompt}
                    onChange={(e) =>
                      setBQuestions((prev) =>
                        prev.map((item, idx) => (idx === i ? { ...item, prompt: e.target.value } : item))
                      )
                    }
                    placeholder={`Question ${i + 1}`}
                    className="flex-1 rounded-lg bg-slate-950 border border-white/10 px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="number"
                    value={q.marks}
                    onChange={(e) =>
                      setBQuestions((prev) =>
                        prev.map((item, idx) => (idx === i ? { ...item, marks: Number(e.target.value) || 0 } : item))
                      )
                    }
                    className="w-20 rounded-lg bg-slate-950 border border-white/10 px-2 py-1.5 text-xs text-white"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={bBusy}
                onClick={() => void handleGenerateDraftWithAI()}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {bBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-indigo-300" />}
                <span>AI Draft into Editor</span>
              </button>
              <button
                type="button"
                disabled={bBusy || !bTitle.trim()}
                onClick={() => void handleSaveBuilderDraft()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <span>Save as Draft</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-white">Saved Drafts &amp; Published ({drafts.length})</h4>
              <button
                type="button"
                onClick={() => void refreshDrafts()}
                className="text-xs text-indigo-300 hover:text-indigo-200 cursor-pointer"
              >
                Refresh
              </button>
            </div>
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {drafts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
                  No assignment drafts saved yet. Saved drafts remain hidden from students until you click Publish.
                </p>
              ) : (
                drafts.map((d) => (
                  <article key={d.id} className="rounded-xl border border-white/10 bg-slate-950/80 p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h5 className="text-xs font-bold text-white">{d.title}</h5>
                        <p className="text-[11px] text-slate-400">
                          {d.subject} · {d.grade} · {d.section}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                          d.status === 'published'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {d.status || 'draft'}
                      </span>
                    </div>
                    {d.status !== 'published' ? (
                      <button
                        type="button"
                        disabled={bBusy}
                        onClick={() => void handlePublishDraft(d)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3 h-3" />
                        <span>Publish to Students</span>
                      </button>
                    ) : (
                      <p className="text-[11px] text-emerald-400">
                        Live to {d.grade} students ({d.published_homework_id})
                      </p>
                    )}
                  </article>
                ))
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-rose-300 flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </section>
  );
}

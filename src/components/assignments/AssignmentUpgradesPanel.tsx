import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { createGroupProject, GroupProject, joinGroupProject, listGroupProjects, saveAssignmentArtifact } from '../../lib/assignmentCenterService';

const FEATURES = [
  { id: 'builder', label: 'AI Assignment Builder', intent: 'draft_assignment' },
  { id: 'notebook', label: 'Notebook Intelligence', intent: 'summarize_class_insights' },
  { id: 'quality', label: 'Quality Analyzer', intent: 'draft_assessment_outline' },
  { id: 'reports', label: 'Notebook Reports', intent: 'summarize_class_insights' },
  { id: 'submissions', label: 'Submissions Tracker', intent: 'summarize_submission_progress' }
] as const;
type Feature = typeof FEATURES[number]['id'] | 'groups';
type Props = { currentUser?: any; effectiveRole?: string; showNotification?: (message: string) => void };
const STAFF = ['teacher', 'coordinator', 'hod', 'admin', 'super_admin'];

export function AssignmentUpgradesPanel({ currentUser, effectiveRole, showNotification }: Props) {
  const role = String(effectiveRole || currentUser?.role || 'student').toLowerCase();
  const isStaff = STAFF.includes(role);
  const [active, setActive] = useState<Feature>(isStaff ? 'builder' : 'groups');
  const [subject, setSubject] = useState('Physics');
  const [topic, setTopic] = useState('');
  const [grade, setGrade] = useState(currentUser?.grade || 'Grade 10');
  const [section, setSection] = useState(currentUser?.section || 'All Sections');
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [projects, setProjects] = useState<GroupProject[]>([]);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectBrief, setProjectBrief] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [groupBusy, setGroupBusy] = useState(false);

  const visibleFeatures = useMemo(() => isStaff ? [...FEATURES, { id: 'groups' as const, label: 'Group Projects' }] : [{ id: 'groups' as const, label: 'Group Projects' }], [isStaff]);
  const refreshProjects = useCallback(async () => {
    try { setProjects(await listGroupProjects()); } catch (err: any) { setError(err?.message || 'Unable to load group projects.'); }
  }, []);
  useEffect(() => { void refreshProjects(); }, [refreshProjects]);

  const run = async () => {
    if (!isStaff) { setError('This AI workflow is available to authorized faculty only.'); return; }
    if (!topic.trim() && active !== 'notebook' && active !== 'quality' && active !== 'reports' && active !== 'submissions') { setError('Enter a topic first.'); return; }
    if (['notebook', 'quality', 'reports', 'submissions'].includes(active) && !notes.trim()) { setError('Provide the source notes or metrics for this analysis.'); return; }
    setBusy(true); setError(''); setResult(''); setSaved(false);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Your authenticated school session is required. Sign in again and retry.');
      const feature = FEATURES.find((item) => item.id === active);
      if (!feature) throw new Error('Select a faculty workflow.');
      const prompts: Record<typeof feature.id, string> = {
        builder: `Draft an assignment for ${grade} ${subject} on ${topic}. Include objectives, question/tasks, marks, rubric and submission instructions. Clearly label this a draft for faculty review.`,
        notebook: `Analyze the supplied notebook content for ${grade} ${subject}. Identify topics actually covered, gaps visible in the supplied text and actionable improvements. Topic: ${topic || 'Notebook review'}. Do not invent student performance.`,
        quality: `Review this assessment for clarity, alignment, difficulty, coverage and mark balance. Provide a revised outline and identify ambiguities. Topic: ${topic || 'Assessment quality review'}. Do not publish.`,
        reports: `Create a notebook completion report for ${grade} ${subject} based only on the supplied notes. Topic: ${topic || 'Notebook completion'}. Separate observed facts from recommendations.`,
        submissions: `Summarize submission tracking for ${subject} / ${topic || 'current assignment'}. Use only the supplied counts and metrics. Do not invent student names or statuses.`
      };
      const response = await fetch('/api/ai/orion-assist', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ intent: feature.intent, subject, grade, topic: prompts[feature.id], contextData: notes.slice(0, 4000) })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) throw new Error(payload.error || `AI request failed (${response.status})`);
      setResult(String(payload.text || 'No draft was returned.'));
    } catch (err: any) { setError(err?.message || 'AI workflow failed.'); }
    finally { setBusy(false); }
  };

  const saveDraft = async () => {
    if (!result.trim()) return;
    setBusy(true); setError('');
    try {
      await saveAssignmentArtifact({ feature: active, title: topic.trim() || FEATURES.find((f) => f.id === active)?.label || 'Assignment draft', content: result });
      setSaved(true); showNotification?.('Draft saved privately to your Assignment Center.');
    } catch (err: any) { setError(err?.message || 'Could not save this draft.'); }
    finally { setBusy(false); }
  };

  const handleCreateProject = async () => {
    setGroupBusy(true); setError('');
    try {
      const created = await createGroupProject({ title: projectTitle, subject, grade, section, brief: projectBrief, due_date: dueDate || null });
      setProjects((current) => [created, ...current]); setProjectTitle(''); setProjectBrief(''); setDueDate('');
      showNotification?.(`Group project created. Invite code: ${created.invite_code}`);
    } catch (err: any) { setError(err?.message || 'Could not create project.'); }
    finally { setGroupBusy(false); }
  };
  const handleJoinProject = async () => {
    setGroupBusy(true); setError('');
    try {
      const joined = await joinGroupProject(inviteCode);
      setProjects((current) => [joined, ...current.filter((project) => project.id !== joined.id)]);
      setInviteCode(''); showNotification?.('You joined the group project.');
    } catch (err: any) { setError(err?.message || 'Could not join project.'); }
    finally { setGroupBusy(false); }
  };

  return <section className="rounded-2xl border border-white/10 bg-slate-950/80 p-4 sm:p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-bold text-white">Assignment Center Upgrades</h3><p className="text-[11px] text-slate-400">{isStaff ? 'Faculty drafting and class collaboration tools.' : 'Join and collaborate on projects assigned to your class.'}</p></div><span className="text-[10px] rounded-full px-2 py-1 border border-white/10 text-slate-400">{isStaff ? 'Faculty workspace' : 'Student workspace'}</span></div>
    <div className="flex flex-wrap gap-2">{visibleFeatures.map((feature) => <button key={feature.id} type="button" onClick={() => { setActive(feature.id); setResult(''); setError(''); }} className={`px-3 py-2 rounded-xl text-xs font-semibold ${active === feature.id ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}>{feature.label}</button>)}</div>

    {active === 'groups' ? <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-2">
        {isStaff && <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
          <h4 className="text-sm font-semibold text-white">Create a group project</h4>
          <input value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} placeholder="Project title" className="w-full rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-sm text-white" />
          <div className="grid grid-cols-2 gap-2"><input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Grade" className="min-w-0 rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-sm text-white" /><input value={section} onChange={(e) => setSection(e.target.value)} placeholder="Section" className="min-w-0 rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-sm text-white" /></div>
          <textarea value={projectBrief} onChange={(e) => setProjectBrief(e.target.value)} placeholder="Project brief, expected deliverables and group instructions" className="w-full min-h-[90px] rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-sm text-white" />
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-sm text-white" />
          <button type="button" disabled={groupBusy || !projectTitle.trim() || !projectBrief.trim()} onClick={handleCreateProject} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50">{groupBusy ? 'Creating…' : 'Create project'}</button>
        </div>}
        <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
          <h4 className="text-sm font-semibold text-white">Join with an invite code</h4>
          <p className="text-xs text-slate-400">Your class assignment and school account are checked by the database before you are added.</p>
          <input value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} maxLength={8} placeholder="8-character invite code" className="w-full rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-sm uppercase tracking-widest text-white" />
          <button type="button" disabled={groupBusy || inviteCode.trim().length !== 8} onClick={handleJoinProject} className="px-4 py-2 rounded-lg bg-cyan-700 text-white text-xs font-semibold disabled:opacity-50">{groupBusy ? 'Joining…' : 'Join project'}</button>
        </div>
      </div>
      <div className="space-y-2"><div className="flex items-center justify-between"><h4 className="text-sm font-semibold text-white">Available group projects</h4><button type="button" onClick={() => void refreshProjects()} className="text-xs text-indigo-300 hover:text-indigo-200">Refresh</button></div>
        {projects.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-slate-500">No projects are visible to your account yet.</p> : projects.map((project) => <article key={project.id} className="rounded-xl border border-white/10 bg-slate-900/70 p-4 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h5 className="text-sm font-bold text-white">{project.title}</h5><p className="text-[11px] text-slate-400">{project.subject} · {project.grade} · {project.section}</p></div><span className="text-[10px] rounded-full bg-white/5 px-2 py-1 text-slate-300">{project.status.replace('_', ' ')}</span></div>
          <p className="text-xs whitespace-pre-wrap text-slate-300">{project.brief}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2"><span className="text-[10px] text-slate-500">Due: {project.due_date || 'Not specified'} · {project.member_uids?.length || 0} member(s)</span>{isStaff && project.created_by === currentUser?.uid && <span className="font-mono text-[10px] text-cyan-300">Invite: {project.invite_code}</span>}</div>
        </article>)}
      </div>
    </div> : <>
      {isStaff && <>
        <div className="grid gap-2 sm:grid-cols-3"><input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-sm text-white" /><input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic / assignment" className="rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-sm text-white" /><input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="Grade" className="rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-sm text-white" /></div>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Paste the relevant notebook, assignment, or anonymized submission metrics. Do not include unnecessary sensitive student details." className="w-full min-h-[130px] rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-sm text-white" />
        <button type="button" onClick={run} disabled={busy} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold disabled:opacity-50">{busy ? 'Working…' : FEATURES.find((f) => f.id === active)?.label}</button>
        {result && <div className="rounded-xl border border-white/10 bg-slate-900 p-4 space-y-3"><pre className="whitespace-pre-wrap text-sm text-slate-100 font-sans">{result}</pre><button type="button" onClick={saveDraft} disabled={busy || saved} className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs disabled:opacity-50">{saved ? 'Saved privately' : 'Save draft to my workspace'}</button></div>}
      </>}
    </>}
    {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
  </section>;
}

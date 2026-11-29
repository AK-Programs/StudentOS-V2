import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';

type MaterialItem = {
  id?: string; title?: string; subject?: string; category?: string;
  description?: string; content?: string; code?: string; fileName?: string;
};
type Props = {
  currentUser?: { uid?: string; email?: string; name?: string; role?: string };
  materials?: MaterialItem[];
};

async function callOrion(intent: string, topic: string, contextData: string, currentUser?: Props['currentUser']) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Your authenticated school session is required. Sign in again and retry.');
  const response = await fetch('/api/ai/orion-assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      intent, subject: 'Material Hub', grade: 'Visible resources', topic,
      contextData: `Authenticated member: ${currentUser?.name || 'Member'}. Material context is user-visible content only.\n${contextData}`
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) throw new Error(payload.error || `Request failed (${response.status})`);
  return String(payload.text || 'No response was returned.');
}

export function MaterialIntelligencePanel({ currentUser, materials = [] }: Props) {
  const [question, setQuestion] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [answer, setAnswer] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [busy, setBusy] = useState<'ask' | 'recommend' | ''>('');
  const [error, setError] = useState('');
  const resourceContext = useMemo(() => materials.slice(0, 12).map((item, index) => {
    const content = [item.description, item.content, item.code].filter(Boolean).join('\n').slice(0, 1800);
    return `Resource ${index + 1}: ${item.title || item.fileName || 'Untitled'}\nSubject: ${item.subject || 'Unspecified'}\nCategory: ${item.category || 'Resource'}\nVisible description/content: ${content || '[No indexed text available]'}`;
  }).join('\n\n'), [materials]);
  const titles = materials.map((item) => item.title || item.fileName).filter(Boolean).slice(0, 24).join(', ') || 'No resources currently visible';

  const ask = async () => {
    if (!question.trim()) return;
    setBusy('ask'); setError(''); setAnswer('');
    try {
      setAnswer(await callOrion('student_explain', `Answer this question using only the visible Material Hub resources. State clearly when the resources do not contain enough information. Do not invent citations or file contents.\nQuestion: ${question}`, resourceContext, currentUser));
    } catch (err: any) { setError(err?.message || 'Unable to query Material Hub.'); }
    finally { setBusy(''); }
  };
  const recommend = async () => {
    if (!subject.trim() || !topic.trim()) { setError('Enter both a subject and a topic.'); return; }
    setBusy('recommend'); setError(''); setRecommendations('');
    try {
      setRecommendations(await callOrion('student_study', `Suggest a short study path for ${subject}: ${topic}. Separate resources already present in the hub from additional resource TYPES to look for. Do not invent URLs, file titles, or claim suggested resources already exist.`, `Visible Material Hub titles: ${titles}`, currentUser));
    } catch (err: any) { setError(err?.message || 'Unable to generate recommendations.'); }
    finally { setBusy(''); }
  };

  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="text-base font-bold text-white">Material Intelligence</h3><p className="text-xs text-slate-400">Ask about indexed text in resources you can already see, or build a study path.</p></div>
      <span className="text-[10px] rounded-full px-2.5 py-1 border border-indigo-500/30 bg-indigo-500/10 text-indigo-300">{materials.length} visible resources</span>
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4 space-y-3">
        <h4 className="text-sm font-semibold text-white">Ask your materials</h4>
        <textarea value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a question about your visible notes or resources…" className="w-full min-h-[100px] rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-sm text-white" />
        <button type="button" onClick={ask} disabled={!!busy || !question.trim()} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold">{busy === 'ask' ? 'Checking resources…' : 'Ask Material Hub'}</button>
        {answer && <div className="whitespace-pre-wrap rounded-xl bg-slate-900/80 border border-white/5 p-3 text-sm text-slate-100">{answer}</div>}
      </div>
      <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4 space-y-3">
        <h4 className="text-sm font-semibold text-white">Study resource recommendations</h4>
        <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Subject" className="w-full rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-sm text-white" />
        <input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder="Topic or chapter" className="w-full rounded-xl bg-slate-900 border border-white/10 px-3 py-2 text-sm text-white" />
        <button type="button" onClick={recommend} disabled={!!busy} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-semibold">{busy === 'recommend' ? 'Building study path…' : 'Recommend resources'}</button>
        {recommendations && <div className="whitespace-pre-wrap rounded-xl bg-slate-900/80 border border-white/5 p-3 text-sm text-slate-100">{recommendations}</div>}
      </div>
    </div>
    {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    <p className="text-[10px] leading-relaxed text-slate-500">Answers use the titles and text already indexed in Material Hub. Original files are not silently uploaded to the AI service, and recommendations are not automatically published.</p>
  </section>;
}

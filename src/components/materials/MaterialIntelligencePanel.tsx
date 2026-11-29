import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import { getClientAuthToken } from '../../lib/authSession';
import { extractStructuredDocumentPages, StructuredDocumentResult } from '../../lib/documentExtractor';

type MaterialItem = {
  id?: string;
  title?: string;
  subject?: string;
  category?: string;
  type?: string;
  fileUrl?: string;
  description?: string;
  content?: string;
  code?: string;
  fileName?: string;
  classGrade?: string;
  classSection?: string;
  verified?: boolean;
};

type Props = {
  currentUser?: { uid?: string; email?: string; name?: string; role?: string; grade?: string; section?: string };
  materials?: MaterialItem[];
};

interface Citation {
  materialId: string;
  title: string;
  pageNumber: number;
  excerpt: string;
}

interface QATurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  followUps?: string[];
  modelUsed?: string;
  providerUsed?: string;
  pagesAnalyzed?: number;
}

interface UploadedExtractedDoc extends StructuredDocumentResult {
  localId: string;
  subject: string;
}

interface DBRecommendation {
  id: string;
  title: string;
  subject: string;
  type: string;
  grade: string;
  section: string;
  fileUrl?: string;
  verified: boolean;
  reason: string;
  score: number;
}

interface RecommendationSignals {
  grade: string;
  section: string;
  activeHomeworkCount: number;
  upcomingAssessmentsCount: number;
  authorizedLibrarySize: number;
}

export function MaterialIntelligencePanel({ currentUser, materials = [] }: Props) {
  const [activeFeature, setActiveFeature] = useState<'ask' | 'recommendations'>('ask');

  // Feature 1: Ask to Materials state
  const [selectedLibraryIds, setSelectedLibraryIds] = useState<string[]>([]);
  const [uploadedDocs, setUploadedDocs] = useState<UploadedExtractedDoc[]>([]);
  const [extractingFiles, setExtractingFiles] = useState(false);
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<QATurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState('');
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Feature 2: Materials Recommendations state
  const [recommendations, setRecommendations] = useState<DBRecommendation[]>([]);
  const [signals, setSignals] = useState<RecommendationSignals | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recError, setRecError] = useState('');
  const [previewUrl, setPreviewUrl] = useState<{ title: string; url: string } | null>(null);

  const toggleLibraryMaterial = (id: string) => {
    setSelectedLibraryIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setExtractingFiles(true);
    setAskError('');
    try {
      const results: UploadedExtractedDoc[] = [];
      for (const file of Array.from(files).slice(0, 6)) {
        const extracted = await extractStructuredDocumentPages(file);
        results.push({
          ...extracted,
          localId: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          subject: 'Uploaded Material',
        });
      }
      setUploadedDocs((prev) => [...prev, ...results]);
    } catch (err: any) {
      setAskError(err?.message || 'Failed extracting selected document(s).');
    } finally {
      setExtractingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const submitQuestion = async (overrideQuestion?: string) => {
    const qText = String(overrideQuestion ?? question).trim();
    if (!qText || asking) return;
    if (selectedLibraryIds.length === 0 && uploadedDocs.length === 0) {
      setAskError('Select at least one Material Hub resource or upload PDF/image/document files first.');
      return;
    }

    setAsking(true);
    setAskError('');
    setActiveCitation(null);
    if (!overrideQuestion) setQuestion('');

    const userTurn: QATurn = { id: `u_${Date.now()}`, role: 'user', content: qText };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);

    try {
      const token = await getClientAuthToken();
      if (!token) {
        throw new Error('Your authenticated school sign-in session is required. Sign in again and retry.');
      }

      const selectedLibMaterials = materials.filter((m) => m.id && selectedLibraryIds.includes(m.id));
      const extractedMaterialsPayload = [
        ...selectedLibMaterials.map((m) => ({
          id: m.id,
          title: m.title || m.fileName || 'Library Material',
          subject: m.subject || 'General',
          pages: [m.description, m.content, m.code].filter(Boolean).join('\n').trim()
            ? [{ pageNumber: 1, text: [m.description, m.content, m.code].filter(Boolean).join('\n').trim() }]
            : [],
        })),
        ...uploadedDocs.map((doc) => ({
          id: doc.localId,
          title: doc.fileName,
          subject: doc.subject,
          error: doc.error,
          pages: doc.pages,
        })),
      ];

      const historyPayload = turns.slice(-6).map((t) => ({ role: t.role, content: t.content }));

      const resp = await fetch('/api/materials/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question: qText,
          materialIds: selectedLibraryIds,
          extractedMaterials: extractedMaterialsPayload,
          history: historyPayload,
        }),
      });

      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.success) {
        throw new Error(payload.error || `Material query failed (${resp.status}).`);
      }

      const assistantTurn: QATurn = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: String(payload.answer || 'No grounded answer returned.'),
        citations: Array.isArray(payload.citations) ? payload.citations : [],
        followUps: Array.isArray(payload.followUps) ? payload.followUps : [],
        modelUsed: payload.modelUsed,
        providerUsed: payload.providerUsed,
        pagesAnalyzed: payload.pagesAnalyzed,
      };
      setTurns([...nextTurns, assistantTurn]);
    } catch (err: any) {
      setAskError(err?.message || 'Unable to answer from selected materials.');
    } finally {
      setAsking(false);
    }
  };

  const fetchRecommendations = useCallback(async () => {
    setLoadingRecs(true);
    setRecError('');
    try {
      const token = await getClientAuthToken();
      if (!token) {
        throw new Error('Sign in with your school account to compute personalized Material Hub recommendations.');
      }
      const resp = await fetch('/api/materials/recommendations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ limit: 8 }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.success) {
        throw new Error(payload.error || `Failed to load recommendations (${resp.status}).`);
      }
      setRecommendations(Array.isArray(payload.recommendations) ? payload.recommendations : []);
      setSignals(payload.signals || null);
    } catch (err: any) {
      setRecError(err?.message || 'Unable to load material recommendations.');
    } finally {
      setLoadingRecs(false);
    }
  }, []);

  useEffect(() => {
    if (activeFeature === 'recommendations' && recommendations.length === 0 && !loadingRecs) {
      void fetchRecommendations();
    }
  }, [activeFeature, recommendations.length, loadingRecs, fetchRecommendations]);

  const totalSelectedCount = selectedLibraryIds.length + uploadedDocs.length;
  const totalUploadedPages = useMemo(
    () => uploadedDocs.reduce((sum, d) => sum + (d.pages?.length || 0), 0),
    [uploadedDocs]
  );

  const openRecommendedMaterial = (rec: DBRecommendation) => {
    const matchedLocal = materials.find((m) => m.id === rec.id);
    const resolvedUrl = rec.fileUrl || matchedLocal?.fileUrl;
    if (resolvedUrl && (resolvedUrl.startsWith('http://') || resolvedUrl.startsWith('https://') || resolvedUrl.startsWith('data:'))) {
      setPreviewUrl({ title: rec.title, url: resolvedUrl });
      return;
    }
    setRecError(`"${rec.title}" (${rec.subject}) is indexed in your Material Hub list above with no external preview URL attached.`);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span>Material Hub Intelligence</span>
          </h3>
          <p className="text-xs text-slate-400">
            Grounded multi-document Q&amp;A with page citations, and database-backed study recommendations.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900 border border-white/10 p-1">
          <button
            type="button"
            onClick={() => setActiveFeature('ask')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeFeature === 'ask' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" />
            <span>Ask to Materials</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveFeature('recommendations')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeFeature === 'recommendations' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Materials Recommendations</span>
          </button>
        </div>
      </div>

      {activeFeature === 'ask' ? (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left Source Selection & Multi-File Uploader */}
          <div className="lg:col-span-5 space-y-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">1. Select or Upload Sources</span>
              <span className="text-[11px] text-slate-400">{totalSelectedCount} selected</span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void handleFilesSelected(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl border border-dashed border-indigo-500/40 bg-slate-950/60 hover:bg-slate-950 p-3.5 text-center cursor-pointer transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.txt,.md,.csv,image/*"
                className="hidden"
                onChange={(e) => void handleFilesSelected(e.target.files)}
              />
              {extractingFiles ? (
                <div className="flex items-center justify-center gap-2 text-xs text-indigo-300 py-1">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Extracting pages &amp; preparing Vision OCR...</span>
                </div>
              ) : (
                <div className="space-y-1">
                  <Upload className="w-4 h-4 text-indigo-400 mx-auto" />
                  <p className="text-xs font-semibold text-slate-200">Drop PDFs, scanned notes, DOCX, PPTX, or images</p>
                  <p className="text-[11px] text-slate-500">Multi-file · Multi-page [Page N] extraction &amp; Vision OCR</p>
                </div>
              )}
            </div>

            {uploadedDocs.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400">
                  Uploaded Files ({uploadedDocs.length} · {totalUploadedPages} page{totalUploadedPages === 1 ? '' : 's'})
                </p>
                {uploadedDocs.map((doc) => (
                  <div
                    key={doc.localId}
                    className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                      doc.error ? 'border-rose-500/40 bg-rose-950/30' : 'border-white/10 bg-slate-950/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-100 truncate">{doc.fileName}</p>
                      {doc.error ? (
                        <p className="text-[11px] text-rose-300">{doc.error}</p>
                      ) : (
                        <p className="text-[11px] text-slate-400">
                          {doc.pages.length} page{doc.pages.length === 1 ? '' : 's'} extracted
                          {doc.needsOcrCount > 0 ? ` · ${doc.needsOcrCount} scanned OCR page(s)` : ''}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadedDocs((prev) => prev.filter((item) => item.localId !== doc.localId))}
                      className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                      aria-label={`Remove ${doc.fileName}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-400">
                Authorized Library ({materials.length})
              </p>
              <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                {materials.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No authorized library materials found for your cohort.</p>
                ) : (
                  materials.map((mat) => {
                    const id = String(mat.id || '');
                    const checked = selectedLibraryIds.includes(id);
                    return (
                      <label
                        key={id || mat.title}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                          checked ? 'border-indigo-500/50 bg-indigo-950/30 text-white' : 'border-white/10 bg-slate-950/40 text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => id && toggleLibraryMaterial(id)}
                          className="accent-indigo-500"
                        />
                        <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="truncate flex-1 font-medium">{mat.title || mat.fileName || 'Untitled'}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{mat.subject || 'General'}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right Multi-Turn Grounded Q&A Thread */}
          <div className="lg:col-span-7 flex flex-col rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-3 min-h-[340px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">2. Grounded Q&amp;A &amp; Page Citations</span>
              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTurns([]);
                    setActiveCitation(null);
                  }}
                  className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear thread
                </button>
              )}
            </div>

            <div className="flex-1 max-h-[380px] overflow-y-auto space-y-3 pr-1">
              {turns.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
                  <FileSearch className="w-6 h-6 text-indigo-400 mb-2" />
                  <p className="text-xs font-semibold text-slate-200">
                    Ask a question grounded strictly in your selected pages
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-md">
                    Every answer cites exact [Title · Page N] excerpts. Scanned PDFs and photos are transcribed via Vision OCR automatically.
                  </p>
                </div>
              ) : (
                turns.map((t) => (
                  <div
                    key={t.id}
                    className={`rounded-xl p-3 text-xs space-y-2 ${
                      t.role === 'user'
                        ? 'bg-indigo-600/20 border border-indigo-500/30 text-indigo-100 ml-8'
                        : 'bg-slate-950/90 border border-white/10 text-slate-100'
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{t.content}</div>

                    {t.role === 'assistant' && t.citations && t.citations.length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Citations</p>
                        <div className="flex flex-wrap gap-1.5">
                          {t.citations.map((cit, i) => (
                            <button
                              key={`${t.id}-cit-${i}`}
                              type="button"
                              onClick={() => setActiveCitation(cit)}
                              className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-indigo-950/60 border border-white/10 text-[11px] text-indigo-300 cursor-pointer"
                            >
                              {cit.title} · Page {cit.pageNumber}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {t.role === 'assistant' && t.followUps && t.followUps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {t.followUps.map((fq, idx) => (
                          <button
                            key={`${t.id}-fq-${idx}`}
                            type="button"
                            disabled={asking}
                            onClick={() => void submitQuestion(fq)}
                            className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
                          >
                            {fq}
                          </button>
                        ))}
                      </div>
                    )}

                    {t.role === 'assistant' && t.modelUsed && (
                      <p className="text-[10px] text-slate-500">
                        {t.pagesAnalyzed ? `${t.pagesAnalyzed} page(s) indexed · ` : ''}
                        {t.providerUsed} / {t.modelUsed}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            {activeCitation && (
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/30 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-indigo-300">
                    {activeCitation.title} — Page {activeCitation.pageNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveCitation(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-slate-200 italic">&ldquo;{activeCitation.excerpt || 'Referenced page section.'}&rdquo;</p>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQuestion();
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question about these materials (e.g., Summarize Theorem 2 from Page 3)..."
                className="flex-1 rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {asking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Ask</span>
              </button>
            </form>

            {askError && (
              <p role="alert" className="text-xs text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{askError}</span>
              </p>
            )}
          </div>
        </div>
      ) : (
        /* Feature 2: Database-backed Materials Recommendations */
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-white">Personalized Material Recommendations</h4>
              {signals && (
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Computed from database signals: {signals.grade} · {signals.section} ·{' '}
                  {signals.activeHomeworkCount} active homework · {signals.upcomingAssessmentsCount} upcoming assessment(s) ·{' '}
                  {signals.authorizedLibrarySize} authorized resource(s)
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void fetchRecommendations()}
              disabled={loadingRecs}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {loadingRecs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Refresh</span>
            </button>
          </div>

          {recError && (
            <p role="alert" className="text-xs text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{recError}</span>
            </p>
          )}

          {loadingRecs && recommendations.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              <span>Scoring curriculum materials against your homework &amp; assessments...</span>
            </div>
          ) : recommendations.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
              No authorized curriculum materials match your cohort yet. Ask a teacher to upload materials to the hub.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recommendations.map((rec) => (
                <article
                  key={rec.id}
                  className="rounded-xl border border-white/10 bg-slate-950/80 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="text-xs font-bold text-white line-clamp-2">{rec.title}</h5>
                      {rec.verified && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </div>
                    <p className="text-[11px] text-indigo-300 font-medium">
                      {rec.subject} · {rec.type}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{rec.reason}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <span className="text-[10px] text-slate-500">
                      {rec.grade} · {rec.section}
                    </span>
                    <button
                      type="button"
                      onClick={() => openRecommendedMaterial(rec)}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/30 text-[11px] font-semibold text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {previewUrl && (
            <div className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-3xl h-[80vh] rounded-2xl border border-white/10 bg-slate-900 flex flex-col overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                  <span className="text-xs font-bold text-white truncate">{previewUrl.title}</span>
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(null)}
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <iframe
                  title={previewUrl.title}
                  src={previewUrl.url}
                  className="flex-1 w-full bg-white"
                  sandbox="allow-scripts allow-same-origin allow-popups"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

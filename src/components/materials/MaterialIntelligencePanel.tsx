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
import { getClientAuthHeaders } from '../../lib/authSession';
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
  // Resource recommendations state
  const [recFocusQuery, setRecFocusQuery] = useState('');
  const [recommendations, setRecommendations] = useState<DBRecommendation[]>([]);
  const [signals, setSignals] = useState<RecommendationSignals | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recError, setRecError] = useState('');
  const [previewUrl, setPreviewUrl] = useState<{ title: string; url: string } | null>(null);

  const fetchRecommendations = useCallback(async (focusOverride?: string) => {
    setLoadingRecs(true);
    setRecError('');
    try {
      const authHeaders = await getClientAuthHeaders();
      if (!authHeaders.Authorization) {
        throw new Error('Sign in with your school account to compute personalized Material Hub recommendations.');
      }
      const focusValue = String(focusOverride ?? recFocusQuery).trim();
      const resp = await fetch('/api/materials/recommendations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          limit: 8,
          ...(focusValue ? { focusQuery: focusValue, topic: focusValue } : {}),
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload.success) {
        throw new Error(payload.error || payload.message || `Failed to load recommendations (${resp.status}).`);
      }
      const serverRecs: DBRecommendation[] = Array.isArray(payload.recommendations) ? payload.recommendations : [];
      if (serverRecs.length > 0) {
        setRecommendations(serverRecs);
      } else {
        const focusLower = focusValue.toLowerCase();
        const openableFallback: DBRecommendation[] = materials
          .filter((m) => String(m?.type || '').toLowerCase() !== 'broadcast')
          .filter((m) => {
            if (!focusLower) return true;
            const hay = `${m.title || ''} ${m.subject || ''} ${m.description || ''} ${m.category || ''}`.toLowerCase();
            return hay.includes(focusLower);
          })
          .slice(0, 8)
          .map((m, idx) => ({
            id: String(m.id || `mat-${idx}`),
            title: String(m.title || m.fileName || 'Curriculum Resource'),
            subject: String(m.subject || m.category || 'General'),
            type: String(m.type || 'document'),
            grade: String(m.classGrade || currentUser?.grade || 'All Grades'),
            section: String(m.classSection || currentUser?.section || 'All Sections'),
            fileUrl: m.fileUrl,
            verified: Boolean(m.verified),
            reason: focusValue
              ? `Matches your "${focusValue}" focus in Material Hub`
              : 'Available in your authorized Material Hub library',
            score: 50 - idx,
          }));
        setRecommendations(openableFallback);
      }
      setSignals(payload.signals || null);
    } catch (err: any) {
      setRecommendations([]);
      setRecError(err?.message || 'Unable to load material recommendations.');
    } finally {
      setLoadingRecs(false);
    }
  }, [recFocusQuery, materials, currentUser?.grade, currentUser?.section]);

  useEffect(() => {
    void fetchRecommendations('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, currentUser?.email]);

  const openRecommendedMaterial = (rec: DBRecommendation) => {
    const matchedLocal = materials.find((m) => m.id === rec.id);
    const resolvedUrl = rec.fileUrl || matchedLocal?.fileUrl;
    if (resolvedUrl && (resolvedUrl.startsWith('http://') || resolvedUrl.startsWith('https://') || resolvedUrl.startsWith('data:'))) {
      setPreviewUrl({ title: rec.title, url: resolvedUrl });
      return;
    }
    setRecError(`"${rec.title}" (${rec.subject}) is indexed in your Material Hub list with no external preview URL attached.`);
  };

  return (
    <section className="space-y-4">
      {/* Resource recommendations (Top of Material Hub) */}
      <div className="space-y-3 rounded-2xl border border-indigo-500/20 bg-slate-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-400" />
              <span>Recommended Study Materials</span>
            </h4>
            {signals && (
              <p className="text-[11px] text-slate-400 mt-0.5">
                Computed from database signals: {signals.grade} · {signals.section} ·{' '}
                {signals.activeHomeworkCount} active homework · {signals.upcomingAssessmentsCount} upcoming assessment(s) ·{' '}
                {signals.authorizedLibrarySize} authorized resource(s)
              </p>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchRecommendations();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={recFocusQuery}
            onChange={(e) => setRecFocusQuery(e.target.value)}
            placeholder="Focus subject or topic (e.g., Physics Optics, Quadratic Equations)..."
            className="flex-1 min-w-[220px] rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={loadingRecs}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {loadingRecs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Get Recommendations</span>
          </button>
        </form>

        {recError && (
          <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{recError}</span>
          </div>
        )}

        {loadingRecs && recommendations.length === 0 ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
            <span>Scoring curriculum materials against your homework &amp; assessments...</span>
          </div>
        ) : recommendations.length === 0 && !recError ? (
          <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-slate-400">
            No authorized curriculum materials match your cohort yet.
          </p>
        ) : recommendations.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recommendations.map((rec) => (
              <article
                key={rec.id}
                className="rounded-xl border border-white/10 bg-slate-950/80 p-3.5 flex flex-col justify-between gap-2.5 hover:border-indigo-500/40 transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h5 className="text-xs font-bold text-white line-clamp-2">{rec.title}</h5>
                    {rec.verified && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-indigo-300 font-medium">
                    {rec.subject} · {rec.type}
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">{rec.reason}</p>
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
        ) : null}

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
    </section>
  );
}

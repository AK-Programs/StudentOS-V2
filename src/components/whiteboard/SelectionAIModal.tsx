/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Contextual Selection AI Studio Modal for Veylentra Whiteboard
 * Implements Ask to Drawing, Animate Drawing, Convert to Mind Map, and Convert to Notes
 * while keeping original selected objects preserved cleanly.
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  MessageSquare,
  Sparkles,
  GitBranch,
  FileText,
  Play,
  Pause,
  RotateCcw,
  PlusCircle,
  ExternalLink,
  Copy,
  Check,
  AlertCircle,
  Globe,
  Send,
  Rotate3d
} from 'lucide-react';
import type { MindMapSpec } from '../../lib/whiteboardMindMapLayout';
import { InteractiveThreeDViewer, type Educational3DScene } from '../InteractiveThreeDViewer';

export type SelectionActionTab = 'ask' | 'animate' | 'mindmap' | 'notes' | '3d';

export interface SelectionRelatedTopic {
  title: string;
  query: string;
  url: string;
  source: string;
  snippet: string;
}

export interface SelectionAIModalProps {
  isOpen: boolean;
  activeTab: SelectionActionTab;
  onChangeTab: (tab: SelectionActionTab) => void;
  onClose: () => void;
  snapshotDataUrl: string | null;
  selectedCount: number;
  loading: boolean;
  error: string | null;
  askQuestion: string;
  onChangeAskQuestion: (val: string) => void;
  onRunAction: (tab: SelectionActionTab, customPrompt?: string) => void;
  askResult: {
    answerMarkdown: string;
    detectedSubject?: string;
    relatedTopics: SelectionRelatedTopic[];
    searchQueries: string[];
  } | null;
  animateResult: {
    title: string;
    caption: string;
    animationSvg: string;
  } | null;
  mindMapResult: MindMapSpec | null;
  notesResult: {
    title: string;
    summary: string;
    notesMarkdown: string;
    sections: { heading: string; bullets: string[] }[];
    ambiguities?: string[];
  } | null;
  scene3DResult?: Educational3DScene | null;
  onInsertAnimation: (svg: string, title: string) => void;
  onInsertMindMap: (spec: MindMapSpec) => void;
  onInsertNotes: (title: string, notesMarkdown: string, sections: { heading: string; bullets: string[] }[]) => void;
  onInsert3DScene?: (scene: Educational3DScene, snapshotDataUrl?: string) => void;
}

function buildPreviewSvgDataUrl(rawSvg: string, playing: boolean): string {
  let svg = String(rawSvg || '').trim();
  if (!svg) return '';
  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!playing) {
    svg = svg.replace(/<animate\b([^>]*?)repeatCount\s*=\s*["']indefinite["']/gi, '<animate$1repeatCount="0" begin="indefinite"');
    svg = svg.replace(/<animateTransform\b([^>]*?)repeatCount\s*=\s*["']indefinite["']/gi, '<animateTransform$1repeatCount="0" begin="indefinite"');
    svg = svg.replace(/<animateMotion\b([^>]*?)repeatCount\s*=\s*["']indefinite["']/gi, '<animateMotion$1repeatCount="0" begin="indefinite"');
    svg = svg.replace(/<\/svg>/i, '<style>*{animation-play-state:paused!important;}</style></svg>');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const SafeMarkdownLines: React.FC<{ text: string }> = ({ text }) => {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
      {lines.map((rawLine, i) => {
        const line = rawLine.trim();
        if (!line) return <div key={i} className="h-1" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={i} className="text-xs font-bold uppercase tracking-wider text-indigo-300 pt-2">
              {line.slice(4)}
            </h4>
          );
        }
        if (line.startsWith('## ') || line.startsWith('# ')) {
          return (
            <h3 key={i} className="text-sm font-black text-white pt-2 border-b border-slate-800 pb-1">
              {line.replace(/^#+\s+/, '')}
            </h3>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={i} className="flex items-start gap-2 pl-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
              <span>{line.replace(/^[-*•]\s+/, '').replace(/\*\*(.*?)\*\*/g, '$1')}</span>
            </div>
          );
        }
        return <p key={i}>{line.replace(/\*\*(.*?)\*\*/g, '$1')}</p>;
      })}
    </div>
  );
};

export const SelectionAIModal: React.FC<SelectionAIModalProps> = ({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  snapshotDataUrl,
  selectedCount,
  loading,
  error,
  askQuestion,
  onChangeAskQuestion,
  onRunAction,
  askResult,
  animateResult,
  mindMapResult,
  notesResult,
  scene3DResult,
  onInsertAnimation,
  onInsertMindMap,
  onInsertNotes,
  onInsert3DScene
}) => {
  const [animPlaying, setAnimPlaying] = useState(true);
  const [animReplayKey, setAnimReplayKey] = useState(0);
  const [copiedNotes, setCopiedNotes] = useState(false);

  useEffect(() => {
    if (animateResult?.animationSvg) {
      setAnimPlaying(true);
      setAnimReplayKey((k) => k + 1);
    }
  }, [animateResult?.animationSvg]);

  if (!isOpen) return null;

  const tabs: { id: SelectionActionTab; label: string; icon: React.ReactNode }[] = [
    { id: 'ask', label: 'Ask to Drawing', icon: <MessageSquare className="w-3.5 h-3.5" /> },
    { id: 'animate', label: 'Animate Drawing', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'mindmap', label: 'Convert to Mind Map', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: '3d', label: 'Convert to 3D', icon: <Rotate3d className="w-3.5 h-3.5" /> },
    { id: 'notes', label: 'Convert to Notes', icon: <FileText className="w-3.5 h-3.5" /> }
  ];

  const handleCopyNotes = () => {
    if (!notesResult?.notesMarkdown) return;
    navigator.clipboard?.writeText(notesResult.notesMarkdown).catch(() => {});
    setCopiedNotes(true);
    setTimeout(() => setCopiedNotes(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            {snapshotDataUrl && (
              <div className="w-12 h-9 rounded-lg border border-slate-700 bg-slate-950 overflow-hidden shrink-0">
                <img src={snapshotDataUrl} alt="Selection snapshot" className="w-full h-full object-contain" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">Selection AI Studio</h3>
              <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                {selectedCount} selected object{selectedCount === 1 ? '' : 's'} · Original selection stays preserved
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close Selection AI Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 py-2 border-b border-slate-800 bg-slate-950/50 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold">Action could not complete</p>
                <p className="text-rose-300/90 mt-0.5">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => onRunAction(activeTab)}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* ASK TO DRAWING */}
          {activeTab === 'ask' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onRunAction('ask', askQuestion);
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={askQuestion}
                  onChange={(e) => onChangeAskQuestion(e.target.value)}
                  placeholder="Ask a question about the selected drawing, equations, or diagram..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{loading ? 'Analyzing...' : 'Ask AI'}</span>
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Explain what this shows step by step',
                  'Identify any mistakes or missing labels',
                  'Summarize key formulas & exam takeaways'
                ].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      onChangeAskQuestion(quick);
                      onRunAction('ask', quick);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[11px] text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                  >
                    {quick}
                  </button>
                ))}
              </div>

              {loading && (
                <div className="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-400">Inspecting visual snapshot &amp; gathering academic references...</p>
                </div>
              )}

              {!loading && askResult && (
                <div className="space-y-4">
                  {/* Grounded AI Analysis */}
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-indigo-300 font-bold uppercase tracking-wider border-b border-slate-800 pb-2">
                      <span>AI Analysis {askResult.detectedSubject ? `· ${askResult.detectedSubject}` : ''}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onInsertNotes(
                            askQuestion.trim() || `Explanation${askResult.detectedSubject ? ` (${askResult.detectedSubject})` : ''}`,
                            askResult.answerMarkdown,
                            []
                          );
                          onClose();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold normal-case flex items-center gap-1 cursor-pointer"
                      >
                        <PlusCircle className="w-3 h-3" />
                        <span>Add Beside Drawing</span>
                      </button>
                    </div>
                    <SafeMarkdownLines text={askResult.answerMarkdown} />
                  </div>

                  {/* Explore Related Topics (Cleanly separated from AI answer) */}
                  <div className="p-4 rounded-xl bg-slate-950/80 border border-emerald-500/25 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-300 uppercase tracking-wider">
                      <Globe className="w-3.5 h-3.5" />
                      <span>Explore Related Topics (Web References)</span>
                    </div>
                    {askResult.relatedTopics.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {askResult.relatedTopics.map((topic, idx) => (
                          <a
                            key={`${topic.url}_${idx}`}
                            href={topic.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 transition-colors flex flex-col justify-between gap-1.5 group"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-bold text-white group-hover:text-emerald-300 line-clamp-2">
                                {topic.title}
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-300 shrink-0" />
                            </div>
                            {topic.snippet && (
                              <p className="text-[11px] text-slate-400 line-clamp-2">{topic.snippet}</p>
                            )}
                            <span className="text-[10px] font-mono text-emerald-400/90 truncate">{topic.source}</span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {(askResult.searchQueries || []).map((q, idx) => (
                          <a
                            key={idx}
                            href={`https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-emerald-300 flex items-center gap-1.5"
                          >
                            <span>Search Wikipedia: {q}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ANIMATE DRAWING */}
          {activeTab === 'animate' && (
            <div className="space-y-4">
              {loading && (
                <div className="p-8 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-400">Synthesizing looping SVG motion diagram from selection...</p>
                </div>
              )}

              {!loading && animateResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{animateResult.title}</h4>
                      <p className="text-xs text-slate-400">{animateResult.caption}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAnimPlaying((p) => !p)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {animPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{animPlaying ? 'Pause' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAnimPlaying(true);
                          setAnimReplayKey((k) => k + 1);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Replay</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onInsertAnimation(animateResult.animationSvg, animateResult.title);
                          onClose();
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Insert onto Whiteboard</span>
                      </button>
                    </div>
                  </div>

                  <div className="w-full aspect-[3/2] rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                    <img
                      key={`${animReplayKey}_${animPlaying ? 'play' : 'pause'}`}
                      src={buildPreviewSvgDataUrl(animateResult.animationSvg, animPlaying)}
                      alt={animateResult.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>
              )}

              {!loading && !animateResult && !error && (
                <div className="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-3">
                  <p className="text-xs text-slate-300">Generate a live looping animation based on your selected objects.</p>
                  <button
                    type="button"
                    onClick={() => onRunAction('animate')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Generate Animation
                  </button>
                </div>
              )}
            </div>
          )}

          {/* CONVERT TO MIND MAP */}
          {activeTab === 'mindmap' && (
            <div className="space-y-4">
              {loading && (
                <div className="p-8 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-400">Extracting concept hierarchy &amp; building editable Mind Map...</p>
                </div>
              )}

              {!loading && mindMapResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{mindMapResult.centralTopic}</h4>
                      {mindMapResult.centralSubtitle && (
                        <p className="text-xs text-slate-400">{mindMapResult.centralSubtitle}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onInsertMindMap(mindMapResult);
                        onClose();
                      }}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Insert Editable Mind Map</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {mindMapResult.branches.map((br, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5"
                        style={{ borderLeftColor: br.color || '#38bdf8', borderLeftWidth: 4 }}
                      >
                        <h5 className="text-xs font-bold text-white">{br.title}</h5>
                        {br.summary && <p className="text-[11px] text-slate-400">{br.summary}</p>}
                        {Array.isArray(br.children) && br.children.length > 0 && (
                          <ul className="space-y-1 pt-1">
                            {br.children.map((ch, cIdx) => (
                              <li key={cIdx} className="text-[11px] text-slate-300 flex items-start gap-1.5">
                                <span className="text-indigo-400">•</span>
                                <span>
                                  <strong className="text-slate-200">{ch.title}</strong>
                                  {ch.detail ? ` — ${ch.detail}` : ''}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!loading && !mindMapResult && !error && (
                <div className="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-3">
                  <p className="text-xs text-slate-300">Convert your selected drawing into editable Mind Map nodes &amp; connectors.</p>
                  <button
                    type="button"
                    onClick={() => onRunAction('mindmap')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Generate Mind Map
                  </button>
                </div>
              )}
            </div>
          )}

          {/* CONVERT TO NOTES */}
          {activeTab === 'notes' && (
            <div className="space-y-4">
              {loading && (
                <div className="p-8 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-400">Converting selected drawing &amp; labels into structured study notes...</p>
                </div>
              )}

              {!loading && notesResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{notesResult.title}</h4>
                      {notesResult.summary && <p className="text-xs text-slate-400">{notesResult.summary}</p>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyNotes}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedNotes ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedNotes ? 'Copied' : 'Copy Markdown'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onInsertNotes(notesResult.title, notesResult.notesMarkdown, notesResult.sections);
                          onClose();
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Insert Notes onto Board</span>
                      </button>
                    </div>
                  </div>

                  {Array.isArray(notesResult.ambiguities) && notesResult.ambiguities.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200 space-y-1">
                      <p className="font-bold">Ambiguous / Unclear Regions Noted:</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                        {notesResult.ambiguities.map((a, idx) => (
                          <li key={idx}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                    <SafeMarkdownLines text={notesResult.notesMarkdown} />
                  </div>
                </div>
              )}

              {!loading && !notesResult && !error && (
                <div className="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-3">
                  <p className="text-xs text-slate-300">Synthesize structured study notes grounded in your selected objects.</p>
                  <button
                    type="button"
                    onClick={() => onRunAction('notes')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Generate Notes
                  </button>
                </div>
              )}
            </div>
          )}

          {/* CONVERT TO INTERACTIVE 3D MODEL */}
          {activeTab === '3d' && (
            <div className="space-y-4">
              {loading && (
                <div className="p-8 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-2">
                  <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-slate-400">Synthesizing structured 3D WebGL geometry &amp; parts from selection...</p>
                </div>
              )}

              {!loading && scene3DResult && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{scene3DResult.title}</h4>
                      <p className="text-xs text-slate-400">
                        {scene3DResult.subtitle || `${scene3DResult.parts.length} interactive 3D parts`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onInsert3DScene?.(scene3DResult);
                        onClose();
                      }}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Insert 3D Model onto Board</span>
                    </button>
                  </div>

                  <InteractiveThreeDViewer
                    scene={scene3DResult}
                    height={340}
                    autoSpinDefault={false}
                    onSnapshot={(snapshotDataUrl) => {
                      onInsert3DScene?.(scene3DResult, snapshotDataUrl);
                      onClose();
                    }}
                  />
                </div>
              )}

              {!loading && !scene3DResult && !error && (
                <div className="p-6 rounded-xl bg-slate-950/60 border border-slate-800 text-center space-y-3">
                  <p className="text-xs text-slate-300">
                    Convert the selected diagram or sketch into an interactive 3D scene with inspectable parts, layers, and exploded view.
                  </p>
                  <button
                    type="button"
                    onClick={() => onRunAction('3d')}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Generate 3D Model
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

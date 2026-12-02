/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Contextual Historical Object Inspector & Grounded AI History Guide Panel
 * - Clearly labels evidence status:
 *   1. Archaeologically Supported
 *   2. Historically Informed Reconstruction
 *   3. Uncertain / Scholarly Debate
 * - Connects to POST /api/ai/history-guide with structured settlement + object context
 */

import React, { useState } from 'react';
import {
  Sparkles,
  Send,
  ShieldCheck,
  Compass,
  HelpCircle,
  Loader2,
  Eye,
  BookOpen,
  Layers,
} from 'lucide-react';
import type {
  EvidenceStatus,
  HistoricalPeriodDefinition,
  HistoricalSettlement,
  IndusPeriodId,
  InteractiveHistoricalObject,
  ObservationPoint,
} from '../../../../lib/simulations/timeTravel/types';

interface HistoryGuidePanelProps {
  settlement: HistoricalSettlement;
  period: HistoricalPeriodDefinition;
  activeObservationPoint: ObservationPoint;
  selectedObject: InteractiveHistoricalObject | null;
  onFocusObject: (obj: InteractiveHistoricalObject) => void;
  buildAuthHeaders: () => Promise<Record<string, string>>;
}

const EVIDENCE_BADGE_MAP: Record<
  EvidenceStatus,
  { label: string; bg: string; border: string; text: string; icon: React.ReactNode }
> = {
  archaeologically_supported: {
    label: 'Archaeologically Supported',
    bg: 'bg-sky-500/15',
    border: 'border-sky-500/40',
    text: 'text-sky-300',
    icon: <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />,
  },
  historically_informed_reconstruction: {
    label: 'Historically Informed Reconstruction',
    bg: 'bg-amber-500/15',
    border: 'border-amber-500/40',
    text: 'text-amber-300',
    icon: <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
  },
  uncertain_or_debated: {
    label: 'Uncertain / Scholarly Debate',
    bg: 'bg-rose-500/15',
    border: 'border-rose-500/40',
    text: 'text-rose-300',
    icon: <HelpCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
  },
};

export const HistoryGuidePanel: React.FC<HistoryGuidePanelProps> = ({
  settlement,
  period,
  activeObservationPoint,
  selectedObject,
  onFocusObject,
  buildAuthHeaders,
}) => {
  const [question, setQuestion] = useState('');
  const [studentLevel, setStudentLevel] = useState<'middle_school' | 'high_school' | 'university'>('high_school');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const periodNote = settlement.periodContexts[period.id as IndusPeriodId];

  const suggestedQuestions = selectedObject
    ? [
        `What evidence supports how ${selectedObject.name} was used at ${settlement.name}?`,
        `Is anything about ${selectedObject.name} debated or uncertain among archaeologists?`,
        `How did this feature compare across Early, Mature, and Late Harappan times?`,
      ]
    : [
        `What makes ${settlement.name} historically significant in the ${period.label}?`,
        `How did rivers and climate shape daily life at ${settlement.name}?`,
        `Can archaeologists read the Indus signs found at ${settlement.name}?`,
      ];

  const askGuide = async (overrideQ?: string) => {
    const q = (overrideQ ?? question).trim();
    if (!q || aiLoading) return;
    if (overrideQ) setQuestion(overrideQ);

    setAiLoading(true);
    setAiError(null);

    try {
      const headers = await buildAuthHeaders();
      const resp = await fetch('/api/ai/history-guide', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          civilization: 'Indus Valley Civilization',
          siteId: settlement.id,
          siteName: settlement.name,
          period: period.id,
          periodLabel: `${period.label} (${period.dateRange})`,
          observationPoint: activeObservationPoint.label,
          selectedObject: selectedObject
            ? {
                name: selectedObject.name,
                category: selectedObject.category,
                evidenceStatus: selectedObject.evidenceStatus,
                functionSummary: selectedObject.functionSummary,
                materialAndConstruction: selectedObject.materialAndConstruction,
                evidenceNote: selectedObject.evidenceNote,
              }
            : null,
          historicalNotes: [
            settlement.headlineSummary,
            settlement.excavationDepthNote,
            periodNote?.summary || '',
          ]
            .filter(Boolean)
            .join(' '),
          studentLevel,
          question: q,
        }),
      });

      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.success) {
        throw new Error(json.error || `History Guide request failed (HTTP ${resp.status})`);
      }
      setAiAnswer(String(json.answer || json.response || '').trim());
    } catch (err: any) {
      setAiError(err?.message || 'Unable to reach AI History Guide.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 h-full">
      {/* Object Inspector Section */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs font-black uppercase tracking-wider text-slate-200 truncate">
              {selectedObject ? 'Artifact & Feature Inspector' : 'Select a Landmark'}
            </span>
          </div>
          {selectedObject && (
            <button
              type="button"
              onClick={() => onFocusObject(selectedObject)}
              className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-sky-300 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Eye className="w-3 h-3" /> Focus
            </button>
          )}
        </div>

        {selectedObject ? (
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="text-sm font-black text-white">{selectedObject.name}</div>
              <div className="text-[11px] text-amber-300/90 font-semibold">{selectedObject.category}</div>
            </div>

            {(() => {
              const badge = EVIDENCE_BADGE_MAP[selectedObject.evidenceStatus];
              return (
                <div className={`px-2.5 py-2 rounded-lg border ${badge.bg} ${badge.border} space-y-1`}>
                  <div className={`flex items-center gap-1.5 font-bold text-[11px] ${badge.text}`}>
                    {badge.icon}
                    <span>{badge.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-200 leading-relaxed">{selectedObject.evidenceNote}</p>
                </div>
              );
            })()}

            <div className="space-y-1.5 text-[11px]">
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                <div className="font-bold text-slate-400 uppercase text-[10px] mb-0.5">Function & Daily Use</div>
                <div className="text-slate-200 leading-relaxed">{selectedObject.functionSummary}</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                <div className="font-bold text-slate-400 uppercase text-[10px] mb-0.5">Materials & Construction</div>
                <div className="text-slate-200 leading-relaxed">{selectedObject.materialAndConstruction}</div>
              </div>
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                <div className="font-bold text-slate-400 uppercase text-[10px] mb-0.5">Historical Importance</div>
                <div className="text-slate-200 leading-relaxed">{selectedObject.historicalImportance}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-400 space-y-2 py-1">
            <p className="leading-relaxed">
              Click any glowing diamond beacon inside the 3D scene (or choose a landmark below) to inspect its archaeological evidence, materials, and scholarly consensus.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {settlement.interactiveObjects.map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => onFocusObject(obj)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-semibold text-sky-300 cursor-pointer text-left"
                >
                  {obj.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Period Site Summary */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-slate-300 flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
            {settlement.name} in {period.label}
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
            {periodNote?.statusLabel}
          </span>
        </div>
        <p className="text-[11px] text-slate-300 leading-relaxed">{periodNote?.summary}</p>
        <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
          {settlement.excavationDepthNote}
        </div>
      </div>

      {/* AI History Guide */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-2.5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-black uppercase tracking-wider text-sky-200">
              AI History Guide
            </span>
          </div>
          <select
            value={studentLevel}
            onChange={(e) => setStudentLevel(e.target.value as any)}
            className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-[11px] text-slate-200"
            aria-label="Explanation depth"
          >
            <option value="middle_school">Middle School</option>
            <option value="high_school">High School</option>
            <option value="university">University</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1">
          {suggestedQuestions.map((sq, i) => (
            <button
              key={i}
              type="button"
              onClick={() => askGuide(sq)}
              disabled={aiLoading}
              className="px-2 py-1 rounded-md bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-300 text-left cursor-pointer disabled:opacity-50"
            >
              {sq}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askGuide();
          }}
          className="flex gap-1.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask about ${selectedObject ? selectedObject.name : settlement.name}...`}
            className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={aiLoading || !question.trim()}
            className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          </button>
        </form>

        {aiError && (
          <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-[11px] text-rose-200">
            {aiError}
          </div>
        )}

        {aiAnswer && (
          <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 leading-relaxed whitespace-pre-line max-h-56 overflow-y-auto">
            {aiAnswer}
          </div>
        )}
      </div>
    </div>
  );
};

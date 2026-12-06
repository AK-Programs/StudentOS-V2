/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Character Role Dialogue Modal, Then-vs-Today Comparison Modal, and Discovery Journal + Quiz Modal
 * Built strictly around archaeological accuracy and curated interactive evidence.
 * Crash-safe handling of dialogueOptions across all characters.
 */

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  X,
  MessageSquare,
  ShieldCheck,
  Clock,
  BookMarked,
  CheckCircle2,
  HelpCircle,
  AlertTriangle,
  Award,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CivilizationPackage,
  HistoricalCharacterProfile,
  HistoricalSettlement,
  HistoryTimeTravelProgress,
} from '../../../../lib/simulations/timeTravel/types';
import { speakIndusLine, stopSpeaking } from './ambientAudio';

function inferRoleGender(character: HistoricalCharacterProfile): 'male' | 'female' {
  const txt = `${character.roleTitle} ${character.craftOrActivity}`.toLowerCase();
  if (/\bwoman\b|\(woman\)/.test(txt)) return 'female';
  if (/bead|potter|weaver|textile|spinner|water|mother|shell/.test(txt)) {
    return 'female';
  }
  return 'male';
}

/* 1. Structured Character Dialogue Modal */
interface CharacterDialogueModalProps {
  character: HistoricalCharacterProfile;
  settlementName: string;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onClose: () => void;
}

export const CharacterDialogueModal: React.FC<CharacterDialogueModalProps> = ({
  character,
  settlementName,
  isMuted = false,
  onToggleMute,
  onClose,
}) => {
  const safeDialogueOptions = Array.isArray(character?.dialogueOptions)
    ? character.dialogueOptions
    : [];

  const [selectedOptionId, setSelectedOptionId] = useState<string>(
    (character.dialogueOptions || [])[0]?.id || ''
  );

  const gender = inferRoleGender(character);

  useEffect(() => {
    const greetingLine = character.greeting || `Welcome to ${settlementName}.`;
    speakIndusLine(greetingLine, gender, isMuted);
    return () => {
      stopSpeaking();
    };
  }, [character.id]);

  useEffect(() => {
    if (isMuted) stopSpeaking();
  }, [isMuted]);

  const activeOption =
    safeDialogueOptions.find((o) => o.id === selectedOptionId) ||
    (character.dialogueOptions || [])[0];

  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/80 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100"
      >
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0"
              style={{ backgroundColor: character.colorAccent || '#f59e0b' }}
            />
            <div>
              <h4 className="text-sm font-black text-white">{character.roleTitle}</h4>
              <div className="text-[11px] text-amber-300">
                {settlementName} · {character.craftOrActivity}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {onToggleMute && (
              <button
                type="button"
                onClick={onToggleMute}
                title={isMuted ? 'Unmute Voice & Ambient' : 'Mute Voice & Ambient'}
                className={`p-1.5 rounded-lg cursor-pointer ${
                  isMuted
                    ? 'bg-slate-800 text-slate-500'
                    : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                }`}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onClose();
              }}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-4">
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-2 text-xs text-slate-200 italic leading-relaxed">
            <span>"{character.greeting || `Welcome to ${settlementName}.`}"</span>
            <button
              type="button"
              onClick={() =>
                speakIndusLine(character.greeting || `Welcome to ${settlementName}.`, gender, isMuted)
              }
              title="Speak greeting"
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 shrink-0 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {(character.dialogueOptions || []).length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Choose a Question ({(character.dialogueOptions || []).length} Topics)
              </div>
              <div className="flex flex-col gap-1.5">
                {(character.dialogueOptions || []).map((opt) => {
                  const isSelected = opt.id === activeOption?.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSelectedOptionId(opt.id);
                        speakIndusLine(opt.response, gender, isMuted);
                      }}
                      className={`px-3 py-2 rounded-lg text-left text-xs font-semibold border cursor-pointer flex items-center gap-2 ${
                        isSelected
                          ? 'bg-sky-600/20 border-sky-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>{opt.question}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
              No additional recorded questions for this citizen yet.
            </div>
          )}

          {activeOption && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/30 space-y-2">
              <p className="text-xs text-slate-100 leading-relaxed">{activeOption.response}</p>
              <div className="pt-2 border-t border-slate-800 flex items-start gap-1.5 text-[11px] text-sky-300">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-bold">Archaeological Basis:</strong> {activeOption.evidenceBasis}
                </span>
              </div>
            </div>
          )}

          <div className="text-[10px] text-slate-400">
            Note: Role names and dialogue are educational reconstructions grounded in excavated materials; individual names and spoken language remain unknown because the Indus script is undeciphered.
          </div>
        </div>
      </motion.div>
    </div>
  );
};

/* 2. Then vs Today Archaeological Comparison Modal */
interface ThenVsTodayModalProps {
  settlement: HistoricalSettlement;
  onClose: () => void;
}

export const ThenVsTodayModal: React.FC<ThenVsTodayModalProps> = ({
  settlement,
  onClose,
}) => {
  const { thenVsToday } = settlement;

  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/80 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <div>
              <h4 className="text-sm font-black text-white">
                Then vs Today — {settlement.name}
              </h4>
              <div className="text-[11px] text-slate-400">
                {settlement.regionLabel} · {settlement.riverOrCoastContext}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-[11px] text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Evidence Separation:</strong> This view explicitly separates what ancient life probably looked like (reconstruction) from what archaeologists actually measure today.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/30 space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                1. Historical Reconstruction ("Then")
              </div>
              <p className="text-slate-200 leading-relaxed">{thenVsToday.historicalReconstruction}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-sky-500/30 space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                2. Surviving Archaeological Remains ("Today")
              </div>
              <p className="text-slate-200 leading-relaxed">{thenVsToday.archaeologicalRemains}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-700 space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                3. What Disappeared Over 4,000 Years
              </div>
              <p className="text-slate-300 leading-relaxed">{thenVsToday.whatDisappeared}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-rose-500/30 space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-rose-300">
                4. What Remains Uncertain or Debated
              </div>
              <p className="text-slate-200 leading-relaxed">{thenVsToday.whatRemainsUncertain}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* 3. Discovery Journal & Interactive Assessment Modal */
interface DiscoveryJournalModalProps {
  pkg: CivilizationPackage;
  progress: HistoryTimeTravelProgress;
  onSelectSite: (siteId: string) => void;
  onAnswerQuiz: (questionId: string, optionIndex: number) => void;
  onClose: () => void;
}

export const DiscoveryJournalModal: React.FC<DiscoveryJournalModalProps> = ({
  pkg,
  progress,
  onSelectSite,
  onAnswerQuiz,
  onClose,
}) => {
  const [tab, setTab] = useState<'journal' | 'quiz'>('journal');

  const correctQuizCount = pkg.quizQuestions.reduce((acc, q) => {
    return acc + (progress.quizAnswers[q.id] === q.correctIndex ? 1 : 0);
  }, 0);

  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/80 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-emerald-400" />
            <h4 className="text-sm font-black text-white">Discovery Journal & Evidence Quiz</h4>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('journal')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'journal'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Field Journal ({progress.visitedSiteIds.length}/{pkg.settlements.length} Sites)
            </button>
            <button
              type="button"
              onClick={() => setTab('quiz')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 ${
                tab === 'quiz'
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Evidence Quiz ({correctQuizCount}/{pkg.quizQuestions.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          {tab === 'journal' ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Settlements Visited</div>
                  <div className="text-lg font-black text-emerald-300 font-mono">
                    {progress.visitedSiteIds.length} / {pkg.settlements.length}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Objects Inspected</div>
                  <div className="text-lg font-black text-sky-300 font-mono">
                    {progress.inspectedObjectIds.length}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Roles Interviewed</div>
                  <div className="text-lg font-black text-amber-300 font-mono">
                    {progress.talkedCharacterIds.length}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400 uppercase font-bold">Quiz Mastery</div>
                  <div className="text-lg font-black text-violet-300 font-mono">
                    {correctQuizCount} / {pkg.quizQuestions.length}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {pkg.settlements.map((site) => {
                  const visited = progress.visitedSiteIds.includes(site.id);
                  return (
                    <div
                      key={site.id}
                      className={`p-3 rounded-xl border space-y-1.5 ${
                        visited
                          ? 'bg-slate-950 border-emerald-500/35'
                          : 'bg-slate-950/60 border-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {visited ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <HelpCircle className="w-4 h-4 text-slate-600 shrink-0" />
                          )}
                          <span className="font-black text-white">{site.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSite(site.id);
                            onClose();
                          }}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-sky-300 cursor-pointer"
                        >
                          {visited ? 'Revisit 3D' : 'Travel Now'}
                        </button>
                      </div>
                      <div className="text-[11px] text-amber-300/90">{site.keySpecialty}</div>
                      {visited ? (
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-300">
                          {site.learnedFacts.map((fact, idx) => (
                            <li key={idx}>{fact}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-slate-500 italic">
                          Travel to {site.name} to unlock its archaeological field notes.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {pkg.quizQuestions.map((q, qIdx) => {
                const chosen = progress.quizAnswers[q.id];
                const answered = chosen !== undefined;
                const isCorrect = chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                  >
                    <div className="font-bold text-white text-xs">
                      {qIdx + 1}. {q.question}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(q.options || []).map((opt, oIdx) => {
                        let style =
                          'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600';
                        if (answered) {
                          if (oIdx === q.correctIndex) {
                            style = 'bg-emerald-500/20 border-emerald-500 text-emerald-200';
                          } else if (oIdx === chosen) {
                            style = 'bg-rose-500/20 border-rose-500 text-rose-200';
                          }
                        }
                        return (
                          <button
                            key={oIdx}
                            type="button"
                            onClick={() => onAnswerQuiz(q.id, oIdx)}
                            className={`px-3 py-2 rounded-lg border text-left text-[11px] font-semibold cursor-pointer ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div
                        className={`p-2.5 rounded-lg text-[11px] leading-relaxed ${
                          isCorrect
                            ? 'bg-emerald-500/10 text-emerald-200 border border-emerald-500/25'
                            : 'bg-amber-500/10 text-amber-200 border border-amber-500/25'
                        }`}
                      >
                        <strong>{isCorrect ? 'Correct:' : 'Check Evidence:'}</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Daily Welcome Overlay & Animated Byte Prompt
 * 1. Plays once per calendar day per user on first open
 * 2. Full-screen animated welcome (name, role, short greeting) for 3 seconds, then auto-closes
 * 3. Byte floats to the center asking "Do I tell you something?" with Yes / No
 * 4. Yes speaks & reveals real-data role briefing lines one by one (tap to continue)
 * 5. Displays live streak count + zero reason / missed-yesterday warning beside Byte
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Flame, ArrowRight, Check, X, Sparkles, AlertTriangle, ChevronRight } from 'lucide-react';
import { EngagementOverview, GradebookAssessment, Homework, Task, UserProfile } from '../../types';
import { Byte3DCanvas, Byte3DMood } from './Byte3DCanvas';
import { byteVoiceService } from '../../lib/byteVoiceService';
import {
  buildDailyByteBriefing,
  DailyByteBriefingLine,
  formatRoleDisplayLabel,
  getGreetingForHour,
  hasShownDailyWelcomeToday,
  markDailyWelcomeShownToday,
} from '../../lib/dailyByteBriefing';
import { getLocalCalendarYmd, getStreakDisplayInfo } from '../../lib/engagementService';

export interface DailyWelcomeAndBytePromptProps {
  currentUser: UserProfile | null;
  effectiveRole?: string;
  overview: EngagementOverview | null;
  tasks: Task[];
  homeworkList: Homework[];
  dueCardsCount: number;
  assessments?: GradebookAssessment[];
  onNavigateTab: (tabId: string, subTab?: string) => void;
  disabled?: boolean;
}

type PromptPhase = 'hidden' | 'welcome' | 'ask' | 'briefing' | 'closed';

const WELCOME_DURATION_MS = 3000;

export const DailyWelcomeAndBytePrompt: React.FC<DailyWelcomeAndBytePromptProps> = ({
  currentUser,
  effectiveRole,
  overview,
  tasks,
  homeworkList,
  dueCardsCount,
  assessments = [],
  onNavigateTab,
  disabled = false,
}) => {
  const uid = currentUser?.uid || currentUser?.email || '';
  const activeRole = effectiveRole || currentUser?.role || 'student';

  const [phase, setPhase] = useState<PromptPhase>('hidden');
  const [byteMood, setByteMood] = useState<Byte3DMood>('wave');
  const [loadingBriefing, setLoadingBriefing] = useState<boolean>(false);
  const [briefingLines, setBriefingLines] = useState<DailyByteBriefingLine[]>([]);
  const [lineIndex, setLineIndex] = useState<number>(0);

  const triggeredForSessionKeyRef = useRef<string | null>(null);
  const welcomeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const streakInfo = useMemo(
    () => getStreakDisplayInfo(overview, currentUser),
    [overview, currentUser]
  );

  // Trigger once per calendar day per user
  useEffect(() => {
    if (!uid || disabled) return;
    const todayYmd = getLocalCalendarYmd();
    const sessionKey = `${uid.toLowerCase()}::${todayYmd}`;
    if (triggeredForSessionKeyRef.current === sessionKey) return;
    if (hasShownDailyWelcomeToday(uid, todayYmd)) {
      triggeredForSessionKeyRef.current = sessionKey;
      setPhase('closed');
      return;
    }

    triggeredForSessionKeyRef.current = sessionKey;
    setPhase('welcome');
    setByteMood('wave');

    if (welcomeTimerRef.current) clearTimeout(welcomeTimerRef.current);
    welcomeTimerRef.current = setTimeout(() => {
      markDailyWelcomeShownToday(uid, todayYmd);
      setPhase('ask');
      setByteMood('encouraging');
    }, WELCOME_DURATION_MS);

    return () => {
      if (welcomeTimerRef.current) {
        clearTimeout(welcomeTimerRef.current);
        welcomeTimerRef.current = null;
        if (!hasShownDailyWelcomeToday(uid, todayYmd)) {
          triggeredForSessionKeyRef.current = null;
        }
      }
    };
  }, [uid, disabled]);

  useEffect(() => {
    return () => {
      if (welcomeTimerRef.current) clearTimeout(welcomeTimerRef.current);
      byteVoiceService.stop();
    };
  }, []);

  const speakCurrentLine = (line: DailyByteBriefingLine | undefined) => {
    if (!line) return;
    const prefs = byteVoiceService.getPreferences();
    if (prefs.muted) return;
    setByteMood(line.tone === 'clear' ? 'celebration' : 'speaking');
    void byteVoiceService.speak(line.text, {
      speed: 1.04,
      onEnd: () => setByteMood('idle'),
      onError: () => setByteMood('idle'),
    });
  };

  const handleAcceptPrompt = async () => {
    if (!currentUser || loadingBriefing) return;
    setLoadingBriefing(true);
    setByteMood('thinking');
    try {
      const result = await buildDailyByteBriefing({
        currentUser,
        effectiveRole: activeRole,
        overview,
        streakInfo,
        tasks,
        homeworkList,
        assessments,
        dueCardsCount,
      });
      setBriefingLines(result.lines);
      setLineIndex(0);
      setPhase('briefing');
      speakCurrentLine(result.lines[0]);
    } finally {
      setLoadingBriefing(false);
    }
  };

  const handleDeclinePrompt = () => {
    byteVoiceService.stop();
    setPhase('closed');
  };

  const handleContinueLine = () => {
    const nextIdx = lineIndex + 1;
    if (nextIdx < briefingLines.length) {
      setLineIndex(nextIdx);
      speakCurrentLine(briefingLines[nextIdx]);
    } else {
      byteVoiceService.stop();
      setPhase('closed');
    }
  };

  if (!currentUser || phase === 'hidden' || phase === 'closed') {
    return null;
  }

  const greeting = getGreetingForHour();
  const roleLabel = formatRoleDisplayLabel(activeRole);
  const currentLine = briefingLines[lineIndex];
  const isLastLine = lineIndex >= briefingLines.length - 1;

  return (
    <AnimatePresence mode="wait">
      {phase === 'welcome' && (
        <motion.div
          key="daily-welcome-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-[95] bg-slate-950/95 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Daily Welcome"
        >
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <motion.div
              animate={{ scale: [1, 1.15, 1], opacity: [0.22, 0.38, 0.22] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] rounded-full bg-sky-500/20 blur-3xl"
            />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', damping: 24, stiffness: 260 }}
            className="relative z-10 max-w-lg w-full space-y-4"
          >
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="text-xs font-bold uppercase tracking-widest text-sky-300"
            >
              {roleLabel}
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18 }}
              className="text-lg sm:text-xl font-medium text-slate-300"
            >
              {greeting},
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.26 }}
              className="text-3xl sm:text-5xl font-black font-display text-white tracking-tight"
            >
              {currentUser.name}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.36 }}
              className="text-xs sm:text-sm text-slate-400"
            >
              Ready for a focused day ahead.
            </motion.p>

            <div className="pt-4 max-w-xs mx-auto">
              <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: WELCOME_DURATION_MS / 1000, ease: 'linear' }}
                  className="h-full bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400"
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}

      {(phase === 'ask' || phase === 'briefing') && (
        <motion.div
          key="daily-byte-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-xl flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Byte Daily Reminder"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.72, x: 140, y: 180 }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, x: 120, y: 140 }}
            transition={{ type: 'spring', damping: 22, stiffness: 210 }}
            className="w-full max-w-md bg-slate-900/95 border border-sky-500/35 rounded-3xl p-5 sm:p-6 shadow-2xl shadow-sky-950/50 space-y-5 relative overflow-hidden"
          >
            {/* Top Streak Pill Next to Byte */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold tabular-nums ${
                    streakInfo.missedYesterday
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-amber-300'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{streakInfo.currentStreak}d Streak</span>
                </div>
                {streakInfo.currentStreak === 0 && streakInfo.reasonWhenZero && (
                  <span className="text-[11px] text-slate-400 truncate">
                    {streakInfo.reasonWhenZero}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleDeclinePrompt}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close Byte"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {streakInfo.missedYesterday && (
              <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2 text-xs text-amber-200 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{streakInfo.warningText}</span>
              </div>
            )}

            {/* Animated Floating Byte Character */}
            <div className="flex flex-col items-center text-center space-y-3">
              <motion.div
                animate={{ y: [0, -7, 0] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                className="w-28 h-28 flex items-center justify-center relative"
              >
                <div className="absolute inset-2 rounded-full bg-sky-500/15 blur-xl pointer-events-none" />
                <Byte3DCanvas size={112} mood={byteMood} interactiveGaze={true} />
              </motion.div>

              {phase === 'ask' && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-4 w-full"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-sky-400">
                      Byte
                    </p>
                    <h2 className="text-xl font-extrabold text-white">
                      Do I tell you something?
                    </h2>
                    <p className="text-xs text-slate-400">
                      Quick check of what&apos;s due today for your account.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleDeclinePrompt}
                      className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm border border-white/10 transition-colors cursor-pointer"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      disabled={loadingBriefing}
                      onClick={handleAcceptPrompt}
                      className="py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-black text-sm shadow-lg shadow-sky-500/25 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>{loadingBriefing ? 'Checking...' : 'Yes'}</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {phase === 'briefing' && currentLine && (
                <motion.div
                  key={currentLine.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  onClick={handleContinueLine}
                  className="w-full text-left p-4 rounded-2xl bg-slate-950/85 border border-white/10 hover:border-sky-500/40 transition-colors cursor-pointer space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                        currentLine.tone === 'urgent'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : currentLine.tone === 'warning'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : currentLine.tone === 'clear'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      }`}
                    >
                      {currentLine.badge || 'Daily Brief'}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {lineIndex + 1} / {briefingLines.length}
                    </span>
                  </div>

                  <p className="text-sm sm:text-base font-bold text-white leading-snug">
                    {currentLine.text}
                  </p>

                  {currentLine.detail && (
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {currentLine.detail}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2">
                    {currentLine.actionTab ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          byteVoiceService.stop();
                          setPhase('closed');
                          onNavigateTab(currentLine.actionTab!);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span>{currentLine.actionLabel || 'Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500">Tap card to continue</span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleContinueLine();
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <span>{isLastLine ? 'Done' : 'Tap to continue'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

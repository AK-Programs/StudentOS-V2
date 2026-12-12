/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Daily Welcome Reward Experience & Animated Byte Prompt
 * 1. Plays strictly once per calendar day per user on first open
 * 2. 3-second full-screen animated welcome using Aceternity Spotlight & Beams,
 *    React Bits Particles & TextReveal, Motion Primitives TextEffect,
 *    Magic UI NumberTicker / Shimmer / Confetti, and DotLottie welcome burst
 * 3. After 3s, Byte (driven by EmotionAvatarCanvas / @rive-app/react-canvas) floats to center
 *    and asks "Do I tell you something?" with Yes / No
 * 4. Yes speaks & reveals real-data role briefing lines one by one using Kokoro-only voice
 *    + emotionEngine moods, showing "Getting my voice ready" while loading
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Flame, ArrowRight, Check, X, AlertTriangle, ChevronRight, Volume2, Sparkles } from 'lucide-react';
import { EngagementOverview, GradebookAssessment, Homework, Task, UserProfile } from '../../types';
import { EmotionAvatarCanvas } from './EmotionAvatarCanvas';
import { byteVoiceService } from '../../lib/byteVoiceService';
import {
  resolveEmotionForLine,
  type EmotionMood,
} from '../../lib/emotionEngine';
import {
  buildDailyByteBriefing,
  DailyByteBriefingLine,
  formatRoleDisplayLabel,
  getGreetingForHour,
  hasShownDailyWelcomeToday,
  markDailyWelcomeShownToday,
} from '../../lib/dailyByteBriefing';
import { getLocalCalendarYmd, getStreakDisplayInfo } from '../../lib/engagementService';
import {
  BackgroundBeams,
  NumberTicker,
  ShimmerButton,
  SplitTextReveal,
} from '../ui/animatedComponents';
import {
  AceternitySpotlight,
  MotionPrimitivesTextEffect,
  ReactBitsParticles,
  WelcomeLottieBurst,
  triggerCelebrationConfetti,
} from '../ui/WelcomeEffects';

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
  const [byteMood, setByteMood] = useState<EmotionMood>('greeting');
  const [isSpeakingVoice, setIsSpeakingVoice] = useState<boolean>(false);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState<string | null>(null);
  const [voiceToast, setVoiceToast] = useState<string | null>(null);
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
    setByteMood(streakInfo.missedYesterday ? 'warning' : streakInfo.currentStreak > 0 ? 'celebration' : 'greeting');

    if (welcomeTimerRef.current) clearTimeout(welcomeTimerRef.current);
    welcomeTimerRef.current = setTimeout(() => {
      markDailyWelcomeShownToday(uid, todayYmd);
      setPhase('ask');
      setByteMood(streakInfo.missedYesterday ? 'warning' : 'greeting');
      triggerCelebrationConfetti({ particleCount: 28, originY: 0.45 });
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
    const unsubStatus = byteVoiceService.subscribeStatusMessage((msg) => {
      setVoiceStatusMsg(msg);
    });
    return () => {
      unsubStatus();
      if (welcomeTimerRef.current) clearTimeout(welcomeTimerRef.current);
      byteVoiceService.stop();
    };
  }, []);

  const showLightweightVoiceToast = (msg: string) => {
    setVoiceToast(msg);
    setTimeout(() => {
      setVoiceToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const speakCurrentLine = (line: DailyByteBriefingLine | undefined) => {
    if (!line) return;
    const emotion = resolveEmotionForLine(line.text, {
      toneHint: line.tone,
      context: 'briefing',
      isSpeaking: true,
    });
    setByteMood(emotion.mood);

    const prefs = byteVoiceService.getPreferences();
    if (prefs.muted) return;

    try {
      setIsSpeakingVoice(true);
      void byteVoiceService.speak(line.text, {
        mood: emotion.mood,
        toneHint: line.tone,
        emotionContext: 'briefing',
        onStatusMessage: (statusMsg) => setVoiceStatusMsg(statusMsg),
        onEmotionChange: (profile) => setByteMood(profile.mood),
        onEnd: () => {
          setIsSpeakingVoice(false);
          setVoiceStatusMsg(null);
        },
        onError: (err) => {
          setIsSpeakingVoice(false);
          setVoiceStatusMsg(null);
          showLightweightVoiceToast(err?.message || 'Getting my voice ready');
        },
      }).catch((err) => {
        setIsSpeakingVoice(false);
        setVoiceStatusMsg(null);
        showLightweightVoiceToast(err?.message || 'Getting my voice ready');
      });
    } catch (err: any) {
      setIsSpeakingVoice(false);
      setVoiceStatusMsg(null);
      showLightweightVoiceToast(err?.message || 'Getting my voice ready');
    }
  };

  const handleAcceptPrompt = async () => {
    if (!currentUser || loadingBriefing) return;
    setLoadingBriefing(true);
    setByteMood('stuck');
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
    setIsSpeakingVoice(false);
    setVoiceStatusMsg(null);
    setPhase('closed');
  };

  const handleContinueLine = () => {
    const nextIdx = lineIndex + 1;
    if (nextIdx < briefingLines.length) {
      setLineIndex(nextIdx);
      speakCurrentLine(briefingLines[nextIdx]);
    } else {
      byteVoiceService.stop();
      setIsSpeakingVoice(false);
      setVoiceStatusMsg(null);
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
  const activeEmotion = resolveEmotionForLine(currentLine?.text || '', {
    explicitMood: byteMood,
    isSpeaking: isSpeakingVoice,
  });

  const xpTotal = Number(overview?.xp ?? currentUser?.xp ?? currentUser?.points ?? 0);
  const dailyRewardLine = streakInfo.missedYesterday
    ? 'Streak recovery reward: complete 1 real task today to protect your streak and earn +15 XP.'
    : streakInfo.currentStreak > 0
      ? `Daily reward active: ${streakInfo.currentStreak}-day streak momentum${xpTotal > 0 ? ` · ${xpTotal.toLocaleString()} XP` : ''} — finish 1 task for Day ${streakInfo.currentStreak + 1}.`
      : 'First-step reward: finish any 1 real task today to earn +15 XP and start Day 1.';

  return (
    <AnimatePresence mode="wait">
      {phase === 'welcome' && (
        <motion.div
          key="daily-welcome-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-[95] bg-slate-950/96 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Daily Welcome"
        >
          {/* Aceternity Spotlight & Beams + React Bits Particles + DotLottie Welcome Burst */}
          <AceternitySpotlight />
          <BackgroundBeams className="opacity-45" />
          <ReactBitsParticles count={28} />
          <WelcomeLottieBurst triggerConfetti />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', damping: 24, stiffness: 250 }}
            className="relative z-10 max-w-lg w-full space-y-5"
          >
            {/* Role Tag */}
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06 }}
              className="text-xs font-extrabold uppercase tracking-[0.22em] text-sky-300"
            >
              {roleLabel}
            </motion.p>

            {/* Motion Primitives Greeting Reveal */}
            <div className="text-lg sm:text-xl font-semibold text-slate-300">
              <MotionPrimitivesTextEffect text={`${greeting},`} delay={0.1} />
            </div>

            {/* Aceternity Spotlight Behind Name + React Bits SplitTextReveal */}
            <div className="relative inline-flex items-center justify-center px-6 py-1">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -inset-y-4 rounded-full bg-radial from-sky-400/30 via-cyan-400/12 to-transparent blur-2xl"
              />
              <h1 className="relative text-3xl sm:text-5xl font-black font-display text-white tracking-tight">
                <SplitTextReveal text={currentUser.name} delay={0.18} stagger={0.05} />
              </h1>
            </div>

            {/* Live Streak Reward Display with Magic UI NumberTicker */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ delay: 0.34, type: 'spring', stiffness: 280, damping: 22 }}
              className="flex flex-col items-center gap-3 pt-1"
            >
              <div
                className={`inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl border backdrop-blur-md shadow-[0_0_40px_rgba(56,189,248,0.22)] ${
                  streakInfo.missedYesterday
                    ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                    : 'bg-slate-900/75 border-sky-400/40 text-sky-100'
                }`}
              >
                <Flame className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="text-base font-extrabold flex items-baseline gap-1.5">
                  <NumberTicker value={streakInfo.currentStreak} delay={0.34} className="text-2xl text-white" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">day streak</span>
                </span>
                {streakInfo.currentStreak === 0 && streakInfo.reasonWhenZero && (
                  <span className="text-xs text-slate-300 border-l border-white/15 pl-3">
                    {streakInfo.reasonWhenZero}
                  </span>
                )}
                {streakInfo.missedYesterday && (
                  <span className="text-xs text-amber-200 border-l border-amber-400/35 pl-3">
                    Complete 1 task today
                  </span>
                )}
              </div>

              {/* Single Real-Data Daily Reward Line */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.48, duration: 0.35 }}
                className="flex items-center justify-center gap-2 text-sm sm:text-base font-medium text-emerald-300 max-w-md mx-auto"
              >
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <MotionPrimitivesTextEffect text={dailyRewardLine} delay={0.5} />
              </motion.div>
            </motion.div>

            {/* 3-second Shimmer Progress Track */}
            <div className="pt-3 max-w-xs mx-auto">
              <div className="h-1 w-full rounded-full bg-slate-800/90 overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: WELCOME_DURATION_MS / 1000, ease: 'linear' }}
                  className="h-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400"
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
          transition={{ duration: 0.28 }}
          className="fixed inset-0 z-[90] bg-slate-950/82 backdrop-blur-xl flex items-center justify-center p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Byte Daily Reminder"
        >
          {/* Ambient Spotlight & React Bits Particles behind Byte Reminder */}
          <AceternitySpotlight className="opacity-40" />
          <ReactBitsParticles count={18} />

          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 28 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 22 }}
            transition={{ type: 'spring', damping: 21, stiffness: 240, delay: 0.12 }}
            className={`w-full max-w-md bg-slate-900/95 border rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 relative overflow-hidden transition-colors duration-300 ${activeEmotion.palette.ringClass}`}
          >
            <BackgroundBeams className="opacity-20" />
            <ReactBitsParticles count={10} />

            {/* Top Streak Row Beside Byte */}
            <div className="relative z-10 flex items-center justify-between gap-2">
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
              <div className="relative z-10 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2 text-xs text-amber-200 font-medium">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{streakInfo.warningText}</span>
              </div>
            )}

            {(voiceStatusMsg || voiceToast) && (
              <div className="relative z-10 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs text-sky-200 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0" />
                <span>{voiceStatusMsg || voiceToast}</span>
              </div>
            )}

            {/* Byte floats smoothly into center first, driven by Emotion Engine & Rive State Machine */}
            <div className="relative z-10 flex flex-col items-center text-center space-y-3">
              <motion.div
                initial={{ opacity: 0, scale: 0.48, y: 96 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', damping: 16, stiffness: 205 }}
                className="relative"
              >
                <motion.div
                  animate={{ y: [0, -activeEmotion.motion.bobAmplitude, 0] }}
                  transition={{
                    duration: activeEmotion.motion.bobDuration,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="w-28 h-28 flex items-center justify-center relative"
                >
                  <div
                    className={`absolute inset-2 rounded-full blur-xl pointer-events-none transition-colors duration-300 ${activeEmotion.palette.glowClass}`}
                  />
                  <EmotionAvatarCanvas
                    character="byte"
                    size={112}
                    mood={byteMood}
                    isSpeaking={isSpeakingVoice}
                    onClick={() => {
                      try {
                        if (phase === 'briefing' && currentLine) {
                          speakCurrentLine(currentLine);
                        } else {
                          setByteMood('greeting');
                        }
                      } catch (err: any) {
                        showLightweightVoiceToast(err?.message || 'Getting my voice ready');
                      }
                    }}
                  />
                </motion.div>
              </motion.div>

              {phase === 'ask' && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18, duration: 0.3 }}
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
                      className="py-2.5 px-4 rounded-xl bg-slate-800/95 hover:bg-slate-700 text-slate-100 font-bold text-sm border border-slate-600/80 shadow-[0_0_20px_rgba(148,163,184,0.22)] hover:shadow-[0_0_28px_rgba(148,163,184,0.38)] transition-all cursor-pointer"
                    >
                      No
                    </button>
                    <ShimmerButton
                      disabled={loadingBriefing}
                      onClick={handleAcceptPrompt}
                      background="rgba(14, 165, 233, 0.95)"
                      className="py-2.5 px-4 rounded-xl text-slate-950 font-black text-sm shadow-[0_0_24px_rgba(56,189,248,0.42)] hover:shadow-[0_0_32px_rgba(56,189,248,0.62)] transition-shadow justify-center"
                    >
                      <Check className="w-4 h-4" />
                      <span>{loadingBriefing ? 'Checking...' : 'Yes'}</span>
                    </ShimmerButton>
                  </div>
                </motion.div>
              )}

              {phase === 'briefing' && currentLine && (
                <motion.div
                  key={currentLine.id}
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: 'spring', damping: 22, stiffness: 260 }}
                  onClick={handleContinueLine}
                  className="w-full text-left p-4 rounded-2xl bg-slate-950/85 border border-white/10 hover:border-sky-500/40 transition-colors cursor-pointer space-y-2.5"
                >
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: 0.04 }}
                    className="flex items-center justify-between gap-2"
                  >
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
                      {currentLine.badge || activeEmotion.label}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakCurrentLine(currentLine);
                        }}
                        className="p-1 rounded-md text-sky-300 hover:bg-slate-800 cursor-pointer"
                        title="Read line aloud"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {lineIndex + 1} / {briefingLines.length}
                      </span>
                    </div>
                  </motion.div>

                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.26, delay: 0.1 }}
                    className="text-sm sm:text-base font-bold text-white leading-snug"
                  >
                    {currentLine.text}
                  </motion.p>

                  {currentLine.detail && (
                    <motion.p
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.26, delay: 0.18 }}
                      className="text-xs text-slate-300 leading-relaxed"
                    >
                      {currentLine.detail}
                    </motion.p>
                  )}

                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, delay: 0.24 }}
                    className="flex items-center justify-between gap-2 pt-2"
                  >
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
                  </motion.div>
                </motion.div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

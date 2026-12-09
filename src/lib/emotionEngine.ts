/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Emotion Engine
 * Classifies text mood from any Byte / Orion line and resolves:
 * - Rive state machine trigger (`idle`, `wave`, `speaking`, `celebration`, `confused`, `warning`)
 * - Kokoro-82M voice + speaking speed
 * - Visual color palette, glow aura, and motion profile for Byte & Orion
 */

export type EmotionMood =
  | 'greeting'
  | 'praise'
  | 'reminder'
  | 'warning'
  | 'stuck'
  | 'celebration';

export type RiveEmotionInput =
  | 'idle'
  | 'wave'
  | 'speaking'
  | 'celebration'
  | 'confused'
  | 'warning';

export interface EmotionPalette {
  primaryHex: string;
  secondaryHex: string;
  ringClass: string;
  glowClass: string;
  badgeClass: string;
  orbHex: number;
  orbEmissiveHex: number;
}

export interface EmotionMotionProfile {
  bobAmplitude: number;
  bobDuration: number;
  pulseScale: number;
  tiltDeg: number;
}

export interface EmotionProfile {
  mood: EmotionMood;
  riveInput: RiveEmotionInput;
  voiceId: string;
  speed: number;
  isHindi: boolean;
  label: string;
  palette: EmotionPalette;
  motion: EmotionMotionProfile;
}

export interface DetectEmotionOptions {
  explicitMood?: EmotionMood;
  isSpeaking?: boolean;
  isLoadingVoice?: boolean;
  toneHint?: 'info' | 'warning' | 'urgent' | 'clear';
  context?: 'welcome' | 'briefing' | 'tutor' | 'reminder' | 'general';
}

export const MOOD_VOICE_MAP: Record<EmotionMood, { voiceId: string; speed: number }> = {
  greeting: { voiceId: 'af_bella', speed: 1.0 },
  praise: { voiceId: 'af_sky', speed: 1.05 },
  reminder: { voiceId: 'am_adam', speed: 0.95 },
  warning: { voiceId: 'am_michael', speed: 0.9 },
  stuck: { voiceId: 'bf_emma', speed: 0.95 },
  celebration: { voiceId: 'af_sky', speed: 1.05 },
};

export const HINDI_VOICE_CONFIG = {
  voiceId: 'hf_alpha',
  speed: 1.0,
};

const MOOD_META: Record<
  EmotionMood,
  {
    riveInput: RiveEmotionInput;
    label: string;
    palette: EmotionPalette;
    motion: EmotionMotionProfile;
  }
> = {
  greeting: {
    riveInput: 'wave',
    label: 'Welcoming',
    palette: {
      primaryHex: '#38bdf8',
      secondaryHex: '#22d3ee',
      ringClass: 'border-sky-400/50',
      glowClass: 'bg-sky-500/25',
      badgeClass: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
      orbHex: 0x38bdf8,
      orbEmissiveHex: 0x0284c7,
    },
    motion: { bobAmplitude: 7, bobDuration: 2.5, pulseScale: 1.05, tiltDeg: 3 },
  },
  praise: {
    riveInput: 'celebration',
    label: 'Proud',
    palette: {
      primaryHex: '#34d399',
      secondaryHex: '#2dd4bf',
      ringClass: 'border-emerald-400/55',
      glowClass: 'bg-emerald-500/25',
      badgeClass: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35',
      orbHex: 0x34d399,
      orbEmissiveHex: 0x059669,
    },
    motion: { bobAmplitude: 9, bobDuration: 1.9, pulseScale: 1.08, tiltDeg: 4 },
  },
  reminder: {
    riveInput: 'speaking',
    label: 'Focused Brief',
    palette: {
      primaryHex: '#60a5fa',
      secondaryHex: '#818cf8',
      ringClass: 'border-indigo-400/50',
      glowClass: 'bg-indigo-500/25',
      badgeClass: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/35',
      orbHex: 0x6366f1,
      orbEmissiveHex: 0x4338ca,
    },
    motion: { bobAmplitude: 5, bobDuration: 2.8, pulseScale: 1.04, tiltDeg: 1.5 },
  },
  warning: {
    riveInput: 'warning',
    label: 'Urgent Alert',
    palette: {
      primaryHex: '#f59e0b',
      secondaryHex: '#fb7185',
      ringClass: 'border-amber-400/60',
      glowClass: 'bg-amber-500/30',
      badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
      orbHex: 0xf59e0b,
      orbEmissiveHex: 0xd97706,
    },
    motion: { bobAmplitude: 4, bobDuration: 1.4, pulseScale: 1.09, tiltDeg: -4 },
  },
  stuck: {
    riveInput: 'confused',
    label: 'Guiding Calmly',
    palette: {
      primaryHex: '#a78bfa',
      secondaryHex: '#38bdf8',
      ringClass: 'border-violet-400/55',
      glowClass: 'bg-violet-500/25',
      badgeClass: 'bg-violet-500/15 text-violet-200 border-violet-400/35',
      orbHex: 0xa855f7,
      orbEmissiveHex: 0x7e22ce,
    },
    motion: { bobAmplitude: 4, bobDuration: 3.1, pulseScale: 1.03, tiltDeg: -6 },
  },
  celebration: {
    riveInput: 'celebration',
    label: 'Celebrating',
    palette: {
      primaryHex: '#fbbf24',
      secondaryHex: '#34d399',
      ringClass: 'border-amber-300/60',
      glowClass: 'bg-emerald-400/30',
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
      orbHex: 0x10b981,
      orbEmissiveHex: 0xf59e0b,
    },
    motion: { bobAmplitude: 10, bobDuration: 1.7, pulseScale: 1.1, tiltDeg: 5 },
  },
};

export function detectMoodFromText(text: string, options?: DetectEmotionOptions): EmotionMood {
  if (options?.explicitMood) return options.explicitMood;
  if (options?.toneHint === 'urgent' || options?.toneHint === 'warning') return 'warning';
  if (options?.toneHint === 'clear') return 'celebration';

  const clean = (text || '').trim().toLowerCase();
  if (!clean) {
    return options?.context === 'welcome' ? 'greeting' : 'reminder';
  }

  // Warning / urgent / missed-streak alerts
  if (
    /\b(overdue|missed yesterday|streak ends|deadline|warning|urgent|alert|dropped below|low attendance|at risk|attention|failed|error)\b/.test(clean)
  ) {
    return 'warning';
  }

  // Celebration / milestone / clear day
  if (
    /\b(congrat|celebrat|unlocked|level up|day is clear|all caught up|streak increased|100%|perfect score|badge earned|reward)\b/.test(clean)
  ) {
    return 'celebration';
  }

  // Greeting
  if (
    /\b(good morning|good afternoon|good evening|welcome back|hello|hi there|hey|namaste|नमस्ते|नमस्कार|do i tell you something)\b/.test(clean) ||
    options?.context === 'welcome'
  ) {
    return 'greeting';
  }

  // Praise / encouragement
  if (
    /\b(great job|well done|awesome|excellent|brilliant|proud|nice work|keep going|amazing|nailed it|superb|correct)\b/.test(clean)
  ) {
    return 'praise';
  }

  // Stuck / confused / calm explanation
  if (
    /\b(stuck|confused|don't understand|dont understand|help me|weak in|struggling|explain|step by step|break down|tricky|hard|difficult|getting my voice ready)\b/.test(clean)
  ) {
    return 'stuck';
  }

  // Reminder (assignments, classes, tasks, agenda, schedule)
  return 'reminder';
}

export function resolveEmotionForLine(
  text: string,
  options?: DetectEmotionOptions
): EmotionProfile {
  const mood = detectMoodFromText(text, options);
  const meta = MOOD_META[mood];
  const isHindi = /[\u0900-\u097F]/.test(text || '');

  const voiceSpec = isHindi ? HINDI_VOICE_CONFIG : MOOD_VOICE_MAP[mood];

  let riveInput: RiveEmotionInput = meta.riveInput;
  if (options?.isSpeaking && mood === 'reminder') {
    riveInput = 'speaking';
  }

  return {
    mood,
    riveInput,
    voiceId: voiceSpec.voiceId,
    speed: voiceSpec.speed,
    isHindi,
    label: meta.label,
    palette: meta.palette,
    motion: meta.motion,
  };
}

export function getRiveInputForMood(mood?: string, isSpeaking = false): RiveEmotionInput {
  const m = (mood || '').toLowerCase();
  if (m === 'celebration' || m === 'correct_answer' || m === 'praise' || m === 'happy') {
    return 'celebration';
  }
  if (m === 'warning' || m === 'urgent' || m === 'recoverable_error' || m === 'incorrect_answer') {
    return 'warning';
  }
  if (m === 'confused' || m === 'stuck' || m === 'thinking') {
    return 'confused';
  }
  if (m === 'wave' || m === 'greeting' || m === 'encouraging') {
    return 'wave';
  }
  if (isSpeaking || m === 'speaking' || m === 'explaining' || m === 'talking' || m === 'reminder') {
    return 'speaking';
  }
  return 'idle';
}

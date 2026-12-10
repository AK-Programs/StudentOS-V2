/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Unified Agent Voice Service (Byte & Kreylis)
 * - Backed by agentVoiceService (0 MB SpeechSynthesis default + Phonon-TTS neural upgrade)
 * - Supports real-time streaming, barge-in, English mood-adaptive voices
 * - Completely free of Kokoro TTS / onnxruntime-web UI freezing
 */

import {
  agentVoiceService,
  parseMoodAndCleanText,
  ENGLISH_VOICE_CATALOG,
  type AgentVoiceMood,
  type PhononVoiceId,
} from './agentVoiceService';
import {
  resolveEmotionForLine,
  type DetectEmotionOptions,
  type EmotionMood,
  type EmotionProfile,
} from './emotionEngine';

export interface VoiceMeta {
  id: string;
  name: string;
  locale: string;
  gender: 'Female' | 'Male';
  displayName: string;
  language: 'en';
  accent: string;
  recommendedRole: string;
  sampleText: string;
}

export type KokoroVoiceMeta = VoiceMeta;
export type EdgeVoiceMeta = VoiceMeta;
export type EdgeVoiceOption = VoiceMeta;

export interface ByteVoicePreferences {
  voiceId: string;
  speed: number;
  autoSpeak: boolean;
  muted: boolean;
  preferredLanguage?: 'en' | 'hi' | 'mixed';
  englishVoiceId?: string;
  hindiVoiceId?: string;
}

export type BytePlaybackState = 'idle' | 'loading' | 'speaking' | 'paused' | 'error';

export interface ByteSpeakOptions {
  mood?: EmotionMood;
  voiceId?: string;
  speed?: number;
  toneHint?: DetectEmotionOptions['toneHint'];
  emotionContext?: string;
  onEmotionChange?: (profile: EmotionProfile) => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: Error) => void;
  onStatusMessage?: (msg: string | null) => void;
}

export const VOICE_CATALOG: VoiceMeta[] = ENGLISH_VOICE_CATALOG.map((v) => ({
  id: v.id,
  name: v.name,
  locale: 'en-US',
  gender: v.gender === 'male' ? 'Male' : 'Female',
  displayName: `${v.name} (${v.description})`,
  language: 'en',
  accent: 'Natural English',
  recommendedRole: v.mood,
  sampleText: 'Welcome to your focused learning workspace.',
}));

export const KOKORO_VOICE_CATALOG = VOICE_CATALOG;

const PREF_STORAGE_KEY = 'veylentra_byte_voice_prefs';

class ByteVoiceServiceWrapper {
  private subscribers = new Set<(state: BytePlaybackState) => void>();
  private emotionSubscribers = new Set<(profile: EmotionProfile | null) => void>();
  private statusSubscribers = new Set<(msg: string | null) => void>();
  private activeEmotion: EmotionProfile | null = null;
  private statusMessage: string | null = null;
  private currentState: BytePlaybackState = 'idle';
  private extraPrefs: Partial<ByteVoicePreferences> = {};

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(PREF_STORAGE_KEY);
        if (raw) {
          this.extraPrefs = JSON.parse(raw);
        }
      } catch {
        this.extraPrefs = {};
      }
    }

    agentVoiceService.subscribe(() => {
      const isSpeaking = agentVoiceService.getIsSpeaking();
      const isLoading = agentVoiceService.isModelLoading();
      const dlProgress = agentVoiceService.getDownloadProgress();
      const dlError = agentVoiceService.getDownloadError();

      if (isLoading) {
        const pct = dlProgress?.percent != null ? ` ${dlProgress.percent}%` : '';
        this.setStatusMessage(`Downloading AI voice...${pct}`);
      } else if (dlError) {
        this.setStatusMessage(dlError);
      } else if (!isSpeaking && this.statusMessage) {
        this.setStatusMessage(null);
      }

      const nextState: BytePlaybackState = isSpeaking
        ? 'speaking'
        : isLoading
        ? 'loading'
        : 'idle';
      if (nextState !== this.currentState) {
        this.currentState = nextState;
        this.subscribers.forEach((fn) => fn(nextState));
      }
    });
  }

  private setStatusMessage(msg: string | null) {
    if (this.statusMessage === msg) return;
    this.statusMessage = msg;
    this.statusSubscribers.forEach((fn) => fn(msg));
  }

  public subscribe(fn: (state: BytePlaybackState) => void): () => void {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  public subscribeEmotion(fn: (profile: EmotionProfile | null) => void): () => void {
    this.emotionSubscribers.add(fn);
    return () => this.emotionSubscribers.delete(fn);
  }

  public subscribeStatusMessage(fn: (msg: string | null) => void): () => void {
    this.statusSubscribers.add(fn);
    return () => this.statusSubscribers.delete(fn);
  }

  public getState(): BytePlaybackState {
    return this.currentState;
  }

  public getActiveEmotion(): EmotionProfile | null {
    return this.activeEmotion;
  }

  public getStatusMessage(): string | null {
    return this.statusMessage;
  }

  public getPreferences(): ByteVoicePreferences {
    const selected = agentVoiceService.getUserVoice('byte');
    return {
      voiceId: selected,
      speed: this.extraPrefs.speed ?? 1.0,
      autoSpeak: this.extraPrefs.autoSpeak ?? false,
      muted: agentVoiceService.isMuted(),
      preferredLanguage: this.extraPrefs.preferredLanguage ?? 'en',
      englishVoiceId: this.extraPrefs.englishVoiceId ?? selected,
      hindiVoiceId: this.extraPrefs.hindiVoiceId,
    };
  }

  public updatePreferences(partial: Partial<ByteVoicePreferences>): void {
    this.extraPrefs = { ...this.extraPrefs, ...partial };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PREF_STORAGE_KEY, JSON.stringify(this.extraPrefs));
      } catch {
        // ignore
      }
    }
    if (typeof partial.muted === 'boolean') {
      agentVoiceService.setMuted(partial.muted);
    }
    if (partial.voiceId) {
      const valid = ENGLISH_VOICE_CATALOG.some((v) => v.id === partial.voiceId) || partial.voiceId === 'auto';
      if (valid) {
        agentVoiceService.setUserVoice('byte', partial.voiceId as any);
      }
    }
  }

  public async previewVoice(voiceId?: string, _speed?: number): Promise<boolean> {
    const valid = ENGLISH_VOICE_CATALOG.find((v) => v.id === voiceId);
    const target = valid ? valid.id : 'default';
    return this.speak('Hello! I am Byte, ready to help with your study schedule.', {
      voiceId: target,
    });
  }

  public isMuted(): boolean {
    return agentVoiceService.isMuted();
  }

  public setMuted(muted: boolean): void {
    agentVoiceService.setMuted(muted);
  }

  public async preload(): Promise<boolean> {
    // Never auto-download Phonon on login; only download when user explicitly opts in.
    return true;
  }

  public async getVoices(): Promise<VoiceMeta[]> {
    return VOICE_CATALOG;
  }

  public async getAvailableVoices(): Promise<VoiceMeta[]> {
    return VOICE_CATALOG;
  }

  public stop(): void {
    agentVoiceService.stop();
    this.currentState = 'idle';
    this.setStatusMessage(null);
    this.activeEmotion = null;
    this.emotionSubscribers.forEach((fn) => fn(null));
    this.subscribers.forEach((fn) => fn('idle'));
  }

  public pause(): void {
    this.stop();
  }

  public resume(): void {
    // No-op for streaming audio
  }

  public async speak(rawText: string, options?: ByteSpeakOptions): Promise<boolean> {
    const { mood: parsedMood, cleanText } = parseMoodAndCleanText(rawText);
    const clean = cleanText.trim();
    if (!clean) return false;
    if (this.isMuted()) return false;

    const emotion = resolveEmotionForLine(clean, {
      explicitMood: (parsedMood as any) || options?.mood,
      toneHint: options?.toneHint,
      context: options?.emotionContext as DetectEmotionOptions['context'],
      isSpeaking: true,
    });

    this.activeEmotion = emotion;
    this.emotionSubscribers.forEach((fn) => fn(emotion));
    options?.onEmotionChange?.(emotion);

    const isValidPhononVoice =
      options?.voiceId && ENGLISH_VOICE_CATALOG.some((v) => v.id === options.voiceId);
    const voiceOverride = isValidPhononVoice ? (options!.voiceId as PhononVoiceId) : undefined;

    if (agentVoiceService.isHdVoiceEnabled() && !agentVoiceService.hasLoadedPhonon()) {
      const msg = 'Downloading AI voice...';
      this.setStatusMessage(msg);
      options?.onStatusMessage?.(msg);
    }

    return agentVoiceService.speak(rawText, {
      agent: 'byte',
      voiceOverride,
      onStart: () => {
        this.currentState = 'speaking';
        this.subscribers.forEach((fn) => fn('speaking'));
        options?.onStart?.();
      },
      onEnd: () => {
        this.currentState = 'idle';
        this.setStatusMessage(null);
        options?.onStatusMessage?.(null);
        this.subscribers.forEach((fn) => fn('idle'));
        options?.onEnd?.();
      },
      onError: (err) => {
        this.currentState = 'error';
        this.setStatusMessage(null);
        options?.onStatusMessage?.(null);
        this.subscribers.forEach((fn) => fn('error'));
        options?.onError?.(err instanceof Error ? err : new Error(String(err)));
      },
    });
  }
}

export const byteVoiceService = new ByteVoiceServiceWrapper();
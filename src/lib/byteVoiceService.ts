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

class ByteVoiceServiceWrapper {
  private subscribers = new Set<(state: BytePlaybackState) => void>();
  private emotionSubscribers = new Set<(profile: EmotionProfile | null) => void>();
  private activeEmotion: EmotionProfile | null = null;
  private statusMessage: string | null = null;
  private currentState: BytePlaybackState = 'idle';

  constructor() {
    agentVoiceService.subscribe(() => {
      const isSpeaking = agentVoiceService.getIsSpeaking();
      const isLoading = agentVoiceService.isModelLoading();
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

  public subscribe(fn: (state: BytePlaybackState) => void): () => void {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  public subscribeEmotion(fn: (profile: EmotionProfile | null) => void): () => void {
    this.emotionSubscribers.add(fn);
    return () => this.emotionSubscribers.delete(fn);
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

  public isMuted(): boolean {
    return agentVoiceService.isMuted();
  }

  public setMuted(muted: boolean): void {
    agentVoiceService.setMuted(muted);
  }

  public async preload(): Promise<boolean> {
    if (agentVoiceService.isHdVoiceEnabled()) {
      await agentVoiceService.loadPhononModel();
      return true;
    }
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
    this.statusMessage = null;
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
      context: options?.emotionContext,
      isSpeaking: true,
    });

    this.activeEmotion = emotion;
    this.emotionSubscribers.forEach((fn) => fn(emotion));
    options?.onEmotionChange?.(emotion);

    const voiceOverride = (options?.voiceId as PhononVoiceId) || undefined;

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
        this.subscribers.forEach((fn) => fn('idle'));
        options?.onEnd?.();
      },
      onError: (err) => {
        this.currentState = 'error';
        this.subscribers.forEach((fn) => fn('error'));
        options?.onError?.(err instanceof Error ? err : new Error(String(err)));
      },
    });
  }
}

export const byteVoiceService = new ByteVoiceServiceWrapper();
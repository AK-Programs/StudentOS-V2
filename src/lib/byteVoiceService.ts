/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS — Kokoro-Only Neural Voice Engine (`kokoro-js`)
 * - Byte & Orion speak exclusively via on-device Kokoro-82M (`kokoro-js`)
 * - No browser fallback voices or remote TTS servers
 * - Dynamically maps each line's emotion mood to Kokoro voice & speed via `emotionEngine`
 * - Shows `"Getting my voice ready"` status while Kokoro initializes and speaks once ready
 */

import {
  getKokoroStatus,
  preloadKokoroTts,
  subscribeKokoroStatus,
  synthesizeOnDeviceTts,
  type KokoroLoadStatus,
} from './onDeviceTts';
import {
  resolveEmotionForLine,
  type DetectEmotionOptions,
  type EmotionMood,
  type EmotionProfile,
} from './emotionEngine';

export interface KokoroVoiceMeta {
  id: string;
  name: string;
  locale: string;
  gender: 'Female' | 'Male';
  displayName: string;
  language: 'hi' | 'en' | 'mixed';
  accent: string;
  recommendedRole: string;
  sampleText: string;
}

export type EdgeVoiceMeta = KokoroVoiceMeta;
export type EdgeVoiceOption = KokoroVoiceMeta;

export interface ByteVoicePreferences {
  hindiVoiceId: string;
  englishVoiceId: string;
  speed: number;
  autoSpeak: boolean;
  preferredLanguage: 'en' | 'hi' | 'mixed';
  muted: boolean;
}

export type BytePlaybackState = 'idle' | 'loading' | 'speaking' | 'paused' | 'error';

const PREFS_STORAGE_KEY = 'studentos_byte_voice_prefs';

export const KOKORO_VOICE_CATALOG: KokoroVoiceMeta[] = [
  {
    id: 'af_bella',
    name: 'Bella',
    locale: 'en-US',
    gender: 'Female',
    displayName: 'Bella · Warm Greeting (Kokoro)',
    language: 'en',
    accent: 'Warm Natural English',
    recommendedRole: 'Greeting & Byte Primary',
    sampleText: 'Good morning! Welcome back to your focused learning workspace.',
  },
  {
    id: 'af_sky',
    name: 'Sky',
    locale: 'en-US',
    gender: 'Female',
    displayName: 'Sky · Praise & Celebration (Kokoro)',
    language: 'en',
    accent: 'Bright Expressive English',
    recommendedRole: 'Praise & Milestones',
    sampleText: 'Awesome work! Your learning streak just climbed another day.',
  },
  {
    id: 'am_adam',
    name: 'Adam',
    locale: 'en-US',
    gender: 'Male',
    displayName: 'Adam · Clear Reminder (Kokoro)',
    language: 'en',
    accent: 'Crisp Structured English',
    recommendedRole: 'Daily Reminders & Orion Briefs',
    sampleText: 'Here are the tasks and study sessions scheduled for your day.',
  },
  {
    id: 'am_michael',
    name: 'Michael',
    locale: 'en-US',
    gender: 'Male',
    displayName: 'Michael · Serious Warning (Kokoro)',
    language: 'en',
    accent: 'Grounded Alert English',
    recommendedRole: 'Overdue & Streak Warnings',
    sampleText: 'Complete one real task today or your active study streak ends.',
  },
  {
    id: 'bf_emma',
    name: 'Emma',
    locale: 'en-GB',
    gender: 'Female',
    displayName: 'Emma · Calm Explanation (Kokoro)',
    language: 'en',
    accent: 'Calm British English',
    recommendedRole: 'Step-by-step Guidance & Stuck Support',
    sampleText: 'Let us break this concept down calmly, one clear step at a time.',
  },
  {
    id: 'hf_alpha',
    name: 'Alpha',
    locale: 'hi-IN',
    gender: 'Female',
    displayName: 'Alpha · Hindi Companion (Kokoro)',
    language: 'hi',
    accent: 'Hindi / Mixed Hinglish',
    recommendedRole: 'Hindi Dialogue',
    sampleText: 'नमस्ते! मैं बाइट हूँ, आपकी पढ़ाई में मदद करने के लिए तैयार।',
  },
];

const VALID_KOKORO_VOICES = new Set(KOKORO_VOICE_CATALOG.map((v) => v.id));

export const DEFAULT_VOICE_PREFERENCES: ByteVoicePreferences = {
  hindiVoiceId: 'hf_alpha',
  englishVoiceId: 'af_bella',
  speed: 1.0,
  autoSpeak: true,
  preferredLanguage: 'mixed',
  muted: false,
};

export interface ByteSpeakOptions {
  voiceId?: string;
  speed?: number;
  mood?: EmotionMood;
  emotionContext?: DetectEmotionOptions['context'];
  toneHint?: DetectEmotionOptions['toneHint'];
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: Error) => void;
  onStatusMessage?: (message: string | null) => void;
  onEmotionChange?: (profile: EmotionProfile) => void;
}

class ByteVoiceService {
  private currentAudio: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private activeSpeakToken = 0;
  private lastSpokenText = '';
  private state: BytePlaybackState = 'idle';
  private statusMessage: string | null = null;
  private activeEmotion: EmotionProfile | null = null;
  private listeners = new Set<(state: BytePlaybackState) => void>();
  private statusListeners = new Set<(msg: string | null) => void>();
  private emotionListeners = new Set<(profile: EmotionProfile | null) => void>();
  private prefs: ByteVoicePreferences = { ...DEFAULT_VOICE_PREFERENCES };

  constructor() {
    this.loadPreferences();
    subscribeKokoroStatus((status: KokoroLoadStatus) => {
      if (status === 'loading' && this.state === 'loading') {
        this.setStatusMessage('Getting my voice ready');
      } else if (status === 'ready' && this.statusMessage === 'Getting my voice ready') {
        this.setStatusMessage(null);
      }
    });
  }

  public getPreferences(): ByteVoicePreferences {
    return { ...this.prefs };
  }

  public updatePreferences(partial: Partial<ByteVoicePreferences>) {
    this.prefs = { ...this.prefs, ...partial };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(this.prefs));
      }
    } catch {
      // ignore storage errors
    }
  }

  private loadPreferences() {
    try {
      if (typeof localStorage === 'undefined') return;
      const stored = localStorage.getItem(PREFS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        const hindiVoiceId = VALID_KOKORO_VOICES.has(parsed?.hindiVoiceId)
          ? parsed.hindiVoiceId
          : DEFAULT_VOICE_PREFERENCES.hindiVoiceId;
        const englishVoiceId = VALID_KOKORO_VOICES.has(parsed?.englishVoiceId)
          ? parsed.englishVoiceId
          : DEFAULT_VOICE_PREFERENCES.englishVoiceId;
        this.prefs = {
          ...DEFAULT_VOICE_PREFERENCES,
          ...parsed,
          hindiVoiceId,
          englishVoiceId,
        };
      }
    } catch {
      // ignore storage errors
    }
  }

  public getState(): BytePlaybackState {
    return this.state;
  }

  public getStatusMessage(): string | null {
    return this.statusMessage;
  }

  public getActiveEmotion(): EmotionProfile | null {
    return this.activeEmotion;
  }

  public isFallbackActive(): boolean {
    return false;
  }

  public subscribe(listener: (state: BytePlaybackState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public subscribeStatusMessage(listener: (msg: string | null) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  public subscribeEmotion(listener: (profile: EmotionProfile | null) => void): () => void {
    this.emotionListeners.add(listener);
    return () => this.emotionListeners.delete(listener);
  }

  private setState(newState: BytePlaybackState) {
    this.state = newState;
    this.listeners.forEach((fn) => {
      try {
        fn(newState);
      } catch {
        // ignore listener error
      }
    });
  }

  private setStatusMessage(msg: string | null) {
    this.statusMessage = msg;
    this.statusListeners.forEach((fn) => {
      try {
        fn(msg);
      } catch {
        // ignore listener error
      }
    });
  }

  private setActiveEmotion(profile: EmotionProfile | null) {
    this.activeEmotion = profile;
    this.emotionListeners.forEach((fn) => {
      try {
        fn(profile);
      } catch {
        // ignore listener error
      }
    });
  }

  public async preload(): Promise<boolean> {
    return preloadKokoroTts();
  }

  public async getVoices(): Promise<KokoroVoiceMeta[]> {
    return KOKORO_VOICE_CATALOG;
  }

  public async getAvailableVoices(): Promise<KokoroVoiceMeta[]> {
    return KOKORO_VOICE_CATALOG;
  }

  public stop() {
    this.activeSpeakToken += 1;

    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        this.currentAudio.src = '';
      } catch {
        // ignore cleanup errors
      }
      this.currentAudio = null;
    }

    if (this.currentObjectUrl && this.currentObjectUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(this.currentObjectUrl);
      } catch {
        // ignore
      }
    }
    this.currentObjectUrl = null;
    this.setStatusMessage(null);
    this.setActiveEmotion(null);
    this.setState('idle');
  }

  public pause() {
    if (this.currentAudio && !this.currentAudio.paused) {
      this.currentAudio.pause();
      this.setState('paused');
    }
  }

  public resume() {
    if (this.currentAudio && this.currentAudio.paused) {
      this.currentAudio
        .play()
        .then(() => {
          this.setState('speaking');
        })
        .catch((err) => {
          console.warn('[ByteVoice] Audio resume prevented:', err);
        });
    }
  }

  /**
   * Speaks exclusively via Kokoro-82M using emotion-matched voice and speed.
   * Always uses on-device neural synthesis without switching engines.
   */
  public async speak(text: string, options?: ByteSpeakOptions): Promise<boolean> {
    const clean = (text || '').trim();
    if (!clean) return false;
    if (this.prefs.muted) return false;

    this.stop();
    const token = this.activeSpeakToken;
    this.lastSpokenText = clean;

    const emotion = resolveEmotionForLine(clean, {
      explicitMood: options?.mood,
      toneHint: options?.toneHint,
      context: options?.emotionContext,
      isSpeaking: true,
    });

    this.setActiveEmotion(emotion);
    options?.onEmotionChange?.(emotion);

    const requestedVoice =
      options?.voiceId && VALID_KOKORO_VOICES.has(options.voiceId)
        ? options.voiceId
        : emotion.voiceId;

    const speed =
      typeof options?.speed === 'number' && Number.isFinite(options.speed)
        ? options.speed
        : emotion.speed;

    this.setState('loading');
    if (getKokoroStatus() !== 'ready') {
      this.setStatusMessage('Getting my voice ready');
      options?.onStatusMessage?.('Getting my voice ready');
    }

    try {
      const audioBlob = await synthesizeOnDeviceTts(clean, {
        engine: 'kokoro',
        voice: requestedVoice,
        speed,
      });

      if (token !== this.activeSpeakToken) {
        return false;
      }

      this.setStatusMessage(null);
      options?.onStatusMessage?.(null);

      if (!audioBlob) {
        const err = new Error('Kokoro voice could not generate audio yet.');
        this.setState('error');
        options?.onError?.(err);
        return false;
      }

      const objectUrl = URL.createObjectURL(audioBlob);
      this.currentObjectUrl = objectUrl;

      const audio = new Audio(objectUrl);
      this.currentAudio = audio;
      audio.playbackRate = 1.0;

      return await new Promise<boolean>((resolve) => {
        audio.onplay = () => {
          if (token !== this.activeSpeakToken) return;
          this.setState('speaking');
          options?.onStart?.();
        };

        audio.onended = () => {
          if (token !== this.activeSpeakToken) {
            resolve(false);
            return;
          }
          this.stop();
          options?.onEnd?.();
          resolve(true);
        };

        audio.onerror = () => {
          const playError = new Error('Kokoro audio playback failed.');
          console.error('[ByteVoice] Audio element playback failed for Kokoro blob.');
          if (token === this.activeSpeakToken) {
            this.stop();
            this.setState('error');
            options?.onError?.(playError);
          }
          resolve(false);
        };

        audio.play().catch((playErr) => {
          const errObj = playErr instanceof Error ? playErr : new Error(String(playErr));
          console.error('[ByteVoice] Kokoro audio playback rejected:', errObj);
          if (token === this.activeSpeakToken) {
            this.stop();
            this.setState('error');
            options?.onError?.(errObj);
          }
          resolve(false);
        });
      });
    } catch (err) {
      const errObj = err instanceof Error ? err : new Error(String(err));
      console.error('[ByteVoice] Kokoro synthesis error:', errObj);
      if (token === this.activeSpeakToken) {
        this.setStatusMessage(null);
        options?.onStatusMessage?.(null);
        this.setState('error');
        options?.onError?.(errObj);
      }
      return false;
    }
  }

  public replay(options?: { speed?: number; onEnd?: () => void }) {
    if (this.lastSpokenText) {
      void this.speak(this.lastSpokenText, options);
    }
  }

  public async previewVoice(voiceId: string, speed = 1.0): Promise<void> {
    const catalog = await this.getVoices();
    const voice = catalog.find((v) => v.id === voiceId) || catalog[0];
    await this.speak(voice.sampleText, { voiceId: voice.id, speed });
  }
}

export const byteVoiceService = new ByteVoiceService();
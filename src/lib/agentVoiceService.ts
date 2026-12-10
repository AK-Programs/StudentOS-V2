/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Veylentra Agent Voice Engine (Byte & Kreylis)
 * - Zero-Data Default (0 MB Download): Native browser window.speechSynthesis
 * - Opt-In Neural Upgrade: Phonon-TTS (PhononTTS.load({ lang: 'en' })) cached in browser Cache API
 * - Real-time streaming playback piped to 24 kHz mono Web Audio AudioContext
 * - AnalyserNode integration for real-time visualizer amplitude & orb animation
 * - AbortController barge-in: Stops immediately mid-sentence on stop or mic activation
 * - English-only voices: default, easton, zoey, harper, maeve, freya, azelma
 * - Mood tag parsing: [CALM], [EXCITED], [SERIOUS], [ENCOURAGING], [CURIOUS], [ALERT]
 */

import { PhononTTS, type SpeechStream } from 'phonon-tts';

export type AgentVoiceMood =
  | 'calm'
  | 'excited'
  | 'serious'
  | 'encouraging'
  | 'curious'
  | 'alert';

export type PhononVoiceId =
  | 'default'
  | 'easton'
  | 'zoey'
  | 'harper'
  | 'maeve'
  | 'freya'
  | 'azelma';

export type UserVoiceSelection = 'auto' | PhononVoiceId;

export interface VoiceMeta {
  id: PhononVoiceId;
  name: string;
  mood: AgentVoiceMood;
  description: string;
  gender: 'female' | 'male' | 'neutral';
  pitch: number;
  rate: number;
}

export const ENGLISH_VOICE_CATALOG: VoiceMeta[] = [
  {
    id: 'default',
    name: 'Default English',
    mood: 'calm',
    description: 'Balanced clear educational tone',
    gender: 'neutral',
    pitch: 1.0,
    rate: 1.0,
  },
  {
    id: 'easton',
    name: 'Easton',
    mood: 'calm',
    description: 'Calm, grounded & composed explanation',
    gender: 'male',
    pitch: 0.95,
    rate: 0.95,
  },
  {
    id: 'zoey',
    name: 'Zoey',
    mood: 'excited',
    description: 'Bright, joyful & celebratory praise',
    gender: 'female',
    pitch: 1.15,
    rate: 1.05,
  },
  {
    id: 'harper',
    name: 'Harper',
    mood: 'encouraging',
    description: 'Warm, empathetic & motivational guidance',
    gender: 'female',
    pitch: 1.0,
    rate: 1.0,
  },
  {
    id: 'maeve',
    name: 'Maeve',
    mood: 'alert',
    description: 'Sharp, urgent & clear warning delivery',
    gender: 'female',
    pitch: 1.05,
    rate: 1.1,
  },
  {
    id: 'freya',
    name: 'Freya',
    mood: 'curious',
    description: 'Inquisitive, thoughtful & engaging inquiry',
    gender: 'female',
    pitch: 1.1,
    rate: 1.0,
  },
  {
    id: 'azelma',
    name: 'Azelma',
    mood: 'serious',
    description: 'Firm, authoritative & disciplined instruction',
    gender: 'female',
    pitch: 0.88,
    rate: 0.92,
  },
];

export const MOOD_VOICE_MAP: Record<AgentVoiceMood, PhononVoiceId> = {
  calm: 'easton',
  excited: 'zoey',
  encouraging: 'harper',
  curious: 'freya',
  serious: 'azelma',
  alert: 'maeve',
};

// Storage Keys
export const STORAGE_KEY_VOICE_OPT_IN = 'veylentra_voice_opt_in_choice'; // 'accepted' | 'declined'
export const STORAGE_KEY_VOICE_HD_ENABLED = 'veylentra_voice_hd_enabled'; // 'true' | 'false'
export const STORAGE_KEY_VOICE_BYTE = 'veylentra_voice_selected_byte';
export const STORAGE_KEY_VOICE_KREYLIS = 'veylentra_voice_selected_kreylis';
export const STORAGE_KEY_VOICE_MUTED = 'veylentra_voice_muted';

/**
 * Strips the initial mood tag [MOOD] from text and returns both the detected mood and clean text.
 */
export function parseMoodAndCleanText(rawText: string): {
  mood: AgentVoiceMood;
  cleanText: string;
} {
  if (!rawText) return { mood: 'calm', cleanText: '' };

  const match = rawText.match(/^\s*\[(CALM|EXCITED|SERIOUS|ENCOURAGING|CURIOUS|ALERT)\]\s*/i);
  if (match) {
    const rawTag = match[1].toLowerCase();
    const mood: AgentVoiceMood =
      rawTag === 'excited'
        ? 'excited'
        : rawTag === 'serious'
        ? 'serious'
        : rawTag === 'encouraging'
        ? 'encouraging'
        : rawTag === 'curious'
        ? 'curious'
        : rawTag === 'alert'
        ? 'alert'
        : 'calm';

    const clean = rawText.replace(/^\s*\[(CALM|EXCITED|SERIOUS|ENCOURAGING|CURIOUS|ALERT)\]\s*/i, '').trim();
    return { mood, cleanText: clean };
  }

  // Fallback heuristic classification if no tag is present
  const lower = rawText.toLowerCase();
  let fallbackMood: AgentVoiceMood = 'calm';
  if (/congratulations|awesome|great job|streak maintained|well done|excellent|bravo/i.test(lower)) {
    fallbackMood = 'excited';
  } else if (/warning|overdue|streak ends|immediate attention|critical|deadline passed/i.test(lower)) {
    fallbackMood = 'alert';
  } else if (/important note|strict policy|attendance requirement|exam rule/i.test(lower)) {
    fallbackMood = 'serious';
  } else if (/you can do it|keep going|don't worry|let's practice|take your time/i.test(lower)) {
    fallbackMood = 'encouraging';
  } else if (/wondering|have you considered|what do you think|how does that work|why do/i.test(lower)) {
    fallbackMood = 'curious';
  }

  return { mood: fallbackMood, cleanText: rawText.trim() };
}

/**
 * Resolves the voice ID to use given the user selection and detected mood.
 */
export function resolveTargetVoice(
  userSelection: UserVoiceSelection,
  mood: AgentVoiceMood
): PhononVoiceId {
  if (userSelection && userSelection !== 'auto') {
    return userSelection;
  }
  return MOOD_VOICE_MAP[mood] || 'default';
}

class AgentVoiceService {
  private phononInstance: PhononTTS | null = null;
  private isPhononLoading = false;
  private phononLoadPromise: Promise<PhononTTS | null> | null = null;

  private audioCtx: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private activeSources: AudioBufferSourceNode[] = [];
  private activeStream: SpeechStream | null = null;
  private activeAbortController: AbortController | null = null;

  private isSpeaking = false;
  private currentAudioLevel = 0;
  private animFrameId: number | null = null;
  private simulatedSpeechInterval: ReturnType<typeof setInterval> | null = null;

  private subscribers = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      // Check if user previously enabled HD voice
      const hdStored = localStorage.getItem(STORAGE_KEY_VOICE_HD_ENABLED);
      if (hdStored === 'true') {
        void this.loadPhononModel();
      }
    }
  }

  public subscribe(cb: () => void): () => void {
    this.subscribers.add(cb);
    return () => this.subscribers.delete(cb);
  }

  private notify() {
    this.subscribers.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
  }

  public isMuted(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEY_VOICE_MUTED) === 'true';
  }

  public setMuted(muted: boolean): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEY_VOICE_MUTED, muted ? 'true' : 'false');
    if (muted) {
      this.stop();
    }
    this.notify();
  }

  public getOptInChoice(): 'accepted' | 'declined' | null {
    if (typeof window === 'undefined') return null;
    return (localStorage.getItem(STORAGE_KEY_VOICE_OPT_IN) as any) || null;
  }

  public setOptInChoice(choice: 'accepted' | 'declined'): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEY_VOICE_OPT_IN, choice);
    if (choice === 'accepted') {
      localStorage.setItem(STORAGE_KEY_VOICE_HD_ENABLED, 'true');
      void this.loadPhononModel();
    } else {
      localStorage.setItem(STORAGE_KEY_VOICE_HD_ENABLED, 'false');
    }
    this.notify();
  }

  public isHdVoiceEnabled(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEY_VOICE_HD_ENABLED) === 'true';
  }

  public setHdVoiceEnabled(enabled: boolean): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEY_VOICE_HD_ENABLED, enabled ? 'true' : 'false');
    if (enabled) {
      localStorage.setItem(STORAGE_KEY_VOICE_OPT_IN, 'accepted');
      void this.loadPhononModel();
    }
    this.notify();
  }

  public getUserVoice(agent: 'byte' | 'kreylis'): UserVoiceSelection {
    if (typeof window === 'undefined') return 'auto';
    const key = agent === 'byte' ? STORAGE_KEY_VOICE_BYTE : STORAGE_KEY_VOICE_KREYLIS;
    return (localStorage.getItem(key) as UserVoiceSelection) || 'auto';
  }

  public setUserVoice(agent: 'byte' | 'kreylis', voice: UserVoiceSelection): void {
    if (typeof window === 'undefined') return;
    const key = agent === 'byte' ? STORAGE_KEY_VOICE_BYTE : STORAGE_KEY_VOICE_KREYLIS;
    localStorage.setItem(key, voice);
    this.notify();
  }

  public isModelLoading(): boolean {
    return this.isPhononLoading;
  }

  public getIsSpeaking(): boolean {
    return this.isSpeaking;
  }

  public getAudioLevel(): number {
    return this.currentAudioLevel;
  }

  /**
   * Loads the Phonon neural TTS model into browser cache.
   */
  public async loadPhononModel(): Promise<PhononTTS | null> {
    if (this.phononInstance) return this.phononInstance;
    if (this.phononLoadPromise) return this.phononLoadPromise;
    if (typeof window === 'undefined') return null;

    this.isPhononLoading = true;
    this.notify();

    this.phononLoadPromise = (async () => {
      try {
        const instance = await PhononTTS.load({
          lang: 'en',
          cache: true,
          quant: 'q8',
        });
        this.phononInstance = instance;
        this.isPhononLoading = false;
        this.notify();
        return instance;
      } catch (err) {
        console.warn('[AgentVoiceService] PhononTTS load failed, falling back to browser synthesis:', err);
        this.isPhononLoading = false;
        this.phononLoadPromise = null;
        this.notify();
        return null;
      }
    })();

    return this.phononLoadPromise;
  }

  private initAudioChain(): { ctx: AudioContext; analyser: AnalyserNode } {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioCtxClass({ sampleRate: 24000 });
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.connect(this.audioCtx.destination);
      this.analyserNode = analyser;
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return { ctx: this.audioCtx, analyser: this.analyserNode! };
  }

  private startVisualizerLoop() {
    if (this.animFrameId) return;

    const dataArray = new Uint8Array(128);
    const update = () => {
      if (!this.isSpeaking) {
        this.currentAudioLevel = 0;
        this.animFrameId = null;
        this.notify();
        return;
      }

      if (this.analyserNode) {
        this.analyserNode.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        this.currentAudioLevel = Math.min(1, avg / 128);
      }

      this.animFrameId = requestAnimationFrame(update);
    };

    this.animFrameId = requestAnimationFrame(update);
  }

  private stopVisualizerLoop() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.simulatedSpeechInterval) {
      clearInterval(this.simulatedSpeechInterval);
      this.simulatedSpeechInterval = null;
    }
    this.currentAudioLevel = 0;
  }

  /**
   * Immediate barge-in: cancel any running stream, stop active Web Audio nodes, cancel speechSynthesis.
   */
  public stop(): void {
    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {
        // ignore
      }
      this.activeAbortController = null;
    }

    if (this.activeStream) {
      try {
        this.activeStream.cancel();
      } catch {
        // ignore
      }
      this.activeStream = null;
    }

    // Stop Web Audio nodes
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources = [];

    // Cancel browser synthesis
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    this.isSpeaking = false;
    this.stopVisualizerLoop();
    this.notify();
  }

  /**
   * Speaks the provided text using either Phonon-TTS (if HD enabled) or native browser SpeechSynthesis.
   * Strips [MOOD] tags, maps mood to voice, supports barge-in cancellation.
   */
  public async speak(
    rawText: string,
    options?: {
      agent?: 'byte' | 'kreylis';
      voiceOverride?: PhononVoiceId;
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (err: any) => void;
    }
  ): Promise<boolean> {
    const { mood, cleanText } = parseMoodAndCleanText(rawText);
    if (!cleanText.trim()) return false;
    if (this.isMuted()) return false;

    // Interrupt any existing speech
    this.stop();

    const agent = options?.agent || 'byte';
    const userChoice = options?.voiceOverride || this.getUserVoice(agent);
    const targetVoiceId = resolveTargetVoice(userChoice, mood);
    const voiceMeta =
      ENGLISH_VOICE_CATALOG.find((v) => v.id === targetVoiceId) || ENGLISH_VOICE_CATALOG[0];

    this.isSpeaking = true;
    this.notify();
    options?.onStart?.();

    // Check if HD Neural voice is enabled and model is loaded
    const useHd = this.isHdVoiceEnabled();
    let phonon = this.phononInstance;

    if (useHd && !phonon) {
      phonon = await this.loadPhononModel();
    }

    if (useHd && phonon) {
      try {
        return await this.speakWithPhonon(cleanText, targetVoiceId, options);
      } catch (err) {
        console.warn('[AgentVoiceService] Phonon streaming failed, falling back to speech synthesis:', err);
      }
    }

    // Default 0 MB Native Browser SpeechSynthesis
    return this.speakWithNativeSpeech(cleanText, voiceMeta, options);
  }

  /**
   * Off-thread WASM streaming via PhononTTS into Web Audio context.
   */
  private async speakWithPhonon(
    text: string,
    voiceId: PhononVoiceId,
    options?: { onEnd?: () => void; onError?: (err: any) => void }
  ): Promise<boolean> {
    if (!this.phononInstance) return false;

    const { ctx, analyser } = this.initAudioChain();
    const abortCtrl = new AbortController();
    this.activeAbortController = abortCtrl;

    this.startVisualizerLoop();

    try {
      const stream = this.phononInstance.stream(text, {
        voice: voiceId === 'default' ? undefined : voiceId,
        signal: abortCtrl.signal,
      });
      this.activeStream = stream;

      let nextStartTime = ctx.currentTime;

      for await (const chunk of stream) {
        if (abortCtrl.signal.aborted) break;

        const buffer = ctx.createBuffer(1, chunk.length, 24000);
        buffer.copyToChannel(chunk, 0);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(analyser);

        const scheduledTime = Math.max(ctx.currentTime, nextStartTime);
        source.start(scheduledTime);
        this.activeSources.push(source);

        nextStartTime = scheduledTime + buffer.duration;
      }

      await stream.done;

      // Wait until audio buffer finishes playing
      const remainingTimeMs = Math.max(0, (nextStartTime - ctx.currentTime) * 1000);
      await new Promise((r) => setTimeout(r, remainingTimeMs));

      this.isSpeaking = false;
      this.stopVisualizerLoop();
      this.notify();
      options?.onEnd?.();
      return true;
    } catch (err: any) {
      if (abortCtrl.signal.aborted) {
        return false;
      }
      this.isSpeaking = false;
      this.stopVisualizerLoop();
      this.notify();
      options?.onError?.(err);
      return false;
    }
  }

  /**
   * 0 MB Native Browser SpeechSynthesis fallback.
   */
  private speakWithNativeSpeech(
    text: string,
    meta: VoiceMeta,
    options?: { onEnd?: () => void; onError?: (err: any) => void }
  ): Promise<boolean> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.isSpeaking = false;
      this.notify();
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.pitch = meta.pitch;
      utterance.rate = meta.rate;

      // Find closest native English voice
      const voices = window.speechSynthesis.getVoices();
      const englishVoices = voices.filter((v) => v.lang.startsWith('en'));

      if (englishVoices.length > 0) {
        if (meta.gender === 'male') {
          const male = englishVoices.find((v) => /male|david|george|daniel/i.test(v.name));
          if (male) utterance.voice = male;
        } else if (meta.gender === 'female') {
          const female = englishVoices.find((v) => /female|samantha|zira|karen|victoria/i.test(v.name));
          if (female) utterance.voice = female;
        } else {
          utterance.voice = englishVoices[0];
        }
      }

      // Simulate subtle audio level pulsing for visualizer
      let tick = 0;
      this.simulatedSpeechInterval = setInterval(() => {
        tick++;
        this.currentAudioLevel = 0.25 + 0.45 * Math.abs(Math.sin(tick * 0.4));
        this.notify();
      }, 100);

      utterance.onstart = () => {
        this.isSpeaking = true;
        this.notify();
      };

      utterance.onend = () => {
        this.isSpeaking = false;
        this.stopVisualizerLoop();
        this.notify();
        options?.onEnd?.();
        resolve(true);
      };

      utterance.onerror = (err) => {
        this.isSpeaking = false;
        this.stopVisualizerLoop();
        this.notify();
        options?.onError?.(err);
        resolve(false);
      };

      window.speechSynthesis.speak(utterance);
    });
  }
}

export const agentVoiceService = new AgentVoiceService();

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Unified Veylentra Agent Voice Engine (Byte & Kreylis)
 * - Zero-Data Default (0 MB Download): Native browser window.speechSynthesis
 * - Opt-In Neural Upgrade: Phonon-TTS (PhononTTS.load({ lang: 'en' })) cached in browser Cache API
 * - Real-time streaming playback piped to Web Audio AudioContext (resampling to ctx.sampleRate if needed)
 * - AnalyserNode integration for real-time visualizer amplitude & orb animation
 * - AbortController barge-in: Stops immediately mid-sentence on stop or mic activation
 * - 16 verified English voices from gradium/phonon-voices (Easton, Micah, Trevor, Russell, Alfie, Hugh, Edwin, Spencer, Zoey, Harper, Delia, Everly, Hadley, Maeve, Freya, Pippa)
 * - Mood tag parsing: [CALM], [EXCITED], [SERIOUS], [ENCOURAGING], [CURIOUS], [ALERT]
 */

import { PhononTTS, type SpeechStream } from './phonon-tts';

export type AgentVoiceMood =
  | 'calm'
  | 'excited'
  | 'serious'
  | 'encouraging'
  | 'curious'
  | 'alert';

export type PhononVoiceId =
  | 'Easton'
  | 'Micah'
  | 'Trevor'
  | 'Russell'
  | 'Alfie'
  | 'Hugh'
  | 'Edwin'
  | 'Spencer'
  | 'Zoey'
  | 'Harper'
  | 'Delia'
  | 'Everly'
  | 'Hadley'
  | 'Maeve'
  | 'Freya'
  | 'Pippa';

export type UserVoiceSelection = 'auto' | PhononVoiceId;

export interface VoiceMeta {
  id: PhononVoiceId;
  name: PhononVoiceId;
  mood: AgentVoiceMood;
  description: string;
  gender: 'female' | 'male';
  accent: 'American' | 'British';
  pitch: number;
  rate: number;
  phononVoiceUrl: string;
}

const PHONON_VOICE_BASE = 'https://huggingface.co/gradium/phonon-voices/resolve/main/voices';

export const ENGLISH_VOICE_CATALOG: VoiceMeta[] = [
  // Male — American
  {
    id: 'Easton',
    name: 'Easton',
    mood: 'calm',
    description: 'Male · American · Crisp, grounded explanation',
    gender: 'male',
    accent: 'American',
    pitch: 0.92,
    rate: 0.96,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/LMDIYE0Oa377Qh6Z.safetensors`,
  },
  {
    id: 'Micah',
    name: 'Micah',
    mood: 'calm',
    description: 'Male · American · Buoyant, clear focus tone',
    gender: 'male',
    accent: 'American',
    pitch: 0.88,
    rate: 0.96,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/40QrMVgAxFiUnP9f.safetensors`,
  },
  {
    id: 'Trevor',
    name: 'Trevor',
    mood: 'encouraging',
    description: 'Male · American · Warm, resonant coaching',
    gender: 'male',
    accent: 'American',
    pitch: 0.9,
    rate: 0.98,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/0zLApsZfVLLNaEGl.safetensors`,
  },
  {
    id: 'Russell',
    name: 'Russell',
    mood: 'serious',
    description: 'Male · American · Energetic voice for reminders',
    gender: 'male',
    accent: 'American',
    pitch: 0.88,
    rate: 0.96,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/_6Aslh2DxfmnRLmP.safetensors`,
  },
  // Male — British
  {
    id: 'Alfie',
    name: 'Alfie',
    mood: 'curious',
    description: 'Male · British · Crisp, engaged inquiry',
    gender: 'male',
    accent: 'British',
    pitch: 0.94,
    rate: 1.0,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/X6NceqF285Gr04gb.safetensors`,
  },
  {
    id: 'Hugh',
    name: 'Hugh',
    mood: 'calm',
    description: 'Male · British · Soft, attentive narrator',
    gender: 'male',
    accent: 'British',
    pitch: 0.9,
    rate: 0.96,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/YyKcxPG7iIgS3jsK.safetensors`,
  },
  {
    id: 'Edwin',
    name: 'Edwin',
    mood: 'serious',
    description: 'Male · British · Firm, articulate mentor',
    gender: 'male',
    accent: 'British',
    pitch: 0.92,
    rate: 0.98,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/zUCxzrOrugTSis03.safetensors`,
  },
  {
    id: 'Spencer',
    name: 'Spencer',
    mood: 'alert',
    description: 'Male · British · Patient, clear warning delivery',
    gender: 'male',
    accent: 'British',
    pitch: 0.9,
    rate: 1.0,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/JOW0vchyswkQUMDS.safetensors`,
  },
  // Female — American
  {
    id: 'Zoey',
    name: 'Zoey',
    mood: 'excited',
    description: 'Female · American · Upbeat celebratory praise',
    gender: 'female',
    accent: 'American',
    pitch: 1.1,
    rate: 1.04,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/NbpkqMVS3CJeq2j8.safetensors`,
  },
  {
    id: 'Harper',
    name: 'Harper',
    mood: 'encouraging',
    description: 'Female · American · Confident, friendly guidance',
    gender: 'female',
    accent: 'American',
    pitch: 1.02,
    rate: 1.0,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/4SZHfMpw-p46Ywgs.safetensors`,
  },
  {
    id: 'Delia',
    name: 'Delia',
    mood: 'serious',
    description: 'Female · American · Grounded, direct instruction',
    gender: 'female',
    accent: 'American',
    pitch: 0.96,
    rate: 0.96,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/nGzMHMPAWGaJFHOo.safetensors`,
  },
  {
    id: 'Everly',
    name: 'Everly',
    mood: 'calm',
    description: 'Female · American · Soft, relaxed explanation',
    gender: 'female',
    accent: 'American',
    pitch: 1.0,
    rate: 0.98,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/vjFyp2BcCyTlUmYb.safetensors`,
  },
  {
    id: 'Hadley',
    name: 'Hadley',
    mood: 'calm',
    description: 'Female · American · Even-toned, kind support',
    gender: 'female',
    accent: 'American',
    pitch: 1.0,
    rate: 0.98,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/bXwrkHhURL1VFJdG.safetensors`,
  },
  // Female — British
  {
    id: 'Maeve',
    name: 'Maeve',
    mood: 'alert',
    description: 'Female · British · Crisp, attentive alerts',
    gender: 'female',
    accent: 'British',
    pitch: 1.04,
    rate: 1.04,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/6PWnV0Nq4wu7RVBT.safetensors`,
  },
  {
    id: 'Freya',
    name: 'Freya',
    mood: 'curious',
    description: 'Female · British · Bright, curious inquiry',
    gender: 'female',
    accent: 'British',
    pitch: 1.08,
    rate: 1.0,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/GgfEkEJtxZR7gnpy.safetensors`,
  },
  {
    id: 'Pippa',
    name: 'Pippa',
    mood: 'excited',
    description: 'Female · British · Confident, upbeat energy',
    gender: 'female',
    accent: 'British',
    pitch: 1.06,
    rate: 1.02,
    phononVoiceUrl: `${PHONON_VOICE_BASE}/uem82D50GRv2Dwma.safetensors`,
  },
];

export const MOOD_VOICE_MAP: Record<AgentVoiceMood, PhononVoiceId> = {
  calm: 'Easton',
  excited: 'Zoey',
  encouraging: 'Trevor',
  curious: 'Alfie',
  serious: 'Russell',
  alert: 'Spencer',
};

/**
 * Normalizes stored/passed voice names (including legacy lowercase IDs) to exact catalog names.
 */
export function normalizePhononVoiceId(voice?: string | null): PhononVoiceId | null {
  if (!voice) return null;
  const trimmed = voice.trim();
  if (!trimmed || trimmed.toLowerCase() === 'auto' || trimmed.toLowerCase() === 'default') {
    return null;
  }
  const match = ENGLISH_VOICE_CATALOG.find(
    (v) => v.id.toLowerCase() === trimmed.toLowerCase() || v.name.toLowerCase() === trimmed.toLowerCase()
  );
  return match ? match.id : null;
}

/**
 * Linearly resamples mono Float32 PCM audio when AudioContext hardware sampleRate
 * differs from the Phonon model output sampleRate (e.g. 24 kHz -> 48 kHz on phones).
 */
export function resampleFloat32(
  input: Float32Array,
  fromRate: number,
  toRate: number
): Float32Array {
  if (!input.length || !fromRate || !toRate || fromRate === toRate) {
    return input;
  }
  const ratio = fromRate / toRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const idx0 = Math.floor(srcIndex);
    const idx1 = Math.min(idx0 + 1, input.length - 1);
    const frac = srcIndex - idx0;
    output[i] = input[idx0] * (1 - frac) + input[idx1] * frac;
  }
  return output;
}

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
  userSelection: UserVoiceSelection | string,
  mood: AgentVoiceMood
): PhononVoiceId {
  const normalized = normalizePhononVoiceId(userSelection);
  if (normalized) {
    return normalized;
  }
  return MOOD_VOICE_MAP[mood] || 'Easton';
}

export type AiVoiceSwitchState = 'off' | 'downloading' | 'on';

export interface VoiceDownloadProgress {
  file: string;
  loaded: number;
  total: number | null;
  percent: number | null;
  cached: boolean;
}

class AgentVoiceService {
  private phononInstance: PhononTTS | null = null;
  private isPhononLoading = false;
  private phononLoadPromise: Promise<PhononTTS | null> | null = null;
  private downloadProgress: VoiceDownloadProgress | null = null;
  private downloadError: string | null = null;

  private audioCtx: AudioContext | null = null;
  private audioCtxResampleMode = false;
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
    // Keep Web Speech (0 MB) as default; never auto-download Phonon on login/startup.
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
    return (localStorage.getItem(STORAGE_KEY_VOICE_OPT_IN) as 'accepted' | 'declined' | null) || null;
  }

  public setOptInChoice(choice: 'accepted' | 'declined'): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_VOICE_OPT_IN, choice);
      localStorage.setItem(STORAGE_KEY_VOICE_HD_ENABLED, choice === 'accepted' ? 'true' : 'false');
    }
    this.downloadError = null;
    if (choice === 'declined') {
      this.downloadProgress = null;
    }
    this.notify();
  }

  public isHdVoiceEnabled(): boolean {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEY_VOICE_HD_ENABLED) === 'true';
  }

  public setHdVoiceEnabled(enabled: boolean): void {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_VOICE_HD_ENABLED, enabled ? 'true' : 'false');
      if (enabled) {
        localStorage.setItem(STORAGE_KEY_VOICE_OPT_IN, 'accepted');
      }
    }
    this.downloadError = null;
    if (!enabled) {
      this.downloadProgress = null;
      // Return cleanly to Web Speech if Phonon was active; never delete cached model.
      if (this.activeStream || this.activeSources.length > 0) {
        this.stop();
      }
    }
    this.notify();
  }

  public getAiVoiceState(): AiVoiceSwitchState {
    if (this.phononInstance) {
      this.isPhononLoading = false;
      this.downloadProgress = null;
      return this.isHdVoiceEnabled() ? 'on' : 'off';
    }
    if (this.isPhononLoading) return 'downloading';
    return this.isHdVoiceEnabled() ? 'on' : 'off';
  }

  public getDownloadProgress(): VoiceDownloadProgress | null {
    if (this.phononInstance) return null;
    return this.downloadProgress;
  }

  public getDownloadError(): string | null {
    return this.downloadError;
  }

  public clearDownloadError(): void {
    this.downloadError = null;
    this.notify();
  }

  public hasLoadedPhonon(): boolean {
    return Boolean(this.phononInstance);
  }

  public getUserVoice(agent: 'byte' | 'kreylis'): UserVoiceSelection {
    if (typeof window === 'undefined') return 'auto';
    const key = agent === 'byte' ? STORAGE_KEY_VOICE_BYTE : STORAGE_KEY_VOICE_KREYLIS;
    const raw = localStorage.getItem(key);
    if (!raw || raw === 'auto') return 'auto';
    return normalizePhononVoiceId(raw) || 'auto';
  }

  public setUserVoice(agent: 'byte' | 'kreylis', voice: UserVoiceSelection): void {
    if (typeof window === 'undefined') return;
    const key = agent === 'byte' ? STORAGE_KEY_VOICE_BYTE : STORAGE_KEY_VOICE_KREYLIS;
    const value: UserVoiceSelection =
      voice === 'auto' ? 'auto' : normalizePhononVoiceId(voice) || 'auto';
    localStorage.setItem(key, value);
    this.notify();
  }

  public isModelLoading(): boolean {
    if (this.phononInstance) return false;
    return this.isPhononLoading;
  }

  public getIsSpeaking(): boolean {
    return this.isSpeaking;
  }

  public getAudioLevel(): number {
    return this.currentAudioLevel;
  }

  /**
   * Loads the Phonon neural TTS model into browser cache on explicit user permission.
   */
  public async loadPhononModel(
    customLoader?: typeof PhononTTS.load
  ): Promise<PhononTTS | null> {
    if (this.phononInstance) {
      this.downloadError = null;
      this.downloadProgress = null;
      this.isPhononLoading = false;
      this.notify();
      return this.phononInstance;
    }
    if (this.phononLoadPromise) return this.phononLoadPromise;
    if (typeof window === 'undefined' && !customLoader) return null;

    this.isPhononLoading = true;
    this.downloadError = null;
    this.downloadProgress = {
      file: 'weights',
      loaded: 0,
      total: null,
      percent: null,
      cached: false,
    };
    this.notify();

    const loader = customLoader || PhononTTS.load.bind(PhononTTS);

    this.phononLoadPromise = (async () => {
      try {
        const instance = await loader({
          lang: 'en',
          cache: true,
          quant: 'q8',
          onProgress: (p) => {
            if (p.cached || (p.total != null && p.loaded >= p.total)) {
              this.downloadProgress = null;
              this.isPhononLoading = false;
            } else {
              const percent =
                p.total && p.total > 0
                  ? Math.min(100, Math.round((p.loaded / p.total) * 100))
                  : null;
              this.downloadProgress = {
                file: p.file,
                loaded: p.loaded,
                total: p.total,
                percent,
                cached: Boolean(p.cached),
              };
            }
            this.notify();
          },
        });
        this.phononInstance = instance;
        this.isPhononLoading = false;
        this.phononLoadPromise = null;
        this.downloadProgress = null;
        this.downloadError = null;
        if (typeof window !== 'undefined') {
          localStorage.setItem(STORAGE_KEY_VOICE_HD_ENABLED, 'true');
          localStorage.setItem(STORAGE_KEY_VOICE_OPT_IN, 'accepted');
        }
        this.notify();
        return instance;
      } catch (err) {
        console.warn('[AgentVoiceService] PhononTTS load failed, staying on Web Speech:', err);
        this.isPhononLoading = false;
        this.phononLoadPromise = null;
        this.downloadProgress = null;
        this.downloadError = 'Download failed. Try again.';
        if (typeof window !== 'undefined') {
          localStorage.setItem(STORAGE_KEY_VOICE_HD_ENABLED, 'false');
        }
        this.notify();
        return null;
      }
    })();

    return this.phononLoadPromise;
  }

  private async initAudioChain(
    modelSampleRate: number
  ): Promise<{ ctx: AudioContext; analyser: AnalyserNode }> {
    const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;

    const needsCreate =
      !this.audioCtx ||
      this.audioCtx.state === 'closed' ||
      (!this.audioCtxResampleMode && this.audioCtx.sampleRate !== modelSampleRate);

    if (needsCreate) {
      if (this.audioCtx && this.audioCtx.state !== 'closed') {
        try {
          await this.audioCtx.close();
        } catch {
          // ignore close errors
        }
      }
      try {
        this.audioCtx = new AudioCtxClass({ sampleRate: modelSampleRate });
      } catch {
        this.audioCtx = new AudioCtxClass();
      }
      if (this.audioCtx.sampleRate !== modelSampleRate) {
        // Mobile hardware locked AudioContext rate (e.g. 48000 Hz) — resample chunks instead of recreating.
        this.audioCtxResampleMode = true;
      }
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.connect(this.audioCtx.destination);
      this.analyserNode = analyser;
    }

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // ignore resume errors
      }
    }
    return { ctx: this.audioCtx!, analyser: this.analyserNode! };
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
        const played = await this.speakWithPhonon(cleanText, targetVoiceId, options);
        if (played || this.activeAbortController?.signal.aborted) {
          return played;
        }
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

    const modelSampleRate = Number(this.phononInstance.sampleRate) || 24000;
    const { ctx, analyser } = await this.initAudioChain(modelSampleRate);
    const abortCtrl = new AbortController();
    this.activeAbortController = abortCtrl;

    this.startVisualizerLoop();

    try {
      const meta = ENGLISH_VOICE_CATALOG.find((v) => v.id === voiceId) || ENGLISH_VOICE_CATALOG[0];
      let resolvedPhononVoice: string | undefined = meta.name;

      if (resolvedPhononVoice) {
        const knownVoices = Array.isArray(this.phononInstance.voices)
          ? this.phononInstance.voices
          : [];
        if (!knownVoices.includes(resolvedPhononVoice)) {
          try {
            await this.phononInstance.addVoice(resolvedPhononVoice, meta.phononVoiceUrl);
          } catch (addErr) {
            console.warn(
              `[AgentVoiceService] Could not load Phonon voice "${resolvedPhononVoice}", using default:`,
              addErr
            );
            resolvedPhononVoice = undefined;
          }
        }
      }

      const stream = this.phononInstance.stream(text, {
        voice: resolvedPhononVoice,
        signal: abortCtrl.signal,
      });
      this.activeStream = stream;

      let nextStartTime = 0;

      for await (const chunk of stream) {
        if (abortCtrl.signal.aborted) break;
        if (!chunk || chunk.length === 0) continue;

        const targetRate = ctx.sampleRate || modelSampleRate;
        const playbackSamples =
          targetRate !== modelSampleRate
            ? resampleFloat32(chunk, modelSampleRate, targetRate)
            : chunk;
        const bufferRate = targetRate !== modelSampleRate ? targetRate : modelSampleRate;

        const buffer = ctx.createBuffer(1, playbackSamples.length, bufferRate);
        buffer.getChannelData(0).set(playbackSamples);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(analyser);

        const now = ctx.currentTime;
        const scheduledTime = nextStartTime > now ? nextStartTime : now + 0.015;
        source.start(scheduledTime);
        this.activeSources.push(source);
        source.onended = () => {
          const idx = this.activeSources.indexOf(source);
          if (idx >= 0) this.activeSources.splice(idx, 1);
        };

        nextStartTime = scheduledTime + buffer.duration;
      }

      await stream.done;

      if (abortCtrl.signal.aborted) {
        this.isSpeaking = false;
        this.stopVisualizerLoop();
        this.notify();
        return false;
      }

      // Wait until the last scheduled audio chunk finishes playing
      const remainingTimeMs = Math.max(0, (nextStartTime - ctx.currentTime) * 1000);
      if (remainingTimeMs > 0) {
        await new Promise((r) => setTimeout(r, remainingTimeMs));
      }

      if (abortCtrl.signal.aborted) {
        return false;
      }

      this.isSpeaking = false;
      this.stopVisualizerLoop();
      this.notify();
      options?.onEnd?.();
      return true;
    } catch (err: any) {
      if (abortCtrl.signal.aborted) {
        this.isSpeaking = false;
        this.stopVisualizerLoop();
        this.notify();
        return false;
      }
      console.warn('[AgentVoiceService] Phonon playback error, falling back to Web Speech:', err);
      this.isSpeaking = false;
      this.stopVisualizerLoop();
      this.notify();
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
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      this.isSpeaking = false;
      this.stopVisualizerLoop();
      this.notify();
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = meta.accent === 'British' ? 'en-GB' : 'en-US';
        utterance.pitch = meta.pitch;
        utterance.rate = meta.rate;

        // Find closest native English voice matching gender & accent
        const voices = window.speechSynthesis.getVoices();
        const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));

        if (englishVoices.length > 0) {
          const isExplicitFemale = (name: string) =>
            /female|woman|girl|zira|samantha|victoria|karen|susan|hazel|libby|sonia|aria|jenny|ava|emma|serena|kate|moira|tessa|fiona|shelley|sandy|flo/i.test(
              name
            );
          const isExplicitMale = (name: string) =>
            !isExplicitFemale(name) &&
            /\bmale\b|david|mark|guy|ryan|christopher|eric|steffan|george|daniel|alex|fred|arthur|oliver|aaron|reed|rocko|eddy|thomas|james|brian|liam|rishi|grandpa/i.test(
              name
            );

          if (meta.gender === 'male') {
            const preferredLocale = meta.accent === 'British' ? 'en-gb' : 'en-us';
            const maleSameLocale = englishVoices.find(
              (v) => v.lang.toLowerCase().startsWith(preferredLocale) && isExplicitMale(v.name)
            );
            const maleAnyEnglish = englishVoices.find((v) => isExplicitMale(v.name));
            const pickedMale = maleSameLocale || maleAnyEnglish;
            if (pickedMale) {
              utterance.voice = pickedMale;
            } else {
              // If the browser only exposes generic voices, lower pitch noticeably
              utterance.pitch = Math.min(meta.pitch, 0.78);
            }
          } else if (meta.gender === 'female') {
            const female = englishVoices.find((v) => isExplicitFemale(v.name));
            if (female) utterance.voice = female;
          } else {
            utterance.voice = englishVoices[0];
          }
        } else if (meta.gender === 'male') {
          utterance.pitch = Math.min(meta.pitch, 0.78);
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

        utterance.onerror = (err: any) => {
          const reason = String(err?.error || '');
          this.isSpeaking = false;
          this.stopVisualizerLoop();
          this.notify();
          if (reason !== 'interrupted' && reason !== 'canceled') {
            options?.onError?.(err);
          }
          resolve(false);
        };

        window.speechSynthesis.speak(utterance);
      } catch (err) {
        this.isSpeaking = false;
        this.stopVisualizerLoop();
        this.notify();
        options?.onError?.(err);
        resolve(false);
      }
    });
  }
}

export const agentVoiceService = new AgentVoiceService();

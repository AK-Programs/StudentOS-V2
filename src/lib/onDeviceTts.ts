/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS On-Device Neural TTS Integration (`kokoro-js`)
 * - Lazy loads Kokoro-82M (`q8`) via background preload after login or user tap
 * - Configures `onnxruntime-web` WASM resolution (`/ort-wasm/`)
 * - Uses a 30 second first-load timeout and NEVER poisons `kokoroFailedThisSession` on timeout
 * - Only marks session failure if `from_pretrained` itself throws
 * - Logs real `generate()` errors transparently without hiding them
 */

import { KokoroTTS, env as kokoroEnv } from 'kokoro-js';

export type KokoroLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface OnDeviceTtsOptions {
  engine?: 'kokoro';
  voice?: string;
  speed?: number;
}

const FIRST_LOAD_TIMEOUT_MS = 30_000;
const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

let kokoroInstance: KokoroTTS | null = null;
let kokoroFailedThisSession = false;
let kokoroLoadingPromise: Promise<KokoroTTS> | null = null;
let loadStatus: KokoroLoadStatus = 'idle';
let wasmConfigured = false;
let lastLoadError: string | null = null;

const statusListeners = new Set<(status: KokoroLoadStatus) => void>();

function setStatus(next: KokoroLoadStatus) {
  loadStatus = next;
  statusListeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

function configureOnnxWasm() {
  if (wasmConfigured) return;
  wasmConfigured = true;
  try {
    // Point kokoro-js / transformers ONNX backend to locally served/bundled WASM files
    kokoroEnv.wasmPaths = '/ort-wasm/';
  } catch (err) {
    console.warn('[OnDeviceTTS] Failed to configure wasmPaths:', err);
  }
}

export function getKokoroStatus(): KokoroLoadStatus {
  return loadStatus;
}

export function getLastKokoroError(): string | null {
  return lastLoadError;
}

export function hasKokoroFailedThisSession(): boolean {
  return kokoroFailedThisSession;
}

export function subscribeKokoroStatus(listener: (status: KokoroLoadStatus) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/**
 * Loads the Kokoro model once with a 30s timeout guard on first initialization.
 * Timeout rejects without setting `kokoroFailedThisSession`, allowing subsequent retries.
 * Only actual `from_pretrained` errors set `kokoroFailedThisSession = true`.
 */
export async function ensureKokoroLoaded(): Promise<KokoroTTS | null> {
  if (kokoroInstance) return kokoroInstance;
  if (kokoroFailedThisSession) return null;

  configureOnnxWasm();

  if (!kokoroLoadingPromise) {
    setStatus('loading');
    lastLoadError = null;
    kokoroLoadingPromise = KokoroTTS.from_pretrained(MODEL_ID, {
      dtype: 'q8',
    })
      .then((instance) => {
        kokoroInstance = instance;
        setStatus('ready');
        return instance;
      })
      .catch((err) => {
        // Real initialization failure in from_pretrained
        kokoroFailedThisSession = true;
        kokoroLoadingPromise = null;
        lastLoadError = err instanceof Error ? err.message : String(err);
        setStatus('error');
        console.error('[OnDeviceTTS] KokoroTTS.from_pretrained failed:', err);
        throw err;
      });
  }

  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error(`Kokoro first-load timed out after ${FIRST_LOAD_TIMEOUT_MS / 1000}s`));
    }, FIRST_LOAD_TIMEOUT_MS);
  });

  try {
    const loaded = await Promise.race([kokoroLoadingPromise, timeoutPromise]);
    if (timerId) clearTimeout(timerId);
    return loaded;
  } catch (err) {
    if (timerId) clearTimeout(timerId);
    // Do NOT set kokoroFailedThisSession on timeout so the in-flight download can finish
    console.warn('[OnDeviceTTS] Kokoro load wait ended:', err);
    return null;
  }
}

/**
 * Background preloader triggered once after user login.
 * Never throws or blocks UI.
 */
export function preloadKokoroTts(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (kokoroInstance) return Promise.resolve(true);
  if (kokoroFailedThisSession) return Promise.resolve(false);
  return ensureKokoroLoaded()
    .then((inst) => Boolean(inst))
    .catch(() => false);
}

/**
 * Resolves a requested Kokoro voice ID against the loaded model's supported VOICES table
 * so unknown aliases (like `hf_alpha` in older weights) degrade cleanly to a valid Kokoro voice.
 */
function resolveSupportedKokoroVoice(instance: KokoroTTS, requestedVoice?: string): any {
  const voicesTable = (instance?.voices || {}) as Record<string, unknown>;
  const voiceKey = requestedVoice || 'af_bella';
  if (Object.prototype.hasOwnProperty.call(voicesTable, voiceKey)) {
    return voiceKey;
  }
  if (voiceKey === 'hf_alpha') {
    console.warn('[OnDeviceTTS] Requested Hindi voice "hf_alpha" not in model weights; using "af_bella" on Kokoro.');
  } else {
    console.warn(`[OnDeviceTTS] Voice "${voiceKey}" not in Kokoro voices; using "af_bella".`);
  }
  return Object.prototype.hasOwnProperty.call(voicesTable, 'af_bella') ? 'af_bella' : 'af_heart';
}

export async function synthesizeOnDeviceTts(
  text: string,
  options?: OnDeviceTtsOptions
): Promise<Blob | null> {
  if (!text || !text.trim() || kokoroFailedThisSession) return null;

  // Yield immediately so UI paint / interaction doesn't freeze synchronously
  await new Promise((r) => setTimeout(r, 20));

  const instance = await ensureKokoroLoaded();
  if (!instance) {
    console.error('[OnDeviceTTS] Cannot synthesize because Kokoro instance is not ready.', lastLoadError || '');
    return null;
  }

  const resolvedVoice = resolveSupportedKokoroVoice(instance, options?.voice);
  const speed = typeof options?.speed === 'number' && Number.isFinite(options.speed) ? options.speed : 1.0;

  try {
    const audioStream = await instance.generate(text.trim(), {
      voice: resolvedVoice,
      speed,
    });

    if (!audioStream) {
      console.error('[OnDeviceTTS] kokoro.generate returned empty result for voice:', resolvedVoice);
      return null;
    }

    if (typeof (audioStream as any).toBlob === 'function') {
      const blob = await (audioStream as any).toBlob();
      if (!blob || blob.size === 0) {
        console.error('[OnDeviceTTS] Generated audio Blob was empty.');
        return null;
      }
      return blob;
    }

    if ((audioStream as any)?.audio) {
      return new Blob([(audioStream as any).audio], { type: 'audio/wav' });
    }

    console.error('[OnDeviceTTS] Unexpected audioStream output from kokoro.generate:', audioStream);
    return null;
  } catch (err) {
    console.error('[OnDeviceTTS] kokoro.generate threw an error:', err);
    return null;
  }
}

/**
 * Test-only reset helper.
 */
export function _resetKokoroStateForTests(): void {
  kokoroInstance = null;
  kokoroFailedThisSession = false;
  kokoroLoadingPromise = null;
  lastLoadError = null;
  wasmConfigured = false;
  setStatus('idle');
}

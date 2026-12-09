/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * StudentOS On-Device Neural TTS Integration (`kokoro-js`)
 * Provides high-quality client-side neural speech synthesis for Byte Voice and Orion Voice.
 */

import { KokoroTTS } from 'kokoro-js';

let kokoroInstance: any = null;
let activeEngine: 'kokoro' | 'edge' = 'kokoro';

export interface OnDeviceTtsOptions {
  engine?: 'kokoro';
  voice?: string;
  speed?: number;
}

export async function synthesizeOnDeviceTts(
  text: string,
  options?: OnDeviceTtsOptions
): Promise<Blob | null> {
  try {
    if (!kokoroInstance) {
      // Initialize KokoroTTS with ONNX WASM model
      kokoroInstance = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8', // quantized for fast browser loading
      });
    }
    const voice = options?.voice || 'af_bella';
    const audioStream = await kokoroInstance.generate(text, { voice });
    if (audioStream && typeof audioStream.toBlob === 'function') {
      return audioStream.toBlob();
    } else if (audioStream?.audio) {
      const wavBlob = new Blob([audioStream.audio], { type: 'audio/wav' });
      return wavBlob;
    }
  } catch (err) {
    console.warn('[OnDeviceTTS] Kokoro TTS synthesis failed, falling back to Edge/Web TTS:', err);
  }

  return null;
}

export function setPreferredLocalTtsEngine(engine: 'kokoro' | 'edge') {
  activeEngine = engine;
}

export function getPreferredLocalTtsEngine(): 'kokoro' | 'edge' {
  return activeEngine;
}

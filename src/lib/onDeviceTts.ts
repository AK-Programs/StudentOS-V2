/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * StudentOS On-Device Neural TTS Integration (`kokoro-js` & `phonon-tts`)
 * Provides high-quality client-side neural speech synthesis for Byte Voice and Orion Voice.
 */

import { KokoroTTS } from 'kokoro-js';
import { PhononTTS } from 'phonon-tts';

let kokoroInstance: any = null;
let phononInstance: any = null;
let activeEngine: 'kokoro' | 'phonon' | 'edge' = 'kokoro';

export interface OnDeviceTtsOptions {
  engine?: 'kokoro' | 'phonon';
  voice?: string;
  speed?: number;
}

export async function synthesizeOnDeviceTts(
  text: string,
  options?: OnDeviceTtsOptions
): Promise<Blob | null> {
  const engine = options?.engine || activeEngine;

  if (engine === 'kokoro') {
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
        // If Float32Array or audio buffer returned
        const wavBlob = new Blob([audioStream.audio], { type: 'audio/wav' });
        return wavBlob;
      }
    } catch (err) {
      console.warn('[OnDeviceTTS] Kokoro TTS synthesis failed, trying phonon:', err);
    }
  }

  if (engine === 'phonon' || !kokoroInstance) {
    try {
      if (!phononInstance) {
        phononInstance = await PhononTTS.load({ lang: 'en' });
      }
      const wav = await phononInstance.synthWav(text);
      if (wav instanceof Blob) {
        return wav;
      } else if (wav) {
        return new Blob([wav], { type: 'audio/wav' });
      }
    } catch (err) {
      console.warn('[OnDeviceTTS] Phonon TTS synthesis failed:', err);
    }
  }

  return null;
}

export function setPreferredLocalTtsEngine(engine: 'kokoro' | 'phonon' | 'edge') {
  activeEngine = engine as any;
}

export function getPreferredLocalTtsEngine(): 'kokoro' | 'phonon' | 'edge' {
  return activeEngine;
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * StudentOS On-Device Neural TTS Integration (`kokoro-js`)
 * Provides high-quality client-side neural speech synthesis for Byte Voice and Orion Voice.
 */

import { KokoroTTS } from 'kokoro-js';

let kokoroInstance: any = null;
let kokoroFailedThisSession = false;
let kokoroLoadingPromise: Promise<any> | null = null;

export interface OnDeviceTtsOptions {
  engine?: 'kokoro';
  voice?: string;
  speed?: number;
}

export async function synthesizeOnDeviceTts(
  text: string,
  options?: OnDeviceTtsOptions
): Promise<Blob | null> {
  if (kokoroFailedThisSession || !text || !text.trim()) return null;

  try {
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Kokoro TTS timeout (4s)')), 4000)
    );

    const loadOrGenerate = async () => {
      if (!kokoroInstance) {
        if (!kokoroLoadingPromise) {
          kokoroLoadingPromise = KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
            dtype: 'q8',
          });
        }
        kokoroInstance = await kokoroLoadingPromise;
      }
      const voice = options?.voice || 'af_bella';
      return await kokoroInstance.generate(text, { voice });
    };

    const audioStream = await Promise.race([loadOrGenerate(), timeoutPromise]);

    if (audioStream && typeof (audioStream as any).toBlob === 'function') {
      return (audioStream as any).toBlob();
    } else if ((audioStream as any)?.audio) {
      return new Blob([(audioStream as any).audio], { type: 'audio/wav' });
    }
  } catch (err) {
    kokoroFailedThisSession = true;
    console.warn('[OnDeviceTTS] Kokoro failed or timed out, skipping for session:', err);
  }

  return null;
}

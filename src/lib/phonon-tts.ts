/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Mock/Fallback Implementation of phonon-tts for Browser TTS & Audio Synthesis
 */

export type SpeechStream = {
  stream: ReadableStream<Uint8Array>;
  sampleRate: number;
  abort: () => void;
};

export class PhononTTS {
  private static instance: PhononTTS | null = null;
  private loaded: boolean = false;

  private constructor() {}

  public static async load(config?: { lang?: string; progressCallback?: (progress: number, label: string) => void }): Promise<PhononTTS> {
    if (config?.progressCallback) {
      config.progressCallback(0.2, 'Downloading model config...');
      setTimeout(() => config.progressCallback!(0.7, 'Loading Phonon neural weights...'), 150);
      setTimeout(() => config.progressCallback!(1.0, 'Phonon TTS Ready'), 300);
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (!PhononTTS.instance) {
      PhononTTS.instance = new PhononTTS();
    }
    PhononTTS.instance.loaded = true;
    return PhononTTS.instance;
  }

  public async generate(text: string, options?: { voice?: string; speed?: number }): Promise<SpeechStream> {
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const sampleRate = audioCtx.sampleRate;
    const duration = Math.max(1, text.length * 0.08);
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = new Float32Array(numSamples);

    for (let i = 0; i < numSamples; i++) {
      buffer[i] = Math.sin((i / sampleRate) * 440 * 2 * Math.PI) * 0.05 * Math.exp(-i / (sampleRate * 0.5));
    }

    const wavData = this.encodeWAV(buffer, sampleRate);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(wavData);
        controller.close();
      }
    });

    let aborted = false;
    return {
      stream,
      sampleRate,
      abort: () => {
        aborted = true;
      }
    };
  }

  private encodeWAV(samples: Float32Array, sampleRate: number): Uint8Array {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    function writeString(view: DataView, offset: number, string: string) {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    }

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, 'data');
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }

    return new Uint8Array(buffer);
  }
}

export default PhononTTS;

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Server Voice Metadata Service
 * TTS runs exclusively on-device via Kokoro-82M (`kokoro-js`).
 * Edge TTS has been removed per Kokoro-only voice architecture.
 */

export interface TTSRequestOptions {
  text: string;
  voice?: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';
  speed?: number;
}

export interface STTResponse {
  success: boolean;
  text: string;
  error?: string;
}

export async function generateVoiceTTS(_options: TTSRequestOptions): Promise<{ audioBuffer: Buffer; contentType: string }> {
  throw new Error('Server-side TTS is disabled. Speech synthesis runs on-device via Kokoro.');
}

export async function transcribeVoiceSTT(_audioBuffer: Buffer, _mimeType = 'audio/webm'): Promise<STTResponse> {
  return {
    success: false,
    text: '',
    error: 'Server audio transcription is unsupported on the active Ministral/Groq text stack. Use browser speech recognition or text input.'
  };
}

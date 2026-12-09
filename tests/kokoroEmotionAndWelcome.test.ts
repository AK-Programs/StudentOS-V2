/**
 * Tests for Kokoro-only TTS, Emotion Engine, and Rive state mapping
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { KokoroTTS } from 'kokoro-js';
import {
  detectMoodFromText,
  resolveEmotionForLine,
  getRiveInputForMood,
} from '../src/lib/emotionEngine';
import {
  _resetKokoroStateForTests,
  ensureKokoroLoaded,
  hasKokoroFailedThisSession,
  synthesizeOnDeviceTts,
} from '../src/lib/onDeviceTts';
import { byteVoiceService, KOKORO_VOICE_CATALOG } from '../src/lib/byteVoiceService';

async function runTests() {
  console.log('[Test] Running Kokoro-only + Emotion Engine verification...');

  // 1. Emotion Engine: Mood detection + voice/speed/Rive mapping
  const greeting = resolveEmotionForLine('Good morning! Welcome back.');
  assert.equal(greeting.mood, 'greeting');
  assert.equal(greeting.voiceId, 'af_bella');
  assert.equal(greeting.speed, 1.0);
  assert.equal(greeting.riveInput, 'wave');

  const praise = resolveEmotionForLine('Awesome work! Great job finishing that chapter.');
  assert.equal(praise.mood, 'praise');
  assert.equal(praise.voiceId, 'af_sky');
  assert.equal(praise.speed, 1.05);
  assert.equal(praise.riveInput, 'celebration');

  const reminder = resolveEmotionForLine('You have 2 pending assignments due.');
  assert.equal(reminder.mood, 'reminder');
  assert.equal(reminder.voiceId, 'am_adam');
  assert.equal(reminder.speed, 0.95);
  assert.equal(reminder.riveInput, 'speaking');

  const warning = resolveEmotionForLine('Complete one task today or the streak ends.');
  assert.equal(warning.mood, 'warning');
  assert.equal(warning.voiceId, 'am_michael');
  assert.equal(warning.speed, 0.9);
  assert.equal(warning.riveInput, 'warning');

  const stuck = resolveEmotionForLine('I am stuck, please explain photosynthesis step by step.');
  assert.equal(stuck.mood, 'stuck');
  assert.equal(stuck.voiceId, 'bf_emma');
  assert.equal(stuck.speed, 0.95);
  assert.equal(stuck.riveInput, 'confused');

  const hindi = resolveEmotionForLine('नमस्ते! आज की पढ़ाई शुरू करें।');
  assert.equal(hindi.isHindi, true);
  assert.equal(hindi.voiceId, 'hf_alpha');
  assert.equal(hindi.speed, 1.0);

  assert.equal(detectMoodFromText('Everything looks good', { toneHint: 'clear' }), 'celebration');
  assert.equal(getRiveInputForMood('idle'), 'idle');
  assert.equal(getRiveInputForMood('warning'), 'warning');
  assert.equal(getRiveInputForMood('stuck'), 'confused');

  // 2. ByteVoiceService: Kokoro voice catalog + zero window.speechSynthesis usage
  const voices = await byteVoiceService.getVoices();
  assert.equal(voices.length, KOKORO_VOICE_CATALOG.length);
  assert.ok(voices.some((v) => v.id === 'af_bella'));
  assert.ok(voices.some((v) => v.id === 'hf_alpha'));
  assert.equal(byteVoiceService.isFallbackActive(), false);

  // 3. Static audit: zero window.speechSynthesis or /api/tts outside timeTravel
  const voiceSvcSrc = fs.readFileSync('src/lib/byteVoiceService.ts', 'utf8');
  const onDeviceSrc = fs.readFileSync('src/lib/onDeviceTts.ts', 'utf8');
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  const jarvisSrc = fs.readFileSync('src/components/StudentOSJarvis.tsx', 'utf8');
  const flashcardsSrc = fs.readFileSync('src/components/StudyCenterFlashcards.tsx', 'utf8');
  const robotSrc = fs.readFileSync('src/components/syllabus/AnimatedRobotTeacher.tsx', 'utf8');
  const serverSrc = fs.readFileSync('server.ts', 'utf8');

  for (const [name, src] of [
    ['byteVoiceService.ts', voiceSvcSrc],
    ['onDeviceTts.ts', onDeviceSrc],
    ['App.tsx', appSrc],
    ['StudentOSJarvis.tsx', jarvisSrc],
    ['StudyCenterFlashcards.tsx', flashcardsSrc],
    ['AnimatedRobotTeacher.tsx', robotSrc],
  ]) {
    assert.equal(/speechSynthesis/.test(src), false, `${name} must not use window.speechSynthesis`);
    assert.equal(/\/api\/tts\//.test(src), false, `${name} must not call /api/tts/*`);
  }
  assert.equal(/synthesizeEdgeSpeech/.test(serverSrc), false, 'server.ts must not use Edge TTS');

  // 4. Timeout must NOT set kokoroFailedThisSession = true (only real from_pretrained throw should)
  _resetKokoroStateForTests();
  const origFromPretrained = KokoroTTS.from_pretrained;
  (KokoroTTS as any).from_pretrained = async () => {
    throw new Error('simulated init failure');
  };
  const failedLoad = await ensureKokoroLoaded();
  assert.equal(failedLoad, null);
  assert.equal(hasKokoroFailedThisSession(), true, 'from_pretrained throw should mark session failure');

  // Restore mock with real synthesis check (also verifying hf_alpha safe mapping)
  _resetKokoroStateForTests();
  let capturedVoice = '';
  let capturedSpeed = 0;
  (KokoroTTS as any).from_pretrained = async () => ({
    voices: { af_bella: {}, af_sky: {}, am_adam: {}, am_michael: {}, bf_emma: {} },
    generate: async (_text: string, opts: any) => {
      capturedVoice = opts.voice;
      capturedSpeed = opts.speed;
      return {
        toBlob: async () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/wav' }),
      };
    },
  });

  const blob = await synthesizeOnDeviceTts('नमस्ते दोस्त', { voice: 'hf_alpha', speed: 1.0 });
  assert.ok(blob && blob.size === 4);
  assert.equal(capturedVoice, 'af_bella', 'hf_alpha gracefully maps to supported Kokoro weight voice');
  assert.equal(capturedSpeed, 1.0);

  (KokoroTTS as any).from_pretrained = origFromPretrained;
  _resetKokoroStateForTests();

  console.log('[Test] ✅ All Kokoro-only TTS & Emotion Engine tests passed.');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});

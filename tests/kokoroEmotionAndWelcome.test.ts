/**
 * Tests for Unified Agent Voice (Phonon-TTS + Browser 0 MB default), Emotion Engine, and Mood Tags
 */
import assert from 'node:assert/strict';
import {
  parseMoodAndCleanText,
  resolveTargetVoice,
  MOOD_VOICE_MAP,
  ENGLISH_VOICE_CATALOG,
  agentVoiceService,
} from '../src/lib/agentVoiceService';
import {
  detectMoodFromText,
  resolveEmotionForLine,
  getRiveInputForMood,
} from '../src/lib/emotionEngine';
import { byteVoiceService, VOICE_CATALOG } from '../src/lib/byteVoiceService';

async function runTests() {
  console.log('[Test] Running Unified Agent Voice & Emotion Engine verification...');

  // 1. Mood Tag Extraction and Text Cleaning
  const tagged1 = parseMoodAndCleanText('[CALM] Welcome to your study session today.');
  assert.equal(tagged1.mood, 'calm');
  assert.equal(tagged1.cleanText, 'Welcome to your study session today.');

  const tagged2 = parseMoodAndCleanText('[EXCITED] Congratulations on completing your assignment!');
  assert.equal(tagged2.mood, 'excited');
  assert.equal(tagged2.cleanText, 'Congratulations on completing your assignment!');

  const tagged3 = parseMoodAndCleanText('[ALERT] Warning: You have an overdue submission.');
  assert.equal(tagged3.mood, 'alert');
  assert.equal(tagged3.cleanText, 'Warning: You have an overdue submission.');

  const tagged4 = parseMoodAndCleanText('[SERIOUS] Please pay close attention to exam regulations.');
  assert.equal(tagged4.mood, 'serious');
  assert.equal(tagged4.cleanText, 'Please pay close attention to exam regulations.');

  const tagged5 = parseMoodAndCleanText('[ENCOURAGING] You are making great progress, keep going!');
  assert.equal(tagged5.mood, 'encouraging');
  assert.equal(tagged5.cleanText, 'You are making great progress, keep going!');

  const tagged6 = parseMoodAndCleanText('[CURIOUS] Have you considered how enzymes speed up this reaction?');
  assert.equal(tagged6.mood, 'curious');
  assert.equal(tagged6.cleanText, 'Have you considered how enzymes speed up this reaction?');

  // 2. Mood to Voice Mapping (Auto Mood-Adaptive)
  assert.equal(resolveTargetVoice('auto', 'calm'), 'easton');
  assert.equal(resolveTargetVoice('auto', 'excited'), 'zoey');
  assert.equal(resolveTargetVoice('auto', 'encouraging'), 'harper');
  assert.equal(resolveTargetVoice('auto', 'curious'), 'freya');
  assert.equal(resolveTargetVoice('auto', 'serious'), 'azelma');
  assert.equal(resolveTargetVoice('auto', 'alert'), 'maeve');

  // Locked voices
  assert.equal(resolveTargetVoice('zoey', 'calm'), 'zoey');
  assert.equal(resolveTargetVoice('easton', 'alert'), 'easton');

  // 3. English-only voice catalog
  assert.equal(ENGLISH_VOICE_CATALOG.length, 7);
  const voiceIds = ENGLISH_VOICE_CATALOG.map((v) => v.id);
  assert.deepEqual(voiceIds.sort(), ['azelma', 'default', 'easton', 'freya', 'harper', 'maeve', 'zoey'].sort());

  // 4. Backward compatibility wrapper
  assert.equal(VOICE_CATALOG.length, 7);
  assert.equal(byteVoiceService.getState(), 'idle');

  // 5. Emotion Engine Rive Mapping
  assert.equal(getRiveInputForMood('calm' as any), 'idle');
  assert.equal(getRiveInputForMood('excited' as any), 'celebration');
  assert.equal(getRiveInputForMood('serious' as any), 'warning');
  assert.equal(getRiveInputForMood('encouraging' as any), 'wave');
  assert.equal(getRiveInputForMood('curious' as any), 'confused');
  assert.equal(getRiveInputForMood('alert' as any), 'warning');

  console.log('[Test] ✅ All Unified Agent Voice, Mood Tag & Emotion Engine tests passed.');
}

runTests().catch((err) => {
  console.error('[Test] ❌ Test failure:', err);
  process.exit(1);
});

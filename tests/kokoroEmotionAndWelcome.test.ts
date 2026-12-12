/**
 * Tests for Unified Agent Voice (Web Speech 0 MB default + Opt-in Phonon AI voice),
 * Emotion Engine, and Mood Tags
 */
import assert from 'node:assert/strict';
import {
  parseMoodAndCleanText,
  resolveTargetVoice,
  normalizePhononVoiceId,
  resampleFloat32,
  ENGLISH_VOICE_CATALOG,
  agentVoiceService,
} from '../src/lib/agentVoiceService';
import {
  getRiveInputForMood,
} from '../src/lib/emotionEngine';
import { byteVoiceService, VOICE_CATALOG } from '../src/lib/byteVoiceService';

async function runTests() {
  console.log('[Test] Running Unified Agent Voice & Emotion Engine verification...');

  // Setup lightweight localStorage polyfill for Node environment
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  (globalThis as any).window = (globalThis as any).window || {
    localStorage: (globalThis as any).localStorage,
  };

  // 1. Default state: Web Speech (0 MB), HD off, no download started
  assert.equal(agentVoiceService.isHdVoiceEnabled(), false);
  assert.equal(agentVoiceService.getAiVoiceState(), 'off');
  assert.equal(agentVoiceService.getOptInChoice(), null);
  assert.equal(agentVoiceService.hasLoadedPhonon(), false);

  // preload() must stay a no-op and never auto-download Phonon
  const preloaded = await byteVoiceService.preload();
  assert.equal(preloaded, true);
  assert.equal(agentVoiceService.isModelLoading(), false);
  assert.equal(agentVoiceService.hasLoadedPhonon(), false);

  // 2. Mood Tag Extraction and Text Cleaning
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

  // 3. Mood to Voice Mapping (Auto Mood-Adaptive) using exact catalog names
  assert.equal(resolveTargetVoice('auto', 'calm'), 'Easton');
  assert.equal(resolveTargetVoice('auto', 'excited'), 'Zoey');
  assert.equal(resolveTargetVoice('auto', 'encouraging'), 'Trevor');
  assert.equal(resolveTargetVoice('auto', 'curious'), 'Alfie');
  assert.equal(resolveTargetVoice('auto', 'serious'), 'Russell');
  assert.equal(resolveTargetVoice('auto', 'alert'), 'Spencer');

  // Locked voices & legacy lowercase normalization
  assert.equal(resolveTargetVoice('Zoey', 'calm'), 'Zoey');
  assert.equal(resolveTargetVoice('easton', 'alert'), 'Easton');
  assert.equal(normalizePhononVoiceId('easton'), 'Easton');
  assert.equal(normalizePhononVoiceId('azelma'), null);

  // Resampling check (24 kHz -> 48 kHz doubles length accurately)
  const chunk24k = new Float32Array([0, 0.5, 1, 0.5]);
  const resampled48k = resampleFloat32(chunk24k, 24000, 48000);
  assert.equal(resampled48k.length, 8);
  assert.equal(resampleFloat32(chunk24k, 24000, 24000), chunk24k);

  // 4. Real 16 Phonon English voices (8 Male, 8 Female) & no Azelma
  assert.equal(ENGLISH_VOICE_CATALOG.length, 16);
  const voiceIds = ENGLISH_VOICE_CATALOG.map((v) => v.id);
  const expectedVoices = [
    'Easton', 'Micah', 'Trevor', 'Russell', 'Alfie', 'Hugh', 'Edwin', 'Spencer',
    'Zoey', 'Harper', 'Delia', 'Everly', 'Hadley', 'Maeve', 'Freya', 'Pippa',
  ];
  assert.deepEqual([...voiceIds].sort(), [...expectedVoices].sort());
  assert.equal(VOICE_CATALOG.length, 16);
  const uniqueUrls = new Set(ENGLISH_VOICE_CATALOG.map((v) => v.phononVoiceUrl));
  assert.equal(uniqueUrls.size, 16, 'Every voice must point to its own unique safetensors file');
  for (const entry of ENGLISH_VOICE_CATALOG) {
    assert.equal(entry.id, entry.name);
    assert.ok(entry.gender === 'male' || entry.gender === 'female');
    assert.ok(entry.accent === 'American' || entry.accent === 'British');
    assert.ok(
      entry.phononVoiceUrl.includes('gradium/phonon-voices') && entry.phononVoiceUrl.endsWith('.safetensors'),
      `Expected real Phonon voice URL for ${entry.name}`
    );
  }
  assert.equal(byteVoiceService.getState(), 'idle');
  assert.equal(typeof byteVoiceService.subscribeStatusMessage, 'function');
  assert.equal(typeof byteVoiceService.getPreferences, 'function');
  assert.equal(typeof byteVoiceService.updatePreferences, 'function');
  assert.equal(typeof byteVoiceService.previewVoice, 'function');

  // 5. Declining AI voice keeps Web Speech default
  agentVoiceService.setOptInChoice('declined');
  assert.equal(agentVoiceService.getOptInChoice(), 'declined');
  assert.equal(agentVoiceService.isHdVoiceEnabled(), false);
  assert.equal(agentVoiceService.getAiVoiceState(), 'off');

  // 6. Failed download never crashes, sets exact error message, and keeps Web Speech
  agentVoiceService.setOptInChoice('accepted');
  const failedInstance = await agentVoiceService.loadPhononModel(async (opts) => {
    opts.onProgress?.({ file: 'weights', loaded: 5_000_000, total: 20_000_000, cached: false });
    throw new Error('Network error');
  });
  assert.equal(failedInstance, null);
  assert.equal(agentVoiceService.getDownloadError(), 'Download failed. Try again.');
  assert.equal(agentVoiceService.isHdVoiceEnabled(), false);
  assert.equal(agentVoiceService.getAiVoiceState(), 'off');

  // 7. Successful download transitions to 'on', turning Off returns to Web Speech without clearing model
  let seenProgressPercent: number | null = null;
  const mockModel: any = {
    sampleRate: 24000,
    voices: ['default', 'easton'],
    stream: () => ({
      sampleRate: 24000,
      done: Promise.resolve({ cancelled: false }),
      cancel: () => {},
      async *[Symbol.asyncIterator]() {},
    }),
  };
  agentVoiceService.setOptInChoice('accepted');
  const loaded = await agentVoiceService.loadPhononModel(async (opts) => {
    assert.equal(agentVoiceService.getAiVoiceState(), 'downloading');
    opts.onProgress?.({ file: 'weights', loaded: 10_000_000, total: 20_000_000, cached: false });
    seenProgressPercent = agentVoiceService.getDownloadProgress()?.percent ?? null;
    return mockModel;
  });
  assert.equal(loaded, mockModel);
  assert.equal(seenProgressPercent, 50);
  assert.equal(agentVoiceService.getDownloadError(), null);
  assert.equal(agentVoiceService.getAiVoiceState(), 'on');
  assert.equal(agentVoiceService.isHdVoiceEnabled(), true);
  assert.equal(agentVoiceService.hasLoadedPhonon(), true);

  // Turning AI voice Off returns to Web Speech and keeps cached/loaded model intact
  agentVoiceService.setHdVoiceEnabled(false);
  assert.equal(agentVoiceService.isHdVoiceEnabled(), false);
  assert.equal(agentVoiceService.getAiVoiceState(), 'off');
  assert.equal(agentVoiceService.hasLoadedPhonon(), true);

  // 8. Emotion Engine Rive Mapping
  assert.equal(getRiveInputForMood('calm' as any), 'idle');
  assert.equal(getRiveInputForMood('excited' as any), 'celebration');
  assert.equal(getRiveInputForMood('serious' as any), 'warning');
  assert.equal(getRiveInputForMood('encouraging' as any), 'wave');
  assert.equal(getRiveInputForMood('curious' as any), 'confused');
  assert.equal(getRiveInputForMood('alert' as any), 'warning');

  console.log('[Test] ✅ All Unified Agent Voice, Opt-in AI Voice, & Emotion Engine tests passed.');
}

runTests().catch((err) => {
  console.error('[Test] ❌ Test failure:', err);
  process.exit(1);
});

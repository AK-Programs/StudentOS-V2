/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Procedural Web Audio API Ambient Soundscape + Web Speech API Dialogue Voice for Indus Valley Time Travel
 * Zero external audio file dependencies (no 404s):
 * - River murmur (lowpass modulated pink noise) for alluvial/coastal sites
 * - Market bustle & warm wooden/terracotta chimes for urban craft centers
 * - Wind breeze across semi-arid/kutch/foothill terraces
 * - Clear Web Speech Synthesis spoken dialogue lines for clicked townspeople
 */

import type { IndusEnvironmentTheme } from '../../../../lib/simulations/timeTravel/types';

export interface AmbientSoundController {
  setMuted: (muted: boolean) => void;
  setTheme: (theme: IndusEnvironmentTheme, hasRiver: boolean, hasMarket: boolean) => void;
  playArrivalChime: () => void;
  dispose: () => void;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

export function speakIndusLine(
  text: string,
  gender: 'male' | 'female' = 'male',
  muted = false
): void {
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return;

  const shortLine =
    clean.length > 210 ? clean.slice(0, 207).replace(/\s+\S*$/, '') + '...' : clean;

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(shortLine);
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
      const pool = englishVoices.length > 0 ? englishVoices : voices;
      const preferred =
        gender === 'female'
          ? pool.find((v) => /female|samantha|victoria|karen|zira|aria|google us english/i.test(v.name))
          : pool.find((v) => /male|daniel|david|alex|mark|ryan/i.test(v.name));
      if (preferred) utter.voice = preferred;
    }
    utter.pitch = gender === 'female' ? 1.15 : 0.92;
    utter.rate = 0.98;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch {}
}

export function createAmbientSoundController(): AmbientSoundController {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let riverGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let marketGain: GainNode | null = null;
  let chimeTimer: number | null = null;
  let isMuted = false;
  let isDisposed = false;
  let currentHasMarket = true;

  const ensureContext = () => {
    if (isDisposed || typeof window === 'undefined') return null;
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => null);
      }
      return ctx;
    }
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      masterGain = ctx.createGain();
      masterGain.gain.value = isMuted ? 0 : 0.14;
      masterGain.connect(ctx.destination);

      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.05) * 0.25;
      }

      const riverSrc = ctx.createBufferSource();
      riverSrc.buffer = noiseBuffer;
      riverSrc.loop = true;
      const riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'lowpass';
      riverFilter.frequency.value = 400;
      riverGain = ctx.createGain();
      riverGain.gain.value = 0.42;
      riverSrc.connect(riverFilter).connect(riverGain).connect(masterGain);
      riverSrc.start();

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 2.4;

      const windLfo = ctx.createOscillator();
      windLfo.frequency.value = 0.11;
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.value = 110;
      windLfo.connect(windLfoGain).connect(windFilter.frequency);
      windLfo.start();

      windGain = ctx.createGain();
      windGain.gain.value = 0.22;
      windSrc.connect(windFilter).connect(windGain).connect(masterGain);
      windSrc.start();

      marketGain = ctx.createGain();
      marketGain.gain.value = 0.28;
      marketGain.connect(masterGain);

      const pentatonicHz = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      chimeTimer = window.setInterval(() => {
        if (!ctx || !marketGain || isMuted || isDisposed || !currentHasMarket || ctx.state !== 'running') {
          return;
        }
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const freq = pentatonicHz[Math.floor(Math.random() * pentatonicHz.length)];
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.04, now + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        osc.connect(env).connect(marketGain);
        osc.start(now);
        osc.stop(now + 1.45);
      }, 4500);

      return ctx;
    } catch {
      return null;
    }
  };

  return {
    setMuted: (muted: boolean) => {
      isMuted = muted;
      if (muted) stopSpeaking();
      const c = ensureContext();
      if (c && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.14, c.currentTime, 0.15);
      }
    },
    setTheme: (theme: IndusEnvironmentTheme, hasRiver: boolean, hasMarket: boolean) => {
      currentHasMarket = hasMarket;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      if (riverGain) {
        riverGain.gain.setTargetAtTime(hasRiver ? 0.42 : 0.05, now, 0.3);
      }
      if (windGain) {
        const strongWind =
          theme === 'kutch_arid_stone' ||
          theme === 'makran_coastal' ||
          theme === 'himalayan_foothills';
        windGain.gain.setTargetAtTime(strongWind ? 0.48 : 0.2, now, 0.3);
      }
      if (marketGain) {
        marketGain.gain.setTargetAtTime(hasMarket ? 0.3 : 0.08, now, 0.3);
      }
    },
    playArrivalChime: () => {
      const c = ensureContext();
      if (!c || !masterGain || isMuted) return;
      const notes = [392.0, 523.25, 659.25];
      notes.forEach((hz, idx) => {
        const t = c.currentTime + idx * 0.11;
        const osc = c.createOscillator();
        const env = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz, t);
        env.gain.setValueAtTime(0.001, t);
        env.gain.exponentialRampToValueAtTime(0.12, t + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
        osc.connect(env).connect(masterGain!);
        osc.start(t);
        osc.stop(t + 1.55);
      });
    },
    dispose: () => {
      isDisposed = true;
      stopSpeaking();
      if (chimeTimer !== null) {
        window.clearInterval(chimeTimer);
        chimeTimer = null;
      }
      if (ctx) {
        ctx.close().catch(() => null);
        ctx = null;
      }
    },
  };
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Procedural Web Audio API Ambient Soundscape for Indus Valley Time Travel
 * Zero external audio file dependencies (no 404s):
 * - River murmur (lowpass modulated pink noise) for alluvial/coastal sites
 * - Market bustle & warm wooden/terracotta chimes for urban craft centers
 * - Wind breeze across semi-arid/kutch/foothill terraces
 * Quiet default level, graceful mute/unmute toggle, and clean disposal.
 */

import type { IndusEnvironmentTheme } from '../../../../lib/simulations/timeTravel/types';

export interface AmbientSoundController {
  setMuted: (muted: boolean) => void;
  setTheme: (theme: IndusEnvironmentTheme, hasRiver: boolean, hasMarket: boolean) => void;
  playArrivalChime: () => void;
  dispose: () => void;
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
      masterGain.gain.value = isMuted ? 0 : 0.16;
      masterGain.connect(ctx.destination);

      // Shared 3-second soft pink/brown noise buffer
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

      // 1. River Murmur Channel
      const riverSrc = ctx.createBufferSource();
      riverSrc.buffer = noiseBuffer;
      riverSrc.loop = true;
      const riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'lowpass';
      riverFilter.frequency.value = 420;
      riverGain = ctx.createGain();
      riverGain.gain.value = 0.45;
      riverSrc.connect(riverFilter).connect(riverGain).connect(masterGain);
      riverSrc.start();

      // 2. Desert / Foothill Wind Breeze Channel
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 2.4;

      // LFO sweeping wind resonance subtly
      const windLfo = ctx.createOscillator();
      windLfo.frequency.value = 0.12;
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.value = 120;
      windLfo.connect(windLfoGain).connect(windFilter.frequency);
      windLfo.start();

      windGain = ctx.createGain();
      windGain.gain.value = 0.25;
      windSrc.connect(windFilter).connect(windGain).connect(masterGain);
      windSrc.start();

      // 3. Soft Market / Town Warmth Channel
      marketGain = ctx.createGain();
      marketGain.gain.value = 0.3;
      marketGain.connect(masterGain);

      // Periodic soft ancient pentatonic wooden/bronze chime notes for town ambiance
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
        env.gain.exponentialRampToValueAtTime(0.045, now + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        osc.connect(env).connect(marketGain);
        osc.start(now);
        osc.stop(now + 1.45);
      }, 4200);

      return ctx;
    } catch {
      return null;
    }
  };

  return {
    setMuted: (muted: boolean) => {
      isMuted = muted;
      const c = ensureContext();
      if (c && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.16, c.currentTime, 0.15);
      }
    },
    setTheme: (theme: IndusEnvironmentTheme, hasRiver: boolean, hasMarket: boolean) => {
      currentHasMarket = hasMarket;
      const c = ensureContext();
      if (!c) return;
      const now = c.currentTime;
      if (riverGain) {
        riverGain.gain.setTargetAtTime(hasRiver ? 0.45 : 0.06, now, 0.3);
      }
      if (windGain) {
        const strongWind =
          theme === 'kutch_arid_stone' ||
          theme === 'makran_coastal' ||
          theme === 'himalayan_foothills';
        windGain.gain.setTargetAtTime(strongWind ? 0.5 : 0.2, now, 0.3);
      }
      if (marketGain) {
        marketGain.gain.setTargetAtTime(hasMarket ? 0.32 : 0.08, now, 0.3);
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
        env.gain.exponentialRampToValueAtTime(0.14, t + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        osc.connect(env).connect(masterGain!);
        osc.start(t);
        osc.stop(t + 1.65);
      });
    },
    dispose: () => {
      isDisposed = true;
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

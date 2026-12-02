/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Timed 6s Chrono-Tunnel -> 1s White Arrival Flash -> 2s Ancient Title Card ("You have arrived.")
 * Never loops or stalls. Skip jumps straight to the arrival card, then auto-opens the 3D city.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { FastForward, Compass, MapPin, Sparkles, Shield, Droplets, Waves } from 'lucide-react';
import type {
  HistoricalPeriodDefinition,
  HistoricalSettlement,
} from '../../../../lib/simulations/timeTravel/types';

interface TimeMachineArrivalProps {
  settlement: HistoricalSettlement;
  period: HistoricalPeriodDefinition;
  onComplete: () => void;
}

type ArrivalPhase = 'warp' | 'flash' | 'title_card';

const TEMPORAL_MILESTONES = [
  { year: 2026, era: 'CE', label: 'Present Day · AI Whiteboard Lab' },
  { year: 1750, era: 'CE', label: 'Industrial Steam Era' },
  { year: 1200, era: 'CE', label: 'Silk Road Maritime Era' },
  { year: 320, era: 'CE', label: 'Classical Astronomy' },
  { year: 326, era: 'BCE', label: 'River Indus Crossing' },
  { year: 600, era: 'BCE', label: 'Early Cities of Northern India' },
  { year: 1300, era: 'BCE', label: 'Late Bronze Age Transition' },
  { year: 1900, era: 'BCE', label: 'Late Harappan Transformation' },
  { year: 2300, era: 'BCE', label: 'Mature Indus Urban Peak' },
  { year: 2900, era: 'BCE', label: 'Early Harappan Formative Era' },
];

const ASSEMBLY_STEPS = [
  { progress: 0.08, text: 'Locking temporal coordinates...', icon: Compass },
  { progress: 0.28, text: 'Tracing ancient river & monsoon plains...', icon: Waves },
  { progress: 0.52, text: 'Raising baked-brick walls, arches & doorways...', icon: Shield },
  { progress: 0.74, text: 'Filling wells, drains & the Great Bath...', icon: Droplets },
  { progress: 0.9, text: 'Opening markets, workshops & town life...', icon: Sparkles },
];

export const TimeMachineArrival: React.FC<TimeMachineArrivalProps> = ({
  settlement,
  period,
  onComplete,
}) => {
  const targetYear = period.id === 'early' ? -2900 : period.id === 'mature' ? -2300 : -1650;
  const targetYearLabel = `${Math.abs(targetYear)} BCE`;

  const [phase, setPhase] = useState<ArrivalPhase>('warp');
  const [displayYear, setDisplayYear] = useState(2026);
  const [progressPct, setProgressPct] = useState(0);
  const [currentStepText, setCurrentStepText] = useState(ASSEMBLY_STEPS[0].text);
  const [activeMilestone, setActiveMilestone] = useState(TEMPORAL_MILESTONES[0]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const completedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const finishSequence = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    onCompleteRef.current();
  }, []);

  // Skip jumps directly to the ancient arrival card, then opens the city after 2s
  const handleSkipToArrivalCard = useCallback(() => {
    if (completedRef.current || phase === 'title_card') return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setDisplayYear(targetYear);
    setProgressPct(100);
    setPhase('title_card');
    const cardTimer = window.setTimeout(() => {
      finishSequence();
    }, 2000);
    timersRef.current.push(cardTimer);
  }, [phase, targetYear, finishSequence]);

  // Strict non-looping timeline: 6s warp -> 1s white flash -> 2s arrival title card -> onComplete
  useEffect(() => {
    completedRef.current = false;
    const WARP_MS = 6000;
    const FLASH_MS = 1000;
    const CARD_MS = 2000;

    const flashTimer = window.setTimeout(() => {
      setDisplayYear(targetYear);
      setProgressPct(100);
      setPhase('flash');

      const cardTimer = window.setTimeout(() => {
        setPhase('title_card');

        const doneTimer = window.setTimeout(() => {
          finishSequence();
        }, CARD_MS);
        timersRef.current.push(doneTimer);
      }, FLASH_MS);
      timersRef.current.push(cardTimer);
    }, WARP_MS);

    timersRef.current.push(flashTimer);

    // Smooth visual countdown loop over the 6s warp
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      if (completedRef.current) return;
      const elapsed = now - start;
      const t = Math.min(1, elapsed / WARP_MS);
      const eased = 1 - Math.pow(1 - t, 2.5);
      setProgressPct(Math.round(eased * 100));

      const yr = Math.round(2026 + (targetYear - 2026) * eased);
      setDisplayYear(yr);

      const closest = TEMPORAL_MILESTONES.reduce((prev, curr) => {
        const prevTarget = prev.era === 'BCE' ? -prev.year : prev.year;
        const currTarget = curr.era === 'BCE' ? -curr.year : curr.year;
        return Math.abs(currTarget - yr) < Math.abs(prevTarget - yr) ? curr : prev;
      });
      setActiveMilestone(closest);

      for (let i = ASSEMBLY_STEPS.length - 1; i >= 0; i--) {
        if (eased >= ASSEMBLY_STEPS[i].progress) {
          setCurrentStepText(ASSEMBLY_STEPS[i].text);
          break;
        }
      }

      if (t < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, [settlement.id, period.id, targetYear, finishSequence]);

  // Background Warp + Dust Motes Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const particles = Array.from({ length: 160 }, () => ({
      x: (Math.random() - 0.5) * width,
      y: (Math.random() - 0.5) * height,
      z: Math.random() * 1000 + 80,
      prevZ: 1000,
      color: Math.random() > 0.35 ? '#f59e0b' : Math.random() > 0.5 ? '#fde68a' : '#38bdf8',
      speed: Math.random() * 16 + 16,
    }));

    const render = () => {
      ctx.fillStyle = phase === 'title_card' ? 'rgba(22, 14, 8, 0.35)' : 'rgba(2, 6, 23, 0.28)';
      ctx.fillRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;

      for (const p of particles) {
        p.prevZ = p.z;
        p.z -= phase === 'title_card' ? p.speed * 0.14 : p.speed;
        if (p.z <= 10) {
          p.z = 1000;
          p.prevZ = 1000;
          p.x = (Math.random() - 0.5) * width;
          p.y = (Math.random() - 0.5) * height;
        }

        const scale = 300 / p.z;
        const prevScale = 300 / p.prevZ;
        const sx = cx + p.x * scale;
        const sy = cy + p.y * scale;
        const px = cx + p.x * prevScale;
        const py = cy + p.y * prevScale;

        if (phase === 'title_card') {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.2, 2.8 * scale), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, 2.8 * scale);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        }
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, [phase]);

  const yearLabel =
    displayYear > 0
      ? `${displayYear} CE`
      : displayYear === 0
      ? '1 BCE'
      : `${Math.abs(displayYear)} BCE`;

  const ActiveIcon =
    ASSEMBLY_STEPS.find((s) => s.text === currentStepText)?.icon || Compass;

  return (
    <div
      data-testid="time-machine-arrival"
      className="fixed inset-0 z-[120] bg-slate-950 text-white flex flex-col items-center justify-between p-6 sm:p-10 select-none overflow-hidden"
    >
      {/* Background Chrono Tunnel / Warm Dust Motes Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />

      {/* 1-Second White Arrival Flash */}
      <AnimatePresence>
        {phase === 'flash' && (
          <motion.div
            key="arrival-flash"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0.85] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.95, ease: 'easeInOut' }}
            className="fixed inset-0 z-[140] bg-white pointer-events-none"
          />
        )}
      </AnimatePresence>

      {/* Ancient-Style Arrival Title Card (2 Seconds) */}
      <AnimatePresence mode="wait">
        {phase === 'title_card' ? (
          <motion.div
            key="arrival-title-card"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="relative z-[130] my-auto flex flex-col items-center justify-center text-center max-w-2xl px-8 py-10 rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-amber-950/90 via-stone-950/95 to-stone-950 shadow-[0_0_90px_rgba(245,158,11,0.45)]"
          >
            {/* Soft Ornamental Top Divider */}
            <div className="flex items-center gap-3 mb-4 text-amber-300/90">
              <span className="h-px w-12 bg-gradient-to-r from-transparent to-amber-400" />
              <Sparkles className="w-5 h-5 text-amber-300" />
              <span className="h-px w-12 bg-gradient-to-l from-transparent to-amber-400" />
            </div>

            <div className="text-xs font-bold uppercase tracking-[0.35em] text-amber-300/90 mb-2">
              {targetYearLabel} · {period.label}
            </div>

            <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-amber-50 mb-3 drop-shadow-[0_0_30px_rgba(251,191,36,0.55)]">
              {settlement.name}
            </h1>

            <p className="text-base sm:text-xl font-semibold text-amber-200 mb-5">
              You have arrived.
            </p>

            <p className="text-xs sm:text-sm text-stone-300 max-w-md leading-relaxed">
              {settlement.riverOrCoastContext}
            </p>
          </motion.div>
        ) : (
          <>
            {/* Top Header Bar */}
            <div className="relative z-10 w-full max-w-5xl flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center text-amber-300">
                  <Compass className="w-5 h-5 animate-spin" style={{ animationDuration: '8s' }} />
                </div>
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-400">
                    Veylentra Time Machine
                  </div>
                  <div className="text-sm font-bold text-slate-200">
                    Traveling to {settlement.name} ({targetYearLabel})
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSkipToArrivalCard}
                className="px-4 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 hover:border-amber-500/60 text-xs font-bold text-slate-100 flex items-center gap-2 cursor-pointer transition shadow-lg"
              >
                <FastForward className="w-4 h-4 text-amber-400" />
                <span>Skip Warp</span>
              </button>
            </div>

            {/* Center Cinematic Odometer */}
            <div className="relative z-10 flex flex-col items-center justify-center text-center max-w-2xl my-auto">
              <div className="relative mb-6 flex items-center justify-center">
                <div
                  className="w-44 h-44 sm:w-52 sm:h-52 rounded-full border-2 border-dashed border-amber-400/45 animate-spin"
                  style={{ animationDuration: '12s' }}
                />
                <div
                  className="absolute w-32 h-32 sm:w-40 sm:h-40 rounded-full border border-sky-400/50 animate-spin"
                  style={{ animationDuration: '8s', animationDirection: 'reverse' }}
                />
                <div className="absolute w-24 h-24 rounded-full border-2 border-amber-500/80 bg-amber-500/15 flex flex-col items-center justify-center shadow-[0_0_45px_rgba(245,158,11,0.45)]">
                  <ActiveIcon className="w-9 h-9 text-amber-300" />
                </div>
              </div>

              <div className="text-5xl sm:text-7xl font-black font-mono tracking-tight text-white mb-2 drop-shadow-[0_0_24px_rgba(255,255,255,0.4)]">
                {yearLabel}
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/80 border border-amber-500/40 text-amber-300 text-xs font-semibold mb-4">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Passing: {activeMilestone.label}</span>
              </div>

              <div className="flex items-center justify-center gap-2 text-lg sm:text-xl font-bold text-white mb-1">
                <MapPin className="w-5 h-5 text-amber-400" />
                <span>{settlement.name} · {period.label}</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 max-w-lg mb-6 leading-relaxed">
                {settlement.riverOrCoastContext}
              </p>

              <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-xl p-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-1.5">
                  <span className="text-sky-300 flex items-center gap-1.5">
                    <ActiveIcon className="w-3.5 h-3.5 text-amber-400" /> {currentStepText}
                  </span>
                  <span className="font-mono text-amber-400">{progressPct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 via-amber-400 to-orange-500 transition-all duration-75"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Bottom Ticker */}
            <div className="relative z-10 w-full max-w-5xl flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-800/80 pt-3">
              <span>Chrono-Warp Progress · 6s Transit</span>
              <span>{period.dateRange}</span>
            </div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

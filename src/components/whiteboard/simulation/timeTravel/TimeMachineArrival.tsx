/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Full-Screen Chrono-Tunnel Time Travel Arrival Experience
 * Immersive countdown warp from 2026 CE to ancient Indus Valley era.
 * Temporal particles, milestone era milestones, holographic city assembly stages,
 * and skippable prompt with instant arrival transition.
 */

import React, { useEffect, useRef, useState } from 'react';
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

const TEMPORAL_MILESTONES = [
  { year: 2026, era: 'CE', label: 'Present Day · AI Whiteboard Lab' },
  { year: 1750, era: 'CE', label: 'Industrial Steam Engine' },
  { year: 1200, era: 'CE', label: 'Silk Road & Medieval Maritime Networks' },
  { year: 320, era: 'CE', label: 'Classical Astronomy & Metallurgical Guilds' },
  { year: 326, era: 'BCE', label: 'Alexander in the Punjab' },
  { year: 600, era: 'BCE', label: 'Second Urbanization of Northern India' },
  { year: 1300, era: 'BCE', label: 'Late Bronze Age Transition' },
  { year: 1900, era: 'BCE', label: 'Late Harappan Regional Reorganization' },
  { year: 2300, era: 'BCE', label: 'Mature Indus Civilization Peak' },
  { year: 2900, era: 'BCE', label: 'Early Harappan Formative Phase' },
];

const ASSEMBLY_STEPS = [
  { progress: 0.1, text: 'Calibrating geospatial quantum coordinate...', icon: Compass },
  { progress: 0.28, text: 'Surveying ancient river channels & alluvium...', icon: Waves },
  { progress: 0.52, text: 'Erecting baked-brick citadel ramparts & grid streets...', icon: Shield },
  { progress: 0.74, text: 'Opening covered drains & freshwater reservoirs...', icon: Droplets },
  { progress: 0.9, text: 'Materializing citizens, craft workshops & Great Bath...', icon: Sparkles },
];

export const TimeMachineArrival: React.FC<TimeMachineArrivalProps> = ({
  settlement,
  period,
  onComplete,
}) => {
  const targetYear = period.id === 'early' ? -2900 : period.id === 'mature' ? -2300 : -1650;
  const [displayYear, setDisplayYear] = useState(2026);
  const [progressPct, setProgressPct] = useState(0);
  const [currentStepText, setCurrentStepText] = useState(ASSEMBLY_STEPS[0].text);
  const [activeMilestone, setActiveMilestone] = useState(TEMPORAL_MILESTONES[0]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    // 1. Warp canvas particle tunnel animation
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

    // 180 temporal warp particles streaming toward/away from center
    const particles = Array.from({ length: 180 }, () => ({
      x: (Math.random() - 0.5) * width,
      y: (Math.random() - 0.5) * height,
      z: Math.random() * 1000 + 100,
      prevZ: 1000,
      color: Math.random() > 0.4 ? '#f59e0b' : Math.random() > 0.5 ? '#38bdf8' : '#e0e7ff',
      speed: Math.random() * 14 + 18,
    }));

    const render = () => {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
      ctx.fillRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2;

      for (const p of particles) {
        p.prevZ = p.z;
        p.z -= p.speed;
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

        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, 3 * scale);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }

      // Chrono tunnel concentric rings
      const time = performance.now() * 0.002;
      for (let r = 1; r <= 4; r++) {
        const rad = ((time * 70 * r) % 450) + 40;
        const alpha = Math.max(0, 1 - rad / 450) * 0.35;
        ctx.strokeStyle = `rgba(245, 158, 11, ${alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    const durationMs = 3200; // 3.2s cinematic arrival warp
    const start = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth exponential deceleration as arrival approaches
      const eased = 1 - Math.pow(1 - t, 2.8);
      const pct = Math.round(eased * 100);
      setProgressPct(pct);

      const yr = Math.round(2026 + (targetYear - 2026) * eased);
      setDisplayYear(yr);

      // Find matched milestone
      const closest = TEMPORAL_MILESTONES.reduce((prev, curr) => {
        const prevTarget = prev.era === 'BCE' ? -prev.year : prev.year;
        const currTarget = curr.era === 'BCE' ? -curr.year : curr.year;
        return Math.abs(currTarget - yr) < Math.abs(prevTarget - yr) ? curr : prev;
      });
      setActiveMilestone(closest);

      // Assembly text step
      for (let i = ASSEMBLY_STEPS.length - 1; i >= 0; i--) {
        if (eased >= ASSEMBLY_STEPS[i].progress) {
          setCurrentStepText(ASSEMBLY_STEPS[i].text);
          break;
        }
      }

      if (t >= 1) {
        onComplete();
      } else {
        raf = requestAnimationFrame(step);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetYear, onComplete]);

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
      {/* Background Starfield / Chrono Warp Tunnel Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />

      {/* Radial Vignette & Grid Horizon */}
      <div className="absolute inset-0 bg-radial-gradient from-transparent via-slate-950/40 to-slate-950 pointer-events-none" />

      {/* Top Header Bar */}
      <div className="relative z-10 w-full max-w-5xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center text-amber-300">
            <Compass className="w-5 h-5 animate-spin" style={{ animationDuration: '8s' }} />
          </div>
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-400">
              Veylentra Quantum Chronosphere
            </div>
            <div className="text-sm font-bold text-slate-200">
              Temporal Displacement Vector: {settlement.name}
            </div>
          </div>
        </div>

        {/* Skip Button */}
        <button
          type="button"
          onClick={onComplete}
          className="px-4 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 hover:border-amber-500/60 text-xs font-bold text-slate-100 flex items-center gap-2 cursor-pointer transition shadow-lg backdrop-blur-md"
        >
          <FastForward className="w-4 h-4 text-amber-400" />
          <span>Skip Warp & Enter City</span>
        </button>
      </div>

      {/* Center Cinematic Odometer & Holographic Assembly Pod */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center max-w-2xl my-auto">
        {/* Holographic Concentric Rings */}
        <div className="relative mb-6 flex items-center justify-center">
          <div
            className="w-48 h-48 sm:w-56 sm:h-56 rounded-full border-2 border-dashed border-amber-400/40 animate-spin"
            style={{ animationDuration: '14s' }}
          />
          <div
            className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-sky-400/50 animate-spin"
            style={{ animationDuration: '9s', animationDirection: 'reverse' }}
          />
          <div className="absolute w-28 h-28 rounded-full border-2 border-amber-500/80 bg-amber-500/10 flex flex-col items-center justify-center shadow-[0_0_40px_rgba(245,158,11,0.35)]">
            <ActiveIcon className="w-10 h-10 text-amber-300 animate-pulse" />
          </div>
        </div>

        {/* Big Year Countdown Odometer */}
        <div className="text-5xl sm:text-7xl font-black font-mono tracking-tight text-white mb-2 drop-shadow-[0_0_24px_rgba(255,255,255,0.4)]">
          {yearLabel}
        </div>

        {/* Historical Milestone Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/80 border border-amber-500/40 text-amber-300 text-xs font-semibold mb-4">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Crossing: {activeMilestone.label}</span>
        </div>

        {/* Destination Settlement Context */}
        <div className="flex items-center justify-center gap-2 text-lg sm:text-xl font-bold text-white mb-1">
          <MapPin className="w-5 h-5 text-amber-400" />
          <span>{settlement.name} · {period.label} ({period.dateRange})</span>
        </div>
        <p className="text-xs sm:text-sm text-slate-300 max-w-lg mb-6 leading-relaxed">
          {settlement.riverOrCoastContext}
        </p>

        {/* Assembly Phase Indicator */}
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-xl p-3 shadow-inner">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-1.5">
            <span className="text-sky-300 flex items-center gap-1.5">
              <ActiveIcon className="w-3.5 h-3.5 text-amber-400" /> {currentStepText}
            </span>
            <span className="font-mono text-amber-400">{progressPct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-amber-400 to-orange-500 transition-all duration-75 shadow-[0_0_12px_rgba(245,158,11,0.8)]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Status Ticker */}
      <div className="relative z-10 w-full max-w-5xl flex flex-wrap items-center justify-between text-[11px] text-slate-400 border-t border-slate-800/80 pt-3 gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-slate-300 font-semibold">Archaeological Chrono-Stabilizer: Active</span>
        </div>
        <div>
          {settlement.cautiousReconstruction ? (
            <span className="text-amber-400 font-medium">Cautious Stratigraphic Reconstruction Mode</span>
          ) : (
            <span className="text-slate-400">Excavation Layer Depth: Mature Urban Horizon</span>
          )}
        </div>
      </div>
    </div>
  );
};

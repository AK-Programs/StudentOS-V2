/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Skippable Time-Machine Chrono Arrival Transition
 * Brief animated jump from present day to chosen Indus Valley settlement & chronological era.
 */

import React, { useEffect, useState } from 'react';
import { FastForward, Hourglass, Compass, MapPin } from 'lucide-react';
import type {
  HistoricalPeriodDefinition,
  HistoricalSettlement,
} from '../../../../lib/simulations/timeTravel/types';

interface TimeMachineArrivalProps {
  settlement: HistoricalSettlement;
  period: HistoricalPeriodDefinition;
  onComplete: () => void;
}

export const TimeMachineArrival: React.FC<TimeMachineArrivalProps> = ({
  settlement,
  period,
  onComplete,
}) => {
  const targetYear = period.id === 'early' ? -2900 : period.id === 'mature' ? -2300 : -1650;
  const [displayYear, setDisplayYear] = useState(2026);
  const [progressPct, setProgressPct] = useState(0);

  useEffect(() => {
    const durationMs = 1500;
    const start = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgressPct(Math.round(eased * 100));
      setDisplayYear(Math.round(2026 + (targetYear - 2026) * eased));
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

  return (
    <div
      data-testid="time-machine-arrival"
      className="relative w-full h-[380px] sm:h-[460px] rounded-2xl border border-orange-500/40 bg-slate-950 overflow-hidden flex flex-col items-center justify-center p-6 text-center select-none"
    >
      {/* Concentric Chronosphere Rings */}
      <div className="relative mb-5 flex items-center justify-center">
        <div className="w-28 h-28 rounded-full border-2 border-dashed border-orange-400/50 animate-spin" style={{ animationDuration: '9s' }} />
        <div className="absolute w-20 h-20 rounded-full border-2 border-sky-400/50" />
        <div className="absolute p-4 rounded-full bg-orange-500/20 border border-orange-400/60 text-orange-300">
          <Hourglass className="w-8 h-8" />
        </div>
      </div>

      <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-sky-300 mb-1 flex items-center gap-1.5">
        <Compass className="w-3.5 h-3.5" /> Calibrating Time Coordinates
      </div>

      <div className="text-3xl sm:text-4xl font-black font-mono text-white tracking-tight mb-2">
        {yearLabel}
      </div>

      <div className="flex items-center justify-center gap-2 text-sm font-bold text-orange-300 mb-1">
        <MapPin className="w-4 h-4" />
        <span>{settlement.name} · {period.label}</span>
      </div>
      <p className="text-xs text-slate-400 max-w-md mb-5">
        {settlement.riverOrCoastContext}
      </p>

      {/* Progress Track */}
      <div className="w-64 max-w-full h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden mb-5">
        <div
          className="h-full bg-gradient-to-r from-sky-500 to-orange-500 transition-all duration-75"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <button
        type="button"
        onClick={onComplete}
        className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
      >
        <FastForward className="w-3.5 h-3.5 text-orange-400" />
        <span>Skip Arrival Transition</span>
      </button>
    </div>
  );
};

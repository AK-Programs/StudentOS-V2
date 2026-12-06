/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vytron Holo Reticle & HUD Overlays
 * Features:
 * - Cybernetic corner brackets (HUD framing)
 * - Subtle holographic scanlines
 * - Animated activity pulse / frequency visualizer bars for real-time organelle & physical mechanisms
 */

import React from 'react';

interface VytronHudFrameProps {
  className?: string;
  showScanlines?: boolean;
  children?: React.ReactNode;
}

export const VytronHudFrame: React.FC<VytronHudFrameProps> = ({
  className = '',
  showScanlines = false,
  children,
}) => {
  return (
    <div className={`relative ${className}`}>
      {/* Corner Brackets */}
      <span className="pointer-events-none absolute top-1.5 left-1.5 w-3 h-3 border-t-2 border-l-2 border-sky-400/60 z-20" />
      <span className="pointer-events-none absolute top-1.5 right-1.5 w-3 h-3 border-t-2 border-r-2 border-sky-400/60 z-20" />
      <span className="pointer-events-none absolute bottom-1.5 left-1.5 w-3 h-3 border-b-2 border-l-2 border-sky-400/60 z-20" />
      <span className="pointer-events-none absolute bottom-1.5 right-1.5 w-3 h-3 border-b-2 border-r-2 border-sky-400/60 z-20" />

      {/* Subtle Holographic Scanlines */}
      {showScanlines && (
        <div
          className="pointer-events-none absolute inset-0 z-10 opacity-[0.035] bg-[linear-gradient(rgba(14,165,233,0)_50%,rgba(14,165,233,0.35)_50%)] bg-[length:100%_4px]"
          aria-hidden="true"
        />
      )}

      {children}
    </div>
  );
};

interface VytronActivityPulseProps {
  active?: boolean;
  color?: string;
  barCount?: number;
}

export const VytronActivityPulse: React.FC<VytronActivityPulseProps> = ({
  active = true,
  color = '#38bdf8',
  barCount = 5,
}) => {
  return (
    <div className="flex items-end gap-0.5 h-3.5 px-1 py-0.5" aria-hidden="true">
      {Array.from({ length: barCount }).map((_, idx) => (
        <span
          key={idx}
          className={`w-0.5 rounded-full transition-all duration-300 ${active ? 'animate-pulse' : 'h-1 opacity-40'}`}
          style={{
            backgroundColor: color,
            height: active ? `${35 + ((idx * 27) % 65)}%` : '20%',
            animationDelay: `${idx * 120}ms`,
            animationDuration: '900ms',
          }}
        />
      ))}
    </div>
  );
};

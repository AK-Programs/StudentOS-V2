/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vytron Spotlight Card — Futuristic Interactive 3D Card
 * Features:
 * - Dynamic cursor spotlight tracking (Aceternity UI Card Spotlight)
 * - 3D Perspective Tilt on hover (React Bits Tilt Card)
 * - Animated Cyber Border Beam (21st.dev / Magic UI Border Beam)
 * - Sci-Fi HUD Corner Brackets
 * - Accessible, keyboard-focusable, and respects prefers-reduced-motion.
 */

import React, { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface VytronSpotlightCardProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  spotlightColor?: string;
  borderColor?: string;
  showBorderBeam?: boolean;
  borderBeamColor?: string;
  'data-testid'?: string;
  tiltMaxAngle?: number;
}

export const VytronSpotlightCard: React.FC<VytronSpotlightCardProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(56, 189, 248, 0.18)',
  borderColor = 'rgba(56, 189, 248, 0.28)',
  showBorderBeam = true,
  borderBeamColor = '#38bdf8',
  tiltMaxAngle = 7,
  onClick,
  'data-testid': testId,
  ...rest
}) => {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const [mousePos, setMousePos] = useState<{ x: number; y: number; isHovered: boolean }>({
    x: 0,
    y: 0,
    isHovered: false,
  });
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setMousePos({ x, y, isHovered: true });

    if (!shouldReduceMotion) {
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rx = ((y - centerY) / centerY) * -tiltMaxAngle;
      const ry = ((x - centerX) / centerX) * tiltMaxAngle;
      setTilt({ rx, ry });
    }
  };

  const handleMouseEnter = () => {
    setMousePos((prev) => ({ ...prev, isHovered: true }));
  };

  const handleMouseLeave = () => {
    setMousePos((prev) => ({ ...prev, isHovered: false }));
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <motion.button
      ref={cardRef}
      type="button"
      data-testid={testId}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        transform:
          shouldReduceMotion || !mousePos.isHovered
            ? 'none'
            : `perspective(900px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) scale3d(1.015, 1.015, 1)`,
        transition: mousePos.isHovered
          ? 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 200ms ease'
          : 'transform 450ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 300ms ease',
      }}
      className={`group relative text-left rounded-2xl bg-slate-900/80 hover:bg-slate-900/95 border shadow-2xl overflow-hidden flex flex-col justify-between cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${className}`}
      {...(rest as any)}
    >
      {/* Dynamic Cursor Spotlight Radial Glow */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: mousePos.isHovered ? 1 : 0,
          background: `radial-gradient(420px circle at ${mousePos.x}px ${mousePos.y}px, ${spotlightColor}, transparent 75%)`,
        }}
      />

      {/* Cybernetic HUD Corner Brackets */}
      <div className="pointer-events-none absolute inset-0 p-2.5">
        {/* Top-left */}
        <span className="absolute top-2 left-2 w-2.5 h-2.5 border-t border-l border-sky-400/40 group-hover:border-sky-300 transition-colors" />
        {/* Top-right */}
        <span className="absolute top-2 right-2 w-2.5 h-2.5 border-t border-r border-sky-400/40 group-hover:border-sky-300 transition-colors" />
        {/* Bottom-left */}
        <span className="absolute bottom-2 left-2 w-2.5 h-2.5 border-b border-l border-sky-400/40 group-hover:border-sky-300 transition-colors" />
        {/* Bottom-right */}
        <span className="absolute bottom-2 right-2 w-2.5 h-2.5 border-b border-r border-sky-400/40 group-hover:border-sky-300 transition-colors" />
      </div>

      {/* Animated Cyber Border Beam (when hovered) */}
      {showBorderBeam && !shouldReduceMotion && (
        <div
          className="pointer-events-none absolute -inset-[1px] rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="absolute inset-[-100%] animate-[spin_6s_linear_infinite]"
            style={{
              background: `conic-gradient(from 0deg, transparent 0 320deg, ${borderBeamColor} 345deg, transparent 360deg)`,
            }}
          />
          <div className="absolute inset-[1px] rounded-[15px] bg-slate-950/90" />
        </div>
      )}

      {/* Subtle Dot Matrix Backdrop Accent */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04] group-hover:opacity-[0.09] transition-opacity"
        style={{
          backgroundImage: 'radial-gradient(circle, #38bdf8 1px, transparent 1px)',
          backgroundSize: '16px 16px',
        }}
      />

      {/* Card Content */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between">
        {children}
      </div>
    </motion.button>
  );
};

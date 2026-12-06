/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vytron Shimmer Button — Futuristic Animated Button
 * Inspired by 21st.dev & Aceternity UI Shimmer Button.
 * Features an ethereal light shimmer sweep, neon glow border, and spring click feedback.
 */

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface VytronShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  shimmerColor?: string;
  glowColor?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const VytronShimmerButton: React.FC<VytronShimmerButtonProps> = ({
  children,
  className = '',
  shimmerColor = '#38bdf8',
  glowColor = 'rgba(56, 189, 248, 0.35)',
  variant = 'primary',
  size = 'md',
  onClick,
  ...rest
}) => {
  const shouldReduceMotion = useReducedMotion();

  const sizeClasses =
    size === 'sm'
      ? 'px-3 py-1.5 text-xs'
      : size === 'lg'
      ? 'px-5 py-2.5 text-sm'
      : 'px-4 py-2 text-xs sm:text-sm';

  const baseVariant =
    variant === 'primary'
      ? 'bg-slate-900/90 text-white border-sky-500/40 hover:border-sky-400'
      : variant === 'secondary'
      ? 'bg-slate-900/60 text-slate-200 border-slate-700 hover:border-slate-500'
      : 'bg-transparent text-slate-300 border-transparent hover:bg-slate-800/60';

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
      className={`group relative overflow-hidden rounded-xl font-bold tracking-wide border cursor-pointer inline-flex items-center justify-center gap-2 transition-all shadow-lg ${sizeClasses} ${baseVariant} ${className}`}
      {...(rest as any)}
    >
      {/* Animated Light Shimmer Sweep */}
      {!shouldReduceMotion && (
        <span
          className="pointer-events-none absolute -inset-[100%] opacity-0 group-hover:opacity-100 transition-opacity duration-300 animate-[spin_4s_linear_infinite]"
          aria-hidden="true"
          style={{
            background: `conic-gradient(from 0deg, transparent 0 330deg, ${shimmerColor} 345deg, transparent 360deg)`,
          }}
        />
      )}

      {/* Subtle Inner Glow Layer */}
      <span
        className="pointer-events-none absolute inset-[1px] rounded-[11px] bg-slate-950/80 group-hover:bg-slate-950/60 transition-colors"
        aria-hidden="true"
      />

      {/* Button Content */}
      <span className="relative z-10 flex items-center justify-center gap-2">
        {children}
      </span>
    </motion.button>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion
} from 'motion/react';
import { X, ChevronDown, Check, AlertCircle, Info, AlertTriangle } from 'lucide-react';
import { soundService } from '../../lib/soundService';

export const NumberTicker: React.FC<{
  value: number;
  direction?: 'up' | 'down';
  delay?: number;
  className?: string;
  prefix?: string;
  suffix?: string;
  decimals?: number;
}> = ({
  value,
  direction = 'up',
  delay = 0,
  className = '',
  prefix = '',
  suffix = '',
  decimals = 0
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const motionVal = useMotionValue(direction === 'down' ? value : 0);
  const springVal = useSpring(motionVal, { damping: 30, stiffness: 120 });
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (prefersReduced) {
      motionVal.set(value);
      return;
    }
    const timer = setTimeout(() => {
      motionVal.set(value);
    }, delay * 1000);
    return () => clearTimeout(timer);
  }, [motionVal, value, delay, prefersReduced]);

  useEffect(() => {
    return springVal.on('change', (latest) => {
      if (ref.current) {
        const formatted = latest.toLocaleString('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        });
        ref.current.textContent = `${prefix}${formatted}${suffix}`;
      }
    });
  }, [springVal, prefix, suffix, decimals]);

  return (
    <span ref={ref} className={`inline-block tabular-nums font-mono ${className}`}>
      {prefix}
      {value.toFixed(decimals)}
      {suffix}
    </span>
  );
};

export const AnimatedCircularProgressBar: React.FC<{
  max?: number;
  value: number;
  min?: number;
  gaugePrimaryColor?: string;
  gaugeSecondaryColor?: string;
  className?: string;
  size?: number;
  strokeWidth?: number;
  children?: React.ReactNode;
}> = ({
  max = 100,
  value,
  min = 0,
  gaugePrimaryColor = '#6366f1',
  gaugeSecondaryColor = 'rgba(255, 255, 255, 0.08)',
  className = '',
  size = 120,
  strokeWidth = 10,
  children
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const percentage = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 transform">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke={gaugeSecondaryColor} strokeWidth={strokeWidth} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={gaugePrimaryColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {children || <span className="font-mono text-lg font-black text-white">{Math.round(percentage)}%</span>}
      </div>
    </div>
  );
};

export const BorderBeam: React.FC<{
  className?: string;
  size?: number;
  duration?: number;
  borderWidth?: number;
  colorFrom?: string;
  colorTo?: string;
}> = ({
  className = '',
  size = 200,
  duration = 12,
  borderWidth = 1.5,
  colorFrom = '#6366f1',
  colorTo = '#ec4899'
}) => {
  return (
    <div
      style={
        {
          '--size': `${size}px`,
          '--duration': `${duration}s`,
          '--border-width': `${borderWidth}px`,
          '--color-from': colorFrom,
          '--color-to': colorTo
        } as React.CSSProperties
      }
      className={`pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent [mask-clip:padding-box,border-box] [mask-composite:intersect] [mask-image:linear-gradient(transparent,transparent),linear-gradient(#000,#000)] ${className}`}
    >
      <div
        className="absolute aspect-square w-full rounded-full bg-gradient-to-r from-[var(--color-from)] to-[var(--color-to)] opacity-20 blur-sm motion-safe:animate-border-beam"
        style={{ animation: `border-beam var(--duration) infinite linear` }}
      />
    </div>
  );
};

export const CardSpotlight: React.FC<{
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  radius?: number;
  onClick?: () => void;
}> = ({ children, className = '', spotlightColor = 'rgba(99, 102, 241, 0.16)', radius = 300, onClick }) => {
  const divRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState<number>(0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!divRef.current) return;
    const rect = divRef.current.getBoundingClientRect();
    setPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => setOpacity(0)}
      onClick={onClick}
      className={`relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/80 transition-colors duration-300 ${className}`}
    >
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300"
        style={{
          opacity,
          background: `radial-gradient(${radius}px circle at ${position.x}px ${position.y}px, ${spotlightColor}, transparent 80%)`
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
};

export const SplitTextReveal: React.FC<{
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
}> = ({ text, className = '', delay = 0, stagger = 0.04 }) => {
  const words = text.split(' ');
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={`inline-flex flex-wrap gap-x-1.5 ${className}`}>
      {words.map((word, wordIndex) => (
        <span key={wordIndex} className="inline-block overflow-hidden">
          <motion.span
            className="inline-block"
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{ duration: 0.45, delay: delay + wordIndex * stagger, ease: [0.2, 0.65, 0.3, 0.9] }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </span>
  );
};

export interface TabItem {
  id: string;
  label: string;
  badge?: number | string;
  icon?: React.ReactNode;
}

export const AnimatedTabs: React.FC<{
  layoutId?: string;
  activeTab: string;
  onTabChange: (id: string) => void;
  tabs: TabItem[];
  className?: string;
}> = ({ layoutId = 'animated-tab-pill', activeTab, onTabChange, tabs, className = '' }) => {
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur-md ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            type="button"
            onClick={() => {
              onTabChange(tab.id);
              try {
                soundService.playTone(520, 'sine', 0.03);
              } catch (_) {}
            }}
            className={`relative px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors duration-200 cursor-pointer flex items-center gap-1.5 z-10 ${
              isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
            }`}
          >
            {isActive && (
              <motion.div
                layoutId={prefersReduced ? undefined : layoutId}
                transition={{ type: 'spring', bounce: 0.18, duration: 0.4 }}
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 shadow-md shadow-sky-500/25 -z-10"
              />
            )}
            {tab.icon && <span className="w-3.5 h-3.5 shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export const AnimatedSkeleton: React.FC<{
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  className?: string;
}> = ({ width, height, borderRadius = '0.75rem', className = '' }) => {
  const style: React.CSSProperties = {
    width: width !== undefined ? (typeof width === 'number' ? `${width}px` : width) : undefined,
    height: height !== undefined ? (typeof height === 'number' ? `${height}px` : height) : undefined,
    borderRadius: typeof borderRadius === 'number' ? `${borderRadius}px` : borderRadius,
  };

  return (
    <div
      style={style}
      className={`relative overflow-hidden bg-slate-800/60 dark:bg-slate-800/50 before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_1.8s_infinite] before:bg-gradient-to-r before:from-transparent before:via-white/10 before:to-transparent ${className}`}
    />
  );
};

export const AnimatedDialog: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  maxWidth?: string;
  className?: string;
  children: React.ReactNode;
}> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  className = '',
  children,
}) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-md"
            aria-hidden="true"
          />

          {/* Modal Card */}
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', damping: 26, stiffness: 280 }}
            className={`relative w-full ${maxWidth} rounded-3xl border border-white/10 bg-slate-900/95 text-slate-100 shadow-2xl p-6 overflow-hidden z-10 ${className}`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                {title && <h3 className="text-lg font-bold text-white tracking-tight">{title}</h3>}
                {subtitle && <p className="text-xs text-slate-400 mt-1 leading-relaxed">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Dialog Content */}
            <div>{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const AnimatedEmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ icon, title, description, action, className = '' }) => {
  return (
    <div
      className={`rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/40 p-8 text-center flex flex-col items-center justify-center space-y-3 ${className}`}
    >
      {icon && (
        <div className="p-3.5 rounded-2xl bg-slate-800/80 text-sky-400 border border-slate-700/60 shadow-inner">
          {icon}
        </div>
      )}
      <h4 className="text-sm font-bold text-slate-200">{title}</h4>
      {description && <p className="text-xs text-slate-400 max-w-sm leading-relaxed">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
};

export interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

export const TactileButton: React.FC<TactileButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon,
  children,
  className = '',
  disabled,
  onClick,
  ...rest
}) => {
  const prefersReduced = useReducedMotion();

  const sizeClasses =
    size === 'xs'
      ? 'px-2.5 py-1 text-xs gap-1.5'
      : size === 'sm'
      ? 'px-3 py-1.5 text-xs gap-2'
      : size === 'lg'
      ? 'px-5 py-2.5 text-sm gap-2.5 font-bold'
      : 'px-4 py-2 text-xs sm:text-sm gap-2 font-semibold';

  const variantClasses =
    variant === 'primary'
      ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-md shadow-sky-500/20 hover:from-sky-400 hover:to-indigo-500 border border-sky-400/30'
      : variant === 'secondary'
      ? 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
      : variant === 'outline'
      ? 'border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
      : variant === 'danger'
      ? 'bg-rose-600/90 hover:bg-rose-500 text-white shadow-sm border border-rose-500/30'
      : 'bg-transparent text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent';

  return (
    <motion.button
      whileHover={prefersReduced || disabled ? undefined : { scale: 1.02 }}
      whileTap={prefersReduced || disabled ? undefined : { scale: 0.97 }}
      onClick={(e) => {
        if (!disabled && onClick) {
          try {
            soundService.playTone(600, 'sine', 0.02);
          } catch (_) {}
          onClick(e);
        }
      }}
      disabled={disabled}
      className={`inline-flex items-center justify-center rounded-xl transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeClasses} ${variantClasses} ${className}`}
      {...(rest as any)}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      {children}
    </motion.button>
  );
};

export const BackgroundBeams: React.FC<{ className?: string }> = ({ className = '' }) => {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-sky-500/10 blur-[100px]" />
      <div className="absolute top-1/2 -right-40 w-96 h-96 rounded-full bg-indigo-500/10 blur-[120px]" />
      <div className="absolute -bottom-40 left-1/3 w-96 h-96 rounded-full bg-teal-500/10 blur-[100px]" />
      <div
        className="absolute inset-0 bg-[linear-gradient(to_right,#1f29370f_1px,transparent_1px),linear-gradient(to_bottom,#1f29370f_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]"
      />
    </div>
  );
};

export interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
  glowColor?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

export const ShimmerButton: React.FC<ShimmerButtonProps> = ({
  children,
  className = '',
  shimmerColor = '#38bdf8',
  glowColor = 'rgba(56, 189, 248, 0.35)',
  variant = 'primary',
  size = 'md',
  onClick,
  ...rest
}) => {
  const prefersReduced = useReducedMotion();

  const sizeClasses =
    size === 'sm'
      ? 'px-3 py-1.5 text-xs'
      : size === 'lg'
      ? 'px-5 py-2.5 text-sm font-bold'
      : 'px-4 py-2 text-xs sm:text-sm font-semibold';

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
      whileHover={prefersReduced ? undefined : { scale: 1.02 }}
      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
      className={`group relative overflow-hidden rounded-xl font-bold tracking-wide border cursor-pointer inline-flex items-center justify-center gap-2 transition-all shadow-lg ${sizeClasses} ${baseVariant} ${className}`}
      {...(rest as any)}
    >
      {!prefersReduced && (
        <span
          className="pointer-events-none absolute -inset-[100%] opacity-0 group-hover:opacity-100 transition-opacity duration-300 animate-[spin_4s_linear_infinite]"
          aria-hidden="true"
          style={{
            background: `conic-gradient(from 0deg, transparent 0 330deg, ${shimmerColor} 345deg, transparent 360deg)`,
          }}
        />
      )}
      <span
        className="pointer-events-none absolute inset-[1px] rounded-[11px] bg-slate-950/80 group-hover:bg-slate-950/60 transition-colors"
        aria-hidden="true"
      />
      <span className="relative z-10 flex items-center justify-center gap-2">{children}</span>
    </motion.button>
  );
};

export const UIverseToggle: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}> = ({ checked, onChange, disabled = false, className = '', size = 'md' }) => {
  const isSm = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex items-center rounded-full transition-colors duration-200 focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        isSm ? 'w-9 h-5' : 'w-11 h-6'
      } ${checked ? 'bg-sky-500' : 'bg-slate-700'} ${className}`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className={`inline-block rounded-full bg-white shadow transform transition-transform ${
          isSm ? 'w-3.5 h-3.5' : 'w-4 h-4'
        } ${checked ? (isSm ? 'translate-x-4.5' : 'translate-x-6') : 'translate-x-1'}`}
      />
    </button>
  );
};


/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Daily Welcome Visual Reward Effects
 * Combines Aceternity Spotlight & Beams, React Bits Particles & Glow,
 * Motion Primitives TextEffect, Magic UI Shimmer & Confetti,
 * and @lottiefiles/dotlottie-react arrival burst.
 */

import React, { useEffect, useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import confetti from 'canvas-confetti';
import { DotLottieReact, setWasmUrl as setDotLottieWasmUrl } from '@lottiefiles/dotlottie-react';

let dotLottieConfigured = false;
function ensureDotLottieWasm() {
  if (dotLottieConfigured || typeof window === 'undefined') return;
  dotLottieConfigured = true;
  try {
    setDotLottieWasmUrl('/dotlottie/dotlottie-player.wasm');
  } catch {
    // ignore in test environments
  }
}

/**
 * Valid minimal Lottie 5.7 radial celebration burst JSON (2 radial expanding rings + sparkle)
 */
const WELCOME_BURST_LOTTIE_JSON = JSON.stringify({
  v: '5.7.4',
  fr: 60,
  ip: 0,
  op: 90,
  w: 240,
  h: 240,
  nm: 'WelcomeBurst',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'RingPulse',
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { t: 0, s: [0], e: [85] },
            { t: 16, s: [85], e: [0] },
            { t: 65, s: [0] },
          ],
        },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [120, 120, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [20, 20, 100], e: [135, 135, 100] },
            { t: 60, s: [135, 135, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: 'el',
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [140, 140] },
          nm: 'RingEllipse',
        },
        {
          ty: 'st',
          c: { a: 0, k: [0.22, 0.74, 0.97, 1] },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 4 },
          lc: 2,
          lj: 2,
          nm: 'Stroke',
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'InnerStar',
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { t: 4, s: [0], e: [90] },
            { t: 20, s: [90], e: [0] },
            { t: 75, s: [0] },
          ],
        },
        r: {
          a: 1,
          k: [
            { t: 0, s: [0], e: [120] },
            { t: 75, s: [120] },
          ],
        },
        p: { a: 0, k: [120, 120, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [15, 15, 100], e: [105, 105, 100] },
            { t: 55, s: [105, 105, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: 'sr',
          sy: 1,
          d: 1,
          pt: { a: 0, k: 6 },
          p: { a: 0, k: [0, 0] },
          r: { a: 0, k: 0 },
          ir: { a: 0, k: 22 },
          is: { a: 0, k: 0 },
          or: { a: 0, k: 56 },
          os: { a: 0, k: 0 },
          nm: 'StarBurst',
        },
        {
          ty: 'st',
          c: { a: 0, k: [0.98, 0.75, 0.14, 1] },
          o: { a: 0, k: 90 },
          w: { a: 0, k: 3 },
          lc: 2,
          lj: 2,
          nm: 'StarStroke',
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
    },
  ],
});

/**
 * Aceternity UI — Spotlight sweep for atmospheric arrival depth
 */
export const AceternitySpotlight: React.FC<{ className?: string }> = ({ className = '' }) => {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      aria-hidden="true"
      initial={prefersReduced ? { opacity: 0.35 } : { opacity: 0, scale: 0.85, y: -30 }}
      animate={{ opacity: 0.55, scale: 1, y: 0 }}
      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      className={`pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full bg-gradient-to-b from-sky-400/25 via-cyan-400/10 to-transparent blur-3xl ${className}`}
    />
  );
};

/**
 * React Bits — Subtle ascending star particles & glow field
 */
export const ReactBitsParticles: React.FC<{ count?: number }> = ({ count = 22 }) => {
  const prefersReduced = useReducedMotion();
  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, idx) => ({
        id: idx,
        left: `${(idx * 37 + 11) % 96}%`,
        top: `${(idx * 53 + 17) % 92}%`,
        size: (idx % 3) + 2,
        delay: (idx % 7) * 0.12,
        duration: 2.0 + (idx % 4) * 0.45,
        color: idx % 3 === 0 ? '#38bdf8' : idx % 3 === 1 ? '#34d399' : '#fbbf24',
      })),
    [count]
  );

  if (prefersReduced) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {particles.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 0, y: 14, scale: 0.6 }}
          animate={{ opacity: [0, 0.75, 0], y: -26, scale: [0.6, 1.15, 0.7] }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'easeOut',
          }}
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
          }}
          className="absolute rounded-full shadow-[0_0_8px_currentColor]"
        />
      ))}
    </div>
  );
};

/**
 * Motion Primitives — Smooth blur + vertical per-word entrance effect
 */
export const MotionPrimitivesTextEffect: React.FC<{
  text: string;
  className?: string;
  delay?: number;
}> = ({ text, className = '', delay = 0.08 }) => {
  const prefersReduced = useReducedMotion();
  const words = useMemo(() => (text || '').split(' ').filter(Boolean), [text]);

  if (prefersReduced) {
    return <span className={className}>{text}</span>;
  }

  const hasCustomJustify = /\bjustify-(start|end|between|around|evenly|center)\b/.test(className);

  return (
    <span className={`inline-flex flex-wrap ${hasCustomJustify ? '' : 'justify-center'} gap-x-2 ${className}`}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            duration: 0.42,
            delay: delay + idx * 0.055,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="inline-block"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
};

/**
 * Short Magic UI confetti burst helper (guarded for reduced motion & headless runtimes)
 */
export function triggerCelebrationConfetti(options?: { particleCount?: number; originY?: number }) {
  if (typeof window === 'undefined') return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    void confetti({
      particleCount: options?.particleCount ?? 42,
      spread: 72,
      startVelocity: 26,
      gravity: 0.85,
      scalar: 0.85,
      origin: { y: options?.originY ?? 0.54 },
      colors: ['#38bdf8', '#34d399', '#fbbf24', '#818cf8'],
      disableForReducedMotion: true,
    });
  } catch {
    // ignore canvas confetti failures in headless environments
  }
}

/**
 * DotLottie welcome arrival burst + celebratory Magic UI confetti pulse
 */
export const WelcomeLottieBurst: React.FC<{ triggerConfetti?: boolean }> = ({
  triggerConfetti = true,
}) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    ensureDotLottieWasm();
    if (!triggerConfetti || prefersReduced) return;
    triggerCelebrationConfetti({ particleCount: 44, originY: 0.56 });
  }, [prefersReduced, triggerConfetti]);

  if (prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] h-[320px] opacity-85"
    >
      <DotLottieReact
        data={WELCOME_BURST_LOTTIE_JSON}
        autoplay
        loop={false}
        className="w-full h-full"
      />
    </div>
  );
};

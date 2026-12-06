/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Vytron Cyber Particles — Interactive Constellation & Quantum Particle Grid
 * Inspired by React Bits & Aceternity UI background effects.
 * 60fps GPU-accelerated canvas with particle drift, mouse attraction,
 * distance-based constellation webs, and prefers-reduced-motion safety.
 */

import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  baseAlpha: number;
}

interface VytronCyberParticlesProps {
  className?: string;
  particleCount?: number;
  accentColor?: 'cyan' | 'indigo' | 'mixed';
  interactive?: boolean;
}

export const VytronCyberParticles: React.FC<VytronCyberParticlesProps> = ({
  className = '',
  particleCount = 50,
  accentColor = 'mixed',
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef<{ x: number; y: number; active: boolean }>({ x: -1000, y: -1000, active: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animId: number;
    let width = 0;
    let height = 0;

    const colors =
      accentColor === 'cyan'
        ? ['#38bdf8', '#0ea5e9', '#7dd3fc']
        : accentColor === 'indigo'
        ? ['#818cf8', '#6366f1', '#a5b4fc']
        : ['#38bdf8', '#818cf8', '#22d3ee', '#c084fc', '#34d399'];

    let particles: Particle[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.scale(dpr, dpr);

      // Re-init particles on resize
      const count = Math.min(particleCount, Math.floor((width * height) / 18000) + 20);
      particles = [];
      for (let i = 0; i < count; i++) {
        const baseAlpha = 0.2 + Math.random() * 0.45;
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: prefersReducedMotion ? 0 : (Math.random() - 0.5) * 0.55,
          vy: prefersReducedMotion ? 0 : (Math.random() - 0.5) * 0.55,
          size: 1.2 + Math.random() * 2.2,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: baseAlpha,
          baseAlpha,
        });
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const onMouseMove = (e: MouseEvent) => {
      if (!interactive) return;
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
    };

    const onMouseLeave = () => {
      mouseRef.current.active = false;
    };

    if (interactive) {
      window.addEventListener('mousemove', onMouseMove);
      canvas.parentElement?.addEventListener('mouseleave', onMouseLeave);
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      const mouse = mouseRef.current;
      const maxConnectDist = 110;

      // Update and draw particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!prefersReducedMotion) {
          p.x += p.vx;
          p.y += p.vy;

          // Bounce off edges
          if (p.x < 0 || p.x > width) p.vx *= -1;
          if (p.y < 0 || p.y > height) p.vy *= -1;

          // Mouse proximity attraction / deflection
          if (mouse.active) {
            const dx = mouse.x - p.x;
            const dy = mouse.y - p.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 140 && dist > 2) {
              const force = (140 - dist) / 140;
              p.x += (dx / dist) * force * 0.8;
              p.y += (dy / dist) * force * 0.8;
              p.alpha = Math.min(0.9, p.baseAlpha + force * 0.4);
            } else {
              p.alpha = p.baseAlpha;
            }
          }
        }

        // Draw particle dot
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();

        // Connect nearby particles with glowing cyber lines
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dist = Math.hypot(p2.x - p.x, p2.y - p.y);
          if (dist < maxConnectDist) {
            const lineAlpha = (1 - dist / maxConnectDist) * 0.18;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = lineAlpha;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }

      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    if (prefersReducedMotion) {
      render();
    } else {
      animId = requestAnimationFrame(render);
    }

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      if (interactive) {
        window.removeEventListener('mousemove', onMouseMove);
        canvas.parentElement?.removeEventListener('mouseleave', onMouseLeave);
      }
    };
  }, [accentColor, interactive, particleCount]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
      aria-hidden="true"
    />
  );
};

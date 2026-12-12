/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VYTRON — Unified Futuristic Learning Environment inside Veylentra
 * Features:
 * - Atmospheric futuristic landing interface ("Explore Beyond Reality.")
 * - Particle constellation canvas & reactive spotlight field
 * - Strictly two primary gateway cards: Open HoloLab & Open Simulation Sandbox
 * - Animated cyber border beams, 3D tilt, and quantum telemetry
 * - Seamless transition into HoloLab (3D Virtual Laboratories) or Simulation Sandbox
 */

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Box, FlaskConical, Sparkles, X } from 'lucide-react';
import { HoloLabWorkspace } from './hololab/HoloLabWorkspace';
import { SimulationLabModal } from '../simulation/SimulationLabModal';
import { VytronCyberParticles } from './ui/VytronCyberParticles';
import { VytronSpotlightCard } from './ui/VytronSpotlightCard';
import { VytronActivityPulse } from './ui/VytronHoloReticle';

import type { Task, UserProfile } from '../../../types';
import type { LearningTwinRouteTarget } from '../../../lib/learningTwinService';

interface VytronModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSnapshotToBoard?: (title: string, imageDataUrl: string) => void;
  initialMode?: 'landing' | 'hololab' | 'sandbox';
  initialHoloLabModuleId?: string;
  initialOpenArWorld?: boolean;
  currentUser?: UserProfile | null;
  effectiveRole?: string;
  tasks?: Task[];
  onNavigateVeylentraTab?: (target: LearningTwinRouteTarget) => void;
}

type VytronMode = 'landing' | 'hololab' | 'sandbox';

export const VytronModal: React.FC<VytronModalProps> = ({
  isOpen,
  onClose,
  onInsertSnapshotToBoard,
  initialMode = 'landing',
  initialHoloLabModuleId,
  initialOpenArWorld = false,
  currentUser,
  effectiveRole,
  tasks,
  onNavigateVeylentraTab,
}) => {
  const [mode, setMode] = useState<VytronMode>(initialMode);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) {
      setMode('landing');
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mode !== 'landing') setMode('landing');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, mode, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-7xl h-[93vh] rounded-2xl bg-[#030712] border border-sky-500/25 shadow-[0_0_80px_-20px_rgba(56,189,248,0.25)] overflow-hidden flex flex-col relative text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {mode === 'landing' && (
          <div className="relative flex-1 flex flex-col overflow-y-auto bg-[#030712]">
            {/* Interactive Cyber Particle Constellation Canvas */}
            <VytronCyberParticles
              particleCount={55}
              accentColor="mixed"
              className="opacity-70"
            />

            {/* Atmospheric Multi-layer Lighting & Subtle Cyber Grid */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.16), transparent 50%), radial-gradient(circle at 80% 75%, rgba(99, 102, 241, 0.18), transparent 52%), linear-gradient(180deg, rgba(15, 23, 42, 0.4) 0%, rgba(3, 7, 18, 0.98) 100%)',
              }}
            />
            <div
              className="pointer-events-none absolute inset-0 opacity-15"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(148, 163, 184, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
                backgroundSize: '40px 40px',
                maskImage: 'radial-gradient(ellipse at center, black 40%, transparent 85%)',
              }}
            />

            {/* Top Header with Cyber Branding & Quantum Telemetry */}
            <div className="relative z-10 px-5 sm:px-8 py-3.5 flex items-center justify-between border-b border-slate-800/80 bg-slate-950/60 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/30 to-indigo-600/35 border border-sky-400/50 flex items-center justify-center shadow-[0_0_15px_rgba(56,189,248,0.3)]">
                  <svg
                    className="w-5 h-5 text-sky-300"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
                    <polyline points="3 7 12 12 21 7" />
                    <line x1="12" y1="12" x2="12" y2="22" />
                  </svg>
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-sky-400 animate-ping opacity-75" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black tracking-[0.25em] text-white">VYTRON</span>
                  <span className="hidden sm:inline-block text-[10px] font-mono font-bold tracking-wider px-2 py-0.5 rounded-md bg-sky-950/70 border border-sky-500/40 text-sky-300">
                    NEXUS 3.0
                  </span>
                </div>
              </div>

              {/* Quantum Telemetry Pulse & Close Button */}
              <div className="flex items-center gap-3">
                <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Quantum Core</span>
                  <VytronActivityPulse active={true} color="#38bdf8" barCount={4} />
                  <span className="text-[10px] font-mono text-emerald-400 font-semibold">Active</span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close VYTRON"
                  className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-white cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Centerpiece Hero + Two Experience Cards */}
            <div className="relative z-10 flex-1 flex flex-col justify-center items-center px-5 sm:px-10 py-6 sm:py-10">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.45, ease: 'easeOut' }}
                className="text-center max-w-2xl mx-auto space-y-3 mb-8 sm:mb-10"
              >
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-950/60 border border-sky-500/40 text-[11px] font-semibold text-sky-300 mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-sky-400 animate-spin" style={{ animationDuration: '6s' }} />
                  <span>Next-Generation Interactive Learning Matrix</span>
                </div>

                <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white">
                  <span className="bg-gradient-to-r from-sky-300 via-indigo-200 to-sky-400 bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(56,189,248,0.35)]">
                    VYTRON
                  </span>
                </h1>
                <p className="text-base sm:text-lg md:text-xl font-medium text-sky-200/90 tracking-wide">
                  Explore Beyond Reality.
                </p>

                {/* Quantitative Context Strip */}
                <div className="pt-2 flex items-center justify-center gap-3 text-[11px] font-mono text-slate-400 flex-wrap">
                  <span>14 3D Holograms</span>
                  <span className="text-slate-600">/</span>
                  <span>6 Disciplines</span>
                  <span className="text-slate-600">/</span>
                  <span>43 Simulations</span>
                </div>
              </motion.div>

              {/* Strictly TWO Primary Cards with 3D Spotlight Tilt & Cyber Border Beam */}
              <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7">
                {/* Card 1: HoloLab */}
                <VytronSpotlightCard
                  data-testid="vytron-card-hololab"
                  onClick={() => setMode('hololab')}
                  spotlightColor="rgba(56, 189, 248, 0.22)"
                  borderColor="rgba(56, 189, 248, 0.45)"
                  borderBeamColor="#38bdf8"
                  className="p-6 sm:p-8 min-h-[290px] border-sky-500/35 hover:border-sky-400"
                >
                  {/* Subtle Top-Right Ambient Radial Glow */}
                  <div
                    className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full opacity-30 group-hover:opacity-50 transition-opacity"
                    style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.55), transparent 70%)' }}
                  />

                  <div className="relative space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-xl bg-sky-500/20 border border-sky-400/50 flex items-center justify-center text-sky-300 group-hover:scale-110 transition-transform shadow-[0_0_20px_rgba(56,189,248,0.25)]">
                        <Box className="w-6 h-6" />
                      </div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-sky-300/80 px-2 py-0.5 rounded bg-sky-950/60 border border-sky-500/30">
                        3D Holography
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight group-hover:text-sky-200 transition-colors">
                        HoloLab
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        Explore, investigate, and understand the world through advanced interactive 3D virtual laboratories.
                      </p>
                    </div>
                  </div>

                  <div className="relative pt-4 mt-6 border-t border-slate-800/80 flex items-center justify-between">
                    <span className="text-sm font-bold text-sky-300 group-hover:text-sky-100 flex items-center gap-1.5 transition-colors">
                      Open HoloLab
                    </span>
                    <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300 group-hover:bg-sky-500/30 group-hover:translate-x-1 transition-all">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </VytronSpotlightCard>

                {/* Card 2: Simulation Sandbox */}
                <VytronSpotlightCard
                  data-testid="vytron-card-sandbox"
                  onClick={() => setMode('sandbox')}
                  spotlightColor="rgba(99, 102, 241, 0.24)"
                  borderColor="rgba(99, 102, 241, 0.45)"
                  borderBeamColor="#818cf8"
                  className="p-6 sm:p-8 min-h-[290px] border-indigo-500/35 hover:border-indigo-400"
                >
                  {/* Subtle Top-Right Ambient Radial Glow */}
                  <div
                    className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full opacity-30 group-hover:opacity-50 transition-opacity"
                    style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.55), transparent 70%)' }}
                  />

                  <div className="relative space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-400/50 flex items-center justify-center text-indigo-300 group-hover:scale-110 transition-transform shadow-[0_0_20px_rgba(99,102,241,0.25)]">
                        <FlaskConical className="w-6 h-6" />
                      </div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-300/80 px-2 py-0.5 rounded bg-indigo-950/60 border border-indigo-500/30">
                        Interactive Physics
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight group-hover:text-indigo-200 transition-colors">
                        Simulation Sandbox
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        Experiment with interactive environments, change variables, test ideas, and discover what happens.
                      </p>
                    </div>
                  </div>

                  <div className="relative pt-4 mt-6 border-t border-slate-800/80 flex items-center justify-between">
                    <span className="text-sm font-bold text-indigo-300 group-hover:text-indigo-100 flex items-center gap-1.5 transition-colors">
                      Open Simulation Sandbox
                    </span>
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300 group-hover:bg-indigo-500/30 group-hover:translate-x-1 transition-all">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>
                </VytronSpotlightCard>
              </div>
            </div>
          </div>
        )}

        {mode === 'hololab' && (
          <HoloLabWorkspace
            onBackToVytron={() => setMode('landing')}
            onClose={onClose}
            onInsertSnapshotToBoard={onInsertSnapshotToBoard}
            initialModuleId={initialHoloLabModuleId}
            initialOpenArWorld={initialOpenArWorld}
            currentUser={currentUser}
            effectiveRole={effectiveRole}
            tasks={tasks}
            onNavigateVeylentraTab={onNavigateVeylentraTab}
          />
        )}

        {mode === 'sandbox' && (
          <SimulationLabModal
            isOpen={true}
            embeddedInVytron={true}
            onBackToVytron={() => setMode('landing')}
            onClose={onClose}
            onInsertSnapshotToBoard={onInsertSnapshotToBoard}
          />
        )}
      </div>
    </div>
  );
};

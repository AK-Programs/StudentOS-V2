/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VYTRON — Unified Futuristic Learning Environment inside Veylentra
 * Features:
 * - Atmospheric futuristic landing interface ("Explore Beyond Reality.")
 * - Two primary gateway cards: Open HoloLab & Open Simulation Sandbox
 * - Seamless transition into HoloLab (3D Virtual Laboratories) or Simulation Sandbox
 */

import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Box, FlaskConical, X } from 'lucide-react';
import { HoloLabWorkspace } from './hololab/HoloLabWorkspace';
import { SimulationLabModal } from '../simulation/SimulationLabModal';

interface VytronModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertSnapshotToBoard?: (title: string, imageDataUrl: string) => void;
}

type VytronMode = 'landing' | 'hololab' | 'sandbox';

export const VytronModal: React.FC<VytronModalProps> = ({
  isOpen,
  onClose,
  onInsertSnapshotToBoard,
}) => {
  const [mode, setMode] = useState<VytronMode>('landing');
  const shouldReduceMotion = useReducedMotion();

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
      className="fixed inset-0 z-50 bg-slate-950/95 flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-7xl h-[93vh] rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden flex flex-col relative text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {mode === 'landing' && (
          <div className="relative flex-1 flex flex-col overflow-y-auto bg-[#050812]">
            {/* Atmospheric Radial Lighting & Subtle Spatial Grid */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 22% 22%, rgba(56, 189, 248, 0.14), transparent 46%), radial-gradient(circle at 78% 76%, rgba(99, 102, 241, 0.16), transparent 48%), linear-gradient(180deg, rgba(15, 23, 42, 0.4) 0%, rgba(2, 6, 23, 0.95) 100%)',
              }}
            />
            <div
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(148, 163, 184, 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.12) 1px, transparent 1px)',
                backgroundSize: '48px 48px',
                maskImage: 'radial-gradient(ellipse at center, black 38%, transparent 80%)',
              }}
            />

            {/* Top Header */}
            <div className="relative z-10 px-5 sm:px-8 py-4 flex items-center justify-between border-b border-slate-800/70">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/25 to-indigo-600/30 border border-sky-400/40 flex items-center justify-center shadow-inner">
                  <svg className="w-5 h-5 text-sky-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
                    <polyline points="3 7 12 12 21 7" />
                    <line x1="12" y1="12" x2="12" y2="22" />
                  </svg>
                </div>
                <span className="text-sm font-black tracking-[0.2em] text-white">VYTRON</span>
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

            {/* Centerpiece Hero + Two Experience Cards */}
            <div className="relative z-10 flex-1 flex flex-col justify-center items-center px-5 sm:px-10 py-8 sm:py-12">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.4, ease: 'easeOut' }}
                className="text-center max-w-2xl mx-auto space-y-3 mb-8 sm:mb-12"
              >
                <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white">
                  VYTRON
                </h1>
                <p className="text-base sm:text-lg md:text-xl font-medium text-sky-200/90 tracking-wide">
                  Explore Beyond Reality.
                </p>
              </motion.div>

              {/* Strictly TWO Primary Cards */}
              <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7">
                {/* Card 1: HoloLab */}
                <motion.button
                  type="button"
                  data-testid="vytron-card-hololab"
                  onClick={() => setMode('hololab')}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.35, delay: shouldReduceMotion ? 0 : 0.06 }}
                  className="group relative text-left rounded-2xl p-6 sm:p-8 bg-slate-900/75 hover:bg-slate-900/95 border border-sky-500/30 hover:border-sky-400/75 shadow-2xl overflow-hidden flex flex-col justify-between gap-7 cursor-pointer transition-colors"
                >
                  <div
                    className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full opacity-25 group-hover:opacity-40 transition-opacity"
                    style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.55), transparent 70%)' }}
                  />

                  <div className="relative space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300 group-hover:scale-105 transition-transform">
                      <Box className="w-6 h-6" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                        HoloLab
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        Explore, investigate, and understand the world through advanced interactive 3D virtual laboratories.
                      </p>
                    </div>
                  </div>

                  <div className="relative pt-4 border-t border-slate-800/80 flex items-center justify-between">
                    <span className="text-sm font-bold text-sky-300 group-hover:text-sky-200">
                      Open HoloLab
                    </span>
                    <ArrowRight className="w-4 h-4 text-sky-300 group-hover:translate-x-1 transition-transform" />
                  </div>
                </motion.button>

                {/* Card 2: Simulation Sandbox */}
                <motion.button
                  type="button"
                  data-testid="vytron-card-sandbox"
                  onClick={() => setMode('sandbox')}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.35, delay: shouldReduceMotion ? 0 : 0.12 }}
                  className="group relative text-left rounded-2xl p-6 sm:p-8 bg-slate-900/75 hover:bg-slate-900/95 border border-indigo-500/30 hover:border-indigo-400/75 shadow-2xl overflow-hidden flex flex-col justify-between gap-7 cursor-pointer transition-colors"
                >
                  <div
                    className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full opacity-25 group-hover:opacity-40 transition-opacity"
                    style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.55), transparent 70%)' }}
                  />

                  <div className="relative space-y-4">
                    <div className="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-400/40 flex items-center justify-center text-indigo-300 group-hover:scale-105 transition-transform">
                      <FlaskConical className="w-6 h-6" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                        Simulation Sandbox
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        Experiment with interactive environments, change variables, test ideas, and discover what happens.
                      </p>
                    </div>
                  </div>

                  <div className="relative pt-4 border-t border-slate-800/80 flex items-center justify-between">
                    <span className="text-sm font-bold text-indigo-300 group-hover:text-indigo-200">
                      Open Simulation Sandbox
                    </span>
                    <ArrowRight className="w-4 h-4 text-indigo-300 group-hover:translate-x-1 transition-transform" />
                  </div>
                </motion.button>
              </div>
            </div>
          </div>
        )}

        {mode === 'hololab' && (
          <HoloLabWorkspace
            onBackToVytron={() => setMode('landing')}
            onClose={onClose}
            onInsertSnapshotToBoard={onInsertSnapshotToBoard}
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

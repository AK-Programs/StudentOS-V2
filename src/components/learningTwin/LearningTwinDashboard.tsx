/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Sparkles, CheckCircle2, TrendingUp, Calendar, Target, ShieldCheck, RefreshCw, ArrowRight } from 'lucide-react';
import { NumberTicker, AnimatedCircularProgressBar } from '../ui/animatedComponents';

export const LearningTwinDashboard: React.FC<{
  currentUser: any;
  tasks: any[];
  onNavigateTarget: (target: any) => void;
  onBackToStudyHub?: () => void;
  compact?: boolean;
}> = ({ currentUser, onBackToStudyHub }) => {
  const [activeSection, setActiveSection] = useState<'overview' | 'strengths' | 'goals'>('overview');

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {onBackToStudyHub && (
        <div>
          <button
            type="button"
            onClick={onBackToStudyHub}
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
          >
            ← Back to Study Hub
          </button>
        </div>
      )}

      {/* Hero Card */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <AnimatedCircularProgressBar value={84} size={90} strokeWidth={8} />
            <div className="space-y-1">
              <div className="text-xs text-sky-400 font-semibold">Learning Twin · {currentUser.name}</div>
              <h2 className="text-2xl font-bold text-white">Understand Your Progress. Discover Your Potential.</h2>
              <p className="text-xs text-slate-400">Grounded strictly in your verified Veylentra evidence and study goals.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Ask Kreylis Coach</span>
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-slate-800">
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-xs text-slate-400">Subjects Studied</div>
            <div className="text-2xl font-bold text-white mt-1">3</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-xs text-slate-400">Assessed Average</div>
            <div className="text-2xl font-bold text-sky-300 mt-1">84%</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-xs text-slate-400">Strengths</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">3</div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
            <div className="text-xs text-slate-400">Active Goals</div>
            <div className="text-2xl font-bold text-indigo-400 mt-1">2</div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 pt-2">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'strengths', label: 'Strengths & Growth' },
            { id: 'goals', label: 'Learning Goals' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                activeSection === tab.id ? 'bg-sky-600/20 text-sky-200 border border-sky-500/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {activeSection === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400" />
              <span>Personalized Study Recommendations</span>
            </h3>
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-white">Revise Electromagnetic Induction</div>
              <p className="text-xs text-slate-400">Solidify understanding with targeted flashcards in Physics.</p>
              <button type="button" className="text-xs text-sky-400 font-medium inline-flex items-center gap-1 cursor-pointer">
                <span>Open Flashcards</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Knowledge Strengths</span>
            </h3>
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
              <div className="text-xs font-semibold text-white">Cell Structure &amp; Organelles (Biology)</div>
              <p className="text-xs text-slate-400">92% average across 2 verified assessments.</p>
            </div>
          </div>
        </div>
      )}

      {activeSection === 'strengths' && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <h3 className="text-base font-bold text-white">Knowledge Strengths &amp; Improvement Opportunities</h3>
          <p className="text-xs text-slate-400">Evidence-backed breakdown of your academic progress.</p>
        </div>
      )}

      {activeSection === 'goals' && (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <h3 className="text-base font-bold text-white">Personal Learning Goals</h3>
          <p className="text-xs text-slate-400">Set focused study targets and track progress.</p>
        </div>
      )}
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive 3D Visual Stage for ALL 41 Physics, Biology, Chemistry, and Mathematics Simulations
 * (Complementing VehicleMotion3DStage, plus 118-Element Periodic Table + Live 3D Bohr Atom Explorer)
 */

import React from 'react';
import { PERIODIC_TABLE_118 } from '../../../lib/simulations/engines/chemistryEngines';
import type { SimulationDefinition, SimulationStepResult } from '../../../lib/simulations/types';
import { Simulation3DStage } from './Simulation3DStage';
import { Math2DSVGVisualStage } from './Math2DSVGVisualStage';

const MATH_2D_SVG_IDS = new Set([
  'polynomial-explorer',
  'linear-quadratic',
  'trigonometry-visualizer',
  'coordinate-geometry',
  'calculus-differentiation',
  'calculus-integration',
  'probability-statistics',
  'vectors-operations',
  'matrices-transformations'
]);

interface SimulationVisualStageProps {
  sim: SimulationDefinition;
  result: SimulationStepResult;
  params: Record<string, any>;
  onChangeParam: (key: string, value: any) => void;
  onCaptureSnapshot?: (title: string, imageDataUrl: string) => void;
}

export const SimulationVisualStage: React.FC<SimulationVisualStageProps> = ({
  sim,
  result,
  params,
  onChangeParam,
  onCaptureSnapshot,
}) => {
  const vs = result.visualState || {};

  // INTERACTIVE 118-ELEMENT PERIODIC TABLE + LIVE 3D BOHR ATOM MODEL
  if (sim.id === 'periodic-table') {
    const selectedZ = Number(params.selectedZ ?? 26);
    const elem = vs.selectedElem || PERIODIC_TABLE_118[selectedZ - 1];
    return (
      <div className="space-y-3">
        <Simulation3DStage
          sim={sim}
          result={result}
          params={params}
          onCaptureSnapshot={onCaptureSnapshot}
        />

        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-xl bg-indigo-600/20 border-2 border-indigo-500/60 flex flex-col items-center justify-center">
                <span className="text-[10px] font-mono text-indigo-300">{elem.z}</span>
                <span className="text-lg font-black text-white leading-none">{elem.symbol}</span>
              </div>
              <div>
                <h4 className="text-sm font-black text-white">{elem.name}</h4>
                <p className="text-xs text-slate-400">
                  {elem.category} · Period {elem.period}, Group {elem.group} · Mass {elem.mass} g/mol
                </p>
              </div>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 text-sky-300 font-mono">
              Click any of the 118 elements to inspect its 3D Atom
            </span>
          </div>

          <div className="grid grid-cols-9 sm:grid-cols-12 md:grid-cols-18 gap-1 max-h-[210px] overflow-y-auto p-1">
            {PERIODIC_TABLE_118.map((el) => {
              const active = el.z === selectedZ;
              const catBg = el.category.includes('Noble')
                ? 'border-violet-500/40 bg-violet-950/40'
                : el.category.includes('Alkali')
                ? 'border-rose-500/40 bg-rose-950/40'
                : el.category.includes('Halogen')
                ? 'border-amber-500/40 bg-amber-950/40'
                : el.category.includes('Nonmetal')
                ? 'border-emerald-500/40 bg-emerald-950/40'
                : 'border-sky-500/30 bg-slate-900';
              return (
                <button
                  key={el.z}
                  type="button"
                  onClick={() => onChangeParam('selectedZ', el.z)}
                  title={`${el.z} ${el.name} (${el.category})`}
                  className={`p-1 rounded-md border text-center transition-all cursor-pointer ${
                    active
                      ? 'bg-indigo-600 border-white text-white scale-105 ring-2 ring-indigo-400 z-10'
                      : `${catBg} text-slate-200 hover:border-white/60`
                  }`}
                >
                  <div className="text-[8px] font-mono opacity-75 leading-none">{el.z}</div>
                  <div className="text-[11px] font-bold leading-tight">{el.symbol}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (sim.subject === 'mathematics' && MATH_2D_SVG_IDS.has(sim.id)) {
    return (
      <Math2DSVGVisualStage
        sim={sim}
        result={result}
        params={params}
        onCaptureSnapshot={onCaptureSnapshot}
      />
    );
  }

  return (
    <Simulation3DStage
      sim={sim}
      result={result}
      params={params}
      onCaptureSnapshot={onCaptureSnapshot}
    />
  );
};

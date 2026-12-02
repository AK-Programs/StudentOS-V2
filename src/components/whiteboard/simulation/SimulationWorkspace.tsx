/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Simulation Workspace Component — Hosts either the 3D Vehicle Dynamics World
 * or the Parametric Interactive Stage + Live Charts + Formulas + Assumptions.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Sparkles
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import type { SimulationDefinition, SimulationEnvironmentId } from '../../../lib/simulations/types';
import {
  evaluateSimulationFrame,
  getDefaultParamsForSimulation
} from '../../../lib/simulations/catalog';
import {
  createInitialVehicleWorld,
  stepVehicleDynamicsWorld,
  type VehicleDynamicsWorld
} from '../../../lib/simulations/engines/vehicleDynamicsEngine';
import { VehicleMotion3DStage } from './VehicleMotion3DStage';
import { SimulationVisualStage } from './SimulationVisualStage';
import { IndusTimeTravelWorkspace } from './timeTravel/IndusTimeTravelWorkspace';

interface SimulationWorkspaceProps {
  sim: SimulationDefinition;
  onBack: () => void;
  onInsertSnapshotToBoard?: (title: string, imageDataUrl: string) => void;
}

export const SimulationWorkspace: React.FC<SimulationWorkspaceProps> = ({
  sim,
  onBack,
  onInsertSnapshotToBoard
}) => {
  const [params, setParams] = useState<Record<string, any>>(() => getDefaultParamsForSimulation(sim));
  const [running, setRunning] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1);
  const [timeSec, setTimeSec] = useState(0);
  const [showAssumptions, setShowAssumptions] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [vehicleWorld, setVehicleWorld] = useState<VehicleDynamicsWorld>(() =>
    createInitialVehicleWorld((params.environment as SimulationEnvironmentId) || 'straight_road')
  );

  // Reset state whenever active simulation changes — starts strictly in ready/paused state
  useEffect(() => {
    const defaults = getDefaultParamsForSimulation(sim);
    setParams(defaults);
    setTimeSec(0);
    setRunning(false);
    if (sim.id === 'vehicle-motion-dynamics') {
      setVehicleWorld(createInitialVehicleWorld((defaults.environment as SimulationEnvironmentId) || 'straight_road'));
    }
  }, [sim]);


  // Sync top-level environment/gravity/slope params into Vehicle world
  useEffect(() => {
    if (sim.id !== 'vehicle-motion-dynamics') return;
    const nextEnv = (params.environment as SimulationEnvironmentId) || 'straight_road';
    setVehicleWorld((prev) => {
      if (prev.environment !== nextEnv) {
        const curVeh = prev.vehicles.find((v) => v.id === prev.activeVehicleId) || prev.vehicles[0];
        const preferredKind =
          nextEnv === 'railway_env'
            ? 'train'
            : curVeh?.kind === 'train'
            ? 'sedan'
            : curVeh?.kind || 'sedan';
        const fresh = createInitialVehicleWorld(nextEnv, preferredKind);
        return {
          ...fresh,
          gravity: Number(params.gravity ?? 9.81),
          slopeDeg: Number(params.slopeDeg ?? fresh.slopeDeg),
        };
      }
      return {
        ...prev,
        gravity: Number(params.gravity ?? 9.81),
        slopeDeg: Number(params.slopeDeg ?? 0),
      };
    });
  }, [sim.id, params.environment, params.gravity, params.slopeDeg]);

  // Real-time simulation animation loop with fixed-timestep accumulator for rigid-body vehicle physics
  const lastTickRef = useRef<number | null>(null);
  const physicsAccumulatorRef = useRef<number>(0);
  useEffect(() => {
    if (!running) {
      lastTickRef.current = null;
      physicsAccumulatorRef.current = 0;
      return;
    }
    const FIXED_DT = 1 / 60;
    let rafId = 0;
    const tick = (now: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const frameDelta = Math.min(0.08, Math.max(0, (now - lastTickRef.current) / 1000)) * simSpeed;
      lastTickRef.current = now;

      if (sim.id === 'vehicle-motion-dynamics') {
        physicsAccumulatorRef.current = Math.min(0.15, physicsAccumulatorRef.current + frameDelta);
        let subSteps = 0;
        if (physicsAccumulatorRef.current >= FIXED_DT) {
          const stepsCount = Math.min(6, Math.floor(physicsAccumulatorRef.current / FIXED_DT));
          physicsAccumulatorRef.current -= stepsCount * FIXED_DT;
          setVehicleWorld((w) => {
            let next = w;
            for (let i = 0; i < stepsCount; i++) {
              next = stepVehicleDynamicsWorld(next, FIXED_DT);
            }
            return next;
          });
          subSteps = stepsCount;
        }
        void subSteps;
      } else if (frameDelta > 0.002) {
        setTimeSec((t) => t + frameDelta);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running, simSpeed, sim.id]);

  const frameResult = useMemo(() => {
    if (sim.id === 'vehicle-motion-dynamics') {
      const v = vehicleWorld.vehicles.find((veh) => veh.id === vehicleWorld.activeVehicleId) || vehicleWorld.vehicles[0];
      return {
        readouts: [
          { label: 'Time', value: vehicleWorld.timeSec.toFixed(1), unit: 's', accent: 'indigo' as const },
          { label: 'Distance', value: vehicleWorld.totalDistanceM.toFixed(1), unit: 'm', accent: 'sky' as const },
          { label: 'Velocity v', value: `${(v?.vx || 0) >= 0 ? '+' : ''}${(v?.vx || 0).toFixed(2)}`, unit: 'm/s', accent: 'emerald' as const },
          { label: 'Accel a', value: (v?.ax || 0).toFixed(2), unit: 'm/s²', accent: 'amber' as const },
          { label: 'Net Force', value: Math.round(v?.netForceN || 0).toString(), unit: 'N', accent: 'violet' as const },
          { label: 'Collisions', value: String(vehicleWorld.collisionCount), accent: 'rose' as const },
        ],
        charts: [],
        visualState: {},
        statusSummary: `${vehicleWorld.currentSurfaceLabel} · ${vehicleWorld.lastCollisionNote}`,
      };
    }
    return evaluateSimulationFrame(sim.id, params, timeSec);
  }, [sim.id, params, timeSec, vehicleWorld]);

  const handleReset = () => {
    setTimeSec(0);
    setRunning(false);
    physicsAccumulatorRef.current = 0;
    if (sim.id === 'vehicle-motion-dynamics') {
      const curVeh = vehicleWorld.vehicles.find((v) => v.id === vehicleWorld.activeVehicleId) || vehicleWorld.vehicles[0];
      setVehicleWorld(
        createInitialVehicleWorld(
          (params.environment as SimulationEnvironmentId) || 'straight_road',
          curVeh?.kind || 'sedan'
        )
      );
    }
  };

  if (sim.subject === 'history' || sim.id === 'indus-valley-civilization') {
    return (
      <IndusTimeTravelWorkspace
        onBack={onBack}
        onInsertSnapshotToBoard={onInsertSnapshotToBoard}
      />
    );
  }

  return (
    <div
      className={`flex flex-col bg-slate-950 text-slate-100 h-full overflow-hidden ${
        isFullscreen ? 'fixed inset-0 z-[70]' : ''
      }`}
    >
      {/* Header */}
      <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Library
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-white truncate">{sim.title}</h3>
              <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold uppercase">
                {sim.subject}
              </span>
              <span className="hidden sm:inline text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-medium">
                {sim.difficulty}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">{frameResult.statusSummary}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAssumptions((a) => !a)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-sky-400" />
            <span>Model Notes</span>
            {showAssumptions ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Simulation'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Collapsible Formulas & Assumptions */}
      {showAssumptions && (
        <div className="px-4 py-2.5 bg-slate-900/95 border-b border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs shrink-0">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400 mb-1">Governing Equations</div>
            <div className="flex flex-wrap gap-1.5">
              {sim.formulas.map((f) => (
                <span key={f} className="px-2 py-1 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] text-sky-200">
                  {f}
                </span>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-1">Model Assumptions</div>
            <ul className="space-y-0.5 text-[11px] text-slate-300 list-disc pl-4">
              {sim.assumptions.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Main Scrollable Simulation Body */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
        {/* Readouts Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {frameResult.readouts.map((r) => (
            <div key={r.label} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                {r.label}
              </div>
              <div className="text-sm font-black text-white font-mono mt-0.5 truncate">
                {r.value} {r.unit && <span className="text-[11px] font-normal text-sky-300">{r.unit}</span>}
              </div>
            </div>
          ))}
        </div>

        {/* Central Stage + Parameter Controls */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* Left / Main Visual Stage */}
          <div className="xl:col-span-9 space-y-3">
            {sim.id === 'vehicle-motion-dynamics' ? (
              <VehicleMotion3DStage
                world={vehicleWorld}
                running={running}
                simSpeed={simSpeed}
                onToggleRunning={() => setRunning((r) => !r)}
                onChangeSimSpeed={setSimSpeed}
                onResetWorld={handleReset}
                onUpdateWorld={setVehicleWorld}
                onCaptureSnapshot={
                  onInsertSnapshotToBoard
                    ? (dataUrl) => onInsertSnapshotToBoard(`${sim.title} Snapshot`, dataUrl)
                    : undefined
                }
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRunning((r) => !r)}
                      className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer ${
                        running ? 'bg-amber-600 hover:bg-amber-500 text-white' : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{running ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset
                    </button>
                    <select
                      value={simSpeed}
                      onChange={(e) => setSimSpeed(Number(e.target.value))}
                      className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 font-mono"
                    >
                      <option value={0.5}>0.5×</option>
                      <option value={1}>1×</option>
                      <option value={2}>2×</option>
                    </select>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    t = {timeSec.toFixed(1)} s · Live Solver
                  </span>
                </div>

                <SimulationVisualStage
                  sim={sim}
                  result={frameResult}
                  params={params}
                  onChangeParam={(k, val) => setParams((p) => ({ ...p, [k]: val }))}
                  onCaptureSnapshot={onInsertSnapshotToBoard}
                />

                {frameResult.charts.length > 0 && (
                  <div className="grid grid-cols-1 gap-3">
                    {frameResult.charts.map((chart) => (
                      <div key={chart.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                        <div className="text-xs font-bold text-slate-200 mb-2">{chart.title}</div>
                        <div className="h-44 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={chart.data}>
                              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                              <XAxis dataKey={chart.xKey} stroke="#64748b" tick={{ fontSize: 10 }} />
                              <YAxis stroke="#64748b" tick={{ fontSize: 10 }} width={42} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0f172a',
                                  borderColor: '#334155',
                                  fontSize: '11px',
                                }}
                              />
                              {chart.lines.map((ln) => (
                                <Line
                                  key={ln.key}
                                  type="monotone"
                                  dataKey={ln.key}
                                  name={ln.label}
                                  stroke={ln.color}
                                  strokeWidth={2}
                                  dot={false}
                                  isAnimationActive={false}
                                />
                              ))}
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Parameter Sliders Panel */}
          <div className="xl:col-span-3 p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3 h-fit">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Parameters
              </span>
              <button
                type="button"
                onClick={() => {
                  const defaults = getDefaultParamsForSimulation(sim);
                  setParams(defaults);
                }}
                className="text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Defaults
              </button>
            </div>

            <div className="space-y-3">
              {sim.parameters.map((p) => {
                const val = params[p.key] ?? p.defaultValue;
                if (p.type === 'select') {
                  return (
                    <label key={p.key} className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-300">{p.label}</span>
                      <select
                        value={String(val)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                        className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs"
                      >
                        {(p.options || []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                }
                if (p.type === 'toggle') {
                  return (
                    <label key={p.key} className="flex items-center justify-between gap-2 py-1 text-xs cursor-pointer">
                      <span className="font-semibold text-slate-300">{p.label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.checked }))}
                        className="w-4 h-4 accent-indigo-500 cursor-pointer"
                      />
                    </label>
                  );
                }
                return (
                  <label key={p.key} className="block space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-300">{p.label}</span>
                      <span className="font-mono text-sky-300 font-bold">
                        {val} {p.unit || ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={Number(val)}
                      onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: parseFloat(e.target.value) }))}
                      className="w-full accent-indigo-500 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Key Formulas</div>
              {sim.formulas.map((f) => (
                <div key={f} className="px-2 py-1 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] text-emerald-300">
                  {f}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

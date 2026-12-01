/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Interactive Visual Stage for the 41 Physics, Biology, Chemistry, and Mathematics Simulations
 * (Complementing VehicleMotion3DStage for Physics, Biology, Chemistry 118 Periodic Table, and Math)
 */

import React from 'react';
import { PERIODIC_TABLE_118 } from '../../../lib/simulations/engines/chemistryEngines';
import type { SimulationDefinition, SimulationStepResult } from '../../../lib/simulations/types';

interface SimulationVisualStageProps {
  sim: SimulationDefinition;
  result: SimulationStepResult;
  params: Record<string, any>;
  onChangeParam: (key: string, value: any) => void;
}

export const SimulationVisualStage: React.FC<SimulationVisualStageProps> = ({
  sim,
  result,
  params,
  onChangeParam
}) => {
  const vs = result.visualState || {};

  // SPECIAL INTERACTIVE 118-ELEMENT PERIODIC TABLE EXPLORER
  if (sim.id === 'periodic-table') {
    const selectedZ = Number(params.selectedZ ?? 26);
    const elem = vs.selectedElem || PERIODIC_TABLE_118[selectedZ - 1];
    return (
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
            Click any of the 118 elements below
          </span>
        </div>

        <div className="grid grid-cols-9 sm:grid-cols-12 md:grid-cols-18 gap-1 max-h-[250px] overflow-y-auto p-1">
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
    );
  }

  // INTERACTIVE SVG LAB VISUALIZATION TAILORED BY SIMULATION ID
  return (
    <div className="w-full h-[270px] sm:h-[300px] rounded-xl bg-slate-950 border border-slate-800 relative overflow-hidden flex items-center justify-center p-2">
      <svg viewBox="0 0 640 300" className="w-full h-full">
        <defs>
          <pattern id="sim-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1e293b" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="640" height="300" fill="url(#sim-grid)" />

        {/* PHYSICS INTERACTIVE STAGE */}
        {sim.id === 'projectile-motion' && (() => {
          const maxR = Math.max(20, Number(vs.maxRange || 80));
          const maxH = Math.max(10, Number(vs.maxHeight || 25));
          const scaleX = 540 / maxR;
          const scaleY = 200 / Math.max(maxH, Number(vs.h0 || 0) + 10);
          const sc = Math.min(scaleX, scaleY);
          const ox = 50;
          const oy = 260;
          const px = ox + Number(vs.x || 0) * sc;
          const py = oy - Number(vs.y || 0) * sc;
          const pathPts: string[] = [];
          const totalT = Math.max(0.2, Number(vs.totalFlightTime || 3));
          for (let i = 0; i <= 30; i++) {
            const ti = (i / 30) * totalT;
            const xi = ox + Number(vs.vx || 15) * ti * sc;
            const yi = oy - Math.max(0, Number(vs.h0 || 0) + Number(vs.vy0 || 15) * ti - 0.5 * Number(vs.g || 9.81) * ti * ti) * sc;
            pathPts.push(`${xi.toFixed(1)},${yi.toFixed(1)}`);
          }
          return (
            <g>
              <line x1="20" y1={oy} x2="620" y2={oy} stroke="#475569" strokeWidth="2" />
              <polyline points={pathPts.join(' ')} fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="5,4" />
              <circle cx={px} cy={py} r="10" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
              <line x1={px} y1={py} x2={px + 28} y2={py} stroke="#10b981" strokeWidth="2.5" />
              <text x="55" y="34" fill="#cbd5e1" fontSize="13" fontWeight="bold">
                x = {Number(vs.x || 0).toFixed(1)}m · y = {Number(vs.y || 0).toFixed(1)}m
              </text>
            </g>
          );
        })()}

        {sim.id === 'free-fall' && (() => {
          const h0 = Math.max(10, Number(vs.h0 || 100));
          const y = Math.max(0, Number(vs.y ?? h0));
          const py = 40 + (1 - y / h0) * 205;
          return (
            <g>
              <rect x="130" y="36" width="24" height="224" rx="4" fill="#1e293b" stroke="#475569" />
              <line x1="80" y1="260" x2="560" y2="260" stroke="#10b981" strokeWidth="3" />
              <circle cx="320" cy={py} r="14" fill="#f43f5e" stroke="#ffffff" strokeWidth="2" />
              <line x1="320" y1={py + 14} x2="320" y2={py + 44} stroke="#38bdf8" strokeWidth="3" />
              <text x="355" y={py + 5} fill="#e2e8f0" fontSize="13" fontWeight="bold">
                h = {y.toFixed(1)} m · v = {Number(vs.v || 0).toFixed(1)} m/s
              </text>
            </g>
          );
        })()}

        {sim.id === 'inclined-plane' && (() => {
          const deg = Number(vs.thetaDeg || 30);
          const rad = (deg * Math.PI) / 180;
          const rampLen = 280;
          const x1 = 150;
          const y1 = 250;
          const x2 = x1 + rampLen * Math.cos(rad);
          const y2 = y1 - rampLen * Math.sin(rad);
          const slideFrac = Math.min(0.82, Math.max(0.15, Number(vs.s || 2) / 10));
          const bx = x2 - slideFrac * rampLen * Math.cos(rad);
          const by = y2 + slideFrac * rampLen * Math.sin(rad);
          return (
            <g>
              <polygon points={`${x1},${y1} ${x2},${y1} ${x2},${y2}`} fill="#1e293b" stroke="#38bdf8" strokeWidth="2.5" />
              <g transform={`translate(${bx}, ${by}) rotate(${-deg})`}>
                <rect x="-22" y="-32" width="44" height="32" rx="4" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
                <line x1="0" y1="-16" x2="-46" y2="-16" stroke="#10b981" strokeWidth="3" />
              </g>
              <text x="40" y="42" fill="#e2e8f0" fontSize="13" fontWeight="bold">
                Ramp θ = {deg}° · a = {Number(vs.accel || 0).toFixed(2)} m/s²
              </text>
            </g>
          );
        })()}

        {sim.id === 'pulley-system' && (() => {
          const offsetPx = Number(vs.offset || 0) * 18;
          return (
            <g>
              <line x1="320" y1="20" x2="320" y2="75" stroke="#64748b" strokeWidth="6" />
              <circle cx="320" cy="80" r="28" fill="#1e293b" stroke="#38bdf8" strokeWidth="4" />
              <line x1="292" y1="80" x2="292" y2={180 + offsetPx} stroke="#e2e8f0" strokeWidth="3" />
              <line x1="348" y1="80" x2="348" y2={180 - offsetPx} stroke="#e2e8f0" strokeWidth="3" />
              <rect x="268" y={180 + offsetPx} width="48" height="44" rx="6" fill="#10b981" stroke="#fff" strokeWidth="2" />
              <text x="292" y={206 + offsetPx} textAnchor="middle" fill="#fff" fontSize="13" fontWeight="bold">{vs.m1}kg</text>
              <rect x="324" y={180 - offsetPx} width="48" height="44" rx="6" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
              <text x="348" y={206 - offsetPx} textAnchor="middle" fill="#fff" fontSize="13" fontWeight="bold">{vs.m2}kg</text>
              <text x="40" y="40" fill="#cbd5e1" fontSize="13" fontWeight="bold">
                Tension T = {Number(vs.tension || 0).toFixed(1)} N
              </text>
            </g>
          );
        })()}

        {sim.id === 'collision-momentum' && (() => {
          const px1 = 320 + Number(vs.pos1 || -3) * 32;
          const px2 = 320 + Number(vs.pos2 || 3) * 32;
          return (
            <g>
              <line x1="30" y1="220" x2="610" y2="220" stroke="#475569" strokeWidth="3" />
              <rect x={Math.max(40, Math.min(540, px1 - 24))} y="168" width="48" height="52" rx="8" fill="#38bdf8" stroke="#fff" strokeWidth="2" />
              <text x={Math.max(64, Math.min(564, px1))} y="198" textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="bold">{vs.m1}kg</text>
              <rect x={Math.max(40, Math.min(540, px2 - 24))} y="168" width="48" height="52" rx="8" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
              <text x={Math.max(64, Math.min(564, px2))} y="198" textAnchor="middle" fill="#0f172a" fontSize="12" fontWeight="bold">{vs.m2}kg</text>
            </g>
          );
        })()}

        {sim.id === 'circular-motion' && (() => {
          const rPx = 92;
          const ang = Number(vs.angle || 0);
          const ox = 320 + Math.cos(ang) * rPx;
          const oy = 150 + Math.sin(ang) * rPx;
          return (
            <g>
              <circle cx="320" cy="150" r={rPx} fill="none" stroke="#334155" strokeWidth="2" strokeDasharray="6,4" />
              <circle cx="320" cy="150" r="6" fill="#94a3b8" />
              <line x1="320" y1="150" x2={ox} y2={oy} stroke="#64748b" strokeWidth="2" />
              <line x1={ox} y1={oy} x2={320} y2={150} stroke="#f43f5e" strokeWidth="2.5" />
              <line x1={ox} y1={oy} x2={ox - Math.sin(ang) * 45} y2={oy + Math.cos(ang) * 45} stroke="#10b981" strokeWidth="3" />
              <circle cx={ox} cy={oy} r="12" fill="#38bdf8" stroke="#fff" strokeWidth="2" />
              <text x="36" y="36" fill="#cbd5e1" fontSize="12" fontWeight="bold">
                Green: Velocity v · Red: Inward Force F_c = {Number(vs.fc || 0).toFixed(1)} N
              </text>
            </g>
          );
        })()}

        {sim.id === 'simple-harmonic-motion' && (() => {
          const dispPx = (Number(vs.x || 0) / Math.max(0.5, Number(vs.amplitude || 1.5))) * 100;
          const blockX = 330 + dispPx;
          return (
            <g>
              <line x1="70" y1="80" x2="70" y2="210" stroke="#64748b" strokeWidth="6" />
              <line x1="70" y1="150" x2={blockX - 28} y2="150" stroke="#38bdf8" strokeWidth="4" strokeDasharray="8,4" />
              <rect x={blockX - 28} y="122" width="56" height="56" rx="8" fill="#10b981" stroke="#fff" strokeWidth="2" />
              <line x1="330" y1="95" x2="330" y2="205" stroke="#475569" strokeDasharray="4,4" />
              <text x="330" y="230" textAnchor="middle" fill="#94a3b8" fontSize="11">Equilibrium x = 0</text>
            </g>
          );
        })()}

        {(sim.id === 'wave-propagation' || sim.id === 'human-heart' || sim.id === 'nervous-system' || sim.id === 'human-brain') && (() => {
          const pts: string[] = [];
          for (let i = 0; i <= 60; i++) {
            const x = 30 + i * 9.6;
            const phase = Number(vs.t || 0) * 4;
            const yOffset =
              sim.id === 'human-heart'
                ? Math.sin(i * 0.45 - phase) * 38 + Math.exp(-Math.pow(((i % 18) - 9) / 1.4, 2)) * 55
                : Math.sin(i * 0.32 - phase) * 58;
            pts.push(`${x.toFixed(1)},${(155 - yOffset).toFixed(1)}`);
          }
          return (
            <g>
              <line x1="20" y1="155" x2="620" y2="155" stroke="#334155" strokeWidth="1.5" />
              <polyline
                points={pts.join(' ')}
                fill="none"
                stroke={sim.id === 'human-heart' ? '#f43f5e' : sim.id === 'human-brain' ? '#a855f7' : '#38bdf8'}
                strokeWidth="3"
              />
              <text x="36" y="34" fill="#cbd5e1" fontSize="13" fontWeight="bold">
                {result.statusSummary}
              </text>
            </g>
          );
        })()}

        {sim.id === 'electric-circuits' && (() => {
          const isParallel = vs.topology === 'parallel';
          return (
            <g>
              <rect x="110" y="65" width="420" height="170" rx="16" fill="none" stroke="#38bdf8" strokeWidth="3.5" />
              <circle cx="110" cy="150" r="24" fill="#0f172a" stroke="#f59e0b" strokeWidth="3" />
              <text x="110" y="155" textAnchor="middle" fill="#f59e0b" fontSize="13" fontWeight="bold">{vs.voltage}V</text>
              {isParallel ? (
                <>
                  <line x1="220" y1="65" x2="220" y2="235" stroke="#38bdf8" strokeWidth="3" />
                  <rect x="180" y="115" width="80" height="28" rx="6" fill="#1e293b" stroke="#10b981" strokeWidth="2.5" />
                  <text x="220" y="134" textAnchor="middle" fill="#10b981" fontSize="12" fontWeight="bold">R₁={vs.r1}Ω</text>
                  <rect x="490" y="135" width="80" height="28" rx="6" fill="#1e293b" stroke="#a855f7" strokeWidth="2.5" />
                  <text x="530" y="154" textAnchor="middle" fill="#e9d5ff" fontSize="12" fontWeight="bold">R₂={vs.r2}Ω</text>
                </>
              ) : (
                <>
                  <rect x="210" y="50" width="80" height="30" rx="6" fill="#1e293b" stroke="#10b981" strokeWidth="2.5" />
                  <text x="250" y="70" textAnchor="middle" fill="#10b981" fontSize="12" fontWeight="bold">R₁={vs.r1}Ω</text>
                  <rect x="350" y="50" width="80" height="30" rx="6" fill="#1e293b" stroke="#a855f7" strokeWidth="2.5" />
                  <text x="390" y="70" textAnchor="middle" fill="#e9d5ff" fontSize="12" fontWeight="bold">R₂={vs.r2}Ω</text>
                </>
              )}
              <text x="320" y="275" textAnchor="middle" fill="#cbd5e1" fontSize="13" fontWeight="bold">
                I = {Number(vs.totalCurrent || 0).toFixed(3)} A · R_eq = {Number(vs.eqR || 0).toFixed(2)} Ω
              </text>
            </g>
          );
        })()}

        {/* ATOMIC STRUCTURE & ELECTRON CONFIG */}
        {(sim.id === 'atomic-structure' || sim.id === 'electron-configuration') && (() => {
          const shells: number[] = vs.shells || vs.cfg?.shells || [2, 4];
          return (
            <g>
              <circle cx="320" cy="150" r="22" fill="#f59e0b" stroke="#fde68a" strokeWidth="3" />
              <text x="320" y="155" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="black">
                {vs.elem?.symbol || 'Z'}
              </text>
              {shells.map((eCount: number, sIdx: number) => {
                const rad = 46 + sIdx * 28;
                return (
                  <g key={sIdx}>
                    <circle cx="320" cy="150" r={rad} fill="none" stroke="#334155" strokeWidth="1.5" strokeDasharray="4,3" />
                    {Array.from({ length: eCount }).map((_, eIdx) => {
                      const ang = (eIdx / eCount) * Math.PI * 2 + Number(vs.t || 0) * (1.2 - sIdx * 0.18);
                      return (
                        <circle
                          key={eIdx}
                          cx={320 + Math.cos(ang) * rad}
                          cy={150 + Math.sin(ang) * rad}
                          r="5"
                          fill="#38bdf8"
                        />
                      );
                    })}
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* MOLECULAR BONDING VSEPR */}
        {sim.id === 'molecular-bonding' && vs.mol && (
          <g transform="translate(320, 145)">
            {vs.mol.atoms.slice(1).map((a: any, idx: number) => (
              <line key={idx} x1={vs.mol.atoms[0].x} y1={vs.mol.atoms[0].y} x2={a.x} y2={a.y} stroke="#94a3b8" strokeWidth="6" />
            ))}
            {vs.mol.atoms.map((a: any, idx: number) => (
              <g key={idx}>
                <circle cx={a.x} cy={a.y} r={a.r} fill={a.color} stroke="#ffffff" strokeWidth="2" />
                <text x={a.x} y={a.y + 5} textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="black">
                  {a.label}
                </text>
              </g>
            ))}
            <text x="0" y="115" textAnchor="middle" fill="#cbd5e1" fontSize="13" fontWeight="bold">
              {vs.mol.name} · {vs.mol.geometry} ({vs.mol.angle})
            </text>
          </g>
        )}

        {/* TRIGONOMETRY UNIT CIRCLE */}
        {sim.id === 'trigonometry-visualizer' && (() => {
          const rad = Number(vs.rad || 0);
          const cx = 190;
          const cy = 150;
          const r = 85;
          const px = cx + Math.cos(rad) * r;
          const py = cy - Math.sin(rad) * r;
          return (
            <g>
              <circle cx={cx} cy={cy} r={r} fill="none" stroke="#475569" strokeWidth="2" />
              <line x1={cx - 105} y1={cy} x2={cx + 105} y2={cy} stroke="#334155" strokeWidth="1.5" />
              <line x1={cx} y1={cy - 105} x2={cx} y2={cy + 105} stroke="#334155" strokeWidth="1.5" />
              <line x1={cx} y1={cy} x2={px} y2={py} stroke="#38bdf8" strokeWidth="3" />
              <line x1={px} y1={cy} x2={px} y2={py} stroke="#10b981" strokeWidth="3" />
              <line x1={cx} y1={cy} x2={px} y2={cy} stroke="#f59e0b" strokeWidth="3" />
              <circle cx={px} cy={py} r="7" fill="#ffffff" />
              <text x="340" y="110" fill="#10b981" fontSize="14" fontWeight="bold">sin(θ) = {Number(vs.s || 0).toFixed(3)}</text>
              <text x="340" y="140" fill="#f59e0b" fontSize="14" fontWeight="bold">cos(θ) = {Number(vs.c || 0).toFixed(3)}</text>
              <text x="340" y="170" fill="#38bdf8" fontSize="14" fontWeight="bold">Angle θ = {vs.deg}°</text>
            </g>
          );
        })()}

        {/* VECTORS & MATRICES */}
        {sim.id === 'vectors-operations' && (
          <g transform="translate(320, 155)">
            <line x1="-220" y1="0" x2="220" y2="0" stroke="#334155" strokeWidth="1.5" />
            <line x1="0" y1="-120" x2="0" y2="120" stroke="#334155" strokeWidth="1.5" />
            <line x1="0" y1="0" x2={Number(vs.ax || 0) * 18} y2={-Number(vs.ay || 0) * 18} stroke="#38bdf8" strokeWidth="3.5" />
            <line x1="0" y1="0" x2={Number(vs.bx || 0) * 18} y2={-Number(vs.by || 0) * 18} stroke="#f59e0b" strokeWidth="3.5" />
            <line x1="0" y1="0" x2={Number(vs.rx || 0) * 18} y2={-Number(vs.ry || 0) * 18} stroke="#10b981" strokeWidth="4" />
            <text x="-200" y="-100" fill="#cbd5e1" fontSize="12" fontWeight="bold">Blue: A · Amber: B · Green: Resultant A+B</text>
          </g>
        )}

        {/* UNIVERSAL INTERACTIVE STATE SUMMARY FALLBACK FOR REMAINING SUBJECT SIMS */}
        {![
          'projectile-motion',
          'free-fall',
          'inclined-plane',
          'pulley-system',
          'collision-momentum',
          'circular-motion',
          'simple-harmonic-motion',
          'wave-propagation',
          'human-heart',
          'nervous-system',
          'human-brain',
          'electric-circuits',
          'atomic-structure',
          'electron-configuration',
          'molecular-bonding',
          'trigonometry-visualizer',
          'vectors-operations',
        ].includes(sim.id) && (
          <g>
            <rect x="48" y="34" width="544" height="232" rx="18" fill="#0f172a" stroke="#334155" strokeWidth="2" />
            <text x="320" y="72" textAnchor="middle" fill="#38bdf8" fontSize="16" fontWeight="bold">
              {sim.title}
            </text>
            <text x="320" y="100" textAnchor="middle" fill="#94a3b8" fontSize="12">
              {result.statusSummary}
            </text>
            {result.readouts.slice(0, 4).map((r, i) => {
              const bx = 76 + i * 128;
              return (
                <g key={r.label}>
                  <rect x={bx} y="132" width="114" height="92" rx="12" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
                  <text x={bx + 57} y="160" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="bold">
                    {r.label.slice(0, 15)}
                  </text>
                  <text x={bx + 57} y="190" textAnchor="middle" fill="#ffffff" fontSize="14" fontWeight="black">
                    {r.value.slice(0, 11)}
                  </text>
                  {r.unit && (
                    <text x={bx + 57} y="210" textAnchor="middle" fill="#38bdf8" fontSize="10">
                      {r.unit}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
};

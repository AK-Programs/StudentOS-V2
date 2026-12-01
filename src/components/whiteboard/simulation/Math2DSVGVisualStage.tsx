/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * High-Precision Crisp Scalable 2D SVG Interactive Visualization Stage for Mathematics Simulations
 * Renders exact axes, Cartesian grids, analytical function curves, secant/tangents,
 * Riemann rectangles, unit circle waveforms, vectors, and linear transformations.
 */

import React, { useMemo, useState } from 'react';
import { Camera, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { SimulationDefinition, SimulationStepResult } from '../../../lib/simulations/types';

interface Math2DSVGVisualStageProps {
  sim: SimulationDefinition;
  result: SimulationStepResult;
  params: Record<string, any>;
  onCaptureSnapshot?: (title: string, imageDataUrl: string) => void;
}

export const Math2DSVGVisualStage: React.FC<Math2DSVGVisualStageProps> = ({
  sim,
  result,
  params,
  onCaptureSnapshot
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const svgWidth = 840;
  const svgHeight = 440;
  const originX = svgWidth / 2 + pan.x;
  const originY = svgHeight / 2 + pan.y;
  const scale = 36 * zoom;

  const toSvgX = (x: number) => originX + x * scale;
  const toSvgY = (y: number) => originY - y * scale;

  const handleCapture = () => {
    if (!onCaptureSnapshot) return;
    const svgEl = document.getElementById(`math-svg-${sim.id}`);
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = svgWidth;
      canvas.height = svgHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, svgWidth, svgHeight);
        ctx.drawImage(img, 0, 0);
        onCaptureSnapshot(`${sim.title} 2D Visual`, canvas.toDataURL('image/png'));
      }
    };
  };

  const renderContent = () => {
    switch (sim.id) {
      // 1. POLYNOMIAL & DERIVATIVE EXPLORER
      case 'polynomial-explorer': {
        const a = Number(params.coeffA ?? 1);
        const b = Number(params.coeffB ?? -2);
        const c = Number(params.coeffC ?? -3);
        const d = Number(params.coeffD ?? 2);

        const f = (x: number) => a * x * x * x + b * x * x + c * x + d;
        const df = (x: number) => 3 * a * x * x + 2 * b * x + c;

        // Curve points from x = -6 to +6
        const curvePts: string[] = [];
        for (let x = -6; x <= 6; x += 0.05) {
          const y = f(x);
          if (isFinite(y) && Math.abs(y) <= 30) {
            curvePts.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
          }
        }

        // Derivative curve points
        const dfPts: string[] = [];
        for (let x = -6; x <= 6; x += 0.08) {
          const y = df(x);
          if (isFinite(y) && Math.abs(y) <= 30) {
            dfPts.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
          }
        }

        // Critical points: 3a x^2 + 2b x + c = 0
        const critPoints: number[] = [];
        const disc = 4 * b * b - 12 * a * c;
        if (Math.abs(a) > 1e-4 && disc >= 0) {
          const sqrtD = Math.sqrt(disc);
          critPoints.push((-2 * b + sqrtD) / (6 * a));
          critPoints.push((-2 * b - sqrtD) / (6 * a));
        }

        return (
          <>
            {/* f'(x) Derivative curve */}
            <polyline
              points={dfPts.join(' ')}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              opacity={0.8}
            />
            {/* f(x) Polynomial curve */}
            <polyline
              points={curvePts.join(' ')}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="3"
            />
            {/* Turning points */}
            {critPoints.map((cx, idx) => {
              const cy = f(cx);
              const sx = toSvgX(cx);
              const sy = toSvgY(cy);
              return (
                <g key={idx}>
                  <circle cx={sx} cy={sy} r="6" fill="#ec4899" stroke="#fff" strokeWidth="2" />
                  <text x={sx + 8} y={sy - 8} fill="#f472b6" fontSize="11" fontWeight="bold">
                    Turning Pt ({cx.toFixed(2)}, {cy.toFixed(2)})
                  </text>
                </g>
              );
            })}
            {/* Legend */}
            <g transform={`translate(${svgWidth - 220}, 25)`}>
              <rect width="200" height="60" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <line x1="12" y1="20" x2="42" y2="20" stroke="#38bdf8" strokeWidth="3" />
              <text x="50" y="24" fill="#38bdf8" fontSize="12" fontWeight="bold">f(x) = ax³+bx²+cx+d</text>
              <line x1="12" y1="42" x2="42" y2="42" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 4" />
              <text x="50" y="46" fill="#f59e0b" fontSize="12">f′(x) = 3ax²+2bx+c</text>
            </g>
          </>
        );
      }

      // 2. LINEAR & QUADRATIC DISCRIMINANT
      case 'linear-quadratic': {
        const a = Number(params.a ?? 1);
        const b = Number(params.b ?? -4);
        const c = Number(params.c ?? 3);

        const f = (x: number) => a * x * x + b * x + c;
        const disc = b * b - 4 * a * c;
        const h = Math.abs(a) > 1e-4 ? -b / (2 * a) : 0;
        const k = f(h);

        const curvePts: string[] = [];
        for (let x = h - 10; x <= h + 10; x += 0.08) {
          const y = f(x);
          if (isFinite(y) && Math.abs(y) <= 35) {
            curvePts.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
          }
        }

        const roots: number[] = [];
        if (Math.abs(a) > 1e-4 && disc >= 0) {
          const sq = Math.sqrt(disc);
          roots.push((-b + sq) / (2 * a));
          roots.push((-b - sq) / (2 * a));
        }

        return (
          <>
            {/* Axis of symmetry */}
            <line
              x1={toSvgX(h)}
              y1={20}
              x2={toSvgX(h)}
              y2={svgHeight - 20}
              stroke="#a855f7"
              strokeWidth="1.5"
              strokeDasharray="5 5"
            />
            {/* Parabola */}
            <polyline points={curvePts.join(' ')} fill="none" stroke="#10b981" strokeWidth="3" />
            {/* Vertex */}
            <circle cx={toSvgX(h)} cy={toSvgY(k)} r="6" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            <text x={toSvgX(h) + 8} y={toSvgY(k) - 8} fill="#f59e0b" fontSize="11" fontWeight="bold">
              Vertex ({h.toFixed(2)}, {k.toFixed(2)})
            </text>
            {/* Roots */}
            {roots.map((rx, idx) => (
              <g key={idx}>
                <circle cx={toSvgX(rx)} cy={toSvgY(0)} r="5" fill="#38bdf8" stroke="#fff" strokeWidth="2" />
                <text x={toSvgX(rx) + 6} y={toSvgY(0) + 16} fill="#38bdf8" fontSize="11" fontWeight="bold">
                  x = {rx.toFixed(2)}
                </text>
              </g>
            ))}
            {/* Badge */}
            <g transform={`translate(${svgWidth - 240}, 25)`}>
              <rect width="220" height="74" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="24" fill="#10b981" fontSize="12" fontWeight="bold">y = {a}x² + {b}x + {c}</text>
              <text x="14" y="44" fill={disc > 0 ? '#10b981' : disc === 0 ? '#f59e0b' : '#ef4444'} fontSize="11" fontWeight="bold">
                Δ = b² − 4ac = {disc.toFixed(1)} ({disc > 0 ? '2 Real Roots' : disc === 0 ? '1 Real Root' : 'No Real Roots'})
              </text>
              <text x="14" y="62" fill="#94a3b8" fontSize="10">Axis of symmetry: x = {h.toFixed(2)}</text>
            </g>
          </>
        );
      }

      // 3. UNIT CIRCLE & TRIGONOMETRY
      case 'trigonometry-visualizer': {
        const angleDeg = Number(params.angleDeg ?? 45);
        const amp = Number(params.amplitude ?? 1);
        const freq = Number(params.frequency ?? 1);
        const rad = (angleDeg * Math.PI) / 180;

        const circleRadius = 3.2;
        const cx = 0;
        const cy = 0;
        const px = cx + circleRadius * Math.cos(rad);
        const py = cy + circleRadius * Math.sin(rad);

        // Waveform on right side: x in [0, 8]
        const waveStartX = 5.2;
        const wavePts: string[] = [];
        for (let t = 0; t <= 6.28; t += 0.08) {
          const wx = waveStartX + t;
          const wy = amp * Math.sin(freq * t);
          wavePts.push(`${toSvgX(wx).toFixed(1)},${toSvgY(wy).toFixed(1)}`);
        }

        return (
          <>
            {/* Unit circle */}
            <circle
              cx={toSvgX(cx)}
              cy={toSvgY(cy)}
              r={circleRadius * scale}
              fill="rgba(56, 189, 248, 0.06)"
              stroke="#38bdf8"
              strokeWidth="2"
            />
            {/* Angle sector arc */}
            <path
              d={`M ${toSvgX(cx)} ${toSvgY(cy)} L ${toSvgX(cx + 1.2)} ${toSvgY(cy)} A ${1.2 * scale} ${1.2 * scale} 0 ${angleDeg > 180 ? 1 : 0} 0 ${toSvgX(cx + 1.2 * Math.cos(rad))} ${toSvgY(cy + 1.2 * Math.sin(rad))} Z`}
              fill="rgba(245, 158, 11, 0.25)"
              stroke="#f59e0b"
              strokeWidth="1.5"
            />
            {/* Cosine line (blue horizontal) */}
            <line
              x1={toSvgX(cx)}
              y1={toSvgY(0)}
              x2={toSvgX(px)}
              y2={toSvgY(0)}
              stroke="#38bdf8"
              strokeWidth="3"
            />
            {/* Sine line (green vertical) */}
            <line
              x1={toSvgX(px)}
              y1={toSvgY(0)}
              x2={toSvgX(px)}
              y2={toSvgY(py)}
              stroke="#10b981"
              strokeWidth="3"
            />
            {/* Vector radius */}
            <line
              x1={toSvgX(cx)}
              y1={toSvgY(cy)}
              x2={toSvgX(px)}
              y2={toSvgY(py)}
              stroke="#ec4899"
              strokeWidth="3"
            />
            <circle cx={toSvgX(px)} cy={toSvgY(py)} r="6" fill="#ec4899" stroke="#fff" strokeWidth="2" />

            {/* Waveform track */}
            <line
              x1={toSvgX(waveStartX)}
              y1={toSvgY(0)}
              x2={toSvgX(waveStartX + 6.3)}
              y2={toSvgY(0)}
              stroke="#475569"
              strokeWidth="1.5"
            />
            <polyline points={wavePts.join(' ')} fill="none" stroke="#10b981" strokeWidth="2.5" />

            {/* Readout */}
            <g transform={`translate(${svgWidth - 250}, 25)`}>
              <rect width="230" height="74" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="22" fill="#ec4899" fontSize="12" fontWeight="bold">θ = {angleDeg}° ({rad.toFixed(2)} rad)</text>
              <text x="14" y="42" fill="#38bdf8" fontSize="11" fontWeight="bold">cos θ = {Math.cos(rad).toFixed(3)}</text>
              <text x="14" y="60" fill="#10b981" fontSize="11" fontWeight="bold">sin θ = {Math.sin(rad).toFixed(3)}</text>
            </g>
          </>
        );
      }

      // 4. COORDINATE GEOMETRY
      case 'coordinate-geometry': {
        const x1 = Number(params.x1 ?? -3);
        const y1 = Number(params.y1 ?? -2);
        const x2 = Number(params.x2 ?? 4);
        const y2 = Number(params.y2 ?? 5);

        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy);
        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2;
        const slope = Math.abs(dx) > 1e-4 ? dy / dx : Infinity;

        return (
          <>
            {/* Right triangle projection */}
            <polygon
              points={`${toSvgX(x1)},${toSvgY(y1)} ${toSvgX(x2)},${toSvgY(y1)} ${toSvgX(x2)},${toSvgY(y2)}`}
              fill="rgba(99, 102, 241, 0.12)"
              stroke="#6366f1"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            {/* Hypotenuse line segment */}
            <line
              x1={toSvgX(x1)}
              y1={toSvgY(y1)}
              x2={toSvgX(x2)}
              y2={toSvgY(y2)}
              stroke="#38bdf8"
              strokeWidth="3.5"
            />
            {/* Endpoints */}
            <circle cx={toSvgX(x1)} cy={toSvgY(y1)} r="6" fill="#f43f5e" stroke="#fff" strokeWidth="2" />
            <text x={toSvgX(x1) - 10} y={toSvgY(y1) + 18} fill="#f43f5e" fontSize="11" fontWeight="bold">
              P₁({x1}, {y1})
            </text>
            <circle cx={toSvgX(x2)} cy={toSvgY(y2)} r="6" fill="#10b981" stroke="#fff" strokeWidth="2" />
            <text x={toSvgX(x2) + 8} y={toSvgY(y2) - 8} fill="#10b981" fontSize="11" fontWeight="bold">
              P₂({x2}, {y2})
            </text>
            {/* Midpoint */}
            <circle cx={toSvgX(midX)} cy={toSvgY(midY)} r="5" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            <text x={toSvgX(midX) + 8} y={toSvgY(midY) + 4} fill="#f59e0b" fontSize="10" fontWeight="bold">
              M({midX.toFixed(1)}, {midY.toFixed(1)})
            </text>
            {/* Readout panel */}
            <g transform={`translate(${svgWidth - 250}, 25)`}>
              <rect width="230" height="74" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="22" fill="#38bdf8" fontSize="12" fontWeight="bold">Distance d = {dist.toFixed(2)}</text>
              <text x="14" y="42" fill="#f59e0b" fontSize="11">Slope m = {isFinite(slope) ? slope.toFixed(2) : 'Vertical (∞)'}</text>
              <text x="14" y="60" fill="#94a3b8" fontSize="11">Δx = {dx}, Δy = {dy}</text>
            </g>
          </>
        );
      }

      // 5. CALCULUS DIFFERENTIATION: SECANT -> TANGENT
      case 'calculus-differentiation': {
        const funcType = String(params.funcType ?? 'cubic');
        const x0 = Number(params.x0 ?? 1.2);
        const h = Number(params.stepH ?? 0.5);

        const f = (x: number) => {
          if (funcType === 'sine') return 3 * Math.sin(x);
          if (funcType === 'exp') return Math.exp(0.4 * x);
          return 0.35 * x * x * x - x;
        };

        const dfTrue = (x: number) => {
          if (funcType === 'sine') return 3 * Math.cos(x);
          if (funcType === 'exp') return 0.4 * Math.exp(0.4 * x);
          return 1.05 * x * x - 1;
        };

        const y0 = f(x0);
        const x1 = x0 + h;
        const y1 = f(x1);
        const mSec = (y1 - y0) / h;
        const mTan = dfTrue(x0);

        // Curve pts
        const curvePts: string[] = [];
        for (let x = -5; x <= 5; x += 0.08) {
          const y = f(x);
          if (isFinite(y) && Math.abs(y) <= 25) {
            curvePts.push(`${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
          }
        }

        // Tangent line at x0 (green)
        const tanX1 = x0 - 3.5;
        const tanY1 = y0 - 3.5 * mTan;
        const tanX2 = x0 + 3.5;
        const tanY2 = y0 + 3.5 * mTan;

        // Secant line through (x0, y0) and (x1, y1) (amber)
        const secX1 = x0 - 3.5;
        const secY1 = y0 - 3.5 * mSec;
        const secX2 = x0 + 3.5;
        const secY2 = y0 + 3.5 * mSec;

        return (
          <>
            {/* Function curve */}
            <polyline points={curvePts.join(' ')} fill="none" stroke="#38bdf8" strokeWidth="3" />
            {/* Tangent line */}
            <line
              x1={toSvgX(tanX1)}
              y1={toSvgY(tanY1)}
              x2={toSvgX(tanX2)}
              y2={toSvgY(tanY2)}
              stroke="#10b981"
              strokeWidth="2.5"
            />
            {/* Secant line */}
            <line
              x1={toSvgX(secX1)}
              y1={toSvgY(secY1)}
              x2={toSvgX(secX2)}
              y2={toSvgY(secY2)}
              stroke="#f59e0b"
              strokeWidth="2"
              strokeDasharray="5 3"
            />
            {/* Points */}
            <circle cx={toSvgX(x0)} cy={toSvgY(y0)} r="6" fill="#10b981" stroke="#fff" strokeWidth="2" />
            <circle cx={toSvgX(x1)} cy={toSvgY(y1)} r="5" fill="#f59e0b" stroke="#fff" strokeWidth="2" />
            <text x={toSvgX(x0) - 8} y={toSvgY(y0) - 10} fill="#10b981" fontSize="11" fontWeight="bold">
              (x₀, f(x₀))
            </text>
            <text x={toSvgX(x1) + 6} y={toSvgY(y1) + 16} fill="#f59e0b" fontSize="11" fontWeight="bold">
              (x₀+h, f(x₀+h))
            </text>
            {/* Readout */}
            <g transform={`translate(${svgWidth - 260}, 25)`}>
              <rect width="240" height="78" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="22" fill="#10b981" fontSize="12" fontWeight="bold">
                True Derivative f′(x₀) = {mTan.toFixed(3)}
              </text>
              <text x="14" y="42" fill="#f59e0b" fontSize="11" fontWeight="bold">
                Secant Slope [f(x₀+h)−f(x₀)]/h = {mSec.toFixed(3)}
              </text>
              <text x="14" y="62" fill="#94a3b8" fontSize="11">
                Step size h = {h.toFixed(2)} (Error: {Math.abs(mSec - mTan).toFixed(4)})
              </text>
            </g>
          </>
        );
      }

      // 6. CALCULUS INTEGRATION: RIEMANN SUMS
      case 'calculus-integration': {
        const funcType = String(params.funcType ?? 'parabola');
        const b = Number(params.upperBound ?? 4);
        const n = Math.max(2, Math.min(40, Number(params.rectangles ?? 8)));

        const f = (x: number) => {
          if (funcType === 'sine') return 2 + 1.8 * Math.sin(x);
          return 0.25 * x * x + 0.5;
        };

        const dx = b / n;
        const rects: Array<{ xLeft: number; xMid: number; height: number }> = [];
        let riemannSum = 0;
        for (let i = 0; i < n; i++) {
          const xL = i * dx;
          const xM = xL + dx * 0.5;
          const hVal = f(xM);
          riemannSum += hVal * dx;
          rects.push({ xLeft: xL, xMid: xM, height: hVal });
        }

        // Exact integral
        const exact =
          funcType === 'sine'
            ? 2 * b + 1.8 * (1 - Math.cos(b))
            : (0.25 * b * b * b) / 3 + 0.5 * b;

        // Curve
        const curvePts: string[] = [];
        for (let x = 0; x <= Math.max(6, b + 1); x += 0.08) {
          curvePts.push(`${toSvgX(x).toFixed(1)},${toSvgY(f(x)).toFixed(1)}`);
        }

        return (
          <>
            {/* Riemann rectangles */}
            {rects.map((r, idx) => (
              <g key={idx}>
                <rect
                  x={toSvgX(r.xLeft)}
                  y={toSvgY(r.height)}
                  width={dx * scale}
                  height={r.height * scale}
                  fill="rgba(56, 189, 248, 0.25)"
                  stroke="#38bdf8"
                  strokeWidth="1"
                />
                <circle cx={toSvgX(r.xMid)} cy={toSvgY(r.height)} r="3" fill="#f59e0b" />
              </g>
            ))}
            {/* Function curve */}
            <polyline points={curvePts.join(' ')} fill="none" stroke="#f43f5e" strokeWidth="3" />
            {/* Readout */}
            <g transform={`translate(${svgWidth - 260}, 25)`}>
              <rect width="240" height="78" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="22" fill="#38bdf8" fontSize="12" fontWeight="bold">
                Riemann Sum ({n} rects) = {riemannSum.toFixed(3)}
              </text>
              <text x="14" y="42" fill="#f43f5e" fontSize="11" fontWeight="bold">
                Exact Integral ∫₀ᵇ f(x)dx = {exact.toFixed(3)}
              </text>
              <text x="14" y="62" fill="#94a3b8" fontSize="11">
                Discrepancy: {Math.abs(riemannSum - exact).toFixed(4)} ({((Math.abs(riemannSum - exact) / exact) * 100).toFixed(2)}%)
              </text>
            </g>
          </>
        );
      }

      // 7. PROBABILITY & STATISTICS
      case 'probability-statistics': {
        const n = Math.max(4, Math.min(40, Number(params.trials ?? 16)));
        const p = Math.max(0.05, Math.min(0.95, Number(params.prob ?? 0.5)));

        const mean = n * p;
        const variance = n * p * (1 - p);
        const sd = Math.sqrt(variance);

        // Compute binomial coefficients
        const factorials: number[] = [1];
        for (let i = 1; i <= n; i++) factorials.push(factorials[i - 1] * i);
        const nCr = (nVal: number, rVal: number) => factorials[nVal] / (factorials[rVal] * factorials[nVal - rVal]);

        const bars: Array<{ k: number; prob: number }> = [];
        let maxProb = 0;
        for (let k = 0; k <= n; k++) {
          const prob = nCr(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k);
          if (prob > maxProb) maxProb = prob;
          bars.push({ k, prob });
        }

        // Gaussian curve points
        const gaussPts: string[] = [];
        const normFactor = 1 / (sd * Math.sqrt(2 * Math.PI));
        for (let x = 0; x <= n; x += 0.2) {
          const gY = normFactor * Math.exp(-0.5 * Math.pow((x - mean) / sd, 2));
          // Scale to fit visually
          const yScaled = (gY / (normFactor || 1)) * maxProb * 12;
          gaussPts.push(`${toSvgX(x - mean).toFixed(1)},${toSvgY(yScaled).toFixed(1)}`);
        }

        return (
          <>
            {/* Bars */}
            {bars.map((bItem) => {
              const bWidth = 0.7 * scale;
              const bHeight = bItem.prob * 12 * scale;
              return (
                <rect
                  key={bItem.k}
                  x={toSvgX(bItem.k - mean) - bWidth * 0.5}
                  y={toSvgY(bItem.prob * 12)}
                  width={bWidth}
                  height={bHeight}
                  fill="rgba(99, 102, 241, 0.45)"
                  stroke="#818cf8"
                  strokeWidth="1.2"
                />
              );
            })}
            {/* Mean dashed line */}
            <line
              x1={toSvgX(0)}
              y1={30}
              x2={toSvgX(0)}
              y2={svgHeight - 30}
              stroke="#f59e0b"
              strokeWidth="2"
              strokeDasharray="5 3"
            />
            {/* Readout */}
            <g transform={`translate(${svgWidth - 250}, 25)`}>
              <rect width="230" height="74" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="22" fill="#818cf8" fontSize="12" fontWeight="bold">Binomial B(n={n}, p={p})</text>
              <text x="14" y="42" fill="#f59e0b" fontSize="11" fontWeight="bold">Mean μ = n·p = {mean.toFixed(2)}</text>
              <text x="14" y="60" fill="#10b981" fontSize="11">Std Dev σ = √(npq) = {sd.toFixed(2)}</text>
            </g>
          </>
        );
      }

      // 8. 2D VECTORS OPERATIONS
      case 'vectors-operations': {
        const ax = Number(params.ax ?? 4);
        const ay = Number(params.ay ?? 2);
        const bx = Number(params.bx ?? -1);
        const by = Number(params.by ?? 5);

        const rx = ax + bx;
        const ry = ay + by;
        const dot = ax * bx + ay * by;
        const cross = ax * by - ay * bx;

        return (
          <>
            {/* Parallelogram dashed lines */}
            <line
              x1={toSvgX(ax)}
              y1={toSvgY(ay)}
              x2={toSvgX(rx)}
              y2={toSvgY(ry)}
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <line
              x1={toSvgX(bx)}
              y1={toSvgY(by)}
              x2={toSvgX(rx)}
              y2={toSvgY(ry)}
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            {/* Vector A (sky) */}
            <line
              x1={toSvgX(0)}
              y1={toSvgY(0)}
              x2={toSvgX(ax)}
              y2={toSvgY(ay)}
              stroke="#38bdf8"
              strokeWidth="3.5"
            />
            <circle cx={toSvgX(ax)} cy={toSvgY(ay)} r="5" fill="#38bdf8" />
            <text x={toSvgX(ax) + 8} y={toSvgY(ay)} fill="#38bdf8" fontSize="12" fontWeight="bold">
              A ({ax}, {ay})
            </text>

            {/* Vector B (emerald) */}
            <line
              x1={toSvgX(0)}
              y1={toSvgY(0)}
              x2={toSvgX(bx)}
              y2={toSvgY(by)}
              stroke="#10b981"
              strokeWidth="3.5"
            />
            <circle cx={toSvgX(bx)} cy={toSvgY(by)} r="5" fill="#10b981" />
            <text x={toSvgX(bx) - 20} y={toSvgY(by)} fill="#10b981" fontSize="12" fontWeight="bold">
              B ({bx}, {by})
            </text>

            {/* Resultant R = A + B (violet) */}
            <line
              x1={toSvgX(0)}
              y1={toSvgY(0)}
              x2={toSvgX(rx)}
              y2={toSvgY(ry)}
              stroke="#a855f7"
              strokeWidth="4"
            />
            <circle cx={toSvgX(rx)} cy={toSvgY(ry)} r="6" fill="#a855f7" stroke="#fff" strokeWidth="2" />
            <text x={toSvgX(rx) + 8} y={toSvgY(ry)} fill="#a855f7" fontSize="13" fontWeight="bold">
              R = A + B ({rx}, {ry})
            </text>

            {/* Readout */}
            <g transform={`translate(${svgWidth - 250}, 25)`}>
              <rect width="230" height="74" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="22" fill="#a855f7" fontSize="12" fontWeight="bold">|R| = {Math.hypot(rx, ry).toFixed(2)}</text>
              <text x="14" y="42" fill="#38bdf8" fontSize="11">Dot Product A·B = {dot.toFixed(1)}</text>
              <text x="14" y="60" fill="#10b981" fontSize="11">Cross Product |A×B| = {cross.toFixed(1)}</text>
            </g>
          </>
        );
      }

      // 9. 2x2 MATRIX LINEAR TRANSFORMATIONS
      case 'matrices-transformations': {
        const m00 = Number(params.m00 ?? 1.2);
        const m01 = Number(params.m01 ?? 0.5);
        const m10 = Number(params.m10 ?? -0.4);
        const m11 = Number(params.m11 ?? 1.1);

        const det = m00 * m11 - m01 * m10;

        // Basis vector i-hat (1, 0) -> (m00, m10)
        const iX = m00;
        const iY = m10;
        // Basis vector j-hat (0, 1) -> (m01, m11)
        const jX = m01;
        const jY = m11;

        // Deformed grid lines
        const gridLines: React.ReactNode[] = [];
        for (let u = -4; u <= 4; u++) {
          const p1X = u * iX - 4 * jX;
          const p1Y = u * iY - 4 * jY;
          const p2X = u * iX + 4 * jX;
          const p2Y = u * iY + 4 * jY;
          gridLines.push(
            <line
              key={`u_${u}`}
              x1={toSvgX(p1X)}
              y1={toSvgY(p1Y)}
              x2={toSvgX(p2X)}
              y2={toSvgY(p2Y)}
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth="1"
            />
          );
        }
        for (let v = -4; v <= 4; v++) {
          const p1X = -4 * iX + v * jX;
          const p1Y = -4 * iY + v * jY;
          const p2X = 4 * iX + v * jX;
          const p2Y = 4 * iY + v * jY;
          gridLines.push(
            <line
              key={`v_${v}`}
              x1={toSvgX(p1X)}
              y1={toSvgY(p1Y)}
              x2={toSvgX(p2X)}
              y2={toSvgY(p2Y)}
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth="1"
            />
          );
        }

        return (
          <>
            {gridLines}
            {/* Transformed unit square */}
            <polygon
              points={`${toSvgX(0)},${toSvgY(0)} ${toSvgX(iX)},${toSvgY(iY)} ${toSvgX(iX + jX)},${toSvgY(iY + jY)} ${toSvgX(jX)},${toSvgY(jY)}`}
              fill="rgba(244, 63, 94, 0.2)"
              stroke="#f43f5e"
              strokeWidth="2"
            />
            {/* Transformed i-hat (sky) */}
            <line x1={toSvgX(0)} y1={toSvgY(0)} x2={toSvgX(iX)} y2={toSvgY(iY)} stroke="#38bdf8" strokeWidth="3.5" />
            <circle cx={toSvgX(iX)} cy={toSvgY(iY)} r="5" fill="#38bdf8" />
            <text x={toSvgX(iX) + 8} y={toSvgY(iY)} fill="#38bdf8" fontSize="12" fontWeight="bold">î′ ({iX.toFixed(2)}, {iY.toFixed(2)})</text>

            {/* Transformed j-hat (emerald) */}
            <line x1={toSvgX(0)} y1={toSvgY(0)} x2={toSvgX(jX)} y2={toSvgY(jY)} stroke="#10b981" strokeWidth="3.5" />
            <circle cx={toSvgX(jX)} cy={toSvgY(jY)} r="5" fill="#10b981" />
            <text x={toSvgX(jX) + 8} y={toSvgY(jY)} fill="#10b981" fontSize="12" fontWeight="bold">ĵ′ ({jX.toFixed(2)}, {jY.toFixed(2)})</text>

            {/* Readout */}
            <g transform={`translate(${svgWidth - 250}, 25)`}>
              <rect width="230" height="74" rx="8" fill="#0f172a" stroke="#334155" opacity="0.9" />
              <text x="14" y="22" fill="#f43f5e" fontSize="12" fontWeight="bold">det(M) = {det.toFixed(3)}</text>
              <text x="14" y="42" fill="#38bdf8" fontSize="11">î′ = [{iX.toFixed(1)}, {iY.toFixed(1)}]ᵀ</text>
              <text x="14" y="60" fill="#10b981" fontSize="11">ĵ′ = [{jX.toFixed(1)}, {jY.toFixed(1)}]ᵀ</text>
            </g>
          </>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Interactive Controls Strip */}
      <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-300">2D Scalable Vector Canvas</span>
          <span className="text-[11px] text-slate-400 font-mono">Zoom: {Math.round(zoom * 100)}%</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, z * 1.15))}
            className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, z / 1.15))}
            className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Reset View"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          {onCaptureSnapshot && (
            <button
              type="button"
              onClick={handleCapture}
              className="px-2 py-1 rounded-lg bg-indigo-600/25 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" /> Capture
            </button>
          )}
        </div>
      </div>

      {/* SVG Canvas */}
      <div
        className="w-full h-[360px] sm:h-[400px] rounded-xl border border-slate-800 bg-[#090d16] overflow-hidden cursor-crosshair select-none relative"
        onMouseDown={(e) => {
          setIsPanning(true);
          setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }}
        onMouseMove={(e) => {
          if (!isPanning) return;
          setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
        }}
        onMouseUp={() => setIsPanning(false)}
        onMouseLeave={() => setIsPanning(false)}
      >
        <svg
          id={`math-svg-${sim.id}`}
          width="100%"
          height="100%"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-full"
        >
          {/* Background Grid */}
          <defs>
            <pattern id="mathGridSmall" width={scale} height={scale} patternUnits="userSpaceOnUse">
              <path d={`M ${scale} 0 L 0 0 0 ${scale}`} fill="none" stroke="#1e293b" strokeWidth="0.75" />
            </pattern>
          </defs>
          <rect width={svgWidth} height={svgHeight} fill="url(#mathGridSmall)" />

          {/* Coordinate Axes */}
          <line x1={0} y1={originY} x2={svgWidth} y2={originY} stroke="#475569" strokeWidth="1.5" />
          <line x1={originX} y1={0} x2={originX} y2={svgHeight} stroke="#475569" strokeWidth="1.5" />

          {/* Dynamic Content */}
          {renderContent()}
        </svg>
      </div>
    </div>
  );
};

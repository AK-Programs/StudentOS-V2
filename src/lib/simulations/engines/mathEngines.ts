/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Mathematics Simulation Solvers (10 Interactive Geometry, Algebra, Calculus, Probability & Linear Algebra Sims)
 */

import type { SimulationStepResult } from '../types';

export function evaluateMathematicsSimulation(
  simId: string,
  params: Record<string, any>,
  timeSec: number
): SimulationStepResult {
  const t = Math.max(0, timeSec);

  switch (simId) {
    case 'geometry-2d-3d': {
      const solid = String(params.shapeType ?? 'cylinder');
      const r = Math.max(1, Number(params.radius ?? 5));
      const h = Math.max(1, Number(params.height ?? 10));
      let volume = 0;
      let surfaceArea = 0;
      if (solid === 'sphere') {
        volume = (4 / 3) * Math.PI * r * r * r;
        surfaceArea = 4 * Math.PI * r * r;
      } else if (solid === 'cone') {
        volume = (1 / 3) * Math.PI * r * r * h;
        const slant = Math.hypot(r, h);
        surfaceArea = Math.PI * r * (r + slant);
      } else if (solid === 'cube') {
        volume = Math.pow(r * 2, 3);
        surfaceArea = 6 * Math.pow(r * 2, 2);
      } else {
        volume = Math.PI * r * r * h;
        surfaceArea = 2 * Math.PI * r * (r + h);
      }

      const data = [2, 4, 6, 8, 10, 12].map((rad) => ({
        radius: rad,
        volume: Number((solid === 'sphere' ? (4 / 3) * Math.PI * rad ** 3 : solid === 'cone' ? (1 / 3) * Math.PI * rad ** 2 * h : Math.PI * rad ** 2 * h).toFixed(1)),
      }));

      return {
        readouts: [
          { label: 'Solid Shape', value: solid.toUpperCase(), accent: 'sky' },
          { label: 'Volume (V)', value: volume.toFixed(2), unit: 'u³', accent: 'emerald' },
          { label: 'Surface Area', value: surfaceArea.toFixed(2), unit: 'u²', accent: 'amber' },
          { label: 'SA / Vol Ratio', value: (surfaceArea / volume).toFixed(2), unit: 'u⁻¹', accent: 'indigo' },
        ],
        charts: [
          {
            id: 'geom-scaling',
            title: 'Volume Scaling with Radius / Side Size',
            xKey: 'radius',
            xLabel: 'Radius / Half-Width (u)',
            lines: [{ key: 'volume', label: 'Volume (u³)', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { solid, r, h, volume, surfaceArea, t },
        statusSummary: `${solid}: Volume = ${volume.toFixed(2)} u³, Surface Area = ${surfaceArea.toFixed(2)} u².`,
      };
    }

    case 'polynomial-explorer': {
      const a = Number(params.coeffA ?? 1);
      const b = Number(params.coeffB ?? -2);
      const c = Number(params.coeffC ?? -3);
      const d = Number(params.coeffD ?? 2);
      const fn = (x: number) => a * x ** 3 + b * x ** 2 + c * x + d;
      const dfn = (x: number) => 3 * a * x ** 2 + 2 * b * x + c;

      const data = Array.from({ length: 41 }, (_, idx) => {
        const x = -5 + idx * 0.25;
        return { x: Number(x.toFixed(2)), y: Number(fn(x).toFixed(2)), dy: Number(dfn(x).toFixed(2)) };
      });
      const rootCountApprox = data.reduce((acc, pt, i) => {
        if (i === 0) return acc;
        return data[i - 1].y * pt.y <= 0 ? acc + 1 : acc;
      }, 0);

      return {
        readouts: [
          { label: 'f(x)', value: `${a}x³ + ${b}x² + ${c}x + ${d}`, accent: 'sky' },
          { label: 'y-Intercept f(0)', value: `${d}`, accent: 'emerald' },
          { label: 'Degree', value: Math.abs(a) > 0.01 ? 'Cubic (3)' : 'Quadratic (2)', accent: 'indigo' },
          { label: 'Real Roots in [-5,5]', value: `${rootCountApprox}`, accent: 'amber' },
        ],
        charts: [
          {
            id: 'poly-curve',
            title: 'Polynomial Curve f(x) and Derivative f′(x)',
            xKey: 'x',
            xLabel: 'x',
            lines: [
              { key: 'y', label: 'f(x)', color: '#38bdf8' },
              { key: 'dy', label: 'f′(x)', color: '#f59e0b' },
            ],
            data,
          },
        ],
        visualState: { a, b, c, d, data, t },
        statusSummary: `f(x) = ${a}x³ + ${b}x² + ${c}x + ${d} (${rootCountApprox} sign changes on [-5, 5]).`,
      };
    }

    case 'linear-quadratic': {
      const a = Number(params.a ?? 1);
      const b = Number(params.b ?? -4);
      const c = Number(params.c ?? 3);
      const disc = b * b - 4 * a * c;
      const vertexX = Math.abs(a) > 1e-4 ? -b / (2 * a) : 0;
      const vertexY = a * vertexX * vertexX + b * vertexX + c;
      const rootsLabel =
        Math.abs(a) < 1e-4
          ? c !== 0 && b !== 0 ? `x = ${(-c / b).toFixed(2)}` : 'Linear'
          : disc > 0
          ? `${((-b + Math.sqrt(disc)) / (2 * a)).toFixed(2)}, ${((-b - Math.sqrt(disc)) / (2 * a)).toFixed(2)}`
          : Math.abs(disc) < 1e-6
          ? `x = ${vertexX.toFixed(2)}`
          : 'Complex Pair';

      const data = Array.from({ length: 33 }, (_, idx) => {
        const x = vertexX - 6 + idx * 0.375;
        return {
          x: Number(x.toFixed(2)),
          parabola: Number((a * x * x + b * x + c).toFixed(2)),
          linear: Number((b * x + c).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Vertex (h, k)', value: `(${vertexX.toFixed(2)}, ${vertexY.toFixed(2)})`, accent: 'sky' },
          { label: 'Discriminant Δ', value: disc.toFixed(2), accent: disc >= 0 ? 'emerald' : 'rose' },
          { label: 'Real Roots', value: rootsLabel, accent: 'amber' },
          { label: 'Concavity', value: a > 0 ? 'Upward (Min)' : a < 0 ? 'Downward (Max)' : 'Linear', accent: 'indigo' },
        ],
        charts: [
          {
            id: 'quad-plot',
            title: 'Quadratic f(x) = ax²+bx+c vs Linear Tangent bx+c',
            xKey: 'x',
            xLabel: 'x',
            lines: [
              { key: 'parabola', label: 'ax²+bx+c', color: '#38bdf8' },
              { key: 'linear', label: 'bx+c', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { a, b, c, disc, vertexX, vertexY, data, t },
        statusSummary: `Vertex (${vertexX.toFixed(2)}, ${vertexY.toFixed(2)}), Δ = ${disc.toFixed(2)}.`,
      };
    }

    case 'trigonometry-visualizer': {
      const deg = Number(params.angleDeg ?? Math.round((t * 36) % 360));
      const amp = Number(params.amplitude ?? 1);
      const freq = Number(params.frequency ?? 1);
      const rad = (deg * Math.PI) / 180;
      const s = amp * Math.sin(freq * rad);
      const c = amp * Math.cos(freq * rad);
      const tanVal = Math.abs(c) > 0.02 ? s / c : NaN;

      const data = Array.from({ length: 37 }, (_, idx) => {
        const th = idx * 10;
        const r = (th * Math.PI) / 180;
        return {
          deg: th,
          sin: Number((amp * Math.sin(freq * r)).toFixed(3)),
          cos: Number((amp * Math.cos(freq * r)).toFixed(3)),
        };
      });

      return {
        readouts: [
          { label: 'Angle θ', value: `${deg}° (${rad.toFixed(2)} rad)`, accent: 'sky' },
          { label: 'sin(ωθ)', value: s.toFixed(3), accent: 'emerald' },
          { label: 'cos(ωθ)', value: c.toFixed(3), accent: 'amber' },
          { label: 'tan(ωθ)', value: Number.isFinite(tanVal) ? tanVal.toFixed(2) : 'Undefined (∞)', accent: 'rose' },
        ],
        charts: [
          {
            id: 'trig-waves',
            title: 'Unit Circle Projection: Sine & Cosine Waves',
            xKey: 'deg',
            xLabel: 'Angle (°)',
            lines: [
              { key: 'sin', label: 'sin(θ)', color: '#10b981' },
              { key: 'cos', label: 'cos(θ)', color: '#38bdf8' },
            ],
            data,
          },
        ],
        visualState: { deg, rad, amp, freq, s, c, t },
        statusSummary: `θ = ${deg}° → (cosθ, sinθ) = (${(c / Math.max(0.1, amp)).toFixed(2)}, ${(s / Math.max(0.1, amp)).toFixed(2)}).`,
      };
    }

    case 'coordinate-geometry': {
      const x1 = Number(params.x1 ?? -3);
      const y1 = Number(params.y1 ?? -2);
      const x2 = Number(params.x2 ?? 4);
      const y2 = Number(params.y2 ?? 5);
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const slope = Math.abs(x2 - x1) > 1e-5 ? (y2 - y1) / (x2 - x1) : NaN;
      const intercept = Number.isFinite(slope) ? y1 - slope * x1 : NaN;

      const data = [-6, -3, 0, 3, 6].map((x) => ({
        x,
        y: Number.isFinite(slope) ? Number((slope * x + intercept).toFixed(2)) : y1,
      }));

      return {
        readouts: [
          { label: 'Distance d', value: dist.toFixed(2), unit: 'units', accent: 'emerald' },
          { label: 'Midpoint M', value: `(${midX.toFixed(1)}, ${midY.toFixed(1)})`, accent: 'sky' },
          { label: 'Slope m', value: Number.isFinite(slope) ? slope.toFixed(2) : 'Vertical (∞)', accent: 'amber' },
          { label: 'Line Eq.', value: Number.isFinite(slope) ? `y = ${slope.toFixed(2)}x + ${intercept.toFixed(2)}` : `x = ${x1}`, accent: 'indigo' },
        ],
        charts: [
          {
            id: 'line-plot',
            title: 'Cartesian Segment & Extended Line Graph',
            xKey: 'x',
            xLabel: 'x',
            lines: [{ key: 'y', label: 'y', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { x1, y1, x2, y2, dist, midX, midY, slope, t },
        statusSummary: `Segment P₁(${x1},${y1}) → P₂(${x2},${y2}): d = ${dist.toFixed(2)}, Midpoint (${midX}, ${midY}).`,
      };
    }

    case 'calculus-differentiation': {
      const fnType = String(params.funcType ?? 'cubic');
      const x0 = Number(params.x0 ?? 1.2);
      const h = Math.max(0.01, Number(params.stepH ?? 0.5));
      const f = (x: number) =>
        fnType === 'sine' ? Math.sin(x) * 3 : fnType === 'exp' ? Math.exp(x * 0.4) : 0.35 * x ** 3 - x;
      const fPrimeExact = (x: number) =>
        fnType === 'sine' ? 3 * Math.cos(x) : fnType === 'exp' ? 0.4 * Math.exp(x * 0.4) : 1.05 * x ** 2 - 1;
      const secantSlope = (f(x0 + h) - f(x0)) / h;
      const exactSlope = fPrimeExact(x0);
      const y0 = f(x0);

      const data = Array.from({ length: 33 }, (_, idx) => {
        const x = -4 + idx * 0.25;
        return {
          x: Number(x.toFixed(2)),
          fx: Number(f(x).toFixed(2)),
          tangent: Number((y0 + exactSlope * (x - x0)).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Exact f′(x₀)', value: exactSlope.toFixed(3), accent: 'emerald' },
          { label: 'Secant Slope', value: secantSlope.toFixed(3), accent: 'amber' },
          { label: 'Approx Error', value: Math.abs(secantSlope - exactSlope).toFixed(3), accent: 'rose' },
          { label: 'Point (x₀, y₀)', value: `(${x0.toFixed(1)}, ${y0.toFixed(2)})`, accent: 'sky' },
        ],
        charts: [
          {
            id: 'tangent-curve',
            title: 'Curve f(x) & Tangent Line at x₀',
            xKey: 'x',
            xLabel: 'x',
            lines: [
              { key: 'fx', label: 'f(x)', color: '#38bdf8' },
              { key: 'tangent', label: 'Tangent Line', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { fnType, x0, h, y0, secantSlope, exactSlope, data, t },
        statusSummary: `As h → 0 (${h}), secant (${secantSlope.toFixed(3)}) approaches tangent f′(${x0}) = ${exactSlope.toFixed(3)}.`,
      };
    }

    case 'calculus-integration': {
      const upperB = Math.max(0.5, Number(params.upperBound ?? 4));
      const nRects = Math.max(2, Math.min(40, Math.round(Number(params.rectangles ?? 8))));
      const fnType = String(params.funcType ?? 'parabola');
      const f = (x: number) => (fnType === 'sine' ? 2 + 1.8 * Math.sin(x) : 0.25 * x * x + 0.5);
      const exactIntegral =
        fnType === 'sine'
          ? 2 * upperB + 1.8 * (1 - Math.cos(upperB))
          : (0.25 * Math.pow(upperB, 3)) / 3 + 0.5 * upperB;
      const dx = upperB / nRects;
      let midpointSum = 0;
      const data: Array<{ x: number; fx: number; riemann: number }> = [];
      for (let i = 0; i < nRects; i++) {
        const xm = (i + 0.5) * dx;
        const ym = f(xm);
        midpointSum += ym * dx;
        data.push({ x: Number(xm.toFixed(2)), fx: Number(f(xm).toFixed(2)), riemann: Number(ym.toFixed(2)) });
      }

      return {
        readouts: [
          { label: 'Riemann Sum', value: midpointSum.toFixed(3), accent: 'sky' },
          { label: 'Exact ∫ f(x)dx', value: exactIntegral.toFixed(3), accent: 'emerald' },
          { label: 'Subintervals n', value: `${nRects}`, accent: 'indigo' },
          { label: '|Error|', value: Math.abs(midpointSum - exactIntegral).toFixed(4), accent: 'amber' },
        ],
        charts: [
          {
            id: 'riemann',
            title: `Midpoint Riemann Approximation (n = ${nRects} Rectangles on [0, ${upperB}])`,
            xKey: 'x',
            xLabel: 'x',
            lines: [
              { key: 'fx', label: 'f(x)', color: '#38bdf8' },
              { key: 'riemann', label: 'Midpoint Height', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { upperB, nRects, fnType, midpointSum, exactIntegral, data, t },
        statusSummary: `Riemann sum = ${midpointSum.toFixed(3)} vs Exact Integral = ${exactIntegral.toFixed(3)}.`,
      };
    }

    case 'probability-statistics': {
      const n = Math.max(4, Math.min(40, Math.round(Number(params.trials ?? 16))));
      const p = Math.max(0.05, Math.min(0.95, Number(params.prob ?? 0.5)));
      const mean = n * p;
      const variance = n * p * (1 - p);
      const stdDev = Math.sqrt(variance);

      const comb = (nn: number, kk: number) => {
        let res = 1;
        for (let i = 1; i <= kk; i++) {
          res = (res * (nn - i + 1)) / i;
        }
        return res;
      };

      const data = Array.from({ length: n + 1 }, (_, k) => {
        const pmf = comb(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k);
        const normalApprox = (1 / (stdDev * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * Math.pow((k - mean) / stdDev, 2));
        return {
          k,
          binomialPct: Number((pmf * 100).toFixed(2)),
          normalPct: Number((normalApprox * 100).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Mean μ = np', value: mean.toFixed(2), accent: 'sky' },
          { label: 'Std Dev σ', value: stdDev.toFixed(2), accent: 'emerald' },
          { label: 'Variance σ²', value: variance.toFixed(2), accent: 'amber' },
          { label: 'Trials / p', value: `n=${n}, p=${p.toFixed(2)}`, accent: 'indigo' },
        ],
        charts: [
          {
            id: 'binomial-normal',
            title: 'Binomial PMF vs Normal Distribution Approximation (%)',
            xKey: 'k',
            xLabel: 'Successes (k)',
            lines: [
              { key: 'binomialPct', label: 'Binomial P(X=k) %', color: '#38bdf8' },
              { key: 'normalPct', label: 'Normal Density %', color: '#f59e0b' },
            ],
            data,
          },
        ],
        visualState: { n, p, mean, stdDev, data, t },
        statusSummary: `B(${n}, ${p.toFixed(2)}): μ = ${mean.toFixed(2)}, σ = ${stdDev.toFixed(2)}.`,
      };
    }

    case 'vectors-operations': {
      const ax = Number(params.ax ?? 4);
      const ay = Number(params.ay ?? 2);
      const bx = Number(params.bx ?? -1);
      const by = Number(params.by ?? 5);
      const rx = ax + bx;
      const ry = ay + by;
      const magA = Math.hypot(ax, ay);
      const magB = Math.hypot(bx, by);
      const dot = ax * bx + ay * by;
      const crossZ = ax * by - ay * bx;
      const cosTheta = magA > 0 && magB > 0 ? Math.max(-1, Math.min(1, dot / (magA * magB))) : 1;
      const angleDeg = (Math.acos(cosTheta) * 180) / Math.PI;

      return {
        readouts: [
          { label: 'A + B Resultant', value: `(${rx.toFixed(1)}, ${ry.toFixed(1)})`, accent: 'emerald' },
          { label: 'Dot Product A·B', value: dot.toFixed(2), accent: 'sky' },
          { label: '2D Cross (A×B)_z', value: crossZ.toFixed(2), accent: 'amber' },
          { label: 'Angle θ', value: `${angleDeg.toFixed(1)}°`, accent: 'indigo' },
        ],
        charts: [
          {
            id: 'vector-mags',
            title: 'Vector Magnitudes & Scalar Products',
            xKey: 'metric',
            xLabel: 'Quantity',
            lines: [{ key: 'value', label: 'Value', color: '#38bdf8' }],
            data: [
              { metric: '|A|', value: Number(magA.toFixed(2)) },
              { metric: '|B|', value: Number(magB.toFixed(2)) },
              { metric: '|A+B|', value: Number(Math.hypot(rx, ry).toFixed(2)) },
              { metric: 'A·B', value: Number(dot.toFixed(2)) },
            ],
          },
        ],
        visualState: { ax, ay, bx, by, rx, ry, dot, crossZ, angleDeg, t },
        statusSummary: `A(${ax},${ay}) + B(${bx},${by}) = R(${rx},${ry}), θ = ${angleDeg.toFixed(1)}°.`,
      };
    }

    case 'matrices-transformations':
    default: {
      const m00 = Number(params.m00 ?? 1.2);
      const m01 = Number(params.m01 ?? 0.5);
      const m10 = Number(params.m10 ?? -0.4);
      const m11 = Number(params.m11 ?? 1.1);
      const det = m00 * m11 - m01 * m10;
      const trace = m00 + m11;
      const invertible = Math.abs(det) > 0.01;
      const basisI = [m00, m10];
      const basisJ = [m01, m11];

      return {
        readouts: [
          { label: 'Determinant det(M)', value: det.toFixed(2), accent: invertible ? 'emerald' : 'rose' },
          { label: 'Trace tr(M)', value: trace.toFixed(2), accent: 'sky' },
          { label: 'Transformed î', value: `(${basisI[0].toFixed(1)}, ${basisI[1].toFixed(1)})`, accent: 'amber' },
          { label: 'Transformed ĵ', value: `(${basisJ[0].toFixed(1)}, ${basisJ[1].toFixed(1)})`, accent: 'indigo' },
        ],
        charts: [
          {
            id: 'matrix-areas',
            title: 'Area Scaling Factor vs Matrix Trace',
            xKey: 'item',
            xLabel: 'Property',
            lines: [{ key: 'val', label: 'Scalar Value', color: '#a855f7' }],
            data: [
              { item: 'Unit Area', val: 1 },
              { item: 'det(M)', val: Number(det.toFixed(2)) },
              { item: 'Trace', val: Number(trace.toFixed(2)) },
            ],
          },
        ],
        visualState: { m00, m01, m10, m11, det, trace, invertible, basisI, basisJ, t },
        statusSummary: `Matrix [[${m00}, ${m01}], [${m10}, ${m11}]] scales unit area by det(M) = ${det.toFixed(2)}×.`,
      };
    }
  }
}

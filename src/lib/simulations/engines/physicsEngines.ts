/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Physics Simulation Solvers (11 Core Physics Simulations complementing Vehicle Motion & Dynamics)
 */

import type { SimulationStepResult } from '../types';

export function evaluatePhysicsSimulation(
  simId: string,
  params: Record<string, any>,
  timeSec: number
): SimulationStepResult {
  const t = Math.max(0, timeSec);

  switch (simId) {
    case 'newtons-laws': {
      const mass = Math.max(0.5, Number(params.mass ?? 10));
      const force = Number(params.appliedForce ?? 60);
      const mu = Math.max(0, Number(params.frictionCoeff ?? 0.2));
      const g = 9.81;
      const normal = mass * g;
      const maxStaticFriction = mu * normal;
      const effectiveForce = Math.abs(force) > maxStaticFriction ? force - Math.sign(force) * maxStaticFriction : 0;
      const accel = effectiveForce / mass;
      const cycleT = t % 10;
      const vel = accel * cycleT;
      const disp = 0.5 * accel * cycleT * cycleT;

      const data = Array.from({ length: 21 }, (_, idx) => {
        const ti = idx * 0.5;
        return {
          t: ti,
          velocity: Number((accel * ti).toFixed(2)),
          displacement: Number((0.5 * accel * ti * ti).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Net Force', value: effectiveForce.toFixed(1), unit: 'N', accent: 'sky' },
          { label: 'Friction', value: (force - effectiveForce).toFixed(1), unit: 'N', accent: 'amber' },
          { label: 'Acceleration', value: accel.toFixed(2), unit: 'm/s²', accent: 'emerald' },
          { label: 'Velocity', value: vel.toFixed(2), unit: 'm/s', accent: 'indigo' },
          { label: 'Displacement', value: disp.toFixed(2), unit: 'm', accent: 'violet' },
        ],
        charts: [
          {
            id: 'kinematics',
            title: 'Velocity & Displacement vs Time',
            xKey: 't',
            xLabel: 'Time (s)',
            lines: [
              { key: 'velocity', label: 'Velocity (m/s)', color: '#38bdf8' },
              { key: 'displacement', label: 'Displacement (m)', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { mass, force, mu, effectiveForce, accel, vel, disp, cycleT },
        statusSummary:
          Math.abs(effectiveForce) < 0.01
            ? `Static friction (${maxStaticFriction.toFixed(1)} N) holds the block at rest.`
            : `Block accelerates at ${accel.toFixed(2)} m/s² under ${effectiveForce.toFixed(1)} N net force.`,
      };
    }

    case 'projectile-motion': {
      const v0 = Math.max(1, Number(params.velocity ?? 28));
      const angleDeg = Math.max(5, Math.min(85, Number(params.angle ?? 45)));
      const g = Math.max(1, Number(params.gravity ?? 9.81));
      const h0 = Math.max(0, Number(params.initialHeight ?? 0));
      const rad = (angleDeg * Math.PI) / 180;
      const vx = v0 * Math.cos(rad);
      const vy0 = v0 * Math.sin(rad);
      const totalFlightTime = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * h0)) / g;
      const maxRange = vx * totalFlightTime;
      const maxHeight = h0 + (vy0 * vy0) / (2 * g);
      const currentT = Math.min(totalFlightTime, t % (totalFlightTime + 1.2));
      const x = vx * currentT;
      const y = Math.max(0, h0 + vy0 * currentT - 0.5 * g * currentT * currentT);
      const vy = vy0 - g * currentT;
      const speed = Math.hypot(vx, vy);

      const data = Array.from({ length: 30 }, (_, idx) => {
        const ti = (idx / 29) * totalFlightTime;
        return {
          x: Number((vx * ti).toFixed(2)),
          y: Number(Math.max(0, h0 + vy0 * ti - 0.5 * g * ti * ti).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Range (R)', value: maxRange.toFixed(2), unit: 'm', accent: 'emerald' },
          { label: 'Max Height', value: maxHeight.toFixed(2), unit: 'm', accent: 'sky' },
          { label: 'Flight Time', value: totalFlightTime.toFixed(2), unit: 's', accent: 'amber' },
          { label: 'Instant Speed', value: speed.toFixed(2), unit: 'm/s', accent: 'indigo' },
        ],
        charts: [
          {
            id: 'trajectory',
            title: 'Parabolic Trajectory y(x)',
            xKey: 'x',
            xLabel: 'Horizontal Distance (m)',
            lines: [{ key: 'y', label: 'Height y (m)', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { v0, angleDeg, g, h0, vx, vy0, x, y, maxRange, maxHeight, totalFlightTime, currentT },
        statusSummary: `Projectile at (${x.toFixed(1)} m, ${y.toFixed(1)} m), total range ${maxRange.toFixed(1)} m.`,
      };
    }

    case 'free-fall': {
      const h0 = Math.max(5, Number(params.height ?? 100));
      const g = Math.max(1, Number(params.gravity ?? 9.81));
      const airDrag = Math.max(0, Number(params.dragCoeff ?? 0));
      const mass = Math.max(0.5, Number(params.mass ?? 5));
      const fallDuration = airDrag === 0 ? Math.sqrt((2 * h0) / g) : Math.sqrt((2 * h0) / g) * (1 + airDrag * 0.8);
      const localT = t % (fallDuration + 1.0);
      const dt = 0.05;
      let y = h0;
      let v = 0;
      const data: Array<{ t: number; height: number; speed: number }> = [];
      for (let ti = 0; ti <= fallDuration + 0.05; ti += dt) {
        data.push({
          t: Number(ti.toFixed(2)),
          height: Number(Math.max(0, y).toFixed(2)),
          speed: Number(Math.abs(v).toFixed(2)),
        });
        if (y <= 0) break;
        const drag = (airDrag * v * Math.abs(v)) / mass;
        const a = g - drag;
        v += a * dt;
        y -= v * dt;
      }
      const sample = data[Math.min(data.length - 1, Math.floor(localT / dt))] || { height: 0, speed: 0 };

      return {
        readouts: [
          { label: 'Altitude', value: Number(sample.height).toFixed(2), unit: 'm', accent: 'sky' },
          { label: 'Fall Speed', value: Number(sample.speed).toFixed(2), unit: 'm/s', accent: 'rose' },
          { label: 'Drop Gravity', value: g.toFixed(2), unit: 'm/s²', accent: 'amber' },
          { label: 'Terminal Trend', value: airDrag > 0 ? Math.sqrt((mass * g) / airDrag).toFixed(1) : '∞', unit: 'm/s', accent: 'emerald' },
        ],
        charts: [
          {
            id: 'freefall',
            title: 'Height & Downward Speed vs Time',
            xKey: 't',
            xLabel: 'Time (s)',
            lines: [
              { key: 'height', label: 'Height (m)', color: '#38bdf8' },
              { key: 'speed', label: 'Speed (m/s)', color: '#f43f5e' },
            ],
            data: data.filter((_, i) => i % 2 === 0),
          },
        ],
        visualState: { h0, y: sample.height, v: sample.speed, g, airDrag, mass },
        statusSummary: `Object descending from ${h0} m under g = ${g} m/s² (drag k = ${airDrag.toFixed(2)}).`,
      };
    }

    case 'inclined-plane': {
      const thetaDeg = Math.max(5, Math.min(75, Number(params.angle ?? 30)));
      const mass = Math.max(1, Number(params.mass ?? 12));
      const mu = Math.max(0, Number(params.friction ?? 0.15));
      const g = 9.81;
      const rad = (thetaDeg * Math.PI) / 180;
      const parallelForce = mass * g * Math.sin(rad);
      const normalForce = mass * g * Math.cos(rad);
      const frictionForce = Math.min(parallelForce, mu * normalForce);
      const netForce = Math.max(0, parallelForce - mu * normalForce);
      const accel = netForce / mass;
      const slideTime = accel > 0.01 ? Math.sqrt(20 / accel) : 8;
      const localT = t % Math.max(2, slideTime + 1);
      const s = Math.min(10, 0.5 * accel * localT * localT);
      const data = Array.from({ length: 16 }, (_, idx) => {
        const ang = 5 + idx * 5;
        const r = (ang * Math.PI) / 180;
        const fNet = Math.max(0, mass * g * (Math.sin(r) - mu * Math.cos(r)));
        return {
          angle: ang,
          parallelN: Number((mass * g * Math.sin(r)).toFixed(1)),
          frictionN: Number((mu * mass * g * Math.cos(r)).toFixed(1)),
          netN: Number(fNet.toFixed(1)),
        };
      });

      return {
        readouts: [
          { label: 'mg·sinθ', value: parallelForce.toFixed(1), unit: 'N', accent: 'sky' },
          { label: 'Normal N', value: normalForce.toFixed(1), unit: 'N', accent: 'indigo' },
          { label: 'Friction', value: frictionForce.toFixed(1), unit: 'N', accent: 'amber' },
          { label: 'Acceleration', value: accel.toFixed(2), unit: 'm/s²', accent: 'emerald' },
        ],
        charts: [
          {
            id: 'incline-forces',
            title: 'Force Components Across Slope Angle',
            xKey: 'angle',
            xLabel: 'Ramp Angle (°)',
            lines: [
              { key: 'parallelN', label: 'Gravity Parallel (N)', color: '#38bdf8' },
              { key: 'frictionN', label: 'Max Friction (N)', color: '#f59e0b' },
              { key: 'netN', label: 'Net Down-Slope (N)', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { thetaDeg, mass, mu, parallelForce, normalForce, frictionForce, netForce, accel, s },
        statusSummary:
          accel > 0.01
            ? `Block slides down ${thetaDeg}° ramp with acceleration ${accel.toFixed(2)} m/s².`
            : `Static friction prevents sliding at ${thetaDeg}° (μ = ${mu.toFixed(2)}).`,
      };
    }

    case 'pulley-system': {
      const m1 = Math.max(1, Number(params.mass1 ?? 8));
      const m2 = Math.max(1, Number(params.mass2 ?? 5));
      const g = 9.81;
      const accel = ((m1 - m2) * g) / (m1 + m2);
      const tension = (2 * m1 * m2 * g) / (m1 + m2);
      const cycleT = t % 4;
      const offset = Math.max(-2.4, Math.min(2.4, 0.5 * accel * cycleT * cycleT * (Math.cos(cycleT * 0.2))));
      const data = Array.from({ length: 15 }, (_, idx) => {
        const massA = idx + 1;
        return {
          m1: massA,
          tension: Number(((2 * massA * m2 * g) / (massA + m2)).toFixed(1)),
          accel: Number((((massA - m2) * g) / (massA + m2)).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Acceleration', value: accel.toFixed(2), unit: 'm/s²', accent: 'emerald' },
          { label: 'Rope Tension', value: tension.toFixed(1), unit: 'N', accent: 'sky' },
          { label: 'Mass 1 Weight', value: (m1 * g).toFixed(1), unit: 'N', accent: 'amber' },
          { label: 'Mass 2 Weight', value: (m2 * g).toFixed(1), unit: 'N', accent: 'indigo' },
        ],
        charts: [
          {
            id: 'atwood',
            title: 'Atwood Tension & Acceleration vs M₁',
            xKey: 'm1',
            xLabel: 'Mass m₁ (kg)',
            lines: [
              { key: 'tension', label: 'Tension (N)', color: '#38bdf8' },
              { key: 'accel', label: 'Acceleration (m/s²)', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { m1, m2, accel, tension, offset },
        statusSummary: `Atwood machine: m₁=${m1} kg, m₂=${m2} kg → T = ${tension.toFixed(1)} N, a = ${accel.toFixed(2)} m/s².`,
      };
    }

    case 'collision-momentum': {
      const m1 = Math.max(0.5, Number(params.mass1 ?? 4));
      const m2 = Math.max(0.5, Number(params.mass2 ?? 6));
      const u1 = Number(params.v1 ?? 6);
      const u2 = Number(params.v2 ?? -2);
      const e = Math.max(0, Math.min(1, Number(params.restitution ?? 1)));
      const v1Final = (m1 * u1 + m2 * u2 + m2 * e * (u2 - u1)) / (m1 + m2);
      const v2Final = (m1 * u1 + m2 * u2 + m1 * e * (u1 - u2)) / (m1 + m2);
      const totalMomentum = m1 * u1 + m2 * u2;
      const keBefore = 0.5 * m1 * u1 * u1 + 0.5 * m2 * u2 * u2;
      const keAfter = 0.5 * m1 * v1Final * v1Final + 0.5 * m2 * v2Final * v2Final;
      const cycle = t % 6;
      const impactTime = 2.6;
      const pos1 = cycle < impactTime ? -4 + u1 * (cycle - impactTime) * 0.3 : (cycle - impactTime) * v1Final * 0.45 - 0.6;
      const pos2 = cycle < impactTime ? 4 + u2 * (cycle - impactTime) * 0.3 : (cycle - impactTime) * v2Final * 0.45 + 0.6;

      const data = [0, 0.25, 0.5, 0.75, 1.0].map((rest) => {
        const vf1 = (m1 * u1 + m2 * u2 + m2 * rest * (u2 - u1)) / (m1 + m2);
        const vf2 = (m1 * u1 + m2 * u2 + m1 * rest * (u1 - u2)) / (m1 + m2);
        return {
          e: rest,
          keRetainedPct: keBefore > 0 ? Number((((0.5 * m1 * vf1 * vf1 + 0.5 * m2 * vf2 * vf2) / keBefore) * 100).toFixed(1)) : 100,
          v1After: Number(vf1.toFixed(2)),
          v2After: Number(vf2.toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Total p', value: totalMomentum.toFixed(1), unit: 'kg·m/s', accent: 'sky' },
          { label: 'Final v₁′', value: v1Final.toFixed(2), unit: 'm/s', accent: 'emerald' },
          { label: 'Final v₂′', value: v2Final.toFixed(2), unit: 'm/s', accent: 'amber' },
          { label: 'KE Loss', value: (keBefore - keAfter).toFixed(1), unit: 'J', accent: 'rose' },
        ],
        charts: [
          {
            id: 'collision-chart',
            title: 'Post-Collision Velocities vs Restitution (e)',
            xKey: 'e',
            xLabel: 'Coefficient of Restitution (e)',
            lines: [
              { key: 'v1After', label: 'v₁′ (m/s)', color: '#38bdf8' },
              { key: 'v2After', label: 'v₂′ (m/s)', color: '#f59e0b' },
            ],
            data,
          },
        ],
        visualState: { m1, m2, u1, u2, v1Final, v2Final, pos1, pos2, collided: cycle >= impactTime, keBefore, keAfter },
        statusSummary: `Conserved p = ${totalMomentum.toFixed(1)} kg·m/s (e = ${e.toFixed(2)}).`,
      };
    }

    case 'circular-motion': {
      const radius = Math.max(1, Number(params.radius ?? 5));
      const speed = Math.max(0.5, Number(params.speed ?? 8));
      const mass = Math.max(0.2, Number(params.mass ?? 2));
      const ac = (speed * speed) / radius;
      const fc = mass * ac;
      const omega = speed / radius;
      const period = (2 * Math.PI * radius) / speed;
      const angle = omega * t;
      const x = radius * Math.cos(angle);
      const y = radius * Math.sin(angle);

      const data = Array.from({ length: 21 }, (_, idx) => {
        const s = 2 + idx * 1.2;
        return {
          speed: Number(s.toFixed(1)),
          centripetalForce: Number(((mass * s * s) / radius).toFixed(1)),
          centripetalAccel: Number(((s * s) / radius).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Centripetal F', value: fc.toFixed(1), unit: 'N', accent: 'rose' },
          { label: 'a_c = v²/r', value: ac.toFixed(2), unit: 'm/s²', accent: 'sky' },
          { label: 'Angular ω', value: omega.toFixed(2), unit: 'rad/s', accent: 'emerald' },
          { label: 'Period T', value: period.toFixed(2), unit: 's', accent: 'amber' },
        ],
        charts: [
          {
            id: 'centripetal',
            title: 'Centripetal Force F_c vs Tangential Speed',
            xKey: 'speed',
            xLabel: 'Speed v (m/s)',
            lines: [
              { key: 'centripetalForce', label: 'Centripetal Force (N)', color: '#f43f5e' },
              { key: 'centripetalAccel', label: 'Centripetal Accel (m/s²)', color: '#38bdf8' },
            ],
            data,
          },
        ],
        visualState: { radius, speed, mass, ac, fc, omega, angle, x, y },
        statusSummary: `Uniform circular orbit r = ${radius} m at ${speed} m/s (F_c = ${fc.toFixed(1)} N inward).`,
      };
    }

    case 'simple-harmonic-motion': {
      const amplitude = Math.max(0.1, Number(params.amplitude ?? 1.5));
      const k = Math.max(2, Number(params.springK ?? 25));
      const mass = Math.max(0.2, Number(params.mass ?? 2));
      const damping = Math.max(0, Number(params.damping ?? 0.04));
      const omega0 = Math.sqrt(k / mass);
      const decay = Math.exp(-damping * t);
      const x = amplitude * decay * Math.cos(omega0 * t);
      const v = -amplitude * omega0 * decay * Math.sin(omega0 * t);
      const a = -omega0 * omega0 * x;
      const pe = 0.5 * k * x * x;
      const ke = 0.5 * mass * v * v;

      const data = Array.from({ length: 36 }, (_, idx) => {
        const ti = idx * 0.2;
        const d = Math.exp(-damping * ti);
        const xi = amplitude * d * Math.cos(omega0 * ti);
        const vi = -amplitude * omega0 * d * Math.sin(omega0 * ti);
        return {
          t: Number(ti.toFixed(1)),
          x: Number(xi.toFixed(3)),
          v: Number(vi.toFixed(3)),
        };
      });

      return {
        readouts: [
          { label: 'Position x(t)', value: x.toFixed(3), unit: 'm', accent: 'sky' },
          { label: 'Velocity v(t)', value: v.toFixed(2), unit: 'm/s', accent: 'emerald' },
          { label: 'Period T', value: ((2 * Math.PI) / omega0).toFixed(2), unit: 's', accent: 'amber' },
          { label: 'PE / KE', value: `${pe.toFixed(1)} / ${ke.toFixed(1)}`, unit: 'J', accent: 'violet' },
        ],
        charts: [
          {
            id: 'shm',
            title: 'Harmonic Displacement x(t) & Velocity v(t)',
            xKey: 't',
            xLabel: 'Time (s)',
            lines: [
              { key: 'x', label: 'Displacement x (m)', color: '#38bdf8' },
              { key: 'v', label: 'Velocity v (m/s)', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { amplitude, k, mass, damping, x, v, a, pe, ke, omega0 },
        statusSummary: `Spring oscillator ω₀ = ${omega0.toFixed(2)} rad/s, Period T = ${((2 * Math.PI) / omega0).toFixed(2)} s.`,
      };
    }

    case 'wave-propagation': {
      const freq = Math.max(0.2, Number(params.frequency ?? 1.5));
      const amp = Math.max(0.2, Number(params.amplitude ?? 1.8));
      const wavelength = Math.max(1, Number(params.wavelength ?? 6));
      const mode = String(params.mode ?? 'traveling');
      const waveSpeed = freq * wavelength;
      const k = (2 * Math.PI) / wavelength;
      const omega = 2 * Math.PI * freq;

      const data = Array.from({ length: 48 }, (_, idx) => {
        const x = idx * 0.4;
        const y =
          mode === 'standing'
            ? 2 * amp * Math.sin(k * x) * Math.cos(omega * t)
            : amp * Math.sin(k * x - omega * t);
        return {
          x: Number(x.toFixed(1)),
          y: Number(y.toFixed(3)),
        };
      });

      return {
        readouts: [
          { label: 'Wave Speed v', value: waveSpeed.toFixed(2), unit: 'm/s', accent: 'sky' },
          { label: 'Frequency f', value: freq.toFixed(2), unit: 'Hz', accent: 'emerald' },
          { label: 'Wavelength λ', value: wavelength.toFixed(2), unit: 'm', accent: 'amber' },
          { label: 'Period T', value: (1 / freq).toFixed(2), unit: 's', accent: 'indigo' },
        ],
        charts: [
          {
            id: 'waveform',
            title: `${mode === 'standing' ? 'Standing' : 'Traveling'} Transverse Wave Profile`,
            xKey: 'x',
            xLabel: 'Position x (m)',
            lines: [{ key: 'y', label: 'Amplitude y (m)', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { freq, amp, wavelength, waveSpeed, mode, data, t },
        statusSummary: `v = f·λ = ${freq.toFixed(1)} × ${wavelength.toFixed(1)} = ${waveSpeed.toFixed(2)} m/s.`,
      };
    }

    case 'electric-circuits': {
      const voltage = Math.max(1, Number(params.voltage ?? 12));
      const r1 = Math.max(1, Number(params.r1 ?? 10));
      const r2 = Math.max(1, Number(params.r2 ?? 20));
      const topology = String(params.topology ?? 'series');
      const eqR = topology === 'parallel' ? (r1 * r2) / (r1 + r2) : r1 + r2;
      const totalCurrent = voltage / eqR;
      const i1 = topology === 'parallel' ? voltage / r1 : totalCurrent;
      const i2 = topology === 'parallel' ? voltage / r2 : totalCurrent;
      const totalPower = voltage * totalCurrent;

      const data = Array.from({ length: 16 }, (_, idx) => {
        const vStep = (idx + 1) * 1.5;
        const curr = vStep / eqR;
        return {
          voltage: vStep,
          current: Number(curr.toFixed(3)),
          power: Number((vStep * curr).toFixed(2)),
        };
      });

      return {
        readouts: [
          { label: 'Eq Resistance', value: eqR.toFixed(2), unit: 'Ω', accent: 'amber' },
          { label: 'Total Current', value: totalCurrent.toFixed(3), unit: 'A', accent: 'sky' },
          { label: 'Branch I₁ / I₂', value: `${i1.toFixed(2)} / ${i2.toFixed(2)}`, unit: 'A', accent: 'emerald' },
          { label: 'Power V·I', value: totalPower.toFixed(2), unit: 'W', accent: 'rose' },
        ],
        charts: [
          {
            id: 'ohms-law',
            title: "Ohm's Law V-I Characteristic Curve",
            xKey: 'voltage',
            xLabel: 'Voltage V (Volts)',
            lines: [
              { key: 'current', label: 'Current I (A)', color: '#38bdf8' },
              { key: 'power', label: 'Power P (W)', color: '#f59e0b' },
            ],
            data,
          },
        ],
        visualState: { voltage, r1, r2, topology, eqR, totalCurrent, i1, i2, totalPower, t },
        statusSummary: `${topology.toUpperCase()} circuit: R_eq = ${eqR.toFixed(2)} Ω, I = ${totalCurrent.toFixed(3)} A.`,
      };
    }

    case 'work-energy-power':
    default: {
      const mass = Math.max(1, Number(params.mass ?? 15));
      const height = Math.max(1, Number(params.height ?? 18));
      const dropSpeed = Number(params.initialSpeed ?? 4);
      const g = 9.81;
      const totalEnergy = mass * g * height + 0.5 * mass * dropSpeed * dropSpeed;
      const cycle = Math.abs(Math.sin(t * 0.7));
      const curH = height * cycle;
      const pe = mass * g * curH;
      const ke = Math.max(0, totalEnergy - pe);
      const instSpeed = Math.sqrt((2 * ke) / mass);
      const avgPower = totalEnergy / Math.max(1, Math.sqrt((2 * height) / g));

      const data = Array.from({ length: 21 }, (_, idx) => {
        const frac = idx / 20;
        const hStep = height * (1 - frac);
        const potential = mass * g * hStep;
        const kinetic = totalEnergy - potential;
        return {
          dropPct: Math.round(frac * 100),
          PE: Number(potential.toFixed(1)),
          KE: Number(kinetic.toFixed(1)),
          Total: Number(totalEnergy.toFixed(1)),
        };
      });

      return {
        readouts: [
          { label: 'Total Energy', value: totalEnergy.toFixed(1), unit: 'J', accent: 'emerald' },
          { label: 'Potential (PE)', value: pe.toFixed(1), unit: 'J', accent: 'sky' },
          { label: 'Kinetic (KE)', value: ke.toFixed(1), unit: 'J', accent: 'amber' },
          { label: 'Speed', value: instSpeed.toFixed(2), unit: 'm/s', accent: 'indigo' },
          { label: 'Avg Power', value: avgPower.toFixed(1), unit: 'W', accent: 'rose' },
        ],
        charts: [
          {
            id: 'energy-conservation',
            title: 'Conservation of Mechanical Energy (PE ↔ KE)',
            xKey: 'dropPct',
            xLabel: 'Descent Progress (%)',
            lines: [
              { key: 'PE', label: 'Potential Energy (J)', color: '#38bdf8' },
              { key: 'KE', label: 'Kinetic Energy (J)', color: '#f59e0b' },
              { key: 'Total', label: 'Total E (J)', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { mass, height, curH, pe, ke, totalEnergy, instSpeed },
        statusSummary: `Conserved E_total = ${totalEnergy.toFixed(1)} J (PE = ${pe.toFixed(0)} J, KE = ${ke.toFixed(0)} J).`,
      };
    }
  }
}

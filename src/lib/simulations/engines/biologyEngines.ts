/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Biology Simulation Solvers (10 Interactive Anatomy, Cellular & Genetics Simulations)
 */

import type { SimulationStepResult } from '../types';

export function evaluateBiologySimulation(
  simId: string,
  params: Record<string, any>,
  timeSec: number
): SimulationStepResult {
  const t = Math.max(0, timeSec);

  switch (simId) {
    case 'human-heart': {
      const bpm = Math.max(40, Math.min(200, Number(params.heartRate ?? 72)));
      const strokeVolMl = Math.max(40, Math.min(130, Number(params.strokeVolume ?? 70)));
      const resistance = Math.max(0.6, Math.min(1.8, Number(params.resistance ?? 1.0)));
      const cardiacOutputLMin = (bpm * strokeVolMl) / 1000;
      const systolic = Math.round(95 + (cardiacOutputLMin * 5.2 * resistance));
      const diastolic = Math.round(62 + (resistance * 14) + ((bpm - 70) * 0.1));
      const beatPeriod = 60 / bpm;
      const phase = (t % beatPeriod) / beatPeriod;
      const systolicActive = phase < 0.35;

      const data = Array.from({ length: 30 }, (_, idx) => {
        const p = idx / 29;
        const qrs = Math.exp(-Math.pow((p - 0.22) / 0.035, 2)) * 1.15 - Math.exp(-Math.pow((p - 0.17) / 0.02, 2)) * 0.25;
        const pWave = Math.exp(-Math.pow((p - 0.09) / 0.03, 2)) * 0.22;
        const tWave = Math.exp(-Math.pow((p - 0.48) / 0.06, 2)) * 0.35;
        const ecgMv = pWave + qrs + tWave;
        const aorticPressure = diastolic + (systolic - diastolic) * (p < 0.35 ? Math.sin((p / 0.35) * Math.PI) : 0.25 * Math.exp(-(p - 0.35) * 3));
        return {
          ms: Math.round(p * beatPeriod * 1000),
          ecg: Number(ecgMv.toFixed(3)),
          pressure: Number(aorticPressure.toFixed(1)),
        };
      });

      return {
        readouts: [
          { label: 'Heart Rate', value: `${bpm}`, unit: 'BPM', accent: 'rose' },
          { label: 'Cardiac Output', value: cardiacOutputLMin.toFixed(2), unit: 'L/min', accent: 'sky' },
          { label: 'Blood Pressure', value: `${systolic}/${diastolic}`, unit: 'mmHg', accent: 'amber' },
          { label: 'Cardiac Phase', value: systolicActive ? 'Systole' : 'Diastole', accent: 'emerald' },
        ],
        charts: [
          {
            id: 'cardiac-ecg',
            title: 'ECG Waveform (mV) & Aortic Pressure',
            xKey: 'ms',
            xLabel: 'Cycle Time (ms)',
            lines: [
              { key: 'pressure', label: 'Aortic Pressure (mmHg)', color: '#f43f5e' },
              { key: 'ecg', label: 'ECG Trace (×100 mV)', color: '#38bdf8' },
            ],
            data: data.map((d) => ({ ...d, ecg: Number((d.ecg * 80 + 40).toFixed(1)) })),
          },
        ],
        visualState: { bpm, strokeVolMl, cardiacOutputLMin, systolic, diastolic, phase, systolicActive },
        statusSummary: `Cardiac output CO = ${cardiacOutputLMin.toFixed(2)} L/min (${systolic}/${diastolic} mmHg).`,
      };
    }

    case 'respiratory-system': {
      const respRate = Math.max(8, Math.min(40, Number(params.respRate ?? 14)));
      const tidalMl = Math.max(250, Math.min(1800, Number(params.tidalVolume ?? 500)));
      const fio2 = Math.max(15, Math.min(100, Number(params.oxygenPct ?? 21)));
      const minuteVentL = (respRate * tidalMl) / 1000;
      const alveolarSpo2 = Math.min(100, Math.max(72, 82 + (fio2 - 15) * 0.45 + (minuteVentL - 4) * 0.9));
      const period = 60 / respRate;
      const breathPhase = (Math.sin((2 * Math.PI * t) / period - Math.PI / 2) + 1) * 0.5;
      const data = Array.from({ length: 28 }, (_, idx) => {
        const ti = (idx / 27) * (period * 2);
        const vol = 2200 + tidalMl * ((Math.sin((2 * Math.PI * ti) / period - Math.PI / 2) + 1) * 0.5);
        return { t: Number(ti.toFixed(2)), lungVolume: Math.round(vol) };
      });

      return {
        readouts: [
          { label: 'Minute Vent', value: minuteVentL.toFixed(2), unit: 'L/min', accent: 'sky' },
          { label: 'Lung Expansion', value: `${Math.round(breathPhase * 100)}`, unit: '%', accent: 'emerald' },
          { label: 'Est. SpO₂', value: alveolarSpo2.toFixed(1), unit: '%', accent: 'indigo' },
          { label: 'Cycle Phase', value: Math.cos((2 * Math.PI * t) / period - Math.PI / 2) > 0 ? 'Inhale' : 'Exhale', accent: 'amber' },
        ],
        charts: [
          {
            id: 'spirometry',
            title: 'Spirometry Lung Volume Trace (mL)',
            xKey: 't',
            xLabel: 'Time (s)',
            lines: [{ key: 'lungVolume', label: 'Lung Volume (mL)', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { respRate, tidalMl, fio2, breathPhase, alveolarSpo2 },
        statusSummary: `${respRate} breaths/min × ${tidalMl} mL → Minute Ventilation ${minuteVentL.toFixed(2)} L/min.`,
      };
    }

    case 'digestive-system': {
      const progressMin = Math.max(0, Math.min(240, Number(params.transitMinutes ?? Math.round((t * 12) % 240))));
      const mealType = String(params.mealType ?? 'balanced');
      const stomachPh = mealType === 'fatty' ? 2.1 : mealType === 'carb' ? 1.8 : 1.6;
      const stage =
        progressMin < 5 ? 'Oral Cavity & Esophagus (Amylase)' :
        progressMin < 75 ? 'Stomach (Pepsin & HCl Chyme)' :
        progressMin < 175 ? 'Small Intestine (Villi Absorption)' :
        'Large Intestine (Water & Electrolyte Reabsorption)';
      const carbsPct = Math.min(100, Math.round((progressMin / 130) * 100));
      const proteinPct = Math.min(100, Math.round((Math.max(0, progressMin - 20) / 140) * 100));
      const lipidPct = Math.min(100, Math.round((Math.max(0, progressMin - 45) / 170) * 100));

      const data = [0, 30, 60, 90, 120, 150, 180, 210, 240].map((m) => ({
        min: m,
        carbs: Math.min(100, Math.round((m / 130) * 100)),
        proteins: Math.min(100, Math.round((Math.max(0, m - 20) / 140) * 100)),
        lipids: Math.min(100, Math.round((Math.max(0, m - 45) / 170) * 100)),
      }));

      return {
        readouts: [
          { label: 'Active Organ', value: stage.split('(')[0].trim(), accent: 'amber' },
          { label: 'Gastric pH', value: stomachPh.toFixed(1), accent: 'rose' },
          { label: 'Carbs Digested', value: `${carbsPct}`, unit: '%', accent: 'sky' },
          { label: 'Proteins / Lipids', value: `${proteinPct}% / ${lipidPct}%`, accent: 'emerald' },
        ],
        charts: [
          {
            id: 'digestion-kinetics',
            title: 'Macronutrient Enzymatic Breakdown vs Transit Time',
            xKey: 'min',
            xLabel: 'Transit Time (min)',
            lines: [
              { key: 'carbs', label: 'Carbohydrates (%)', color: '#38bdf8' },
              { key: 'proteins', label: 'Proteins (%)', color: '#10b981' },
              { key: 'lipids', label: 'Lipids (%)', color: '#f59e0b' },
            ],
            data,
          },
        ],
        visualState: { progressMin, stage, mealType, stomachPh, carbsPct, proteinPct, lipidPct },
        statusSummary: `${stage} — ${carbsPct}% carb & ${proteinPct}% protein hydrolysis.`,
      };
    }

    case 'nervous-system': {
      const stimulusMv = Math.max(0, Math.min(100, Number(params.stimulusStrength ?? 65)));
      const myelinated = Boolean(params.myelinated ?? true);
      const threshold = 25;
      const fired = stimulusMv >= threshold;
      const conductionSpeed = myelinated ? 85 : 3.2; // m/s
      const axonPosPct = fired ? ((t * (myelinated ? 55 : 18)) % 100) : 0;

      const data = Array.from({ length: 32 }, (_, idx) => {
        const ms = idx * 0.25;
        let vm = -70;
        if (fired) {
          const depol = Math.exp(-Math.pow((ms - 2.0) / 0.45, 2)) * 105;
          const hyper = -Math.exp(-Math.pow((ms - 3.6) / 0.8, 2)) * 16;
          vm = -70 + depol + hyper;
        } else {
          vm = -70 + Math.exp(-Math.pow((ms - 1.5) / 0.6, 2)) * (stimulusMv * 0.45);
        }
        return { ms: Number(ms.toFixed(2)), membraneMv: Number(vm.toFixed(1)), threshold: -55 };
      });

      return {
        readouts: [
          { label: 'Action Potential', value: fired ? 'FIRED (+35 mV)' : 'Sub-Threshold', accent: fired ? 'emerald' : 'amber' },
          { label: 'Conduction v', value: conductionSpeed.toFixed(1), unit: 'm/s', accent: 'sky' },
          { label: 'Resting / Peak', value: fired ? '-70 / +35' : '-70 / -62', unit: 'mV', accent: 'indigo' },
          { label: 'Myelin Mode', value: myelinated ? 'Saltatory' : 'Continuous', accent: 'violet' },
        ],
        charts: [
          {
            id: 'action-potential',
            title: 'Neuronal Action Potential (Depolarization → Repolarization)',
            xKey: 'ms',
            xLabel: 'Time (ms)',
            lines: [
              { key: 'membraneMv', label: 'Membrane V_m (mV)', color: '#38bdf8' },
              { key: 'threshold', label: 'Threshold (-55 mV)', color: '#f43f5e' },
            ],
            data,
          },
        ],
        visualState: { stimulusMv, myelinated, fired, conductionSpeed, axonPosPct },
        statusSummary: fired
          ? `Action potential propagates at ${conductionSpeed} m/s (${myelinated ? 'myelinated saltatory' : 'unmyelinated'} axon).`
          : `Sub-threshold stimulus (${stimulusMv} < ${threshold}); Na⁺ voltage-gated channels remain closed.`,
      };
    }

    case 'human-brain': {
      const activeLobe = String(params.lobe ?? 'frontal');
      const taskLoad = Math.max(10, Math.min(100, Number(params.cognitiveLoad ?? 68)));
      const lobeMeta: Record<string, { name: string; function: string; band: string; hz: number }> = {
        frontal: { name: 'Frontal Lobe', function: 'Executive reasoning, working memory & motor planning', band: 'Beta (14–30 Hz)', hz: 22 },
        parietal: { name: 'Parietal Lobe', function: 'Somatosensory integration & spatial orientation', band: 'Alpha (8–13 Hz)', hz: 11 },
        temporal: { name: 'Temporal Lobe', function: 'Auditory processing, speech comprehension & memory', band: 'Theta/Alpha', hz: 9 },
        occipital: { name: 'Occipital Lobe', function: 'Primary visual cortex (V1–V5) pattern decoding', band: 'Gamma (30–80 Hz)', hz: 40 },
        cerebellum: { name: 'Cerebellum', function: 'Balance, posture & fine motor coordination', band: 'High-Beta', hz: 26 },
      };
      const meta = lobeMeta[activeLobe] || lobeMeta.frontal;

      const data = Array.from({ length: 30 }, (_, idx) => {
        const ms = idx * 10;
        const signal = (taskLoad / 100) * (25 * Math.sin(0.01 * meta.hz * ms + t * 4) + 10 * Math.cos(0.024 * ms));
        return { ms, eegUv: Number(signal.toFixed(1)) };
      });

      return {
        readouts: [
          { label: 'Active Region', value: meta.name, accent: 'indigo' },
          { label: 'Dominant Band', value: meta.band, accent: 'sky' },
          { label: 'BOLD Oxygenation', value: `${Math.round(52 + taskLoad * 0.44)}`, unit: '%', accent: 'emerald' },
          { label: 'Glucose Uptake', value: (3.2 + taskLoad * 0.045).toFixed(1), unit: 'mg/min', accent: 'amber' },
        ],
        charts: [
          {
            id: 'brain-eeg',
            title: `${meta.name} Cortical Neural Oscillation (µV)`,
            xKey: 'ms',
            xLabel: 'Time (ms)',
            lines: [{ key: 'eegUv', label: 'EEG (µV)', color: '#a855f7' }],
            data,
          },
        ],
        visualState: { activeLobe, meta, taskLoad, t },
        statusSummary: `${meta.name}: ${meta.function}.`,
      };
    }

    case 'cell-organelles': {
      const cellType = String(params.cellType ?? 'animal');
      const focusOrganelle = String(params.organelle ?? 'mitochondria');
      const glucoseLevel = Math.max(1, Math.min(10, Number(params.metabolicRate ?? 5)));
      const atpPerMin = Math.round(glucoseLevel * 36 * (cellType === 'plant' ? 1.15 : 1.0));
      const organelleRoles: Record<string, string> = {
        nucleus: 'Houses chromatin DNA and orchestrates mRNA transcription.',
        mitochondria: 'Generates ATP via oxidative phosphorylation across cristae.',
        ribosome: 'Translates mRNA codons into polypeptide amino acid chains.',
        golgi: 'Modifies, sorts, and packages proteins into secretory vesicles.',
        chloroplast: cellType === 'plant' ? 'Captures photons in thylakoids to synthesize glucose.' : 'Present exclusively in plant/algal eukaryotic cells.',
      };

      const data = [1, 2, 4, 6, 8, 10].map((gStep) => ({
        substrate: gStep,
        atpYield: gStep * 36,
        glycolysisAtp: gStep * 2,
      }));

      return {
        readouts: [
          { label: 'Cell Type', value: cellType === 'plant' ? 'Plant Eukaryote' : 'Animal Eukaryote', accent: 'emerald' },
          { label: 'Focus Organelle', value: focusOrganelle.toUpperCase(), accent: 'sky' },
          { label: 'ATP Yield', value: `${atpPerMin}`, unit: 'mmol/min', accent: 'amber' },
          { label: 'Cell Wall', value: cellType === 'plant' ? 'Cellulose Rigid' : 'Flexible Membrane', accent: 'indigo' },
        ],
        charts: [
          {
            id: 'atp-output',
            title: 'Aerobic Respiration vs Glycolysis ATP Output',
            xKey: 'substrate',
            xLabel: 'Glucose Flux (arb)',
            lines: [
              { key: 'atpYield', label: 'Oxidative ATP (36/mol)', color: '#10b981' },
              { key: 'glycolysisAtp', label: 'Glycolysis Only (2/mol)', color: '#f59e0b' },
            ],
            data,
          },
        ],
        visualState: { cellType, focusOrganelle, glucoseLevel, roleText: organelleRoles[focusOrganelle] || organelleRoles.mitochondria, t },
        statusSummary: organelleRoles[focusOrganelle] || organelleRoles.mitochondria,
      };
    }

    case 'cell-division': {
      const mode = String(params.divisionType ?? 'mitosis');
      const speedMul = Math.max(0.5, Number(params.cycleSpeed ?? 1));
      const phases =
        mode === 'meiosis'
          ? ['Interphase', 'Prophase I (Crossing Over)', 'Metaphase I', 'Anaphase I', 'Telophase I', 'Anaphase II', '4 Haploid Gametes (n)']
          : ['Interphase (DNA 2n→4n)', 'Prophase', 'Metaphase (Equatorial Plate)', 'Anaphase', 'Telophase & Cytokinesis (2× 2n)'];
      const phaseIdx = Math.floor((t * 0.65 * speedMul) % phases.length);
      const daughterCells = mode === 'meiosis' ? (phaseIdx >= phases.length - 1 ? 4 : phaseIdx >= 4 ? 2 : 1) : (phaseIdx >= phases.length - 1 ? 2 : 1);
      const ploidy = mode === 'meiosis' && phaseIdx >= 4 ? 'n (Haploid, 23)' : '2n (Diploid, 46)';

      const data = phases.map((p, i) => ({
        stage: `S${i + 1}`,
        dnaMassPg: mode === 'mitosis' ? (i === 0 ? 6.5 : i < 4 ? 13 : 6.5) : (i === 0 ? 6.5 : i < 4 ? 13 : i < 6 ? 6.5 : 3.25),
      }));

      return {
        readouts: [
          { label: 'Division Mode', value: mode === 'meiosis' ? 'Meiosis' : 'Mitosis', accent: 'indigo' },
          { label: 'Current Phase', value: phases[phaseIdx], accent: 'sky' },
          { label: 'Cells Formed', value: `${daughterCells}`, accent: 'emerald' },
          { label: 'Chromosomes', value: ploidy, accent: 'amber' },
        ],
        charts: [
          {
            id: 'dna-ploidy',
            title: 'Nuclear DNA Content Across Division Stages (pg)',
            xKey: 'stage',
            xLabel: 'Cycle Stage',
            lines: [{ key: 'dnaMassPg', label: 'DNA Mass (pg)', color: '#a855f7' }],
            data,
          },
        ],
        visualState: { mode, phaseIdx, phaseName: phases[phaseIdx], daughterCells, ploidy, t },
        statusSummary: `${mode.toUpperCase()} — ${phases[phaseIdx]} (${ploidy}).`,
      };
    }

    case 'photosynthesis': {
      const lightIntensity = Math.max(0, Math.min(100, Number(params.lightIntensity ?? 75)));
      const co2Ppm = Math.max(100, Math.min(1200, Number(params.co2Concentration ?? 450)));
      const tempC = Math.max(5, Math.min(48, Number(params.temperature ?? 25)));
      const tempFactor = Math.exp(-Math.pow((tempC - 28) / 14, 2));
      const lightFactor = lightIntensity / (lightIntensity + 25);
      const co2Factor = co2Ppm / (co2Ppm + 260);
      const rate = Math.min(100, 118 * tempFactor * Math.min(lightFactor, co2Factor));

      const data = [0, 15, 30, 45, 60, 75, 90, 100].map((li) => {
        const lf = li / (li + 25);
        return {
          lightPct: li,
          rate: Number(Math.min(100, 118 * tempFactor * Math.min(lf, co2Factor)).toFixed(1)),
        };
      });

      return {
        readouts: [
          { label: 'O₂ Evolution Rate', value: rate.toFixed(1), unit: '% max', accent: 'emerald' },
          { label: 'Light Factor', value: `${Math.round(lightFactor * 100)}`, unit: '%', accent: 'amber' },
          { label: 'RuBisCO Activity', value: `${Math.round(tempFactor * 100)}`, unit: '%', accent: 'sky' },
          { label: 'Limiting Factor', value: tempC > 39 || tempC < 12 ? 'Temperature' : lightFactor < co2Factor ? 'Light' : 'CO₂', accent: 'rose' },
        ],
        charts: [
          {
            id: 'photosynthesis-curve',
            title: 'Photosynthetic Rate vs Light Intensity (Saturation Curve)',
            xKey: 'lightPct',
            xLabel: 'Light Intensity (%)',
            lines: [{ key: 'rate', label: 'Relative O₂ / Glucose Rate (%)', color: '#10b981' }],
            data,
          },
        ],
        visualState: { lightIntensity, co2Ppm, tempC, rate, t },
        statusSummary: `6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂ running at ${rate.toFixed(1)}% capacity.`,
      };
    }

    case 'skeletal-muscular': {
      const flexAngleDeg = Math.max(15, Math.min(155, Number(params.elbowAngle ?? 90)));
      const dumbbellKg = Math.max(1, Math.min(35, Number(params.loadMassKg ?? 8)));
      const forearmLenM = 0.32;
      const bicepInsertM = 0.045;
      const rad = (flexAngleDeg * Math.PI) / 180;
      const loadTorqueNm = dumbbellKg * 9.81 * forearmLenM * Math.sin(rad);
      const bicepForceN = loadTorqueNm / Math.max(0.02, bicepInsertM * Math.sin(rad));

      const data = [20, 40, 60, 80, 90, 110, 130, 150].map((a) => {
        const r = (a * Math.PI) / 180;
        const tq = dumbbellKg * 9.81 * forearmLenM * Math.sin(r);
        return {
          angle: a,
          torqueNm: Number(tq.toFixed(1)),
          bicepForceN: Number((tq / (bicepInsertM * Math.sin(r))).toFixed(0)),
        };
      });

      return {
        readouts: [
          { label: 'Bicep Force', value: bicepForceN.toFixed(0), unit: 'N', accent: 'rose' },
          { label: 'Joint Torque', value: loadTorqueNm.toFixed(1), unit: 'N·m', accent: 'sky' },
          { label: 'Mechanical Adv.', value: (bicepInsertM / forearmLenM).toFixed(2), accent: 'amber' },
          { label: 'Tricep State', value: flexAngleDeg < 90 ? 'Relaxed (Antagonist)' : 'Stabilizing', accent: 'emerald' },
        ],
        charts: [
          {
            id: 'biomechanics-lever',
            title: 'Class-3 Lever Torque Across Elbow Angle',
            xKey: 'angle',
            xLabel: 'Elbow Angle (°)',
            lines: [
              { key: 'torqueNm', label: 'Load Torque (N·m)', color: '#38bdf8' },
            ],
            data,
          },
        ],
        visualState: { flexAngleDeg, dumbbellKg, bicepForceN, loadTorqueNm, t },
        statusSummary: `Biceps exerts ${bicepForceN.toFixed(0)} N upward force to hold ${dumbbellKg} kg at ${flexAngleDeg}°.`,
      };
    }

    case 'dna-replication':
    default: {
      const templateStr = String(params.templateStrand ?? 'ATGGCTAGCCTA').toUpperCase().replace(/[^ATGC]/g, '') || 'ATGGCTAGCCTA';
      const complementMap: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
      const rnaMap: Record<string, string> = { A: 'U', T: 'A', G: 'C', C: 'G' };
      const complementary = templateStr.split('').map((b) => complementMap[b] || 'A').join('');
      const mrna = templateStr.split('').map((b) => rnaMap[b] || 'A').join('');
      const unzipPct = Math.min(100, Math.round(((t * 18) % 120)));
      const gcCount = templateStr.split('').filter((b) => b === 'G' || b === 'C').length;
      const gcPct = Math.round((gcCount / Math.max(1, templateStr.length)) * 100);
      const meltingTempC = 64.9 + 41 * ((gcCount - 16.4) / Math.max(1, templateStr.length));

      const data = Array.from({ length: templateStr.length }, (_, idx) => ({
        baseIdx: idx + 1,
        hBonds: templateStr[idx] === 'G' || templateStr[idx] === 'C' ? 3 : 2,
      }));

      return {
        readouts: [
          { label: 'Template 3′→5′', value: templateStr.slice(0, 12), accent: 'sky' },
          { label: 'Complement 5′→3′', value: complementary.slice(0, 12), accent: 'emerald' },
          { label: 'GC Content', value: `${gcPct}`, unit: '%', accent: 'amber' },
          { label: 'mRNA Codon 1', value: mrna.slice(0, 3), accent: 'violet' },
        ],
        charts: [
          {
            id: 'hbonds',
            title: 'Hydrogen Bonds per Base Pair (A=T: 2, G≡C: 3)',
            xKey: 'baseIdx',
            xLabel: 'Nucleotide Position',
            lines: [{ key: 'hBonds', label: 'H-Bonds', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { templateStr, complementary, mrna, unzipPct, meltingTempC, t },
        statusSummary: `Helicase unzips ${templateStr.length} bp (GC = ${gcPct}%, T_m ≈ ${meltingTempC.toFixed(1)} °C).`,
      };
    }
  }
}

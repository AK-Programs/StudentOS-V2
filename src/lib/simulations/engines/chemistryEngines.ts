/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Chemistry Simulation Solvers (10 Chemistry Simulations + Full 118-Element Periodic Table)
 */

import type { SimulationStepResult } from '../types';

export interface ChemicalElementInfo {
  z: number;
  symbol: string;
  name: string;
  mass: number;
  group: number;
  period: number;
  category: string;
  electronegativity: number | null;
}

const ELEMENT_SYMBOLS = [
  'H','He','Li','Be','B','C','N','O','F','Ne','Na','Mg','Al','Si','P','S','Cl','Ar',
  'K','Ca','Sc','Ti','V','Cr','Mn','Fe','Co','Ni','Cu','Zn','Ga','Ge','As','Se','Br','Kr',
  'Rb','Sr','Y','Zr','Nb','Mo','Tc','Ru','Rh','Pd','Ag','Cd','In','Sn','Sb','Te','I','Xe',
  'Cs','Ba','La','Ce','Pr','Nd','Pm','Sm','Eu','Gd','Tb','Dy','Ho','Er','Tm','Yb','Lu',
  'Hf','Ta','W','Re','Os','Ir','Pt','Au','Hg','Tl','Pb','Bi','Po','At','Rn',
  'Fr','Ra','Ac','Th','Pa','U','Np','Pu','Am','Cm','Bk','Cf','Es','Fm','Md','No','Lr',
  'Rf','Db','Sg','Bh','Hs','Mt','Ds','Rg','Cn','Nh','Fl','Mc','Lv','Ts','Og',
];

const ELEMENT_NAMES = [
  'Hydrogen','Helium','Lithium','Beryllium','Boron','Carbon','Nitrogen','Oxygen','Fluorine','Neon',
  'Sodium','Magnesium','Aluminum','Silicon','Phosphorus','Sulfur','Chlorine','Argon',
  'Potassium','Calcium','Scandium','Titanium','Vanadium','Chromium','Manganese','Iron','Cobalt','Nickel','Copper','Zinc','Gallium','Germanium','Arsenic','Selenium','Bromine','Krypton',
  'Rubidium','Strontium','Yttrium','Zirconium','Niobium','Molybdenum','Technetium','Ruthenium','Rhodium','Palladium','Silver','Cadmium','Indium','Tin','Antimony','Tellurium','Iodine','Xenon',
  'Cesium','Barium','Lanthanum','Cerium','Praseodymium','Neodymium','Promethium','Samarium','Europium','Gadolinium','Terbium','Dysprosium','Holmium','Erbium','Thulium','Ytterbium','Lutetium',
  'Hafnium','Tantalum','Tungsten','Rhenium','Osmium','Iridium','Platinum','Gold','Mercury','Thallium','Lead','Bismuth','Polonium','Astatine','Radon',
  'Francium','Radium','Actinium','Thorium','Protactinium','Uranium','Neptunium','Plutonium','Americium','Curium','Berkelium','Californium','Einsteinium','Fermium','Mendelevium','Nobelium','Lawrencium',
  'Rutherfordium','Dubnium','Seaborgium','Bohrium','Hassium','Meitnerium','Darmstadtium','Roentgenium','Copernicium','Nihonium','Flerovium','Moscovium','Livermorium','Tennessine','Oganesson',
];

export const PERIODIC_TABLE_118: ChemicalElementInfo[] = ELEMENT_SYMBOLS.map((sym, idx) => {
  const z = idx + 1;
  const period =
    z <= 2 ? 1 : z <= 10 ? 2 : z <= 18 ? 3 : z <= 36 ? 4 : z <= 54 ? 5 : z <= 86 ? 6 : 7;
  let group = 1;
  if (z === 1) group = 1;
  else if (z === 2) group = 18;
  else if (z <= 10) group = z - 2 <= 2 ? z - 2 : z + 8;
  else if (z <= 18) group = z - 10 <= 2 ? z - 10 : z;
  else if (z <= 36) group = z - 18;
  else if (z <= 54) group = z - 36;
  else if (z >= 57 && z <= 71) group = 3;
  else if (z >= 72 && z <= 86) group = z - 68;
  else if (z >= 89 && z <= 103) group = 3;
  else if (z >= 104) group = z - 100;
  else group = z - 86;

  const nobleGases = [2, 10, 18, 36, 54, 86, 118];
  const halogens = [9, 17, 35, 53, 85, 117];
  const alkalis = [3, 11, 19, 37, 55, 87];
  const alkalineEarths = [4, 12, 20, 38, 56, 88];
  const nonmetals = [1, 6, 7, 8, 15, 16, 34];
  const metalloids = [5, 14, 32, 33, 51, 52, 84];
  const category = nobleGases.includes(z)
    ? 'Noble Gas'
    : halogens.includes(z)
    ? 'Halogen'
    : alkalis.includes(z)
    ? 'Alkali Metal'
    : alkalineEarths.includes(z)
    ? 'Alkaline Earth'
    : nonmetals.includes(z)
    ? 'Reactive Nonmetal'
    : metalloids.includes(z)
    ? 'Metalloid'
    : z >= 57 && z <= 71
    ? 'Lanthanide'
    : z >= 89 && z <= 103
    ? 'Actinide'
    : 'Transition / Post-Transition Metal';

  const enLookup: Record<number, number> = {
    1: 2.2, 6: 2.55, 7: 3.04, 8: 3.44, 9: 3.98, 11: 0.93, 12: 1.31, 14: 1.9, 15: 2.19, 16: 2.58, 17: 3.16, 19: 0.82, 20: 1.0, 26: 1.83, 29: 1.9, 35: 2.96, 53: 2.66, 79: 2.54,
  };

  return {
    z,
    symbol: sym,
    name: ELEMENT_NAMES[idx] || sym,
    mass: Number((z === 1 ? 1.008 : z * 2.02 + Math.floor(z / 12) * 3.8).toFixed(2)),
    group,
    period,
    category,
    electronegativity: enLookup[z] ?? (nobleGases.includes(z) ? null : Number((1.1 + (group / 18) * 1.9).toFixed(2))),
  };
});

export function buildElectronConfiguration(atomicNumber: number): {
  notation: string;
  shells: number[];
  orbitals: Array<{ label: string; electrons: number; cap: number }>;
  valenceElectrons: number;
} {
  const z = Math.max(1, Math.min(118, Math.round(atomicNumber)));
  const aufbau: Array<{ label: string; n: number; cap: number }> = [
    { label: '1s', n: 1, cap: 2 },
    { label: '2s', n: 2, cap: 2 },
    { label: '2p', n: 2, cap: 6 },
    { label: '3s', n: 3, cap: 2 },
    { label: '3p', n: 3, cap: 6 },
    { label: '4s', n: 4, cap: 2 },
    { label: '3d', n: 3, cap: 10 },
    { label: '4p', n: 4, cap: 6 },
    { label: '5s', n: 5, cap: 2 },
    { label: '4d', n: 4, cap: 10 },
    { label: '5p', n: 5, cap: 6 },
    { label: '6s', n: 6, cap: 2 },
    { label: '4f', n: 4, cap: 14 },
    { label: '5d', n: 5, cap: 10 },
    { label: '6p', n: 6, cap: 6 },
    { label: '7s', n: 7, cap: 2 },
    { label: '5f', n: 5, cap: 14 },
    { label: '6d', n: 6, cap: 10 },
    { label: '7p', n: 7, cap: 6 },
  ];

  let remaining = z;
  const shells = [0, 0, 0, 0, 0, 0, 0];
  const filled: Array<{ label: string; electrons: number; cap: number }> = [];
  for (const orb of aufbau) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, orb.cap);
    filled.push({ label: orb.label, electrons: take, cap: orb.cap });
    shells[orb.n - 1] += take;
    remaining -= take;
  }
  const trimmedShells = shells.filter((c) => c > 0);
  const notation = filled.map((o) => `${o.label}${o.electrons}`).join(' ');
  const valenceElectrons = trimmedShells[trimmedShells.length - 1] || 0;
  return { notation, shells: trimmedShells, orbitals: filled, valenceElectrons };
}

export function evaluateChemistrySimulation(
  simId: string,
  params: Record<string, any>,
  timeSec: number
): SimulationStepResult {
  const t = Math.max(0, timeSec);

  switch (simId) {
    case 'atomic-structure': {
      const z = Math.max(1, Math.min(36, Math.round(Number(params.protons ?? 6))));
      const neutrons = Math.max(0, Math.min(60, Math.round(Number(params.neutrons ?? Math.round(z * 1.1)))));
      const electrons = Math.max(0, Math.min(40, Math.round(Number(params.electrons ?? z))));
      const elem = PERIODIC_TABLE_118[z - 1];
      const charge = z - electrons;
      const massNumber = z + neutrons;
      const cfg = buildElectronConfiguration(electrons);

      return {
        readouts: [
          { label: 'Element', value: `${elem.symbol} (${elem.name})`, accent: 'sky' },
          { label: 'Mass Number A', value: `${massNumber}`, unit: 'u', accent: 'indigo' },
          { label: 'Net Ion Charge', value: charge === 0 ? '0 (Neutral)' : `${charge > 0 ? '+' : ''}${charge}`, accent: charge === 0 ? 'emerald' : 'amber' },
          { label: 'Shells', value: cfg.shells.join(', ') || '0', accent: 'violet' },
        ],
        charts: [
          {
            id: 'shells',
            title: 'Bohr Energy Shell Occupancy',
            xKey: 'shell',
            xLabel: 'Principal Quantum Number (n)',
            lines: [{ key: 'electrons', label: 'Electrons in Shell', color: '#38bdf8' }],
            data: cfg.shells.map((cnt, i) => ({ shell: `n=${i + 1}`, electrons: cnt })),
          },
        ],
        visualState: { z, neutrons, electrons, charge, shells: cfg.shells, elem, t },
        statusSummary: `${elem.name}-${massNumber}: ${z}p⁺, ${neutrons}n⁰, ${electrons}e⁻ (${charge === 0 ? 'neutral atom' : 'ion'}).`,
      };
    }

    case 'electron-configuration': {
      const z = Math.max(1, Math.min(54, Math.round(Number(params.atomicNumber ?? 17))));
      const elem = PERIODIC_TABLE_118[z - 1];
      const cfg = buildElectronConfiguration(z);

      return {
        readouts: [
          { label: 'Element', value: `Z=${z} ${elem.symbol} (${elem.name})`, accent: 'sky' },
          { label: 'Aufbau Config', value: cfg.notation, accent: 'emerald' },
          { label: 'Valence e⁻', value: `${cfg.valenceElectrons}`, accent: 'amber' },
          { label: 'Group / Period', value: `G${elem.group} / P${elem.period}`, accent: 'indigo' },
        ],
        charts: [
          {
            id: 'orbitals',
            title: 'Subshell Occupancy (Aufbau Filling)',
            xKey: 'orbital',
            xLabel: 'Subshell',
            lines: [
              { key: 'electrons', label: 'Filled Electrons', color: '#10b981' },
              { key: 'capacity', label: 'Max Capacity', color: '#334155' },
            ],
            data: cfg.orbitals.map((o) => ({ orbital: o.label, electrons: o.electrons, capacity: o.cap })),
          },
        ],
        visualState: { z, elem, cfg, t },
        statusSummary: `${elem.name} (${elem.symbol}): ${cfg.notation}.`,
      };
    }

    case 'periodic-table': {
      const z = Math.max(1, Math.min(118, Math.round(Number(params.selectedZ ?? 26))));
      const elem = PERIODIC_TABLE_118[z - 1];
      const periodElems = PERIODIC_TABLE_118.filter((e) => e.period === elem.period);

      return {
        readouts: [
          { label: 'Element', value: `${elem.z} · ${elem.symbol} (${elem.name})`, accent: 'sky' },
          { label: 'Atomic Mass', value: elem.mass.toFixed(2), unit: 'g/mol', accent: 'indigo' },
          { label: 'Family', value: elem.category, accent: 'emerald' },
          { label: 'Electronegativity', value: elem.electronegativity ? elem.electronegativity.toFixed(2) : 'N/A', unit: 'Pauling', accent: 'amber' },
        ],
        charts: [
          {
            id: 'period-trend',
            title: `Period ${elem.period} Electronegativity & Mass Trend`,
            xKey: 'symbol',
            xLabel: 'Element',
            lines: [
              { key: 'mass', label: 'Atomic Mass (u)', color: '#38bdf8' },
            ],
            data: periodElems.slice(0, 18).map((e) => ({ symbol: e.symbol, mass: e.mass })),
          },
        ],
        visualState: { selectedElem: elem, elements: PERIODIC_TABLE_118, t },
        statusSummary: `Interactive 118-Element Periodic Table — Inspecting ${elem.name} (${elem.symbol}, Period ${elem.period}, Group ${elem.group}).`,
      };
    }

    case 'molecular-bonding': {
      const pair = String(params.molecule ?? 'H2O');
      const models: Record<string, { name: string; bondType: string; geometry: string; angle: string; dipole: string; deltaEN: number; atoms: Array<{ label: string; x: number; y: number; color: string; r: number }> }> = {
        H2O: {
          name: 'Water (H₂O)',
          bondType: 'Polar Covalent',
          geometry: 'Bent (Tetrahedral e⁻)',
          angle: '104.5°',
          dipole: '1.85 D (Polar)',
          deltaEN: 1.24,
          atoms: [
            { label: 'O', x: 0, y: -10, color: '#ef4444', r: 28 },
            { label: 'H', x: -55, y: 32, color: '#e2e8f0', r: 18 },
            { label: 'H', x: 55, y: 32, color: '#e2e8f0', r: 18 },
          ],
        },
        CO2: {
          name: 'Carbon Dioxide (CO₂)',
          bondType: 'Polar Bonds / Nonpolar Molecule',
          geometry: 'Linear',
          angle: '180°',
          dipole: '0.00 D (Symmetrical)',
          deltaEN: 0.89,
          atoms: [
            { label: 'C', x: 0, y: 0, color: '#475569', r: 24 },
            { label: 'O', x: -75, y: 0, color: '#ef4444', r: 26 },
            { label: 'O', x: 75, y: 0, color: '#ef4444', r: 26 },
          ],
        },
        CH4: {
          name: 'Methane (CH₄)',
          bondType: 'Nonpolar Covalent',
          geometry: 'Tetrahedral',
          angle: '109.5°',
          dipole: '0.00 D (Symmetrical)',
          deltaEN: 0.35,
          atoms: [
            { label: 'C', x: 0, y: 0, color: '#334155', r: 24 },
            { label: 'H', x: 0, y: -62, color: '#f1f5f9', r: 16 },
            { label: 'H', x: -58, y: 34, color: '#f1f5f9', r: 16 },
            { label: 'H', x: 58, y: 34, color: '#f1f5f9', r: 16 },
            { label: 'H', x: 24, y: -18, color: '#cbd5e1', r: 15 },
          ],
        },
        NaCl: {
          name: 'Sodium Chloride (Na⁺Cl⁻)',
          bondType: 'Ionic Crystal Bond',
          geometry: 'Cubic Lattice',
          angle: '90°',
          dipole: 'Full Charge Transfer',
          deltaEN: 2.23,
          atoms: [
            { label: 'Na⁺', x: -45, y: 0, color: '#a855f7', r: 24 },
            { label: 'Cl⁻', x: 45, y: 0, color: '#10b981', r: 32 },
          ],
        },
      };
      const mol = models[pair] || models.H2O;
      const data = [
        { type: 'Nonpolar', deltaEN: 0.35 },
        { type: 'Polar Cov.', deltaEN: mol.deltaEN },
        { type: 'Ionic Threshold', deltaEN: 1.7 },
        { type: 'NaCl', deltaEN: 2.23 },
      ];

      return {
        readouts: [
          { label: 'Molecule', value: mol.name, accent: 'sky' },
          { label: 'Bond Class', value: mol.bondType, accent: 'emerald' },
          { label: 'VSEPR Geometry', value: `${mol.geometry} (${mol.angle})`, accent: 'indigo' },
          { label: 'ΔEN / Dipole', value: `${mol.deltaEN} · ${mol.dipole}`, accent: 'amber' },
        ],
        charts: [
          {
            id: 'bond-en',
            title: 'Electronegativity Difference ΔEN vs Ionic Cutoff (1.7)',
            xKey: 'type',
            xLabel: 'Bond Comparison',
            lines: [{ key: 'deltaEN', label: 'ΔEN', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { pair, mol, t },
        statusSummary: `${mol.name}: ${mol.geometry} geometry at ${mol.angle} (${mol.bondType}).`,
      };
    }

    case 'chemical-reactions': {
      const rxn = String(params.reaction ?? 'combustion');
      const progressPct = Number(params.progress ?? Math.round(((t * 18) % 110)));
      const clampedProg = Math.min(100, Math.max(0, progressPct));
      const reactions: Record<string, { eq: string; deltaH: number; ea: number; summary: string }> = {
        combustion: { eq: 'CH₄ + 2O₂ → CO₂ + 2H₂O', deltaH: -890, ea: 150, summary: 'Strongly exothermic combustion releasing 890 kJ/mol.' },
        synthesis: { eq: 'N₂ + 3H₂ ⇌ 2NH₃', deltaH: -92, ea: 230, summary: 'Haber-Bosch exothermic ammonia synthesis (catalyzed).' },
        endothermic: { eq: 'CaCO₃ → CaO + CO₂', deltaH: 178, ea: 290, summary: 'Thermal decomposition requiring continuous heat input.' },
      };
      const meta = reactions[rxn] || reactions.combustion;
      const data = Array.from({ length: 21 }, (_, idx) => {
        const coord = idx * 5;
        const x = coord / 100;
        const barrier = Math.exp(-Math.pow((x - 0.45) / 0.14, 2)) * meta.ea;
        const baseline = x < 0.45 ? 0 : meta.deltaH * Math.min(1, (x - 0.45) / 0.35);
        return { progress: coord, enthalpyKj: Number((baseline + barrier).toFixed(1)) };
      });

      return {
        readouts: [
          { label: 'Reaction', value: meta.eq, accent: 'sky' },
          { label: 'ΔH', value: `${meta.deltaH}`, unit: 'kJ/mol', accent: meta.deltaH < 0 ? 'rose' : 'indigo' },
          { label: 'Activation E_a', value: `${meta.ea}`, unit: 'kJ/mol', accent: 'amber' },
          { label: 'Yield Progress', value: `${clampedProg}`, unit: '%', accent: 'emerald' },
        ],
        charts: [
          {
            id: 'reaction-coordinate',
            title: 'Reaction Coordinate Enthalpy Profile (kJ/mol)',
            xKey: 'progress',
            xLabel: 'Reaction Coordinate (%)',
            lines: [{ key: 'enthalpyKj', label: 'Potential Energy (kJ/mol)', color: '#f59e0b' }],
            data,
          },
        ],
        visualState: { rxn, meta, clampedProg, t },
        statusSummary: `${meta.eq} — ${meta.summary}`,
      };
    }

    case 'balancing-equations': {
      const preset = String(params.equationId ?? 'water');
      const a = Math.max(1, Math.round(Number(params.coeffA ?? 2)));
      const b = Math.max(1, Math.round(Number(params.coeffB ?? 1)));
      const c = Math.max(1, Math.round(Number(params.coeffC ?? 2)));
      const eqSpecs: Record<string, { label: string; elements: string[]; lhs: (a: number, b: number) => number[]; rhs: (c: number) => number[]; equationText: (a: number, b: number, c: number) => string }> = {
        water: {
          label: 'Hydrogen Combustion',
          elements: ['H', 'O'],
          lhs: (ca, cb) => [ca * 2, cb * 2],
          rhs: (cc) => [cc * 2, cc * 1],
          equationText: (ca, cb, cc) => `${ca} H₂ + ${cb} O₂ → ${cc} H₂O`,
        },
        ammonia: {
          label: 'Ammonia Synthesis',
          elements: ['N', 'H'],
          lhs: (ca, cb) => [ca * 2, cb * 2],
          rhs: (cc) => [cc * 1, cc * 3],
          equationText: (ca, cb, cc) => `${ca} N₂ + ${cb} H₂ → ${cc} NH₃`,
        },
        rust: {
          label: 'Iron Oxidation',
          elements: ['Fe', 'O'],
          lhs: (ca, cb) => [ca * 1, cb * 2],
          rhs: (cc) => [cc * 2, cc * 3],
          equationText: (ca, cb, cc) => `${ca} Fe + ${cb} O₂ → ${cc} Fe₂O₃`,
        },
      };
      const spec = eqSpecs[preset] || eqSpecs.water;
      const leftCounts = spec.lhs(a, b);
      const rightCounts = spec.rhs(c);
      const isBalanced = spec.elements.every((_, idx) => leftCounts[idx] === rightCounts[idx]);

      const data = spec.elements.map((el, idx) => ({
        atom: el,
        Reactants: leftCounts[idx],
        Products: rightCounts[idx],
      }));

      return {
        readouts: [
          { label: 'Equation', value: spec.equationText(a, b, c), accent: 'sky' },
          { label: 'Balance Status', value: isBalanced ? 'BALANCED ✓' : 'Unbalanced ✕', accent: isBalanced ? 'emerald' : 'rose' },
          { label: `${spec.elements[0]} Atoms`, value: `${leftCounts[0]} vs ${rightCounts[0]}`, accent: leftCounts[0] === rightCounts[0] ? 'emerald' : 'amber' },
          { label: `${spec.elements[1]} Atoms`, value: `${leftCounts[1]} vs ${rightCounts[1]}`, accent: leftCounts[1] === rightCounts[1] ? 'emerald' : 'amber' },
        ],
        charts: [
          {
            id: 'atom-balance',
            title: 'Atom Conservation Check (Reactants vs Products)',
            xKey: 'atom',
            xLabel: 'Element',
            lines: [
              { key: 'Reactants', label: 'LHS Reactants', color: '#38bdf8' },
              { key: 'Products', label: 'RHS Products', color: '#10b981' },
            ],
            data,
          },
        ],
        visualState: { a, b, c, eqText: spec.equationText(a, b, c), elements: spec.elements, leftCounts, rightCounts, isBalanced },
        statusSummary: isBalanced
          ? `Stoichiometry verified: ${spec.equationText(a, b, c)}.`
          : `Adjust coefficients a, b, c until LHS atoms match RHS atoms.`,
      };
    }

    case 'acids-bases-ph': {
      const acidMolar = Math.max(0.01, Number(params.acidMolarity ?? 0.1));
      const baseVolMl = Math.max(0, Math.min(60, Number(params.baseAddedMl ?? 25)));
      const acidVolMl = 25;
      const baseMolar = 0.1;
      const molesAcid = acidMolar * (acidVolMl / 1000);
      const molesBase = baseMolar * (baseVolMl / 1000);
      const totalVolL = (acidVolMl + baseVolMl) / 1000;
      const diff = molesAcid - molesBase;
      let ph = 7.0;
      if (Math.abs(diff) < 1e-6) {
        ph = 7.0;
      } else if (diff > 0) {
        ph = -Math.log10(diff / totalVolL);
      } else {
        const poh = -Math.log10((-diff) / totalVolL);
        ph = 14 - poh;
      }
      ph = Math.max(0, Math.min(14, ph));

      const data = Array.from({ length: 31 }, (_, idx) => {
        const vb = idx * 2;
        const mb = baseMolar * (vb / 1000);
        const tv = (acidVolMl + vb) / 1000;
        const d = molesAcid - mb;
        let curvePh = 7;
        if (Math.abs(d) > 1e-5) {
          curvePh = d > 0 ? -Math.log10(d / tv) : 14 + Math.log10((-d) / tv);
        }
        return { baseMl: vb, pH: Number(Math.max(0, Math.min(14, curvePh)).toFixed(2)) };
      });

      return {
        readouts: [
          { label: 'Solution pH', value: ph.toFixed(2), accent: ph < 6.5 ? 'rose' : ph > 7.5 ? 'indigo' : 'emerald' },
          { label: 'pOH', value: (14 - ph).toFixed(2), accent: 'amber' },
          { label: '[H⁺] Conc.', value: Math.pow(10, -ph).toExponential(1), unit: 'M', accent: 'sky' },
          { label: 'Nature', value: ph < 6.8 ? 'Acidic' : ph > 7.2 ? 'Basic' : 'Neutral', accent: 'violet' },
        ],
        charts: [
          {
            id: 'titration',
            title: 'Strong Acid – Strong Base Titration Curve (pH vs mL NaOH)',
            xKey: 'baseMl',
            xLabel: 'Added 0.1M NaOH (mL)',
            lines: [{ key: 'pH', label: 'Solution pH', color: '#10b981' }],
            data,
          },
        ],
        visualState: { ph, acidMolar, baseVolMl, t },
        statusSummary: `Titration: 25 mL of ${acidMolar}M HCl + ${baseVolMl} mL 0.1M NaOH → pH = ${ph.toFixed(2)}.`,
      };
    }

    case 'gas-laws': {
      const moles = Math.max(0.2, Number(params.moles ?? 1.5));
      const tempK = Math.max(150, Number(params.temperatureK ?? 300));
      const volumeL = Math.max(2, Number(params.volumeL ?? 20));
      const R = 0.08206; // L·atm/(mol·K)
      const pressureAtm = (moles * R * tempK) / volumeL;
      const rmsSpeedFactor = Math.sqrt(tempK / 300);

      const data = [5, 10, 15, 20, 25, 30, 35, 40].map((v) => ({
        volumeL: v,
        pressureAtm: Number(((moles * R * tempK) / v).toFixed(2)),
      }));

      return {
        readouts: [
          { label: 'Pressure P', value: pressureAtm.toFixed(2), unit: 'atm', accent: 'rose' },
          { label: 'Volume V', value: volumeL.toFixed(1), unit: 'L', accent: 'sky' },
          { label: 'Temp T', value: `${tempK}`, unit: 'K', accent: 'amber' },
          { label: 'n · R · T', value: (moles * R * tempK).toFixed(1), unit: 'L·atm', accent: 'emerald' },
        ],
        charts: [
          {
            id: 'boyle-curve',
            title: `Boyle's Law Isotherm at T = ${tempK} K (P = nRT / V)`,
            xKey: 'volumeL',
            xLabel: 'Volume V (L)',
            lines: [{ key: 'pressureAtm', label: 'Pressure (atm)', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { moles, tempK, volumeL, pressureAtm, rmsSpeedFactor, t },
        statusSummary: `Ideal Gas PV = nRT: (${pressureAtm.toFixed(2)} atm)(${volumeL} L) = ${(moles * R * tempK).toFixed(1)} L·atm.`,
      };
    }

    case 'reaction-rates': {
      const tempK = Math.max(250, Number(params.temperatureK ?? 320));
      const concM = Math.max(0.2, Number(params.concentration ?? 1.5));
      const catalyst = Boolean(params.catalyst ?? false);
      const eaKj = catalyst ? 32 : 52;
      const A = 1e6;
      const kRate = A * Math.exp((-eaKj * 1000) / (8.314 * tempK));
      const initialRate = kRate * concM * concM;

      const data = [260, 280, 300, 320, 340, 360, 380, 400].map((tk) => ({
        tempK: tk,
        rateWithCat: Number((concM * concM * 1e6 * Math.exp((-32000) / (8.314 * tk))).toFixed(2)),
        rateUncat: Number((concM * concM * 1e6 * Math.exp((-52000) / (8.314 * tk))).toFixed(2)),
      }));

      return {
        readouts: [
          { label: 'Reaction Rate', value: initialRate.toFixed(2), unit: 'M/s', accent: 'emerald' },
          { label: 'Rate Constant k', value: kRate.toFixed(3), unit: 'M⁻¹s⁻¹', accent: 'sky' },
          { label: 'Activation E_a', value: `${eaKj}`, unit: 'kJ/mol', accent: catalyst ? 'emerald' : 'amber' },
          { label: 'Catalyst', value: catalyst ? 'Active (Lower Ea)' : 'None', accent: 'indigo' },
        ],
        charts: [
          {
            id: 'arrhenius',
            title: 'Arrhenius Kinetics: Catalyzed vs Uncatalyzed Rate',
            xKey: 'tempK',
            xLabel: 'Temperature (K)',
            lines: [
              { key: 'rateWithCat', label: 'With Catalyst (Ea=32)', color: '#10b981' },
              { key: 'rateUncat', label: 'Uncatalyzed (Ea=52)', color: '#f59e0b' },
            ],
            data,
          },
        ],
        visualState: { tempK, concM, catalyst, kRate, initialRate, t },
        statusSummary: `k = A·exp(-Ea/RT) → Rate = ${initialRate.toFixed(2)} M/s at ${tempK} K.`,
      };
    }

    case 'states-of-matter':
    default: {
      const tempC = Number(params.temperatureC ?? 25);
      const pressureAtm = Number(params.pressureAtm ?? 1);
      const boilingC = 100 + (pressureAtm - 1) * 28;
      const phase = tempC <= 0 ? 'Solid (Crystalline Ice)' : tempC < boilingC ? 'Liquid Water' : 'Gas (Steam Vapor)';
      const kineticScale = Math.max(0.15, (tempC + 273) / 373);

      const data = [-40, -20, 0, 25, 50, 75, 100, 125, 150].map((tc) => ({
        tempC: tc,
        entropyRel: Number((tc <= 0 ? 20 + (tc + 40) * 0.2 : tc < boilingC ? 45 + tc * 0.35 : 95 + (tc - boilingC) * 0.25).toFixed(1)),
      }));

      return {
        readouts: [
          { label: 'Matter Phase', value: phase, accent: tempC <= 0 ? 'sky' : tempC < boilingC ? 'emerald' : 'rose' },
          { label: 'Temperature', value: `${tempC}`, unit: '°C', accent: 'amber' },
          { label: 'Boiling Point', value: boilingC.toFixed(1), unit: '°C', accent: 'indigo' },
          { label: 'Avg Molecular KE', value: (1.5 * 8.314 * (tempC + 273) / 1000).toFixed(2), unit: 'kJ/mol', accent: 'violet' },
        ],
        charts: [
          {
            id: 'phase-entropy',
            title: 'Thermal Energy & Disorder Across Solid → Liquid → Gas',
            xKey: 'tempC',
            xLabel: 'Temperature (°C)',
            lines: [{ key: 'entropyRel', label: 'Relative Molecular Disorder', color: '#38bdf8' }],
            data,
          },
        ],
        visualState: { tempC, pressureAtm, phase, kineticScale, boilingC, t },
        statusSummary: `${phase} at ${tempC} °C and ${pressureAtm} atm.`,
      };
    }
  }
}

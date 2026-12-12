/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra MindWorld — Curriculum Knowledge Universe & Mind-Map Reuse Engine
 * "MindWorld — Explore How Knowledge Connects."
 *
 * - Verified school curriculum concepts across Mathematics, Biology, Chemistry,
 *   Physics, Astronomy, Geography & Earth Science, and History
 * - 12 distinct node categories & 7 visual relationship types
 * - Direct verified links to existing VYTRON HoloLab modules & Simulation Sandbox IDs
 * - Bidirectional reuse bridge with existing Whiteboard MindMapStructure
 */

import type { MindMapStructure } from './whiteboardMindMapLayout';
import type { ShapeObj } from '../components/Whiteboard2';

export type MindWorldNodeCategory =
  | 'subject'
  | 'chapter'
  | 'topic'
  | 'subtopic'
  | 'concept'
  | 'formula'
  | 'definition'
  | 'historical_event'
  | 'related_concept'
  | 'prerequisite'
  | 'resource'
  | 'assessment';

export type MindWorldRelationType =
  | 'prerequisite_of'
  | 'depends_on'
  | 'related_to'
  | 'part_of'
  | 'example_of'
  | 'applied_in'
  | 'leads_to';

export interface MindWorldNode {
  id: string;
  title: string;
  subject: string;
  chapter: string;
  category: MindWorldNodeCategory;
  x: number;
  y: number;
  explanation: string;
  definitions: Array<{ term: string; meaning: string }>;
  formulas?: string[];
  holoLabModuleId?: string;
  simulationId?: string;
  studyHubTab?: 'flashcards' | 'tasks' | 'planner';
  verifiedCurriculum: boolean;
}

export interface MindWorldEdge {
  id: string;
  from: string;
  to: string;
  type: MindWorldRelationType;
  label?: string;
  aiSuggested?: boolean;
}

export const RELATION_META: Record<
  MindWorldRelationType,
  { label: string; color: string; dashed?: boolean; arrow: boolean }
> = {
  prerequisite_of: { label: 'Prerequisite of', color: '#f59e0b', dashed: true, arrow: true },
  depends_on: { label: 'Depends on', color: '#fb7185', dashed: true, arrow: true },
  related_to: { label: 'Related to', color: '#38bdf8', dashed: false, arrow: false },
  part_of: { label: 'Part of', color: '#818cf8', dashed: false, arrow: true },
  example_of: { label: 'Example of', color: '#34d399', dashed: false, arrow: true },
  applied_in: { label: 'Applied in', color: '#22d3ee', dashed: false, arrow: true },
  leads_to: { label: 'Leads to', color: '#a78bfa', dashed: false, arrow: true },
};

export const NODE_CATEGORY_STYLE: Record<
  MindWorldNodeCategory,
  { label: string; shape: 'circle' | 'rounded' | 'hexagon' | 'diamond' | 'octagon'; color: string; bg: string }
> = {
  subject: { label: 'Subject', shape: 'circle', color: '#38bdf8', bg: '#0c2742' },
  chapter: { label: 'Chapter', shape: 'rounded', color: '#6366f1', bg: '#1a1e47' },
  topic: { label: 'Topic', shape: 'rounded', color: '#0ea5e9', bg: '#0e293d' },
  subtopic: { label: 'Subtopic', shape: 'rounded', color: '#14b8a6', bg: '#0d2b2b' },
  concept: { label: 'Concept', shape: 'circle', color: '#10b981', bg: '#0b2d22' },
  formula: { label: 'Formula', shape: 'hexagon', color: '#f59e0b', bg: '#30220b' },
  definition: { label: 'Definition', shape: 'octagon', color: '#22d3ee', bg: '#0a2933' },
  historical_event: { label: 'Historical Event', shape: 'diamond', color: '#f97316', bg: '#331c0d' },
  related_concept: { label: 'Related Concept', shape: 'circle', color: '#a78bfa', bg: '#22183d' },
  prerequisite: { label: 'Prerequisite', shape: 'hexagon', color: '#fb7185', bg: '#33121c' },
  resource: { label: 'Learning Resource', shape: 'octagon', color: '#34d399', bg: '#0b2a1f' },
  assessment: { label: 'Assessment', shape: 'diamond', color: '#eab308', bg: '#2e2508' },
};

export const MINDWORLD_SUBJECTS = [
  'All Subjects',
  'Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Astronomy',
  'Geography & Earth Science',
  'History',
] as const;

export const MINDWORLD_NODES: MindWorldNode[] = [
  // MATHEMATICS — Arithmetic -> Fractions -> Variables -> Algebraic Expressions -> Equations -> Graphs
  {
    id: 'math-subject',
    title: 'Mathematics',
    subject: 'Mathematics',
    chapter: 'Core Curriculum',
    category: 'subject',
    x: 150,
    y: 240,
    explanation: 'The quantitative foundation of pattern, number, structure, change, and spatial reasoning.',
    definitions: [{ term: 'Deductive Reasoning', meaning: 'Deriving valid conclusions step-by-step from established axioms and rules.' }],
    studyHubTab: 'flashcards',
    verifiedCurriculum: true,
  },
  {
    id: 'math-arithmetic',
    title: 'Arithmetic',
    subject: 'Mathematics',
    chapter: 'Number Systems',
    category: 'prerequisite',
    x: 330,
    y: 120,
    explanation: 'Operations on integers and rational numbers (addition, subtraction, multiplication, division, and order of operations).',
    definitions: [{ term: 'Order of Operations', meaning: 'Standard precedence (brackets, exponents, multiplication/division, addition/subtraction) ensuring unambiguous evaluation.' }],
    formulas: ['a(b + c) = ab + ac'],
    verifiedCurriculum: true,
  },
  {
    id: 'math-fractions',
    title: 'Fractions & Ratios',
    subject: 'Mathematics',
    chapter: 'Number Systems',
    category: 'prerequisite',
    x: 520,
    y: 120,
    explanation: 'Part-to-whole rational quantities, equivalent fractions, common denominators, and proportional reasoning.',
    definitions: [{ term: 'Rational Number', meaning: 'Any number expressible as p/q where p and q are integers and q ≠ 0.' }],
    formulas: ['a/b + c/d = (ad + bc) / bd'],
    holoLabModuleId: 'math-platonic-solids',
    verifiedCurriculum: true,
  },
  {
    id: 'math-variables',
    title: 'Variables',
    subject: 'Mathematics',
    chapter: 'Algebraic Foundations',
    category: 'concept',
    x: 710,
    y: 120,
    explanation: 'Symbolic placeholders representing unknown or varying numerical values within formulas and equations.',
    definitions: [{ term: 'Variable', meaning: 'A symbol such as x or y standing for an unspecified element from a domain of numbers.' }],
    verifiedCurriculum: true,
  },
  {
    id: 'math-expressions',
    title: 'Algebraic Expressions',
    subject: 'Mathematics',
    chapter: 'Algebraic Foundations',
    category: 'topic',
    x: 710,
    y: 260,
    explanation: 'Combinations of constants, variables, and arithmetic operators simplified by combining like terms and factoring.',
    definitions: [{ term: 'Like Terms', meaning: 'Terms sharing identical variable parts raised to identical powers.' }],
    formulas: ['(a + b)² = a² + 2ab + b²', 'a² - b² = (a - b)(a + b)'],
    verifiedCurriculum: true,
  },
  {
    id: 'math-equations',
    title: 'Linear & Quadratic Equations',
    subject: 'Mathematics',
    chapter: 'Algebraic Foundations',
    category: 'formula',
    x: 520,
    y: 260,
    explanation: 'Statements of equality solved by applying balanced inverse operations or the quadratic formula.',
    definitions: [{ term: 'Root / Solution', meaning: 'A value of the variable that makes both sides of an equation equal.' }],
    formulas: ['ax + b = 0  ⇒  x = -b / a', 'x = (-b ± √(b² - 4ac)) / 2a'],
    holoLabModuleId: 'math-surface-calculus',
    verifiedCurriculum: true,
  },
  {
    id: 'math-graphs',
    title: 'Coordinate Graphs & Vectors',
    subject: 'Mathematics',
    chapter: 'Geometry & Spatial Reasoning',
    category: 'topic',
    x: 330,
    y: 260,
    explanation: 'Visual representation of algebraic functions, slopes, intercepts, and spatial vectors on Cartesian axes.',
    definitions: [{ term: 'Slope (m)', meaning: 'Constant rate of vertical change per unit horizontal change along a line.' }],
    formulas: ['y = mx + c', 'd = √((x₂ - x₁)² + (y₂ - y₁)²)'],
    holoLabModuleId: 'math-3d-vectors',
    verifiedCurriculum: true,
  },

  // BIOLOGY
  {
    id: 'bio-subject',
    title: 'Biology',
    subject: 'Biology',
    chapter: 'Life Sciences',
    category: 'subject',
    x: 150,
    y: 470,
    explanation: 'The study of living organisms, cellular architecture, physiology, genetics, and ecological systems.',
    definitions: [{ term: 'Homeostasis', meaning: 'Maintenance of stable internal physical and chemical conditions in living systems.' }],
    verifiedCurriculum: true,
  },
  {
    id: 'bio-cell',
    title: 'Eukaryotic Cell Structure',
    subject: 'Biology',
    chapter: 'Cellular Biology',
    category: 'chapter',
    x: 350,
    y: 420,
    explanation: 'Membrane-bound organelles including nucleus, mitochondria, endoplasmic reticulum, Golgi apparatus, and chloroplasts.',
    definitions: [{ term: 'Organelle', meaning: 'A specialized cellular compartment performing a distinct metabolic or structural task.' }],
    holoLabModuleId: 'bio-eukaryotic-cell',
    verifiedCurriculum: true,
  },
  {
    id: 'bio-dna',
    title: 'DNA Double Helix & Genetics',
    subject: 'Biology',
    chapter: 'Molecular Genetics',
    category: 'concept',
    x: 560,
    y: 420,
    explanation: 'Complementary base pairing (A-T, G-C) encoding genetic information replicated and transcribed from the cell nucleus.',
    definitions: [{ term: 'Base Pair', meaning: 'Hydrogen-bonded purine-pyrimidine nucleotide pair stabilizing the double helix.' }],
    holoLabModuleId: 'bio-dna-replication',
    verifiedCurriculum: true,
  },
  {
    id: 'bio-circulatory',
    title: 'Human Heart & Circulatory System',
    subject: 'Biology',
    chapter: 'Human Physiology',
    category: 'topic',
    x: 350,
    y: 550,
    explanation: 'Double circulation through four cardiac chambers transporting oxygen, nutrients, and carbon dioxide.',
    definitions: [{ term: 'Double Circulation', meaning: 'Separation of pulmonary (lung) and systemic (body) blood loops through the heart.' }],
    holoLabModuleId: 'bio-human-heart',
    simulationId: 'human-heart',
    verifiedCurriculum: true,
  },
  {
    id: 'bio-plant-transport',
    title: 'Plant Xylem & Phloem Transport',
    subject: 'Biology',
    chapter: 'Plant Physiology',
    category: 'topic',
    x: 560,
    y: 550,
    explanation: 'Water and mineral ascent via transpiration pull in xylem paired with sucrose translocation in phloem.',
    definitions: [{ term: 'Transpiration Pull', meaning: 'Negative pressure generated by water evaporation from leaf stomata drawing water upward.' }],
    holoLabModuleId: 'bio-plant-vascular',
    verifiedCurriculum: true,
  },

  // CHEMISTRY
  {
    id: 'chem-subject',
    title: 'Chemistry',
    subject: 'Chemistry',
    chapter: 'Matter & Bonding',
    category: 'subject',
    x: 920,
    y: 220,
    explanation: 'Composition, atomic structure, bonding geometry, energetics, and chemical transformations of matter.',
    definitions: [{ term: 'Valence Electrons', meaning: 'Outermost shell electrons that govern chemical reactivity and bond formation.' }],
    verifiedCurriculum: true,
  },
  {
    id: 'chem-atoms',
    title: 'Atomic Orbitals & Valence Shell',
    subject: 'Chemistry',
    chapter: 'Atomic Structure',
    category: 'prerequisite',
    x: 1110,
    y: 130,
    explanation: 'Quantum probability regions (s, p, d orbitals) describing electron distribution around an atomic nucleus.',
    definitions: [{ term: 'Atomic Orbital', meaning: 'A mathematical wave function describing the region of highest probability for finding an electron.' }],
    holoLabModuleId: 'chem-atomic-orbitals',
    verifiedCurriculum: true,
  },
  {
    id: 'chem-bonding',
    title: 'VSEPR Molecular Geometry',
    subject: 'Chemistry',
    chapter: 'Chemical Bonding',
    category: 'topic',
    x: 1110,
    y: 270,
    explanation: 'Three-dimensional molecular shapes determined by repulsion between bonding and lone electron pairs.',
    definitions: [{ term: 'VSEPR Theory', meaning: 'Valence Shell Electron Pair Repulsion model predicting bond angles from electron-domain geometry.' }],
    formulas: ['CH₄: 109.5° (Tetrahedral)', 'H₂O: 104.5° (Bent)', 'CO₂: 180° (Linear)'],
    holoLabModuleId: 'chem-vsepr-molecules',
    verifiedCurriculum: true,
  },
  {
    id: 'chem-galvanic',
    title: 'Electrochemistry & Galvanic Cells',
    subject: 'Chemistry',
    chapter: 'Redox Reactions',
    category: 'concept',
    x: 920,
    y: 360,
    explanation: 'Spontaneous oxidation-reduction reactions converting chemical potential energy into electrical current.',
    definitions: [{ term: 'Salt Bridge', meaning: 'Ion-conducting link maintaining electrical neutrality across half-cells.' }],
    formulas: ['E°cell = E°cathode - E°anode'],
    holoLabModuleId: 'chem-electrochemical-cell',
    verifiedCurriculum: true,
  },

  // PHYSICS
  {
    id: 'phys-subject',
    title: 'Physics',
    subject: 'Physics',
    chapter: 'Forces, Energy & Fields',
    category: 'subject',
    x: 920,
    y: 520,
    explanation: 'Fundamental laws governing motion, force, electromagnetism, waves, optics, and gravitational systems.',
    definitions: [{ term: 'Conservation of Energy', meaning: 'Total energy in an isolated system remains constant across transformations.' }],
    verifiedCurriculum: true,
  },
  {
    id: 'phys-newtons-laws',
    title: "Newton's Laws & Mechanics",
    subject: 'Physics',
    chapter: 'Classical Mechanics',
    category: 'formula',
    x: 1110,
    y: 440,
    explanation: 'Inertia, net force acceleration (F = ma), and action-reaction pairs governing everyday and orbital motion.',
    definitions: [{ term: 'Net Force', meaning: 'Vector sum of all external forces acting on an object.' }],
    formulas: ['F = m · a', 'p = m · v', 'v² = u² + 2as'],
    simulationId: 'newtons-laws',
    verifiedCurriculum: true,
  },
  {
    id: 'phys-circuits',
    title: "Electric Circuits & Ohm's Law",
    subject: 'Physics',
    chapter: 'Electricity & Magnetism',
    category: 'formula',
    x: 1110,
    y: 575,
    explanation: 'Relationship between potential difference, current, resistance, and power in series and parallel networks.',
    definitions: [{ term: 'Resistance (Ω)', meaning: 'Opposition of a conductor to electric current flow.' }],
    formulas: ['V = I · R', 'P = V · I = I²R'],
    holoLabModuleId: 'phys-dc-circuit',
    simulationId: 'electric-circuits',
    verifiedCurriculum: true,
  },
  {
    id: 'phys-waves',
    title: 'Wave Interference & Optics',
    subject: 'Physics',
    chapter: 'Waves & Light',
    category: 'topic',
    x: 920,
    y: 660,
    explanation: 'Superposition, wavelength, frequency, reflection, and refraction across mechanical and electromagnetic waves.',
    definitions: [{ term: 'Superposition', meaning: 'Net displacement equals the vector sum of overlapping wave displacements.' }],
    formulas: ['v = f · λ', 'n₁ sin(θ₁) = n₂ sin(θ₂)'],
    holoLabModuleId: 'phys-wave-interference',
    simulationId: 'wave-propagation',
    verifiedCurriculum: true,
  },

  // ASTRONOMY & EARTH SCIENCE
  {
    id: 'astro-solar-system',
    title: 'Solar System & Orbital Mechanics',
    subject: 'Astronomy',
    chapter: 'Planetary Systems',
    category: 'topic',
    x: 1320,
    y: 440,
    explanation: 'Elliptical planetary orbits governed by solar gravitation and conservation of angular momentum.',
    definitions: [{ term: 'Orbital Period', meaning: 'Time required for a body to complete one full revolution around its primary star.' }],
    formulas: ['F = G · (m₁m₂) / r²'],
    holoLabModuleId: 'astro-solar-system',
    verifiedCurriculum: true,
  },
  {
    id: 'earth-tectonics',
    title: 'Earth Layers & Plate Tectonics',
    subject: 'Geography & Earth Science',
    chapter: 'Dynamic Earth',
    category: 'topic',
    x: 1320,
    y: 590,
    explanation: 'Lithospheric plate movement driven by mantle convection creating volcanoes, trenches, and mountain belts.',
    definitions: [{ term: 'Subduction Zone', meaning: 'Convergent boundary where a denser oceanic plate sinks beneath an adjacent plate.' }],
    holoLabModuleId: 'earth-volcano-plates',
    verifiedCurriculum: true,
  },

  // HISTORY
  {
    id: 'hist-industrial-rev',
    title: 'Industrial Revolution',
    subject: 'History',
    chapter: 'Modern World Transitions',
    category: 'historical_event',
    x: 150,
    y: 670,
    explanation: 'Shift from agrarian hand-production to mechanized steam power, urban factories, and global rail/maritime trade (c. 1760–1840).',
    definitions: [{ term: 'Mechanization', meaning: 'Replacement of manual labor with water- or steam-driven machinery in textile and iron industries.' }],
    verifiedCurriculum: true,
  },
  {
    id: 'hist-scientific-method',
    title: 'Scientific Revolution & Civic Institutions',
    subject: 'History',
    chapter: 'Enlightenment & Modernity',
    category: 'historical_event',
    x: 410,
    y: 670,
    explanation: 'Emergence of empirical experimentation, constitutional governance, and modern public education systems.',
    definitions: [{ term: 'Empiricism', meaning: 'Building knowledge through repeatable observation and experimental verification.' }],
    verifiedCurriculum: true,
  },
];

export const MINDWORLD_EDGES: MindWorldEdge[] = [
  // Mathematics curriculum chain
  { id: 'e-m1', from: 'math-subject', to: 'math-arithmetic', type: 'part_of' },
  { id: 'e-m2', from: 'math-arithmetic', to: 'math-fractions', type: 'prerequisite_of' },
  { id: 'e-m3', from: 'math-fractions', to: 'math-variables', type: 'prerequisite_of' },
  { id: 'e-m4', from: 'math-variables', to: 'math-expressions', type: 'leads_to' },
  { id: 'e-m5', from: 'math-expressions', to: 'math-equations', type: 'prerequisite_of' },
  { id: 'e-m6', from: 'math-equations', to: 'math-graphs', type: 'leads_to' },
  { id: 'e-m7', from: 'math-graphs', to: 'phys-newtons-laws', type: 'applied_in' },
  { id: 'e-m8', from: 'math-equations', to: 'phys-circuits', type: 'applied_in' },

  // Biology
  { id: 'e-b1', from: 'bio-subject', to: 'bio-cell', type: 'part_of' },
  { id: 'e-b2', from: 'bio-cell', to: 'bio-dna', type: 'prerequisite_of' },
  { id: 'e-b3', from: 'bio-cell', to: 'bio-circulatory', type: 'prerequisite_of' },
  { id: 'e-b4', from: 'bio-cell', to: 'bio-plant-transport', type: 'prerequisite_of' },
  { id: 'e-b5', from: 'chem-bonding', to: 'bio-dna', type: 'applied_in' },

  // Chemistry
  { id: 'e-c1', from: 'chem-subject', to: 'chem-atoms', type: 'part_of' },
  { id: 'e-c2', from: 'chem-atoms', to: 'chem-bonding', type: 'prerequisite_of' },
  { id: 'e-c3', from: 'chem-atoms', to: 'chem-galvanic', type: 'prerequisite_of' },
  { id: 'e-c4', from: 'chem-galvanic', to: 'phys-circuits', type: 'related_to' },

  // Physics, Astronomy, Earth
  { id: 'e-p1', from: 'phys-subject', to: 'phys-newtons-laws', type: 'part_of' },
  { id: 'e-p2', from: 'phys-subject', to: 'phys-circuits', type: 'part_of' },
  { id: 'e-p3', from: 'phys-subject', to: 'phys-waves', type: 'part_of' },
  { id: 'e-p4', from: 'phys-newtons-laws', to: 'astro-solar-system', type: 'applied_in' },
  { id: 'e-p5', from: 'phys-newtons-laws', to: 'earth-tectonics', type: 'related_to' },

  // History cross-links
  { id: 'e-h1', from: 'hist-scientific-method', to: 'hist-industrial-rev', type: 'leads_to' },
  { id: 'e-h2', from: 'hist-scientific-method', to: 'phys-newtons-laws', type: 'related_to' },
];

/**
 * Shortest-path BFS between two concepts (undirected traversal so students can trace any connection path).
 */
export function findConceptConnectionPath(
  startId: string,
  targetId: string,
  edges: MindWorldEdge[]
): { nodeIds: string[]; edgeIds: string[] } | null {
  if (!startId || !targetId || startId === targetId) return null;
  const adj = new Map<string, Array<{ next: string; edgeId: string }>>();
  for (const e of edges) {
    if (!adj.has(e.from)) adj.set(e.from, []);
    if (!adj.has(e.to)) adj.set(e.to, []);
    adj.get(e.from)!.push({ next: e.to, edgeId: e.id });
    adj.get(e.to)!.push({ next: e.from, edgeId: e.id });
  }

  const queue: Array<{ node: string; pathNodes: string[]; pathEdges: string[] }> = [
    { node: startId, pathNodes: [startId], pathEdges: [] },
  ];
  const visited = new Set<string>([startId]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const neighbor of adj.get(cur.node) || []) {
      if (visited.has(neighbor.next)) continue;
      const nextNodes = [...cur.pathNodes, neighbor.next];
      const nextEdges = [...cur.pathEdges, neighbor.edgeId];
      if (neighbor.next === targetId) {
        return { nodeIds: nextNodes, edgeIds: nextEdges };
      }
      visited.add(neighbor.next);
      queue.push({ node: neighbor.next, pathNodes: nextNodes, pathEdges: nextEdges });
    }
  }
  return null;
}

/**
 * Converts an existing Whiteboard MindMap (ShapeObj[] with mindMapMeta) into MindWorld nodes & edges,
 * preserving existing mind-map data without duplicating the whiteboard mind-map engine.
 */
export function importWhiteboardMindMapToMindWorld(
  shapes: ShapeObj[],
  fallbackSubject = 'General Studies'
): { nodes: MindWorldNode[]; edges: MindWorldEdge[]; title: string } | null {
  const mmNodes = shapes.filter((s) => (s as any).mindMapMeta?.role === 'node');
  if (mmNodes.length === 0) return null;

  const center = mmNodes.find((s) => (s as any).mindMapMeta?.parentId == null) || mmNodes[0];
  const centerTitle = String((center as any).mindMapMeta?.title || center.text || 'Imported Mind Map').replace(/\n/g, ' ');

  const minX = Math.min(...mmNodes.map((n) => n.x));
  const minY = Math.min(...mmNodes.map((n) => n.y));

  const nodes: MindWorldNode[] = mmNodes.map((s) => {
    const meta = (s as any).mindMapMeta;
    const nodeId = `wb_${meta.mapId}_${meta.nodeId || s.id}`;
    const level = Number(meta.level || 0);
    return {
      id: nodeId,
      title: String(meta.title || s.text || 'Concept').replace(/\n/g, ' '),
      subject: fallbackSubject,
      chapter: centerTitle,
      category: level === 0 ? 'chapter' : level === 1 ? 'topic' : 'subtopic',
      x: Math.round(180 + (s.x - minX) * 1.1),
      y: Math.round(140 + (s.y - minY) * 1.15),
      explanation: String(meta.description || meta.notes || 'Imported from your saved Veylentra Whiteboard mind map.'),
      definitions: [],
      verifiedCurriculum: false,
    };
  });

  const nodeIdLookup = new Map<string, string>();
  mmNodes.forEach((s) => {
    const meta = (s as any).mindMapMeta;
    nodeIdLookup.set(String(meta.nodeId || s.id), `wb_${meta.mapId}_${meta.nodeId || s.id}`);
  });

  const edges: MindWorldEdge[] = [];
  mmNodes.forEach((s) => {
    const meta = (s as any).mindMapMeta;
    if (meta.parentId && nodeIdLookup.has(String(meta.parentId))) {
      edges.push({
        id: `wbe_${meta.mapId}_${meta.parentId}_${meta.nodeId}`,
        from: nodeIdLookup.get(String(meta.parentId))!,
        to: `wb_${meta.mapId}_${meta.nodeId || s.id}`,
        type: 'part_of',
      });
    }
  });

  return { nodes, edges, title: centerTitle };
}

/**
 * Exports a MindWorld neighborhood around a focal node back to a valid Whiteboard MindMapStructure
 * so students can open/edit it in the existing Whiteboard2 Mind Map engine.
 */
export function exportMindWorldToWhiteboardStructure(
  focusNode: MindWorldNode,
  allNodes: MindWorldNode[],
  allEdges: MindWorldEdge[]
): MindMapStructure {
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const directLinks = allEdges.filter((e) => e.from === focusNode.id || e.to === focusNode.id);

  const branches = directLinks.slice(0, 8).map((edge) => {
    const neighborId = edge.from === focusNode.id ? edge.to : edge.from;
    const neighbor = byId.get(neighborId);
    const rel = RELATION_META[edge.type]?.label || 'Connected';
    return {
      id: neighbor?.id || neighborId,
      title: neighbor?.title || neighborId,
      summary: `${rel} · ${neighbor?.chapter || ''}`,
      description: neighbor?.explanation,
      children: (neighbor?.definitions || []).slice(0, 3).map((d) => ({
        title: d.term,
        detail: d.meaning,
      })),
    };
  });

  return {
    title: `MindWorld: ${focusNode.title}`,
    centralTopic: focusNode.title,
    centralSubtitle: `${focusNode.subject} · ${focusNode.chapter}`,
    layout: 'radial',
    palette: 'vibrant',
    connectorStyle: 'organic',
    branches:
      branches.length > 0
        ? branches
        : [
            {
              title: focusNode.chapter,
              description: focusNode.explanation,
              children: focusNode.definitions.map((d) => ({ title: d.term, detail: d.meaning })),
            },
          ],
  };
}

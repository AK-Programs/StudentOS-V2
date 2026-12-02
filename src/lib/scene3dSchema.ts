/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Structured Interactive 3D Educational Scene Schema, Curated Presets, Validator & Auto-Repair
 * Pure module with ZERO Node/DOM/server dependencies so client, backend server, and serverless
 * endpoints can safely import the exact same contract.
 */

export type Primitive3DShape =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'pyramid'
  | 'prism'
  | 'triangular_prism'
  | 'hexagonal_prism'
  | 'capsule'
  | 'torus'
  | 'ring'
  | 'plane'
  | 'dodecahedron'
  | 'icosahedron'
  | 'tube'
  | 'helix';

export type EducationalSceneType =
  | 'biological_tissue'
  | 'organelle'
  | 'anatomical'
  | 'molecular'
  | 'physical_system'
  | 'planetary'
  | 'geological'
  | 'geometry'
  | 'science_model'
  | 'infographic_3d';

export interface Educational3DPart {
  id: string;
  shape: Primitive3DShape;
  primitive?: Primitive3DShape;
  label: string;
  description?: string;
  position: [number, number, number];
  dimensions: [number, number, number];
  rotation?: [number, number, number];
  color: string;
  opacity?: number;
  wireframe?: boolean;
  glass?: boolean;
  emissive?: string;
}

export interface Educational3DConnection {
  fromId: string;
  toId: string;
  label?: string;
  color?: string;
}

export interface Educational3DScene {
  id: string;
  title: string;
  subtitle: string;
  subject: string;
  category?: string;
  sceneType: EducationalSceneType | string;
  summary: string;
  description?: string;
  formulas?: string[];
  educationalNotes?: string[];
  parts: Educational3DPart[];
  connections: Educational3DConnection[];
  canConvert: boolean;
  fallbackReason?: string;
}

export interface ValidatedPart3D extends Educational3DPart {
  primitive: Primitive3DShape;
  rotation: [number, number, number];
  opacity: number;
  description: string;
}

export interface ValidatedConnection3D extends Educational3DConnection {
  color: string;
}

export interface ValidatedScene3D extends Educational3DScene {
  subtitle: string;
  category: string;
  description: string;
  formulas: string[];
  educationalNotes: string[];
  parts: ValidatedPart3D[];
  connections: ValidatedConnection3D[];
}

const VALID_SHAPES = new Set<Primitive3DShape>([
  'box',
  'sphere',
  'cylinder',
  'cone',
  'pyramid',
  'prism',
  'triangular_prism',
  'hexagonal_prism',
  'capsule',
  'torus',
  'ring',
  'plane',
  'dodecahedron',
  'icosahedron',
  'tube',
  'helix',
]);

const SHAPE_ALIASES: Record<string, Primitive3DShape> = {
  cube: 'box',
  cuboid: 'box',
  rect: 'box',
  block: 'box',
  plate: 'plane',
  disc: 'cylinder',
  disk: 'cylinder',
  ball: 'sphere',
  orb: 'sphere',
  atom: 'sphere',
  ellipsoid: 'sphere',
  pill: 'capsule',
  rod: 'cylinder',
  shaft: 'cylinder',
  pipe: 'tube',
  bond: 'tube',
  ring_torus: 'torus',
  donut: 'torus',
  spiral: 'helix',
  coil: 'helix',
  wedge: 'triangular_prism',
  hexagon: 'hexagonal_prism',
  triangle_prism: 'triangular_prism',
};

function clampNumber(val: any, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeHexColor(raw: any, fallback = '#38bdf8'): string {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  const named: Record<string, string> = {
    red: '#ef4444',
    blue: '#3b82f6',
    green: '#22c55e',
    yellow: '#eab308',
    orange: '#f97316',
    purple: '#a855f7',
    pink: '#ec4899',
    cyan: '#06b6d4',
    teal: '#14b8a6',
    white: '#f8fafc',
    gray: '#94a3b8',
    grey: '#94a3b8',
    silver: '#cbd5e1',
    gold: '#f59e0b',
  };
  return named[s.toLowerCase()] || fallback;
}

export function normalize3DShape(rawShape: any): Primitive3DShape {
  const key = String(rawShape || 'box').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_SHAPES.has(key as Primitive3DShape)) return key as Primitive3DShape;
  if (SHAPE_ALIASES[key]) return SHAPE_ALIASES[key];
  return 'box';
}

export function validateAndRepairScene3D(raw: any, fallbackTitle = '3D Educational Model'): ValidatedScene3D {
  const baseObj = raw && typeof raw === 'object' ? raw : {};
  const title = String(baseObj.title || fallbackTitle).trim() || '3D Educational Model';
  const subject = String(baseObj.subject || baseObj.category || 'STEM').trim() || 'STEM';
  const summary = String(baseObj.summary || baseObj.description || baseObj.subtitle || `Interactive 3D structural breakdown of ${title}.`).trim();
  const id = String(baseObj.id || `scene3d_${Date.now().toString(36)}`);

  const rawParts = Array.isArray(baseObj.parts) ? baseObj.parts : [];
  const seenIds = new Set<string>();
  const parts: ValidatedPart3D[] = [];

  const palette = ['#38bdf8', '#818cf8', '#10b981', '#f59e0b', '#f43f5e', '#a855f7', '#06b6d4'];

  rawParts.forEach((p: any, idx: number) => {
    if (!p || typeof p !== 'object') return;
    let partId = String(p.id || `part_${idx + 1}`).trim() || `part_${idx + 1}`;
    while (seenIds.has(partId)) {
      partId = `${partId}_${idx + 1}`;
    }
    seenIds.add(partId);

    const shape = normalize3DShape(p.shape || p.primitive || 'box');
    const posArr = Array.isArray(p.position) ? p.position : [0, 0, 0];
    const dimArr = Array.isArray(p.dimensions) ? p.dimensions : [28, 28, 28];
    const rotArr = Array.isArray(p.rotation) ? p.rotation : [0, 0, 0];

    parts.push({
      id: partId,
      label: String(p.label || p.name || `Component ${idx + 1}`).trim().slice(0, 72),
      shape,
      primitive: shape,
      position: [
        clampNumber(posArr[0], -160, 160, 0),
        clampNumber(posArr[1], -160, 160, 0),
        clampNumber(posArr[2], -160, 160, 0),
      ],
      dimensions: [
        clampNumber(dimArr[0], 4, 160, 26),
        clampNumber(dimArr[1], 4, 160, 26),
        clampNumber(dimArr[2], 4, 160, 26),
      ],
      rotation: [
        clampNumber(rotArr[0], -360, 360, 0),
        clampNumber(rotArr[1], -360, 360, 0),
        clampNumber(rotArr[2], -360, 360, 0),
      ],
      color: normalizeHexColor(p.color, palette[idx % palette.length]),
      opacity: clampNumber(p.opacity ?? 0.94, 0.12, 1, 0.94),
      description: String(p.description || `${String(p.label || 'Component')} of ${title}`).trim().slice(0, 220),
      wireframe: Boolean(p.wireframe),
      glass: Boolean(p.glass),
      ...(p.emissive ? { emissive: normalizeHexColor(p.emissive, palette[idx % palette.length]) } : {}),
    });
  });

  if (parts.length === 0) {
    parts.push(
      {
        id: 'core_body',
        label: `${title} Core`,
        shape: 'box',
        primitive: 'box',
        position: [0, 0, 0],
        dimensions: [56, 36, 42],
        rotation: [0, 0, 0],
        color: '#38bdf8',
        opacity: 0.92,
        description: `Primary structural core of ${title}.`,
      },
      {
        id: 'secondary_node',
        label: 'Active Functional Unit',
        shape: 'sphere',
        primitive: 'sphere',
        position: [0, 34, 0],
        dimensions: [26, 26, 26],
        rotation: [0, 0, 0],
        color: '#10b981',
        opacity: 0.95,
        description: `Key interacting component inside ${title}.`,
      }
    );
  }

  const partIdSet = new Set(parts.map((p) => p.id));
  const rawConnections = Array.isArray(baseObj.connections) ? baseObj.connections : [];
  const connections: ValidatedConnection3D[] = rawConnections
    .filter((c: any) => c && typeof c === 'object' && partIdSet.has(String(c.fromId)) && partIdSet.has(String(c.toId)))
    .map((c: any) => ({
      fromId: String(c.fromId),
      toId: String(c.toId),
      ...(c.label ? { label: String(c.label).slice(0, 48) } : {}),
      color: normalizeHexColor(c.color, '#94a3b8'),
    }));

  return {
    id,
    title,
    subtitle: String(baseObj.subtitle || `${subject} Interactive 3D Model`),
    subject,
    category: String(baseObj.category || subject),
    sceneType: String(baseObj.sceneType || 'science_model'),
    summary,
    description: summary,
    formulas: Array.isArray(baseObj.formulas) ? baseObj.formulas.map(String).slice(0, 8) : [],
    educationalNotes: Array.isArray(baseObj.educationalNotes) ? baseObj.educationalNotes.map(String).slice(0, 8) : [],
    parts,
    connections,
    canConvert: true,
  };
}

/**
 * Instant curated Scientific 3D Presets (safe for both Node server & Serverless runtimes).
 */
export function getCuratedScientific3DScene(query: string, id: string): Educational3DScene | null {
  const q = String(query || '').toLowerCase();

  // 1. MERISTEMATIC TISSUE
  if (/\b(meristem|meristematic|apical\s*meristem|plant\s*tissue|dividing\s*cells|root\s*tip|shoot\s*tip|tunica|corpus|protoderm|procambium)\b/i.test(q)) {
    return validateAndRepairScene3D({
      id,
      title: '3D Meristematic Plant Tissue Architecture',
      subtitle: 'Apical Meristem Dome • Packed Isodiametric Cells • Dense Protoplasm & Prominent Nuclei',
      subject: 'Plant Biology / Plant Anatomy',
      sceneType: 'biological_tissue',
      summary: 'Meristematic tissue consists of continuously dividing undifferentiated cells characterized by thin primary cellulose walls, dense cytoplasm, large prominent central nuclei, and no intercellular air spaces.',
      formulas: [
        'Characteristics: Thin Cellulose Wall + Dense Cytoplasm + Large Nucleus',
        'Zonation: Protoderm (Epidermis) → Procambium (Vascular) → Ground Meristem (Pith/Cortex)',
        'Absence: No Intercellular Spaces & No Large Central Vacuole',
      ],
      parts: [
        { id: 'apical_dome', shape: 'capsule', label: 'Apical Meristem Dome', description: 'Actively dividing undifferentiated stem cells at shoot/root tip', position: [0, 45, 0], dimensions: [88, 70, 75], color: '#10b981', opacity: 0.35, glass: true },
        { id: 'protoderm_layer', shape: 'cylinder', label: 'Protoderm (Dermatogen Layer)', description: 'Outermost single-cell layer forming plant epidermis', position: [0, 20, 0], dimensions: [105, 80, 105], color: '#059669', opacity: 0.28, wireframe: true },
        { id: 'procambium_strand', shape: 'cylinder', label: 'Procambium Strand (Vascular Core)', description: 'Elongated strand giving rise to primary xylem & phloem', position: [0, -35, 0], dimensions: [38, 90, 38], color: '#f59e0b', opacity: 0.85 },
        { id: 'ground_meristem', shape: 'cylinder', label: 'Ground Meristem (Cortex & Pith)', description: 'Meristematic region forming parenchyma and pith', position: [0, -35, 0], dimensions: [92, 75, 92], color: '#14b8a6', opacity: 0.32, glass: true },
        { id: 'cell_1_wall', shape: 'hexagonal_prism', label: 'Cell 1: Thin Cellulose Wall', description: 'Isodiametric polygonal cell unit', position: [-24, 42, 10], dimensions: [32, 28, 32], color: '#10b981', opacity: 0.75 },
        { id: 'cell_1_nucleus', shape: 'sphere', label: 'Cell 1: Prominent Dividing Nucleus', description: 'Large conspicuous nucleus with active DNA replication', position: [-24, 42, 10], dimensions: [15, 15, 15], color: '#a855f7', opacity: 0.95 },
        { id: 'cell_2_wall', shape: 'hexagonal_prism', label: 'Cell 2: Dense Cytoplasm', description: 'Closely packed with zero intercellular spaces', position: [24, 42, -8], dimensions: [32, 28, 32], color: '#34d399', opacity: 0.75 },
        { id: 'cell_2_nucleus', shape: 'sphere', label: 'Cell 2: Mitotic Nucleus', description: 'High nucleo-cytoplasmic ratio', position: [24, 42, -8], dimensions: [14, 14, 14], color: '#8b5cf6', opacity: 0.95 },
        { id: 'root_cap', shape: 'cone', label: 'Calyptra (Protective Root Cap)', description: 'Thimble-shaped protective cellular layer', position: [0, -95, 0], dimensions: [95, 45, 95], rotation: [180, 0, 0], color: '#475569', opacity: 0.7 },
      ],
      connections: [
        { fromId: 'apical_dome', toId: 'protoderm_layer', label: 'Differentiates →', color: '#10b981' },
        { fromId: 'apical_dome', toId: 'procambium_strand', label: 'Vascular Cylinder →', color: '#f59e0b' },
      ],
    });
  }

  // 2. CHLOROPLAST
  if (/\b(chloroplast|thylakoid|grana|stroma|photosynthesis|chlorophyll)\b/i.test(q)) {
    return validateAndRepairScene3D({
      id,
      title: '3D Chloroplast Ultrastructure',
      subtitle: 'Double Envelope • Stroma Matrix • Thylakoid Granum Stacks & Lamellae',
      subject: 'Cell Biology / Plant Physiology',
      sceneType: 'organelle',
      summary: '3D visualization of the photosynthetic organelle showing outer/inner membrane envelope, dense stroma, stacked thylakoid grana discs, and stroma lamellae.',
      formulas: [
        'Photosynthesis: 6CO₂ + 6H₂O + Light → C₆H₁₂O₆ + 6O₂',
        'Light Reactions: Thylakoid Membrane (ATP & NADPH synthesis)',
        'Dark Reactions (Calvin Cycle): Stroma Matrix (Carbon fixation)',
      ],
      parts: [
        { id: 'outer_membrane', shape: 'capsule', label: 'Outer & Inner Membrane Envelope', description: 'Semi-permeable double lipid bilayer enclosing the stroma', position: [0, 0, 0], dimensions: [130, 85, 110], color: '#10b981', opacity: 0.32, glass: true },
        { id: 'stroma', shape: 'capsule', label: 'Stroma (Enzymatic Fluid Matrix)', description: 'Site of dark reactions (Calvin cycle) and RuBisCO', position: [0, 0, 0], dimensions: [115, 72, 95], color: '#34d399', opacity: 0.22 },
        { id: 'granum_1_base', shape: 'cylinder', label: 'Granum Stack 1 (Thylakoid Discs)', description: 'Site of Photosystems I & II and photolysis of water', position: [-42, -5, 0], dimensions: [36, 42, 36], color: '#047857', opacity: 0.95 },
        { id: 'granum_2_base', shape: 'cylinder', label: 'Granum Stack 2 (Thylakoid Discs)', description: 'Membrane-bound compartments housing chlorophyll pigments', position: [42, -8, 10], dimensions: [34, 38, 34], color: '#047857', opacity: 0.95 },
        { id: 'granum_3_base', shape: 'cylinder', label: 'Granum Stack 3 (Thylakoid Discs)', description: 'Connected via intergranal frets', position: [0, 12, -26], dimensions: [32, 32, 32], color: '#065f46', opacity: 0.95 },
        { id: 'stroma_lamella_1', shape: 'box', label: 'Stroma Lamella (Intergranal Fret)', description: 'Tubular bridges linking distinct grana stacks', position: [0, -5, 5], dimensions: [68, 6, 16], color: '#059669', opacity: 0.9 },
      ],
      connections: [
        { fromId: 'granum_1_base', toId: 'stroma_lamella_1', label: 'Tubular Link', color: '#10b981' },
        { fromId: 'stroma_lamella_1', toId: 'granum_2_base', label: 'Tubular Link', color: '#10b981' },
      ],
    });
  }

  // 3. DNA DOUBLE HELIX
  if (/\b(dna|double\s*helix|nucleotide|genetic|base\s*pair|chromosome)\b/i.test(q)) {
    return validateAndRepairScene3D({
      id,
      title: '3D DNA Double Helix & Base Pairs',
      subtitle: 'Antiparallel Sugar-Phosphate Backbones • A=T & G≡C Complementary Pairing',
      subject: 'Genetics / Molecular Biology',
      sceneType: 'molecular',
      summary: '3D B-form DNA double helix showing two antiparallel polynucleotide strands wound right-handedly with complementary hydrogen-bonded purine-pyrimidine base pairs.',
      formulas: [
        "Chargaff's Rule: [A] = [T] (2 H-Bonds) and [G] = [C] (3 H-Bonds)",
        'Helix Geometry: 10 Base Pairs per 3.4 nm Complete Turn',
        'Backbone: 5′ to 3′ Phosphodiester Bonded Deoxyribose Sugars',
      ],
      parts: [
        { id: 'strand_1', shape: 'helix', label: "5′ → 3′ Leading Strand", description: 'Outer hydrophilic phosphodiester backbone', position: [-20, 0, 0], dimensions: [40, 160, 40], color: '#38bdf8', opacity: 0.95 },
        { id: 'strand_2', shape: 'helix', label: "3′ → 5′ Lagging Strand", description: 'Complementary opposite-polarity backbone', position: [20, 0, 0], dimensions: [40, 160, 40], color: '#a855f7', opacity: 0.95 },
        { id: 'bp_at_1', shape: 'cylinder', label: 'Adenine = Thymine (2 H-Bonds)', description: 'Purine-pyrimidine complementary pairing', position: [0, 45, 0], dimensions: [42, 6, 6], rotation: [0, 36, 0], color: '#facc15', opacity: 0.95 },
        { id: 'bp_gc_1', shape: 'cylinder', label: 'Guanine ≡ Cytosine (3 H-Bonds)', description: 'Triple hydrogen-bonded base step', position: [0, 15, 0], dimensions: [42, 6, 6], rotation: [0, 72, 0], color: '#f43f5e', opacity: 0.95 },
        { id: 'bp_at_2', shape: 'cylinder', label: 'Thymine = Adenine Base Pair', description: 'Complementary nucleotide step', position: [0, -15, 0], dimensions: [42, 6, 6], rotation: [0, 108, 0], color: '#10b981', opacity: 0.95 },
        { id: 'bp_gc_2', shape: 'cylinder', label: 'Cytosine ≡ Guanine Base Pair', description: 'Major and minor groove geometry', position: [0, -45, 0], dimensions: [42, 6, 6], rotation: [0, 144, 0], color: '#ec4899', opacity: 0.95 },
      ],
      connections: [
        { fromId: 'strand_1', toId: 'bp_at_1', color: '#38bdf8' },
        { fromId: 'strand_2', toId: 'bp_at_1', color: '#a855f7' },
      ],
    });
  }

  // 4. INCLINED PLANE
  if (/\b(inclined\s*plane|friction|normal\s*force|free\s*body|vector\s*forces|gravity|mechanics)\b/i.test(q)) {
    return validateAndRepairScene3D({
      id,
      title: '3D Mechanics: Inclined Plane & Free Body Vectors',
      subtitle: 'Gravity (mg) • Normal Force (N) • Friction (f_k) • Downslope Component (mg sin θ)',
      subject: 'Physics / Classical Mechanics',
      sceneType: 'physical_system',
      summary: '3D spatial resolution of forces acting on a block sliding on a ramp tilted at angle θ.',
      formulas: [
        'Perpendicular: N = mg cos(θ)',
        'Downslope Force: F_net = mg sin(θ) - f_k',
        'Kinetic Friction: f_k = μ_k N = μ_k mg cos(θ)',
      ],
      parts: [
        { id: 'wedge', shape: 'triangular_prism', label: 'Incline Wedge (Angle θ = 30°)', description: 'Stationary inclined surface with friction μ', position: [0, -30, 0], dimensions: [150, 80, 110], color: '#334155', opacity: 0.85 },
        { id: 'block', shape: 'box', label: 'Sliding Mass (m = 5.0 kg)', description: 'Object experiencing gravity, normal, and friction', position: [-10, 20, 0], dimensions: [36, 26, 34], rotation: [0, 0, -30], color: '#38bdf8', opacity: 0.95 },
        { id: 'vec_gravity', shape: 'cylinder', label: 'Weight Vector: W = mg', description: 'Vertical downward gravitational force', position: [-10, -18, 0], dimensions: [4, 48, 4], color: '#f43f5e', opacity: 0.95 },
        { id: 'vec_normal', shape: 'cylinder', label: 'Normal Force: N = mg cos(θ)', description: 'Perpendicular reaction force from ramp surface', position: [-22, 42, 0], dimensions: [4, 44, 4], rotation: [0, 0, 60], color: '#10b981', opacity: 0.95 },
        { id: 'vec_friction', shape: 'cylinder', label: 'Friction Vector: f_k = μN', description: 'Parallel resistive force along surface', position: [15, 34, 0], dimensions: [4, 38, 4], rotation: [0, 0, -30], color: '#f59e0b', opacity: 0.95 },
      ],
      connections: [
        { fromId: 'block', toId: 'vec_gravity', label: 'mg', color: '#f43f5e' },
        { fromId: 'block', toId: 'vec_normal', label: 'N', color: '#10b981' },
        { fromId: 'block', toId: 'vec_friction', label: 'f', color: '#f59e0b' },
      ],
    });
  }

  // 5. SOLAR SYSTEM
  if (/\b(solar\s*system|sun|planet|earth|mars|jupiter|saturn|orbit|heliocentric)\b/i.test(q)) {
    return validateAndRepairScene3D({
      id,
      title: '3D Heliocentric Solar System & Orbital Planes',
      subtitle: 'Central Sun • Terrestrial Planets • Jovian Giants • Elliptical Orbits',
      subject: 'Astronomy / Space Science',
      sceneType: 'planetary',
      summary: '3D scale model of the solar system with the central Sun and concentric orbital rings.',
      formulas: [
        "Kepler's Third Law: T² ∝ r³",
        'Gravitational Law: F = G (M_sun · m_planet) / r²',
        'Orbital Velocity: v = √(GM / r)',
      ],
      parts: [
        { id: 'sun', shape: 'sphere', label: 'The Sun (1.989 × 10³⁰ kg)', description: 'G-type main-sequence star containing >99.8% system mass', position: [0, 0, 0], dimensions: [48, 48, 48], color: '#facc15', opacity: 0.98, emissive: '#f59e0b' },
        { id: 'orbit_earth', shape: 'ring', label: 'Earth Orbit (1.0 AU)', description: '365.25 Day Orbital Period', position: [0, 0, 0], dimensions: [110, 4, 110], color: '#38bdf8', opacity: 0.55 },
        { id: 'earth', shape: 'sphere', label: 'Earth (1.0 M_⊕ • 23.5° Tilt)', description: 'Habitable planet with liquid water & O₂ atmosphere', position: [55, 0, 0], dimensions: [14, 14, 14], color: '#0284c7', opacity: 0.95 },
        { id: 'orbit_mars', shape: 'ring', label: 'Mars Orbit (1.52 AU)', description: '1.88 Year Orbital Period', position: [0, 0, 0], dimensions: [150, 4, 150], color: '#f97316', opacity: 0.55 },
        { id: 'mars', shape: 'sphere', label: 'Mars (Red Planet • Iron Oxide)', description: 'Fourth planet from the Sun', position: [-75, 0, 0], dimensions: [11, 11, 11], color: '#ef4444', opacity: 0.95 },
        { id: 'orbit_jupiter', shape: 'ring', label: 'Jupiter Orbit (5.2 AU)', description: '11.86 Year Orbital Period', position: [0, 0, 0], dimensions: [210, 4, 210], color: '#f59e0b', opacity: 0.45 },
        { id: 'jupiter', shape: 'sphere', label: 'Jupiter (Gas Giant • Great Red Spot)', description: 'Largest planet in our solar system', position: [0, 0, 105], dimensions: [26, 26, 26], color: '#d97706', opacity: 0.95 },
      ],
      connections: [],
    });
  }

  return null;
}

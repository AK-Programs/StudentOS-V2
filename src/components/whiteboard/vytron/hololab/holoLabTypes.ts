/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VYTRON HoloLab — Type Definitions for Interactive 3D Virtual Laboratories
 */

export type HoloLabSubjectId =
  | 'biology'
  | 'chemistry'
  | 'physics'
  | 'astronomy'
  | 'earth_science'
  | 'mathematics';

export type HoloLabSceneType =
  | 'bio_heart'
  | 'bio_cell'
  | 'bio_plant'
  | 'bio_dna'
  | 'bio_synapse'
  | 'chem_vsepr'
  | 'chem_atom'
  | 'chem_crystal'
  | 'chem_galvanic'
  | 'phys_circuit'
  | 'phys_magnetism'
  | 'phys_optics'
  | 'phys_wave'
  | 'phys_gravity'
  | 'astro_solar_system'
  | 'astro_planet_interior'
  | 'astro_black_hole'
  | 'astro_star'
  | 'earth_volcano_plates'
  | 'earth_layers'
  | 'earth_water_cycle'
  | 'math_platonic'
  | 'math_vectors'
  | 'math_surfaces';

export interface HoloLabSubjectMeta {
  id: HoloLabSubjectId;
  label: string;
  tagline: string;
  accentColor: string;
  gradientFrom: string;
  borderClass: string;
}

export interface HoloLabPartMeta {
  id: string;
  name: string;
  category: string;
  summary: string;
  functionDetail: string;
  keyFact: string;
  colorHex: string;
  explodeOffset: [number, number, number];
  cameraFocus?: [number, number, number];
  labelAnchor?: [number, number, number];
  internalCameraFocus?: [number, number, number];
  internalTarget?: [number, number, number];
  internalFeatures?: string[];
  organelleFunction?: {
    actionName: string;
    mechanism: string;
    molecularOutput: string;
    energyState: string;
  };
}

export interface HoloLabGuidedStep {
  stepNumber: number;
  title: string;
  instruction: string;
  focusPartId?: string;
  recommendedExplode?: number;
}

export interface HoloLabChallenge {
  prompt: string;
  targetPartId: string;
  hint: string;
  successMessage: string;
}

export interface HoloLabQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface HoloLab2DSpec {
  title: string;
  caption: string;
  type: 'line_chart' | 'diagram_cards';
  xKey?: string;
  chartData?: Array<Record<string, number | string>>;
  chartLines?: Array<{ key: string; label: string; color: string }>;
  diagramCards?: Array<{ label: string; value: string; accent: string }>;
}

export interface HoloLabModule {
  id: string;
  subject: HoloLabSubjectId;
  title: string;
  subtitle: string;
  difficulty: 'Foundation' | 'Intermediate' | 'Advanced';
  learningObjective: string;
  introduction: string;
  sceneType: HoloLabSceneType;
  defaultCamera: {
    position: [number, number, number];
    target: [number, number, number];
  };
  supportsVariantSelector?: {
    label: string;
    options: Array<{ id: string; label: string; detail: string }>;
  };
  parts: HoloLabPartMeta[];
  guidedSteps: HoloLabGuidedStep[];
  challenge: HoloLabChallenge;
  quiz: HoloLabQuizQuestion[];
  summaryPoints: string[];
  complementary2D?: HoloLab2DSpec;
}

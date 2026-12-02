/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared Type Definitions for the Veylentra Simulation Laboratory (42+ STEM Simulations).
 */

export type SimulationSubject = 'physics' | 'biology' | 'chemistry' | 'mathematics' | 'history';

export type SimulationDifficulty = 'Foundation' | 'Intermediate' | 'Advanced';

export type SimulationEnvironmentId =
  | 'straight_road'
  | 'racing_track'
  | 'urban_road'
  | 'mountain_road'
  | 'railway_env'
  | 'offroad_env'
  | 'test_track'
  | 'open_test';


export interface SimulationParamOption {
  value: string;
  label: string;
}

export interface SimulationParameter {
  key: string;
  label: string;
  type: 'range' | 'select' | 'toggle';
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue: number | string | boolean;
  options?: SimulationParamOption[];
  description?: string;
}

export interface SimulationReadout {
  label: string;
  value: string;
  unit?: string;
  accent?: 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'violet';
}

export interface SimulationChartSeries {
  id: string;
  title: string;
  xKey: string;
  xLabel: string;
  lines: Array<{
    key: string;
    label: string;
    color: string;
  }>;
  data: Array<Record<string, number | string>>;
}

export interface SimulationDefinition {
  id: string;
  subject: SimulationSubject;
  category: string;
  title: string;
  shortDescription: string;
  difficulty: SimulationDifficulty;
  featured?: boolean;
  popularScore?: number;
  is3D?: boolean;
  badgeText?: string;
  formulas: string[];
  assumptions: string[];
  parameters: SimulationParameter[];
}

export interface SimulationStepResult {
  readouts: SimulationReadout[];
  charts: SimulationChartSeries[];
  visualState: Record<string, any>;
  statusSummary: string;
}

export interface PersistentSimulationRequest {
  id: string;
  subject: SimulationSubject | string;
  title: string;
  topic: string;
  description: string;
  difficulty: string;
  status: string;
  createdAt: string;
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Reusable Time Travel Civilization Engine Types
 * Designed to support Indus Valley Civilization first and additional civilizations later.
 */

export type IndusPeriodId = 'early' | 'mature' | 'late';

export type EvidenceStatus =
  | 'archaeologically_supported'
  | 'historically_informed_reconstruction'
  | 'uncertain_or_debated';

export type IndusEnvironmentTheme =
  | 'indus_alluvial'
  | 'kutch_arid_stone'
  | 'gujarat_estuary'
  | 'ghaggar_semi_arid'
  | 'makran_coastal'
  | 'himalayan_foothills'
  | 'deccan_frontier';

export type TimeOfDayMode = 'morning' | 'afternoon' | 'evening';

export type SettlementCategory = 'major_urban' | 'regional_specialized';

export interface HistoricalPeriodDefinition {
  id: IndusPeriodId;
  label: string;
  dateRange: string;
  summary: string;
  regionalVariationNote: string;
  urbanDensityScale: number;
  craftActivityScale: number;
  bakedBrickPrevalence: number; // 0..1
}

export interface ObservationPoint {
  id: string;
  label: string;
  shortTitle: string;
  description: string;
  cameraPosition: [number, number, number];
  targetPosition: [number, number, number];
  highlightObjectId?: string;
}

export interface InteractiveHistoricalObject {
  id: string;
  name: string;
  category: string;
  functionSummary: string;
  materialAndConstruction: string;
  historicalImportance: string;
  evidenceStatus: EvidenceStatus;
  evidenceNote: string;
  anchorPosition: [number, number, number];
  focusCameraPosition: [number, number, number];
  highlightRadius: number;
}

export interface DialogueOption {
  id: string;
  question: string;
  response: string;
  evidenceBasis: string;
}

export interface HistoricalCharacterProfile {
  id: string;
  roleTitle: string;
  craftOrActivity: string;
  greeting: string;
  anchorPosition: [number, number, number];
  colorAccent: string;
  dialogueOptions: DialogueOption[];
}

export interface ThenVsTodayComparison {
  historicalReconstruction: string;
  archaeologicalRemains: string;
  whatDisappeared: string;
  whatRemainsUncertain: string;
}

export interface SettlementPeriodContext {
  statusLabel: string;
  summary: string;
  keyChangeVsMature: string;
}

export interface HistoricalSettlement {
  id: string;
  name: string;
  category: SettlementCategory;
  regionLabel: string;
  riverOrCoastContext: string;
  mapCoords: { x: number; y: number }; // 0..1000 x 0..640 SVG coordinates
  environmentTheme: IndusEnvironmentTheme;
  excavationDepthNote: string;
  cautiousReconstruction: boolean;
  headlineSummary: string;
  keySpecialty: string;
  periodsActive: IndusPeriodId[];
  periodContexts: Record<IndusPeriodId, SettlementPeriodContext>;
  architectureStyle: {
    hasCitadel: boolean;
    hasLowerTown: boolean;
    hasStoneWalls: boolean;
    hasBakedBrickDrains: boolean;
    hasReservoirs: boolean;
    hasDockyardBasin: boolean;
    hasPloughedField: boolean;
    hasFireAltars: boolean;
    hasCraftWorkshops: boolean;
    hasGreatBath: boolean;
    hasGranaryPlatform: boolean;
    hasRadialStreets: boolean;
  };
  observationPoints: ObservationPoint[];
  interactiveObjects: InteractiveHistoricalObject[];
  characters: HistoricalCharacterProfile[];
  thenVsToday: ThenVsTodayComparison;
  learnedFacts: string[];
}

export interface TradeConnectionRoute {
  id: string;
  title: string;
  commodity: string;
  sourceLabel: string;
  destinationLabel: string;
  pathCoords: Array<[number, number]>;
  color: string;
  isSchematic: boolean;
  evidenceSummary: string;
}

export interface TimeTravelQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  relatedSiteId?: string;
}

export interface CivilizationPackage {
  id: string;
  simulationId: string;
  name: string;
  subtitle: string;
  spanLabel: string;
  periods: HistoricalPeriodDefinition[];
  settlements: HistoricalSettlement[];
  tradeRoutes: TradeConnectionRoute[];
  quizQuestions: TimeTravelQuizQuestion[];
}

export interface HistoryTimeTravelProgress {
  civilizationId: string;
  visitedSiteIds: string[];
  inspectedObjectIds: string[];
  talkedCharacterIds: string[];
  completedPeriods: IndusPeriodId[];
  quizAnswers: Record<string, number>; // questionId -> chosen option index
  notesCount: number;
  updatedAt: string;
}

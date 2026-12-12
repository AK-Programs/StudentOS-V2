/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Client service for MindWorld persistence & Kreylis AI concept actions
 */

import { getClientAuthHeaders } from './authSession';

export interface SavedMindWorldPath {
  id: string;
  title: string;
  nodeIds: string[];
  subject: string;
  createdAt: string;
}

export interface PersonalMindWorldMap {
  id: string;
  title: string;
  subject: string;
  source: 'mindworld' | 'whiteboard_import';
  nodeIds: string[];
  customNodes?: Array<{
    id: string;
    title: string;
    category: string;
    summary: string;
    subject: string;
    chapter: string;
  }>;
  customEdges?: Array<{
    id: string;
    from: string;
    to: string;
    type: string;
    aiSuggested?: boolean;
  }>;
  updatedAt: string;
}

export interface MindWorldUserState {
  userId: string;
  favorites: string[];
  conceptNotes: Record<string, string>;
  savedPaths: SavedMindWorldPath[];
  personalMaps: PersonalMindWorldMap[];
  customConnections: Array<{
    id: string;
    from: string;
    to: string;
    type: string;
    label?: string;
    aiSuggested?: boolean;
    createdAt: string;
  }>;
  updatedAt: string;
}

export interface MindWorldAIResponse {
  aiPowered: boolean;
  aiSuggested: boolean;
  verificationLabel: string;
  heading: string;
  explanation: string;
  bulletPoints: string[];
  suggestedConnections: Array<{
    targetTitle: string;
    relationship: string;
    rationale: string;
    aiSuggested: boolean;
  }>;
  practiceActivity: string;
}

const LOCAL_MW_KEY_PREFIX = 'veylentra_mindworld_state_v1_';

export function getLocalMindWorldState(userId: string): MindWorldUserState {
  const empty: MindWorldUserState = {
    userId,
    favorites: [],
    conceptNotes: {},
    savedPaths: [],
    personalMaps: [],
    customConnections: [],
    updatedAt: new Date().toISOString(),
  };
  if (typeof window === 'undefined' || !userId) return empty;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_MW_KEY_PREFIX}${userId}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    return { ...empty, ...parsed, userId };
  } catch {
    return empty;
  }
}

export async function loadMindWorldState(userId: string): Promise<MindWorldUserState> {
  const local = getLocalMindWorldState(userId);
  try {
    const headers = await getClientAuthHeaders();
    const resp = await fetch('/api/mindworld/state', { headers });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      if (data?.success && data.state) {
        const merged = { ...local, ...data.state, userId };
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(`${LOCAL_MW_KEY_PREFIX}${userId}`, JSON.stringify(merged));
        }
        return merged;
      }
    }
  } catch {
    // Use local cache when offline
  }
  return local;
}

export async function saveMindWorldState(state: MindWorldUserState): Promise<MindWorldUserState> {
  const next = { ...state, updatedAt: new Date().toISOString() };
  if (typeof window !== 'undefined' && state.userId) {
    try {
      window.localStorage.setItem(`${LOCAL_MW_KEY_PREFIX}${state.userId}`, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const resp = await fetch('/api/mindworld/state', {
      method: 'PUT',
      headers,
      body: JSON.stringify(next),
    });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      if (data?.success && data.state) return data.state;
    }
  } catch {
    // Local copy is already preserved
  }
  return next;
}

export async function runMindWorldAIAction(params: {
  action:
    | 'explain'
    | 'why_connected'
    | 'prerequisites'
    | 'related_topics'
    | 'exploration_path'
    | 'summarize_area'
    | 'practice_activities';
  conceptTitle: string;
  secondConceptTitle?: string;
  subject: string;
  chapter: string;
  curriculumSummary: string;
  neighborTitles: string[];
}): Promise<{ ok: boolean; data?: MindWorldAIResponse; error?: string }> {
  try {
    const headers = await getClientAuthHeaders({ 'Content-Type': 'application/json' });
    const resp = await fetch('/api/mindworld/ai-action', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const payload = await resp.json().catch(() => null);
    if (!resp.ok || !payload?.success) {
      return { ok: false, error: payload?.error || 'Could not run MindWorld assistant.' };
    }
    return {
      ok: true,
      data: {
        aiPowered: Boolean(payload.aiPowered),
        aiSuggested: Boolean(payload.aiSuggested),
        verificationLabel: String(payload.verificationLabel || 'AI Suggestion'),
        ...payload.result,
      },
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Network error while contacting Kreylis.' };
  }
}

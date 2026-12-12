/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra MindWorld Backend Module
 * "MindWorld — Explore How Knowledge Connects."
 *
 * - Authenticated persistence for student favourite concepts, concept notes,
 *   saved learning paths, personal knowledge maps, and custom connections
 * - Grounded Kreylis AI concept actions with clear `aiSuggested: true` verification flags
 */

import type express from 'express';
import fs from 'fs';
import path from 'path';
import { generateAICompletionWithTelemetry } from './aiClient';
import type { LearningTwinActor } from './learningTwinModule';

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

const STATE_FALLBACK_FILE = path.join(process.cwd(), '.aistudio', 'mindworld_user_state.json');
let mindWorldMemory: Record<string, MindWorldUserState> = {};

function loadMindWorldFallback() {
  try {
    if (fs.existsSync(STATE_FALLBACK_FILE)) {
      const raw = fs.readFileSync(STATE_FALLBACK_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        mindWorldMemory = parsed;
      }
    }
  } catch {
    // Keep empty memory store
  }
}

function saveMindWorldFallback() {
  try {
    const dir = path.dirname(STATE_FALLBACK_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(STATE_FALLBACK_FILE, JSON.stringify(mindWorldMemory, null, 2), 'utf-8');
  } catch {
    // Ignore read-only fs in serverless
  }
}

loadMindWorldFallback();

function emptyUserState(userId: string): MindWorldUserState {
  return {
    userId,
    favorites: [],
    conceptNotes: {},
    savedPaths: [],
    personalMaps: [],
    customConnections: [],
    updatedAt: new Date().toISOString(),
  };
}

async function fetchMindWorldState(
  userId: string,
  supabaseConfig: { url: string; key: string }
): Promise<MindWorldUserState> {
  if (supabaseConfig.url && supabaseConfig.key) {
    try {
      const resp = await fetch(
        `${supabaseConfig.url}/rest/v1/mindworld_user_state?user_id=eq.${encodeURIComponent(userId)}`,
        {
          headers: { apikey: supabaseConfig.key, Authorization: `Bearer ${supabaseConfig.key}` },
        }
      );
      if (resp.ok) {
        const rows = await resp.json();
        if (Array.isArray(rows) && rows[0]) {
          const r = rows[0];
          return {
            userId,
            favorites: Array.isArray(r.favorites) ? r.favorites : [],
            conceptNotes: r.concept_notes && typeof r.concept_notes === 'object' ? r.concept_notes : {},
            savedPaths: Array.isArray(r.saved_paths) ? r.saved_paths : [],
            personalMaps: Array.isArray(r.personal_maps) ? r.personal_maps : [],
            customConnections: Array.isArray(r.custom_connections) ? r.custom_connections : [],
            updatedAt: String(r.updated_at || new Date().toISOString()),
          };
        }
      }
    } catch {
      // Fallback
    }
  }
  return mindWorldMemory[userId] || emptyUserState(userId);
}

async function persistMindWorldState(
  state: MindWorldUserState,
  schoolId: string,
  supabaseConfig: { url: string; key: string }
): Promise<MindWorldUserState> {
  const next: MindWorldUserState = {
    ...state,
    updatedAt: new Date().toISOString(),
  };
  mindWorldMemory[state.userId] = next;
  saveMindWorldFallback();

  if (supabaseConfig.url && supabaseConfig.key) {
    try {
      await fetch(`${supabaseConfig.url}/rest/v1/mindworld_user_state`, {
        method: 'POST',
        headers: {
          apikey: supabaseConfig.key,
          Authorization: `Bearer ${supabaseConfig.key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          user_id: next.userId,
          school_id: schoolId || 'default',
          favorites: next.favorites,
          concept_notes: next.conceptNotes,
          saved_paths: next.savedPaths,
          personal_maps: next.personalMaps,
          custom_connections: next.customConnections,
          updated_at: next.updatedAt,
        }),
      });
    } catch {
      // Fallback already persisted
    }
  }
  return next;
}

export function registerMindWorldRoutes(
  app: express.Application,
  deps: {
    resolveActor: (req: express.Request) => Promise<LearningTwinActor | null>;
    getSupabaseServerConfig: () => { url: string; key: string };
  }
) {
  app.get('/api/mindworld/state', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });
      const state = await fetchMindWorldState(actor.id, deps.getSupabaseServerConfig());
      return res.json({ success: true, state });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to load MindWorld state.' });
    }
  });

  app.put('/api/mindworld/state', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });

      const body = req.body || {};
      const sanitized: MindWorldUserState = {
        userId: actor.id,
        favorites: Array.isArray(body.favorites) ? body.favorites.map(String).slice(0, 200) : [],
        conceptNotes:
          body.conceptNotes && typeof body.conceptNotes === 'object'
            ? Object.fromEntries(
                Object.entries(body.conceptNotes)
                  .slice(0, 200)
                  .map(([k, v]) => [String(k).slice(0, 80), String(v || '').slice(0, 1500)])
              )
            : {},
        savedPaths: Array.isArray(body.savedPaths) ? body.savedPaths.slice(0, 50) : [],
        personalMaps: Array.isArray(body.personalMaps) ? body.personalMaps.slice(0, 40) : [],
        customConnections: Array.isArray(body.customConnections) ? body.customConnections.slice(0, 120) : [],
        updatedAt: new Date().toISOString(),
      };

      const saved = await persistMindWorldState(sanitized, actor.schoolId || 'default', deps.getSupabaseServerConfig());
      return res.json({ success: true, state: saved });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Failed to save MindWorld state.' });
    }
  });

  app.post('/api/mindworld/ai-action', async (req, res) => {
    try {
      const actor = await deps.resolveActor(req);
      if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });

      const action = String(req.body?.action || 'explain').trim();
      const conceptTitle = String(req.body?.conceptTitle || '').trim().slice(0, 120);
      const secondConceptTitle = String(req.body?.secondConceptTitle || '').trim().slice(0, 120);
      const subject = String(req.body?.subject || 'General').trim().slice(0, 80);
      const chapter = String(req.body?.chapter || '').trim().slice(0, 100);
      const curriculumSummary = String(req.body?.curriculumSummary || '').trim().slice(0, 1200);
      const neighborTitles: string[] = Array.isArray(req.body?.neighborTitles)
        ? req.body.neighborTitles.map(String).slice(0, 12)
        : [];

      if (!conceptTitle) {
        return res.status(400).json({ success: false, error: 'Concept title is required.' });
      }

      const systemInstruction = [
        'You are Kreylis inside Veylentra MindWorld.',
        'Ground your response in the provided curriculum summary and verified neighboring concepts.',
        'NEVER fabricate textbook page numbers or claim an AI-suggested link is an official syllabus mandate.',
        'Respond strictly in JSON with keys: "heading" (string), "explanation" (string), "bulletPoints" (string[]), "suggestedConnections" (Array<{ "targetTitle": string, "relationship": string, "rationale": string }>), "practiceActivity" (string).',
      ].join('\n');

      const prompt = [
        `Action: ${action}`,
        `Primary Concept: ${conceptTitle} (${subject}${chapter ? ` / ${chapter}` : ''})`,
        secondConceptTitle ? `Second Concept: ${secondConceptTitle}` : '',
        curriculumSummary ? `Approved Curriculum Context: ${curriculumSummary}` : '',
        neighborTitles.length > 0 ? `Verified Connected Concepts: ${neighborTitles.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const aiOut = await generateAICompletionWithTelemetry({
          systemInstruction,
          prompt,
          jsonMode: true,
          temperature: 0.35,
          maxTokens: 1200,
          endpointName: 'MindWorldAI',
          taskType: 'general',
          userRole: actor.role,
        });
        const parsed = JSON.parse(aiOut.text);
        return res.json({
          success: true,
          aiPowered: true,
          aiSuggested: true,
          verificationLabel: 'AI Suggestion · Verify against your class syllabus',
          result: {
            heading: String(parsed.heading || conceptTitle),
            explanation: String(parsed.explanation || curriculumSummary || ''),
            bulletPoints: Array.isArray(parsed.bulletPoints) ? parsed.bulletPoints.map(String).slice(0, 6) : [],
            suggestedConnections: Array.isArray(parsed.suggestedConnections)
              ? parsed.suggestedConnections.slice(0, 4).map((c: any) => ({
                  targetTitle: String(c?.targetTitle || ''),
                  relationship: String(c?.relationship || 'related_to'),
                  rationale: String(c?.rationale || ''),
                  aiSuggested: true,
                }))
              : [],
            practiceActivity: String(parsed.practiceActivity || ''),
          },
        });
      } catch {
        // Grounded deterministic fallback strictly derived from provided curriculum context
        return res.json({
          success: true,
          aiPowered: false,
          aiSuggested: true,
          verificationLabel: 'Curriculum-Grounded Guide',
          result: {
            heading:
              action === 'why_connected' && secondConceptTitle
                ? `How ${conceptTitle} connects to ${secondConceptTitle}`
                : `${conceptTitle} · ${subject}`,
            explanation:
              curriculumSummary ||
              `${conceptTitle} is part of ${subject}${chapter ? ` (${chapter})` : ''}. Review its verified prerequisites and linked concepts in MindWorld to trace how each idea builds on the next.`,
            bulletPoints:
              neighborTitles.length > 0
                ? [`Verified connected concepts: ${neighborTitles.slice(0, 5).join(', ')}`]
                : ['Explore prerequisite nodes first, then inspect worked formulas and definitions.'],
            suggestedConnections: [],
            practiceActivity: `Write a 2-sentence explanation of ${conceptTitle} and trace one connection to ${
              neighborTitles[0] || 'an adjacent topic'
            } without looking at notes.`,
          },
        });
      }
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'MindWorld AI action failed.' });
    }
  });
}

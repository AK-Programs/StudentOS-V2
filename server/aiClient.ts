/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra Multi-Provider AI Routing Engine
 * - Z.ai (https://api.z.ai/api/paas/v4/chat/completions with ZAI_API_KEY):
 *   -> Primary: glm-4.7-flash | Secondary (Z.ai-internal only): glm-4.5-flash | Vision: glm-4.6v-flash
 *   -> Bounded exponential-backoff retries; NEVER cross-falls back to Groq or Mistral.
 * - Groq (https://api.groq.com/openai/v1/chat/completions with GROQ_API_KEY):
 *   -> Active models: llama-3.1-8b-instant, llama-3.3-70b-versatile, openai/gpt-oss-120b, qwen/qwen3.8-27b
 *   -> Vision models: qwen/qwen3.8-27b, meta-llama/llama-4-scout-17b-16e-instruct
 *   -> Always sends max_completion_tokens (never deprecated max_tokens).
 * - Google Gemini Developer API (@google/genai with GEMINI_API_KEY):
 *   -> Models: gemini-2.5-flash, gemini-2.5-flash-lite (65,536 max output + native PDF/image vision)
 * - NVIDIA NIM (https://integrate.api.nvidia.com/v1/chat/completions with NVIDIA_NIM_API_KEY):
 *   -> Free non-commercial prototyping for mistralai/mistral-7b-instruct-v0.3
 * - Official Mistral API (https://api.mistral.ai/v1/chat/completions with MINISTRAL_API_KEY):
 *   -> Replacement ID: ministral-8b-2512 (paid billing required; never misrepresented as free)
 * - NO OpenRouter anywhere. API keys strictly server-side.
 */

import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

export type AIProviderName = 'groq' | 'ministral' | 'zai' | 'gemini' | 'nvidia';
export type TaskComplexityTier = 'short' | 'fast' | 'general' | 'complex' | 'tool';

export const ZAI_API_BASE_URL = 'https://api.z.ai/api/paas/v4';
export const ZAI_CHAT_COMPLETIONS_URL = 'https://api.z.ai/api/paas/v4/chat/completions';
export const ZAI_MODEL_ID = 'glm-4.7-flash';
export const ZAI_SECONDARY_MODEL_ID = 'glm-4.5-flash';
export const ZAI_VISION_MODEL_ID = 'glm-4.6v-flash';

export const MISTRAL_CURRENT_MODEL_ID = 'ministral-8b-2512';
export const NVIDIA_MISTRAL_MODEL_ID = 'mistralai/mistral-7b-instruct-v0.3';
export const GEMINI_PRIMARY_MODEL_ID = 'gemini-2.5-flash';
export const GEMINI_LITE_MODEL_ID = 'gemini-2.5-flash-lite';

export interface ProviderModelMetadata {
  id: string;
  provider: AIProviderName;
  modelId: string;
  label: string;
  freeTierStatus: 'verified_free' | 'free_prototyping' | 'paid_api';
  supportsVision: boolean;
  supportsStreaming: boolean;
  contextWindow: number;
  maxOutputTokens: number;
  notes: string;
}

export const AI_PROVIDER_CATALOG: ProviderModelMetadata[] = [
  {
    id: 'zai/glm-4.7-flash',
    provider: 'zai',
    modelId: ZAI_MODEL_ID,
    label: 'Z.ai GLM-4.7 Flash (Free, 131K output)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 200000,
    maxOutputTokens: 131072,
    notes: 'Primary Z.ai text/reasoning model; falls back strictly within Z.ai to glm-4.5-flash.',
  },
  {
    id: 'zai/glm-4.5-flash',
    provider: 'zai',
    modelId: ZAI_SECONDARY_MODEL_ID,
    label: 'Z.ai GLM-4.5 Flash (Free Secondary)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 128000,
    maxOutputTokens: 98304,
    notes: 'Secondary Z.ai fallback when GLM-4.7-Flash hits transient overload or rate limits.',
  },
  {
    id: 'zai/glm-4.6v-flash',
    provider: 'zai',
    modelId: ZAI_VISION_MODEL_ID,
    label: 'Z.ai GLM-4.6V Flash (Free Vision OCR)',
    freeTierStatus: 'verified_free',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 128000,
    maxOutputTokens: 16384,
    notes: 'Free native multimodal model on Z.ai for notebooks, diagrams, and scanned documents.',
  },
  {
    id: 'groq/qwen/qwen3.8-27b',
    provider: 'groq',
    modelId: 'qwen/qwen3.8-27b',
    label: 'Groq Qwen 3.8 27B (Free Vision + Reasoning)',
    freeTierStatus: 'verified_free',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 16384,
    notes: 'Supports OCR, VQA, reasoning, tool calling, and streaming using max_completion_tokens.',
  },
  {
    id: 'groq/meta-llama/llama-4-scout-17b-16e-instruct',
    provider: 'groq',
    modelId: 'meta-llama/llama-4-scout-17b-16e-instruct',
    label: 'Groq Llama 4 Scout 17B (Free Vision)',
    freeTierStatus: 'verified_free',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 8192,
    notes: 'Fast native vision model on Groq free tier.',
  },
  {
    id: 'groq/llama-3.3-70b-versatile',
    provider: 'groq',
    modelId: 'llama-3.3-70b-versatile',
    label: 'Groq Llama 3.3 70B Versatile (Free Text)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 32768,
    notes: 'High-capability text & tool model on Groq free tier.',
  },
  {
    id: 'groq/openai/gpt-oss-120b',
    provider: 'groq',
    modelId: 'openai/gpt-oss-120b',
    label: 'Groq GPT-OSS 120B (Free Reasoning)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 65536,
    notes: 'Large open-weight reasoning model on Groq.',
  },
  {
    id: 'groq/llama-3.1-8b-instant',
    provider: 'groq',
    modelId: 'llama-3.1-8b-instant',
    label: 'Groq Llama 3.1 8B Instant (Free Fast)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 8192,
    notes: 'Ultra-low-latency Groq chat model.',
  },
  {
    id: 'gemini/gemini-2.5-flash',
    provider: 'gemini',
    modelId: GEMINI_PRIMARY_MODEL_ID,
    label: 'Google Gemini 2.5 Flash (Free Tier + Vision/PDF)',
    freeTierStatus: 'verified_free',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 1048576,
    maxOutputTokens: 65536,
    notes: '1M context, 65K output, strong OCR, diagram reading, reasoning, and tool calling.',
  },
  {
    id: 'nvidia/mistralai/mistral-7b-instruct-v0.3',
    provider: 'nvidia',
    modelId: NVIDIA_MISTRAL_MODEL_ID,
    label: 'NVIDIA NIM Mistral 7B v0.3 (Free Dev Prototyping)',
    freeTierStatus: 'free_prototyping',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 32768,
    maxOutputTokens: 4096,
    notes: 'Free non-commercial developer prototyping; undocumented dynamic rate limits.',
  },
  {
    id: 'ministral/ministral-8b-2512',
    provider: 'ministral',
    modelId: MISTRAL_CURRENT_MODEL_ID,
    label: 'Mistral Official ministral-8b-2512 (Paid Billing Required)',
    freeTierStatus: 'paid_api',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 262144,
    maxOutputTokens: 32768,
    notes: 'Replacement for deprecated ministral-8b-2410; live Mistral API requires active paid billing.',
  },
];

export interface ModelRoutingContext {
  endpointName?: string;
  taskType?: TaskComplexityTier | string;
  modelOverride?: string;
  userRole?: string;
  mode?: string;
  persona?: string;
  contextLength?: number;
  historyLength?: number;
}

export interface AIPerformanceTelemetry {
  requestId: string;
  providerUsed: AIProviderName;
  modelUsed: string;
  complexityTier: TaskComplexityTier;
  requestStart: number;
  firstTokenLatencyMs: number | null;
  totalGenerationTimeMs: number;
  retries: number;
  fallbackTriggered: boolean;
  fallbackFromModel?: string;
  finishReason?: string;
  truncated?: boolean;
  streamed: boolean;
}

export interface AICompletionOptions {
  systemInstruction?: string;
  prompt: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  temperature?: number;
  jsonMode?: boolean;
  modelOverride?: string;
  maxTokens?: number;
  endpointName?: string;
  taskType?: TaskComplexityTier | string;
  requestId?: string;
  userRole?: string;
  mode?: string;
  persona?: string;
  contextLength?: number;
  reasoningMode?: boolean;
  images?: { name?: string; mimeType: string; data: string }[];
}

export function getMinistralApiKey(): string {
  return (process.env.MINISTRAL_API_KEY || process.env.MISTRAL_API_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '');
}

export function getGroqApiKey(): string {
  return (process.env.GROQ_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

// Security rule: Z.ai key is strictly read from server-side ZAI_API_KEY (never VITE_ZAI_API_KEY).
export function getZaiApiKey(): string {
  return (process.env.ZAI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

export function getNvidiaNimApiKey(): string {
  return (process.env.NVIDIA_NIM_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

// Active Groq models (deprecated IDs removed)
export const groqModels = [
  'llama-3.1-8b-instant',
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'llama-3.3-70b-versatile',
];

export const groqVisionModels = [
  'qwen/qwen3.8-27b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
];

let groqModelIndex = 0;
export function getNextGroqModel(): string {
  const model = groqModels[groqModelIndex % groqModels.length];
  groqModelIndex++;
  return model;
}

const GROQ_MAX_OUTPUT_MAP: Record<string, number> = {
  'llama-3.1-8b-instant': 8192,
  'llama-3.3-70b-versatile': 32768,
  'openai/gpt-oss-120b': 65536,
  'qwen/qwen3.8-27b': 16384,
  'meta-llama/llama-4-scout-17b-16e-instruct': 8192,
};

export function isVisionCapableModel(provider: AIProviderName, model: string): boolean {
  const m = String(model || '').toLowerCase().trim();
  if (provider === 'gemini') return m.includes('gemini-2.5-flash');
  if (provider === 'zai') return m.includes('glm-4.6v') || /glm-4\.\d+v/.test(m);
  if (provider === 'groq') {
    return m === 'qwen/qwen3.8-27b' || m === 'meta-llama/llama-4-scout-17b-16e-instruct';
  }
  if (provider === 'ministral') {
    return m.includes('2512') || m.includes('pixtral');
  }
  return false;
}

function resolveGroqModel(modelOverride?: string, hasImages = false): { model: string; explicitModelSelected: boolean } {
  if (modelOverride && typeof modelOverride === 'string') {
    const lower = modelOverride.trim().toLowerCase();
    if (lower.includes('llama-4-scout')) return { model: 'meta-llama/llama-4-scout-17b-16e-instruct', explicitModelSelected: true };
    if (lower.includes('llama-3.3-70b')) return { model: 'llama-3.3-70b-versatile', explicitModelSelected: true };
    if (lower.includes('llama-3.1-8b')) return { model: 'llama-3.1-8b-instant', explicitModelSelected: true };
    if (lower.includes('gpt-oss')) return { model: 'openai/gpt-oss-120b', explicitModelSelected: true };
    if (lower.includes('qwen')) return { model: 'qwen/qwen3.8-27b', explicitModelSelected: true };
    if (lower.includes('llama')) return { model: hasImages ? 'meta-llama/llama-4-scout-17b-16e-instruct' : 'llama-3.1-8b-instant', explicitModelSelected: true };
  }
  return {
    model: hasImages ? 'qwen/qwen3.8-27b' : getNextGroqModel(),
    explicitModelSelected: false,
  };
}

function resolveZaiModel(modelOverride?: string, hasImages = false): { model: string; explicitModelSelected: boolean } {
  const lower = String(modelOverride || '').trim().toLowerCase();
  if (lower.includes('glm-4.6v')) return { model: ZAI_VISION_MODEL_ID, explicitModelSelected: true };
  if (lower.includes('glm-4.5-flash')) return { model: ZAI_SECONDARY_MODEL_ID, explicitModelSelected: true };
  if (lower.includes('glm-4.7-flash')) return { model: ZAI_MODEL_ID, explicitModelSelected: true };
  return {
    model: hasImages ? ZAI_VISION_MODEL_ID : ZAI_MODEL_ID,
    explicitModelSelected: false,
  };
}

function parseExplicitProviderOverride(modelOverride?: string): AIProviderName | null {
  const o = String(modelOverride || '').trim().toLowerCase();
  if (!o || o === 'auto') return null;
  if (o.startsWith('nvidia/') || o.includes('mistral-7b-instruct') || o.includes('nvidia')) return 'nvidia';
  if (o.startsWith('gemini') || o.includes('gemini-')) return 'gemini';
  if (o === 'zai' || o.startsWith('zai/') || o.includes('glm-4.7') || o.includes('glm-4.5') || o.includes('glm-4.6v')) return 'zai';
  if (o.includes('groq') || o.includes('llama') || o.includes('qwen') || o.includes('gpt-oss')) return 'groq';
  if (o.includes('ministral') || o.includes('mistral')) return 'ministral';
  return null;
}

function isShortPrompt(prompt: string): boolean {
  const clean = (prompt || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 20 && clean.length < 200) {
    const lower = clean.toLowerCase();
    const longAndComplexPatterns = [
      /\b(revision\s*guide|study\s*guide|complete\s*guide|comprehensive\s*guide|exam\s*prep|masterclass)\b/i,
      /\b(essay|long\s*answer|long\s*reasoning|long\s*class|long\s*explanation|long\s*note|in\s+detail|detailed|in[\s-]*depth|deep\s*dive|comprehensive|thorough|thoroughly|elaborate|full\s*explanation|step[\s-]*by[\s-]*step|walk\s+me\s+through|breakdown|break\s+down)\b/i,
      /\b(analysis|analyze|analyse|critically|evaluate|compare\s+and\s+contrast|comparative\s+analysis|correlate|regression|root\s+cause|detailed\s+academic\s+report|school-wide\s+analytics)\b/i,
      /\b(multi[\s-]*chapter|chapters?|units?|modules?|syllabus|curriculum)\b/i,
      /\b(\d+\s*(chapters?|topics?|units?|lessons?|modules?))\b/i,
      /\b(two|three|four|five|six|multiple|all|entire|full|whole)\s+(chapters?|topics?|units?|lessons?|modules?)\b/i,
      /\b(prove|proof|derive|derivation|theorem|calculus|integral|differential|eigenvalue|matrix|trigonometric\s+identity|quadratic\s+formula\s+proof|quantum|thermodynamics|stoichiometry|electrochemistry|organic\s+synthesis|system\s+of\s+equations|simultaneous\s+equations|vector\s+calculus)\b/i,
    ];
    return !longAndComplexPatterns.some((regex) => regex.test(lower));
  }
  return false;
}

export function isLongOrComplexPrompt(prompt: string, ctx?: ModelRoutingContext): boolean {
  const clean = (prompt || '').trim();
  const lower = clean.toLowerCase();
  const taskType = (ctx?.taskType || '').toLowerCase();
  const mode = (ctx?.mode || '').toLowerCase();

  if (
    parseExplicitProviderOverride(ctx?.modelOverride) !== null ||
    taskType === 'short' ||
    taskType === 'general' ||
    taskType === 'fast' ||
    taskType === 'tool' ||
    taskType === 'zai'
  ) {
    return false;
  }

  if (isShortPrompt(clean)) return false;
  if (taskType === 'complex') return !isShortPrompt(clean);
  if (clean.length > 2500) return true;
  if (mode.includes('step') || mode.includes('deep') || mode.includes('reasoning')) return true;

  const longAndComplexPatterns = [
    /\b(revision\s*guide|study\s*guide|complete\s*guide|comprehensive\s*guide|exam\s*prep|masterclass)\b/i,
    /\b(essay|long\s*answer|long\s*reasoning|long\s*class|long\s*explanation|long\s*note|in\s+detail|detailed|in[\s-]*depth|deep\s*dive|comprehensive|thorough|thoroughly|elaborate|full\s*explanation|step[\s-]*by[\s-]*step|walk\s+me\s+through|breakdown|break\s+down)\b/i,
    /\b(analysis|analyze|analyse|critically|evaluate|compare\s+and\s+contrast|comparative\s+analysis|correlate|regression|root\s+cause|detailed\s+academic\s+report|school-wide\s+analytics)\b/i,
    /\b(multi[\s-]*chapter|chapters?|units?|modules?|syllabus|curriculum)\b/i,
    /\b(\d+\s*(chapters?|topics?|units?|lessons?|modules?))\b/i,
    /\b(two|three|four|five|six|multiple|all|entire|full|whole)\s+(chapters?|topics?|units?|lessons?|modules?)\b/i,
    /\b(prove|proof|derive|derivation|theorem|calculus|integral|differential|eigenvalue|matrix|trigonometric\s+identity|quadratic\s+formula\s+proof|quantum|thermodynamics|stoichiometry|electrochemistry|organic\s+synthesis|system\s+of\s+equations|simultaneous\s+equations|vector\s+calculus)\b/i,
  ];
  return longAndComplexPatterns.some((regex) => regex.test(lower));
}

function chooseDefaultGeneralFreeProvider(): { provider: AIProviderName; model: string } {
  // Never silently pick paid Mistral by default. Prefer free Z.ai (GLM-4.7-Flash), Gemini, or Groq 70B.
  if (getZaiApiKey()) return { provider: 'zai', model: ZAI_MODEL_ID };
  if (getGeminiApiKey()) return { provider: 'gemini', model: GEMINI_PRIMARY_MODEL_ID };
  if (getGroqApiKey()) return { provider: 'groq', model: 'llama-3.3-70b-versatile' };
  return { provider: 'zai', model: ZAI_MODEL_ID };
}

export function classifyTaskComplexity(
  prompt: string,
  ctx?: ModelRoutingContext
): { provider: AIProviderName; model: string; tier: TaskComplexityTier } {
  const cleanPrompt = (prompt || '').trim();
  const lower = cleanPrompt.toLowerCase();
  const taskType = (ctx?.taskType || '').toLowerCase();
  const mode = (ctx?.mode || '').toLowerCase();
  const endpoint = (ctx?.endpointName || '').toLowerCase();

  // 1. Explicit provider/model overrides (authoritative)
  const explicit = parseExplicitProviderOverride(ctx?.modelOverride);
  if (explicit === 'groq') {
    return { provider: 'groq', model: resolveGroqModel(ctx?.modelOverride).model, tier: 'short' };
  }
  if (explicit === 'zai') {
    return {
      provider: 'zai',
      model: resolveZaiModel(ctx?.modelOverride).model,
      tier: taskType === 'complex' ? 'complex' : 'general',
    };
  }
  if (explicit === 'gemini') {
    const mLower = String(ctx?.modelOverride || '').toLowerCase();
    return {
      provider: 'gemini',
      model: mLower.includes('lite') ? GEMINI_LITE_MODEL_ID : GEMINI_PRIMARY_MODEL_ID,
      tier: taskType === 'complex' ? 'complex' : 'general',
    };
  }
  if (explicit === 'nvidia') {
    return { provider: 'nvidia', model: NVIDIA_MISTRAL_MODEL_ID, tier: 'general' };
  }
  if (explicit === 'ministral') {
    const oLower = String(ctx?.modelOverride || '').toLowerCase();
    const model = oLower.includes('14b')
      ? 'ministral-14b-2512'
      : oLower.includes('3b')
      ? 'ministral-3b-2512'
      : MISTRAL_CURRENT_MODEL_ID;
    return { provider: 'ministral', model, tier: 'general' };
  }

  // 2. TaskType routing (never silently picks paid Mistral)
  if (taskType === 'zai') return { provider: 'zai', model: ZAI_MODEL_ID, tier: 'general' };
  if (taskType === 'complex' && !isShortPrompt(cleanPrompt)) {
    const def = chooseDefaultGeneralFreeProvider();
    return { ...def, tier: 'complex' };
  }
  if (taskType === 'short') return { provider: 'groq', model: resolveGroqModel(ctx?.modelOverride).model, tier: 'short' };
  if (taskType === 'fast') return { provider: 'groq', model: resolveGroqModel(ctx?.modelOverride).model, tier: 'fast' };
  if (taskType === 'general') {
    const def = chooseDefaultGeneralFreeProvider();
    return { ...def, tier: 'general' };
  }
  if (taskType === 'tool' || taskType === 'orion_command') {
    const def = chooseDefaultGeneralFreeProvider();
    return { ...def, tier: 'tool' };
  }

  // 3. Long / complex reasoning -> Z.ai GLM-4.7-Flash (131K output) / Gemini / Groq 70B
  if (isLongOrComplexPrompt(cleanPrompt, ctx)) {
    const def = chooseDefaultGeneralFreeProvider();
    return { ...def, tier: 'complex' };
  }

  // 4. Structured / JSON / Diagram / Flashcard tasks
  if (
    endpoint.includes('json') ||
    endpoint.includes('diagram') ||
    endpoint.includes('mermaid') ||
    endpoint.includes('3d') ||
    endpoint.includes('flashcard') ||
    lower.includes('raw json format') ||
    lower.includes('structured output')
  ) {
    const def = chooseDefaultGeneralFreeProvider();
    return { ...def, tier: 'tool' };
  }

  if (mode === 'short') return { provider: 'groq', model: getNextGroqModel(), tier: 'short' };
  if (mode === 'general') {
    const def = chooseDefaultGeneralFreeProvider();
    return { ...def, tier: 'general' };
  }

  // 5. Default quick chat
  if (!getGroqApiKey() && getZaiApiKey()) {
    return { provider: 'zai', model: ZAI_MODEL_ID, tier: 'fast' };
  }
  if (!getGroqApiKey() && getGeminiApiKey()) {
    return { provider: 'gemini', model: GEMINI_PRIMARY_MODEL_ID, tier: 'fast' };
  }
  return { provider: 'groq', model: getNextGroqModel(), tier: 'fast' };
}

export function extractTextFromChoice(choice: any, rootData?: any): string {
  if (!choice && !rootData) return '';
  const msg = choice?.message || choice?.delta || choice || {};

  if (msg && msg.content !== undefined && msg.content !== null) {
    if (typeof msg.content === 'string' && msg.content.trim()) {
      return msg.content.trim();
    }
    if (Array.isArray(msg.content)) {
      const textParts = msg.content
        .map((part: any) => (typeof part === 'string' ? part : part?.text || part?.content || part?.output_text || ''))
        .filter(Boolean);
      const joined = textParts.join('').trim();
      if (joined) return joined;
    }
  }

  if (msg && typeof msg.output_text === 'string' && msg.output_text.trim()) return msg.output_text.trim();
  if (typeof choice?.output_text === 'string' && choice.output_text.trim()) return choice.output_text.trim();
  if (typeof rootData?.output_text === 'string' && rootData.output_text.trim()) return rootData.output_text.trim();
  if (typeof choice?.text === 'string' && choice.text.trim()) return choice.text.trim();
  return '';
}

export function extractStreamingToken(choice: any): string {
  if (!choice) return '';
  const delta = choice.delta || choice.message || choice;
  if (!delta) return '';

  if (typeof delta.content === 'string' && delta.content.length > 0) return delta.content;
  if (Array.isArray(delta.content)) {
    const joined = delta.content
      .map((part: any) => (typeof part === 'string' ? part : part?.text || part?.content || ''))
      .join('');
    if (joined.length > 0) return joined;
  }
  // Never emit internal reasoning_content traces to users
  if (typeof delta.output_text === 'string' && delta.output_text.length > 0) return delta.output_text;
  if (typeof choice.output_text === 'string' && choice.output_text.length > 0) return choice.output_text;
  if (typeof choice.text === 'string' && choice.text.length > 0) return choice.text;
  return '';
}

function buildMessagesArray(
  systemInstruction: string,
  prompt: string,
  history: { role: 'user' | 'assistant'; content: string }[] = [],
  images?: { name?: string; mimeType: string; data: string }[]
): any[] {
  let cleanPrompt = prompt;
  const messages: any[] = [];
  if (systemInstruction) {
    messages.push({ role: 'system', content: systemInstruction });
  }

  for (const msg of history.slice(-10)) {
    if (msg && msg.content) {
      messages.push({
        role: msg.role === 'assistant' ? 'assistant' : 'user',
        content: String(msg.content),
      });
    }
  }

  if (images && images.length > 0) {
    const userContentParts: any[] = [{ type: 'text', text: cleanPrompt }];
    for (const img of images) {
      const dataUrl = img.data.startsWith('data:')
        ? img.data
        : `data:${img.mimeType || 'image/jpeg'};base64,${img.data}`;
      userContentParts.push({ type: 'image_url', image_url: { url: dataUrl } });
    }
    messages.push({ role: 'user', content: userContentParts });
  } else {
    const imageMatch = prompt.match(/Image Data: (data:(image\/[a-zA-Z+.-]+);base64,([A-Za-z0-9+/=\s\r\n]+))/);
    if (imageMatch) {
      const imageUrl = imageMatch[1].trim();
      cleanPrompt = prompt.replace(/Image Data: data:image\/[a-zA-Z+.-]+;base64,[A-Za-z0-9+/=\s\r\n]+/, '[Attached Diagram/Image]');
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: cleanPrompt },
          { type: 'image_url', image_url: { url: imageUrl } },
        ],
      });
    } else {
      messages.push({ role: 'user', content: cleanPrompt });
    }
  }

  return messages;
}

function extractNormalizedImages(prompt: string, images?: { name?: string; mimeType: string; data: string }[]) {
  const out: { mimeType: string; cleanBase64: string }[] = [];
  if (Array.isArray(images)) {
    for (const img of images) {
      if (!img?.data) continue;
      const m = String(img.data).match(/^data:([^;]+);base64,(.+)$/s);
      if (m) {
        out.push({ mimeType: m[1] || img.mimeType || 'image/jpeg', cleanBase64: m[2].replace(/\s+/g, '') });
      } else {
        out.push({ mimeType: img.mimeType || 'image/jpeg', cleanBase64: String(img.data).replace(/\s+/g, '') });
      }
    }
  }
  const inlineMatch = String(prompt || '').match(/Image Data: data:(image\/[a-zA-Z+.-]+);base64,([A-Za-z0-9+/=\s\r\n]+)/);
  if (inlineMatch && out.length === 0) {
    out.push({ mimeType: inlineMatch[1], cleanBase64: inlineMatch[2].replace(/\s+/g, '') });
  }
  return out;
}

function getProviderEndpointAndKey(provider: AIProviderName): { apiUrl: string; apiKey: string; envName: string } {
  if (provider === 'ministral') {
    return { apiUrl: 'https://api.mistral.ai/v1/chat/completions', apiKey: getMinistralApiKey(), envName: 'MINISTRAL_API_KEY' };
  }
  if (provider === 'zai') {
    return { apiUrl: ZAI_CHAT_COMPLETIONS_URL, apiKey: getZaiApiKey(), envName: 'ZAI_API_KEY' };
  }
  if (provider === 'nvidia') {
    return { apiUrl: 'https://integrate.api.nvidia.com/v1/chat/completions', apiKey: getNvidiaNimApiKey(), envName: 'NVIDIA_NIM_API_KEY' };
  }
  if (provider === 'gemini') {
    return { apiUrl: 'https://generativelanguage.googleapis.com', apiKey: getGeminiApiKey(), envName: 'GEMINI_API_KEY' };
  }
  return { apiUrl: 'https://api.groq.com/openai/v1/chat/completions', apiKey: getGroqApiKey(), envName: 'GROQ_API_KEY' };
}

function getMaxOutputForProviderModel(provider: AIProviderName, model: string, requestedBudget: number): number {
  if (provider === 'groq') {
    const cap = GROQ_MAX_OUTPUT_MAP[model] || 8192;
    return Math.min(Math.max(requestedBudget, 300), cap);
  }
  if (provider === 'zai') {
    const cap = model.includes('4.6v') ? 16384 : model.includes('4.5') ? 98304 : 131072;
    return Math.min(Math.max(requestedBudget, 300), cap);
  }
  if (provider === 'gemini') {
    return Math.min(Math.max(requestedBudget, 300), 65536);
  }
  if (provider === 'nvidia') {
    return Math.min(Math.max(requestedBudget, 300), 4096);
  }
  return Math.min(Math.max(requestedBudget, 300), 32768);
}

function isTransientZaiFailure(err: any): boolean {
  const status = Number(err?.status || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('overload') ||
    msg.includes('rate limit') ||
    msg.includes('busy') ||
    msg.includes('1302') ||
    msg.includes('1305') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('high concurrency') ||
    msg.includes('timed out')
  );
}

function enhanceProviderError(provider: AIProviderName, model: string, status: number, rawBody: string, statusText: string): any {
  let friendly = `${provider} HTTP ${status}: ${rawBody || statusText}`;
  if (
    provider === 'ministral' &&
    (status === 401 || status === 402 || status === 403 || /subscription|billing|plan|tier|payment/i.test(rawBody))
  ) {
    friendly = `Mistral API (${model}) requires an active paid billing/subscription plan (${status}). Select Z.ai (GLM-4.7 Flash), Groq, Gemini 2.5 Flash, or NVIDIA NIM (Mistral 7B v0.3 prototyping) for verified free-tier inference.`;
  }
  const err: any = new Error(friendly);
  err.status = status;
  err.providerUsed = provider;
  err.modelUsed = model;
  return err;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function resolveDefaultVisionTarget(
  explicitProvider: AIProviderName | null,
  modelOverride: string | undefined,
  routing: { provider: AIProviderName; model: string }
): { provider: AIProviderName; model: string } {
  const overrideLower = String(modelOverride || '').toLowerCase();

  if (explicitProvider) {
    if (explicitProvider === 'nvidia') {
      throw Object.assign(
        new Error(`Text-only model ${NVIDIA_MISTRAL_MODEL_ID} on NVIDIA NIM does not support image input. Choose Z.ai GLM-4.6V Flash, Gemini 2.5 Flash, Groq Qwen 3.8 27B, or Llama 4 Scout.`),
        { status: 400, providerUsed: 'nvidia', modelUsed: NVIDIA_MISTRAL_MODEL_ID }
      );
    }
    if (explicitProvider === 'zai') {
      const z = resolveZaiModel(modelOverride, true);
      if (z.explicitModelSelected && !isVisionCapableModel('zai', z.model)) {
        throw Object.assign(
          new Error(`Text-only model ${z.model} does not support image input. Use ${ZAI_VISION_MODEL_ID} for Z.ai vision requests.`),
          { status: 400, providerUsed: 'zai', modelUsed: z.model }
        );
      }
      return { provider: 'zai', model: ZAI_VISION_MODEL_ID };
    }
    if (explicitProvider === 'groq') {
      const g = resolveGroqModel(modelOverride, true);
      if (g.explicitModelSelected && !isVisionCapableModel('groq', g.model)) {
        throw Object.assign(
          new Error(`Text-only Groq model ${g.model} does not support image input. Use qwen/qwen3.8-27b or meta-llama/llama-4-scout-17b-16e-instruct.`),
          { status: 400, providerUsed: 'groq', modelUsed: g.model }
        );
      }
      return { provider: 'groq', model: g.model };
    }
    if (explicitProvider === 'gemini') {
      return { provider: 'gemini', model: overrideLower.includes('lite') ? GEMINI_LITE_MODEL_ID : GEMINI_PRIMARY_MODEL_ID };
    }
    return { provider: explicitProvider, model: routing.model };
  }

  // Auto vision selection across verified configured vision providers
  if (getGeminiApiKey()) return { provider: 'gemini', model: GEMINI_PRIMARY_MODEL_ID };
  if (getZaiApiKey()) return { provider: 'zai', model: ZAI_VISION_MODEL_ID };
  if (getGroqApiKey()) return { provider: 'groq', model: 'qwen/qwen3.8-27b' };
  if (getMinistralApiKey()) return { provider: 'ministral', model: MISTRAL_CURRENT_MODEL_ID };
  throw Object.assign(
    new Error('No vision-capable AI provider is configured on the server (GEMINI_API_KEY, ZAI_API_KEY, or GROQ_API_KEY).'),
    { status: 500 }
  );
}

export async function generateAICompletionWithTelemetry(
  param1: string | AICompletionOptions,
  param2?: string,
  param3: any[] = []
): Promise<{ text: string; telemetry: AIPerformanceTelemetry }> {
  const options: AICompletionOptions =
    typeof param1 === 'string'
      ? { systemInstruction: param1, prompt: param2 || '', history: param3 }
      : param1;

  const {
    systemInstruction = 'You are a supportive, high-clarity academic tutor for Veylentra.',
    prompt,
    history = [],
    temperature = 0.6,
    jsonMode = false,
    modelOverride,
    maxTokens,
    endpointName = 'VeylentraAI',
    taskType,
    requestId = 'req_' + Math.random().toString(36).substring(2, 10),
    userRole,
    mode,
    persona,
    contextLength,
    images,
  } = options;

  const requestStart = Date.now();
  const hasImages = (Array.isArray(images) && images.length > 0) || /Image Data: data:image\//i.test(prompt || '');
  const explicitProvider = parseExplicitProviderOverride(modelOverride);

  const routing = classifyTaskComplexity(prompt, {
    endpointName,
    taskType,
    modelOverride,
    userRole,
    mode,
    persona,
    contextLength,
  });

  let primaryProvider: AIProviderName = routing.provider;
  let primaryModel: string = routing.model;

  if (hasImages) {
    const visionTarget = resolveDefaultVisionTarget(explicitProvider, modelOverride, routing);
    primaryProvider = visionTarget.provider;
    primaryModel = visionTarget.model;
  }

  let retries = 0;
  const isAcademicTask = taskType === 'complex' || routing.tier === 'complex';
  const messages = buildMessagesArray(systemInstruction, prompt, history, images);
  const normalizedImages = hasImages ? extractNormalizedImages(prompt, images) : [];
  const effectiveMaxTokens = maxTokens
    ? Math.max(maxTokens, 300)
    : routing.tier === 'short' || routing.tier === 'fast'
    ? 8192
    : 32768;

  async function callSingleModel(
    p: AIProviderName,
    m: string,
    currentMessages: any[],
    budget: number,
    allowJsonFormat = jsonMode
  ): Promise<{ text: string; finishReason: string; provider: AIProviderName; model: string }> {
    const { apiUrl, apiKey, envName } = getProviderEndpointAndKey(p);
    if (!apiKey) {
      throw Object.assign(new Error(`${envName} is not configured on the server.`), {
        status: 500,
        providerUsed: p,
        modelUsed: m,
      });
    }

    const clampedBudget = getMaxOutputForProviderModel(p, m, budget);

    if (p === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const contents: any[] = [];
      for (const h of history.slice(-10)) {
        if (h?.content) {
          contents.push({
            role: h.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: String(h.content) }],
          });
        }
      }
      const userParts: any[] = [{ text: String(prompt || '') }];
      for (const img of normalizedImages) {
        userParts.push({ inlineData: { mimeType: img.mimeType, data: img.cleanBase64 } });
      }
      contents.push({ role: 'user', parts: userParts });

      try {
        const resp = await ai.models.generateContent({
          model: m,
          contents,
          config: {
            systemInstruction,
            temperature,
            maxOutputTokens: clampedBudget,
            ...(allowJsonFormat ? { responseMimeType: 'application/json' } : {}),
          },
        });
        const text = String(resp.text || '').trim();
        const finishReason = String(resp.candidates?.[0]?.finishReason || 'stop').toLowerCase();
        return { text, finishReason: finishReason === 'max_tokens' ? 'length' : finishReason, provider: 'gemini', model: m };
      } catch (gErr: any) {
        const status = Number(gErr?.status || 502);
        throw Object.assign(new Error(`gemini (${m}) error: ${gErr?.message || 'Generation failed'}`), {
          status,
          providerUsed: 'gemini',
          modelUsed: m,
        });
      }
    }

    const controller = new AbortController();
    const timeoutMs = p === 'zai' ? 45000 : 35000;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const payloadBody: Record<string, any> = {
      model: m,
      messages: currentMessages,
      temperature,
      ...(allowJsonFormat ? { response_format: { type: 'json_object' } } : {}),
    };
    if (p === 'groq') {
      payloadBody.max_completion_tokens = clampedBudget;
    } else {
      payloadBody.max_tokens = clampedBudget;
    }

    try {
      const resp = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payloadBody),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        if (resp.status === 400 && allowJsonFormat && /response_format|json_object|unsupported/i.test(errBody)) {
          return await callSingleModel(p, m, currentMessages, budget, false);
        }
        throw enhanceProviderError(p, m, resp.status, errBody, resp.statusText);
      }

      const data = await resp.json();
      const text = extractTextFromChoice(data?.choices?.[0], data);
      const finishReason = String(data?.choices?.[0]?.finish_reason || 'stop').toLowerCase();
      return { text, finishReason, provider: p, model: m };
    } catch (fetchErr: any) {
      clearTimeout(timeout);
      if (fetchErr?.providerUsed) throw fetchErr;
      const isTimeout = fetchErr?.name === 'AbortError' || String(fetchErr?.message || '').toLowerCase().includes('abort');
      const err: any = new Error(
        isTimeout ? `${p} request timed out after ${Math.round(timeoutMs / 1000)} seconds.` : fetchErr?.message || `${p} request failed`
      );
      err.status = isTimeout ? 504 : 502;
      err.providerUsed = p;
      err.modelUsed = m;
      throw err;
    }
  }

  async function executeWithZaiPolicy(
    targetModel: string,
    currentMessages: any[],
    budget: number
  ): Promise<{ text: string; finishReason: string; provider: AIProviderName; model: string; fallbackFromModel?: string }> {
    const zaiModels = hasImages
      ? [targetModel]
      : targetModel === ZAI_SECONDARY_MODEL_ID
      ? [ZAI_SECONDARY_MODEL_ID]
      : [ZAI_MODEL_ID, ZAI_SECONDARY_MODEL_ID];

    let lastZaiErr: any = null;
    const isTest = process.env.NODE_ENV === 'test';
    const baseDelay = isTest ? 60 : 350;

    for (let mIdx = 0; mIdx < zaiModels.length; mIdx++) {
      const m = zaiModels[mIdx];
      const maxAttempts = mIdx === 0 && zaiModels.length > 1 ? 2 : 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (mIdx > 0 || attempt > 1) retries++;
        try {
          const res = await callSingleModel('zai', m, currentMessages, budget);
          if (res.text && res.text.trim()) {
            return {
              ...res,
              fallbackFromModel: mIdx > 0 ? zaiModels[0] : undefined,
            };
          }
          lastZaiErr = Object.assign(new Error(`Z.ai (${m}) returned empty content.`), {
            status: 502,
            providerUsed: 'zai',
            modelUsed: m,
          });
        } catch (err: any) {
          lastZaiErr = err;
          if (!isTransientZaiFailure(err)) {
            throw err;
          }
          if (attempt < maxAttempts) {
            await sleep(baseDelay * Math.pow(2, attempt - 1));
          }
        }
      }
      if (mIdx < zaiModels.length - 1) {
        console.warn(`[AI_ROUTER] Z.ai ${m} transient failure; switching internally to ${zaiModels[mIdx + 1]}`);
      }
    }

    const combinedMsg = `Z.ai failed across both ${zaiModels.join(' and ')}: ${lastZaiErr?.message || 'Service unavailable'}`;
    const err: any = new Error(combinedMsg);
    err.status = lastZaiErr?.status || 503;
    err.providerUsed = 'zai';
    err.modelUsed = zaiModels[zaiModels.length - 1];
    throw err;
  }

  async function performCompletion(
    p: AIProviderName,
    m: string,
    currentMessages: any[],
    budget: number
  ): Promise<{ text: string; finishReason: string; provider: AIProviderName; model: string; fallbackFromModel?: string }> {
    // STRICT RULE: Z.ai never falls back to Groq, Mistral, or Gemini. Only internal glm-4.7-flash -> glm-4.5-flash.
    if (p === 'zai') {
      return await executeWithZaiPolicy(m, currentMessages, budget);
    }

    const candidates: Array<{ p: AIProviderName; m: string }> = [{ p, m }];
    if (!explicitProvider) {
      if (p === 'groq') {
        const pool = hasImages ? groqVisionModels : groqModels;
        for (const alt of pool) {
          if (alt !== m) candidates.push({ p: 'groq', m: alt });
        }
        if (getGeminiApiKey()) candidates.push({ p: 'gemini', m: GEMINI_PRIMARY_MODEL_ID });
        if (getZaiApiKey()) candidates.push({ p: 'zai', m: hasImages ? ZAI_VISION_MODEL_ID : ZAI_MODEL_ID });
      } else if (p === 'gemini') {
        if (getZaiApiKey()) candidates.push({ p: 'zai', m: hasImages ? ZAI_VISION_MODEL_ID : ZAI_MODEL_ID });
        if (getGroqApiKey()) candidates.push({ p: 'groq', m: hasImages ? 'qwen/qwen3.8-27b' : 'llama-3.3-70b-versatile' });
      }
    }

    let lastErr: any = null;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!getProviderEndpointAndKey(c.p).apiKey) {
        if (i === 0) {
          const { envName } = getProviderEndpointAndKey(c.p);
          lastErr = Object.assign(new Error(`${envName} is not configured on the server.`), {
            status: 500,
            providerUsed: c.p,
            modelUsed: c.m,
          });
        }
        continue;
      }
      if (i > 0) retries++;
      try {
        const res =
          c.p === 'zai'
            ? await executeWithZaiPolicy(c.m, currentMessages, budget)
            : await callSingleModel(c.p, c.m, currentMessages, budget);
        if (res.text && res.text.trim()) {
          return {
            ...res,
            fallbackFromModel: i > 0 ? m : (res as any).fallbackFromModel,
          };
        }
      } catch (err: any) {
        lastErr = err;
        console.warn(`[AI_ROUTER] Candidate ${c.p} (${c.m}) failed:`, err?.message || err);
      }
    }

    throw lastErr || new Error('No configured AI provider succeeded.');
  }

  let finalFullText = '';
  let activeProvider: AIProviderName = primaryProvider;
  let activeModel = primaryModel;
  let lastFinishReason = 'stop';
  let fallbackFromModel: string | undefined;
  let continuationCount = 0;

  const result = await performCompletion(activeProvider, activeModel, messages, effectiveMaxTokens);
  finalFullText = result.text;
  lastFinishReason = result.finishReason;
  activeProvider = result.provider;
  activeModel = result.model;
  fallbackFromModel = result.fallbackFromModel;

  const maxContinuations = isAcademicTask ? 8 : 2;
  while (lastFinishReason === 'length' && continuationCount < maxContinuations && !jsonMode) {
    continuationCount++;
    const continuationMessages = [
      ...messages,
      { role: 'assistant', content: finalFullText },
      {
        role: 'user',
        content:
          'The previous response was truncated due to output limits. Continue EXACTLY from where you left off without repeating existing sections.',
      },
    ];
    const contResult = await performCompletion(activeProvider, activeModel, continuationMessages, effectiveMaxTokens);
    if (contResult.text) {
      finalFullText += (finalFullText.endsWith('\n') ? '' : '\n') + contResult.text.trim();
      lastFinishReason = contResult.finishReason;
    } else {
      break;
    }
  }

  if (!finalFullText) {
    throw Object.assign(new Error(`${activeProvider} returned empty content.`), {
      status: 502,
      providerUsed: activeProvider,
      modelUsed: activeModel,
    });
  }

  const telemetry: AIPerformanceTelemetry = {
    requestId,
    providerUsed: activeProvider,
    modelUsed: activeModel,
    complexityTier: routing.tier,
    requestStart,
    firstTokenLatencyMs: Date.now() - requestStart,
    totalGenerationTimeMs: Date.now() - requestStart,
    retries,
    fallbackTriggered: Boolean(fallbackFromModel) || activeProvider !== primaryProvider || activeModel !== primaryModel,
    ...(fallbackFromModel ? { fallbackFromModel } : {}),
    finishReason: lastFinishReason,
    truncated: lastFinishReason === 'length',
    streamed: false,
  };

  return { text: finalFullText.trim(), telemetry };
}

export async function generateAICompletion(
  param1: string | AICompletionOptions,
  param2?: string,
  param3: any[] = []
): Promise<string> {
  const result = await generateAICompletionWithTelemetry(param1, param2, param3);
  return result.text;
}

export async function streamAICompletion(
  options: AICompletionOptions,
  callbacks: {
    onMeta?: (meta: { requestId: string; provider: string; model: string; tier: TaskComplexityTier }) => void;
    onToken: (token: string, firstTokenLatencyMs: number) => void;
    onComplete?: (fullText: string, telemetry: AIPerformanceTelemetry) => void;
  },
  abortSignal?: AbortSignal
): Promise<{ text: string; telemetry: AIPerformanceTelemetry }> {
  const {
    systemInstruction = 'You are a supportive, high-clarity academic tutor for Veylentra.',
    prompt,
    history = [],
    temperature = 0.6,
    modelOverride,
    maxTokens,
    endpointName = 'AIChatStream',
    taskType,
    requestId = 'req_' + Math.random().toString(36).substring(2, 10),
    userRole,
    mode,
    persona,
    contextLength,
    images,
  } = options;

  const requestStart = Date.now();
  const hasImages = (Array.isArray(images) && images.length > 0) || /Image Data: data:image\//i.test(prompt || '');
  const explicitProvider = parseExplicitProviderOverride(modelOverride);
  const routing = classifyTaskComplexity(prompt, {
    endpointName,
    taskType,
    modelOverride,
    userRole,
    mode,
    persona,
    contextLength,
  });

  let primaryProvider: AIProviderName = routing.provider;
  let primaryModel = routing.model;
  if (hasImages) {
    const v = resolveDefaultVisionTarget(explicitProvider, modelOverride, routing);
    primaryProvider = v.provider;
    primaryModel = v.model;
  }

  let retries = 0;
  const messages = buildMessagesArray(systemInstruction, prompt, history, images);
  const normalizedImages = hasImages ? extractNormalizedImages(prompt, images) : [];
  const effectiveMaxTokens = maxTokens
    ? Math.max(maxTokens, 300)
    : routing.tier === 'short' || routing.tier === 'fast'
    ? 8192
    : 32768;

  async function tryStreamOnce(
    p: AIProviderName,
    m: string
  ): Promise<{ fullText: string; firstTokenLatencyMs: number | null; finishReason: string; tokensEmitted: boolean }> {
    const { apiUrl: targetUrl, apiKey, envName } = getProviderEndpointAndKey(p);
    if (!apiKey) {
      throw Object.assign(new Error(`${envName} environment variable is not configured on the server.`), {
        status: 500,
        providerUsed: p,
        modelUsed: m,
      });
    }

    const budget = getMaxOutputForProviderModel(p, m, effectiveMaxTokens);

    if (p === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const contents: any[] = [];
      for (const h of history.slice(-10)) {
        if (h?.content) contents.push({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(h.content) }] });
      }
      const userParts: any[] = [{ text: String(prompt || '') }];
      for (const img of normalizedImages) userParts.push({ inlineData: { mimeType: img.mimeType, data: img.cleanBase64 } });
      contents.push({ role: 'user', parts: userParts });

      callbacks.onMeta?.({ requestId, provider: p, model: m, tier: routing.tier });
      const streamResp = await ai.models.generateContentStream({
        model: m,
        contents,
        config: { systemInstruction, temperature, maxOutputTokens: budget },
      });
      let fullText = '';
      let firstTokenLatencyMs: number | null = null;
      let finishReason = 'stop';
      for await (const chunk of streamResp) {
        if (abortSignal?.aborted) break;
        const tok = String(chunk.text || '');
        if (tok) {
          if (firstTokenLatencyMs === null) firstTokenLatencyMs = Date.now() - requestStart;
          fullText += tok;
          callbacks.onToken(tok, firstTokenLatencyMs);
        }
        const fr = chunk.candidates?.[0]?.finishReason;
        if (fr) finishReason = String(fr).toLowerCase() === 'max_tokens' ? 'length' : String(fr).toLowerCase();
      }
      return { fullText, firstTokenLatencyMs, finishReason, tokensEmitted: fullText.length > 0 };
    }

    const requestController = new AbortController();
    const timeoutId = setTimeout(() => requestController.abort(), p === 'zai' ? 45000 : 35000);
    const onExternalAbort = () => requestController.abort();
    abortSignal?.addEventListener('abort', onExternalAbort, { once: true });

    const reqBody: Record<string, any> = {
      model: m,
      messages,
      temperature,
      stream: true,
    };
    if (p === 'groq') {
      reqBody.max_completion_tokens = budget;
    } else {
      reqBody.max_tokens = budget;
    }

    let response: Response;
    try {
      response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(reqBody),
        signal: requestController.signal,
      });
    } catch (fetchErr: any) {
      clearTimeout(timeoutId);
      abortSignal?.removeEventListener('abort', onExternalAbort);
      const err: any = new Error(
        fetchErr?.name === 'AbortError'
          ? `${p} stream request timed out.`
          : fetchErr?.message || `${p} stream request failed`
      );
      err.status = fetchErr?.name === 'AbortError' ? 504 : 502;
      err.providerUsed = p;
      err.modelUsed = m;
      throw err;
    }
    clearTimeout(timeoutId);
    abortSignal?.removeEventListener('abort', onExternalAbort);

    if (!response.ok || !response.body) {
      const errBody = await response.text().catch(() => '');
      throw enhanceProviderError(p, m, response.status, errBody, response.statusText);
    }

    callbacks.onMeta?.({ requestId, provider: p, model: m, tier: routing.tier });

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
      const data = await response.json();
      const choice = data.choices?.[0];
      const text = extractTextFromChoice(choice, data);
      const finishReason = String(choice?.finish_reason || data?.finish_reason || 'stop').toLowerCase();
      if (!text) return { fullText: '', firstTokenLatencyMs: null, finishReason, tokensEmitted: false };
      const firstTokenLatencyMs = Date.now() - requestStart;
      callbacks.onToken(text, firstTokenLatencyMs);
      return { fullText: text, firstTokenLatencyMs, finishReason, tokensEmitted: true };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';
    let firstTokenLatencyMs: number | null = null;
    let lastChoice: any = null;

    try {
      while (true) {
        if (abortSignal?.aborted) {
          await reader.cancel().catch(() => {});
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || !line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            const choice = parsed.choices?.[0];
            if (choice) lastChoice = choice;
            const token = extractStreamingToken(choice);
            if (token.length > 0) {
              if (firstTokenLatencyMs === null) firstTokenLatencyMs = Date.now() - requestStart;
              fullText += token;
              callbacks.onToken(token, firstTokenLatencyMs);
            }
          } catch {}
        }
      }
    } catch (streamErr: any) {
      if (fullText.length > 0) {
        // Never retry after tokens were already emitted to client
        return { fullText, firstTokenLatencyMs, finishReason: 'error_partial', tokensEmitted: true };
      }
      throw Object.assign(new Error(streamErr?.message || `${p} stream interrupted`), {
        status: 502,
        providerUsed: p,
        modelUsed: m,
      });
    }

    const finishReason = String(lastChoice?.finish_reason || 'stop').toLowerCase();
    return { fullText, firstTokenLatencyMs, finishReason, tokensEmitted: fullText.length > 0 };
  }

  const streamPlan: Array<{ p: AIProviderName; m: string }> = [];
  if (primaryProvider === 'zai') {
    if (hasImages) {
      streamPlan.push({ p: 'zai', m: primaryModel });
    } else if (primaryModel === ZAI_SECONDARY_MODEL_ID) {
      streamPlan.push({ p: 'zai', m: ZAI_SECONDARY_MODEL_ID });
    } else {
      streamPlan.push({ p: 'zai', m: ZAI_MODEL_ID }, { p: 'zai', m: ZAI_SECONDARY_MODEL_ID });
    }
  } else if (explicitProvider) {
    streamPlan.push({ p: primaryProvider, m: primaryModel });
  } else if (primaryProvider === 'gemini') {
    streamPlan.push({ p: 'gemini', m: primaryModel });
    if (getZaiApiKey()) streamPlan.push({ p: 'zai', m: hasImages ? ZAI_VISION_MODEL_ID : ZAI_MODEL_ID });
    if (getGroqApiKey()) streamPlan.push({ p: 'groq', m: hasImages ? 'qwen/qwen3.8-27b' : 'llama-3.3-70b-versatile' });
  } else {
    const pool = hasImages ? groqVisionModels : groqModels;
    for (const gm of [primaryModel, ...pool.filter((m) => m !== primaryModel)]) {
      streamPlan.push({ p: 'groq', m: gm });
    }
    if (getGeminiApiKey()) streamPlan.push({ p: 'gemini', m: GEMINI_PRIMARY_MODEL_ID });
    if (getZaiApiKey()) streamPlan.push({ p: 'zai', m: hasImages ? ZAI_VISION_MODEL_ID : ZAI_MODEL_ID });
  }

  let streamResult: { fullText: string; firstTokenLatencyMs: number | null; finishReason: string } | null = null;
  let finalProvider: AIProviderName = primaryProvider;
  let activeModel = primaryModel;
  let lastStreamErr: any = null;
  let fallbackFromModel: string | undefined;

  for (let i = 0; i < streamPlan.length; i++) {
    const candidate = streamPlan[i];
    if (!getProviderEndpointAndKey(candidate.p).apiKey) {
      if (i === 0) {
        const { envName } = getProviderEndpointAndKey(candidate.p);
        lastStreamErr = Object.assign(new Error(`${envName} environment variable is not configured on the server.`), {
          status: 500,
          providerUsed: candidate.p,
          modelUsed: candidate.m,
        });
      }
      continue;
    }
    if (i > 0) retries++;
    finalProvider = candidate.p;
    activeModel = candidate.m;
    try {
      const attempt = await tryStreamOnce(candidate.p, candidate.m);
      if (attempt.tokensEmitted) {
        streamResult = attempt;
        if (i > 0) fallbackFromModel = primaryModel;
        break;
      }
    } catch (err: any) {
      lastStreamErr = err;
      if (candidate.p === 'zai' && !isTransientZaiFailure(err)) {
        throw err;
      }
      console.warn(`[AI_STREAM_ROUTER] ${candidate.p} (${candidate.m}) fallback notice:`, err?.message || err);
    }
  }

  if (!streamResult || !streamResult.fullText.trim()) {
    if (lastStreamErr) throw lastStreamErr;
    throw Object.assign(new Error(`${finalProvider} returned empty stream content.`), {
      status: 502,
      providerUsed: finalProvider,
      modelUsed: activeModel,
    });
  }

  const finishedReply = streamResult.fullText.trim();
  const telemetry: AIPerformanceTelemetry = {
    requestId,
    providerUsed: finalProvider,
    modelUsed: activeModel,
    complexityTier: routing.tier,
    requestStart,
    firstTokenLatencyMs: streamResult.firstTokenLatencyMs ?? Date.now() - requestStart,
    totalGenerationTimeMs: Date.now() - requestStart,
    retries,
    fallbackTriggered: Boolean(fallbackFromModel) || finalProvider !== primaryProvider || activeModel !== primaryModel,
    ...(fallbackFromModel ? { fallbackFromModel } : {}),
    finishReason: streamResult.finishReason,
    truncated: streamResult.finishReason === 'length',
    streamed: true,
  };

  callbacks.onComplete?.(finishedReply, telemetry);
  return { text: finishedReply, telemetry };
}

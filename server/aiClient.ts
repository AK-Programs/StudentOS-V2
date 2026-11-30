/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AI Routing Engine (Groq + Z.ai Only)
 * - Z.ai (https://api.z.ai/api/paas/v4):
 *   -> Normal / Fast / Tool / Orion: glm-4.5-flash (max_tokens: 8192, cap: 98304)
 *   -> Detailed / Long / Complex: glm-4.7-flash (max_tokens: 16384, cap: 131072)
 *   -> File / PDF / Image Layout OCR: glm-ocr via /api/paas/v4/layout_parsing
 *   -> Multimodal Vision fallback: glm-4.6v-flash
 * - Groq (https://api.groq.com/openai/v1/chat/completions):
 *   -> Short / Instant chat: llama-3.1-8b-instant, llama-3.3-70b-versatile, openai/gpt-oss-120b, qwen/qwen3.8-27b
 *   -> Vision models: qwen/qwen3.8-27b, meta-llama/llama-4-scout-17b-16e-instruct
 * - Explicit Super Admin model overrides execute strictly on the exact chosen provider & model.
 */

import dotenv from 'dotenv';

dotenv.config();

export type AIProviderName = 'groq' | 'zai';
export type TaskComplexityTier = 'short' | 'fast' | 'general' | 'complex' | 'tool';

export const ZAI_API_BASE_URL = 'https://api.z.ai/api/paas/v4';
export const ZAI_CHAT_COMPLETIONS_URL = 'https://api.z.ai/api/paas/v4/chat/completions';
export const ZAI_LAYOUT_PARSING_URL = 'https://api.z.ai/api/paas/v4/layout_parsing';
export const ZAI_MODEL_ID = 'glm-4.7-flash';
export const ZAI_SECONDARY_MODEL_ID = 'glm-4.5-flash';
export const ZAI_VISION_MODEL_ID = 'glm-4.6v-flash';
export const ZAI_OCR_MODEL_ID = 'glm-ocr';

export interface ProviderModelMetadata {
  id: string;
  provider: AIProviderName;
  modelId: string;
  label: string;
  freeTierStatus: 'verified_free';
  supportsVision: boolean;
  supportsStreaming: boolean;
  contextWindow: number;
  maxOutputTokens: number;
  notes: string;
}

export const AI_PROVIDER_CATALOG: ProviderModelMetadata[] = [
  {
    id: 'zai/glm-4.5-flash',
    provider: 'zai',
    modelId: ZAI_SECONDARY_MODEL_ID,
    label: 'Z.ai GLM-4.5 Flash (Fast Normal Answers)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 128000,
    maxOutputTokens: 98304,
    notes: 'Default fast Z.ai model for normal answers, tool calls, Orion, and Assignment Center.',
  },
  {
    id: 'zai/glm-4.7-flash',
    provider: 'zai',
    modelId: ZAI_MODEL_ID,
    label: 'Z.ai GLM-4.7 Flash (Detailed / Complex, 131K output)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 200000,
    maxOutputTokens: 131072,
    notes: 'Used for detailed explanations, deep reasoning, and long structured outputs.',
  },
  {
    id: 'zai/glm-4.6v-flash',
    provider: 'zai',
    modelId: ZAI_VISION_MODEL_ID,
    label: 'Z.ai GLM-4.6V Flash (Vision OCR)',
    freeTierStatus: 'verified_free',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 128000,
    maxOutputTokens: 16384,
    notes: 'Native Z.ai vision model for diagrams and scanned pages alongside GLM-OCR.',
  },
  {
    id: 'groq/llama-3.1-8b-instant',
    provider: 'groq',
    modelId: 'llama-3.1-8b-instant',
    label: 'Groq Llama 3.1 8B Instant (Short Fast Chat)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 8192,
    notes: 'Ultra-low-latency Groq chat model for short replies.',
  },
  {
    id: 'groq/llama-3.3-70b-versatile',
    provider: 'groq',
    modelId: 'llama-3.3-70b-versatile',
    label: 'Groq Llama 3.3 70B Versatile (Text)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 32768,
    notes: 'High-capability text & tool model on Groq free tier.',
  },
  {
    id: 'groq/qwen/qwen3.8-27b',
    provider: 'groq',
    modelId: 'qwen/qwen3.8-27b',
    label: 'Groq Qwen 3.8 27B (Vision + Reasoning)',
    freeTierStatus: 'verified_free',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 16384,
    notes: 'Supports OCR, VQA, reasoning, tool calling, and streaming.',
  },
  {
    id: 'groq/meta-llama/llama-4-scout-17b-16e-instruct',
    provider: 'groq',
    modelId: 'meta-llama/llama-4-scout-17b-16e-instruct',
    label: 'Groq Llama 4 Scout 17B (Vision)',
    freeTierStatus: 'verified_free',
    supportsVision: true,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 8192,
    notes: 'Fast native vision model on Groq free tier.',
  },
  {
    id: 'groq/openai/gpt-oss-120b',
    provider: 'groq',
    modelId: 'openai/gpt-oss-120b',
    label: 'Groq GPT-OSS 120B (Reasoning)',
    freeTierStatus: 'verified_free',
    supportsVision: false,
    supportsStreaming: true,
    contextWindow: 131072,
    maxOutputTokens: 65536,
    notes: 'Large open-weight reasoning model on Groq.',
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
  reasoningMode?: boolean;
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

export function getGroqApiKey(): string {
  return (process.env.GROQ_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

// Security rule: Z.ai key is strictly read from server-side ZAI_API_KEY (never VITE_ZAI_API_KEY).
export function getZaiApiKey(): string {
  return (process.env.ZAI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

export const groqModels = [
  'llama-3.1-8b-instant',
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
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
  if (provider === 'zai') return m.includes('glm-4.6v') || m === ZAI_OCR_MODEL_ID || /glm-4\.\d+v/.test(m);
  if (provider === 'groq') {
    return m === 'qwen/qwen3.8-27b' || m === 'meta-llama/llama-4-scout-17b-16e-instruct';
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
    model: hasImages ? 'qwen/qwen3.8-27b' : 'llama-3.1-8b-instant',
    explicitModelSelected: false,
  };
}

function resolveZaiModel(
  modelOverride?: string,
  hasImages = false,
  preferComplex = false
): { model: string; explicitModelSelected: boolean } {
  const lower = String(modelOverride || '').trim().toLowerCase();
  if (lower.includes('glm-4.6v')) return { model: ZAI_VISION_MODEL_ID, explicitModelSelected: true };
  if (lower.includes('glm-4.5-flash')) return { model: ZAI_SECONDARY_MODEL_ID, explicitModelSelected: true };
  if (lower.includes('glm-4.7-flash')) return { model: ZAI_MODEL_ID, explicitModelSelected: true };
  return {
    model: hasImages ? ZAI_VISION_MODEL_ID : preferComplex ? ZAI_MODEL_ID : ZAI_SECONDARY_MODEL_ID,
    explicitModelSelected: false,
  };
}

function parseExplicitProviderOverride(modelOverride?: string): AIProviderName | null {
  const o = String(modelOverride || '').trim().toLowerCase();
  if (!o || o === 'auto') return null;
  if (o === 'zai' || o.startsWith('zai/') || o.includes('glm-4.7') || o.includes('glm-4.5') || o.includes('glm-4.6v')) return 'zai';
  if (o === 'groq' || o.startsWith('groq/') || o.includes('llama') || o.includes('qwen') || o.includes('gpt-oss')) return 'groq';
  return null;
}

function hasExplicitModelName(modelOverride?: string): boolean {
  const o = String(modelOverride || '').trim().toLowerCase();
  if (!o || o === 'auto' || o === 'zai' || o === 'groq') return false;
  return (
    o.includes('glm-4') ||
    o.includes('llama-') ||
    o.includes('qwen') ||
    o.includes('gpt-oss')
  );
}

function isShortPrompt(prompt: string): boolean {
  const clean = String(prompt || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 12 && clean.length < 100) {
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
  const clean = String(prompt || '').trim();
  const lower = clean.toLowerCase();
  const taskType = String(ctx?.taskType || '').toLowerCase();
  const mode = String(ctx?.mode || '').toLowerCase();

  if (
    parseExplicitProviderOverride(ctx?.modelOverride) !== null ||
    taskType === 'short' ||
    taskType === 'general' ||
    taskType === 'fast' ||
    taskType === 'tool' ||
    taskType === 'orion_command' ||
    taskType === 'zai'
  ) {
    return false;
  }

  if (ctx?.reasoningMode) return true;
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

function chooseZaiOrGroqDefault(preferComplex: boolean): { provider: AIProviderName; model: string } {
  if (getZaiApiKey()) {
    return { provider: 'zai', model: preferComplex ? ZAI_MODEL_ID : ZAI_SECONDARY_MODEL_ID };
  }
  if (getGroqApiKey()) {
    return { provider: 'groq', model: 'llama-3.3-70b-versatile' };
  }
  return { provider: 'zai', model: preferComplex ? ZAI_MODEL_ID : ZAI_SECONDARY_MODEL_ID };
}

export function classifyTaskComplexity(
  prompt: string,
  ctx?: ModelRoutingContext
): { provider: AIProviderName; model: string; tier: TaskComplexityTier } {
  const cleanPrompt = String(prompt || '').trim();
  const lower = cleanPrompt.toLowerCase();
  const taskType = String(ctx?.taskType || '').toLowerCase();
  const mode = String(ctx?.mode || '').toLowerCase();
  const endpoint = String(ctx?.endpointName || '').toLowerCase();

  // 1. Authoritative Super Admin / caller provider & model override (strictly honored)
  const explicit = parseExplicitProviderOverride(ctx?.modelOverride);
  if (explicit === 'groq') {
    const resolved = resolveGroqModel(ctx?.modelOverride);
    return {
      provider: 'groq',
      model: resolved.model,
      tier: taskType === 'complex' ? 'complex' : 'short',
    };
  }
  if (explicit === 'zai') {
    const resolved = resolveZaiModel(ctx?.modelOverride, false, taskType === 'complex' || Boolean(ctx?.reasoningMode));
    return {
      provider: 'zai',
      model: resolved.model,
      tier: resolved.model === ZAI_MODEL_ID ? 'complex' : 'general',
    };
  }

  // 2. TaskType routing (fast glm-4.5-flash for normal/tool/orion, glm-4.7-flash ONLY for complex/detailed)
  if (taskType === 'zai') {
    return { provider: 'zai', model: ZAI_SECONDARY_MODEL_ID, tier: 'general' };
  }
  if ((taskType === 'complex' && !isShortPrompt(cleanPrompt)) || ctx?.reasoningMode) {
    const def = chooseZaiOrGroqDefault(true);
    return { ...def, tier: 'complex' };
  }
  if (taskType === 'short' || taskType === 'fast') {
    if (getGroqApiKey()) {
      return { provider: 'groq', model: resolveGroqModel(ctx?.modelOverride).model, tier: taskType as TaskComplexityTier };
    }
    return { provider: 'zai', model: ZAI_SECONDARY_MODEL_ID, tier: 'fast' };
  }
  if (taskType === 'general') {
    const def = chooseZaiOrGroqDefault(false);
    return { ...def, tier: 'general' };
  }
  if (taskType === 'tool' || taskType === 'orion_command') {
    const def = chooseZaiOrGroqDefault(false);
    return { ...def, tier: 'tool' };
  }

  // 3. Detailed / long / complex explanations -> Z.ai GLM-4.7-Flash
  if (isLongOrComplexPrompt(cleanPrompt, ctx)) {
    const def = chooseZaiOrGroqDefault(true);
    return { ...def, tier: 'complex' };
  }

  // 4. Structured / JSON / Diagram / Flashcard tasks -> fast Z.ai GLM-4.5-Flash
  if (
    endpoint.includes('json') ||
    endpoint.includes('diagram') ||
    endpoint.includes('mermaid') ||
    endpoint.includes('3d') ||
    endpoint.includes('flashcard') ||
    lower.includes('raw json format') ||
    lower.includes('structured output')
  ) {
    const def = chooseZaiOrGroqDefault(false);
    return { ...def, tier: 'tool' };
  }

  if (mode === 'short') {
    if (getGroqApiKey()) return { provider: 'groq', model: 'llama-3.1-8b-instant', tier: 'short' };
    return { provider: 'zai', model: ZAI_SECONDARY_MODEL_ID, tier: 'short' };
  }

  // 5. Short reply -> Groq; Normal answer -> Z.ai GLM-4.5-Flash
  if (isShortPrompt(cleanPrompt) && mode !== 'general') {
    if (getGroqApiKey()) {
      return { provider: 'groq', model: getNextGroqModel(), tier: 'short' };
    }
    return { provider: 'zai', model: ZAI_SECONDARY_MODEL_ID, tier: 'fast' };
  }

  const def = chooseZaiOrGroqDefault(false);
  return { ...def, tier: 'general' };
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

function getProviderEndpointAndKey(provider: AIProviderName): { apiUrl: string; apiKey: string; envName: string } {
  if (provider === 'zai') {
    return { apiUrl: ZAI_CHAT_COMPLETIONS_URL, apiKey: getZaiApiKey(), envName: 'ZAI_API_KEY' };
  }
  return { apiUrl: 'https://api.groq.com/openai/v1/chat/completions', apiKey: getGroqApiKey(), envName: 'GROQ_API_KEY' };
}

function getMaxOutputForProviderModel(provider: AIProviderName, model: string, requestedBudget: number): number {
  if (provider === 'groq') {
    const cap = GROQ_MAX_OUTPUT_MAP[model] || 8192;
    return Math.min(Math.max(requestedBudget, 300), cap);
  }
  const cap = model.includes('4.6v') ? 16384 : model.includes('4.5') ? 98304 : 131072;
  // Z.ai output token budget stays > 5000 by default for normal/detailed answers
  return Math.min(Math.max(requestedBudget, 300), cap);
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
  const err: any = new Error(`${provider} (${model}) HTTP ${status}: ${rawBody || statusText}`);
  err.status = status;
  err.providerUsed = provider;
  err.modelUsed = model;
  return err;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function extractTextFromGlmOcrPayload(data: any): string {
  if (!data) return '';
  if (typeof data === 'string') return data.trim();

  if (typeof data.md_results === 'string' && data.md_results.trim()) {
    return data.md_results.trim();
  }
  if (typeof data.markdown === 'string' && data.markdown.trim()) {
    return data.markdown.trim();
  }
  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim();
  }
  if (typeof data.content === 'string' && data.content.trim()) {
    return data.content.trim();
  }

  if (Array.isArray(data.layout_details)) {
    const pagesText = data.layout_details
      .map((page: any, idx: number) => {
        if (typeof page === 'string') return page.trim();
        if (Array.isArray(page)) {
          const blocks = page
            .map((blk: any) => String(blk?.content || blk?.text || blk?.md || '').trim())
            .filter(Boolean)
            .join('\n');
          return blocks ? `[Page ${idx + 1}]\n${blocks}` : '';
        }
        const single = String(page?.md_results || page?.content || page?.text || '').trim();
        return single ? `[Page ${Number(page?.page_num || idx + 1)}]\n${single}` : '';
      })
      .filter(Boolean)
      .join('\n\n');
    if (pagesText.trim()) return pagesText.trim();
  }

  if (Array.isArray(data.pages)) {
    const joined = data.pages
      .map((p: any, idx: number) => {
        const txt = String(p?.md_results || p?.markdown || p?.content || p?.text || '').trim();
        return txt ? `[Page ${Number(p?.pageNumber || p?.page || idx + 1)}]\n${txt}` : '';
      })
      .filter(Boolean)
      .join('\n\n');
    if (joined.trim()) return joined.trim();
  }

  if (data.data && data.data !== data) {
    const nested = extractTextFromGlmOcrPayload(data.data);
    if (nested) return nested;
  }

  const choiceText = extractTextFromChoice(data?.choices?.[0], data);
  return String(choiceText || '').trim();
}

/**
 * OCR images or PDFs using Z.ai GLM-OCR (/api/paas/v4/layout_parsing, model: "glm-ocr").
 * Falls back on image inputs to allowed vision models (glm-4.6v-flash / qwen/qwen3.8-27b) only if layout_parsing cannot process the image.
 * Never fabricates text if the file is unreadable.
 */
export async function runGlmOcrLayoutParsing(
  fileInput: string,
  options?: { name?: string; mimeType?: string; modelOverride?: string }
): Promise<{ ok: boolean; text: string; providerUsed?: AIProviderName; modelUsed?: string; error?: string }> {
  const cleanFile = String(fileInput || '').trim();
  if (!cleanFile) {
    return { ok: false, text: '', error: 'No file content or URL was provided for OCR.' };
  }

  const label = String(options?.name || 'Document').trim();
  const explicit = parseExplicitProviderOverride(options?.modelOverride);
  const explicitModel = hasExplicitModelName(options?.modelOverride);
  const isImageInput =
    cleanFile.startsWith('data:image/') ||
    String(options?.mimeType || '').startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp)(\?|$)/i.test(cleanFile);

  // If caller explicitly forced a vision model (e.g., Super Admin picked groq/qwen3.8-27b or zai/glm-4.6v-flash)
  if (explicit && explicitModel && options?.modelOverride && !String(options.modelOverride).toLowerCase().includes('glm-ocr')) {
    if (!isImageInput) {
      return {
        ok: false,
        text: '',
        error: `Explicit model "${options.modelOverride}" only reads images directly. Use Auto or GLM-OCR for PDF layout OCR.`,
      };
    }
    try {
      const visionOut = await generateAICompletionWithTelemetry({
        systemInstruction:
          'You are an exact academic OCR engine. Transcribe all visible text, formulas (LaTeX), tables, and labels without inventing missing content. If unreadable, reply [UNREADABLE].',
        prompt: `Transcribe all text, equations, and diagram annotations from "${label}".`,
        images: [{ name: label, mimeType: options?.mimeType || 'image/jpeg', data: cleanFile }],
        modelOverride: options.modelOverride,
        maxTokens: 8192,
        temperature: 0.15,
        endpointName: 'ExplicitVisionOCR',
      });
      const txt = String(visionOut.text || '').trim();
      if (!txt || txt.startsWith('[UNREADABLE]')) {
        return { ok: false, text: '', error: `The file "${label}" could not be read clearly.` };
      }
      return {
        ok: true,
        text: txt,
        providerUsed: visionOut.telemetry.providerUsed,
        modelUsed: visionOut.telemetry.modelUsed,
      };
    } catch (err: any) {
      return { ok: false, text: '', error: err?.message || `Vision OCR failed for "${label}".` };
    }
  }

  const zaiKey = getZaiApiKey();
  let lastOcrError = '';

  if (zaiKey) {
    const filePayload =
      cleanFile.startsWith('data:') || /^https?:\/\//i.test(cleanFile)
        ? cleanFile
        : `data:${options?.mimeType || 'image/jpeg'};base64,${cleanFile}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const resp = await fetch(ZAI_LAYOUT_PARSING_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${zaiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model: ZAI_OCR_MODEL_ID,
          file: filePayload,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        const extracted = extractTextFromGlmOcrPayload(data);
        if (extracted) {
          return {
            ok: true,
            text: extracted,
            providerUsed: 'zai',
            modelUsed: ZAI_OCR_MODEL_ID,
          };
        }
        lastOcrError = `GLM-OCR returned no readable text for "${label}".`;
      } else {
        const errBody = await resp.text().catch(() => '');
        lastOcrError = `GLM-OCR HTTP ${resp.status}: ${errBody || resp.statusText}`;
      }
    } catch (err: any) {
      clearTimeout(timer);
      lastOcrError = err?.name === 'AbortError' ? `GLM-OCR timed out for "${label}".` : err?.message || 'GLM-OCR network error';
    }
  } else {
    lastOcrError = 'ZAI_API_KEY is not configured for GLM-OCR.';
  }

  // Fallback ONLY for image inputs using allowed vision models (glm-4.6v-flash -> qwen/qwen3.8-27b)
  if (isImageInput) {
    const imageFallbackTargets: Array<{ provider: AIProviderName; override: string }> = [];
    if (getZaiApiKey()) imageFallbackTargets.push({ provider: 'zai', override: `zai/${ZAI_VISION_MODEL_ID}` });
    if (getGroqApiKey()) imageFallbackTargets.push({ provider: 'groq', override: 'groq/qwen/qwen3.8-27b' });

    for (const target of imageFallbackTargets) {
      try {
        const vOut = await generateAICompletionWithTelemetry({
          systemInstruction:
            'You are a precision academic OCR engine. Extract all printed/handwritten text, equations (LaTeX), tables, and diagram labels faithfully without inventing missing content. If blank or illegible, reply strictly [UNREADABLE].',
          prompt: `Transcribe all readable content from "${label}".`,
          images: [{ name: label, mimeType: options?.mimeType || 'image/jpeg', data: cleanFile }],
          modelOverride: target.override,
          maxTokens: 8192,
          temperature: 0.15,
          endpointName: 'VisionOCRFallback',
        });
        const clean = String(vOut.text || '').trim();
        if (clean && !clean.startsWith('[UNREADABLE]')) {
          return {
            ok: true,
            text: clean,
            providerUsed: vOut.telemetry.providerUsed,
            modelUsed: vOut.telemetry.modelUsed,
          };
        }
      } catch (vErr: any) {
        lastOcrError = vErr?.message || lastOcrError;
      }
    }
  }

  return {
    ok: false,
    text: '',
    error: lastOcrError || `The file "${label}" could not be read.`,
  };
}

function resolveDefaultVisionTarget(
  explicitProvider: AIProviderName | null,
  modelOverride: string | undefined,
  routing: { provider: AIProviderName; model: string }
): { provider: AIProviderName; model: string } {
  if (explicitProvider) {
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
    return { provider: explicitProvider, model: routing.model };
  }

  if (getZaiApiKey()) return { provider: 'zai', model: ZAI_VISION_MODEL_ID };
  if (getGroqApiKey()) return { provider: 'groq', model: 'qwen/qwen3.8-27b' };
  throw Object.assign(
    new Error('No vision-capable AI provider is configured on the server (ZAI_API_KEY or GROQ_API_KEY).'),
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
    reasoningMode,
    images,
  } = options;

  const requestStart = Date.now();
  const hasImages = (Array.isArray(images) && images.length > 0) || /Image Data: data:image\//i.test(prompt || '');
  const explicitProvider = parseExplicitProviderOverride(modelOverride);
  const strictExplicitModel = hasExplicitModelName(modelOverride);

  const routing = classifyTaskComplexity(prompt, {
    endpointName,
    taskType,
    modelOverride,
    userRole,
    mode,
    persona,
    contextLength,
    reasoningMode,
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
  const effectiveMaxTokens = maxTokens
    ? Math.max(maxTokens, 300)
    : routing.provider === 'groq' && (routing.tier === 'short' || routing.tier === 'fast')
    ? 1536
    : routing.model === ZAI_MODEL_ID || routing.tier === 'complex'
    ? 16384
    : 8192;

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
        isTimeout ? `${p} (${m}) request timed out after ${Math.round(timeoutMs / 1000)} seconds.` : fetchErr?.message || `${p} request failed`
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
    // STRICT OVERRIDE: Never silently switch away from the Super Admin's explicit model choice
    const zaiModels =
      hasImages || strictExplicitModel
        ? [targetModel]
        : targetModel === ZAI_SECONDARY_MODEL_ID
        ? [ZAI_SECONDARY_MODEL_ID]
        : [ZAI_MODEL_ID, ZAI_SECONDARY_MODEL_ID];

    let lastZaiErr: any = null;
    const isTest = process.env.NODE_ENV === 'test';
    const baseDelay = isTest ? 60 : 350;

    for (let mIdx = 0; mIdx < zaiModels.length; mIdx++) {
      const m = zaiModels[mIdx];
      const maxAttempts = 2;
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

    const combinedMsg = `Z.ai failed on ${zaiModels.join(' / ')}: ${lastZaiErr?.message || 'Service unavailable'}`;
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
    if (p === 'zai') {
      return await executeWithZaiPolicy(m, currentMessages, budget);
    }

    const candidates: Array<{ p: AIProviderName; m: string }> = [{ p, m }];
    if (!strictExplicitModel) {
      const pool = hasImages ? groqVisionModels : groqModels;
      for (const alt of pool) {
        if (alt !== m) candidates.push({ p: 'groq', m: alt });
      }
      if (!explicitProvider && getZaiApiKey()) {
        candidates.push({ p: 'zai', m: hasImages ? ZAI_VISION_MODEL_ID : ZAI_SECONDARY_MODEL_ID });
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
    reasoningMode,
    images,
  } = options;

  const requestStart = Date.now();
  const hasImages = (Array.isArray(images) && images.length > 0) || /Image Data: data:image\//i.test(prompt || '');
  const explicitProvider = parseExplicitProviderOverride(modelOverride);
  const strictExplicitModel = hasExplicitModelName(modelOverride);
  const routing = classifyTaskComplexity(prompt, {
    endpointName,
    taskType,
    modelOverride,
    userRole,
    mode,
    persona,
    contextLength,
    reasoningMode,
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
  const effectiveMaxTokens = maxTokens
    ? Math.max(maxTokens, 300)
    : routing.provider === 'groq' && (routing.tier === 'short' || routing.tier === 'fast')
    ? 1536
    : routing.model === ZAI_MODEL_ID || routing.tier === 'complex'
    ? 16384
    : 8192;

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
    if (hasImages || strictExplicitModel) {
      streamPlan.push({ p: 'zai', m: primaryModel });
    } else if (primaryModel === ZAI_SECONDARY_MODEL_ID) {
      streamPlan.push({ p: 'zai', m: ZAI_SECONDARY_MODEL_ID });
    } else {
      streamPlan.push({ p: 'zai', m: ZAI_MODEL_ID }, { p: 'zai', m: ZAI_SECONDARY_MODEL_ID });
    }
  } else if (strictExplicitModel) {
    streamPlan.push({ p: primaryProvider, m: primaryModel });
  } else {
    const pool = hasImages ? groqVisionModels : groqModels;
    for (const gm of [primaryModel, ...pool.filter((m) => m !== primaryModel)]) {
      streamPlan.push({ p: 'groq', m: gm });
    }
    if (!explicitProvider && getZaiApiKey()) {
      streamPlan.push({ p: 'zai', m: hasImages ? ZAI_VISION_MODEL_ID : ZAI_SECONDARY_MODEL_ID });
    }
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
      if (candidate.p === 'zai' && (!isTransientZaiFailure(err) || strictExplicitModel)) {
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

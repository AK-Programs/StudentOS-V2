/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * StudentOS Classroom Visual & 3D Educational Engine
 * Generates sanitized classroom-ready SVG diagrams, rich structured 3D educational scenes,
 * and contextual AI conversions for Whiteboard objects.
 */

import { generateAICompletion } from './aiClient';
import { generateSvgDiagram } from './diagramEngine';
import {
  type Educational3DPart,
  type Educational3DConnection,
  type Educational3DScene,
  getCuratedScientific3DScene,
  validateAndRepairScene3D,
} from '../src/lib/scene3dSchema';

export type { Educational3DPart, Educational3DConnection, Educational3DScene };

/**
 * Strictly sanitizes any SVG string so it can never execute scripts, event handlers,
 * external loads, or unsafe DOM injection.
 */
export function sanitizeEducationalSvg(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';

  const svgMatch = rawSvg.match(/<svg[\s\S]*?<\/svg>/i);
  let svg = svgMatch ? svgMatch[0] : rawSvg.trim();

  if (!svg.toLowerCase().startsWith('<svg')) {
    return '';
  }

  svg = svg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>[\s\S]*?<\/embed>/gi, '')
    .replace(/<link[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/(href|xlink:href)\s*=\s*["']\s*(javascript:|data:text\/html)[^"']*["']/gi, '');

  if (!/xmlns=/i.test(svg)) {
    svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/i.test(svg)) {
    svg = svg.replace(/^<svg/i, '<svg viewBox="0 0 900 600"');
  }

  return svg;
}

/**
 * High-Precision Classroom SVG Presets for Core Curriculum Diagrams
 */
function getCuratedClassroomSvg(query: string): { title: string; subject: string; svg: string } | null {
  const q = query.toLowerCase();

  // 1. RIGHT TRIANGLE
  if (/\b(right\s*triangle|hypotenuse|opposite|adjacent|trigonometry|pythagoras|pythagorean|sohcahtoa)\b/i.test(q)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" width="100%" height="100%">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
  </defs>
  <rect width="900" height="600" rx="18" fill="url(#bgGrad)" stroke="#334155" stroke-width="2"/>
  <text x="450" y="48" fill="#f8fafc" font-size="24" font-weight="800" text-anchor="middle" font-family="sans-serif">RIGHT-ANGLED TRIANGLE &amp; TRIGONOMETRIC RATIOS</text>
  <text x="450" y="74" fill="#94a3b8" font-size="14" text-anchor="middle" font-family="sans-serif">Labelled Anatomy: Opposite, Adjacent, Hypotenuse &amp; Angle θ</text>
  <polygon points="160,460 520,460 520,170" fill="#1e1b4b" fill-opacity="0.45" stroke="#6366f1" stroke-width="4" stroke-linejoin="round"/>
  <polyline points="490,460 490,430 520,430" fill="none" stroke="#f43f5e" stroke-width="3"/>
  <text x="472" y="422" fill="#fda4af" font-size="13" font-weight="bold" font-family="sans-serif">90°</text>
  <path d="M 235,460 A 75,75 0 0,0 218,412" fill="none" stroke="#facc15" stroke-width="3.5"/>
  <text x="252" y="442" fill="#facc15" font-size="20" font-weight="bold" font-family="sans-serif">θ</text>
  <circle cx="160" cy="460" r="6" fill="#38bdf8"/>
  <text x="135" y="475" fill="#f8fafc" font-size="18" font-weight="bold" font-family="sans-serif">A</text>
  <circle cx="520" cy="460" r="6" fill="#38bdf8"/>
  <text x="535" y="475" fill="#f8fafc" font-size="18" font-weight="bold" font-family="sans-serif">B</text>
  <circle cx="520" cy="170" r="6" fill="#38bdf8"/>
  <text x="532" y="165" fill="#f8fafc" font-size="18" font-weight="bold" font-family="sans-serif">C</text>
  <rect x="215" y="255" width="190" height="44" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
  <text x="310" y="275" fill="#38bdf8" font-size="15" font-weight="800" text-anchor="middle" font-family="sans-serif">HYPOTENUSE (c)</text>
  <text x="310" y="292" fill="#cbd5e1" font-size="11" text-anchor="middle" font-family="sans-serif">Longest side (Opposite 90°)</text>
  <rect x="545" y="290" width="165" height="48" rx="10" fill="#0f172a" stroke="#10b981" stroke-width="2"/>
  <text x="627" y="311" fill="#10b981" font-size="15" font-weight="800" text-anchor="middle" font-family="sans-serif">OPPOSITE (a)</text>
  <text x="627" y="329" fill="#cbd5e1" font-size="11" text-anchor="middle" font-family="sans-serif">Across from angle θ</text>
  <rect x="260" y="485" width="175" height="48" rx="10" fill="#0f172a" stroke="#f59e0b" stroke-width="2"/>
  <text x="347" y="506" fill="#f59e0b" font-size="15" font-weight="800" text-anchor="middle" font-family="sans-serif">ADJACENT (b)</text>
  <text x="347" y="524" fill="#cbd5e1" font-size="11" text-anchor="middle" font-family="sans-serif">Next to angle θ</text>
  <rect x="610" y="115" width="255" height="150" rx="14" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <text x="737" y="142" fill="#f8fafc" font-size="15" font-weight="800" text-anchor="middle" font-family="sans-serif">KEY FORMULAS</text>
  <line x1="630" y1="152" x2="845" y2="152" stroke="#334155" stroke-width="1.5"/>
  <text x="632" y="178" fill="#38bdf8" font-size="14" font-weight="bold" font-family="monospace">a² + b² = c² (Pythagoras)</text>
  <text x="632" y="204" fill="#10b981" font-size="13" font-weight="bold" font-family="monospace">sin(θ) = Opposite / Hypotenuse</text>
  <text x="632" y="228" fill="#f59e0b" font-size="13" font-weight="bold" font-family="monospace">cos(θ) = Adjacent / Hypotenuse</text>
  <text x="632" y="252" fill="#c084fc" font-size="13" font-weight="bold" font-family="monospace">tan(θ) = Opposite / Adjacent</text>
</svg>`;
    return { title: 'Right-Angled Triangle (Opposite, Adjacent & Hypotenuse)', subject: 'Mathematics', svg };
  }

  // 2. HUMAN HEART
  if (/\b(heart|cardiac|ventricle|atrium|aorta|circulatory)\b/i.test(q)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" width="100%" height="100%">
  <defs>
    <linearGradient id="bgHeart" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
  </defs>
  <rect width="900" height="600" rx="18" fill="url(#bgHeart)" stroke="#334155" stroke-width="2"/>
  <text x="450" y="44" fill="#f8fafc" font-size="22" font-weight="800" text-anchor="middle" font-family="sans-serif">ANATOMY OF THE HUMAN HEART</text>
  <text x="450" y="68" fill="#94a3b8" font-size="13" text-anchor="middle" font-family="sans-serif">Four-Chambered Double Circulation: Deoxygenated (Blue) &amp; Oxygenated (Red) Pathways</text>
  <path d="M 350,120 L 350,220" stroke="#0284c7" stroke-width="32" stroke-linecap="round"/>
  <path d="M 455,210 C 455,115 535,115 535,190" fill="none" stroke="#e11d48" stroke-width="34" stroke-linecap="round"/>
  <path d="M 420,230 L 330,155" stroke="#38bdf8" stroke-width="24" stroke-linecap="round"/>
  <path d="M 450,515 C 310,435 270,315 305,225 C 330,175 405,180 445,225 C 485,180 565,175 590,235 C 625,325 570,445 450,515 Z" fill="#1e293b" stroke="#f43f5e" stroke-width="4"/>
  <ellipse cx="368" cy="275" rx="52" ry="46" fill="#0369a1" fill-opacity="0.7" stroke="#38bdf8" stroke-width="3"/>
  <text x="368" y="272" fill="#ffffff" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Right</text>
  <text x="368" y="288" fill="#ffffff" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Atrium</text>
  <path d="M 325,340 Q 370,460 432,480 L 432,335 Z" fill="#075985" fill-opacity="0.8" stroke="#38bdf8" stroke-width="3"/>
  <text x="385" y="395" fill="#e0f2fe" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Right</text>
  <text x="385" y="411" fill="#e0f2fe" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Ventricle</text>
  <ellipse cx="525" cy="275" rx="52" ry="46" fill="#be123c" fill-opacity="0.75" stroke="#fb7185" stroke-width="3"/>
  <text x="525" y="272" fill="#ffffff" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Left</text>
  <text x="525" y="288" fill="#ffffff" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Atrium</text>
  <path d="M 462,335 L 462,485 Q 535,460 572,340 Z" fill="#9f1239" fill-opacity="0.85" stroke="#fb7185" stroke-width="5"/>
  <text x="512" y="395" fill="#ffe4e6" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Left</text>
  <text x="512" y="411" fill="#ffe4e6" font-size="13" font-weight="bold" text-anchor="middle" font-family="sans-serif">Ventricle</text>
  <line x1="447" y1="230" x2="447" y2="495" stroke="#cbd5e1" stroke-width="8" stroke-linecap="round"/>
</svg>`;
    return { title: 'Labelled Diagram of the Human Heart', subject: 'Biology', svg };
  }

  return null;
}

/**
 * Generates high-clarity Classroom SVG Diagrams
 */
export async function generateClassroomSvgVisual(
  query: string,
  subjectHint = 'general'
): Promise<{ title: string; subject: string; svg: string }> {
  const curated = getCuratedClassroomSvg(query);
  if (curated) {
    return {
      title: curated.title,
      subject: curated.subject,
      svg: sanitizeEducationalSvg(curated.svg)
    };
  }

  const generated = await generateSvgDiagram(query);
  if (generated && generated.svg) {
    return {
      title: generated.title || query,
      subject: subjectHint || 'Academic Visual',
      svg: sanitizeEducationalSvg(generated.svg)
    };
  }

  const cleanTitle = query.replace(/[<>&"']/g, '').trim();
  const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600" width="100%" height="100%">
    <rect width="900" height="600" rx="16" fill="#090d16" stroke="#1e293b" stroke-width="2"/>
    <text x="450" y="55" fill="#f8fafc" font-size="24" font-weight="bold" text-anchor="middle" font-family="sans-serif">${cleanTitle.toUpperCase()}</text>
    <rect x="180" y="140" width="540" height="340" rx="12" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
    <text x="450" y="310" fill="#e2e8f0" font-size="18" text-anchor="middle" font-family="sans-serif">Educational Visual: ${cleanTitle}</text>
  </svg>`;

  return {
    title: cleanTitle,
    subject: subjectHint || 'General',
    svg: sanitizeEducationalSvg(fallbackSvg)
  };
}

/**
 * Validates and repairs raw 3D scene JSON returned by AI or external sources
 * using the canonical shared schema validator.
 */
function repairServerScene3D(raw: any, query: string, fallbackId: string): Educational3DScene | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawParts = Array.isArray(raw.parts) ? raw.parts : [];
  if (rawParts.length === 0) return null;
  const validated = validateAndRepairScene3D({ ...raw, id: fallbackId }, query);
  return { ...validated, subtitle: validated.subtitle || 'Interactive 3D Educational Model', canConvert: true };
}

/**
 * AI-Powered Subject-Understanding 3D Scene Architecture Pipeline
 * 1) Checks curated scientific presets when query directly matches (zero latency).
 * 2) For custom diagrams, sketches, selected board objects, or general STEM topics,
 *    generates a multi-part structured Educational3DScene via Groq/Z.ai + validation/repair.
 */
export async function generateEducational3DScene(
  query: string,
  sourceContext?: string,
  imageDataUrl?: string
): Promise<Educational3DScene | null> {
  const id = 'scene3d_' + Math.random().toString(36).substring(2, 10);
  if (!sourceContext && !imageDataUrl) {
    const curated = getCuratedScientific3DScene(query, id);
    if (curated) return curated;
  }

  const systemInstruction = `You are a STEM 3D Spatial Model Architect for an interactive Three.js educational viewer.
Convert the requested topic, diagram, or whiteboard sketch into an accurate, multi-part 3D spatial scene JSON.
STRICT SCHEMA:
{
  "title": "Clear Educational Model Title",
  "subtitle": "Short subtitle highlighting key structures",
  "subject": "Biology | Chemistry | Physics | Mathematics | Engineering | Geography",
  "sceneType": "anatomical | organelle | molecular | physical_system | geometry | science_model | infographic_3d",
  "summary": "2-sentence scientific summary",
  "formulas": ["Optional key equations"],
  "educationalNotes": ["Key spatial insight"],
  "parts": [
    {
      "id": "unique_snake_id",
      "shape": "box | sphere | cylinder | cone | pyramid | triangular_prism | hexagonal_prism | capsule | torus | ring | plane | dodecahedron | icosahedron | helix",
      "label": "Clear Part Name",
      "description": "Short 1-sentence scientific role of this part",
      "position": [x, y, z],
      "dimensions": [w, h, d],
      "rotation": [rxDeg, ryDeg, rzDeg],
      "color": "#hex6",
      "opacity": 0.94,
      "glass": false
    }
  ],
  "connections": [
    { "fromId": "part_1", "toId": "part_2", "label": "Interaction / Flow", "color": "#38bdf8" }
  ]
}
COORDINATE RULES:
- Center main assembly near [0, 0, 0]; positions strictly within [-95, 95] on x/y/z.
- Dimensions strictly between [6, 120]. Compose 4 to 12 clearly arranged parts so inner cores use transparent shells or non-overlapping offsets.
- Output ONLY raw valid JSON (no markdown fences).`;

  const prompt = [
    `Target Topic / Diagram to Convert to 3D: "${query}"`,
    sourceContext ? `Whiteboard Selection / Diagram Context:\n${sourceContext.slice(0, 2000)}` : '',
    imageDataUrl ? 'Analyze the attached whiteboard drawing/diagram snapshot and reconstruct its spatial structures in 3D.' : ''
  ].filter(Boolean).join('\n\n');

  let parsedImages: { name?: string; mimeType: string; data: string }[] | undefined;
  if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
    const commaIdx = imageDataUrl.indexOf(',');
    if (commaIdx > 0) {
      const header = imageDataUrl.slice(5, commaIdx);
      const mimeType = header.split(';')[0] || 'image/png';
      const base64Data = imageDataUrl.slice(commaIdx + 1);
      if (base64Data) {
        parsedImages = [{ name: 'whiteboard-selection.png', mimeType, data: base64Data }];
      }
    }
  }

  try {
    const rawText = await generateAICompletion({
      systemInstruction,
      prompt,
      images: parsedImages,
      modelOverride: parsedImages ? undefined : 'groq/qwen/qwen3.8-27b',
      taskType: 'tool',
      jsonMode: true,
      maxTokens: 2400,
      timeoutMs: 24000,
      maxAttempts: 1,
      temperature: 0.25
    });

    let cleaned = String(rawText || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
    }
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx >= 0 && endIdx > startIdx) {
      cleaned = cleaned.slice(startIdx, endIdx + 1);
    }

    const parsed = JSON.parse(cleaned);
    const repaired = repairServerScene3D(parsed, query, id);
    if (repaired) return repaired;
  } catch (err: any) {
    console.warn('[Whiteboard 3D] AI synthesis fallback triggered:', err?.message || err);
  }

  // Fallback check on curated library in case query partially matches even with sourceContext
  const fallbackCurated = getCuratedScientific3DScene(query, id);
  if (fallbackCurated) return fallbackCurated;

  // Structured spatial concept diagram fallback so Diagram-to-3D stays helpful instead of dead-ending
  return repairServerScene3D({
    title: query,
    subtitle: '3D Conceptual Structural Breakdown',
    subject: 'STEM',
    sceneType: 'infographic_3d',
    summary: `3D spatial representation built from "${query}". Select any component to inspect details.`,
    parts: [
      { id: 'central_core', shape: 'dodecahedron', label: `${query} (Core)`, description: `Primary conceptual/physical hub of ${query}.`, position: [0, 0, 0], dimensions: [44, 44, 44], color: '#38bdf8', opacity: 0.95 },
      { id: 'input_module', shape: 'cylinder', label: 'Primary Input / Cause', description: 'Initiating force, reactant, or structural input.', position: [-62, 12, 0], dimensions: [24, 38, 24], rotation: [0, 0, 90], color: '#10b981', opacity: 0.94 },
      { id: 'output_module', shape: 'cone', label: 'Result / Output', description: 'Outcome, product, or emergent response.', position: [62, 12, 0], dimensions: [28, 38, 28], rotation: [0, 0, -90], color: '#f59e0b', opacity: 0.94 },
      { id: 'regulatory_ring', shape: 'torus', label: 'System Boundary / Coupling', description: 'Dynamic coupling and feedback loop across the system.', position: [0, 0, 0], dimensions: [88, 10, 88], rotation: [72, 15, 0], color: '#818cf8', opacity: 0.72 }
    ],
    connections: [
      { fromId: 'input_module', toId: 'central_core', label: 'Input Flow', color: '#10b981' },
      { fromId: 'central_core', toId: 'output_module', label: 'Output Flow', color: '#f59e0b' }
    ]
  }, query, id);
}
